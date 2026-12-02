//! `mesures <n> <graine0> <version> <dossier> [processus]` : parties IA contre IA enregistrées image par image, pour y
//! appliquer les mesures faites sur les replays humains de Rift Atlas (`docs/wiki/pages/jeu-humain.md`,
//! `riftbound/replays/riftatlas/mesures_ia.js`).
//!
//! Decks : mode `defaut` d'`exp_search` (deux decks par défaut tirés au hasard, premier joueur tiré au sort). La même
//! version de l'IA tient les deux sièges (« niv8 » = IA de la table au niveau 8). L'enregistrement ne change pas la
//! partie : `replay_rec::rec_log` photographie l'état à chaque ligne du journal, les copies faites par l'IA n'enregistrent rien.
//! Un fichier `seed_<graine>.json` par partie : graine, premier joueur, gagnant, tours, points, légendes, images.
use std::path::PathBuf;

use super::exp_search::{agents, setup};
use super::pool;
use crate::game::Agent;
use crate::jo;
use crate::json::Json;
use crate::replay_rec::play_rec;

pub fn main(a: &[String]) -> i32 {
    if a.len() < 4 {
        eprintln!("mesures <n> <graine0> <version> <dossier> [processus]");
        return 2;
    }
    let (n, s0): (i64, i64) = (a[0].parse().unwrap(), a[1].parse().unwrap());
    let ver = a[2].clone();
    let dir = PathBuf::from(&a[3]);
    let procs: usize = a.get(4).map(|x| x.parse().unwrap()).unwrap_or_else(pool::cpu_count);
    std::fs::create_dir_all(&dir).expect("dossier");
    let seeds: Vec<i64> = (s0..s0 + n).collect();
    let out: Vec<Result<i64, (i64, String)>> = pool::map(procs, &seeds, |&seed| {
        let r = pool::attempt(|| {
            let s = setup(seed, "defaut");
            let ag: Vec<Box<dyn Agent>> = agents(seed, &s, &ver, &ver).into_iter().map(|x| Box::new(x) as Box<dyn Agent>).collect();
            let g = play_rec([s.decks[0].list(), s.decks[1].list()], ag, seed, s.first);
            let pts: Vec<i64> = g.p.iter().map(|p| p.points).collect();
            let legends: Vec<Json> = s.decks.iter().map(|d| Json::from(d.legend.clone())).collect();
            let frames = g.rec.as_ref().map(|r| r.frames.clone()).unwrap_or_default();
            // mulligan : joueur -> {hand, out} (cartes gardées, cartes changées), comme dans les replays du lecteur
            let mull = g.rec.as_ref().map(|r| r.mull.clone()).unwrap_or_default();
            let rep = jo! {
                "seed" => seed, "first" => s.first, "winner" => g.winner, "turns" => g.turn_no, "pts" => pts,
                "legends" => Json::Arr(legends), "version" => ver.clone(),
                "mulligan" => Json::Obj(mull.into_iter().map(|(p, v)| (p.to_string(), v)).collect()),
                "frames" => Json::Arr(frames),
            };
            std::fs::write(dir.join(format!("seed_{seed}.json")), rep.dump()).expect("écriture");
            g.turn_no
        });
        r.map_err(|e| (seed, e))
    });
    let ok = out.iter().filter(|r| r.is_ok()).count();
    for (s, e) in out.iter().filter_map(|r| r.as_ref().err()) {
        eprintln!("graine {s} : {}", e.chars().take(300).collect::<String>());
    }
    println!("{ok} parties enregistrées, {} erreurs, version {ver}, graines {s0} à {}", out.len() - ok, s0 + n - 1);
    if ok == out.len() { 0 } else { 1 }
}
