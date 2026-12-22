//! Réglage `mull2` (2026-12-22) : mulligan qui ne renvoie que des cartes non-unités à 2 énergie ou moins.
use riftbound::ai::{heur_mulligan, Cfg, CfgV};
use riftbound::game::{Game, O};
use riftbound::outils::exp_search::{agents, setup};

fn partie(seed: i64) -> Game {
    let s = setup(seed, "meta");
    let ag = agents(seed, &s, "niv1", "niv1").into_iter().map(|x| Box::new(x) as Box<dyn riftbound::game::Agent>).collect();
    Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), seed as i128, false, 8, Default::default())
}

#[test]
fn mull2_renvoie_les_petites_non_unites() {
    let mut on = Cfg::new();
    on.set("mull2", CfgV::Num(1.0));
    let mut vus = 0;
    for seed in 74900000..74900020 {
        let mut g = partie(seed);
        let deck = g.p[0].deck.clone();
        let unite = |g: &Game, c: O| g.spec(c).type_ == "Unit";
        let petites: Vec<O> = deck.iter().copied().filter(|&c| !unite(&g, c) && g.spec(c).e <= 2).take(3).collect();
        let Some(u) = deck.iter().copied().find(|&c| unite(&g, c)) else { continue };
        let mut main = petites.clone();
        main.push(u);
        g.p[0].hand = main;
        let out = heur_mulligan(&on, &mut g, 0).unwrap();
        assert_eq!(out.len(), petites.len().min(2), "au plus 2, jamais l'unité");
        assert!(out.iter().all(|c| petites.contains(c)));
        let mut eteint = Cfg::new();
        eteint.set("mull2", CfgV::Num(0.0));
        let base = heur_mulligan(&Cfg::new(), &mut g, 0).unwrap();
        assert_eq!(heur_mulligan(&eteint, &mut g, 0).unwrap(), base, "éteint : règle d'avant");
        vus += out.len();
    }
    assert!(vus > 0, "aucun cas exercé");
}
