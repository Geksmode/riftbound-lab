//! Banc de la revue de partie (2026-12-28) : un tour signalé coûte-t-il vraiment des victoires, et autant qu'annoncé ?
//!
//! ```text
//!   banc_revue <parties> <graine0> <mondes> <sortie.tsv> [processus]
//!   banc_revue bilan <sortie.tsv> [autres.tsv]
//!   banc_revue autour <parties> <graine0> <mondes> <sortie.tsv> [processus]
//!   banc_revue bilan_autour <sortie.tsv>
//!   banc_revue partie <graine> <sortie.json>      la partie de cette graine, au format de la page
//! ```
//! 1. Une partie par graine, par l'interface de la page (`train::call`) : deux decks méta ou par défaut tirés au hasard, un joueur imparfait à la
//!    place de l'humain (IA de niveau 6, ou 4 : un coup sur cinq au hasard) contre l'IA de niveau 6.
//! 2. La partie est rejouée et chacun de ses tours est jugé par `replay_turn`, avec les réglages de la page (48 mondes).
//! 3. Pour les tours signalés, ceux dont l'écart est jugé passager, et un tour à petit écart par partie : ma suite et celle de l'IA sont jouées
//!    dans `mondes` mondes neufs, puis la partie est FINIE par deux IA du niveau le plus haut (8 mondes par coup). La différence de victoires est la vérité ;
//!    l'écart annoncé est comparé à elle. Une ligne par tour dans le fichier de sortie.
//!
//! `autour` (2026-12-29) : les cartes « à craindre » (`juge::parade`) coûtent-elles ce qui est annoncé ? Pour la première carte de chaque
//! suite, et une carte jamais citée comme témoin, la carte est mise dans la main adverse, puis retirée, et la partie finie par deux IA
//! du niveau le plus haut. Le fichier dit aussi si l'adversaire la tenait vraiment : la probabilité annoncée est comparée à la fréquence.
//!
//! Limite : la vérité reste celle de deux IA qui jouent la suite, pas de deux humains.
use std::io::Write;

use super::commun::args::{arg, procs};
use super::commun::stats::{cluster, ratio_se};
use super::exp_search::{defaults, meta_defaults};
use super::pool;
use crate::ai::{level_opts, SearchAgent};
use crate::autojeu::chercheur::{Chercheur, Recherche};
use crate::autojeu::reseau::plus_fort;
use crate::game::Agent;
use crate::json::{parse, Json};
use crate::pyrandom::PyRandom;
use crate::train::{call, revue};

// réglages de la page (revue.js)
const MONDES: i64 = 48;
const CLE: f64 = 0.04;
const MIN: f64 = 0.02;

fn j(f: &str, a: &[Json]) -> Result<Json, String> {
    parse(&call(f, a)?).map_err(|e| e.to_string())
}

/// Une partie jouée par `ag` à la place de l'humain, au format enregistré par la page.
fn partie(graine: i64, a: &str, b: &str, ag: &mut SearchAgent) -> Result<Json, String> {
    let meta = j("new", &[Json::Int(graine), Json::Null, Json::Null, Json::Int(6), a.into(), b.into(), Json::Null])?;
    let mut moves = vec![];
    let mut v = j("step", &[])?;
    for _ in 0..400 {
        while v.g("busy").truthy() {
            v = j("step", &[])?;
        }
        if v.g("ask").truthy() {
            let m = v.g("ask").g("kind").str() == Some("mulligan");
            let x = parse(if m { "[]" } else { "0" }).unwrap();
            v = j("answer", &[Json::Str(x.dump())])?;
            moves.push(Json::Arr(vec!["ans".into(), x]));
            continue;
        }
        if v.g("dec").g("options").arr().is_empty() || !v.g("winner").is_null() {
            break;
        }
        let i = revue::coup_de(ag).unwrap_or(0) as i64;
        v = j("act", &[Json::Int(i)])?;
        moves.push(Json::Arr(vec!["act".into(), Json::Int(i)]));
    }
    if v.g("winner").is_null() {
        return Err("partie sans fin".into());
    }
    let ai = j("ai_script", &[])?;
    parse(&format!(
        r#"{{"seed": {graine}, "level": 6, "lvs": 10, "regles": {}, "mine": {}, "opp": {}, "moves": {}, "ai": {}, "result": {{"winner": {}, "pts": {}}}}}"#,
        meta.g("regles").dumps(false),
        Json::from(a).dumps(false),
        Json::from(b).dumps(false),
        Json::Arr(moves).dumps(false),
        ai.g("ai").dumps(false),
        v.g("winner").dumps(false),
        v.g("st").g("pts").dumps(false)
    ))
    .map_err(|e| e.to_string())
}

