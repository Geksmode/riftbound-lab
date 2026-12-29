//! Modules de cartes (`cardsets/`), enregistrés dans l'ordre de `cardsets/__init__.py : MODULES`, après les cartes
//! du pool de `cards.py`.
use crate::cards::Registry;

mod common;
pub mod battlefields;
pub mod body;
pub mod calm;
pub mod chaos;
pub mod fury;
pub mod legends;
pub mod mind;
pub mod order;
pub mod pool;
pub mod radiance;

pub fn register_all(r: &mut Registry) {
    // cards.py : titres des questions, runes et Gold // Buff, cartes du pool, puis cardsets
    crate::cards_helpers::register_core_ask_text(r);
    crate::cards_helpers::register_core_cards(r);
    pool::register(r);
    // MODULES : battlefields, body, calm, chaos, fury, legends, mind, order, radiance
    battlefields::register(r);
    body::register(r);
    calm::register(r);
    chaos::register(r);
    fury::register(r);
    legends::register(r);
    mind::register(r);
    order::register(r);
    radiance::register(r);
    // cartes « mots-clés seulement » non modélisées par un module (register_keyword_only_cards)
    crate::cards_helpers::register_auto(r);
    // Leurs `choices` ne donnent que les cibles utiles à l'IA (Discipline : une unité à soi) alors que le texte permet
    // plus (« a unit ») : le joueur humain a toutes les cibles légales (355.8), y compris quand cette liste est vide.
    // Vérifié sur toutes les cartes par `tests/cibles_texte.rs`.
    for nom in TOUTES_LES_CIBLES {
        let im = r.impls.get_mut(*nom).unwrap();
        // « Deal 3 to a unit. Deal 3 to a unit. » : deux fois la même unité est permis
        im.all_choices = crate::cards_helpers::toutes_les_cibles(im, *nom == "Falling Star");
    }
    // « I can't be chosen by enemy spells and abilities » (Ruin Runner, 758) : contrôlé ici pour toutes les cartes, pour
    // qu'aucune ne puisse l'oublier. Vérifié par `tests/inciblable.rs`.
    for im in r.impls.values_mut() {
        for c in [&mut im.choices, &mut im.all_choices] {
            if !c.is_none() {
                *c = crate::cards_helpers::choix_ciblables(std::mem::take(c));
            }
        }
    }
}

const TOUTES_LES_CIBLES: &[&str] = &[
    "Against the Odds",
    "Blast of Power",
    "Block",
    "Clash of Giants",
    "Convergent Mutation",
    "Dancing Grenade",
    "Discipline",
    "Drag Under",
    "Falling Comet",
    "Falling Star",
    "Final Spark",
    "Forbidden Technique",
    "Guttural Roar",
    "Hidden Blade",
    "Ki Barrier",
    "Noxian Guillotine",
    "Onslaught",
    "Primal Strength",
    "Punch First",
    "Rocket Barrage",
    "Shock Blast",
    "Siphoning Strike",
    "Sky Splitter",
    "Stupefy",
    "Vengeance",
    "Wages of Pain",
];
