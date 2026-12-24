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
mod commun;
use riftbound::outils::commun::args::{arg, procs};
use riftbound::outils::commun::resultats::sc;
use riftbound::outils::{pool, version};
use riftbound::pyrandom::PyRandom;
use riftbound::train::TDeck;
use std::io::Write;

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.len() < 6 {
        eprintln!("banc_deck <decks.json> <parties> <graine0> <joueur> <légendes;...> <sortie.csv> [processus]");
        std::process::exit(2);
    }
    let decks = commun::lire_decks(&a[0]);
    let (n, s0): (i64, i64) = (arg(&a, 1, "parties"), arg(&a, 2, "graine0"));
    let joueur = &a[3];
    let advs = commun::adversaires(&a[4]);
    let mut taches = vec![];
    for g in 0..n {
        for o in 0..advs.len() {
            for d in 0..decks.len() {
                taches.push((g, o, d));
            }
        }
    }
    let mut f = std::io::BufWriter::new(std::fs::File::create(&a[5]).expect("sortie"));
    let joueur_a = std::env::var("RB_JOUEUR_A").unwrap_or_else(|_| joueur.to_string());
    let contre = if joueur_a == *joueur { joueur.to_string() } else { format!("{joueur_a} contre {joueur}") };
    writeln!(f, "# {} · {contre} · graines {s0}-{}", version::engine_md5(), s0 + n * advs.len() as i64 - 1).unwrap();
    let journal = std::env::var("RB_JOURNAL").ok().filter(|x| !x.is_empty());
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
                let ag = commun::joueurs(graine, decks, premier, [&joueur_a, joueur]);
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
