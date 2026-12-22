//! Réglages des réactions `react_plan` et `react_mix` (2026-12-22), allumés au niveau 8 seulement.
use riftbound::ai::{counters, level_opts, rollout_policy, rollout_suite, set_counters, CfgV, PolicyAgent, SearchAgent};
use riftbound::game::{Agent, Agents, Game};
use riftbound::outils::exp_search::{agents, play, setup};
use riftbound::pyrandom::PyRandom;
use riftbound::value::Value;

fn pol() -> Agents {
    Agents(vec![Box::new(PolicyAgent::new()), Box::new(PolicyAgent::new())])
}

/// Première décision « main », au tour `tour` ou après, où la politique joue autre chose que « end ».
fn position(seed: i64, tour: i64) -> (Game, usize, Vec<Value>) {
    let s = setup(seed, "meta");
    let ag = agents(seed, &s, "niv1", "niv1").into_iter().map(|x| Box::new(x) as Box<dyn Agent>).collect();
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), seed as i128, false, 8, Default::default());
    g.agents = pol();
    let p = PolicyAgent::new();
    for _ in 0..2000 {
        let d = g.advance(false).expect("partie finie trop tôt");
        let a = p.decide_pol(&mut g, &d).unwrap();
        if d.kind == "main" && g.turn_no >= tour && a.list()[0].str() != "end" {
            return (g, d.player, d.options.unwrap());
        }
        g.apply(&a);
    }
    panic!("position introuvable");
}

#[test]
fn la_simulation_suit_la_suite_prevue() {
    let (g, me, _) = position(73000100, 5);
    let end: Value = Value::Tuple(vec!["end".into()]);
    let apres = |suite: Option<&[Value]>| {
        let n0 = counters(&g); // compteur d'identifiants partagé entre les copies
        let mut c = g.clone_game();
        c.agents = pol();
        match suite {
            Some(s) => rollout_suite(&mut c, 0, 600, None, me, s),
            None => rollout_policy(&mut c, 0, 600, None),
        }
        set_counters(&g, n0);
        (c.turn_no, riftbound::replay::snap(&mut c).dump())
    };
    let politique = apres(None);
    let fini = apres(Some(std::slice::from_ref(&end)));
    assert_eq!(apres(Some(&[])), politique, "suite vide : la politique");
    assert_eq!(fini.0, politique.0, "même instant d'arrêt");
    assert_ne!(fini.1, politique.1, "la suite « end » finit le tour sans jouer les coups de la politique");
    let illegal = Value::Tuple(vec!["play".into(), Value::Int(999_999)]);
    assert_eq!(apres(Some(&[illegal, end])), politique, "coup illégal : la politique reprend la main");
}

#[test]
fn react_mix_est_borne() {
    let (g, me, opts) = position(73000100, 5);
    let mut a = SearchAgent::new(1, level_opts(8));
    assert_eq!((a.mix_react, a.suite_react.len()), (0.0, 0));
    let mut change = false;
    for o in &opts {
        let mut note = |m: f64| {
            a.mix_react = m;
            a.one(&g, me, o, &mut PyRandom::new(7), Some(7)).unwrap()
        };
        let (v0, v) = (note(0.0), note(0.35));
        assert!((v - v0).abs() <= 0.35 * 40.0 + 1e-6, "{v0} -> {v}");
        change |= v != v0;
    }
    assert!(change, "react_mix ne change aucune note");
}

/// Partie entière avec les deux réglages : elle finit, et la même graine donne la même partie.
#[test]
fn partie_entiere_reproductible() {
    let regl = |n: i64| ["react_plan", "react_mix"].map(|k| level_opts(n).cfg.get(k).cloned());
    assert_eq!(regl(8), [Some(CfgV::Num(1.0)), Some(CfgV::Num(0.35))], "allumés au niveau 8");
    assert_eq!(regl(7), [None, None], "éteints en dessous");
    let f = || {
        let p = play(73000101, "meta", "niv8", "niv8@react_plan=0,react_mix=0");
        (p.w, p.turns, p.tm[0].len(), p.tm[1].len())
    };
    let x = f();
    assert!(x.0.is_some());
    assert_eq!(x, f());
}
