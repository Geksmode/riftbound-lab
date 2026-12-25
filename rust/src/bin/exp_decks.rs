//! `exp_decks <decks.json> <parties> <graine0> <glouton|nivN> <tous|un> <sortie.tsv> [processus] [adversaire]` : compare
//! des LISTES de deck (les autres outils comparent des versions de l'IA). Outil à part, hors de la version du moteur.
//!
//! Entrée : tableau JSON de `{key, legend, champion, main, runes, battlefields}` (format de `check_decks`), listes validées
//! par `train::validate` (une liste refusée arrête tout). Les deux camps ont la même IA : le joueur glouton (`valeur`,
//! ≈ 0,1 s par partie, pour trier) ou un niveau de la table (« niv8 », pour confirmer).
//! Un « + » après l'IA (« glouton+ », « niv8+ ») ajoute les règles d'`Expert` aux deux camps.
//! - `tous` : chaque liste joue les MÊMES graines (même adversaire, mêmes battlefields tirés, même premier joueur) : écarts appariés ;
//! - `un` : la liste i joue ses propres graines (`graine0 + i × parties`), pour un plan factoriel de listes au hasard.
//! Adversaire : sans argument, tiré selon les parts de la méta d'après ban (`riftbound/decks/meta_parts.json`, légende du deck
//! testé exclue), avec son deck par défaut ; sinon une légende (début du nom). Graine paire : le deck testé commence.
//! `RB_JOURNAL=1` : écrit aussi le journal de chaque partie (`<sortie>.<clé>.<graine>.log`), pour voir comment l'IA joue une carte.
//! Sortie : une ligne par partie, `clé graine adversaire battlefield commence score tours`, première ligne = version du moteur.
use riftbound::ai::level_opts;
use riftbound::game::{Agent, Decision, Game, Res, O};
use riftbound::json::{self, Json};
use riftbound::outils::{exp_search::play_out, pool, valeur::Glouton, version::engine_md5};
use riftbound::plans::{plan_agent, NoPlan};
use riftbound::pyrandom::PyRandom;
use riftbound::value::{Map, Value};
use riftbound::train::{self, TDeck};
use std::io::Write;
use std::sync::Arc;

fn noms(d: &Json, k: &str) -> Vec<String> {
    d.get(k).map(|x| x.arr().iter().filter_map(|c| c.str().map(String::from)).collect()).unwrap_or_default()
}

fn agent(ia: &str, graine: i64, siege: i128) -> Box<dyn Agent> {
    if let Some(x) = ia.strip_suffix("+") {
        return Box::new(Expert(agent(x, graine, siege)));
    }
    if ia == "glouton" {
        return Box::new(Glouton::new(graine as i128 * 2 + siege, "1", 0.0));
    }
    let n = ia.strip_prefix("niv").and_then(|x| x.parse().ok()).expect("glouton ou nivN");
    Box::new(plan_agent(graine as i128 + 500000 * siege, Some(Arc::new(NoPlan)), Some(Arc::new(NoPlan)), level_opts(n)))
}

/// Règles d'expert pour les cartes bannies « jouables ce tour » (Runeblade Anvil, Akali, Brash), que l'IA perd le plus
/// souvent : Anvil d'abord, et seulement avec au moins 3 runes prêtes après l'avoir payée ; puis jouer l'unité ou l'équipement
/// banni avant le reste. Sert à mesurer si un mauvais chiffre vient de la liste ou du pilote. Les deux camps l'ont.
#[derive(Clone)]
struct Expert(Box<dyn Agent>);

