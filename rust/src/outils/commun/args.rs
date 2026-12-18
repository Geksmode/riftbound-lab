//! Lecture de la ligne de commande et nombre de processus.
use std::str::FromStr;

use super::super::pool;

/// Argument `i` (0 = premier après le nom de l'outil) lu comme `T`, ou `defaut` s'il manque.
/// Valeur illisible : message clair sur `stderr` et code de sortie 2 (au lieu d'un `unwrap()` nu).
pub fn arg_ou<T: FromStr>(a: &[String], i: usize, nom: &str, defaut: T) -> T {
    match a.get(i) {
        None => defaut,
        Some(x) => parse_ou_quitter(x, nom),
    }
}

/// Argument obligatoire `i`, lu comme `T` (même traitement d'erreur).
pub fn arg<T: FromStr>(a: &[String], i: usize, nom: &str) -> T {
    match a.get(i) {
        None => quitter(&format!("argument manquant : {nom}")),
        Some(x) => parse_ou_quitter(x, nom),
    }
}

fn parse_ou_quitter<T: FromStr>(x: &str, nom: &str) -> T {
    x.parse().unwrap_or_else(|_| quitter(&format!("argument « {nom} » illisible : {x:?}")))
}

fn quitter(msg: &str) -> ! {
    eprintln!("erreur : {msg}");
    std::process::exit(2)
}

/// Nombre de processus donné en argument `i`, sinon `defaut` (propre à chaque outil).
pub fn procs(a: &[String], i: usize, defaut: usize) -> usize {
    arg_ou(a, i, "processus", defaut)
}

/// Nombre de processus d'une variable d'environnement (vide ou absente : `defaut`).
pub fn procs_env(var: &str, defaut: usize) -> usize {
    match std::env::var(var) {
        Ok(j) if !j.is_empty() => j.parse().unwrap_or_else(|_| quitter(&format!("{var} illisible : {j:?}"))),
        _ => defaut,
    }
}

/// Nombre de processeurs de la machine (`os.cpu_count()`).
pub fn cpu() -> usize {
    pool::cpu_count()
}