/// Mes tours menés à leur fin, avec un vrai choix : (tour, première image, [[image, coup], …]), comme `rvTaches`.
fn tours(r: &Json, game: &Json) -> Result<Vec<(i64, i64, Json)>, String> {
    let mut out: Vec<(i64, i64, Vec<Json>, bool, bool)> = vec![];
    for (m, mv) in r.g("mine").arr().iter().zip(game.g("moves").arr()) {
        if mv.arr()[0].str() != Some("act") {
            continue;
        }
        let k = m.arr()[0].int().unwrap();
        let f = j("replay_frame", &[Json::Int(k)])?;
        let v = f.g("v");
        if v.g("dec").g("kind").str() != Some("main") {
            continue;
        }
        let (t, o) = (v.g("st").g("t").int().unwrap(), v.g("dec").g("options").arr());
        if out.last().is_none_or(|x| x.0 != t) {
            out.push((t, k, vec![], false, false));
        }
        let x = out.last_mut().unwrap();
        x.3 |= o.len() > 1;
        x.4 = o[mv.arr()[1].int().unwrap() as usize].g("k").str() == Some("end");
        x.2.push(Json::Arr(vec![k.into(), mv.arr()[1].clone()]));
    }
    Ok(out.into_iter().filter(|x| x.3 && x.4).map(|x| (x.0, x.1, Json::Arr(x.2))).collect())
}

fn duo(x: &Json) -> (f64, f64) {
    (x.arr()[0].num().unwrap(), x.arr()[1].num().unwrap())
}

/// La partie d'une graine : decks tirés au hasard, joueur imparfait de niveau 6 ou 4.
fn donne(graine: i64, r: &mut PyRandom) -> Result<(i64, Json), String> {
    let dd = if graine % 3 == 0 { defaults() } else { meta_defaults() };
    let (a, b) = (r.choice(dd).clone(), r.choice(dd).clone());
    let niveau = if graine % 2 == 0 { 6 } else { 4 };
    Ok((niveau, partie(graine, &a, &b, &mut SearchAgent::new(graine as i128, level_opts(niveau)))?))
}

fn une(graine: i64, mondes: usize) -> Result<Vec<String>, String> {
    let mut r = PyRandom::new(graine as i128 * 7919);
    let (niveau, game) = donne(graine, &mut r)?;
    let l = j("replay_load", &[Json::Str(game.dump())])?;
    if !l.g("desync").is_null() {
        return Err("rejeu infidèle".into());
    }
    let mut lignes = vec![];
    let mut petits = vec![];
    for (t, k, coups) in tours(&l, &game)? {
        let x = j("replay_turn", &[Json::Int(k), coups.clone(), Json::Int(MONDES), Json::Int(1)])?;
        if x.is_null() || x.g("meme").truthy() {
            continue;
        }
        let (moi, ia) = (x.g("moi"), x.g("ia"));
        let ((d, s), (dl, sl)) = (duo(moi.g("d").g("p")), duo(moi.g("dloin")));
        let cle = -d >= CLE && -d >= 2.0 * s;
        let sorte = if cle && -dl >= MIN && -dl >= 2.0 * sl { "signale" } else if cle { "passager" } else { "petit" };
        let ligne = format!("{graine}\t{niveau}\t{t}\t{sorte}\t{d}\t{s}\t{dl}\t{}\t{}", duo(moi.g("p")).0, duo(ia.g("p")).0);
        if sorte == "petit" {
            petits.push((k, coups, ligne));
            continue;
        }
        lignes.push(ligne + "\t" + &vrai(mondes, graine + t)?);
    }
    if !petits.is_empty() {
        let (k, coups, ligne) = r.choice(&petits).clone();
        j("replay_turn", &[Json::Int(k), coups, Json::Int(MONDES), Json::Int(1)])?;
        lignes.push(ligne + "\t" + &vrai(mondes, graine)?);
    }
    j("replay_exit", &[])?;
    Ok(lignes)
}

