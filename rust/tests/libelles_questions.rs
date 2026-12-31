//! Libellés des questions `promising_play` et `new_choices` (`choice_label`) : le joueur lit des noms de cartes et des phrases, jamais une clé
//! interne (« pick = (111, 0) », « pyke = True »). `variantes.rs` ne regarde que les coups joués de la main.
//! La langue est commune au processus : tout passe par un seul test.
use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use riftbound::actions::{activate, play_card, repeat_instances, spell_variants};
use riftbound::cards::registry;
use riftbound::cards_helpers::{choice_label, unit_play_choices};
use riftbound::game::{Agent, Counters, Decision, Game, Res, Zone, O};
use riftbound::lang;
use riftbound::map;
use riftbound::outils::exp_search::setup;
use riftbound::spec::spec;
use riftbound::value::{Loc, Map, Value};

/// Joueur humain qui note le libellé des réponses proposées et prend la première.
#[derive(Clone, Default)]
struct Lecteur(Arc<Mutex<Vec<(String, Vec<String>)>>>);

impl Agent for Lecteur {
    fn choose(&mut self, g: &mut Game, _pid: usize, kind: &str, options: &[Value], _ctx: &Map) -> Res<usize> {
        let noms = options
            .iter()
            .map(|o| match o {
                Value::Map(m) => choice_label(g, m),
                Value::Opt(o) => o.label.clone(),
                o => format!("{o:?}"),
            })
            .collect();
        self.0.lock().unwrap().push((kind.into(), noms));
        Ok(0)
    }
    fn decide(&mut self, _g: &mut Game, _d: &Decision) -> Res<Value> {
        unreachable!("le test joue lui-même les coups")
    }
    fn every_choice(&self) -> bool {
        true
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// Partie à la phase principale, mains et défausses vides, joueurs riches.
fn partie() -> (Game, usize, Lecteur) {
    let s = setup(71800000, "akali");
    let l = Lecteur::default();
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(l.clone()), Box::new(l.clone())];
    let mut g =
        Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 71800000, false, 8, Arc::new(Counters::default()));
    while g.advance(false).unwrap().kind != "main" {
        g.apply(&Value::Tuple(vec!["pass".into()]));
    }
    for p in 0..2 {
        g.p[p].hand.clear();
        g.p[p].trash.clear();
        g.p[p].pool_e = 30;
        g.p[p].pool_p.add("A", 20);
        g.p[p].xp = 10;
    }
    let me = g.tp;
    (g, me, l)
}

fn pose(g: &mut Game, nom: &str, pid: usize, loc: Loc) -> O {
    let o = g.new_obj(nom, pid, false);
    g.enter_board(o, pid, loc, true)
}

fn range(g: &mut Game, nom: &str, pid: usize, z: Zone) -> O {
    let o = g.new_obj(nom, pid, false);
    g.o_mut(o).zone = Some(z);
    match z {
        Zone::Hand => g.p[pid].hand.push(o),
        Zone::Trash => g.p[pid].trash.push(o),
        _ => g.p[pid].deck.insert(0, o),
    }
    o
}

fn joue(g: &mut Game, pid: usize, nom: &str, ch: Map) {
    let c = range(g, nom, pid, Zone::Hand);
    play_card(g, pid, c, "hand", map! { free = true }.merged(&ch), true).unwrap();
}

/// Libellés de la question `kind`, sans clé interne.
fn lus(l: &Lecteur, kind: &str) -> Vec<String> {
    let v: Vec<String> = l.0.lock().unwrap().iter().filter(|q| q.0 == kind).flat_map(|q| q.1.clone()).collect();
    assert!(v.iter().all(|x| propre(x)), "{kind} : {v:?}");
    v
}

fn propre(x: &str) -> bool {
    !x.contains('=') && !x.contains("True") && !x.contains("False") && !x.contains("None") && !x.contains("{}")
}

fn promising(nom: &str) -> Vec<String> {
    let (mut g, me, l) = partie();
    g.p[1 - me].deck.clear();
    pose(&mut g, "Shipyard Skulker", me, Loc::Base);
    pose(&mut g, "Playful Phantom", 1 - me, Loc::Base);
    range(&mut g, "Legion Rearguard", me, Zone::Trash);
    range(&mut g, "Stalwart Poro", me, Zone::Trash);
    for _ in 0..5 {
        range(&mut g, nom, me, Zone::Deck);
    }
    joue(&mut g, me, "Promising Future", Map::new());
    g.resolve_top().unwrap();
    lus(&l, "promising_play")
}

