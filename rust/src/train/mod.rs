//! Partie humain contre IA, pilotée pas à pas (`train.py`) : la table d'entraînement (`riftbound/train/`) appelle ces
//! fonctions depuis son Web Worker (WebAssembly, `wasm.rs`) et reçoit du JSON en texte, **identique** à celui du
//! module Python (mêmes clés, même ordre, mêmes nombres, mêmes séparateurs que `json.dumps`).
//!
//! Le moteur demande certains choix en pleine résolution (g.ask, mulligan) : l'agent humain lève NeedChoice (ici : il
//! range la question dans `PENDING` et remonte `Err(GameOver)`), l'état est restauré depuis la copie prise avant
//! l'opération, la page pose la question, puis l'opération est rejouée avec la réponse (le moteur est déterministe :
//! mêmes compteurs, mêmes générateurs aléatoires).
//!
//! Écarts de représentation avec Python (sans effet sur le JSON) : les options d'un `ask` sont des poignées de la copie
//! de la partie prise au moment de la question (`Need::ag`), comme les objets de la partie abandonnée en Python ; les
//! réponses d'agent qui ne sont pas une option (`_enc` « s » et « v ») ne se produisent pas en Rust (l'agent rend un
//! indice).
use std::cell::{Cell, RefCell};
use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use crate::ai::{CfgV, SearchAgent, SearchOpts};
use crate::cards::{impl_of, registry};
use crate::decks::{decks, load};
use crate::game::{Agent, Counters, Decision, DeckList, Game, GameOver, Res, O};
use crate::jo;
use crate::json::{parse, Json};
use crate::lang::{self, tr};
use crate::match_ as m;
use crate::plans::{self, NoPlan, Plan};
use crate::pyrandom::PyRandom;
use crate::replay::{self as rp, describe, find, short, snap, tname};
use crate::spec::{parse_csv, specs};
use crate::value::{Loc, Map, Value};

// ------------------------------------------------------------------ état global (module Python : variables globales)
thread_local! {
    /// (ME, AI, DUEL)
    pub(super) static MODE: Cell<(usize, usize, bool)> = const { Cell::new((0, 1, false)) };
    /// `W["ailog"]` : journal de l'IA (hors de l'état : « Reprendre » ne l'efface pas)
    pub(super) static AILOG: RefCell<Vec<Json>> = const { RefCell::new(vec![]) };
    /// réponse de l'IA à une question que la partie rejouée ne posait pas (`ScriptAI`) : pas notée, le journal reste aligné sur le script
    pub(super) static PAS_NOTEE: std::cell::Cell<bool> = const { std::cell::Cell::new(false) };
    /// adresse de `W["g"]` (`s is W.get("g")`)
    pub(super) static MAIN: Cell<usize> = const { Cell::new(0) };
    /// question ou erreur levée pendant une opération (NeedChoice, AIDesync, IndexError...)
    pub(super) static PENDING: RefCell<Option<Interrupt>> = const { RefCell::new(None) };
    pub(super) static W: RefCell<St> = RefCell::new(St::default());
    /// bac à sable : `Some([place 0 jouée par l'IA, place 1 jouée par l'IA])`
    pub(super) static BAC: Cell<Option<[bool; 2]>> = const { Cell::new(None) };
}

/// `Obj._n` / `Item._n` de la table : un seul compteur pour toutes les parties de la table, comme en Python.
pub(super) fn counters() -> Arc<Counters> {
    thread_local! {
        static C: Arc<Counters> = Arc::new(Counters::default());
    }
    C.with(|c| c.clone())
}

pub(super) fn set_counters(on: u32, inn: u32) {
    let c = counters();
    c.obj.store(on, std::sync::atomic::Ordering::Relaxed);
    c.item.store(inn, std::sync::atomic::Ordering::Relaxed);
}

pub(super) fn get_counters() -> (u32, u32) {
    let c = counters();
    (c.obj.load(std::sync::atomic::Ordering::Relaxed), c.item.load(std::sync::atomic::Ordering::Relaxed))
}

#[allow(non_snake_case)]
pub(super) fn ME() -> usize {
    MODE.with(|m| m.get().0)
}
#[allow(non_snake_case)]
pub(super) fn AI() -> usize {
    MODE.with(|m| m.get().1)
}
#[allow(non_snake_case)]
pub(super) fn DUEL() -> bool {
    MODE.with(|m| m.get().2)
}

pub(super) enum Interrupt {
    Need(Box<Need>),
    Err(String),
}

pub(super) fn raise<T>(msg: String) -> Res<T> {
    PENDING.with(|p| {
        let mut p = p.borrow_mut();
        if p.is_none() {
            *p = Some(Interrupt::Err(msg));
        }
    });
    Err(GameOver)
}

