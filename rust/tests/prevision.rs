//! Prévision de combat de la table (`train::preview`, 2026-12-21).
//! - vérité : ce qui est annoncé comme certain est ce qui arrive quand personne ne joue rien, sur des positions au hasard
//!   (toutes les unités modélisées, mains et runes garnies, coups joués avant) et des réponses au hasard aux questions ;
//! - la partie réelle ne change pas d'un octet : mêmes vues, même journal de l'IA, avec et sans prévision ;
//! - aucune fuite : main, deck et carte cachée adverses échangés, même prévision ;
//! - cas à la main : Tank, Assault, Shield, choix de répartition, carte cachée, pas de prévision hors combat ou en duel.
use std::collections::BTreeSet;

use riftbound::cards::registry;
use riftbound::json::{parse, Json};
use riftbound::pyrandom::PyRandom;
use riftbound::spec::specs;
use riftbound::train::call;

/// les noms des joueurs sont communs à tout le processus : un test à la fois
static SEUL: std::sync::Mutex<()> = std::sync::Mutex::new(());

fn seul() -> std::sync::MutexGuard<'static, ()> {
    SEUL.lock().unwrap_or_else(|e| e.into_inner())
}

fn c(f: &str, a: &[Json]) -> Json {
    parse(&call(f, a).unwrap_or_else(|e| panic!("{f} {a:?} : {e}"))).unwrap()
}

fn settle(mut v: Json) -> Json {
    for _ in 0..2000 {
        if !v.g("busy").truthy() {
            return v;
        }
        v = c("step", &[]);
    }
    panic!("la partie n'avance plus");
}

/// Un coup : `(true, i)` = act, `(false, i)` = answer.
type Mv = (bool, i64);

fn go(m: Mv) -> Json {
    settle(c(if m.0 { "act" } else { "answer" }, &[m.1.into()]))
}

fn load(spec: &str, log: &[Mv]) -> Json {
    c("bac_new", &[spec.into()]);
    let mut v = settle(c("step", &[]));
    for &m in log {
        v = go(m);
    }
    v
}

fn opts(v: &Json) -> &[Json] {
    v.g("dec").g("options").arr()
}

/// uid -> (nom, camp) des unités en jeu
fn units(v: &Json) -> Vec<(i64, String)> {
    let st = v.g("st");
    let mut out = vec![];
    let all = st.g("p").arr().iter().map(|p| p.g("base")).chain(st.g("bfs").arr().iter().map(|b| b.g("u")));
    for l in all {
        out.extend(l.arr().iter().map(|u| (u.g("u").int().unwrap(), u.g("n").str().unwrap_or("").to_string())));
    }
    out
}

fn uids(p: &Json, k: &str) -> BTreeSet<i64> {
    p.g(k).arr().iter().map(|x| x.g("u").int().unwrap()).collect()
}

fn names(p: &Json, k: &str) -> Vec<String> {
    let mut v: Vec<String> = p.g(k).arr().iter().map(|x| x.g("n").str().unwrap().to_string()).collect();
    v.sort();
    v
}

fn is_pass(o: &Json) -> bool {
    o.g("k").str() == Some("pass")
}

/// Joue `first` puis tout le monde passe ; réponses au hasard. Renvoie la vue finale et les lignes du journal.
fn passe(first: Option<i64>, v0: &Json, r: &mut PyRandom) -> (Json, Vec<String>) {
    let mut lines = vec![];
    let mut v = v0.clone();
    v.set("log", Json::Arr(vec![])); // les lignes du coup d'avant sont déjà passées
    if let Some(i) = first {
        v = go((true, i));
    }
    for _ in 0..200 {
        lines.extend(v.g("log").arr().iter().map(|l| l.arr()[1].str().unwrap_or("").to_string()));
        if !v.g("ask").is_null() {
            let n = v.g("ask").g("options").arr().len();
            v = go((false, r.randrange(n as i64)));
        } else if let Some(i) = opts(&v).iter().position(is_pass) {
            v = go((true, i as i64));
        } else {
            return (v, lines);
        }
    }
    panic!("le combat ne finit pas");
}

fn pool(t: &str) -> Vec<String> {
    let im = &registry().impls;
    specs().iter().filter(|(n, s)| s.type_ == t && s.super_ != "Token" && im.contains_key(n.as_str())).map(|(n, _)| n.clone()).collect()
}

fn js(v: &[String]) -> String {
    Json::Arr(v.iter().map(|x| x.as_str().into()).collect()).dumps(false)
}

