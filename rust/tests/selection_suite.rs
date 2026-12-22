//! Réglages `jetons` et `renote` de la recherche du tour (2026-12-22, `ai::recherche::turn_search`).
//! `jetons` : un coup qui nomme un jeton créé pendant la suite est prévu, puis joué tel quel. `renote` : les meilleures
//! suites sont renotées dans des mondes neufs sans tirage de plus dans le générateur de l'agent.
use std::sync::Arc;

use riftbound::ai::{level_opts, CfgV, SearchAgent};
use riftbound::game::{Agent, Counters, Game};
use riftbound::outils::empreinte::repr_value;
use riftbound::outils::exp_search::{agents, setup};
use riftbound::value::Value;

fn partie(graine: i64, version: &str) -> Game {
    let s = setup(graine, "meta");
    let ag = agents(graine, &s, version, version).into_iter().map(|x| Box::new(x) as Box<dyn Agent>).collect();
    Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), graine as i128, false, 8, Arc::new(Counters::default()))
}

fn nomme(v: &Value, uid: i64) -> bool {
    match v {
        Value::Tuple(l) | Value::List(l) => l.iter().any(|x| nomme(x, uid)),
        _ => *v == Value::from(uid),
    }
}

fn ia(reglages: &[(&str, f64)]) -> SearchAgent {
    let mut o = level_opts(8);
    for (k, v) in reglages {
        o.cfg.set(k, CfgV::Num(*v));
    }
    SearchAgent::new(5, o)
}

/// Joue `n` décisions au niveau 7 et donne à `f` chaque décision « main » à plus de 2 coups.
fn positions(graine: i64, n: usize, mut f: impl FnMut(&mut Game, &riftbound::game::Decision)) {
    let mut g = partie(graine, "niv7");
    for _ in 0..n {
        let Some(d) = g.advance(false) else { break };
        if d.kind == "main" && d.options.as_ref().unwrap().len() > 2 {
            f(&mut g, &d);
        }
        let mut a = g.agents[d.player].clone_box();
        let act = a.decide(&mut g, &d).unwrap();
        g.agents[d.player] = a;
        g.apply(&act);
    }
}

#[test]
fn les_jetons_du_tour_sont_prevus() {
    // coups prévus qui nomment un objet pas encore créé : (sans, avec le réglage)
    let mut vus = [0, 0];
    let mut joues = 0;
    for graine in 71000100..71000112 {
        if vus[1] >= 2 {
            break; // assez de cas (chaque partie coûte ~20 s)
        }
        positions(graine, 60, |g, d| {
            for (i, r) in [&[("jetons", 0.0)][..], &[("jetons", 1.0)][..]].into_iter().enumerate() {
                let mut a = ia(r);
                let n0 = g.counters.obj.load(std::sync::atomic::Ordering::Relaxed) as i64;
                let premier = a.decide(g, d).unwrap();
                let plan = a.tplan.clone().map(|t| t.1).unwrap_or_default();
                let Some(k) = plan.iter().position(|x| (n0 + 1..n0 + 10).any(|u| nomme(x, u))) else { continue };
                vus[i] += 1;
                // la suite se joue-t-elle telle quelle dans une partie réelle ?
                let mut c = g.clone_game();
                c.agents = riftbound::game::Agents(a.policies(d.player));
                c.apply(&premier);
                let mut suite = plan[..=k].iter();
                for _ in 0..200 {
                    let Some(dd) = c.advance(false) else { break };
                    let moi = dd.kind == "main" && dd.player == d.player;
                    let act = if moi {
                        let Some(x) = suite.next() else { break };
                        if !dd.options.as_ref().unwrap().contains(x) {
                            break;
                        }
                        joues += suite.len().eq(&0) as i32;
                        x.clone()
                    } else {
                        let mut p = c.agents[dd.player].clone_box();
                        p.decide(&mut c, &dd).unwrap()
                    };
                    c.apply(&act);
                }
                riftbound::ai::set_counters(g, (n0 as u32, g.counters.item.load(std::sync::atomic::Ordering::Relaxed)));
            }
        });
    }
    println!("prévus sans / avec : {vus:?}, joués : {joues}");
    assert_eq!(vus[0], 0, "sans le réglage, aucun coup sur un jeton du tour n'est prévu");
    assert!(vus[1] > 0 && joues > 0, "avec : prévus {}, joués {joues}", vus[1]);
}

#[test]
fn renoter_est_reproductible_et_ne_tire_rien_de_plus() {
    let mut notes = 0;
    positions(71000100, 25, |g, d| {
        let joue = |g: &mut Game, r: &[(&str, f64)]| {
            let mut a = ia(r);
            a.noter = true;
            let x = a.decide(g, d).unwrap();
            let note = a.note.as_ref().unwrap().1;
            let plan = a.tplan.clone().map(|t| t.1).unwrap_or_default();
            let s = std::iter::once(&x).chain(&plan).map(|v| repr_value(g, v)).collect::<Vec<_>>();
            ((s, note), a.rng.getrandbits(30))
        };
        let (sans, r0) = joue(g, &[]);
        let (un, r1) = joue(g, &[("renote", 12.0)]);
        let (deux, r2) = joue(g, &[("renote", 12.0)]);
        assert_eq!((&un, r1), (&deux, r2), "même graine, même suite");
        assert_eq!(r0, r1, "aucun tirage de plus dans le générateur de l'agent");
        notes += (sans.1 != un.1) as i32;
    });
    assert!(notes > 0, "la note retenue tient compte des mondes neufs");
}
