//! Apprentissage de la valeur d'une position (2026-12-23, `ai::valeur`) : joueur glouton, parties, duels.
//!
//! ```text
//!   valeur gen <parties> <graine0> <modèle> <sortie.bin> [processus] [hasard]
//!   valeur duel <paires> <graine0> <A> <B> [meta|defaut] [processus]
//!   valeur calib <parties> <graine0> [niveau] [processus]
//!   valeur bf <parties> <graine0> <modèle> <légendes|meta|defaut> <adversaire|meta> [processus]
//! ```
//! Joueur glouton : ses coups « main » viennent de `ai::replique` (chaque coup essayé, tour fini, note au début du tour
//! suivant), dans un seul monde tiré ; ses réactions, de la politique. Une partie prend environ 0,1 s. `<modèle>`, `<A>`, `<B>` : 0 =
//! `evaluate` (poids Texel), k = modèle appris k (`RB_VALEUR=<dossier>` : fichiers `<k>.txt`), suivi au besoin de réglages de
//! cfg ajoutés à ceux du niveau 8 : « 3:choix=1,mull3=1 ».
//!
//! `gen` : parties du glouton contre lui-même (2/3 decks méta, 1/3 decks par défaut des 58 légendes), un coup au hasard avec
//! la probabilité `hasard` (0,08). Une ligne binaire par début de phase principale : graine u32, tour u16, victoire du joueur actif u8, 0 u8,
//! `D` critères f32, 64 cartes i32 (numéro de carte × 4 + zone, -1 = vide). Les noms des cartes sont dans `<sortie>.cartes.txt`.
//! `duel` : paires appariées, places échangées.
//! `calib` : la chance de gagner affichée par la revue de partie (`Juge::juger`, 12 mondes) est-elle la bonne ? Parties de l'IA
//! de niveau `niveau` (8, ramené à 2 mondes par coup) contre elle-même, decks méta ; chance jugée à chaque fin de tour, puis victoires
//! réelles par tranche de 10 points, erreur type par grappes de parties ; meilleure pente (`juge::PENTE_JUGE`) sur ces parties.
//! `bf` : pour chaque deck par défaut, victoires du glouton avec chacun de ses 3 battlefields, contre le deck d'une légende ou
//! contre les decks méta tirés au hasard ; mêmes graines pour les 3 battlefields, chaque joueur commence une partie sur deux.
use std::io::Write;
use std::sync::Arc;
use std::time::Instant;

use super::commun::args::{arg, arg_ou, procs};
use super::commun::partie::{demarrer_agents, jouer, nouvelle};
use super::commun::resultats::sc;
use super::commun::stats::{mean_se_paires, ratio_se};
use super::exp_search::setup;
use super::pool;
use crate::juge;
use crate::ai::{self, level_opts, replique::Replique, valeur, Ev, PolicyAgent};
use crate::game::{Agent, Counters, Decision, Game, Res, O};
use crate::pyrandom::PyRandom;
use crate::value::{Map, Value};

pub const CARTES: usize = 64;

/// Joueur glouton (voir l'en-tête).
#[derive(Clone)]
pub struct Glouton {
    pub rng: PyRandom,
    pub pol: PolicyAgent,
    pub ev: Ev,
    pub hasard: f64,
}

impl Glouton {
    /// `modele` : « k » ou « k:clé=nombre,... » (voir l'en-tête)
    pub fn new(graine: i128, modele: &str, hasard: f64) -> Glouton {
        let (k, regl) = modele.split_once(':').unwrap_or((modele, ""));
        let mut ev = ai::ev().clone();
        ev.val = k.parse().expect("numéro de modèle");
        let mut cfg = level_opts(8).cfg;
        for kv in regl.split(',').filter(|x| !x.is_empty()) {
            let (c, v) = kv.split_once('=').expect("clé=nombre");
            cfg.set(c, ai::CfgV::Num(v.parse().expect("nombre")));
        }
        Glouton { rng: PyRandom::new(graine), pol: PolicyAgent { cfg: Arc::new(cfg), plan: None }, ev, hasard }
    }
}

