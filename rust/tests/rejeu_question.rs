//! Question posée à l'humain pendant la réflexion de l'IA (2026-12-28, trouvée par `banc_revue`, graine 470000002). L'IA essaie ses coups sur
//! des copies de la partie ; l'humain y était interrogé pour de vrai (« Abandoned Hall : utiliser cet effet ? »). Au rejeu, l'IA suit ses
//! coups enregistrés sans réfléchir : la question ne revenait pas, « Revoir » et « Analyser » s'arrêtaient là.
use riftbound::ai::{level_opts, SearchAgent};
use riftbound::json::{parse, Json};
use riftbound::train::{call, revue};

fn seul() -> std::sync::MutexGuard<'static, ()> {
    static L: std::sync::Mutex<()> = std::sync::Mutex::new(());
    L.lock().unwrap_or_else(|e| e.into_inner())
}

fn j(f: &str, a: &[Json]) -> Json {
    parse(&call(f, a).unwrap_or_else(|e| panic!("{f} : {e}"))).unwrap()
}

const VIEILLE: &str = include_str!("data/question_pendant_reflexion.json");

/// Une partie enregistrée avant la correction, avec sa question fantôme, se rejoue maintenant jusqu'à la même fin.
#[test]
fn une_vieille_partie_se_rejoue_jusqu_au_bout() {
    let _l = seul();
    let g = parse(VIEILLE).unwrap();
    let r = j("replay_load", &[Json::from(VIEILLE)]);
    assert!(r.g("desync").is_null(), "arrêt à la décision {}", r.g("desync").dumps(false));
    assert_eq!(r.g("same").dumps(false), "true", "{}", r.g("end").dumps(false));
    // une entrée par coup ou réponse enregistrés : notes et analyses gardent leur numéro
    assert_eq!(r.g("mine").arr().len(), g.g("moves").arr().len());
    j("replay_exit", &[]);
}

/// Une réponse de trop suivie d'un coup qui ne correspond pas : le rejeu s'est écarté, il s'arrête au lieu d'inventer une suite.
#[test]
fn une_vraie_divergence_arrete_toujours_le_rejeu() {
    let _l = seul();
    let mut g = parse(VIEILLE).unwrap();
    let mut m = g.g("moves").arr().to_vec();
    let coup = m[82].arr_mut();
    coup.truncate(2);
    coup.push("joue une carte qui n'est pas là".into());
    g.set("moves", Json::Arr(m));
    let r = j("replay_load", &[Json::Str(g.dump())]);
    assert_eq!(r.g("desync").int(), Some(81));
    j("replay_exit", &[]);
}

/// La même donne rejouée aujourd'hui : enregistrée puis rejouée, elle est identique, sans question fantôme.
#[test]
fn la_donne_se_rejoue_fidelement() {
    let _l = seul();
    let g = parse(VIEILLE).unwrap();
    let mut ag = SearchAgent::new(470000002, level_opts(6));
    j("new", &[g.g("seed").clone(), Json::Null, Json::Null, Json::Int(6), g.g("mine").clone(), g.g("opp").clone(), Json::Null]);
    let mut moves = vec![];
    let mut v = j("step", &[]);
    for _ in 0..400 {
        while v.g("busy").truthy() {
            v = j("step", &[]);
        }
        if v.g("ask").truthy() {
            let x = parse(if v.g("ask").g("kind").str() == Some("mulligan") { "[]" } else { "0" }).unwrap();
            v = j("answer", &[Json::Str(x.dump())]);
            moves.push(Json::Arr(vec!["ans".into(), x]));
            continue;
        }
        if v.g("dec").g("options").arr().is_empty() || !v.g("winner").is_null() {
            break;
        }
        let i = revue::coup_de(&mut ag).expect("coup") as i64;
        v = j("act", &[Json::Int(i)]);
        moves.push(Json::Arr(vec!["act".into(), Json::Int(i)]));
    }
    let mut p = g.clone();
    p.set("moves", Json::Arr(moves));
    p.set("ai", j("ai_script", &[]).g("ai").clone());
    let mut res = Json::Null;
    if !v.g("winner").is_null() {
        res = parse(&format!(r#"{{"winner": {}, "pts": {}}}"#, v.g("winner").dumps(false), v.g("st").g("pts").dumps(false))).unwrap();
    }
    p.set("result", res);
    let r = j("replay_load", &[Json::Str(p.dump())]);
    assert!(r.g("desync").is_null() && r.g("same").truthy(), "arrêt à la décision {}", r.g("desync").dumps(false));
    j("replay_exit", &[]);
}

/// L'IA qui tient Star-Crossed voit plus de coups qu'un joueur ordinaire (`Agent::wide_choice`) ; au rejeu, l'IA qui suit son script doit voir
/// les mêmes (`banc_revue`, graine 472000023).
#[test]
fn ia_avec_star_crossed_se_rejoue() {
    let _l = seul();
    let r = j("replay_load", &[Json::from(include_str!("data/ia_star_crossed.json"))]);
    assert!(r.g("desync").is_null() && r.g("same").truthy(), "arrêt à la décision {}", r.g("desync").dumps(false));
    j("replay_exit", &[]);
}

/// Partie enregistrée juste avant le 2026-12-30 : l'IA y tuait les unités dans leur ordre d'arrivée en jeu, sans question
/// `damage_pick` dans son journal. Le rejeu garde cette répartition.
#[test]
fn partie_d_avant_la_repartition_des_degats() {
    let _l = seul();
    let r = j("replay_load", &[Json::from(include_str!("data/avant_repartition.json"))]);
    assert!(r.g("desync").is_null() && r.g("same").truthy(), "arrêt à la décision {}", r.g("desync").dumps(false));
    j("replay_exit", &[]);
}
