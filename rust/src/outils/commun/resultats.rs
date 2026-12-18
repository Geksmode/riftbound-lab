//! Fichiers de résultats (`results*.json`), score d'une partie et mesures de temps partagés par les outils de paires.
use std::path::{Path, PathBuf};

use super::super::py::{self, PyVal};

/// Dossier des scripts Python (`HERE` : `riftbound/engine`), où sont lus et écrits les `results*.json`.
/// `RB_OUT_DIR` le remplace (essais sans toucher aux fichiers du dépôt).
pub fn here() -> PathBuf {
    match std::env::var("RB_OUT_DIR") {
        Ok(d) if !d.is_empty() => d.into(),
        _ => Path::new(env!("CARGO_MANIFEST_DIR")).join("../riftbound/engine"),
    }
}

/// Ajoute un résultat à un fichier de résultats (liste JSON), comme
/// `done = json.load(open(f)) if f.exists() else []; done.append(r); json.dump(done, open(f, "w"), ...)`.
pub fn append_result(file: &Path, r: &PyVal, o: py::Dump) {
    let mut done = if file.exists() { py::load_file(file).unwrap_or_else(|e| panic!("{e}")) } else { PyVal::List(vec![]) };
    if let PyVal::List(v) = &mut done {
        v.push(r.clone());
    }
    py::dump_file(file, &done, o);
}

/// Format de sortie des `results_search.json` / `results_general.json` (une ligne).
pub fn dump_compact() -> py::Dump {
    py::Dump { indent: None, ensure_ascii: false }
}

/// `sc(w, me)` : score d'une partie pour le joueur `me` (nul ou arrêtée : 0,5).
pub fn sc(w: Option<i64>, me: i64) -> f64 {
    match w {
        None | Some(-1) => 0.5,
        Some(x) if x == me => 1.0,
        _ => 0.0,
    }
}

/// `pct(xs, q)` d'`exp_general.py` : quantile par le rang.
pub fn pct(xs: &[f64], q: f64) -> f64 {
    let mut v = xs.to_vec();
    v.sort_by(|a, b| a.partial_cmp(b).unwrap());
    if v.is_empty() {
        f64::NAN
    } else {
        v[(v.len() - 1).min((q * v.len() as f64) as usize)]
    }
}

/// Temps de décision de A et de B sur les deux parties d'une paire (A joueur 0 dans la première, joueur 1 dans la
/// seconde) : `tm1`, `tm2` sont les temps par joueur de chaque partie.
pub fn temps_ab(tm1: &[Vec<f64>; 2], tm2: &[Vec<f64>; 2]) -> (Vec<f64>, Vec<f64>) {
    let mut ta = tm1[0].clone();
    ta.extend(tm2[1].iter());
    let mut tb = tm1[1].clone();
    tb.extend(tm2[0].iter());
    (ta, tb)
}

/// Moyenne en millisecondes (arrondie à 0,1) d'une liste de temps en secondes.
pub fn mean_ms(t: &[f64]) -> f64 {
    py::round_n(1000.0 * py::sum(t.iter().copied()) / t.len().max(1) as f64, 1)
}

/// `ms_per_decision` d'un résultat : moyenne et 95e centile de A et de B.
pub fn ms_per_decision(ta: &[f64], tb: &[f64]) -> PyVal {
    crate::pydict! {
        "A_mean" => mean_ms(ta), "A_p95" => py::round_n(1000.0 * pct(ta, 0.95), 1),
        "B_mean" => mean_ms(tb), "B_p95" => py::round_n(1000.0 * pct(tb, 0.95), 1),
    }
}

/// `z` d'un résultat : `(score - 0,5) / se` arrondi à 0,01 ; `None` si `se` est nul.
pub fn z_score(m: f64, se: f64) -> Option<f64> {
    if se > 0.0 {
        Some(py::round_n((m - 0.5) / se, 2))
    } else {
        None
    }
}