fn questions(en: bool) {
    let t = |fr: &'static str, an: &'static str| if en { an } else { fr };
    let a = |v: &[String], x: &str| assert!(v.iter().any(|l| l.contains(x)), "« {x} » absent de {v:?}");

    let v = promising("Heedless Resurrection");
    a(&v, "Legion Rearguard");
    a(&v, "Stalwart Poro");
    a(&v, t("en détruisant Shipyard Skulker", "killing Shipyard Skulker"));
    a(&promising("Pyke, Dockside Butcher"), t("avec le coût supplémentaire", "paying the additional cost"));
    a(&promising("Legion Rearguard"), t("avec Accelerate", "with Accelerate"));
    let v = promising("Downstage Dramatics"); // [Repeat] sans cible
    a(&v, t("répété", "repeated"));
    assert!(v.iter().all(|l| !l.contains(t("cible", "target"))), "{v:?}");
    a(&promising("Rocket Barrage"), t("cible répétée ", "repeat target ")); // [Repeat] avec cible

    // Temptation : la destination de la répétition se lit aussi
    let (mut g, me, _) = partie();
    let u = pose(&mut g, "Mega-Mech", 1 - me, Loc::Bf(0));
    let u = Value::Tuple(vec![g.o(u).uid.into()]);
    let ch = map! { tg = u.clone(), dest = Loc::Base, rep2 = true, tg2 = u, dest2 = Loc::Bf(1) };
    let lieu = &g.bfs[1].name;
    a(&[choice_label(&g, &ch)], &if en { format!("repeat to {lieu}") } else { format!("répétition vers {lieu}") });

    // Mystic Reversal prend Heedless Resurrection : deux unités à reprendre dans la défausse du nouveau contrôleur
    let (mut g, me, l) = partie();
    let mort = pose(&mut g, "Shipyard Skulker", me, Loc::Base);
    let pris = range(&mut g, "Legion Rearguard", me, Zone::Trash);
    for n in ["Legion Rearguard", "Stalwart Poro"] {
        range(&mut g, n, 1 - me, Zone::Trash);
    }
    let pick = Value::Tuple(vec![g.o(pris).uid.into(), g.o(pris).oid.into()]);
    let kill = g.o(mort).uid;
    joue(&mut g, me, "Heedless Resurrection", map! { kill = kill, pick = pick });
    let it = g.chain[0];
    let id = g.it(it).id;
    joue(&mut g, 1 - me, "Mystic Reversal", map! { item = id });
    g.resolve_top().unwrap();
    assert_eq!(lus(&l, "new_choices"), ["Legion Rearguard", "Stalwart Poro", t("garder les choix actuels", "keep the current choices")]);
}

/// Ce que le choix veut dire pour le joueur. Deux choix de même sens peuvent se lire pareil, les autres jamais. Même sens :
/// - deux exemplaires de la même carte dans la même zone hors du plateau (défausse, main) ; en jeu, le libellé numérote les homonymes ;
/// - une répétition qui ne diffère que par un coût additionnel : il ne se paie qu'une fois, avec le sort ;
/// - les numéros internes du moteur (`oid`, `mover_oid`). Le prix d'un [Repeat] donné (`_e`, `_reqs`) compte, lui.
fn sens(g: &Game, ch: &Map, repetition: bool) -> String {
    const COUTS: [&str; 7] = ["kill", "kills", "exh", "spend", "disc", "ret", "ret_gear"];
    let carte = |v: &Value| -> String {
        let Value::Int(u) = v else { return format!("{v:?}") };
        for (p, j) in g.p.iter().enumerate() {
            for (zone, l) in [("main", &j.hand), ("défausse", &j.trash)] {
                if let Some(&c) = l.iter().find(|&&c| g.o(c).uid as i64 == *u) {
                    return format!("{} ({zone} {p})", g.cname(c));
                }
            }
        }
        u.to_string()
    };
    let mut out: BTreeMap<String, String> = BTreeMap::new();
    for (k, v) in &ch.0 {
        let k: &str = k;
        if v.is_none() || matches!(v, Value::Bool(false)) || matches!(k, "oid" | "mover_oid" | "_key") || (repetition && COUTS.contains(&k)) {
            continue;
        }
        let t = match (k, v) {
            ("reps", v) => v.list().iter().map(|r| sens(g, r.map(), true)).collect::<Vec<_>>().join(" + "),
            ("pick", v) => carte(&v.list()[0]), // (uid, oid)
            (_, Value::List(l) | Value::Tuple(l)) => l.iter().map(carte).collect::<Vec<_>>().join(", "),
            (_, v) => carte(v),
        };
        out.insert(k.into(), t);
    }
    format!("{out:?}")
}