impl Agent for Glouton {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        self.pol.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        self.pol.mulligan(g, pid)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        if d.kind != "main" {
            return self.pol.decide_pol(g, d);
        }
        let opts = d.options.as_ref().expect("coups");
        if self.hasard > 0.0 && self.rng.random() < self.hasard {
            return Ok(self.rng.choice(opts).clone());
        }
        let n0 = ai::counters(g);
        let ags: Vec<Box<dyn Agent>> = vec![Box::new(self.pol.clone()), Box::new(self.pol.clone())];
        let r = Replique { pol: &self.pol, ev: Some(&self.ev), agents: &ags };
        let mut c = g.clone_game();
        ai::determinize(&mut c, d.player, &mut self.rng);
        let a = r.meilleur(&mut c, d.player, opts);
        ai::set_counters(g, n0);
        a
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

fn noms() -> Vec<&'static str> {
    crate::spec::specs().keys().map(|k| k.as_str()).collect()
}

/// Lignes d'une partie (voir l'en-tête).
fn lignes(graine: i64, modele: &str, hasard: f64, noms: &[&'static str]) -> Vec<u8> {
    let s = setup(graine, if graine % 3 == 0 { "defaut" } else { "meta" });
    let ag: Vec<Box<dyn Agent>> = (0..2).map(|i| Box::new(Glouton::new(graine as i128 * 2 + i, modele, hasard)) as Box<dyn Agent>).collect();
    let mut g = nouvelle(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), graine as i128, Arc::new(Counters::default()));
    demarrer_agents(&mut g);
    let mut pos: Vec<(i64, usize, [f64; valeur::D], [i32; CARTES])> = vec![];
    let mut dernier = -1;
    jouer(
        &mut g,
        20000,
        |g, d| {
            if d.kind == "main" && g.turn_no != dernier && g.winner.is_none() {
                dernier = g.turn_no;
                if let Ok(x) = valeur::traits(g) {
                    let mut c = [-1i32; CARTES];
                    let mut n = 0;
                    valeur::cartes(g, |nom, zone| {
                        if let (true, Ok(i)) = (n < CARTES, noms.binary_search(&nom)) {
                            c[n] = (i * 4 + zone) as i32;
                            n += 1;
                        }
                    });
                    pos.push((g.turn_no, d.player, x, c));
                }
            }
            true
        },
        |_, _, _| {},
    );
    let mut out = vec![];
    let Some(w) = g.winner.filter(|w| *w >= 0) else { return out };
    for (t, p, x, c) in pos {
        out.extend((graine as u32).to_le_bytes());
        out.extend((t as u16).to_le_bytes());
        out.push((w == p as i64) as u8);
        out.push(0);
        for v in x {
            out.extend((v as f32).to_le_bytes());
        }
        for v in c {
            out.extend(v.to_le_bytes());
        }
    }
    out
}

fn gen(a: &[String]) -> i32 {
    let (n, s0, k): (i64, i64, String) = (arg(a, 0, "parties"), arg(a, 1, "graine0"), arg(a, 2, "modèle"));
    let sortie = &a[3];
    let p = procs(a, 4, 5);
    let hasard = arg_ou(a, 5, "hasard", 0.08);
    let noms = noms();
    std::fs::write(format!("{sortie}.cartes.txt"), noms.join("\n")).expect("noms des cartes");
    let mut fo = std::io::BufWriter::new(std::fs::File::create(sortie).expect("sortie"));
    let t0 = Instant::now();
    let graines: Vec<i64> = (0..n).map(|i| s0 + i).collect();
    let (mut octets, mut errs) = (0, 0);
    pool::imap(
        p,
        &graines,
        |&s| pool::attempt(|| lignes(s, &k, hasard, &noms)),
        |_, r| {
            match r {
                Ok(b) => {
                    octets += b.len();
                    fo.write_all(&b).expect("écriture");
                }
                Err(e) => {
                    errs += 1;
                    if errs <= 3 {
                        println!("ERREUR {e}");
                    }
                }
            }
            true
        },
    );
    fo.flush().expect("écriture");
    let ligne = 8 + 4 * (valeur::D + CARTES);
    println!("{n} parties, {} positions, {errs} erreurs, {:.0} s", octets / ligne, t0.elapsed().as_secs_f64());
    0
}

