//! Boucle de partie des outils : `while True: d = g.advance() ... g.apply(ag[d.player].decide(g, d))`.
use crate::game::{Agent, Counters, DeckList, Decision, Game};
use crate::value::Value;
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

/// Décision de l'agent de `d.player`. Pendant sa décision l'agent est sorti de la partie ; une copie tient sa place :
/// en Python, `g.agents` reste l'agent lui-même, et l'IA copie la partie réelle avec ses agents.
pub fn decider(g: &mut Game, d: &Decision) -> crate::game::Res<Value> {
    let ph = g.agents[d.player].clone_box();
    let mut a = std::mem::replace(&mut g.agents[d.player], ph);
    let r = a.decide(g, d);
    g.agents[d.player] = a;
    r
}

/// Joue la partie jusqu'à sa fin (ou `max_pas` appels à `advance`).
/// - `avant(g, d)` est appelé après `advance`, avant la décision ; `false` arrête la partie ;
/// - `apres(g, d, action)` est appelé après la décision, avant `apply`.
///
/// Une décision en erreur arrête la partie (sans `apply`).
pub fn jouer(
    g: &mut Game,
    max_pas: usize,
    mut avant: impl FnMut(&mut Game, &Decision) -> bool,
    mut apres: impl FnMut(&mut Game, &Decision, &Value),
) {
    for _ in 0..max_pas {
        let Some(d) = g.advance(false) else { break };
        if !avant(g, &d) {
            break;
        }
        let Ok(act) = decider(g, &d) else { break };
        apres(g, &d, &act);
        g.apply(&act);
    }
}

/// `jouer` sans crochets ni limite.
pub fn jouer_simple(g: &mut Game) {
    jouer(g, usize::MAX, |_, _| true, |_, _, _| {});
}