/// L'IA la plus haute de la table, avec 8 mondes par coup au lieu de 32 (temps de calcul).
fn fort(s: i128) -> Box<dyn Agent> {
    Box::new(Chercheur::new(plus_fort(), s as u64, Recherche { mondes: 8, ..Recherche::du_niveau(crate::ai::LEVEL_MAX) }))
}

/// Une ligne par carte : graine, tour, suite, carte, moment, baisse annoncée, probabilité, tenue, victoires avec, victoires sans.
fn autour(graine: i64, mondes: usize) -> Result<Vec<String>, String> {
    let mut r = PyRandom::new(graine as i128 * 7919);
    let (_, game) = donne(graine, &mut r)?;
    let l = j("replay_load", &[Json::Str(game.dump())])?;
    if !l.g("desync").is_null() {
        return Err("rejeu infidèle".into());
    }
    let mut out = vec![];
    for (t, k, coups) in tours(&l, &game)? {
        let x = j("replay_turn", &[Json::Int(k), coups, Json::Int(6), Json::Int(1)])?;
        if x.is_null() {
            continue;
        }
        let mut cartes: Vec<(usize, String, i64, f64, f64)> = vec![];
        let mut citees: Vec<String> = vec![];
        for (s, q) in ["moi", "ia"].iter().enumerate() {
            let c = x.g(q).g("autour").g("c").arr();
            citees.extend(c.iter().map(|c| c.arr()[0].str().unwrap().to_string()));
            for c in c.iter().take(1) {
                let c = c.arr();
                cartes.push((s, c[0].str().unwrap().into(), c[6].int().unwrap(), c[4].num().unwrap(), c[1].num().unwrap()));
            }
        }
        // les parties déjà jouées ne disent plus rien sur une carte
        let p = x.g("moi").g("autour").g("p").num().unwrap_or(0.0);
        let mut temoins = revue::noms_inconnus();
        temoins.retain(|n| !citees.contains(n));
        if !temoins.is_empty() && p > 0.05 && p < 0.95 {
            cartes.push((0, r.choice(&temoins).clone(), 2, 0.0, 0.0));
        }
        for (s, nom, quand, baisse, proba) in cartes {
            let Some(v) = revue::verite_carte(&nom, s, mondes, graine + t, &fort) else { continue };
            let col = |i: usize| v.iter().map(|x| x[i].to_string()).collect::<Vec<_>>().join(",");
            let tenue = revue::tenait(&nom, quand == 1).unwrap_or(false) as i32;
            out.push(format!("{graine}\t{t}\t{s}\t{nom}\t{quand}\t{baisse}\t{proba}\t{tenue}\t{}\t{}", col(0), col(1)));
        }
    }
    j("replay_exit", &[])?;
    Ok(out)
}

