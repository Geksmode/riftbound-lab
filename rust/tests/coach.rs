//! Le coach (« Conseil », « Trouver mes erreurs », exercices) est l'IA la plus forte de la table, et l'écart qu'il donne à un
//! coup est le sien. Avant le 2026-12-23, il était resté sur un ancien réglage : 15,8 % ± 3,0 de victoires contre le niveau 8.
use std::collections::BTreeMap;

use riftbound::ai::{coach_opts, level_opts, LEVELS};
use riftbound::json::{parse, Json};
use riftbound::train::call;

fn j(f: &str, a: &[Json]) -> Json {
    parse(&call(f, a).unwrap_or_else(|e| panic!("{f} : {e}"))).unwrap()
}

#[test]
fn le_coach_suit_le_niveau_le_plus_fort() {
    let (c, n) = (coach_opts(), level_opts(LEVELS));
    assert_eq!((c.search, c.horizon), (n.search, n.horizon));
    assert_eq!(c.cfg.num("rep", 0.0), n.cfg.num("rep", 0.0));
    assert_eq!(c.cfg.num("val", 0.0), n.cfg.num("val", 0.0));
    assert!(n.cfg.num("react_mix", 0.0) > 0.0 && c.cfg.num("react_mix", 0.0) == n.cfg.num("react_mix", 0.0));
}

/// Une finaliste désastreuse donne sa note à tous les coups non finalistes : sans `note_tous`, des dizaines de coups différents ont
/// le même écart, qui n'est le leur pour aucun. Partie entière, conseils suivis, décisions à 25 coups et plus.
#[test]
fn chaque_coup_a_son_ecart() {
    let mut pire = (0, 0);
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
            if n >= 25 {
                let mut par: BTreeMap<String, usize> = BTreeMap::new();
                for x in h.arr() {
                    *par.entry(x.g("gap").dumps(false)).or_default() += 1;
                }
                let k = *par.values().max().unwrap();
                println!("{graine} : {k} sur {}", h.arr().len());
                if k * pire.1.max(1) > pire.0 * h.arr().len() {
                    pire = (k, h.arr().len());
                }
            }
            let i = h.arr().first().and_then(|x| x.g("i").int()).unwrap_or_else(|| v.g("dec").g("options").arr()[0].g("i").int().unwrap());
            v = j("act", &[Json::Int(i)]);
        }
    }
    // des coups sans effet valent vraiment pareil (Back Off dans le vide, quelle que soit la cible : 7 coups sur 25) ; sans
    // `note_tous`, le tas va jusqu'à 30 coups sur 39
    assert!(pire.0 * 2 < pire.1, "{} coups sur {} au même écart", pire.0, pire.1);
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
