//! Entrées forgées venues de la page : un ami en duel, un lien `#replay=`, un fichier importé (audit du 2026-12-28).
//! Le moteur rend une erreur au lieu de paniquer : en WebAssembly, une panique laisse l'état emprunté et le module
//! reste inutilisable jusqu'au rechargement de la page.
use riftbound::json::parse;
use riftbound::train::call;

fn seul() -> std::sync::MutexGuard<'static, ()> {
    static L: std::sync::Mutex<()> = std::sync::Mutex::new(());
    L.lock().unwrap_or_else(|e| e.into_inner())
}

fn appel(f: &str, args: &str) -> Result<String, String> {
    call(f, parse(args).unwrap().arr())
}

#[test]
fn premier_joueur_hors_de_0_1() {
    let _l = seul();
    for first in ["2", "-1", "99"] {
        assert!(appel("duel_new", &format!("[7, null, null, {first}, null, null, 0, null]")).is_err(), "duel first={first}");
        assert!(appel("new", &format!("[7, null, {first}, 1, null, null, null]")).is_err(), "new first={first}");
    }
    assert!(appel("duel_new", "[7, null, null, 0, null, null, 2, null]").is_err(), "duel me=2");
    // le module répond toujours : une vraie partie démarre et avance
    appel("duel_new", "[7, null, null, 1, null, null, 0, null]").unwrap();
    appel("step", "[]").unwrap();
}

#[test]
fn etat_de_match_forge() {
    let _l = seul();
    let st = appel("match_new", r#"["bo3", 5, null, null]"#).unwrap();
    appel("match_duel_next", &format!("[{}]", riftbound::json::Json::from(st.clone()).dumps(false))).unwrap();
    for bad in [
        r#"{"mode": "bo1"}"#,
        r#"{"mode": "bo3", "seed": 1, "bfs": [[]], "used": [[], []], "wins": [0, 0], "history": []}"#,
        r#"{"mode": "bo3", "seed": 1, "bfs": [["A"], ["B"]], "used": [["A"], []], "wins": [0, 0], "history": []}"#,
        r#"{"mode": "bo3", "seed": 1, "bfs": [["A"], ["B"]], "used": [[], []], "wins": [0], "history": []}"#,
        r#"{"mode": "bo3", "seed": 1, "bfs": [["A"], ["B"]], "used": [[], []], "wins": [0, 0], "history": [{"first": 3, "winner": 0}]}"#,
    ] {
        let arg = format!("[{}]", riftbound::json::Json::from(bad.to_string()).dumps(false));
        assert!(appel("match_duel_next", &arg).is_err(), "{bad}");
    }
    let rec = format!(r#"[{}, 0, "[\"A\"]", 0]"#, riftbound::json::Json::from(st).dumps(false));
    assert!(appel("match_record", &rec).is_err(), "un seul battlefield");
}

#[test]
fn deck_en_json_tronque() {
    let _l = seul();
    for deck in [r#"{\"legend\": \"Akali\\"#, r#"{\"legend\": \"Akali\\u12"#] {
        assert!(appel("check", &format!(r#"["{deck}"]"#)).is_err(), "{deck}");
    }
}
