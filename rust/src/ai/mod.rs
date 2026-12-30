//! IA des deux decks (`ai.py`). Traduction ligne à ligne : mêmes tirages, mêmes copies, mêmes calculs flottants.
//!
//! SearchAgent : pour chaque décision de haut niveau (action principale, priorité, focus), chaque action légale est
//! essayée sur des copies de la partie, jouée jusqu'à l'horizon par la politique de simulation, et notée par
//! `evaluate`. L'information cachée est respectée : dans chaque copie, la main et les cartes cachées adverses sont
//! retirées au hasard parmi les cartes non vues, et les deux decks mélangés (`determinize`).
//! Tous les choix faits pendant la résolution (cibles, « you may »...) suivent les heuristiques de `choose`.
//!
//! Différences de forme avec Python (sans effet sur les parties) :
//! - `choose` renvoie l'indice de l'option (Python : l'option elle-même ; même option, la première égale) ;
//! - `except Exception` de Python (coup qui ne se rejoue pas dans un monde simulé) : le moteur Rust n'a pas
//!   d'exception hors de la fin de partie ; un tel coup y serait une panique (jamais vue dans le différentiel).
// Découpé le 2026-12-18 (déplacement pur, étape 5 de docs/wiki/pages/architecture.md) : réglages et outils ici,
// le reste dans les sous-modules ; tous les chemins `crate::ai::X` restent valides.
pub mod choix;
mod eval;
pub mod humain;
mod juge;
mod parade;
mod heur;
mod recherche;
mod niveaux;
mod politique;
pub mod replique;
pub mod valeur;
pub use eval::*;
pub use heur::*;
pub use juge::*;
pub use parade::*;
pub use recherche::*;
pub use niveaux::*;
pub use politique::*;

use std::collections::BTreeMap;
use std::sync::atomic::Ordering;
use std::sync::{Arc, OnceLock};

use crate::actions::{loc_of, py_repr};
use crate::game::{Agent, Agents, Decision, Game, Res, Zone, O};
use crate::plans::Plan;
use crate::pyrandom::PyRandom;
use crate::spec::Spec;
use crate::value::{is_bf, Loc, Map, Value};

// ---------------------------------------------------------------------- environnement
/// `os.environ.get(name)` : None hors d'un environnement (WebAssembly) ou si la variable est absente.
pub fn env_var(name: &str) -> Option<String> {
    #[cfg(target_arch = "wasm32")]
    {
        let _ = name;
        None
    }
    #[cfg(not(target_arch = "wasm32"))]
    {
        std::env::var(name).ok()
    }
}

/// `os.environ.get(name, default)`
pub fn env_or(name: &str, default: &str) -> String {
    env_var(name).unwrap_or_else(|| default.to_string())
}

/// `float(texte)` de Python (espaces autour acceptés).
pub(super) fn py_float(s: &str) -> f64 {
    s.trim().parse::<f64>().unwrap_or_else(|_| panic!("ValueError: could not convert string to float: {s:?}"))
}

pub const REACTIVE: [&str; 19] = [
    "Discipline",
    "Defy",
    "Not So Fast",
    "Back Off",
    "Block",
    "En Garde",
    "Ki Barrier",
    "Deathgrip",
    "Hidden Blade",
    "Stupefy",
    "Crumbling Sands",
    "Against the Odds",
    "Decree of Focus",
    "Sacrifice",
    "Long Sword",
    "Sterak's Gage",
    "Zhonya's Hourglass",
    "Vi, Peacekeeper",
    "Chakram Dancer",
];
// Tempo (2026-10-03) : à 6 points on est à portée de victoire, à 7 une tenue gagne. RB_TEMPO=0 rend l'ancienne IA.
pub const URGENT_SAMPLES: usize = 6;
// Réglages rejetés et retirés le 2026-12-18 (demande de l'utilisateur) : `ask_sim` (choix pendant la résolution par
// simulation courte, 2026-10-28, rejeté par la règle 9) et `spell_pre` (cibles et timing des sorts, on ne sait pas).
// Code relisible dans l'historique git (commit 334e170).
pub const DK_FODDER: [&str; 7] = [
    "Soaring Scout",
    "Honest Broker",
    "Watchful Sentry",
    "Black Rose Dignitary",
    "LeBlanc, Fragmented",
    "Lonely Poro",
    "Scuttle Crab",
];
pub const REACT_CANDS: usize = 6;

