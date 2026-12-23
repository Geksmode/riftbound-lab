//! Poids selon le trait (cfg `ev_fin`, 2026-12-22) et instant où la recherche note une position : `rollout_policy` à
//! l'horizon 0, puis à l'horizon 2 (`h_mix`). Les poids doivent être appris sur ces positions-là (mode `fin` de `texel_gen`).
use riftbound::ai::{ev, evaluate, level_opts, rollout_policy, CfgV, Ev, PolicyAgent, SearchAgent};
use riftbound::game::{Agent, Game};
use riftbound::outils::exp_search::{play, setup, version};
use riftbound::value::Value;

fn partie(seed: i64) -> Game {
    let s = setup(seed, "meta");
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(PolicyAgent::new()), Box::new(PolicyAgent::new())];
    Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), seed as i128, false, 8, Default::default())
}

fn agents_poses(c: &mut Game) {
    c.agents = riftbound::game::Agents(vec![Box::new(PolicyAgent::new()), Box::new(PolicyAgent::new())]);
}

#[test]
fn la_note_est_prise_au_debut_du_tour_adverse() {
    let (mut n0, mut n2, mut runes) = (0, 0, 0usize);
    for seed in 71000000..71000010 {
        let mut g = partie(seed);
        for _ in 0..400 {
            let Some(d) = g.advance(false) else { break };
            if d.kind == "main" && g.extra_turns.is_empty() {
                let (me, t) = (d.player, g.turn_no);
                let mut c = g.clone_game();
                agents_poses(&mut c);
                c.apply(&Value::Tuple(vec!["end".into()]));
                rollout_policy(&mut c, 0, 600, None);
                if c.winner.is_none() && c.extra_turns.is_empty() {
                    // tour suivant, phase principale de l'adversaire : redressé, tenues marquées, runes reçues, carte piochée
                    assert_eq!((c.turn_no, c.tp, c.stage), (t + 1, 1 - me, "main"));
                    assert!((0..c.bfs.len()).all(|b| c.bfs[b].ctrl != Some(1 - me) || c.bfs[b].scored.contains(&(1 - me))));
                    // (une réaction jouée pendant ces phases peut recycler une rune : pas toujours une de plus)
                    runes += (c.p[1 - me].runes.len() > g.p[1 - me].runes.len() || c.p[1 - me].rune_deck.is_empty()) as usize;
                    n0 += 1;
                    rollout_policy(&mut c, 2, 600, None);
                    if c.winner.is_none() && c.turn_no == t + 4 {
                        // trois tours simulés (adversaire, moi, adversaire) : c'est de nouveau à `me` de jouer
                        assert_eq!((c.tp, c.stage), (me, "main"));
                        n2 += 1;
                    }
                }
            }
            let Ok(act) = PolicyAgent::new().decide(&mut g, &d) else { break };
            g.apply(&act);
        }
    }
    println!("horizon 0 : {n0} positions, runes reçues dans {runes} ; horizon 2 : {n2} au tour t+4");
    assert!(n0 > 200 && n2 * 2 > n0 && runes * 10 > n0 * 9, "{n0} {n2} {runes}");
}

fn ia(ev_fin: Option<f64>) -> SearchAgent {
    let mut o = level_opts(8);
    if let Some(x) = ev_fin {
        o.cfg.set("ev_fin", CfgV::Num(x));
    }
    SearchAgent::new(1, o)
}

/// Éteint : mêmes poids qu'avant, à l'identique. Allumé : poids selon le trait, `ambush` gardé dans les deux jeux.
#[test]
fn reglage_ev_fin() {
    assert!(level_opts(8).cfg.get("ev_fin").is_none(), "éteint par défaut");
    // `val: 1` : valeur apprise, allumée au niveau 8 depuis le 2026-12-23 (elle remplace alors ces poids)
    let attendu = Ev { amb_hold: Some(0.5), val: 1, ..ev().clone() };
    assert_eq!(ia(None).ev, Some(attendu.clone()));
    assert_eq!(ia(Some(0.0)).ev, Some(attendu));
    let e = ia(Some(1.0)).ev.unwrap();
    let a = e.actif.as_ref().expect("poids du joueur actif");
    assert_eq!((e.amb_hold, a.0.amb_hold), (Some(0.5), Some(0.5)));
    assert_eq!((e.rune, a.0.rune), (Ev::fin().rune, Ev::fin().actif.unwrap().0.rune));
    // « niv8@ev_fin=1 » accepté par exp_search et sprt
    assert_eq!(version("niv8@ev_fin=1").4.num("ev_fin", 0.0), 1.0);
}

/// La note reste opposée d'un joueur à l'autre, et le trait compte.
#[test]
fn note_opposee_et_trait() {
    let (mut n, mut change) = (0, 0);
    let w = Ev::fin();
    for seed in 71000020..71000024 {
        let mut g = partie(seed);
        while let Some(d) = g.advance(false) {
            let v = evaluate(&mut g, 0, Some(&w));
            assert!((v + evaluate(&mut g, 1, Some(&w))).abs() < 1e-9);
            let tp = g.tp;
            g.tp = 1 - tp;
            change += (evaluate(&mut g, 0, Some(&w)) != v) as usize;
            g.tp = tp;
            n += 1;
            let Ok(act) = PolicyAgent::new().decide(&mut g, &d) else { break };
            g.apply(&act);
        }
    }
    assert!(n > 200 && change > n / 2, "{n} {change}");
}

/// Une partie entière avec le réglage, deux fois la même graine : même partie.
#[test]
fn partie_reproductible() {
    let v = "niv8@ev_fin=1,h_mix=0";
    let j = || {
        let p = play(71000030, "meta", v, v);
        (p.w, p.turns, p.tm[0].len(), p.tm[1].len())
    };
    assert_eq!(j(), j());
}
