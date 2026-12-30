//! Les coups que l'IA regarde ne visent pas le mauvais camp : pas de bonus à une unité du joueur, pas de dégâts à la sienne.
//! Bug d'origine (2026-12-30) : au niveau 6, l'IA donnait Call to Glory et Battle Preparations aux unités du joueur ; au
//! niveau 10, elle tirait Hextech Ray sur sa propre Kai'Sa et gâchait les légendes Miss Fortune, Kennen et Shen.
//! Le joueur humain, lui, garde toutes les cibles légales (355.8).
use std::sync::Arc;

use riftbound::actions::card_choices;
use riftbound::agents::RandomAgent;
use riftbound::game::{Agent, Counters, Game, Zone, O};
use riftbound::outils::exp_search::setup;
use riftbound::value::{Loc, Value};

const BONUS: &[&str] = &[
    "Call to Glory", "Battle Preparations", "Friendship", "Feral Strength", "Combat Experience", "Twilight Shroud", "Blood Rush", "Cleave",
    "Vault Breaker", "Dominus", "Brawl", "Consult the Heavens", "Hold 'Em", "Punch First", "Discipline",
];
const DEGATS: &[&str] = &["Hextech Ray", "Incinerate", "Void Seeker", "Gust"];

/// Joueur actif riche ; `mes` unités à lui et `siennes` à l'adversaire, une à la base et une sur un battlefield chacun.
fn partie(moi: bool, lui: bool) -> (Game, usize, Vec<O>) {
    let s = setup(71800000, "meta");
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(RandomAgent::new(1)), Box::new(RandomAgent::new(2))];
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 71800000, false, 8, Arc::new(Counters::default()));
    g.advance(false);
    let me = g.tp;
    g.p[me].pool_e = 60;
    g.p[me].pool_p.add("A", 30);
    let mut us = vec![];
    for (pid, oui, b) in [(me, moi, 0), (1 - me, lui, 1)] {
        for l in [Loc::Base, Loc::Bf(b)] {
            if oui {
                let o = g.new_obj("Pakaa Cub", pid, false);
                us.push(g.enter_board(o, pid, l, true));
            }
        }
    }
    (g, me, us)
}

fn choix(g: &mut Game, me: usize, nom: &str) -> Vec<Vec<usize>> {
    let c = g.new_obj(nom, me, false);
    g.o_mut(c).zone = Some(Zone::Hand);
    g.p[me].hand.push(c);
    let tout = g.every_choice;
    let v = card_choices(g, me, c, "hand", false, false, tout).unwrap();
    v.iter().map(|ch| camps(g, &ch.g("tg"))).collect()
}

fn camps(g: &Game, tg: &Value) -> Vec<usize> {
    if tg.is_none() {
        return vec![];
    }
    tg.list().iter().filter_map(|u| g.obj(u.opt_int()? as u32)).map(|o| g.o(o).ctrl).collect()
}

#[test]
fn les_bonus_vont_a_ses_unites() {
    for nom in BONUS {
        let (mut g, me, _) = partie(true, true);
        let cs = choix(&mut g, me, nom);
        assert!(!cs.is_empty(), "{nom} : plus aucun coup");
        assert!(cs.iter().flatten().all(|&p| p == me), "{nom} : l'IA regarde une unité adverse");
        let (mut g, me, _) = partie(false, true);
        assert!(choix(&mut g, me, nom).iter().all(|t| t.is_empty()), "{nom} : sans unité à elle, l'IA garde la carte");
    }
}

#[test]
fn les_degats_vont_aux_unites_adverses() {
    for nom in DEGATS {
        let (mut g, me, _) = partie(true, true);
        let cs = choix(&mut g, me, nom);
        assert!(!cs.is_empty() && cs.iter().flatten().all(|&p| p != me), "{nom} : {cs:?}");
        let (mut g, me, _) = partie(true, false);
        assert!(choix(&mut g, me, nom).is_empty(), "{nom} : l'IA vise sa propre unité");
    }
}

#[test]
fn l_humain_garde_toutes_les_cibles() {
    for nom in BONUS.iter().chain(DEGATS).filter(|n| **n != "Twilight Shroud") {
        let (mut g, me, _) = partie(true, true);
        g.every_choice = true;
        let mut vus: Vec<usize> = choix(&mut g, me, nom).into_iter().flatten().collect();
        vus.sort();
        vus.dedup();
        // Discipline et Punch First : `all_choices` passe par la table (tests/cibles_texte.rs)
        if !["Discipline", "Punch First"].contains(nom) {
            assert_eq!(vus, [0, 1], "{nom}");
        }
    }
}

/// Capacités de légende : la cible est à l'IA et peut s'en servir.
#[test]
fn les_legendes_ne_se_gachent_pas() {
    for (nom, inclinee) in [("Miss Fortune, Bounty Hunter", false), ("Kennen, Heart of the Tempest", false), ("Shen, Eye of Twilight", true)] {
        let (mut g, me, us) = partie(true, true);
        let leg = g.cur_leg(me);
        g.o_mut(leg).name = nom.into();
        g.p[me].legend_name = nom.into();
        g.o_mut(leg).empowered = true;
        g.set_exhausted(leg, false);
        g.set_exhausted(us[0], true); // à la base, déjà inclinée
        let opts = g.options_main(me).unwrap();
        let vises: Vec<u32> = opts
            .iter()
            .filter(|a| a.list()[0].str() == "act" && matches!(a.list()[1], Value::Tuple(_)))
            .flat_map(|a| a.list()[3].map().g("tg").list().iter().map(|u| u.int() as u32).collect::<Vec<_>>())
            .collect();
        let attendu: Vec<u32> = if inclinee { vec![] } else { vec![g.o(us[1]).uid] };
        assert_eq!(vises, attendu, "{nom}");
    }
}
