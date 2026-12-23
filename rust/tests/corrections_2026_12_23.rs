//! Corrections de l'audit du 2026-12-23 (`docs/wiki/pages/nuit-2026-12-23.md`), chacune sous sa clé (`ordre2`, `choix`, `mull3`), et battlefield de l'IA en BO3.
use std::sync::Arc;

use riftbound::ai::choix::choisir;
use riftbound::ai::mulligan_appris;
use riftbound::game::{Agent, Counters, Decision, Game, O};
use riftbound::outils::exp_search::{agents, setup};
use riftbound::value::{Loc, Map, Value};
use riftbound::vod::{est_sort_de_combat, sert_a_l_attaque};

fn partie(graine: i64, version: &str) -> Game {
    let s = setup(graine, "meta");
    let ag = agents(graine, &s, version, version).into_iter().map(|x| Box::new(x) as Box<dyn Agent>).collect();
    Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), graine as i128, false, 8, Arc::new(Counters::default()))
}

/// Donne à `f` les décisions « main » d'une partie, jusqu'à ce qu'elle renvoie true.
fn cherche(graine: i64, version: &str, mut f: impl FnMut(&mut Game, &Decision) -> bool) -> bool {
    let mut g = partie(graine, version);
    while let Some(d) = g.advance(false) {
        if d.kind == "main" && f(&mut g, &d) {
            return true;
        }
        let mut a = g.agents[d.player].clone_box();
        let act = a.decide(&mut g, &d).unwrap();
        g.agents[d.player] = a;
        g.apply(&act);
    }
    false
}

fn genre(a: &Value) -> &str {
    a.list()[0].str()
}

#[test]
fn ordre2_reconnait_un_bonus_sur_un_attaquant() {
    // un sort de combat qui vise une unité, et un déplacement de cette même unité vers un battlefield
    let trouve = (71700000..71700012).any(|s| {
        cherche(s, "niv6", |g, d| {
            let o = d.options.as_ref().unwrap();
            for a in o.iter().filter(|a| genre(a) == "play" && est_sort_de_combat(g, a)) {
                let Some(Value::Map(m)) = a.list().get(3) else { continue };
                let (Some(Value::List(tg)) | Some(Value::Tuple(tg))) = m.get("tg") else { continue };
                if tg.len() != 1 {
                    continue;
                }
                let mv = o.iter().find(|v| {
                    genre(v) == "move" && v.list()[2].opt_loc().is_some_and(|l| matches!(l, Loc::Bf(_))) && v.list()[1].list().contains(&tg[0])
                });
                if let Some(mv) = mv {
                    assert!(!sert_a_l_attaque(g, a, mv, false), "sans la clé : jamais reconnu");
                    assert!(sert_a_l_attaque(g, a, mv, true), "avec : le sort attend l'attaque");
                    return true;
                }
            }
            false
        })
    });
    assert!(trouve, "aucun cas exercé");
}

#[test]
fn choix_defausse_d_abord_la_carte_injouable() {
    let mut g = partie(71700200, "niv6");
    g.advance(false);
    let me = g.tp;
    let runes = g.p[me].runes.len() as i32;
    let toutes: Vec<O> = g.p[me].hand.iter().chain(g.p[me].deck.iter()).copied().collect();
    let chere = toutes.iter().copied().max_by_key(|&c| g.spec(c).e).unwrap();
    let petite = toutes.iter().copied().filter(|&c| g.spec(c).type_ == "Unit").min_by_key(|&c| g.spec(c).e).unwrap();
    assert!(g.spec(chere).e > runes + 4, "{} coûte {}", g.cname(chere), g.spec(chere).e);
    g.p[me].hand = vec![petite, chere];
    let o = [Value::Obj(petite), Value::Obj(chere)];
    assert_eq!(choisir(&mut g, me, "discard", &o, &Map::new()).unwrap(), Some(1));
    assert_eq!(choisir(&mut g, me, "inconnu", &o, &Map::new()).unwrap(), None, "le reste va à heur_choose");
}

#[test]
fn mull3_renvoie_au_plus_deux_cartes_de_sa_main() {
    let mut vus = 0;
    for s in 0..12 {
        let mut g = partie(71700300 + s, "niv6");
        g.advance(false);
        for pid in 0..2 {
            let out = mulligan_appris(&g, pid).expect("légende méta dans la table");
            assert!(out.len() <= 2 && out.iter().all(|c| g.p[pid].hand.contains(c)));
            vus += out.len();
        }
    }
    assert!(vus > 0);
}

#[test]
fn bf_appris_choisit_parmi_ceux_qui_restent() {
    use riftbound::plans_legendes::{bf_appris, META};
    let dd = riftbound::train::default_decks();
    let mut vus = 0;
    for (lg, k) in &dd {
        let bfs = riftbound::train::tload(k).battlefields;
        let Some(premier) = bf_appris(lg, &bfs) else {
            assert!(!META.contains(&lg.as_str()) || lg.starts_with("Akali") || lg.starts_with("LeBlanc"), "{lg} : absent de la table");
            continue;
        };
        assert!(bfs.contains(&premier), "{lg} : {premier}");
        // manche suivante : le battlefield d'une manche gagnée est retiré (486.5)
        let reste: Vec<String> = bfs.iter().filter(|b| **b != premier).cloned().collect();
        let second = bf_appris(lg, &reste).expect("un des deux autres");
        assert!(reste.contains(&second));
        vus += 1;
    }
    assert!(vus >= 28, "{vus} decks");
    assert_eq!(bf_appris("Légende inconnue", &["x".to_string()]), None);
}