/// Poids de l'évaluation (`EV`, `EV_OLD` : dict Python ; `amb_hold` n'existe que si l'IA le pose).
#[derive(Clone, Debug, PartialEq)]
pub struct Ev {
    pub pts: f64,
    pub pts_hi: f64,
    pub bf: f64,
    pub fd: f64,
    pub hold_win: f64,
    pub unit0: f64,
    pub might: f64,
    pub cost: f64,
    pub on_bf: f64,
    pub card0: f64,
    pub card_e: f64,
    pub react: f64,
    pub react_kw: f64,
    pub rune: f64,
    pub leg_emp: f64,
    pub xp: f64,
    pub deck_low: f64,
    pub pts_ramp: f64,
    pub trick: f64,
    pub open: f64,
    pub amb_hold: Option<f64>,
    /// poids du joueur dont c'est le tour, s'ils diffèrent, et constante du trait (`Ev::fin`) ; None : mêmes poids
    pub actif: Option<Box<(Ev, f64)>>,
    /// cfg `val` : modèle appris qui remplace la somme de critères (`valeur`) ; 0 : aucun
    pub val: usize,
}

impl Ev {
    /// `EV_OLD`
    pub fn old() -> Ev {
        Ev {
            pts: 7.0,
            pts_hi: 4.0,
            bf: 3.0,
            fd: 1.8,
            hold_win: 40.0,
            unit0: 1.0,
            might: 0.8,
            cost: 0.12,
            on_bf: 0.4,
            card0: 1.4,
            card_e: 0.05,
            react: 2.0,
            react_kw: 0.0,
            rune: 0.9,
            leg_emp: 2.0,
            xp: 0.15,
            deck_low: 3.0,
            pts_ramp: 0.0,
            trick: 2.0,
            open: 1.0,
            amb_hold: None,
            actif: None,
            val: 0,
        }
    }
    /// `EV` (poids du réglage Texel du 2026-10-20, avant RB_EV et RB_TRICK)
    pub fn tuned() -> Ev {
        Ev {
            pts: 6.859,
            pts_hi: 10.36,
            bf: 1.077,
            fd: 5.353,
            hold_win: 4.39,
            unit0: 5.444,
            might: 3.137,
            cost: 0.4435,
            on_bf: -4.586,
            card0: -0.234,
            card_e: 1.026,
            react: 1.041,
            rune: 6.602,
            xp: 1.103,
            trick: 2.371,
            ..Ev::old()
        }
    }
    /// Poids selon le trait (2026-12-22, cfg `ev_fin`, éteint) : un jeu pour le joueur dont c'est le tour, un pour l'autre.
    /// Le niveau 8 note au début de la phase principale adverse (`rust/tests/ev_fin.rs`) ; vue de l'autre siège, c'est la
    /// position de l'ancien réglage Texel, donc des poids communs aux deux joueurs n'y gagnent rien de démontré (contrôle
    /// -0,007 ± 0,004). Appris par `riftbound/engine/texel/fit_fin.py` (modèle `trait`, 2 340 parties, graines 72000000 et
    /// 72100000) : log-loss du contrôle -0,011 ± 0,004. Même échelle que `tuned` (K commun) ; `fd`, `leg_emp`, `deck_low`
    /// gardés. La constante garde le niveau moyen de `tuned` des deux côtés du trait : sans elle, la note de `h_mix` prise
    /// à notre tour monterait d'environ 23 points contre celle de fin de tour, pour une borne de 40.
    pub fn fin() -> Ev {
        let actif = Ev {
            pts: 9.946,
            pts_hi: 10.164,
            bf: 4.633,
            hold_win: 8.063,
            unit0: 3.083,
            might: 3.374,
            cost: 1.4,
            on_bf: -11.148,
            card0: -2.485,
            card_e: 1.887,
            react: 0.729,
            rune: 5.053,
            xp: 3.428,
            trick: 3.907,
            ..Ev::tuned()
        };
        Ev {
            pts: 9.537,
            pts_hi: 11.866,
            bf: 4.679,
            hold_win: -9.127,
            unit0: 1.786,
            might: 3.183,
            cost: 0.738,
            on_bf: -8.407,
            card0: -3.046,
            card_e: 1.792,
            react: 0.963,
            rune: 4.408,
            xp: 4.947,
            trick: 3.422,
            actif: Some(Box::new((actif, 11.3))),
            ..Ev::tuned()
        }
    }
    /// Même changement aux deux jeux de poids (ou au seul, sans `actif`).
    pub(super) fn partout(&mut self, f: impl Fn(&mut Ev)) {
        f(self);
        if let Some(a) = self.actif.as_mut() {
            f(&mut a.0);
        }
    }
    /// clés de `EV` (ordre du dict Python)
    pub const KEYS: [&'static str; 20] = [
        "pts", "pts_hi", "bf", "fd", "hold_win", "unit0", "might", "cost", "on_bf", "card0", "card_e", "react",
        "react_kw", "rune", "leg_emp", "xp", "deck_low", "pts_ramp", "trick", "open",
    ];
    fn field(&mut self, k: &str) -> Option<&mut f64> {
        Some(match k {
            "pts" => &mut self.pts,
            "pts_hi" => &mut self.pts_hi,
            "bf" => &mut self.bf,
            "fd" => &mut self.fd,
            "hold_win" => &mut self.hold_win,
            "unit0" => &mut self.unit0,
            "might" => &mut self.might,
            "cost" => &mut self.cost,
            "on_bf" => &mut self.on_bf,
            "card0" => &mut self.card0,
            "card_e" => &mut self.card_e,
            "react" => &mut self.react,
            "react_kw" => &mut self.react_kw,
            "rune" => &mut self.rune,
            "leg_emp" => &mut self.leg_emp,
            "xp" => &mut self.xp,
            "deck_low" => &mut self.deck_low,
            "pts_ramp" => &mut self.pts_ramp,
            "trick" => &mut self.trick,
            "open" => &mut self.open,
            _ => return None,
        })
    }
    /// `w.get(k)`
    pub fn get(&self, k: &str) -> Option<f64> {
        if k == "amb_hold" {
            return self.amb_hold;
        }
        self.clone().field(k).map(|x| *x)
    }
    /// `w[k] = v` ; false si la clé n'existe pas
    pub fn set(&mut self, k: &str, v: f64) -> bool {
        if k == "amb_hold" {
            self.amb_hold = Some(v);
            return true;
        }
        match self.field(k) {
            Some(x) => {
                *x = v;
                true
            }
            None => false,
        }
    }
}

