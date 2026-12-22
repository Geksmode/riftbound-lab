//! Decks par défaut de l'IA (`train::default_decks`) : chaque légende en a un, il est jouable par le moteur et ne
//! contient aucune carte bannie en Standard (ban list de `cards_unique.csv`, colonne `banned_standard`).
use riftbound::json::Json;
use riftbound::train;

#[test]
fn legaux_et_complets() {
    let cat = riftbound::json::parse(&train::catalog()).expect("catalogue illisible");
    let legendes: Vec<String> = cat
        .g("cards")
        .arr()
        .iter()
        .filter(|c| c.g("t").str() == Some("Legend") && c.g("m").truthy())
        .map(|c| c.g("n").str().unwrap().to_string())
        .collect();
    let dflt = train::default_decks();
    let mut pb: Vec<String> = vec![];
    for lg in &legendes {
        match dflt.get(lg) {
            None => pb.push(format!("{lg} : pas de deck par défaut")),
            Some(k) => {
                let d: Json = train::tload(k).json();
                let e = train::validate(&d);
                if !e.is_empty() {
                    pb.push(format!("{lg} ({k}) : {}", e.join(" | ")));
                }
            }
        }
    }
    assert!(pb.is_empty(), "decks par défaut à corriger :\n{}", pb.join("\n"));
    assert_eq!(dflt.len(), legendes.len());
}

/// Légendes méta (`plans_legendes::META`, mode `meta` d'`exp_search`) : chacune a un deck par défaut, et un plan par
/// légende ; les cartes (`garde`, `cles`) des fiches refaites le 2026-12-06 (listes de tournoi, guides) existent et
/// sont modélisées.
#[test]
fn legendes_meta_ont_deck_et_plan() {
    use riftbound::plans_legendes::{leg, plan_for, META};
    let dflt = train::default_decks();
    let cat = riftbound::json::parse(&train::catalog()).expect("catalogue illisible");
    let noms: std::collections::BTreeSet<String> =
        cat.g("cards").arr().iter().filter(|c| c.g("m").truthy()).map(|c| c.g("n").str().unwrap().to_string()).collect();
    for lg in META {
        let k = dflt.get(lg).unwrap_or_else(|| panic!("{lg} : pas de deck par défaut"));
        let d = train::tload(k);
        assert_ne!(plan_for(&d.list()).name(), "", "{lg}");
        let fiche = &leg().iter().find(|x| x.0 == lg).unwrap_or_else(|| panic!("{lg} : pas de fiche")).1;
        for c in fiche.garde.iter().chain(fiche.cles.iter()) {
            if fiche.maj == "2026-12-06" || fiche.conf == "guide" {
                assert!(noms.contains(*c), "{lg} : carte de plan inconnue ou non modélisée : {c}");
            }
        }
    }
}

/// Plans de la table (2026-12-21) : une liste d'après ban d'Akali ou de LeBlanc suit son guide, une liste d'avant ban
/// garde son plan existant (Gorica, Hook tempo).
#[test]
fn plan_table_suit_le_ban() {
    use riftbound::plans_legendes::{plan_mesure, plan_table};
    let dd = riftbound::train::default_decks();
    for (lg, carte) in [("Akali, Rogue Assassin", "Stellacorn Herder"), ("LeBlanc, Deceiver", "Baited Hook")] {
        let mut d = riftbound::train::tload(&dd[lg]).list();
        assert!(!d.main.iter().any(|c| c == carte), "{lg} : liste par défaut d'avant ban");
        assert_ne!(plan_table(&d).name(), plan_mesure(&d).name(), "{lg}");
        d.main.push(carte.to_string());
        assert_eq!(plan_table(&d).name(), plan_mesure(&d).name(), "{lg} avec {carte}");
    }
    let vex = riftbound::train::tload(&dd["Vex, Gloomist"]).list();
    assert_eq!(plan_table(&vex).name(), plan_mesure(&vex).name());
}