fn bilan_autour(f: &str) -> i32 {
    // (graine, moment, baisse annoncée, probabilité, tenue, écart réel par monde)
    let l: Vec<(i64, i64, f64, f64, f64, Vec<f64>)> = std::fs::read_to_string(f)
        .expect("fichier")
        .lines()
        .map(|x| {
            let c: Vec<&str> = x.split('\t').collect();
            let v = |i: usize| c[i].split(',').map(|x| x.parse::<f64>().unwrap()).collect::<Vec<f64>>();
            let n = |i: usize| c[i].parse::<f64>().expect("nombre");
            (c[0].parse().unwrap(), c[4].parse().unwrap(), n(5), n(6), n(7), v(8).iter().zip(&v(9)).map(|(a, s)| s - a).collect())
        })
        .collect();
    let grappes = |s: &[&(i64, i64, f64, f64, f64, Vec<f64>)], f: &dyn Fn(&(i64, i64, f64, f64, f64, Vec<f64>)) -> Vec<f64>| {
        let mut m: std::collections::BTreeMap<i64, Vec<f64>> = Default::default();
        for x in s {
            m.entry(x.0).or_default().extend(f(x));
        }
        cluster(&m.into_values().collect::<Vec<_>>())
    };
    println!("{} cartes essayées ; points perdus quand l'adversaire la tient", l.len());
    for (nom, q, a, b) in [("pendant mon tour", 0, 0.0, 9.0), ("à son tour", 1, 0.0, 9.0), ("  4 à 10 points", 9, 0.0, 0.10), ("  10 points et plus", 9, 0.10, 9.0), ("témoins (jamais citées)", 2, -1.0, 9.0)] {
        let s: Vec<_> = l.iter().filter(|x| (x.1 == q || (q == 9 && x.1 < 2)) && x.2 >= a && x.2 < b).collect();
        if s.len() < 3 {
            continue;
        }
        let dit = s.iter().map(|x| x.2).sum::<f64>() / s.len() as f64;
        let (m, e) = grappes(&s, &|x| x.5.clone());
        println!("{nom:<26} {:3} cartes | annoncé {:5.1} | réel {:5.1} ± {:4.1}", s.len(), dit * 100.0, m * 100.0, e * 100.0);
    }
    println!("probabilité qu'il l'ait, annoncée et réelle :");
    for (a, b) in [(0.0, 0.1), (0.1, 0.2), (0.2, 0.35), (0.35, 1.1)] {
        let s: Vec<_> = l.iter().filter(|x| x.1 < 2 && x.3 >= a && x.3 < b).collect();
        if s.len() >= 3 {
            let (m, e) = grappes(&s, &|x| vec![x.4]);
            println!("  annoncé {:5.1} % | tenue {:5.1} % ± {:4.1} | {} cartes", s.iter().map(|x| x.3).sum::<f64>() / s.len() as f64 * 100.0, m * 100.0, e * 100.0, s.len());
        }
    }
    0
}

/// Victoires avec ma suite, avec celle de l'IA, et l'écart monde par monde : « ma,ma,… <tab> ia,ia,… ».
fn vrai(mondes: usize, graine: i64) -> Result<String, String> {
    let v = revue::verite(mondes, graine, &fort).ok_or("pas de tour jugé")?;
    let col = |i: usize| v.iter().map(|x| x[i].to_string()).collect::<Vec<_>>().join(",");
    Ok(format!("{}\t{}", col(0), col(1)))
}

/// (graine, sorte, annoncé, chances moi, chances ia, [écart réel par monde], victoires moi, victoires ia)
type Ligne = (i64, String, f64, f64, f64, Vec<f64>, Vec<f64>, Vec<f64>);

