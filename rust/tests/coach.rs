//! Le conseil (« Conseil », « Trouver mes erreurs », exercices) vient de l'IA la plus haute de la table (décision de l'utilisateur,
//! 2026-12-29 ; avant, le niveau 8), et l'écart qu'il donne à un coup est le sien.
use std::collections::BTreeMap;

use riftbound::json::{parse, Json};
use riftbound::train::call;

fn j(f: &str, a: &[Json]) -> Json {
    parse(&call(f, a).unwrap_or_else(|e| panic!("{f} : {e}"))).unwrap()
}

/// La moyenne de 8 conseils, comme sur la page, donne presque toujours le coup que l'IA la plus haute jouerait à cette décision, ou un coup
/// à moins de 2 points de chances du sien. Le conseil ne change ni la partie, ni les numéros d'objets.
#[test]
fn le_conseil_est_celui_de_l_ia_la_plus_haute() {
    let g: Vec<Json> = [5101, 5102, 5103].iter().map(|&g| partie(g)).collect();
    let (mut n, mut pareil, mut proche) = (0, 0, 0);
    for game in &g {
        let r = j("replay_load", &[Json::Str(game.dump())]);
        for m in r.g("mine").arr() {
            let k = Json::Int(m.arr()[0].int().unwrap());
            let ia = j("replay_ia", &[k.clone(), Json::Int(1)]);
            let image = call("replay_frame", &[k.clone()]).unwrap();
            let mut s: BTreeMap<i64, f64> = BTreeMap::new();
            for _ in 0..8 {
                for x in j("replay_hint", &[k.clone(), Json::Int(99)]).arr().iter().filter(|x| x.g("ia").truthy()) {
                    *s.entry(x.g("i").int().unwrap()).or_default() += x.g("gap").num().unwrap_or(-100.0) / 8.0;
                }
            }
            assert_eq!(image, call("replay_frame", &[k]).unwrap());
            if s.len() < 2 || ia.is_null() {
                continue;
            }
            let mieux = s.values().copied().fold(f64::NEG_INFINITY, f64::max);
            let sien = s[&ia.g("i").arr()[0].int().unwrap()];
            n += 1;
            pareil += (sien == mieux) as usize;
            proche += (mieux - sien < 20.0 / 9.0) as usize;
        }
        j("replay_exit", &[]);
    }
    println!("{n} décisions : même coup {pareil}, à moins de 2 points {proche}");
    assert!(n >= 25 && proche * 10 >= n * 9, "{proche} sur {n}");
}

/// Six unités prêtes : l'humain voit chaque groupe à déplacer, l'IA une liste plus courte. Le conseil prend quand même son meilleur coup parmi
/// ceux que l'IA regarderait, le coup de l'IA en est, et le coup joué est noté où qu'il soit dans la liste.
#[test]
fn le_conseil_regarde_les_coups_de_l_ia() {
    let spec = r#"{"seed": 11, "first": 0, "decks": ["akali-g2", "leblanc-iq5"], "ai": [null, null], "p": [
        {"base": ["Stalwart Poro", "Stalwart Poro", "Lonely Poro", "Scuttle Crab", "Noxus Hopeful", "Mournful Witness"], "runes": [["Body", false], ["Body", false], ["Fury", false]]},
        {"base": ["Honest Broker"], "bfs": [["Honest Broker"], []]}]}"#;
    j("bac_new", &[Json::from(spec)]);
    let mut v = j("step", &[]);
    while v.g("dec").is_null() {
        v = j("step", &[]);
    }
    let n = v.g("dec").g("options").arr().len() as i64;
    assert!(n > 60, "{n} coups : la position ne teste plus rien");
    for i in [0, n / 2, n - 1] {
        let h = j("hint", &[Json::Int(99), Json::Int(i)]);
        let l = h.arr();
        assert!(l[0].g("ia").truthy() && l[0].g("gap").num() == Some(0.0), "{}", l[0].dumps(false));
        assert!((1..=5).contains(&l.iter().filter(|x| x.g("ia").truthy()).count()));
        assert!(l.iter().any(|x| x.g("i").int() == Some(i)), "coup {i} pas noté");
        // la chance de gagner après chaque coup, dans la même unité que l'écart (10 valent 9 points)
        let p = |x: &Json| x.g("p").num().expect("coup sans chance de gagner");
        assert!(l.iter().all(|x| (0.0..=1.0).contains(&p(x))));
        assert!(l.iter().filter_map(|x| x.g("gap").num().map(|g| (p(x) - p(&l[0])) * 1000.0 / 9.0 - g)).all(|e| e.abs() < 0.07));
    }
}