/// Toutes les unités et tous les sorts du registre, avec des ennemis à trois endroits et un [Repeat] donné : aucun libellé de choix ne montre
/// une clé interne, et deux choix de sens différents ne se lisent pas pareil (`sens`).
fn balayage() {
    let (mut g, me, _) = partie();
    for (n, l) in [("Mountain Drake", Loc::Base), ("Stalwart Poro", Loc::Base), ("Shipyard Skulker", Loc::Bf(0)), ("Playful Phantom", Loc::Bf(0)), ("Long Sword", Loc::Base)] {
        pose(&mut g, n, me, l);
    }
    for (n, l) in [("Playful Phantom", Loc::Base), ("Pit Rookie", Loc::Bf(0)), ("Vanguard Sergeant", Loc::Bf(1)), ("Mega-Mech", Loc::Bf(1)), ("Cloth Armor", Loc::Base)] {
        pose(&mut g, n, 1 - me, l);
    }
    g.bfs[0].ctrl = Some(me);
    g.bfs[1].ctrl = Some(1 - me);
    for n in ["Watchful Sentry", "Honest Broker", "Long Sword", "Hextech Ray"] {
        range(&mut g, n, me, Zone::Trash);
    }
    for n in ["Hextech Ray", "Stalwart Poro"] {
        range(&mut g, n, me, Zone::Hand);
    }
    // Temporal Portal activé : le prochain sort a un [Repeat] donné
    let portail = pose(&mut g, "Temporal Portal", me, Loc::Base);
    let u = Value::from(g.o(portail).uid);
    activate(&mut g, &u, 0, Map::new()).unwrap();
    g.resolve_top().unwrap();
    let (mut fautes, mut vues, mut donnes) = (vec![], 0, 0);
    for (nom, im) in &registry().impls {
        let c = g.new_obj(nom, me, false);
        g.o_mut(c).zone = Some(Zone::Hand);
        let chs: Vec<Map> = match spec(nom).type_.as_str() {
            "Unit" => unit_play_choices(&mut g, me, c, "deck", None).unwrap(),
            "Spell" => {
                let ctx = map! { hidden_bf = Value::None, card = c, src = "deck" };
                let f = if im.all_choices.is_none() { &im.choices } else { &im.all_choices };
                let base: Vec<Map> = if f.is_none() {
                    vec![Map::new()]
                } else {
                    f.call(&mut g, &[me.into(), ctx.clone().into()]).unwrap().list().iter().map(|m| m.map().clone()).collect()
                };
                let base = base.into_iter().take(60).collect();
                assert_eq!(repeat_instances(&mut g, me, c).unwrap().len(), 1, "{nom}");
                spell_variants(&mut g, me, c, im, base, &ctx, false).unwrap()
            }
            _ => continue,
        };
        vues += !chs.is_empty() as usize;
        donnes += chs.iter().any(|c| c.g("reps").truthy()) as usize;
        let mut m: BTreeMap<String, String> = BTreeMap::new();
        for ch in &chs {
            let l = choice_label(&g, ch);
            if !propre(&l) {
                fautes.push(format!("{nom} : {l}"));
                break;
            }
            let s = sens(&g, ch, false);
            let autre = m.entry(l.clone()).or_insert_with(|| s.clone());
            if *autre != s {
                fautes.push(format!("{nom} : « {l} » pour {autre} et {s}"));
                break;
            }
        }
    }
    assert!(vues > 600 && donnes > 200, "{vues} cartes, dont {donnes} avec un [Repeat] donné");
    assert!(fautes.is_empty(), "{} cartes :\n{}", fautes.len(), fautes.join("\n"));
}

#[test]
fn aucune_cle_interne_dans_les_libelles() {
    for en in [false, true] {
        lang::set_en(en);
        questions(en);
        balayage();
    }
    lang::set_en(false);
}
