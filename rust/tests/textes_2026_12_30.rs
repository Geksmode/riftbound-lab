//! Textes montrés au joueur (chasse aux bugs du 2026-12-30, numéros 0, 1, 2, 6 et 28) : journal sans anglais ni code interne,
//! libellés qui disent Accelerate et Repeat, questions qui disent ce que fait la carte.
use std::sync::Arc;

use riftbound::agents::RandomAgent;
use riftbound::cards::registry;
use riftbound::game::{Agent, Counters, Game};
use riftbound::json::{parse, Json};
use riftbound::lang;
use riftbound::outils::exp_search::setup;
use riftbound::replay::{en_line, fr_line, set_names};
use riftbound::train::call;

/// La langue, les noms et la partie de la table sont communs au processus : un test à la fois.
fn seul() -> std::sync::MutexGuard<'static, ()> {
    static L: std::sync::Mutex<()> = std::sync::Mutex::new(());
    L.lock().unwrap_or_else(|e| e.into_inner())
}

fn partie() -> Game {
    let s = setup(71800000, "meta");
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(RandomAgent::new(1)), Box::new(RandomAgent::new(2))];
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 71800000, false, 8, Arc::new(Counters::default()));
    g.advance(false);
    g.bfs[1].name = "Dusk Rose Lab".into();
    set_names(["Akali".into(), "LeBlanc".into()]);
    g
}

#[test]
fn journal_en_francais() {
    let _l = seul();
    let g = partie();
    for (ligne, attendu) in [
        ("P0 plays a Sprite token at base ready", "Akali joue un jeton Sprite à la base, prêt"),
        ("P1 plays a Recruit token at 1", "LeBlanc joue un jeton Recruit à Dusk Rose Lab"),
        ("P0 discards Brittle Steel", "Akali défausse Brittle Steel"),
        ("P0 uses Seal of Insight: Add", "Akali utilise Seal of Insight pour ajouter une ressource"),
        ("Shipyard Skulker takes 2 (-1 might)", "Shipyard Skulker subit 2 dégât(s) (might -1)"),
        ("P1 plays Mega-Mech from banish (loc=1 free=True)", "LeBlanc joue Mega-Mech depuis les cartes bannies — à Dusk Rose Lab"),
        ("Mega-Mech can't be played there and stays banished", "Mega-Mech ne peut pas être joué(e) là : la carte reste bannie"),
        ("P0 does something unknown", "Akali does something unknown"),
    ] {
        assert_eq!(fr_line(&g, ligne), attendu);
    }
    assert_eq!(en_line(&g, "P1 plays a Reflection token at 1 ready"), "LeBlanc plays a Reflection token at Dusk Rose Lab, ready");
}

#[test]
fn journal_sans_cle_interne() {
    let _l = seul();
    let g = partie();
    for (ligne, attendu) in [
        ("P0 plays Clockwork Keeper from hand (calm_paid=True loc=base)", "Akali joue Clockwork Keeper — avec le coût supplémentaire, à la base"),
        ("P0 plays Bellows Breath from hand (rep=True)", "Akali joue Bellows Breath — Repeat"),
        ("P0 plays Bullet Time from hand (bf=1)", "Akali joue Bullet Time — Dusk Rose Lab"),
        ("P0 plays Disposal Order from hand (mode=draw)", "Akali joue Disposal Order — piocher"),
        ("P0 plays Scorched Earth from hand (tg=Mega-Mech#5 split=(5,))", "Akali joue Scorched Earth — cible Mega-Mech"),
        ("P0 plays X from hand (cle_inconnue=12)", "Akali joue X"),
    ] {
        assert_eq!(fr_line(&g, ligne), attendu);
    }
}

fn options(main: &str, runes: &str) -> Json {
    let s = format!(
        r#"{{"seed": 11, "first": 0, "decks": ["akali-g2", "leblanc-iq5"], "ai": [null, null],
        "p": [{{"hand": ["{main}"], "runes": [{runes}]}}, {{"bfs": [["Mega-Mech"], []]}}]}}"#
    );
    call("bac_new", &[Json::Str(s)]).unwrap();
    for _ in 0..20 {
        let v = parse(&call("step", &[]).unwrap()).unwrap();
        if !v.g("dec").is_null() {
            return v;
        }
    }
    panic!("pas de décision")
}

fn libelles(v: &Json) -> Vec<String> {
    v.g("dec").g("options").arr().iter().map(|o| o.g("label").str().unwrap().to_string()).collect()
}

const FURY: &str = r#"["Fury", false], ["Fury", false], ["Fury", false], ["Fury", false], ["Mind", false], ["Mind", false]"#;

#[test]
fn accelerate_et_repeat_dans_le_libelle() {
    let _l = seul();
    let l = libelles(&options("Legion Rearguard", FURY));
    assert!(l.contains(&"joue Legion Rearguard (à la base)".into()) && l.contains(&"joue Legion Rearguard (Accelerate, à la base)".into()), "{l:?}");
    let l = libelles(&options("Bellows Breath", FURY));
    assert!(l.iter().any(|x| x.starts_with("joue Bellows Breath (Repeat, cible Mega-Mech")), "{l:?}");
}

#[test]
fn rune_a_recycler_en_anglais() {
    let _l = seul();
    lang::set_en(true);
    let v = options("Staunch Survivor", r#"["Body", false], ["Body", false], ["Body", false], ["Body", true]"#);
    let i = libelles(&v).iter().position(|l| l.contains("Staunch Survivor")).expect("Staunch Survivor jouable");
    let v = parse(&call("act", &[Json::Int(i as i64)]).unwrap()).unwrap();
    let o: Vec<&str> = v.g("ask").g("options").arr().iter().map(|x| x.str().unwrap()).collect();
    lang::set_en(false);
    assert!(o.contains(&"recycle the ready Body rune") && o.contains(&"recycle the exhausted Body rune"), "{o:?}");
}

#[test]
fn les_questions_disent_l_effet() {
    let _l = seul();
    for (cle, fr, en) in [
        ("apothecary_pick", "Quelle unité renvoyer en main ?", "Which unit do you return to hand?"),
        ("trash_gear", "Quel équipement reprendre de ta défausse ?", "Which gear do you take back from your trash?"),
        ("name_tag", "Quel tag nommer ?", "Which tag do you name?"),
    ] {
        assert_eq!(registry().ask_text.get(cle).map(|s| s.as_str()), Some(fr));
        assert_eq!(lang::ASK_EN.iter().find(|x| x.0 == cle).map(|x| x.1), Some(en));
    }
}
