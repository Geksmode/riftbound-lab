//! Réplique adverse (`ai::replique`, réglage `rep`, 2026-12-23) : l'adversaire simulé cherche son tour.
use std::sync::Arc;

use riftbound::ai::replique::{borne, chance, note_de, sans_jumeaux, Replique};
use riftbound::ai::{counters, determinize, evaluate, level_opts, CfgV, PolicyAgent, SearchAgent};
use riftbound::game::{Agent, Agents, Counters, Decision, Game};
use riftbound::outils::exp_search::{agents, setup};
use riftbound::pyrandom::PyRandom;

/// Donne à `f` les décisions « main » à plus de 2 coups d'une partie de niveau 6, une sur `pas`, au plus `n`.
fn positions(graine: i64, pas: usize, n: usize, mut f: impl FnMut(&mut Game, &Decision)) {
    let s = setup(graine, "meta");
    let ag = agents(graine, &s, "niv6", "niv6").into_iter().map(|x| Box::new(x) as Box<dyn Agent>).collect();
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), graine as i128, false, 8, Arc::new(Counters::default()));
    let (mut vues, mut faites) = (0, 0);
    while faites < n {
        let Some(d) = g.advance(false) else { break };
        if d.kind == "main" && d.options.as_ref().unwrap().len() > 2 {
            if vues % pas == 0 {
                f(&mut g, &d);
                faites += 1;
            }
            vues += 1;
        }
        let mut a = g.agents[d.player].clone_box();
        let act = a.decide(&mut g, &d).unwrap();
        g.agents[d.player] = a;
        g.apply(&act);
    }
}

#[test]
fn chance_et_note_sont_inverses() {
    assert_eq!(chance(0.0), 0.5);
    assert!(chance(10000.0) > 0.999 && chance(-10000.0) < 0.001);
    for v in [-90.0, -12.5, 0.0, 3.0, 77.0] {
        assert!((note_de(chance(v)) - v).abs() < 1e-6, "{v}");
    }
}

#[test]
fn deux_positions_ecrasantes_gardent_leur_ordre() {
    // un plafond net donnait la même note à tous les coups d'une IA qui écrasait la partie : elle finissait son tour (graine 150000028)
    let v = [150.0, 199.0, 201.0, 260.0, 400.0, 900.0, 10000.0];
    for w in v.windows(2) {
        assert!(borne(w[0]) < borne(w[1]) && borne(-w[0]) > borne(-w[1]), "{w:?}");
        assert!(borne(w[1]) <= 250.0);
    }
    assert!(note_de(1.0) <= 250.0 && note_de(0.0) >= -250.0);
}

#[test]
fn dix_jetons_identiques_font_un_seul_deplacement() {
    use riftbound::cards_helpers::make_token;
    use riftbound::value::Loc;
    positions(71500005, 1, 1, |g, d| {
        let me = d.player;
        let compte = |o: &[riftbound::value::Value]| o.iter().filter(|a| a.list()[0].str() == "move" && a.list()[1].list().len() == 1).count();
        let avant = compte(&g.options_main(me).unwrap());
        for _ in 0..10 {
            make_token(g, "Recruit", me, Loc::Base, true).unwrap().unwrap();
        }
        let o = g.options_main(me).unwrap();
        let sans = sans_jumeaux(g, &o);
        assert!(compte(&o) >= avant + 20, "10 Recruit vers 2 battlefields");
        assert_eq!(compte(&sans), avant + 2, "un seul par battlefield");
        assert!(sans.iter().all(|a| o.contains(a)) && sans[0] == o[0]);
    });
}

#[test]
fn le_tour_cherche_vaut_au_moins_finir_son_tour() {
    let pol = PolicyAgent { cfg: Arc::new(level_opts(8).cfg), plan: None };
    let ags: Vec<Box<dyn Agent>> = vec![Box::new(pol.clone()), Box::new(pol.clone())];
    let rep = Replique { pol: &pol, ev: None, agents: &ags };
    let (mut mieux, mut total) = (0, 0);
    positions(71500001, 2, 12, |g, d| {
        let mut c = g.clone_game();
        c.agents = Agents(ags.iter().map(|a| a.clone_box()).collect());
        determinize(&mut c, d.player, &mut PyRandom::new(3));
        let mut f = c.clone_game();
        f.agents = Agents(ags.iter().map(|a| a.clone_box()).collect());
        f.apply(&d.options.as_ref().unwrap()[0]); // « end »
        riftbound::ai::rollout_policy(&mut f, 0, 600, Some(&pol.cfg));
        let fin = evaluate(&mut f, d.player, None);
        let mut t = rep.tour(c, d.player, None).unwrap();
        let cherche = evaluate(&mut t, d.player, None);
        assert!(cherche >= fin - 1e-6, "tour cherché {cherche} < fin de tour {fin}");
        assert!(t.winner.is_some() || t.turn_no > g.turn_no, "le tour est fini");
        mieux += (cherche > fin + 1e-6) as i32;
        total += 1;
    });
    assert!(total >= 6 && mieux * 2 >= total, "un coup utile dans au moins la moitié des positions ({mieux}/{total})");
}

#[test]
fn les_notes_rejugees_restent_a_l_echelle() {
    // une victoire dans quelques mondes seulement ne doit plus donner une note de milliers de points
    let (mut vues, mut hautes) = (0, 0);
    for graine in [71500003, 71500004] {
        positions(graine, 4, 8, |g, d| {
            let mut a = SearchAgent::new(5, level_opts(8));
            a.noter = true;
            a.decide(g, d).unwrap();
            let Some((_, v, notes)) = a.note.clone() else { return };
            vues += 1;
            hautes += (v.abs() > 300.0) as i32;
            assert!(v.abs() <= 320.0 || v.abs() > 8000.0, "note entre les deux : {v}");
            assert!(notes.iter().all(|x| x.0 <= v + 1e-6), "aucun coup affiché au-dessus du coup choisi");
        });
    }
    assert!(vues >= 8, "{vues} positions, dont {hautes} gagnées ou perdues partout");
}

#[test]
fn la_partie_reelle_ne_bouge_pas() {
    positions(71500002, 3, 3, |g, d| {
        let mut o = level_opts(8);
        o.cfg.set("rep", CfgV::Num(0.5));
        let mut a = SearchAgent::new(5, o);
        let (avant, n0) = (riftbound::replay::snap(g).dump(), counters(g));
        let coup = a.decide(g, d).unwrap();
        assert!(d.options.as_ref().unwrap().contains(&coup));
        assert_eq!(avant, riftbound::replay::snap(g).dump());
        assert_eq!(n0, counters(g));
    });
}