#[test]
fn prevision_egale_l_issue_reelle() {
    let _seul = seul();
    let (us, sp) = (pool("Unit"), pool("Spell"));
    let decks: Vec<String> = riftbound::decks::decks().keys().cloned().collect();
    let mut why: std::collections::BTreeMap<String, usize> = Default::default();
    let (mut n, mut sure, mut partial, mut ms, mut worst) = (0, 0, 0, 0.0f64, 0.0f64);
    let graines = std::env::var("RB_PREV_N").ok().and_then(|x| x.parse().ok()).unwrap_or(150);
    for seed in 0..graines {
        let mut r = PyRandom::new(77_000 + seed as i128);
        let some = |r: &mut PyRandom, l: &[String], k: i64| -> Vec<String> { (0..k).map(|_| r.choice(l).clone()).collect() };
        let runes = r#"[["Body",false],["Calm",false],["Chaos",false],["Fury",false],["Mind",false],["Order",false],["Fury",false],["Order",false]]"#;
        let (a, b) = (1 + r.randrange(3), 1 + r.randrange(3));
        let (h0, h1) = ([some(&mut r, &sp, 3), some(&mut r, &us, 1)].concat(), [some(&mut r, &sp, 3), some(&mut r, &us, 1)].concat());
        let (p0, p1) = (some(&mut r, &us, a), some(&mut r, &us, b));
        let spec = format!(
            r#"{{"seed": {seed}, "first": 0, "decks": ["{}", "{}"], "ai": [null, null], "p": [
              {{"hand": {}, "base": {}, "runes": {runes}, "pts": {}}}, {{"hand": {}, "bfs": [{}, []], "runes": {runes}, "pts": 2}}]}}"#,
            r.choice(&decks).clone(), r.choice(&decks).clone(), js(&h0), js(&p0), r.randrange(8), js(&h1), js(&p1)
        );
        let Ok(_) = call("bac_new", &[spec.as_str().into()]) else { continue }; // deck pas encore jouable
        let mut log: Vec<Mv> = vec![];
        for _ in 0..8 {
            let v = load(&spec, &log);
            if !v.g("winner").is_null() {
                break;
            }
            if !v.g("ask").is_null() {
                assert_eq!(c("preview", &[Json::Null]), Json::Null, "pas de prévision pendant une question");
                log.push((false, r.randrange(v.g("ask").g("options").arr().len() as i64)));
                continue;
            }
            let mut cand: Vec<Option<i64>> = vec![];
            if v.g("st").g("sd").g("combat").truthy() {
                cand.push(None);
            }
            let mv: Vec<i64> = opts(&v).iter().enumerate().filter(|(_, o)| o.g("k").str() == Some("move")).map(|(i, _)| i as i64).collect();
            for _ in 0..2 {
                if !mv.is_empty() {
                    cand.push(Some(*r.choice(&mv)));
                }
            }
            for i in cand {
                load(&spec, &log);
                let t = std::time::Instant::now();
                let p = c("preview", &[i.map_or(Json::Null, Json::Int)]);
                let dt = t.elapsed().as_secs_f64() * 1e3;
                ms += dt;
                worst = worst.max(dt);
                if p.is_null() {
                    continue;
                }
                n += 1;
                if p.g("sure").truthy() { sure += 1 } else { partial += 1 }
                *why.entry(format!("{} {} fin {} morts {}", p.g("sure").dumps(false), p.g("dep").dumps(false), !p.g("end").is_null(), !p.g("dead").arr().is_empty())).or_default() += 1;
                for _ in 0..2 {
                    let v0 = load(&spec, &log);
                    let ctx = || format!("graine {seed}, coups {log:?}, prévision de {i:?} : {}\n{spec}", p.dumps(false));
                    let (v1, lines) = passe(i, &v0, &mut r);
                    let txt = lines.join("\n");
                    let after: BTreeSet<i64> = units(&v1).iter().map(|x| x.0).collect();
                    // morts du journal, par nom (« Nom meurt »)
                    let morts = |nm: &str| lines.iter().filter(|l| l.strip_suffix(" meurt").is_some_and(|x| x == nm)).count();
                    let dead = names(&p, "dead");
                    for (u, nm) in units(&v0) {
                        let want = dead.iter().filter(|x| **x == nm).count();
                        assert!(morts(&nm) >= want, "{nm} devait mourir\n{}\n{txt}", ctx());
                        if p.g("sure").truthy() {
                            assert!(morts(&nm) == want, "{nm} est mort sans être annoncé\n{}\n{txt}", ctx());
                            assert!(!uids(&p, "dead").contains(&u) || !after.contains(&u) || lines.iter().any(|l| l.contains("joue")), "{nm} ({u}) est encore là\n{}\n{txt}", ctx());
                        }
                    }
                    let (st0, st1) = (v0.g("st"), v1.g("st"));
                    let b = p.g("bf").int().unwrap() as usize;
                    if !p.g("end").is_null() && p.g("end").g("conq").truthy() {
                        let bfn = p.g("bfn").str().unwrap();
                        assert!(lines.iter().any(|l| l.contains(&format!("prend le contrôle de {bfn}"))), "conquête\n{}\n{txt}", ctx());
                    }
                    if !p.g("pts").is_null() {
                        for k in 0..2 {
                            let d = st1.g("pts").arr()[k].int().unwrap() - st0.g("pts").arr()[k].int().unwrap();
                            assert_eq!(Some(d), p.g("pts").arr()[k].int(), "points\n{}\n{txt}", ctx());
                        }
                        assert_eq!(v1.g("winner"), p.g("win"), "gagnant\n{}\n{txt}", ctx());
                        assert_eq!(st1.g("bfs").arr()[b].g("c"), p.g("last"), "contrôle final\n{}\n{txt}", ctx());
                    }
                }
            }
            log.push((true, r.randrange(opts(&v).len() as i64)));
        }
    }
    println!("{why:#?}");
    println!("{n} prévisions : {sure} entièrement certaines, {partial} partielles ; {:.2} ms en moyenne, {worst:.1} ms au pire", ms / n.max(1) as f64);
    assert!(n >= graines && sure * 3 > n, "trop peu de prévisions : {n}, dont {sure} certaines");
}