/// Réglages lus une fois dans l'environnement (variables globales de `ai.py`).
#[derive(Clone, Debug)]
pub struct Conf {
    pub tempo: bool,
    pub search: String,
    pub sh_extra: f64,
    pub turn_full: bool,
    pub pol_trick: bool,
    pub pol_react: bool,
    pub pol_ambush: f64,
    pub tie_react: bool,
    pub lazy_check: bool,
    /// `EV` (après RB_EV et RB_TRICK)
    pub ev: Ev,
}

/// Variables globales de `ai.py` (TEMPO, SEARCH, EV...).
pub fn conf() -> &'static Conf {
    static C: OnceLock<Conf> = OnceLock::new();
    C.get_or_init(|| {
        let mut ev = Ev::tuned();
        if env_var("RB_EV").as_deref() == Some("old") {
            ev = Ev::old();
        }
        if env_or("RB_TRICK", "1") == "0" {
            ev.trick = 0.0;
            ev.open = 0.0;
        }
        let amb = env_or("RB_AMBUSH", "0");
        Conf {
            tempo: env_or("RB_TEMPO", "1") != "0",
            search: env_or("RB_SEARCH", "sh"),
            sh_extra: py_float(&env_or("RB_SH_EXTRA", "1.0")),
            turn_full: env_or("RB_TURN_FULL", "1") != "0",
            pol_trick: env_or("RB_TRICK", "1") != "0",
            pol_react: env_or("RB_REACT", "1") != "0",
            pol_ambush: if amb.is_empty() { 0.0 } else { py_float(&amb) },
            tie_react: env_or("RB_TIE_REACT", "0") != "0",
            lazy_check: env_var("RB_LAZY_CHECK").as_deref() == Some("1"),
            ev,
        }
    })
}

/// `EV`
pub fn ev() -> &'static Ev {
    &conf().ev
}

/// Valeur d'une entrée de `cfg` (dict Python : nombre, texte ou poids `ev`).
#[derive(Clone, Debug, PartialEq)]
pub enum CfgV {
    Num(f64),
    Str(String),
    Ev(Vec<(String, f64)>),
}

impl CfgV {
    fn truthy(&self) -> bool {
        match self {
            CfgV::Num(x) => *x != 0.0,
            CfgV::Str(s) => !s.is_empty(),
            CfgV::Ev(v) => !v.is_empty(),
        }
    }
}

/// Toutes les clés de `Cfg`. Un nom mal écrit était accepté et jamais lu : l'IA jouait contre elle-même et la mesure disait « aucun
/// effet » (2026-12-30). `tests/reglages.rs` vérifie que la liste est exactement celle des clés lues par le code.
pub const REGLAGES: [&str; 56] = [
    "ambush", "choix", "cle2", "degats", "ev", "ev_fin", "gagne_net", "h_cle", "h_contre", "h_garde", "h_humain",
    "h_men_mix", "h_menace", "h_mix", "h_offre", "h_ordre", "h_replan", "h_truc", "jetons", "lutte", "mull2", "mull3",
    "mulligan", "open_ctx", "ordre2", "plan", "pol_keep", "pol_react", "pol_trick", "react_mix", "react_n",
    "react_plan", "react_utile", "renfort", "renote", "renote_k", "rep", "rep_d", "rep_k", "rep_voit",
    "respect_ambush", "tie_react", "turn_d", "turn_full", "turn_replan", "turn_w", "val", "vod_cles", "vod_dk",
    "vod_lache", "vod_moteur", "vod_nu", "vod_sab", "vod_sc", "voit", "wild",
];