fn duel(a: &[String]) -> i32 {
    let (n, s0, ka, kb): (i64, i64, String, String) = (arg(a, 0, "paires"), arg(a, 1, "graine0"), arg(a, 2, "A"), arg(a, 3, "B"));
    let mode = a.get(4).cloned().unwrap_or_else(|| "meta".into());
    let p = procs(a, 5, 5);
    let t0 = Instant::now();
    let graines: Vec<i64> = (0..n).map(|i| s0 + i).collect();
    let r = pool::map(p, &graines, |&s| {
        pool::attempt(|| {
            let mut tot = 0.0;
            for siege in 0..2usize {
                let st = setup(s, &mode);
                let k = if siege == 0 { [&ka, &kb] } else { [&kb, &ka] };
                let ag: Vec<Box<dyn Agent>> =
                    (0..2).map(|i| Box::new(Glouton::new(s as i128 * 2 + i as i128, k[i], 0.0)) as Box<dyn Agent>).collect();
                let g = super::exp_search::play_out([st.decks[0].list(), st.decks[1].list()], ag, s, st.first);
                tot += sc(g.winner, siege as i64);
            }
            tot / 2.0
        })
    });
    let bons: Vec<f64> = r.iter().filter_map(|x| x.as_ref().ok().copied()).collect();
    let (m, se) = mean_se_paires(&bons);
    println!(
        "glouton {ka} contre glouton {kb} · {mode} : {:.1} % ± {:.1} ({} paires, graines {s0}-{}, {} erreurs, {:.0} s)",
        100.0 * m,
        100.0 * se,
        bons.len(),
        s0 + n - 1,
        r.len() - bons.len(),
        t0.elapsed().as_secs_f64()
    );
    0
}

