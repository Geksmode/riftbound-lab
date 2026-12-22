//! `prefs <positions.jsonl> <sortie.jsonl> [processus]` : mini-Maia, étape « listes de choix »
//! (`docs/wiki/pages/mini-maia.md`). Pour chaque tour humain (`riftbound/replays/riftatlas/positions.js`) : la position est posée
//! dans le moteur, des tours possibles sont joués (guidés par les cartes et déplacements de l'humain, puis au hasard), et
//! chaque fin de tour est décrite par des critères visibles. Le tour joué par l'humain est la fin de tour la plus proche de
//! la sienne (`dist` : cartes jouées, place des unités, points). Une ligne par position : `h` (indice du choix humain),
//! `dist`, `x` (critères par fin de tour). Rien ici ne sert pendant une partie.
use std::sync::Arc;

use super::commun::args::{cpu, procs};
use super::commun::partie::{demarrer_agents, nouvelle};
use super::pool;
use super::texel::{features, KEYS};
use crate::ai::humain::{plus, PLUS};
use crate::ai::{Cfg, PolicyAgent, SearchAgent, SearchOpts};
use crate::game::{Counters, DeckList, Game, Zone, O};
use crate::jo;
use crate::json::{parse, Json};
use crate::pyrandom::PyRandom;
use crate::spec::spec;
use crate::value::{Loc, Value};

fn noms(j: &Json) -> Vec<String> {
    j.arr().iter().filter_map(|x| x.str()).map(|s| s.to_string()).collect()
}

fn connu(n: &str) -> bool {
    !n.is_empty() && crate::train::carte_modelisee(n)
}

/// Toutes les cartes d'un camp hors jetons (main, deck, défausse, plateau, cachées).
fn cartes(s: &Json) -> Vec<String> {
    let mut v = noms(s.g("hand"));
    v.extend(noms(s.g("deck")));
    v.extend(noms(s.g("trash")));
    let mut unites: Vec<&Json> = s.g("base").arr().iter().collect();
    for b in s.g("bfs").arr() {
        unites.extend(b.arr());
    }
    for u in unites {
        if !u.g("t").truthy() {
            v.push(u.g("n").str().unwrap_or("").to_string());
        }
        v.extend(noms(u.g("g")));
    }
    v.extend(s.g("gear").arr().iter().map(|x| x.g("n").str().unwrap_or("").to_string()).filter(|n| n != "Gold"));
    for h in s.g("hid").arr() {
        v.extend(noms(h));
    }
    v
}