/// `cfg` de SearchAgent (dict Python, ordre d'insertion).
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Cfg(pub Vec<(String, CfgV)>);

impl Cfg {
    pub fn new() -> Cfg {
        Cfg(vec![])
    }
    /// `cfg[k] = v` ; panique si aucun code ne lit `k` (`REGLAGES`)
    pub fn set(&mut self, k: &str, v: CfgV) {
        assert!(REGLAGES.contains(&k), "réglage inconnu : {k:?} (liste : ai::REGLAGES)");
        match self.0.iter_mut().find(|(x, _)| x == k) {
            Some(e) => e.1 = v,
            None => self.0.push((k.to_string(), v)),
        }
    }
    pub fn get(&self, k: &str) -> Option<&CfgV> {
        self.0.iter().find(|(x, _)| x == k).map(|(_, v)| v)
    }
    /// `cfg.get(k, default)` lu comme un nombre
    pub fn num(&self, k: &str, default: f64) -> f64 {
        match self.get(k) {
            None => default,
            Some(CfgV::Num(x)) => *x,
            Some(CfgV::Str(s)) => py_float(s),
            Some(CfgV::Ev(_)) => panic!("cfg[{k}] n'est pas un nombre"),
        }
    }
    /// `bool(cfg.get(k, default))`
    pub fn truthy(&self, k: &str, default: bool) -> bool {
        match self.get(k) {
            None => default,
            Some(v) => v.truthy(),
        }
    }
    /// `cfg.get(k, default)` lu comme un texte
    pub fn text(&self, k: &str, default: &str) -> String {
        match self.get(k) {
            None => default.to_string(),
            Some(CfgV::Str(s)) => s.clone(),
            Some(v) => format!("{v:?}"),
        }
    }
}

// ---------------------------------------------------------------------- outils
/// `max(xs, key=...)` de Python : le premier élément de clé maximale.
pub(super) fn first_max<K: PartialOrd>(keys: &[K]) -> usize {
    let mut b = 0;
    for i in 1..keys.len() {
        if keys[i] > keys[b] {
            b = i;
        }
    }
    b
}

/// `min(xs, key=...)` de Python : le premier élément de clé minimale.
pub(super) fn first_min<K: PartialOrd>(keys: &[K]) -> usize {
    let mut b = 0;
    for i in 1..keys.len() {
        if keys[i] < keys[b] {
            b = i;
        }
    }
    b
}

/// Indice de la première option égale à v (Python renvoie l'option elle-même).
pub(super) fn idx_of(options: &[Value], v: &Value) -> usize {
    options
        .iter()
        .position(|o| o == v)
        .unwrap_or_else(|| panic!("choix hors des options : {v:?} pas dans {options:?}"))
}

pub(super) fn tup(xs: &[&str]) -> Value {
    Value::Tuple(xs.iter().map(|&x| x.into()).collect())
}

pub(super) fn kind_of(a: &Value) -> &str {
    a.list()[0].str()
}

/// `sum(xs)` de Python sur des flottants : depuis Python 3.12, `sum` compense les erreurs d'arrondi (Neumaier) ; une
/// somme naïve diffère parfois d'un ulp, ce qui change les égalités exactes entre options et les arrondis des notes.
pub fn fsum(xs: impl IntoIterator<Item = f64>) -> f64 {
    let mut it = xs.into_iter();
    let Some(first) = it.next() else { return 0.0 };
    let mut f = 0.0 + first;
    let mut c = 0.0f64;
    for x in it {
        let t = f + x;
        if f.abs() >= x.abs() {
            c += (f - t) + x;
        } else {
            c += (x - t) + f;
        }
        f = t;
    }
    if c != 0.0 && c.is_finite() {
        f += c;
    }
    f
}

/// `(Obj._n, Item._n)`
pub fn counters(g: &Game) -> (u32, u32) {
    (g.counters.obj.load(Ordering::Relaxed), g.counters.item.load(Ordering::Relaxed))
}

/// `Obj._n, Item._n = n`
pub fn set_counters(g: &Game, n: (u32, u32)) {
    g.counters.obj.store(n.0, Ordering::Relaxed);
    g.counters.item.store(n.1, Ordering::Relaxed);
}

pub(super) fn is_unit_spec(g: &Game, o: O) -> bool {
    g.spec(o).type_ == "Unit"
}

pub(super) fn kw(sp: &Spec, k: &str) -> bool {
    sp.keywords.iter().any(|x| x == k)
}