/// Partie normale contre l'IA : la suite des vues, avec ou sans prévisions à chaque décision.
fn partie(seed: i64, avec: bool) -> (Vec<String>, usize) {
    let mut out = vec![c("new", &[seed.into(), Json::Null, 0.into(), 1.into(), "akali-g2".into(), "leblanc-iq5".into(), Json::Null]).dumps(false)];
    let mut n = 0;
    let mut v = c("step", &[]);
    let mut acts = 0;
    for i in 0..1500 {
        out.push(v.dumps(false));
        if avec {
            for j in std::iter::once(Json::Null).chain((0..opts(&v).len()).map(Json::from)) {
                n += (call("preview", &[j]).unwrap() != "null") as usize;
            }
        }
        if !v.g("winner").is_null() || acts > 45 {
            break;
        }
        v = if v.g("busy").truthy() {
            c("step", &[])
        } else if !v.g("ask").is_null() {
            let x: Json = if v.g("ask").g("kind").str() == Some("mulligan") { Json::Arr(vec![]) } else { 0.into() };
            c("answer", &[x])
        } else {
            acts += 1;
            let o = opts(&v);
            // vers un battlefield si possible, sinon une carte, sinon n'importe quoi : des combats dans les deux sens
            let bf = |x: &Json| x.g("k").str() == Some("move") && !matches!(x.g("loc").str(), Some("base"));
            let k = o.iter().rposition(bf).or(o.iter().position(|x| x.g("k").str() == Some("play"))).unwrap_or(i % o.len());
            c("act", &[k.into()])
        };
    }
    out.push(call("ai_script", &[]).unwrap());
    out.push(call("undo", &[]).unwrap());
    (out, n)
}

#[test]
fn la_partie_ne_change_pas() {
    let _seul = seul();
    let mut tot = 0;
    for seed in [3, 11, 21, 40, 77, 101, 102, 103] {
        let (a, _) = partie(seed, false);
        let (b, n) = partie(seed, true);
        assert_eq!(a.len(), b.len(), "graine {seed}");
        for (i, (x, y)) in a.iter().zip(&b).enumerate() {
            assert!(x == y, "graine {seed}, étape {i} :\n{x}\n{y}");
        }
        tot += n;
    }
    println!("{tot} prévisions sans effet sur les parties");
    assert!(tot > 20, "trop peu de prévisions : {tot}");
}

