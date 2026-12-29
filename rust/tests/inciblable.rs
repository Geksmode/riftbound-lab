//! Ruin Runner, « I can't be chosen by enemy spells and abilities. » (355.9.b, 757, 758) : chaque carte du registre est
//! jouée au hasard avec des Ruin Runner des deux côtés ; aucun choix proposé ne doit viser celui d'en face.
//! Bug d'origine (2026-12-29) : Mordekaiser, Dominating ; Riven, Deserter ; Encore ; Dockside Lock-Up ; Tornado Warrior ;
//! Ocean Drake ; Salvage. `RB_INCIBLABLE=40` : plus de parties par carte (défaut 2, une humaine et une IA).
use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Arc, Mutex};

use riftbound::agents::RandomAgent;
use riftbound::cards::registry;
use riftbound::game::{Agent, Counters, Decision, Game, Res, Zone, O};
use riftbound::outils::exp_search::setup;
use riftbound::spec::spec;
use riftbound::value::{Loc, Map, Value};

type Vus = Arc<Mutex<BTreeMap<String, usize>>>;

#[derive(Clone)]
struct Espion {
    r: RandomAgent,
    vus: Vus,
    humain: bool,
}

/// Objets désignés par une option (objet, uid dans tg, mover..., action).
fn objets(g: &Game, v: &Value, out: &mut Vec<O>, uids: bool) {
    match v {
        Value::Obj(o) => out.push(*o),
        Value::Int(u) if uids => out.extend(g.obj(*u as u32)),
        Value::List(_) | Value::Tuple(_) => v.list().iter().for_each(|x| objets(g, x, out, uids)),
        Value::Map(m) => {
            for (k, x) in &m.0 {
                let u = matches!(&**k, "tg" | "tg2" | "mover");
                if u || matches!(x, Value::Map(_) | Value::List(_) | Value::Tuple(_)) {
                    objets(g, x, out, u);
                }
            }
        }
        Value::Opt(p) => {
            objets(g, &p.obj, out, uids);
            objets(g, &p.value, out, uids);
        }
        _ => {}
    }
}

impl Espion {
    fn note(&self, g: &mut Game, pid: usize, quoi: &str, options: &[Value]) {
        for v in options {
            let mut os = vec![];
            objets(g, v, &mut os, false);
            for o in os {
                if g.on_board(o) && g.o(o).ctrl != pid && !g.targetable(o, Some(pid)).unwrap() {
                    let nom = if let Value::Tuple(t) = v { {
                        let s = match t.get(1) { Some(Value::Int(u)) => g.obj(*u as u32), Some(Value::Obj(o)) => Some(*o), _ => None };
                        format!("{} {} {:?}", t[0].str(), s.or_else(|| match t.get(1) { Some(Value::Int(u)) => g.p[pid].hand.iter().copied().find(|&o| g.o(o).uid == *u as u32), _ => None }).map(|o| g.cname(o).to_string()).unwrap_or(format!("{:?}", t.get(1))), v).chars().take(330).collect()
                    } } else { String::new() };
                    *self.vus.lock().unwrap().entry(format!("{quoi} {nom}")).or_default() += 1;
                }
            }
        }
    }
}

