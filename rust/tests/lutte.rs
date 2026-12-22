//! Réglage `lutte` (2026-12-21) : parties mxxtd3cb et mxxtju04 de l'utilisateur, l'IA de niveau 8 finissait son tour sans
//! rien jouer dès que toutes ses suites perdaient (même note partout). Départage entre défaites, jamais plus qu'un
//! tour gagné ni qu'une partie gagnée.
use riftbound::ai::{level_opts, CfgV, SearchAgent};
use riftbound::game::Game;
use riftbound::outils::exp_search::{agents, setup};

fn ia(lutte: f64) -> SearchAgent {
    let mut o = level_opts(8);
    o.cfg.set("lutte", CfgV::Num(lutte));
    SearchAgent::new(1, o)
}

fn perdue(tour: i64, runes: usize) -> Game {
    let s = setup(4100000, "defaut");
    let ag = agents(4100000, &s, "niv1", "niv1").into_iter().map(|x| Box::new(x) as Box<dyn riftbound::game::Agent>).collect();
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 4100000, false, 8, Default::default());
    while g.p[0].runes.len() < runes {
        let r = g.p[0].rune_deck.pop().unwrap();
        g.p[0].runes.push(r);
    }
    g.turn_no = tour;
    g.winner = Some(1);
    g
}

#[test]
fn une_defaite_se_departage() {
    let v = |a: &SearchAgent, t, r| a.value(&mut perdue(t, r), 0).unwrap();
    let (sans, avec) = (ia(0.0), ia(0.04));
    assert_eq!(v(&sans, 12, 2), v(&sans, 12, 8), "sans le réglage : même note pour toute défaite");
    assert!(v(&avec, 12, 8) > v(&avec, 12, 2), "avec : la meilleure position l'emporte");
    assert!(v(&avec, 13, 2) > v(&avec, 12, 8), "perdre un tour plus tard compte plus que la position");
    assert!(v(&avec, 12, 8) < -9000.0, "une défaite reste une défaite");
    let mut g = perdue(12, 8);
    avec.value(&mut g, 0).unwrap();
    assert_eq!(g.winner, Some(1), "la partie notée n'est pas modifiée");
}