impl Agent for Expert {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        self.0.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        self.0.mulligan(g, pid)
    }
    fn start(&mut self, g: &mut Game) {
        self.0.start(g)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let Some(opts) = d.options.as_ref().filter(|_| d.kind == "main") else { return self.0.decide(g, d) };
        let (me, pretes) = (d.player, g.p[d.player].runes.iter().filter(|r| !g.r(**r).exhausted).count());
        let nom = |z: &[O], v: &Value| z.iter().find(|&&c| Value::from(g.o(c).uid) == *v).map(|&c| (g.cname(c).to_string(), matches!(riftbound::spec::specs()[g.cname(c)].type_.as_str(), "Unit" | "Gear")));
        let joue = |a: &Value, src: &str| match a {
            Value::Tuple(t) if t.len() == 4 && t[0].opt_str() == Some("play") && t[2].opt_str() == Some(src) => {
                nom(if src == "banish" { &g.p[me].banish } else { &g.p[me].hand }, &t[1])
            }
            _ => None,
        };
        let banni: Vec<Value> = opts.iter().filter(|a| joue(a, "banish").is_some_and(|x| x.1)).cloned().collect();
        let anvil = |a: &Value| joue(a, "hand").is_some_and(|x| x.0 == "Runeblade Anvil");
        let reste: Vec<Value> = if !banni.is_empty() {
            banni
        } else if pretes >= 4 && opts.iter().any(anvil) {
            return Ok(opts.iter().find(|a| anvil(a)).unwrap().clone());
        } else {
            opts.iter().filter(|a| !anvil(a)).cloned().collect()
        };
        if reste.len() == 1 {
            return Ok(reste[0].clone());
        }
        self.0.decide(g, &Decision { kind: d.kind, player: d.player, options: Some(reste) })
    }
    fn every_choice(&self) -> bool {
        self.0.every_choice()
    }
    fn wide_choice(&self, card: &str) -> bool {
        self.0.wide_choice(card)
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.len() < 6 {
        eprintln!("exp_decks <decks.json> <parties> <graine0> <glouton|nivN> <tous|un> <sortie.tsv> [processus] [adversaire]");
        std::process::exit(2);
    }
    let (n, s0): (i64, i64) = (a[1].parse().expect("parties"), a[2].parse().expect("graine0"));
    let (ia, un) = (a[3].as_str(), a[4] == "un");
    let procs: usize = a.get(6).map(|x| x.parse().expect("processus")).unwrap_or(4);
    let j = json::parse(&std::fs::read_to_string(&a[0]).expect("fichier de decks")).expect("JSON");
    let decks: Vec<TDeck> = j
        .arr()
        .iter()
        .map(|d| {
            let err = train::validate(d);
            let cle = d.get("key").and_then(|k| k.str()).unwrap_or("?").to_string();
            assert!(err.is_empty(), "{cle} : {}", err.join(" | "));
            TDeck {
                legend: d.get("legend").and_then(|x| x.str()).unwrap().to_string(),
                champion: d.get("champion").and_then(|x| x.str()).map(String::from),
                main: noms(d, "main"),
                runes: noms(d, "runes"),
                battlefields: noms(d, "battlefields"),
                battlefield: String::new(),
                sideboard: vec![],
                key: cle,
                extra_legends: vec![],
            }
        })
        .collect();
    let dd = train::default_decks();
    let parts: Vec<(String, f64)> = match a.get(7) {
        Some(v) => vec![(dd.keys().find(|l| l.starts_with(v.as_str())).expect("légende inconnue").clone(), 1.0)],
        None => {
            let p = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../riftbound/decks/meta_parts.json");
            let m = json::parse(&std::fs::read_to_string(p).expect("meta_parts.json")).expect("JSON");
            let l = m.get("parts").expect("parts").arr().iter().map(|x| (x.arr()[0].str().unwrap().to_string(), x.arr()[1].num().unwrap()));
            l.filter(|(l, _)| *l != decks[0].legend && dd.contains_key(l)).collect()
        }
    };
    let total: f64 = parts.iter().map(|x| x.1).sum();
    assert!(total > 0.0, "aucune part de méta lue");
    let taches: Vec<(usize, i64)> =
        (0..decks.len()).flat_map(|i| (0..n).map(move |k| (i, s0 + k + if un { i as i64 * n } else { 0 }))).collect();
    let mut f = std::io::BufWriter::new(std::fs::File::create(&a[5]).expect("sortie"));
    writeln!(f, "# {} {ia}", engine_md5()).unwrap();
    let journal = std::env::var("RB_JOURNAL").is_ok();
    let mut errs = 0;
    pool::imap(
        procs,
        &taches,
        |&(i, s)| {
            pool::attempt(|| {
                let mut r = PyRandom::new(s as i128 * 104729);
                let mut x = r.random() * total;
                let adv = parts.iter().find(|p| { x -= p.1; x < 0.0 }).unwrap_or(&parts[parts.len() - 1]);
                let o = train::tload(&dd[&adv.0]);
                let mut ob = o.battlefields.clone();
                ob.sort();
                let (kb, kq) = (r.randrange(3) as usize, r.choice(&ob).clone());
                let bf = decks[i].battlefields[kb % decks[i].battlefields.len()].clone();
                let ag = vec![agent(ia, s, 0), agent(ia, s, 1)];
                let prem = s.rem_euclid(2) as usize;
                let l = [decks[i].with_bf(&bf).list(), o.with_bf(&kq).list()];
                let g = if journal { riftbound::agents::play_game(&l, ag, s as i128, Some(prem), true, usize::MAX) } else { play_out(l, ag, s, prem) };
                if journal {
                    std::fs::write(format!("{}.{}.{s}.log", a[5], decks[i].key), g.lines.join("\n")).expect("journal");
                }
                let sc = match g.winner { Some(0) => 1.0, Some(1) => 0.0, _ => 0.5 };
                format!("{}\t{s}\t{}\t{bf}\t{}\t{sc}\t{}", decks[i].key, adv.0, 1 - prem, g.turn_no)
            })
        },
        |_, r| {
            match r {
                Ok(l) => writeln!(f, "{l}").unwrap(),
                Err(e) => { errs += 1; if errs <= 3 { eprintln!("ERREUR {e}") } }
            }
            true
        },
    );
    f.flush().unwrap();
    println!("{} parties, {errs} erreurs, {} adversaires possibles", taches.len(), parts.len());
}
