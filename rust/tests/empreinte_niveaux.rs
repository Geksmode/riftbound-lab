//! Empreinte des décisions de l'IA de la table aux niveaux 1, 6, 7 et 8 (2026-12-18, étape 8 de
//! `docs/wiki/pages/architecture.md`). `empreinte` (empreinte.json) ne couvre que la recherche « old » et « turn » sans
//! réglage ; ce test couvre les réglages réels de la table (`ai::level_opts` : `wild`, `turn_w`, `react_n`, `ambush`,
//! `tie_react`, règles `vod_*`) et les plans des légendes, pour qu'une refonte de l'IA ne change pas son jeu sans le
//! savoir.
//!
//! Chaque ligne de `data/empreinte_niveaux.txt` : `niveau graine md5 décisions`. Le MD5 porte sur les `NMAX` premières
//! décisions (joueur, type, coup, comme `empreinte`) puis le score à cet instant.
//! Changement voulu du jeu de l'IA : `RB_EMPREINTE_MAJ=1 cargo test --release --test empreinte_niveaux` réécrit le fichier.
use std::sync::Arc;

use riftbound::ai::level_opts;
use riftbound::game::{Agent, Counters, Game};
use riftbound::outils::empreinte::repr_value;
use riftbound::outils::exp_search::setup;
use riftbound::outils::md5::Md5;
use riftbound::outils::py::PyVal;
use riftbound::plans::plan_agent;

/// (niveau, graine)
const PARTIES: [(i64, i64); 6] = [(1, 930001), (6, 930002), (6, 930003), (7, 930004), (8, 930005), (8, 930006)];
const NMAX: i64 = 120;

fn partie(level: i64, seed: i64) -> (String, i64) {
    let s = setup(seed, "defaut");
    let ag: Vec<Box<dyn Agent>> = (0..2)
        .map(|i| {
            Box::new(plan_agent(
                seed as i128 + 500000 * i as i128,
                Some(s.plans[i].clone()),
                Some(s.plans[1 - i].clone()),
                level_opts(level),
            )) as Box<dyn Agent>
        })
        .collect();
    let mut g = Game::new(
        &[s.decks[0].list(), s.decks[1].list()],
        ag,
        Some(s.first),
        seed as i128,
        false,
        riftbound::spec::VICTORY as i64,
        Arc::new(Counters::default()),
    );
    for pid in 0..2 {
        let mut a = std::mem::replace(&mut g.agents[pid], Box::new(riftbound::game_events::FirstChoice));
        a.start(&mut g);
        g.agents[pid] = a;
    }
    let (mut h, mut n) = (Md5::new(), 0i64);
    while n < NMAX {
        let Some(d) = g.advance(false) else { break };
        let ph = g.agents[d.player].clone_box();
        let mut a = std::mem::replace(&mut g.agents[d.player], ph);
        let r = a.decide(&mut g, &d);
        g.agents[d.player] = a;
        let Ok(act) = r else { break };
        h.update(format!("({}, {}, {})", d.player, PyVal::Str(d.kind.to_string()).py_repr(), repr_value(&g, &act)).as_bytes());
        g.apply(&act);
        n += 1;
    }
    h.update(format!("({:?}, {}, [{}, {}])", g.winner, g.turn_no, g.p[0].points, g.p[1].points).as_bytes());
    (h.hexdigest(), n)
}

#[test]
fn empreinte_niveaux() {
    let lignes: Vec<String> = std::thread::scope(|sc| {
        let hs: Vec<_> = PARTIES.iter().map(|&(l, s)| sc.spawn(move || (l, s, partie(l, s)))).collect();
        hs.into_iter()
            .map(|h| {
                let (l, s, (m, n)) = h.join().unwrap();
                format!("{l} {s} {m} {n}")
            })
            .collect()
    });
    let fichier = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/data/empreinte_niveaux.txt");
    let obtenu = lignes.join("\n") + "\n";
    if std::env::var("RB_EMPREINTE_MAJ").is_ok_and(|v| v == "1") {
        std::fs::write(fichier, &obtenu).unwrap();
        return;
    }
    let attendu = std::fs::read_to_string(fichier).expect("tests/data/empreinte_niveaux.txt absent : RB_EMPREINTE_MAJ=1");
    let diff: Vec<String> = attendu
        .lines()
        .zip(obtenu.lines())
        .filter(|(a, b)| a != b)
        .map(|(a, b)| format!("attendu {a}\n   obtenu {b}"))
        .collect();
    assert!(diff.is_empty() && attendu == obtenu, "décisions de l'IA changées :\n{}", diff.join("\n"));
}