fn bilan(fichiers: &[String]) -> i32 {
    let mut l: Vec<Ligne> = vec![];
    for f in fichiers {
        for x in std::fs::read_to_string(f).expect("fichier").lines() {
            let c: Vec<&str> = x.split('\t').collect();
            let n = |i: usize| c[i].parse::<f64>().expect("nombre");
            let v = |i: usize| c[i].split(',').map(|x| x.parse::<f64>().unwrap()).collect::<Vec<f64>>();
            let (a, b) = (v(9), v(10));
            l.push((c[0].parse().unwrap(), c[3].into(), n(4), n(7), n(8), a.iter().zip(&b).map(|(x, y)| x - y).collect(), a, b));
        }
    }
    let parties: std::collections::BTreeSet<i64> = l.iter().map(|x| x.0).collect();
    println!("{} tours de {} parties", l.len(), parties.len());
    let grappes = |s: &[&Ligne], f: &dyn Fn(&Ligne) -> Vec<f64>| {
        let mut m: std::collections::BTreeMap<i64, Vec<f64>> = Default::default();
        for x in s {
            m.entry(x.0).or_default().extend(f(x));
        }
        cluster(&m.into_values().collect::<Vec<_>>())
    };
    let ligne = |nom: &str, garde: &dyn Fn(&Ligne) -> bool| {
        let s: Vec<&Ligne> = l.iter().filter(|x| garde(x)).collect();
        if s.is_empty() {
            return;
        }
        let dit = s.iter().map(|x| x.2 * x.5.len() as f64).sum::<f64>() / s.iter().map(|x| x.5.len() as f64).sum::<f64>();
        let (m, e) = grappes(&s, &|x| x.5.clone());
        println!("{nom:<26} {:3} tours | annoncé {:6.1} | réel {:6.1} ± {:4.1} points", s.len(), dit * 100.0, m * 100.0, e * 100.0);
    };
    ligne("signalés", &|x| x.1 == "signale");
    ligne("  dont 4 à 10 points", &|x| x.1 == "signale" && x.2 > -0.10);
    ligne("  dont 10 à 20 points", &|x| x.1 == "signale" && x.2 <= -0.10 && x.2 > -0.20);
    ligne("  dont 20 points et plus", &|x| x.1 == "signale" && x.2 <= -0.20);
    ligne("passagers (non signalés)", &|x| x.1 == "passager");
    ligne("petits (non signalés)", &|x| x.1 == "petit");
    println!("chances annoncées et victoires réelles (les deux suites) :");
    for b in 0..5 {
        let mut m: std::collections::BTreeMap<i64, (f64, f64)> = Default::default();
        let (mut dit, mut n) = (0.0, 0.0);
        for x in &l {
            for (p, v) in [(x.3, &x.6), (x.4, &x.7)] {
                if ((p * 5.0) as usize).min(4) == b {
                    let e = m.entry(x.0).or_default();
                    e.0 += v.iter().sum::<f64>();
                    e.1 += v.len() as f64;
                    dit += p * v.len() as f64;
                    n += v.len() as f64;
                }
            }
        }
        if n > 0.0 {
            let (r, e) = ratio_se(&m.into_values().collect::<Vec<_>>());
            println!("  annoncé {:5.1} % | gagné {:5.1} % ± {:4.1} | {n} parties", dit / n * 100.0, r * 100.0, e * 100.0);
        }
    }
    0
}

pub fn main(a: &[String]) -> i32 {
    if a.first().is_some_and(|x| x == "bilan") {
        return bilan(&a[1..]);
    }
    if a.len() == 2 && a[0] == "bilan_autour" {
        return bilan_autour(&a[1]);
    }
    let cartes = a.first().is_some_and(|x| x == "autour");
    let a = if cartes { &a[1..] } else { a };
    if a.len() == 3 && a[0] == "partie" {
        let g: i64 = arg(a, 1, "graine");
        let (_, p) = donne(g, &mut PyRandom::new(g as i128 * 7919)).expect("partie");
        std::fs::write(&a[2], p.dump()).expect("sortie");
        return 0;
    }
    if a.len() < 4 {
        eprintln!("banc_revue <parties> <graine0> <mondes> <sortie.tsv> [processus]\nbanc_revue bilan <sortie.tsv> [autres.tsv]");
        return 2;
    }
    let (n, s0, mondes): (i64, i64, usize) = (arg(a, 0, "parties"), arg(a, 1, "graine0"), arg(a, 2, "mondes"));
    let mut f = std::fs::File::create(&a[3]).expect("sortie");
    let t0 = std::time::Instant::now();
    let graines: Vec<i64> = (0..n).map(|i| s0 + i).collect();
    let mut errs = 0;
    pool::imap(procs(a, 4, 4), &graines, |&g| pool::attempt(|| if cartes { autour(g, mondes) } else { une(g, mondes) }).and_then(|x| x), |i, r| {
        match r {
            Ok(l) => {
                for x in &l {
                    writeln!(f, "{x}").expect("écriture");
                }
                println!("partie {} : {} lignes, {:.0} s", graines[i], l.len(), t0.elapsed().as_secs_f64());
            }
            Err(e) => {
                errs += 1;
                println!("partie {} : ERREUR {e}", graines[i]);
            }
        }
        true
    });
    println!("{errs} erreurs, {:.0} s", t0.elapsed().as_secs_f64());
    if cartes { bilan_autour(&a[3]) } else { bilan(&a[3..4]) }
}