/// Pose la position `p` (`deb`) : partie arrêtée à la phase principale du joueur actif.
pub fn pose(p: &Json, seed: i64) -> Result<Game, String> {
    let me = p.g("me").int().unwrap_or(0) as usize;
    let deb = p.g("deb").arr();
    let mut lists = vec![];
    for k in 0..2 {
        let s = &deb[k];
        let leg = p.g("leg").arr()[k].str().unwrap_or("").to_string();
        let bf = p.g("bf").arr()[k].str().unwrap_or("").to_string();
        let champ = p.g("champ").arr()[k].str().map(|x| x.to_string());
        let main: Vec<String> = cartes(s).into_iter().filter(|n| k == me || !n.is_empty()).collect();
        if let Some(n) = main.iter().chain([&leg, &bf]).chain(champ.iter()).find(|n| !connu(n)) {
            return Err(format!("carte inconnue ou non modélisée : « {n} »"));
        }
        let mut runes: Vec<String> = s.g("runes").arr().iter().map(|r| r.arr()[0].str().unwrap_or("").to_string()).collect();
        runes.extend(noms(s.g("rdeck")));
        runes.retain(|r| ["Body", "Calm", "Chaos", "Fury", "Mind", "Order"].contains(&r.as_str()));
        if main.len() < 12 || runes.len() < 6 {
            return Err("deck incomplet".into());
        }
        lists.push(DeckList { legend: leg, champion: champ, main, runes, battlefield: bf, extra_legends: vec![] });
    }
    let l1 = lists.pop().unwrap();
    let l0 = lists.pop().unwrap();
    let ag = (0..2).map(|i| Box::new(crate::agents::RandomAgent::new(seed as i128 + i)) as Box<dyn crate::game::Agent>).collect();
    let mut g = nouvelle(&[l0, l1], ag, Some(me), seed as i128, Arc::new(Counters::default()));
    demarrer_agents(&mut g);
    let mut ok = false;
    for _ in 0..300 {
        let Some(d) = g.advance(true) else { break };
        if d.kind == "main" && d.player == me && g.chain.is_empty() {
            ok = true;
            break;
        }
        // premier tour : personne ne joue rien avant le joueur actif
        let o = match d.kind {
            "main" => Value::Tuple(vec!["end".into()]),
            _ => Value::Tuple(vec!["pass".into()]),
        };
        g.apply(&o);
    }
    if !ok || g.winner.is_some() {
        return Err("phase principale non atteinte".into());
    }
    let fail = |_| "partie finie pendant la mise en place".to_string();
    for k in 0..2 {
        let s = &deb[k];
        // tout au deck, puis chaque carte à sa place
        let mut tas: Vec<O> = std::mem::take(&mut g.p[k].hand);
        tas.append(&mut g.p[k].trash);
        tas.append(&mut g.p[k].deck);
        let mut prends = |g: &mut Game, n: &str| -> O {
            match tas.iter().position(|&c| g.cname(c) == n) {
                Some(i) => tas.swap_remove(i),
                None => g.new_obj(n, k, false),
            }
        };
        for (zone, l) in [(Zone::Hand, noms(s.g("hand"))), (Zone::Trash, noms(s.g("trash"))), (Zone::Deck, noms(s.g("deck")))] {
            for n in l.iter().filter(|n| !n.is_empty()) {
                let c = prends(&mut g, n);
                g.o_mut(c).zone = Some(zone);
                match zone {
                    Zone::Hand => g.p[k].hand.push(c),
                    Zone::Trash => g.p[k].trash.push(c),
                    _ => g.p[k].deck.push(c),
                }
            }
        }
        if !s.g("champ").truthy() {
            g.p[k].champ.clear();
        }
        let mut lieux = vec![(Loc::Base, s.g("base"))];
        for (b, l) in s.g("bfs").arr().iter().enumerate() {
            lieux.push((Loc::Bf(b), l));
        }
        for (loc, l) in lieux {
            for u in l.arr() {
                let n = u.g("n").str().unwrap_or("");
                if !u.g("t").truthy() && !connu(n) {
                    return Err(format!("unité inconnue : « {n} »"));
                }
                let pret = k == me || !u.g("x").truthy();
                let c = if u.g("t").truthy() {
                    let c = g.new_token(n, k);
                    g.enter_board(c, k, loc, pret);
                    c
                } else {
                    let c = prends(&mut g, n);
                    g.enter_board(c, k, loc, pret);
                    c
                };
                g.o_mut(c).empowered = u.g("e").truthy();
                g.o_mut(c).exh = !pret;
                for e in noms(u.g("g")) {
                    let q = prends(&mut g, &e);
                    g.enter_board(q, k, loc, true);
                    crate::actions::attach(&mut g, q, c).map_err(fail)?;
                }
                if let Loc::Bf(b) = loc {
                    g.bfs[b].ctrl = Some(k);
                    g.bfs[b].contested = None;
                }
            }
        }
        for e in s.g("gear").arr() {
            let n = e.g("n").str().unwrap_or("");
            let lb = e.g("l").int().unwrap_or(-1);
            let loc = if lb >= 0 { Loc::Bf(lb as usize) } else { Loc::Base };
            let c = if spec(n).super_ == "Token" { g.new_token(n, k) } else { prends(&mut g, n) };
            g.enter_board(c, k, loc, !e.g("x").truthy());
        }
        for (b, l) in s.g("hid").arr().iter().enumerate() {
            for n in noms(l).iter().filter(|n| connu(n)) {
                let c = prends(&mut g, n);
                let t = g.turn_no - 1;
                let o = g.o_mut(c);
                o.zone = Some(Zone::Facedown);
                o.hidden_turn = Some(t);
                o.hidden_bf = Some(Loc::Bf(b));
                g.bfs[b].facedowns.push(c);
            }
        }
        let rs: Vec<_> = g.p[k].runes.drain(..).collect();
        for r in rs {
            g.r_mut(r).exhausted = false;
            g.p[k].rune_deck.push(r);
        }
        for r in s.g("runes").arr() {
            let dom = r.arr()[0].str().unwrap_or("");
            let Some(i) = g.p[k].rune_deck.iter().position(|&x| g.r(x).domain == dom) else { continue };
            let x = g.p[k].rune_deck.remove(i);
            g.r_mut(x).exhausted = k != me && r.arr()[1].truthy();
            g.p[k].runes.push(x);
        }
        g.p[k].points = s.g("pts").int().unwrap_or(0).clamp(0, 7);
        g.p[k].xp = s.g("xp").int().unwrap_or(0);
        g.p[k].pool_e = 0;
        g.p[k].turns = (p.g("t").int().unwrap_or(1) + 1) / 2;
        let l = g.p[k].legend;
        g.o_mut(l).empowered = s.g("leg").truthy();
        g.o_mut(l).exh = false;
    }
    g.chain.clear();
    g.trigq.clear();
    g.turn_no = p.g("t").int().unwrap_or(1).max(1);
    for b in 0..2 {
        if g.bfs[b].ctrl == Some(me) {
            g.bfs[b].scored.insert(me); // tenu au début du tour : déjà marqué
        }
    }
    g.need_cleanup = true;
    Ok(g)
}

