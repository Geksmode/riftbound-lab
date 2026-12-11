//! Bac à sable de la table (train::bac_new, 2026-12-10) : une position posée à la main.
//! - refus : carte inconnue, carte non modélisée, mauvaise zone, points atteints, deux camps sur un battlefield ;
//! - position posée telle que demandée, phase principale du joueur actif, rien sur la chaîne ;
//! - même position = même partie ; rien de caché (deux mains visibles) ; une partie normale ensuite cache de nouveau la
//!   main de l'IA.
use riftbound::json::{parse, Json};
use riftbound::train::call;

fn spec(p0: &str, p1: &str, ai: &str) -> String {
    format!(r#"{{"seed": 11, "first": 0, "decks": ["akali-g2", "leblanc-iq5"], "ai": {ai}, "p": [{p0}, {p1}]}}"#)
}

const P0: &str = r#"{"hand": ["Stalwart Poro", "Stalwart Poro"], "top": ["Sunlit Guardian"], "base": ["Stalwart Poro"],
  "bfs": [["Stalwart Poro"], []], "runes": [["Body", false], ["Body", true], ["Fury", false]], "pts": 3}"#;
const P1: &str = r#"{"hand": ["Stalwart Poro"], "bfs": [[], ["Stalwart Poro"]], "runes": [["Mind", false]], "pts": 7}"#;

fn new(s: &str) -> Result<String, String> {
    call("bac_new", &[Json::Str(s.into())])
}

fn step() -> Json {
    parse(&call("step", &[]).unwrap()).unwrap()
}

#[test]
fn refus() {
    let cas = [
        (r#"{"hand": ["Carte Qui N'Existe Pas"]}"#, "inconnue"),
        (r#"{"hand": ["XP Tracker"]}"#, "modélisée"),
        (r#"{"base": ["Stalwart Poro"], "bfs": [["Void Seeker"]]}"#, "ne va pas"),
        (r#"{"pts": 8}"#, "points"),
        (r#"{"runes": [["Sable", false]]}"#, "rune inconnue"),
    ];
    for (p0, attendu) in cas {
        let e = new(&spec(p0, "{}", "[null, null]")).expect_err(p0);
        assert!(e.contains(attendu), "{p0} : {e}");
    }
    let e = new(&spec(r#"{"bfs": [["Stalwart Poro"], []]}"#, r#"{"bfs": [["Stalwart Poro"], []]}"#, "[null, null]")).unwrap_err();
    assert!(e.contains("190.3.a"), "{e}");
}

#[test]
fn position_posee_et_rejouee_a_l_identique() {
    let run = || {
        let m = parse(&new(&spec(P0, P1, "[null, null]")).unwrap()).unwrap();
        assert_eq!(m.g("bac").arr().len(), 2);
        let mut v = step();
        for _ in 0..20 {
            if !v.g("dec").is_null() || !v.g("ask").is_null() {
                break;
            }
            v = step();
        }
        v
    };
    let v = run();
    let st = v.g("st");
    let p = st.g("p").arr();
    let names = |j: &Json| -> Vec<String> { j.arr().iter().map(|x| x.arr()[1].str().unwrap_or("").to_string()).collect() };
    assert_eq!(names(p[0].g("hand")), ["Stalwart Poro", "Stalwart Poro"]);
    // les deux mains visibles : la main du joueur 2 n'est pas cachée (« ? »)
    assert_eq!(names(p[1].g("hand")), ["Stalwart Poro"]);
    assert_eq!(st.g("pts").arr()[0].int(), Some(3));
    assert_eq!(st.g("pts").arr()[1].int(), Some(7));
    assert!(st.g("chain").arr().is_empty());
    assert_eq!(v.g("dec").g("kind").str(), Some("main"), "{}", v.dumps(false));
    let a = v.dumps(false);
    assert_eq!(run().dumps(false), a, "même position, même partie");
    // partie normale ensuite : la main de l'IA est de nouveau cachée
    call("new", &[11.into(), Json::Null, 0.into(), 1.into(), "akali-g2".into(), "leblanc-iq5".into(), Json::Null]).unwrap();
    let mut v = step();
    for _ in 0..10 {
        if v.g("st").g("p").arr()[1].g("hand").arr().len() > 0 {
            break;
        }
        v = step();
    }
    assert!(names(v.g("st").g("p").arr()[1].g("hand")).iter().all(|n| n == "?"), "main de l'IA visible après le bac à sable");
}
