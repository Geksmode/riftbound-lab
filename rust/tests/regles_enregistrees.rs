//! Chaque partie neuve note le numéro des règles (`train::anciennes`) : elle se rejoue sans aucune des exceptions des vieilles parties. Celles d'avant
//! le numéro passent par ces exceptions (`rejeu_question.rs`, `repartition.rs`, `variantes.rs`).
use riftbound::json::{parse, Json};
use riftbound::pyrandom::PyRandom;
use riftbound::train::{call, regles_de, REGLES};

fn c(f: &str, a: Vec<Json>) -> Json {
    parse(&call(f, &a).unwrap_or_else(|e| panic!("{f} : {e}"))).unwrap()
}

/// Partie jouée au hasard jusqu'à `n` décisions à moi, enregistrée comme le fait la page (`recStart`, `recMove`).
fn partie(graine: i64, niveau: i64, n: usize) -> Json {
    let mut r = PyRandom::new(graine as i128);
    let meta = c("new", vec![graine.into(), Json::Null, Json::Null, niveau.into(), Json::Null, Json::Null, Json::Null]);
    let mut v = c("step", vec![]);
    let mut coups: Vec<Json> = vec![];
    while coups.len() < n && v.g("winner").is_null() {
        v = if v.g("busy").truthy() {
            c("step", vec![])
        } else if !v.g("ask").is_null() {
            let k = v.g("ask").g("options").arr().len();
            let x = if v.g("ask").g("kind").str() == Some("mulligan") { Json::Arr(vec![]) } else { Json::Int(r.randrange(k as i64)) };
            coups.push(Json::Arr(vec!["ans".into(), x.clone(), "".into()]));
            c("answer", vec![Json::Str(x.dump())])
        } else {
            let o = v.g("dec").g("options").arr().to_vec();
            let k = r.randrange(o.len() as i64);
            coups.push(Json::Arr(vec!["act".into(), k.into(), o[k as usize].g("label").clone()]));
            c("act", vec![k.into()])
        };
    }
    let mut g = parse(&format!("{{\"seed\":{graine},\"level\":{niveau},\"lvs\":10}}")).unwrap();
    g.set("first", meta.g("first").clone());
    g.set("regles", meta.g("regles").clone());
    g.set("bf", meta.g("bf").arr()[0].clone());
    g.set("obf", meta.g("bf").arr()[1].clone());
    g.set("moves", Json::Arr(coups));
    g.set("ai", c("ai_script", vec![]).g("ai").clone());
    g
}

#[test]
fn partie_neuve_rejouee_sans_exception() {
    let mut images = 0;
    for (graine, niveau) in [(1, 6), (2, 6), (3, 1), (4, 1), (5, 1), (6, 7), (7, 9), (8, 1), (9, 6)] {
        let g = partie(graine, niveau, 45);
        assert_eq!(regles_de(&g), REGLES, "le numéro est donné par `new`");
        let r = c("replay_load", vec![g.clone()]);
        assert!(r.g("desync").is_null(), "graine {graine}, niveau {niveau} : le rejeu s'arrête à la décision {}", r.g("desync").dump());
        images += r.g("n").int().unwrap();
        // « Jouer d'ici » : la partie d'exercice garde les règles sous lesquelles ses coups ont été joués
        let f = c("replay_from", vec![3i64.into()]);
        assert_eq!(regles_de(f.g("rec")), REGLES);
        c("replay_exit", vec![]);
        let r = c("resume", vec![g]);
        assert!(r.get("desync").is_none(), "reprise, graine {graine} : {}", r.g("why").dump());
    }
    assert!(images > 400, "{images} images : parties trop courtes");
}

#[test]
fn partie_sans_numero() {
    assert_eq!(regles_de(&parse("{\"seed\":1}").unwrap()), 0);
}