/// Résumé d'une fin de tour : main, unités du joueur (nom@lieu), unités adverses, points.
struct Bilan {
    main: Vec<String>,
    moi: Vec<String>,
    adv: Vec<String>,
    pts: i64,
}

fn lieu(l: Option<Loc>) -> i64 {
    match l {
        Some(Loc::Bf(b)) => b as i64,
        _ => -1,
    }
}

fn bilan(g: &Game, me: usize) -> Bilan {
    let f = |p: usize| g.units(Some(p), None).iter().map(|&u| format!("{}@{}", g.cname(u), lieu(g.o(u).loc))).collect::<Vec<_>>();
    Bilan { main: g.p[me].hand.iter().map(|&c| g.cname(c).to_string()).collect(), moi: f(me), adv: f(1 - me), pts: g.p[me].points }
}

fn bilan_humain(p: &Json, me: usize) -> Bilan {
    let fin = p.g("fin").arr();
    let f = |s: &Json| {
        let mut v: Vec<String> = s.g("base").arr().iter().map(|u| format!("{}@-1", u.g("n").str().unwrap_or(""))).collect();
        for (b, l) in s.g("bfs").arr().iter().enumerate() {
            v.extend(l.arr().iter().map(|u| format!("{}@{b}", u.g("n").str().unwrap_or(""))));
        }
        v
    };
    Bilan { main: noms(fin[me].g("hand")), moi: f(&fin[me]), adv: f(&fin[1 - me]), pts: fin[me].g("pts").int().unwrap_or(0) }
}

fn ecart(a: &[String], b: &[String]) -> usize {
    let mut r = b.to_vec();
    let mut n = 0;
    for x in a {
        match r.iter().position(|y| y == x) {
            Some(i) => {
                r.swap_remove(i);
            }
            None => n += 1,
        }
    }
    n + r.len()
}

fn distance(a: &Bilan, h: &Bilan) -> f64 {
    ecart(&a.main, &h.main) as f64 + ecart(&a.moi, &h.moi) as f64 + 0.5 * ecart(&a.adv, &h.adv) as f64 + (a.pts - h.pts).abs() as f64
}