/// Question posée à un humain pendant une opération (`NeedChoice`).
#[derive(Clone)]
pub struct Need {
    pub kind: String,
    pub options: Vec<Value>,
    pub ctx: Map,
    pub pid: usize,
    /// la partie au moment de la question : les options et le contexte y désignent leurs objets
    pub ag: Box<Game>,
    pub seen: Option<Seen>,
}

pub use crate::observateurs::{Seen, TableExt};

// ------------------------------------------------------------------ crochets de TGame (appelés par Game)
/// `TGame.log`
pub fn tg_log(g: &mut Game, raw: &str) {
    let line = rp::log_line(g, raw);
    let ind = if raw.starts_with("  ") { 1 } else { 0 };
    g.tg.as_mut().unwrap().buf.push((ind, line));
}

/// `TGame.draw` : les pioches de l'humain sont notées, celles de l'IA restent cachées.
pub fn tg_draw(g: &mut Game, pid: usize, c: O) {
    let t = if pid == ME() {
        let n = g.cname(c).to_string();
        tr(format!("Tu pioches {n}"), format!("You draw {n}"))
    } else {
        let a = &rp::names()[AI()];
        tr(format!("{a} pioche une carte"), format!("{a} draws a card"))
    };
    g.tg.as_mut().unwrap().buf.push((1, t));
}

/// `TGame.emit` : combats gagnés depuis le dernier rendu, cartes vues depuis un deck (« look at the top N » n'est vu
/// que par le joueur qui regarde, une carte révélée est vue de tous, 424).
pub fn tg_emit(g: &mut Game, ev: &str, info: &Map) {
    if prevision::observe(g, ev, info) {
        return; // copie de la prévision de combat
    }
    if ev == "combat_won" {
        let p = info.g("pid").int();
        g.tg.as_mut().unwrap().cw.push(p);
    }
    if (ev == "look" || ev == "reveal") && info.g("cards").truthy() && (ev == "reveal" || info.g("pid").int() as usize == ME())
    {
        let pid = info.g("pid").int() as usize;
        let owner = match info.get("owner") {
            Some(v) => v.int() as usize,
            None => pid,
        };
        let it = g.resolving;
        let src = src_name(it.map(|i| g.it(i).name.clone()).unwrap_or_default().as_str());
        let cards: Vec<O> = info.g("cards").list().iter().map(|c| c.obj()).collect();
        let se = Seen {
            ev: ev.to_string(),
            pid,
            owner,
            it: it.map(|i| g.it(i).id),
            src,
            uids: cards.iter().map(|&c| g.o(c).uid).collect(),
            names: cards.iter().map(|&c| g.cname(c).to_string()).collect(),
        };
        g.tg.as_mut().unwrap().seen_log.push(se);
    }
}

/// `TGame.ask` (avant) : cartes vues par l'effet qui pose la question (même élément de chaîne), montrées avec elle.
pub fn tg_ask_pre(g: &mut Game, pid: usize, options: &[Value]) {
    if pid == ME() && !options.is_empty() {
        let it = g.resolving.map(|i| g.it(i).id);
        let tg = g.tg.as_mut().unwrap();
        tg.ask_seen = tg.seen_log.iter().rev().find(|e| e.it == it).cloned();
    }
}

/// `TGame.ask` (après) : chaque réponse de l'IA à une question de la partie réelle va dans son journal.
pub fn tg_ask_post(g: &mut Game, pid: usize, kind: &str, options: &[Value], r: &Value) {
    let main = MAIN.with(|m| m.get()) == g as *const Game as usize;
    if PAS_NOTEE.with(|x| x.replace(false)) {
        return;
    }
    if pid == AI()
        && !DUEL()
        && main
        && !options.is_empty()
        && !(options.len() == 1 && !matches!(kind, "may" | "may_target" | "order"))
    {
        let mut e = Json::Arr(vec!["a".into(), enc(r, options), kind.into(), options.len().into()]);
        if g.vieille {
            // rejeu d'avant les règles 2 : la réponse garde le rang et le nombre enregistrés
            e = reponse_enregistree(&mut g.agents.0[pid], kind).unwrap_or(e);
        }
        AILOG.with(|l| l.borrow_mut().push(e));
    }
}