/// Une partie jouée en suivant le conseil, au format enregistré par la page.
fn partie(graine: i64) -> Json {
    j("new", &[Json::Int(graine), Json::Null, Json::Null, Json::Int(1), Json::Null, Json::Null, Json::Null]);
    let (mut v, mut moves) = (j("step", &[]), vec![]);
    for _ in 0..60 {
        while v.g("busy").truthy() {
            v = j("step", &[]);
        }
        if v.g("ask").truthy() {
            let x = if v.g("ask").g("kind").str() == Some("mulligan") { "[]" } else { "0" };
            v = j("answer", &[Json::from(x)]);
            moves.push(format!("[\"ans\", {x}]"));
            continue;
        }
        if v.g("dec").g("options").arr().is_empty() || !v.g("winner").is_null() {
            break;
        }
        let i = j("hint", &[Json::Int(1)]).arr().first().and_then(|x| x.g("i").int()).unwrap_or(0);
        v = j("act", &[Json::Int(i)]);
        moves.push(format!("[\"act\", {i}]"));
    }
    let ai = j("ai_script", &[]).g("ai").dumps(false);
    parse(&format!(r#"{{"seed": {graine}, "level": 1, "lvs": 10, "moves": [{}], "ai": {ai}}}"#, moves.join(", "))).unwrap()
}

/// Des coups différents n'ont pas tous le même écart. Partie entière, conseils suivis, décisions à 25 coups et plus.
#[test]
fn chaque_coup_a_son_ecart() {
    let mut total = (0, 0);
    for graine in [5101, 5102, 5103] {
        j("new", &[Json::Int(graine), Json::Null, Json::Null, Json::Int(1), Json::Null, Json::Null, Json::Null]);
        let mut v = j("step", &[]);
        loop {
            while v.g("busy").truthy() {
                v = j("step", &[]);
            }
            if v.g("ask").truthy() {
                let m = v.g("ask").g("kind").str() == Some("mulligan");
                v = j("answer", &[Json::from(if m { "[]" } else { "0" })]);
                continue;
            }
            let n = v.g("dec").g("options").arr().len();
            if n == 0 || !v.g("winner").is_null() {
                break;
            }
            let h = if n > 1 { j("hint", &[Json::Int(99)]) } else { Json::Arr(vec![]) };
            // à deux points de la fin, beaucoup de coups gagnent ou perdent vraiment pareil
            if n >= 25 && v.g("st").g("pts").arr().iter().all(|p| p.int() < Some(6)) {
                let mut par: BTreeMap<String, usize> = BTreeMap::new();
                for x in h.arr() {
                    *par.entry(x.g("gap").dumps(false)).or_default() += 1;
                }
                let k = *par.values().max().unwrap();
                println!("{graine} : {k} sur {}", h.arr().len());
                total = (total.0 + k, total.1 + h.arr().len());
            }
            let i = h.arr().first().and_then(|x| x.g("i").int()).unwrap_or_else(|| v.g("dec").g("options").arr()[0].g("i").int().unwrap());
            v = j("act", &[Json::Int(i)]);
        }
    }
    // des coups sans effet valent vraiment pareil (Back Off dans le vide, quelle que soit la cible)
    assert!(total.0 * 3 < total.1, "{} coups sur {} au même écart", total.0, total.1);
}

/// L'adversaire tient les deux battlefields à un point de la victoire et je n'ai qu'un Poro : il gagne à son tour quoi que je joue.
/// La fin de MON tour n'est pas perdue, c'est la réponse adverse qui l'est.
#[test]
fn une_defaite_au_tour_adverse_est_annoncee() {
    let spec = r#"{"seed": 11, "first": 0, "decks": ["akali-g2", "leblanc-iq5"], "ai": [null, null], "p": [
        {"hand": ["Stalwart Poro"], "runes": [["Body", false], ["Body", false], ["Fury", false], ["Fury", false]], "pts": 0},
        {"bfs": [["Sunlit Guardian", "Sunlit Guardian"], ["Sunlit Guardian", "Sunlit Guardian"]], "pts": 7}]}"#;
    j("bac_new", &[Json::from(spec)]);
    let mut v = j("step", &[]);
    while v.g("dec").is_null() {
        v = j("step", &[]);
    }
    let h = j("hint", &[Json::Int(99)]);
    assert!(h.arr().len() >= 2, "{}", h.dumps(false));
    for x in h.arr() {
        assert_eq!(x.g("gap").str(), Some("perd la partie"), "{}", h.dumps(false));
    }
}
