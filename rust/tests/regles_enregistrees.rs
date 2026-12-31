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
    let _l = seul();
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

/// La langue de la table est commune au processus.
fn seul() -> std::sync::MutexGuard<'static, ()> {
    static L: std::sync::Mutex<()> = std::sync::Mutex::new(());
    L.lock().unwrap_or_else(|e| e.into_inner())
}

/// Parties jouées au hasard sur le moteur de la version 0.3.0 (commit 017ad74, règles 1). `etats` : `empreinte` de chacun de leurs états, relevée
/// sur ce moteur en les rejouant. D'abord une par traduction des règles 2, puis celles que rien ne traduit.
const REGLES_1: &str = include_str!("data/regles_1.json");
const TRADUITES: [&str; 6] = [
    "[Accelerate] face cachée, coup de l'IA",
    "[Accelerate] face cachée, coup du joueur",
    "Promising Future, réponse de l'IA",
    "Promising Future, réponse du joueur",
    "Arise!, jetons redressés sans question",
    "clé interne dans le texte d'une réponse",
];
/// (partie, décision où « Revoir » s'arrête, carte en cause)
const ARRETEES: [(&str, i64, &str); 4] = [
    ("donne 1236", 12, "Bomb"),
    ("donne 2814", 26, "Shen, Scourge of Shadows"),
    ("donne 70198", 17, "Kha'Zix, Mutating Horror"),
    ("donne 50073", 15, "LeBlanc, Fragmented"),
];

/// Ce que voit le joueur dans un état : tour, points, mains, piles, runes, unités et chaîne (empreinte courte).
fn empreinte(st: &Json) -> String {
    let mut s = format!("{} {} {} {}", st.g("t").dump(), st.g("tp").dump(), st.g("pts").dump(), st.g("chain").arr().len());
    for p in st.g("p").arr() {
        for k in ["hand", "deck", "trash", "runes", "rdeck", "xp", "base", "gear"] {
            s += &p.g(k).dump();
        }
    }
    for b in st.g("bfs").arr() {
        for k in ["n", "c", "u", "g"] {
            s += &b.g(k).dump();
        }
    }
    riftbound::md5::md5_hex(s.as_bytes())[..8].to_string()
}

/// Rejoue `g` et rend l'arrêt annoncé. Chaque image doit être un état de la partie d'origine, dans l'ordre : jamais une position fausse.
fn revoir(g: &Json, nom: &str) -> Json {
    let r = c("replay_load", vec![g.clone()]);
    let mut suite = g.g("etats").str().unwrap().split(' ');
    let mut avant = String::new();
    for k in 0..r.g("n").int().unwrap() {
        let e = empreinte(c("replay_frame", vec![k.into()]).g("v").g("st"));
        assert!(e == avant || suite.any(|x| x == e), "{nom} : l'image {k} n'est pas dans la partie d'origine");
        avant = e;
    }
    if r.g("desync").is_null() {
        assert!(r.g("same").truthy() && suite.next().is_none(), "{nom} : fin différente");
    }
    c("replay_exit", vec![]);
    r.g("desync").clone()
}

#[test]
fn parties_des_regles_1() {
    let _l = seul();
    let l = parse(REGLES_1).unwrap();
    let (traduites, arretees) = l.arr().split_at(TRADUITES.len());
    assert_eq!(arretees.len(), ARRETEES.len());
    for langue in ["fr", "en"] {
        riftbound::lang::set_lang(langue);
        for (g, nom) in traduites.iter().zip(TRADUITES) {
            assert_eq!(regles_de(g), 1);
            assert!(revoir(g, nom).is_null(), "{nom}, {langue} : arrêt");
            let r = c("resume", vec![g.clone()]);
            assert!(r.get("desync").is_none(), "{nom}, {langue} : reprise, {}", r.g("why").dump());
            // la partie finie se reprend juste avant les derniers coups de l'IA
            let e = empreinte(r.g("v").g("st"));
            assert!(g.g("etats").str().unwrap().split(' ').rev().take(8).any(|x| x == e), "{nom} : position reprise");
            // sans la traduction, la partie ne se reprend plus
            let mut neuve = g.clone();
            neuve.set("regles", REGLES);
            assert!(c("resume", vec![neuve]).get("desync").is_some(), "{nom} : traduction inutile");
        }
        for (g, (nom, n, carte)) in arretees.iter().zip(ARRETEES) {
            assert_eq!(revoir(g, nom).int(), Some(n), "{nom}, {langue}");
            let r = c("resume", vec![g.clone()]);
            assert_eq!(r.g("desync").int(), Some(n + 1), "{nom}, {langue} : reprise");
            assert!(r.g("why").str().unwrap().contains(carte), "{nom} : {}", r.g("why").dump());
        }
    }
    riftbound::lang::set_lang("fr");
}

#[test]
fn partie_sans_numero() {
    assert_eq!(regles_de(&parse("{\"seed\":1}").unwrap()), 0);
}