/// Mulligan de l'IA dans son journal : `["m", [places dans la main], "mulligan", taille de la main]` (2026-12-22). Sans lui, un
/// changement du mulligan de l'IA rendait toutes les parties enregistrées impossibles à rejouer. Une partie plus ancienne
/// garde son journal sans cette ligne : les indices de ses coups (et des erreurs marquées) ne bougent pas.
pub fn tg_mulligan(g: &mut Game, pid: usize, out: &[O]) {
    let main = MAIN.with(|m| m.get()) == g as *const Game as usize;
    if pid != AI() || DUEL() || !main || agents::sans_mulligan(&mut g.agents.0[pid]) {
        return;
    }
    let h = &g.p[pid].hand;
    let i: Vec<Json> = out.iter().filter_map(|c| h.iter().position(|x| x == c)).map(|i| i.into()).collect();
    let n = h.len();
    AILOG.with(|l| l.borrow_mut().push(Json::Arr(vec!["m".into(), Json::Arr(i), "mulligan".into(), n.into()])));
}

/// Même objet au sens de `is` en Python, au mieux : les poignées, booléens, None et petits entiers se comparent par
/// valeur ; le reste par égalité (la réponse est toujours une des options).
pub(super) fn enc(ans: &Value, options: &[Value]) -> Json {
    for (i, o) in options.iter().enumerate() {
        if o == ans && std::mem::discriminant(o) == std::mem::discriminant(ans) {
            return Json::Arr(vec!["i".into(), i.into()]);
        }
    }
    match ans {
        Value::None => Json::Arr(vec!["v".into(), Json::Null]),
        Value::Bool(b) => Json::Arr(vec!["v".into(), (*b).into()]),
        Value::Int(n) => Json::Arr(vec!["v".into(), (*n).into()]),
        Value::Float(f) => Json::Arr(vec!["v".into(), (*f).into()]),
        Value::Str(s) => Json::Arr(vec!["v".into(), (&**s).into()]),
        _ => Json::Null,
    }
}

// ------------------------------------------------------------------ appel depuis la page
/// Réseau (indices de `reseau::LIVRES`) dont `call(f, a)` aura besoin. La table ne les a pas au départ : `wasm.rs` le demande AVANT d'appeler, car un
/// appel commencé ne peut pas attendre un téléchargement. En trop, on télécharge pour rien ; oublié, le moteur s'arrête (`tests/reseaux.rs`).
pub fn besoin(f: &str, a: &[Json]) -> Vec<usize> {
    if stub_ai() {
        return vec![];
    }
    let niveaux: Vec<i64> = match f {
        "new" => arg(a, 3).int().into_iter().collect(),
        "bac_new" => {
            let spec = match arg(a, 0) {
                Json::Str(s) => parse(&s).unwrap_or(Json::Null),
                j => j,
            };
            spec.g("ai").arr().iter().filter_map(|x| x.int()).collect()
        }
        "resume" | "replay_load" => load_state(&arg(a, 0)).ok().and_then(|g| saved_level(&g).int()).into_iter().collect(),
        "hint" | "replay_hint" | "replay_judge" | "replay_ia" | "replay_turn" => vec![crate::ai::LEVEL_MAX],
        _ => vec![],
    };
    let mut l: Vec<usize> = niveaux.into_iter().filter_map(crate::autojeu::reseau::du_niveau).collect();
    l.sort();
    l.dedup();
    l
}

/// Appel d'une fonction du module (`train.<fn>(*args)`) : le JSON renvoyé, ou le texte de l'erreur Python.
pub fn call(f: &str, a: &[Json]) -> Result<String, String> {
    match f {
        "set_lang" => Ok(lang::set_lang(arg(a, 0).str().unwrap_or("")).to_string()),
        "new" => new(&arg(a, 0), &arg(a, 1), &arg(a, 2), &arg(a, 3), &arg(a, 4), &arg(a, 5), &arg(a, 6)),
        "tuto" => tuto(),
        "tuto_seeds" => tuto_seeds(
            if arg(a, 0).is_null() { 3 } else { jint(&arg(a, 0))? as usize },
            if arg(a, 1).is_null() { 1 } else { jint(&arg(a, 1))? },
        ),
        "duel_new" => duel_new(&arg(a, 0), &arg(a, 1), &arg(a, 2), &arg(a, 3), &arg(a, 4), &arg(a, 5), &arg(a, 6), &arg(a, 7)),
        "duel_off" => Ok(duel_off()),
        "match_new" => match_new(&arg(a, 0), &arg(a, 1), &arg(a, 2), &arg(a, 3)),
        "match_next" => match_next(&arg(a, 0), &arg(a, 1), &arg(a, 2), &arg(a, 3)),
        "match_duel_next" => match_duel_next(&arg(a, 0)),
        "match_record" => match_record(&arg(a, 0), &arg(a, 1), &arg(a, 2), &arg(a, 3)),
        "match_swap" => match_swap(&arg(a, 0), &arg(a, 1), &arg(a, 2), &arg(a, 3)),
        "catalog" => Ok(catalog()),
        "check" => check(&arg(a, 0)),
        "step" => step(),
        "act" => act(&arg(a, 0)),
        "answer" => answer(&arg(a, 0)),
        "undo" => undo(),
        "ai_script" => Ok(ai_script()),
        "flag" => Ok(flag()),
        "cards" => cards(),
        "hint" => hint(&arg(a, 0), &arg(a, 1)),
        "preview" => prevision::preview(&arg(a, 0)),
        "replay_load" => replay_load(&arg(a, 0)),
        "replay_frame" => replay_frame(&arg(a, 0)),
        "replay_hint" => replay_hint(&arg(a, 0), &arg(a, 1), &arg(a, 2)),
        "replay_judge" => revue::replay_judge(&arg(a, 0), &arg(a, 1), &arg(a, 2), &arg(a, 3)),
        "replay_ia" => revue::replay_ia(&arg(a, 0), &arg(a, 1)),
        "replay_turn" => revue::replay_turn(&arg(a, 0), &arg(a, 1), &arg(a, 2), &arg(a, 3), &arg(a, 4)),
        "replay_exit" => Ok(replay_exit()),
        "replay_from" => replay_from(&arg(a, 0)),
        "resume" => reprendre(&arg(a, 0)),
        "dbg" => crate::train_dbg::dbg(&arg(a, 0)),
        "bac_new" => bac_new(&arg(a, 0)),
        _ => Err(format!("AttributeError: module 'train' has no attribute '{f}'")),
    }
}

