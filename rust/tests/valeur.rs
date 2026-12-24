//! Valeur apprise d'une position (`ai::valeur`, réglage `val`, 2026-12-23) : modèle livré avec le moteur, critères, branchement.
use std::sync::Arc;

use riftbound::ai::valeur::{modele, note, traits, D, NJ};
use riftbound::ai::{evaluate, level_opts, CfgV, Ev, SearchAgent};
use riftbound::game::{Agent, Counters, Decision, Game};
use riftbound::outils::exp_search::{agents, setup};

/// Donne à `f` le début de chaque tour (première décision « main ») d'une partie de niveau 6, au plus `n` tours.
fn debuts(graine: i64, n: usize, mut f: impl FnMut(&mut Game, &Decision)) {
    let s = setup(graine, "meta");
    let ag = agents(graine, &s, "niv6", "niv6").into_iter().map(|x| Box::new(x) as Box<dyn Agent>).collect();
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), graine as i128, false, 8, Arc::new(Counters::default()));
    let (mut tour, mut faits) = (-1, 0);
    while faits < n {
        let Some(d) = g.advance(false) else { break };
        if d.kind == "main" && g.turn_no != tour {
            tour = g.turn_no;
            f(&mut g, &d);
            faits += 1;
        }
        let mut a = g.agents[d.player].clone_box();
        let act = a.decide(&mut g, &d).unwrap();
        g.agents[d.player] = a;
        g.apply(&act);
    }
}

#[test]
fn les_deux_joueurs_voient_la_meme_position() {
    let mut vus = 0;
    debuts(71600001, 14, |g, d| {
        let (moi, lui) = (note(g, d.player, 1).unwrap(), note(g, 1 - d.player, 1).unwrap());
        assert!(moi.is_finite() && (moi + lui).abs() < 1e-9, "{moi} et {lui}");
        assert_eq!(moi, modele(1).logit(g).unwrap() / riftbound::ai::replique::PENTE);
        vus += 1;
    });
    assert!(vus >= 8);
}

#[test]
fn les_criteres_lisent_la_position() {
    debuts(71600002, 12, |g, d| {
        let x = traits(g).unwrap();
        assert_eq!(x.len(), D);
        for (j, pid) in [d.player, 1 - d.player].into_iter().enumerate() {
            let f = &x[j * NJ..(j + 1) * NJ];
            let pl = &g.p[pid];
            assert_eq!(f[..8].iter().sum::<f64>(), 1.0, "un seul score");
            assert_eq!(f[pl.points.clamp(0, 7) as usize], 1.0);
            assert_eq!(f[19], pl.runes.len() as f64);
            assert_eq!(f[20], pl.hand.len() as f64);
            assert_eq!(f[8], g.bfs.iter().filter(|b| b.ctrl == Some(pid)).count() as f64);
            let pretes = pl.runes.iter().filter(|&&r| !g.r(r).exhausted).count();
            assert_eq!(f[35], pretes as f64);
        }
    });
}

#[test]
fn val_remplace_la_somme_de_criteres() {
    let (sans, avec) = (Ev::tuned(), Ev { val: 1, ..Ev::tuned() });
    let mut differents = 0;
    debuts(71600003, 10, |g, d| {
        let (a, b) = (evaluate(g, d.player, Some(&sans)), evaluate(g, d.player, Some(&avec)));
        assert_eq!(b, note(g, d.player, 1).unwrap());
        differents += (a != b) as i32;
    });
    assert!(differents >= 5);
    // le réglage arrive jusqu'à l'agent
    let mut o = level_opts(8);
    o.cfg.set("val", CfgV::Num(1.0));
    assert_eq!(SearchAgent::new(1, o).ev.map(|e| e.val), Some(1));
}

#[test]
fn une_liste_du_fichier_contre_un_deck_meta() {
    use riftbound::outils::valeur::setup_liste;
    use riftbound::train::{default_decks, tload, TDeck};
    let akali = tload(&default_decks()["Akali, Rogue Assassin"]);
    let listes: Vec<TDeck> = (0..3).map(|i| TDeck { key: format!("liste {i}"), ..akali.clone() }).collect();
    let mut vus = std::collections::BTreeSet::new();
    for s in 0..200 {
        let (x, siege) = setup_liste(s, &listes);
        assert_eq!(x.decks[siege].legend, "Akali, Rogue Assassin");
        assert!(akali.battlefields.contains(&x.decks[siege].battlefield));
        assert_ne!(x.decks[1 - siege].legend, "Akali, Rogue Assassin", "pas de miroir");
        let (y, siege2) = setup_liste(s, &listes);
        assert_eq!((siege, x.first, &x.decks[siege].key), (siege2, y.first, &y.decks[siege].key), "même graine, même partie");
        vus.insert((siege, x.first, x.decks[siege].key.clone()));
    }
    assert_eq!(vus.len(), 12, "chaque liste, à chaque place, en premier et en second");
}