fn bf(a: &[String]) -> i32 {
    let (n, s0, k): (i64, i64, String) = (arg(a, 0, "parties"), arg(a, 1, "graine0"), arg(a, 2, "modèle"));
    let dd = crate::train::default_decks();
    let choix = |x: &str| -> Vec<String> {
        match x {
            "meta" => crate::plans_legendes::META.iter().map(|l| l.to_string()).collect(),
            "defaut" => dd.keys().cloned().collect(),
            _ => x.split(';').map(|v| dd.keys().find(|l| l.starts_with(v)).unwrap_or_else(|| panic!("légende inconnue : {v}")).clone()).collect(),
        }
    };
    let (legs, advs) = (choix(&a[3]), choix(&a[4]));
    let p = procs(a, 5, 5);
    let mut taches: Vec<(usize, usize, i64)> = vec![];
    for i in 0..legs.len() {
        for b in 0..3 {
            for s in 0..n {
                taches.push((i, b, s0 + s));
            }
        }
    }
    let r = pool::map(p, &taches, |&(i, b, s)| {
        pool::attempt(|| {
            let mut r = PyRandom::new(s as i128 * 104729);
            let moi = crate::train::tload(&dd[&legs[i]]);
            let adv = crate::train::tload(&dd[r.choice(&advs)]);
            let mut bfs = moi.battlefields.clone();
            bfs.sort();
            let mut ba = adv.battlefields.clone();
            ba.sort();
            let (x, y) = (bfs.get(b)?.clone(), r.choice(&ba).clone());
            let premier = (s % 2) as usize;
            let ag: Vec<Box<dyn Agent>> = (0..2).map(|j| Box::new(Glouton::new(s as i128 * 2 + j, &k, 0.0)) as Box<dyn Agent>).collect();
            let g = super::exp_search::play_out([moi.with_bf(&x).list(), adv.with_bf(&y).list()], ag, s, premier);
            Some(sc(g.winner, 0))
        })
    });
    for (i, l) in legs.iter().enumerate() {
        let d = crate::train::tload(&dd[l]);
        let mut bfs = d.battlefields.clone();
        bfs.sort();
        let col = |b: usize| -> Vec<Option<f64>> {
            let k0 = (i * 3 + b) * n as usize;
            r[k0..k0 + n as usize].iter().map(|x| x.as_ref().ok().copied().flatten()).collect()
        };
        let cols: Vec<Vec<Option<f64>>> = (0..3).map(col).collect();
        let mut l2: Vec<(f64, String)> = vec![];
        for (b, nom) in bfs.iter().enumerate().take(3) {
            // écart apparié à la moyenne des trois battlefields du deck, graine par graine
            let e: Vec<f64> = (0..n as usize)
                .filter_map(|s| {
                    let v: Option<Vec<f64>> = cols.iter().map(|c| c[s]).collect();
                    v.map(|v| v[b] - (v[0] + v[1] + v[2]) / 3.0)
                })
                .collect();
            let (m, se) = mean_se_paires(&e);
            let v: Vec<f64> = cols[b].iter().flatten().copied().collect();
            l2.push((m, format!("{nom} {:.1} % (écart {:+.1} ± {:.1})", 100.0 * mean_se_paires(&v).0, 100.0 * m, 100.0 * se)));
        }
        l2.sort_by(|x, y| y.0.partial_cmp(&x.0).unwrap());
        // commencer ou non : graines paires = le deck commence
        let siege = |q: usize| -> Vec<f64> { cols.iter().flat_map(|c| c.iter().enumerate().filter(|(s, _)| (s0 as usize + s) % 2 == q).filter_map(|x| *x.1)).collect() };
        let (p, d) = (siege(0), siege(1));
        let ((mp, sp), (md, sd)) = (mean_se_paires(&p), mean_se_paires(&d));
        println!(
            "{l} : {} || commence {:.1} %, second {:.1} % (écart {:+.1} ± {:.1})",
            l2.iter().map(|x| x.1.clone()).collect::<Vec<_>>().join(" | "),
            100.0 * mp,
            100.0 * md,
            100.0 * (mp - md),
            100.0 * (sp * sp + sd * sd).sqrt()
        );
    }
    0
}

