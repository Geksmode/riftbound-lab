//! Observateurs de la partie (2026-12-18, étape 4 de `docs/wiki/pages/architecture.md`) : le moteur ne connaît ni
//! la table (`train`), ni l'enregistreur de replays (`replay_rec`), ni la sonde des combats (`probe`), ni l'IA. Il
//! garde leurs données (types ci-dessous) et appelle leurs crochets, que chaque couche enregistre elle-même avant de
//! s'allumer sur une partie : mêmes appels, au même endroit et dans le même ordre qu'avant (même graine = même partie).
use std::sync::OnceLock;

use crate::game::{Game, O};
use crate::json::Json;
use crate::value::{Map, Value};

/// Cartes vues depuis un deck (`seen_log`).
#[derive(Clone, Debug)]
pub struct Seen {
    pub ev: String,
    pub pid: usize,
    pub owner: usize,
    pub it: Option<u32>,
    pub src: Option<String>,
    pub uids: Vec<u32>,
    pub names: Vec<String>,
}

/// Ajouts de `TGame` à la partie : journal de la table, dernier vrai choix de l'IA, cartes vues, combats gagnés.
#[derive(Clone, Debug, Default)]
pub struct TableExt {
    pub buf: Vec<(i64, String)>,
    pub last_ai_step: Option<usize>,
    pub last_ai_label: Option<String>,
    pub ask_seen: Option<Seen>,
    pub seen_log: Vec<Seen>,
    pub cw: Vec<i64>,
}

/// Ce que `RecGame` ajoute à une partie : images, notes en attente, décision en attente, mulligans.
#[derive(Clone, Default)]
pub struct RecExt {
    pub frames: Vec<Json>,
    pub pending: Vec<String>,
    pub pdec: Option<Json>,
    /// `g.mull` : joueur -> {hand, out}, dans l'ordre d'insertion
    pub mull: Vec<(usize, Json)>,
}

/// Une entrée de `Game._asklog` : (type, nombre d'options, indice de la réponse, valeur simple).
pub type AskLog = (String, usize, Option<usize>, Option<Value>);

/// Crochets de la table d'entraînement (`TGame`), appelés seulement quand `g.tg` est posé.
pub struct CrochetsTable {
    pub log: fn(&mut Game, &str),
    pub draw: fn(&mut Game, usize, O),
    pub ask_pre: fn(&mut Game, usize, &[Value]),
    pub ask_post: fn(&mut Game, usize, &str, &[Value], &Value),
    pub emit: fn(&mut Game, &str, &Map),
}

/// Crochets de la sonde des combats, appelés seulement quand `active()` est vrai dans le fil courant.
pub struct CrochetsSonde {
    pub active: fn() -> bool,
    pub start_showdown: fn(&mut Game, usize),
    pub combat_damage: fn(&mut Game),
    pub combat_end: fn(&mut Game),
}

static TABLE: OnceLock<CrochetsTable> = OnceLock::new();
static REC: OnceLock<fn(&mut Game, &str)> = OnceLock::new();
static SONDE: OnceLock<CrochetsSonde> = OnceLock::new();

/// Enregistrés par `train` avant de poser `g.tg` (une seule fois ; les suivantes ne changent rien).
pub fn enregistrer_table(c: CrochetsTable) {
    let _ = TABLE.set(c);
}
/// Enregistré par `replay_rec` avant de poser `g.rec`.
pub fn enregistrer_rec(f: fn(&mut Game, &str)) {
    let _ = REC.set(f);
}
/// Enregistrés par `probe::start`.
pub fn enregistrer_sonde(c: CrochetsSonde) {
    let _ = SONDE.set(c);
}

/// Crochets de la table : `g.tg` n'est posé que par `train`, qui les a enregistrés.
pub fn table() -> &'static CrochetsTable {
    TABLE.get().expect("g.tg posé sans crochets de la table (observateurs::enregistrer_table)")
}
/// Crochet de l'enregistreur : `g.rec` n'est posé que par `replay_rec`, qui l'a enregistré.
pub fn rec() -> fn(&mut Game, &str) {
    *REC.get().expect("g.rec posé sans crochet de l'enregistreur (observateurs::enregistrer_rec)")
}
/// La sonde, si elle est allumée dans ce fil.
pub fn sonde() -> Option<&'static CrochetsSonde> {
    SONDE.get().filter(|s| (s.active)())
}
