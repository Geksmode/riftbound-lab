//! Revue de partie (`train::replay_judge`, 2026-12-28).
//! - mêmes arguments, mêmes chiffres ; un coup comparé à lui-même a un écart nul partout ;
//! - la partie rejouée n'est pas touchée : mêmes images avant et après ;
//! - une partie perdue finit jugée perdue ; une demande impossible rend `null`.
use riftbound::json::{parse, Json};
use riftbound::pyrandom::PyRandom;
use riftbound::train::call;

fn seul() -> std::sync::MutexGuard<'static, ()> {
    static L: std::sync::Mutex<()> = std::sync::Mutex::new(());
    L.lock().unwrap_or_else(|e| e.into_inner())
}

fn j(f: &str, a: &[Json]) -> Json {
    parse(&call(f, a).unwrap_or_else(|e| panic!("{f} : {e}"))).unwrap()
}

/// Partie jouée au hasard contre l'IA de niveau 1, enregistrée comme le fait la page.
fn partie(graine: i64, coups: usize) -> Json {
    let mut r = PyRandom::new(graine as i128);
    j("new", &[Json::Int(graine), Json::Null, Json::Null, Json::Int(1), Json::Null, Json::Null, Json::Null]);
    let mut moves = vec![];
    let mut v = j("step", &[]);
    for _ in 0..coups {
        while v.g("busy").truthy() {
            v = j("step", &[]);
        }
        if v.g("ask").truthy() {
            let mull = v.g("ask").g("kind").str() == Some("mulligan");
            let x = parse(if mull { "[]" } else { "0" }).unwrap();
            v = j("answer", &[Json::Str(x.dump())]);
            moves.push(Json::Arr(vec!["ans".into(), x]));
            continue;
        }
        let n = v.g("dec").g("options").arr().len() as i64;
        if n == 0 || !v.g("winner").is_null() {
            break;
        }
        let i = r.randrange(n);
        v = j("act", &[Json::Int(i)]);
        moves.push(Json::Arr(vec!["act".into(), Json::Int(i)]));
    }
    let ai = j("ai_script", &[]);
    parse(&format!(
        r#"{{"seed": {graine}, "level": 1, "lvs": 10, "moves": {}, "ai": {}}}"#,
        Json::Arr(moves).dumps(false),
        ai.g("ai").dumps(false)
    ))
    .unwrap()
}

/// Images où tu joues un coup parmi plusieurs : (image, nombre de coups possibles).
fn decisions(r: &Json) -> Vec<(i64, i64)> {
    r.g("mine")
        .arr()
        .iter()
        .filter(|m| m.arr()[1].str().unwrap().starts_with("Tu joues"))
        .map(|m| m.arr()[0].int().unwrap())
        .map(|k| (k, j("replay_frame", &[Json::Int(k)]).g("v").g("dec").g("options").arr().len() as i64))
        .filter(|x| x.1 > 1)
        .collect()
}

fn juge(k: i64, is: &str, n: i64, g: i64) -> Json {
    j("replay_judge", &[Json::Int(k), parse(is).unwrap(), Json::Int(n), Json::Int(g)])
}

#[test]
fn meme_graine_meme_jugement_et_partie_intacte() {
    let _l = seul();
    let game = partie(5101, 60);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    assert!(r.g("desync").is_null());
    let ds = decisions(&r);
    assert!(ds.len() > 10, "{} décisions", ds.len());
    let avant: Vec<String> = (0..r.g("n").int().unwrap()).map(|k| call("replay_frame", &[Json::Int(k)]).unwrap()).collect();
    for &(k, n) in ds.iter().step_by(4) {
        let is = format!("[{}, {}, {}]", n - 1, 0, n - 1);
        let a = juge(k, &is, 6, 3);
        assert_eq!(a.dumps(false), juge(k, &is, 6, 3).dumps(false), "image {k}");
        let c = a.g("c").arr();
        assert_eq!(c.len(), 3);
        // troisième coup = premier : écart nul, erreur type nulle, mêmes chiffres
        assert_eq!(c[0].g("p").dumps(false), c[2].g("p").dumps(false));
        for part in ["fin", "rep"] {
            assert!(c[2].g("d").g(part).arr().iter().all(|x| x.arr().iter().all(|y| y.num() == Some(0.0))), "image {k}");
        }
        for x in c {
            let p = x.g("p").arr()[0].num().unwrap();
            assert!((0.0..=1.0).contains(&p), "{p}");
            assert!(!x.g("suite").arr().is_empty());
        }
    }
    let apres: Vec<String> = (0..avant.len()).map(|k| call("replay_frame", &[Json::Int(k as i64)]).unwrap()).collect();
    assert_eq!(avant, apres);
    j("replay_exit", &[]);
}

/// Partie perdue jusqu'au bout : les dernières décisions sont jugées perdues, jamais gagnées, et la première garde ses chances.
#[test]
fn une_partie_perdue_finit_jugee_perdue() {
    let _l = seul();
    let game = partie(5102, 400);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    assert_eq!(r.g("end").g("winner").int(), Some(1), "la graine doit donner une défaite : {}", r.g("end").dumps(false));
    let ds = decisions(&r);
    let p = |x: &Json| x.g("c").arr()[0].g("p").arr()[0].num().unwrap();
    let premier = juge(ds[0].0, "[0]", 12, 1);
    assert!(p(&premier) > 0.2, "{}", premier.dumps(false));
    let (k, n) = *ds.last().unwrap();
    let is = Json::Arr((0..n.min(5)).map(Json::Int).collect()).dumps(false);
    let der = juge(k, &is, 12, 1);
    for c in der.g("c").arr() {
        assert_eq!(c.g("gagne").int(), Some(0), "{}", c.dumps(false));
        assert!(c.g("p").arr()[0].num().unwrap() < 0.3, "{}", c.dumps(false));
    }
    j("replay_exit", &[]);
}

/// Une décision absente, un indice hors des coups possibles : `null`, pas une erreur ni un jugement inventé.
#[test]
fn demandes_impossibles() {
    let _l = seul();
    let game = partie(5103, 12);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    let (k, n) = decisions(&r)[0];
    assert!(juge(k, &format!("[{n}]"), 4, 0).is_null());
    assert!(juge(k, "[]", 4, 0).is_null());
    assert!(juge(100_000, "[0]", 4, 0).is_null());
    j("replay_exit", &[]);
}