fn calib(a: &[String]) -> i32 {
    let (n, s0): (i64, i64) = (arg(a, 0, "parties"), arg(a, 1, "graine0"));
    let niveau = arg_ou(a, 2, "niveau", 8);
    let p = procs(a, 3, 4);
    let graines: Vec<i64> = (0..n).map(|i| s0 + i).collect();
    // une position : chances brutes de chaque monde, victoire du joueur
    type Pos = (Vec<f64>, f64);
    let partie = |&graine: &i64| -> Vec<Pos> {
        let s = setup(graine, "meta");
        let mut o = level_opts(niveau);
        o.samples = o.samples.min(2);
        let ag: Vec<Box<dyn Agent>> = (0..2)
            .map(|i| if niveau > ai::LEVELS { crate::train::appris(niveau, graine as u64 * 2 + i).0 } else { Box::new(ai::SearchAgent::new(graine as i128 * 2 + i as i128, o.clone())) })
            .collect();
        let mut g = nouvelle(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), graine as i128, Arc::new(Counters::default()));
        demarrer_agents(&mut g);
        let le_juge = juge::Juge::default();
        let mut pos: Vec<(usize, Vec<f64>)> = vec![];
        jouer(
            &mut g,
            20000,
            |_, _| true,
            |g, d, act| {
                if d.kind != "main" || act.list()[0].str() != "end" {
                    return;
                }
                let mut r = PyRandom::new(graine as i128 * 1000 + g.turn_no as i128);
                let v: Vec<f64> = (0..12).filter_map(|_| le_juge.juger(g, d.player, juge::Regles { principale: true, ..Default::default() }, std::slice::from_ref(act), r.getrandbits(30) as i128, &mut |_, _| Ok(())).ok().map(|x| x.0)).collect();
                if v.len() == 12 {
                    pos.push((d.player, v));
                }
            },
        );
        let Some(w) = g.winner.filter(|w| *w >= 0) else { return vec![] };
        pos.into_iter().map(|(j, v)| (v, (w == j as i64) as i64 as f64)).collect()
    };
    let mut parties: Vec<Vec<Pos>> = vec![];
    pool::imap(p, &graines, |s| pool::attempt(|| partie(s)), |_, r| {
        match r {
            Ok(x) => parties.push(x),
            Err(e) => println!("ERREUR {e}"),
        }
        true
    });
    let total: usize = parties.iter().map(|x| x.len()).sum();
    println!("{} parties finies, niveau {niveau}, {total} fins de tour", parties.iter().filter(|x| !x.is_empty()).count());
    let dit = |v: &[f64], k: f64| v.iter().map(|&x| juge::etalonner(x, k)).sum::<f64>() / v.len() as f64;
    let perte = |k: f64| {
        let l = |(v, w): &Pos| {
            let q = dit(v, k).clamp(0.005, 0.995);
            -(w * q.ln() + (1.0 - w) * (1.0 - q).ln())
        };
        parties.iter().flatten().map(l).sum::<f64>() / total as f64
    };
    let pentes: Vec<f64> = (6..=26).map(|i| i as f64 * 0.05).collect();
    let mieux = pentes.iter().copied().min_by(|x, y| perte(*x).total_cmp(&perte(*y))).unwrap();
    println!("perte : brute {:.4}, pente en place {} {:.4}, meilleure pente ici {mieux:.2} {:.4}", perte(1.0), juge::PENTE_JUGE, perte(juge::PENTE_JUGE), perte(mieux));
    for (nom, k) in [("brut", 1.0), ("affiché", juge::PENTE_JUGE)] {
        println!("{nom} :");
        for b in 0..10 {
            let l: Vec<Vec<(f64, f64)>> = parties
                .iter()
                .map(|g| g.iter().map(|(v, w)| (dit(v, k), *w)).filter(|x| ((x.0 * 10.0) as usize).min(9) == b).collect::<Vec<_>>())
                .filter(|g| !g.is_empty())
                .collect();
            let q: usize = l.iter().map(|g| g.len()).sum();
            if q == 0 {
                continue;
            }
            let d = l.iter().flatten().map(|x| x.0).sum::<f64>() / q as f64;
            let (m, e) = ratio_se(&l.iter().map(|g| (g.iter().map(|x| x.1).sum::<f64>(), g.len() as f64)).collect::<Vec<_>>());
            println!("  annoncé {:5.1} % | gagné {:5.1} % ± {:4.1} | {q} positions, {} parties", d * 100.0, m * 100.0, e * 100.0, l.len());
        }
    }
    0
}

pub fn main(a: &[String]) -> i32 {
    match a.first().map(|s| s.as_str()) {
        Some("gen") if a.len() >= 5 => gen(&a[1..]),
        Some("duel") if a.len() >= 5 => duel(&a[1..]),
        Some("calib") if a.len() >= 3 => calib(&a[1..]),
        Some("bf") if a.len() >= 6 => bf(&a[1..]),
        _ => {
            eprintln!("valeur gen <parties> <graine0> <modèle> <sortie.bin> [processus] [hasard]\nvaleur duel <paires> <graine0> <A> <B> [meta|defaut] [processus]\nvaleur calib <parties> <graine0> [niveau] [processus]");
            2
        }
    }
}