// ------------------------------------------------------------------ accès pour les robots (train_dbg.rs)
pub(crate) fn dbg_with<T>(f: impl FnOnce(&mut Game, &mut Option<Decision>, &mut BTreeMap<String, Json>, Option<Json>) -> T) -> Result<T, String> {
    W.with(|w| {
        let mut w = w.borrow_mut();
        let St { g, d, extra, ai_meta, .. } = &mut *w;
        let g = g.as_mut().ok_or("KeyError: 'g'")?;
        Ok(f(g, d, extra, ai_meta.clone()))
    })
}

#[allow(non_snake_case)]
pub(crate) fn dbg_me() -> usize {
    ME()
}

/// Pour les robots : une question `may` posée pendant une opération (`_run(op)` avec `W["g"].ask(ME, "may", [True,
/// False])`, verif_espace) ; la réponse va dans `extra[key]`.
pub(crate) fn dbg_ask_may(key: &str) -> Result<String, String> {
    with_w(|w| run(w, Op::AskMay(key.to_string())))
}

/// `[samples, cfg.get("turn_w"), cfg.get("react_n")]` d'un agent de recherche (robot verif_vs)
/// Niveau d'une partie enregistrée sur l'échelle 1 à 10 (`ai::level_from_saved` ; `lvs` = 10 : déjà sur cette échelle).
pub fn saved_level(game: &Json) -> Json {
    let l = game.get("level").and_then(|l| l.int()).unwrap_or(1);
    // niveaux 9 et 10 d'avant le 2026-12-10 : l'IA de recherche, pas le joueur appris ; leur journal ne note pas le mulligan
    let journal = game.g("ai").arr();
    if l > crate::ai::LEVELS && !journal.is_empty() && !journal.iter().any(|e| e.arr().first().and_then(|x| x.str()) == Some("m")) {
        return Json::Int(crate::ai::LEVELS);
    }
    Json::Int(crate::ai::level_from_saved(l, game.get("lvs").and_then(|x| x.int()) == Some(10)))
}

pub(super) fn agent_meta(sa: &SearchAgent) -> Json {
    let c = |k: &str| match sa.cfg.get(k) {
        Some(CfgV::Num(n)) if n.fract() == 0.0 => Json::Int(*n as i64),
        Some(CfgV::Num(n)) => Json::Float(*n),
        Some(CfgV::Str(s)) => Json::Str(s.clone()),
        _ => Json::Null,
    };
    Json::Arr(vec![sa.samples.into(), c("turn_w"), c("react_n")])
}

// Découpé le 2026-12-18 (déplacement pur, étape 5 de docs/wiki/pages/architecture.md) ; tous les chemins
// `crate::train::X` restent valides.
mod agents;
mod anciennes;
mod paquets;
mod etat;
mod fil;
mod modes;
mod editeur;
mod partie;
mod revoir;
pub mod revue;
mod libelles;
mod bac;
mod prevision;
pub use agents::*;
pub use anciennes::*;
pub use paquets::*;
use etat::*;
pub use modes::*;
pub use editeur::*;
pub use partie::*;
use revoir::*;
use libelles::*;
use crate::cibles::expand;
use bac::*;
