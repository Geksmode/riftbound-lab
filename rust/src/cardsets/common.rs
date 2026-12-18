//! Petits utilitaires PURS partagés par les modules de cartes (aucun effet de jeu, aucun état).
//! Les helpers qui touchent au jeu (`sorted_by`, `gold`, `trig`, `draw1`...) restent dans chaque module :
//! leurs noms de callback (`Value::func("_nom")`) et leur ordre d'évaluation ne sont pas interchangeables.

use crate::game::{Game, ItemId};
use crate::value::Value;

/// `itertools.combinations(range(n), k)` : indices dans l'ordre lexicographique de Python.
pub(super) fn combinations_idx(n: usize, k: usize) -> Vec<Vec<usize>> {
    let mut out = vec![];
    if k > n {
        return out;
    }
    let mut idx: Vec<usize> = (0..k).collect();
    loop {
        out.push(idx.clone());
        let mut i = k;
        let mut found = false;
        while i > 0 {
            i -= 1;
            if idx[i] != i + n - k {
                found = true;
                break;
            }
        }
        if !found {
            return out;
        }
        idx[i] += 1;
        for j in i + 1..k {
            idx[j] = idx[j - 1] + 1;
        }
    }
}

/// `itertools.combinations(seq, k)` : mêmes combinaisons, dans le même ordre que `combinations_idx`.
pub(super) fn combinations<T: Clone>(seq: &[T], k: usize) -> Vec<Vec<T>> {
    combinations_idx(seq.len(), k)
        .into_iter()
        .map(|c| c.into_iter().map(|i| seq[i].clone()).collect())
        .collect()
}

/// `g.it(it).ctrl` : contrôleur de l'objet d'effet.
pub(super) fn ctrl(g: &Game, it: ItemId) -> usize {
    g.it(it).ctrl
}

/// La valeur `"turn"` (durée « ce tour »).
pub(super) fn turn() -> Value {
    Value::from("turn")
}