/// Un tour joué depuis `g0` : `guide` = cartes jouées et places finales de l'humain. Renvoie l'état juste avant « end ».
fn tour(g0: &Game, sa: &SearchAgent, me: usize, guide: Option<(&[String], &[String])>, r: &mut PyRandom, pol: &PolicyAgent) -> Option<Game> {
    let mut g = g0.clone_game();
    g.agents = crate::game::Agents(sa.policies(me));
    g.rng = PyRandom::new(r.getrandbits(30) as i128);
    let mut cartes: Vec<String> = guide.map(|x| x.0.to_vec()).unwrap_or_default();
    let fin_p = [0.12, 0.25, 0.4][r.randrange(3) as usize];
    let mut coups = 0;
    for _ in 0..400 {
        let d = g.advance(true)?;
        if d.kind != "main" {
            let a = pol.decide_pol(&mut g, &d).ok()?;
            g.apply(&a);
            continue;
        }
        if d.player != me {
            return None;
        }
        let opts = g.options_main(me).ok()?;
        coups += 1;
        let mut choix: Vec<usize> = vec![];
        if let Some((_, places)) = guide {
            for (i, o) in opts.iter().enumerate() {
                let l = o.list();
                match l[0].opt_str() {
                    Some("play") => {
                        let Value::Int(u) = l[1] else { continue };
                        if crate::plans::card_of(&g, u).is_some_and(|c| cartes.iter().any(|n| n == g.cname(c))) {
                            choix.push(i);
                        }
                    }
                    Some("move") => {
                        let (Value::Tuple(us) | Value::List(us)) = &l[1] else { continue };
                        let Some(dst) = l[2].opt_loc() else { continue };
                        if us.iter().all(|u| u.opt_obj().is_some_and(|o| places.iter().any(|p| *p == format!("{}@{}", g.cname(o), lieu(Some(dst)))))) {
                            choix.push(i);
                        }
                    }
                    _ => {}
                }
            }
            if choix.is_empty() || coups > 14 {
                return Some(g);
            }
        } else if coups > 9 || r.random() < fin_p {
            return Some(g);
        } else {
            choix = (1..opts.len()).collect();
            if choix.is_empty() {
                return Some(g);
            }
        }
        let i = choix[r.randrange(choix.len() as i64) as usize];
        let a = opts[i].clone();
        if guide.is_some() {
            if let (Some("play"), Value::Int(u)) = (a.list()[0].opt_str(), &a.list()[1]) {
                if let Some(c) = crate::plans::card_of(&g, *u) {
                    if let Some(k) = cartes.iter().position(|n| n == g.cname(c)) {
                        cartes.swap_remove(k);
                    }
                }
            }
        }
        g.apply(&a);
        if g.winner.is_some() {
            return None;
        }
    }
    None
}

fn une(p: &Json, seed: i64) -> Result<String, String> {
    let me = p.g("me").int().unwrap_or(0) as usize;
    let g0 = pose(p, seed)?;
    let sa = SearchAgent::new(seed as i128, SearchOpts::default());
    let pol = PolicyAgent { cfg: Arc::new(Cfg::new()), plan: None };
    let h = bilan_humain(p, me);
    let joue = noms(p.g("joue"));
    let (pts0, adv0) = (g0.p[me].points, g0.units(Some(1 - me), None).len());
    let mut r = PyRandom::new(seed as i128 * 31 + 7);
    let mut vus: Vec<(String, f64, Vec<f64>)> = vec![];
    for k in 0..90 {
        let guide = if k < 40 { Some((joue.as_slice(), h.moi.as_slice())) } else { None };
        let Some(mut g) = tour(&g0, &sa, me, guide, &mut r, &pol) else { continue };
        let b = bilan(&g, me);
        let mut cle = b.moi.clone();
        cle.sort();
        let mut m = b.main.clone();
        m.sort();
        let cle = format!("{cle:?}{m:?}{:?}{}", b.adv, b.pts);
        if vus.iter().any(|x| x.0 == cle) {
            continue;
        }
        let (_, f) = features(&mut g, me);
        let mut x = f.to_vec();
        x.extend(plus(&mut g, me, pts0, adv0));
        vus.push((cle, distance(&b, &h), x));
    }
    if vus.len() < 3 {
        return Err("moins de 3 fins de tour".into());
    }
    let best = (0..vus.len()).min_by(|&a, &b| vus[a].1.partial_cmp(&vus[b].1).unwrap()).unwrap();
    let xs: Vec<Json> = vus.iter().map(|v| Json::Arr(v.2.iter().map(|&z| Json::from((z * 1000.0).round() / 1000.0)).collect())).collect();
    Ok(jo! { "id" => p.g("id").clone(), "t" => p.g("t").clone(), "leg" => p.g("leg").arr()[me].clone(), "opp" => p.g("leg").arr()[1 - me].clone(),
        "h" => best as i64, "dist" => vus[best].1, "n" => vus.len() as i64, "x" => Json::Arr(xs) }
    .dumps(false))
}

