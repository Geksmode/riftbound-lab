//! `banc_deck` : variantes d'un deck contre une liste d'adversaires, mêmes graines pour toutes les variantes.
//!
//! ```text
//!   banc_deck <decks.json> <parties> <graine0> <joueur> <légendes séparées par ;> <sortie.csv> [processus]
//! ```
//! `decks.json` : tableau de `{key, legend, champion, main, runes, battlefields, sideboard}` (format de `check_decks`).
//! `joueur`, le même des deux côtés : « g:1 » = joueur glouton (`outils::valeur`, réglages permis : « g:0:mull3=0 »),
//! sinon une version d'`exp_search` (« niv8@plan=leg1 »). Adversaires : decks par défaut de leurs légendes.
//! Pour une graine : battlefields tirés au hasard (BO1, 485.5), chaque joueur commence une partie sur deux. Une ligne par
//! partie : deck,adversaire,graine,commence,score,tours,battlefield,battlefield adverse (score vide = erreur).
//! `RB_JOURNAL=<dossier>` : écrit aussi le journal de chaque partie (`<deck>_<adversaire>_<graine>.txt`), pour relire
//! comment une carte est jouée. `RB_REFUS=1` : l'adversaire refuse toujours de rejouer Dancing Grenade (l'IA accepte
//! toujours, ce qui surestime la carte).
use riftbound::game::{Agent, Decision, Game, Res, O};
use riftbound::outils::commun::args::{arg, procs};
use riftbound::outils::commun::resultats::sc;
use riftbound::outils::exp_search::{agents, Setup};
use riftbound::outils::{pool, valeur::Glouton, version};
use riftbound::plans::NoPlan;
use riftbound::pyrandom::PyRandom;
use riftbound::train::{default_decks, deck_arg, tload, validate, TDeck};
use riftbound::value::{Map, Value};
use std::io::Write;
use std::sync::Arc;

/// Adversaire qui refuse de rejouer Dancing Grenade.
#[derive(Clone)]
struct Refus(Box<dyn Agent>);

impl Agent for Refus {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        if kind == "may" && matches!(ctx.g("reason"), Value::Str(s) if &*s == "dancing_grenade") {
            return Ok(options.iter().position(|o| !o.truthy()).unwrap());
        }
        self.0.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        self.0.mulligan(g, pid)
    }
    fn start(&mut self, g: &mut Game) {
        self.0.start(g)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        self.0.decide(g, d)
    }
    fn every_choice(&self) -> bool {
        self.0.every_choice()
    }
    fn wide_choice(&self, card: &str) -> bool {
        self.0.wide_choice(card)
    }
    fn assigns(&self) -> bool {
        self.0.assigns()
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.len() < 6 {
        eprintln!("banc_deck <decks.json> <parties> <graine0> <joueur> <légendes;...> <sortie.csv> [processus]");
        std::process::exit(2);
    }
    let texte = std::fs::read_to_string(&a[0]).expect("fichier illisible");
    let j = riftbound::json::parse(&texte).expect("JSON illisible");
    let decks: Vec<(String, TDeck)> = j
        .arr()
        .iter()
        .map(|d| {
            let k = d.g("key").str().expect("key").to_string();
            let e = validate(d);
            assert!(e.is_empty(), "{k} : {}", e.join(" | "));
            (k, deck_arg(d, riftbound::train::g2).expect("deck"))
        })
        .collect();
    let (n, s0): (i64, i64) = (arg(&a, 1, "parties"), arg(&a, 2, "graine0"));
    let joueur = &a[3];
    let dd = default_decks();
    let advs: Vec<(String, TDeck)> = a[4]
        .split(';')
        .map(|v| {
            let l = dd.keys().find(|l| l.starts_with(v)).unwrap_or_else(|| panic!("légende inconnue : {v}"));
            (v.to_string(), tload(&dd[l]))
        })
        .collect();
    let mut taches = vec![];
    for g in 0..n {
        for o in 0..advs.len() {
            for d in 0..decks.len() {
                taches.push((g, o, d));
            }
        }
    }
    let mut f = std::io::BufWriter::new(std::fs::File::create(&a[5]).expect("sortie"));
    writeln!(f, "# {} · {joueur} · graines {s0}-{}", version::engine_md5(), s0 + n * advs.len() as i64 - 1).unwrap();
    let journal = std::env::var("RB_JOURNAL").ok().filter(|x| !x.is_empty());
    let refus = std::env::var("RB_REFUS").is_ok_and(|x| x == "1");
    let mut errs = 0;
    pool::imap(
        procs(&a, 6, 14),
        &taches,
        |&(g, o, d)| {
            let graine = s0 + g * advs.len() as i64 + o as i64; // une graine par (partie, adversaire)
            let premier = (g % 2) as usize;
            let mut r = PyRandom::new(graine as i128 * 104729);
            let tire = |x: &TDeck, r: &mut PyRandom| {
                let mut b = x.battlefields.clone();
                b.sort();
                x.with_bf(r.choice(&b))
            };
            let nom = &decks[d].0;
            let decks = [tire(&decks[d].1, &mut r), tire(&advs[o].1, &mut r)];
            let bfs = [decks[0].battlefield.clone(), decks[1].battlefield.clone()];
            let res = pool::attempt(|| {
                let listes = [decks[0].list(), decks[1].list()];
                let mut ag: Vec<Box<dyn Agent>> = match joueur.strip_prefix("g:") {
                    Some(m) => {
                        (0..2).map(|i| Box::new(Glouton::new(graine as i128 * 2 + i, m, 0.0)) as Box<dyn Agent>).collect()
                    }
                    None => {
                        let s = Setup { decks, plans: [Arc::new(NoPlan), Arc::new(NoPlan)], first: premier };
                        agents(graine, &s, joueur, joueur).into_iter().map(|x| Box::new(x) as Box<dyn Agent>).collect()
                    }
                };
                if refus {
                    let a = ag.pop().unwrap();
                    ag.push(Box::new(Refus(a)));
                }
                let g = riftbound::agents::play_game(&listes, ag, graine as i128, Some(premier), journal.is_some(), usize::MAX);
                if let Some(j) = &journal {
                    let nom = format!("{}_{}_{graine}.txt", nom.replace([' ', ':', ','], "-"), advs[o].0);
                    std::fs::write(std::path::Path::new(j).join(nom), g.lines.join("\n")).expect("journal");
                }
                (sc(g.winner, 0), g.turn_no)
            });
            (graine, premier, bfs, res)
        },
        |i, (graine, premier, bfs, res)| {
            let (_, o, d) = taches[i];
            let (s, t) = match res {
                Ok((s, t)) => (s.to_string(), t),
                Err(e) => {
                    errs += 1;
                    if errs <= 3 {
                        println!("ERREUR {} {graine} : {e}", advs[o].0);
                    }
                    (String::new(), 0)
                }
            };
            writeln!(f, "{},{},{graine},{},{s},{t},{},{}", decks[d].0, advs[o].0, (premier == 0) as u8, bfs[0], bfs[1]).unwrap();
            if i % 200 == 0 {
                f.flush().unwrap();
            }
            true
        },
    );
    f.flush().unwrap();
    println!("{} parties, {errs} erreurs", taches.len());
}
