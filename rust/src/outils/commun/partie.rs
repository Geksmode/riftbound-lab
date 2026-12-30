//! Boucle de partie des outils : `while True: d = g.advance() ... g.apply(ag[d.player].decide(g, d))`.
pub use crate::agents::{decider, jouer};
use crate::game::{Agent, Counters, DeckList, Game};
use std::sync::Arc;

/// Partie neuve, sans journal, victoire standard (`Game::new(..., false, VICTORY, compteurs)`).
pub fn nouvelle(decks: &[DeckList; 2], agents: Vec<Box<dyn Agent>>, first: Option<usize>, seed: i128, compteurs: Arc<Counters>) -> Game {
    Game::new(decks, agents, first, seed, false, crate::spec::VICTORY as i64, compteurs)
}

/// `a.start(g)` pour chaque agent (l'agent sort de la partie le temps de son appel).
pub fn demarrer_agents(g: &mut Game) {
    for pid in 0..2 {
        let mut a = std::mem::replace(&mut g.agents[pid], Box::new(crate::game_events::FirstChoice));
        a.start(g);
        g.agents[pid] = a;
    }
}

/// `jouer` sans crochets ni limite.
pub fn jouer_simple(g: &mut Game) {
    jouer(g, usize::MAX, |_, _| true, |_, _, _| {});
}