/// Le tour que la version `v` de l'IA joue depuis la position : écart avec le tour humain (`distance`).
fn accord_un(p: &Json, seed: i64, v: &str) -> Result<f64, String> {
    use crate::game::Agent;
    let me = p.g("me").int().unwrap_or(0) as usize;
    let mut g = pose(p, seed)?;
    let (sm, n, ex, h, cfg) = super::exp_search::version(v);
    let o = SearchOpts { samples: n, search: Some(sm), sh_extra: Some(ex), horizon: h, cfg, ..Default::default() };
    let mut ia = SearchAgent::new(seed as i128, o);
    g.agents = crate::game::Agents(ia.policies(me));
    let pol = PolicyAgent { cfg: Arc::new(Cfg::new()), plan: None };
    let hb = bilan_humain(p, me);
    for _ in 0..300 {
        let Some(d) = g.advance(false) else { return Err("partie finie".into()) };
        let a = if d.player == me { ia.decide(&mut g, &d) } else { pol.decide_pol(&mut g, &d) }.map_err(|_| "partie finie")?;
        if d.kind == "main" && (d.player != me || a.list()[0].opt_str() == Some("end")) {
            return Ok(distance(&bilan(&g, me), &hb));
        }
        g.apply(&a);
    }
    Err("trop de coups".into())
}

/// `prefs accord <positions.jsonl> <processus> <version>...` : à quel point chaque version joue comme l'humain.
fn accord(a: &[String]) -> i32 {
    let t = std::fs::read_to_string(&a[1]).expect("positions");
    let l: Vec<(i64, String)> = t.lines().enumerate().map(|(i, x)| (i as i64, x.to_string())).collect();
    let n: usize = a[2].parse().expect("processus");
    let mut base: Vec<Option<f64>> = vec![];
    for v in &a[3..] {
        let r = pool::map(n, &l, |(i, x)| {
            let p = parse(x).ok()?;
            std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| accord_un(&p, 9000 + i, v))).ok()?.ok()
        });
        let m = |x: &[f64]| {
            let k = x.len() as f64;
            let m = x.iter().sum::<f64>() / k;
            (m, (x.iter().map(|y| (y - m) * (y - m)).sum::<f64>() / (k - 1.0) / k).sqrt())
        };
        let d: Vec<f64> = r.iter().filter_map(|x| *x).collect();
        let (moy, se) = m(&d);
        let ex: Vec<f64> = d.iter().map(|&x| (x <= 0.5) as i32 as f64).collect();
        let (e, es) = m(&ex);
        print!("{v} : {} tours, écart à l'humain {moy:.3} ± {se:.3}, même tour {:.1} % ± {:.1}", d.len(), 100.0 * e, 100.0 * es);
        if base.is_empty() {
            base = r;
        } else {
            let q: Vec<f64> = base.iter().zip(&r).filter_map(|(a, b)| Some(b.as_ref()? - a.as_ref()?)).collect();
            let (dm, ds) = m(&q);
            print!(" ; contre la première : {dm:+.3} ± {ds:.3}");
        }
        println!();
    }
    0
}

pub fn main(a: &[String]) -> i32 {
    if a.len() > 3 && a[0] == "accord" {
        return accord(a);
    }
    if a.len() < 2 {
        eprintln!("prefs <positions.jsonl> <sortie.jsonl> [processus]");
        return 2;
    }
    let t = std::fs::read_to_string(&a[0]).expect("positions");
    let l: Vec<(i64, String)> = t.lines().enumerate().map(|(i, x)| (i as i64, x.to_string())).collect();
    let out = pool::map(procs(a, 2, cpu()), &l, |(i, x)| {
        let p = parse(x).map_err(|e| e.to_string())?;
        std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| une(&p, 7000 + i))).unwrap_or_else(|_| Err("panique du moteur".into()))
    });
    let mut err: std::collections::BTreeMap<String, i64> = Default::default();
    let mut s = String::from(&jo! { "cles" => KEYS.iter().chain(PLUS.iter()).map(|k| k.to_string()).collect::<Vec<_>>() }.dumps(false));
    s.push('\n');
    let mut n = 0;
    for r in &out {
        match r {
            Ok(x) => {
                n += 1;
                s.push_str(x);
                s.push('\n');
            }
            Err(e) => *err.entry(e.clone()).or_default() += 1,
        }
    }
    std::fs::write(&a[1], s).expect("sortie");
    let mut e: Vec<_> = err.into_iter().collect();
    e.sort_by_key(|x| -x.1);
    println!("{n} positions chargées sur {} ({:.0} %)", out.len(), 100.0 * n as f64 / out.len().max(1) as f64);
    for (k, v) in e.iter().take(12) {
        println!("  {v:4} {k}");
    }
    0
}