impl Agent for Espion {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        let it = match ctx.g("item") {
            Value::Item(i) => g.it(i).name.clone(),
            _ => String::new(),
        };
        self.note(g, pid, &format!("ask {kind} [{it}]"), options);
        self.r.choose(g, pid, kind, options, ctx)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        self.note(g, d.player, "action", d.options.as_ref().unwrap());
        self.r.decide(g, d)
    }
    fn every_choice(&self) -> bool {
        self.humain
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

fn joue(nom: &str, graine: i64, humain: bool, vus: &Vus) {
    let s = setup(71800000 + graine, "meta");
    let ag: Vec<Box<dyn Agent>> = (0..2)
        .map(|i| Box::new(Espion { r: RandomAgent::new((graine * 2 + i) as i128), vus: vus.clone(), humain }) as Box<dyn Agent>)
        .collect();
    let mut g = Game::new(
        &[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), graine as i128, false, 30, Arc::new(Counters::default()),
    );
    g.advance(false);
    let me = g.tp;
    let ty = spec(nom).type_.clone();
    for p in 0..2 {
        for l in [Loc::Base, Loc::Bf(p)] {
            for n in ["Ruin Runner", "Pakaa Cub"] {
                let o = g.new_obj(n, p, false);
                g.enter_board(o, p, l, true);
                g.set_exhausted(o, false);
            }
        }
        g.p[p].pool_e = 40;
        g.p[p].pool_p.add("A", 30);
        match ty.as_str() {
            "Legend" => {
                let o = g.new_obj(nom, p, false);
                let z = g.o(g.p[p].legend).zone;
                g.o_mut(o).zone = z;
                g.p[p].legend = o;
            }
            "Battlefield" => g.bfs[p].name = nom.to_string().into(),
            _ => {
                for _ in 0..2 {
                    let c = g.new_obj(nom, p, false);
                    g.o_mut(c).zone = Some(Zone::Hand);
                    g.p[p].hand.push(c);
                }
                if ty != "Spell" && p == me {
                    let c = g.new_obj(nom, p, false);
                    g.enter_board(c, p, if ty == "Unit" { Loc::Bf(p) } else { Loc::Base }, true);
                }
            }
        }
    }
    let mut deja = BTreeSet::new();
    for _ in 0..80 {
        let Some(d) = g.advance(false) else { break };
        let Ok(a) = riftbound::outils::commun::partie::decider(&mut g, &d) else { break };
        g.apply(&a);
        for it in g.chain.clone() {
            // seulement à son arrivée : une cible permise peut changer de camp ensuite (758.1)
            if !deja.insert(g.it(it).id) {
                continue;
            }
            let (c, n, t) = (g.it(it).ctrl, g.it(it).name.clone(), g.it(it).chosen.clone());
            for u in t {
                if let Some(o) = g.obj(u) {
                    if g.on_board(o) && g.o(o).ctrl != c && !g.targetable(o, Some(c)).unwrap() {
                        *vus.lock().unwrap().entry(format!("CIBLE [{n}]")).or_default() += 1;
                    }
                }
            }
        }
    }
}

/// Choix qui ne ciblent pas : répartition des dégâts de combat, et Whirlwind (« each player », 355.10.e).
const PAS_DES_CIBLES: [&str; 2] = ["ask damage_pick ", "ask whirlwind_pick "];

#[test]
fn aucune_carte_ne_vise_ruin_runner() {
    let vus: Vus = Default::default();
    let noms: Vec<String> = registry().impls.keys().cloned().collect();
    let n: i64 = std::env::var("RB_INCIBLABLE").ok().and_then(|x| x.parse().ok()).unwrap_or(2);
    let fils = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(2);
    std::thread::scope(|sc| {
        for k in 0..fils {
            let (noms, vus) = (&noms, &vus);
            sc.spawn(move || {
                for (i, nom) in noms.iter().enumerate().filter(|(i, _)| i % fils == k) {
                    for g in 0..n {
                        joue(nom, i as i64 * 100 + g, g % 2 == 0, vus);
                    }
                }
            });
        }
    });
    let vus = vus.lock().unwrap();
    // la sonde voit bien les choix : les dégâts de combat, eux, désignent Ruin Runner
    assert!(vus.keys().any(|k| k.starts_with(PAS_DES_CIBLES[0])), "la sonde ne voit rien");
    let fautes: Vec<String> = vus
        .iter()
        .filter(|(k, _)| !PAS_DES_CIBLES.iter().any(|p| k.starts_with(p)))
        .map(|(k, v)| format!("{v} x {}", k.chars().take(200).collect::<String>()))
        .collect();
    assert!(fautes.is_empty(), "{} choix interdits :\n{}", fautes.len(), fautes.join("\n"));
}

/// Son propre joueur peut toujours le choisir, et les autres unités adverses restent ciblables.
#[test]
fn les_autres_cibles_restent() {
    let s = setup(71800000, "meta");
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(RandomAgent::new(1)), Box::new(RandomAgent::new(2))];
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 1, false, 8, Arc::new(Counters::default()));
    g.advance(false);
    let me = g.tp;
    g.p[me].pool_e = 40;
    g.p[me].pool_p.add("A", 30);
    let mut poser = |n: &str, p: usize| {
        let o = g.new_obj(n, p, false);
        g.enter_board(o, p, Loc::Base, true);
        g.o(o).uid as i64
    };
    let (a_moi, a_lui, autre) = (poser("Ruin Runner", me), poser("Ruin Runner", 1 - me), poser("Pakaa Cub", 1 - me));
    let c = g.new_obj("Encore", me, false);
    g.o_mut(c).zone = Some(Zone::Hand);
    g.p[me].hand.push(c);
    let vises: BTreeSet<i64> = riftbound::actions::card_choices(&mut g, me, c, "hand", false, false, true)
        .unwrap()
        .iter()
        .flat_map(|ch| ch.g("tg").list().iter().map(|u| u.int()).collect::<Vec<_>>())
        .collect();
    assert!(vises.contains(&a_moi) && vises.contains(&autre) && !vises.contains(&a_lui), "{vises:?}");
}
