//! Aides génériques de `cards.py` (tout sauf les cartes du pool) : valeur des unités, cibles, prédicats, coûts
//! (`parse_cost`...), capacités (`ability`, `equip_ability_cost`, `empower_ability`), jetons, Disarm, Deflect,
//! contrôle des decks et cartes faites seulement de mots-clés (`register_auto`).
//!
//! Conventions propres à ce module (en plus de `docs/memoire/portage-rust.md`) :
//! - un prédicat de cible Python `P_x(g, it, o)` existe en fonction Rust `p_x(g, it, o)` et en valeur `p_x_v()`
//!   (`Value::func`, arguments `[Item, Obj]`, comme `Game::legal` l'appelle) ;
//! - un coût d'`ability()` s'écrit `Cost::Text("1 energy and 1 calm rune")`, `Cost::Parts(e, reqs)` ou
//!   `Cost::Fn(f)` (f(g, pid, obj, choice) -> `(e, reqs)`) ;
//! - les `Req` rangés dans une valeur sont des listes de domaines (`game_costs::reqs_to_value` / `reqs_of`).

use crate::actions::cost_value;
use crate::game_costs::Req;
use crate::value::{Map, Value};

mod choices;
mod core_cards;
mod costs;
mod keywords;
mod targets;
mod tokens;

pub use choices::*;
pub use core_cards::*;
pub use costs::*;
pub use keywords::*;
pub use targets::*;
pub use tokens::*;

/// Coût d'une capacité (`cost=` de `ability()` / `equip=` / `empower=` d'`Impl`).
#[derive(Clone, Debug)]
pub enum Cost {
    /// pas de coût (`None` ou '')
    None,
    /// texte imprimé : '1 energy and 1 calm rune'
    Text(String),
    /// tuple (énergie, reqs)
    Parts(i64, Vec<Req>),
    /// fonction f(g, pid, obj, choice) -> (e, reqs)
    Fn(Value),
}

impl From<&str> for Cost {
    fn from(s: &str) -> Self {
        Cost::Text(s.to_string())
    }
}

impl Cost {
    /// la fonction de coût f(g, pid, obj, choice) -> (e, list(reqs))
    fn func(self) -> Value {
        let (e, reqs) = match self {
            Cost::Fn(f) => return f,
            Cost::None => (0, vec![]),
            Cost::Text(t) => parse_cost(&t),
            Cost::Parts(e, r) => (e, r),
        };
        Value::func("cost", move |_g, _a| Ok(cost_value(e, &reqs)))
    }
}

/// Arguments d'`ability(name, ...)` (valeurs par défaut de Python : timing 'main', rien d'autre).
#[derive(Clone, Debug)]
pub struct AbilityArgs {
    pub cost: Cost,
    pub timing: &'static str,
    pub exhaust: bool,
    pub xp: i64,
    pub kill_self: bool,
    /// resolve(g, item) ; None : ne fait rien
    pub resolve: Value,
    /// choices(g, pid, obj) -> [choice]
    pub choices: Value,
    /// liste de prédicats, ou None
    pub preds: Value,
    /// can(g, pid, obj) -> bool
    pub can: Value,
    /// extra_cost(g, pid, obj, choice) : coûts non-ressources (peut renvoyer le choix modifié, voir `actions`)
    pub extra_cost: Value,
    /// les autres clés (`**extra` de Python : printed_e, ignore_deflect, all_choices, can_extra...)
    pub extra: Map,
}

impl Default for AbilityArgs {
    fn default() -> Self {
        AbilityArgs {
            cost: Cost::None,
            timing: "main",
            exhaust: false,
            xp: 0,
            kill_self: false,
            resolve: Value::None,
            choices: Value::None,
            preds: Value::None,
            can: Value::None,
            extra_cost: Value::None,
            extra: Map::new(),
        }
    }
}

/// Champs d'`Impl` rendus par `parse_keywords` (dict Python `fields`).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct KwFields {
    pub timing: Option<&'static str>,
    pub accelerate: bool,
    pub hidden: bool,
    pub ambush: bool,
    pub quickdraw: bool,
    /// None : pas de clé 'kw' (aucun mot-clé statique)
    pub kw: Option<Map>,
}

/// Paquet donné à `deck_problems` : un dict de deck, ou une liste de noms.
#[derive(Clone, Debug)]
pub enum DeckArg {
    Dict { legend: Option<String>, champion: Option<String>, main: Vec<String>, runes: Vec<String>, battlefields: Vec<String> },
    Names(Vec<String>),
}
