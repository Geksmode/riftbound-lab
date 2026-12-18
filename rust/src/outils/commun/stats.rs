//! Statistiques des outils. Les sommes passent par `py::sum` (ordre et arrondis de `sum()` de Python) ; les formules
//! sont celles des outils d'origine, une variante par façon de calculer (leurs arrondis diffèrent au dernier bit).
use super::super::py;

/// Moyenne, écart-type de l'échantillon (n - 1) puis erreur-type `sd / sqrt(n)` (`compare.py`). Écart-type nul sous 2 valeurs.
pub fn mean_se(xs: &[f64]) -> (f64, f64) {
    let n = xs.len() as f64;
    let m = py::sum(xs.iter().copied()) / n;
    let sd = if xs.len() > 1 { (py::sum(xs.iter().map(|x| (x - m).powi(2))) / (n - 1.0)).sqrt() } else { 0.0 };
    (m, sd / n.sqrt())
}

/// Moyenne et erreur-type `sqrt(var / n)` des suites de paires (`exp.py`, `exp_search.py`) : tolère la liste vide
/// (moyenne 0, erreur 0).
pub fn mean_se_paires(xs: &[f64]) -> (f64, f64) {
    let len = xs.len();
    let m = py::sum(xs.iter().copied()) / len.max(1) as f64;
    let var = py::sum(xs.iter().map(|x| (x - m).powi(2))) / (len as i64 - 1).max(1) as f64;
    (m, (var / len.max(1) as f64).sqrt())
}

/// Erreur-type `sqrt(somme des carrés / (n - 1) / n)` autour de la moyenne `m` donnée (`sprt.py`, `texel.py`).
/// NaN sous 2 valeurs, comme les outils d'origine.
pub fn se_autour(xs: &[f64], m: f64) -> f64 {
    let n = xs.len() as f64;
    (py::sum(xs.iter().map(|x| (x - m).powi(2))) / (n - 1.0) / n).sqrt()
}

/// Écart-type de l'échantillon `sqrt(somme des carrés / (n - 1))` autour de la moyenne `m` (bootstrap de `texel.py`).
pub fn sd_autour(xs: &[f64], m: f64) -> f64 {
    (py::sum(xs.iter().map(|v| (v - m).powi(2))) / (xs.len() - 1) as f64).sqrt()
}

/// Intervalle de Wilson à 95 % : (proportion, borne basse, borne haute). (0, 0, 0) sans observation.
pub fn wilson(k: usize, n: usize) -> (f64, f64, f64) {
    if n == 0 {
        return (0.0, 0.0, 0.0);
    }
    let (k, n, z) = (k as f64, n as f64, 1.96f64);
    let p = k / n;
    let d = 1.0 + z * z / n;
    let c = (p + z * z / (2.0 * n)) / d;
    let h = z * (p * (1.0 - p) / n + z * z / (4.0 * n * n)).sqrt() / d;
    (p, (c - h).max(0.0), (c + h).min(1.0))
}

/// `ratio_se(per_game)` : taux (erreurs / positions) et écart-type par grappes de parties.
pub fn ratio_se(per_game: &[(f64, f64)]) -> (f64, f64) {
    let m: f64 = py::sum(per_game.iter().map(|x| x.1));
    if m == 0.0 {
        return (0.0, 0.0);
    }
    let r = py::sum(per_game.iter().map(|x| x.0)) / m;
    let k = per_game.len() as f64;
    if per_game.len() < 2 {
        return (r, 0.0);
    }
    let v = k / (k - 1.0) * py::sum(per_game.iter().map(|(ei, mi)| (ei - r * mi).powi(2))) / m.powi(2);
    (r, v.sqrt())
}

/// `cluster(per_game)` : moyenne des écarts par erreur et écart-type par grappes de parties.
pub fn cluster(per_game: &[Vec<f64>]) -> (f64, f64) {
    let xs: Vec<f64> = per_game.iter().flatten().copied().collect();
    let n = xs.len();
    if n < 2 {
        return (xs.first().copied().unwrap_or(0.0), 0.0);
    }
    let m = py::sum(xs.iter().copied()) / n as f64;
    let k = per_game.len() as f64;
    let v = k / (k - 1.0) * py::sum(per_game.iter().map(|g| (py::sum(g.iter().copied()) - m * g.len() as f64).powi(2))) / (n as f64).powi(2);
    (m, v.sqrt())
}