fn duel_simple(p0: &str, p1: &str) -> (Json, Json) {
    let spec = format!(r#"{{"seed": 5, "first": 0, "decks": ["akali-g2", "leblanc-iq5"], "bf": ["Void Gate", "Star Spring"], "ai": [null, null], "p": [{p0}, {p1}]}}"#);
    let v = load(&spec, &[]);
    // le déplacement de toutes les unités de la base vers le premier battlefield
    let i = opts(&v).iter().enumerate().filter(|(_, o)| o.g("k").str() == Some("move") && o.g("loc").int() == Some(0) || o.g("loc").str() == Some("0") && o.g("k").str() == Some("move"))
        .max_by_key(|(_, o)| o.g("us").arr().len()).unwrap_or_else(|| panic!("aucun déplacement : {}", v.g("dec").dumps(false))).0;
    (c("preview", &[i.into()]), v)
}

#[test]
fn cas_a_la_main() {
    let _seul = seul();
    // Stalwart Poro (2 Might, Shield 1) défend contre Stalwart Poro : 2 contre 3, l'attaquant meurt seul
    let (p, _) = duel_simple(r#"{"base": ["Stalwart Poro"]}"#, r#"{"bfs": [["Stalwart Poro"], []]}"#);
    assert_eq!(p.g("sure"), &Json::Bool(true), "{}", p.dumps(false));
    assert_eq!(p.g("dead").arr().len(), 1, "{}", p.dumps(false));
    assert_eq!(p.g("dead").arr()[0].g("p").int(), Some(0));
    assert_eq!(p.g("end").g("ctrl").int(), Some(1));
    assert_eq!(p.g("end").g("conq"), &Json::Bool(false));
    // trois contre un : le défenseur (3 Might) tue un seul des trois (2 chacun), au choix de l'adversaire
    let (p, _) = duel_simple(r#"{"base": ["Stalwart Poro", "Stalwart Poro", "Stalwart Poro"]}"#, r#"{"bfs": [["Stalwart Poro"], []]}"#);
    assert_eq!(names(&p, "dead"), ["Stalwart Poro"], "{}", p.dumps(false));
    assert_eq!(p.g("dead").arr()[0].g("p").int(), Some(1), "seule la mort du défenseur est certaine");
    assert_eq!(p.g("maybe").arr().len(), 3, "{}", p.dumps(false));
    assert_eq!(p.g("dep").dumps(false), r#"["opp"]"#);
    assert_eq!(p.g("end").g("conq"), &Json::Bool(true));
    assert_eq!(p.g("pts").arr()[0].int(), Some(1), "{}", p.dumps(false));
    // hors combat : battlefield vide
    let (p, _) = duel_simple(r#"{"base": ["Stalwart Poro"]}"#, r#"{"bfs": [[], ["Stalwart Poro"]]}"#);
    assert_eq!(p, Json::Null);
}

#[test]
fn aucune_fuite() {
    let _seul = seul();
    // la main adverse et le dessus de son deck échangés : mêmes cartes non vues, même prévision
    let (us, sp) = (pool("Unit"), pool("Spell"));
    let mut vus = 0;
    for seed in 0..60 {
        let mut r = PyRandom::new(5_000 + seed);
        let (atk, def): (Vec<String>, Vec<String>) =
            ((0..2).map(|_| r.choice(&us).clone()).collect(), (0..2).map(|_| r.choice(&us).clone()).collect());
        let (x, y): (Vec<String>, Vec<String>) =
            ((0..4).map(|_| r.choice(&sp).clone()).collect(), (0..4).map(|_| r.choice(&us).clone()).collect());
        let runes = r#"[["Body",false],["Calm",false],["Chaos",false],["Fury",false],["Mind",false],["Order",false]]"#;
        let p0 = format!(r#"{{"base": {}, "runes": {runes}}}"#, js(&atk));
        let mk = |h: &[String], t: &[String]| format!(r#"{{"hand": {}, "top": {}, "bfs": [{}, []], "runes": {runes}}}"#, js(h), js(t), js(&def));
        let strip = |p: &Json| {
            // sans les identifiants, qui dépendent de l'ordre de pose de la position
            jo(&names(p, "dead"), &names(p, "maybe"), p)
        };
        let (a, _) = duel_simple(&p0, &mk(&x, &y));
        let (b, _) = duel_simple(&p0, &mk(&y, &x));
        assert_eq!(strip(&a), strip(&b), "graine {seed}");
        vus += !a.is_null() as i32;
    }
    assert!(vus > 40, "{vus}");
}

fn jo(d: &[String], m: &[String], p: &Json) -> String {
    let f = |k: &str| p.g(k).dumps(false);
    format!("{d:?} {m:?} {} {} {} {} {} {}", f("end"), f("pts"), f("win"), f("sure"), f("dep"), f("draw"))
}

#[test]
fn absente_en_duel() {
    let _seul = seul();
    let r = c("duel_new", &[5.into(), Json::Null, Json::Null, 0.into(), "akali-g2".into(), "leblanc-iq5".into(), 0.into(), Json::Null]);
    assert!(!r.is_null());
    assert_eq!(call("preview", &[Json::Null]).unwrap(), "null");
    call("duel_off", &[]).unwrap();
}
