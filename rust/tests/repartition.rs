//! Répartition des dégâts de combat par l'IA (465.2.c). Bug d'origine (2026-12-30, vu par l'utilisateur) : ses dégâts suivaient
//! l'ordre d'arrivée en jeu des unités ; avec 4 dégâts contre une 3 et une 4, elle tuait la 3 si la 3 était arrivée d'abord.
use std::sync::Arc;

use riftbound::ai::{level_opts, SearchAgent, LEVELS};
use riftbound::autojeu::agent::Joueur;
use riftbound::autojeu::reseau::plus_fort;
use riftbound::game::{Agent, Counters, Game};
use riftbound::outils::exp_search::setup;
use riftbound::value::Loc;

const FANTOME: &str = "Playful Phantom"; // 5
const SERGENT: &str = "Vanguard Sergeant"; // 4
const SKULKER: &str = "Shipyard Skulker"; // 3
const YORDLE: &str = "Lecturing Yordle"; // 2, Tank

fn tuees(ag: &dyn Agent, total: i64, noms: &[&str]) -> Vec<String> {
    tuees_sauf(ag, total, noms, None)
}

/// Unités tuées par `total` dégâts de l'agent contre `noms`, arrivées dans cet ordre ; `protegee` a reçu Counter Strike.
fn tuees_sauf(ag: &dyn Agent, total: i64, noms: &[&str], protegee: Option<&str>) -> Vec<String> {
    let s = setup(71800000, "meta");
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], vec![ag.clone_box(), ag.clone_box()], Some(s.first), 1, false, 8, Arc::new(Counters::default()));
    let ia = g.tp;
    for n in noms {
        let o = g.new_obj(n, 1 - ia, false);
        g.enter_board(o, 1 - ia, Loc::Bf(0), true);
        if protegee == Some(*n) {
            let (uid, oid) = (g.o(o).uid as i64, g.o(o).oid);
            g.add_effect(riftbound::map! { kind = "prevent_next", uid = uid, oid = oid, dur = "turn" });
        }
    }
    let cibles = g.units(Some(1 - ia), Some(Loc::Bf(0)));
    let r = g.assign_damage(ia, total, &cibles).unwrap();
    assert_eq!(r.iter().map(|x| x.1).sum::<i64>(), total, "tous les dégâts sont assignés");
    let mut v = vec![];
    for (u, n) in r {
        if n >= g.might(u).unwrap() {
            v.push(g.cname(u).to_string());
        }
    }
    v.sort();
    v
}

fn niveau(l: i64) -> SearchAgent {
    SearchAgent::new(1, level_opts(l))
}

#[test]
fn la_plus_grosse_quel_que_soit_l_ordre() {
    let mut ias: Vec<(String, Box<dyn Agent>)> = (1..=LEVELS).map(|l| (format!("niveau {l}"), Box::new(niveau(l)) as Box<dyn Agent>)).collect();
    ias.push(("réseau (niveaux 9 et 10)".into(), Box::new(Joueur::new(plus_fort(), 1, true))));
    for (nom, ia) in &ias {
        assert_eq!(tuees(&**ia, 4, &[SKULKER, SERGENT]), [SERGENT], "{nom}");
        assert_eq!(tuees(&**ia, 4, &[SERGENT, SKULKER]), [SERGENT], "{nom}");
    }
}

/// Les simulations de l'IA jouent la même répartition que la vraie partie.
#[test]
fn les_simulations_aussi() {
    for ag in niveau(8).policies(0) {
        assert_eq!(tuees(&*ag, 4, &[SKULKER, SERGENT]), [SERGENT]);
    }
}

#[test]
fn deux_unites_valent_mieux_qu_une_grosse() {
    assert_eq!(tuees(&niveau(8), 7, &[FANTOME, SERGENT, SKULKER]), [SKULKER, SERGENT]);
    assert_eq!(tuees(&niveau(8), 5, &[SKULKER, SERGENT, FANTOME]), [FANTOME]);
}

/// 815 : l'unité avec Tank reçoit ses dégâts mortels d'abord ; le reste va à la meilleure des autres.
#[test]
fn tank_d_abord() {
    assert_eq!(tuees(&niveau(8), 4, &[SKULKER, SERGENT, YORDLE]), [YORDLE]);
    assert_eq!(tuees(&niveau(8), 6, &[SKULKER, SERGENT, YORDLE]), [YORDLE, SERGENT]);
}

/// Counter Strike sur la plus grosse : ses dégâts seront prévenus, l'IA tue l'autre.
#[test]
fn pas_de_degats_perdus_sur_counter_strike() {
    assert_eq!(tuees_sauf(&niveau(8), 4, &[SKULKER, SERGENT], Some(SERGENT)), [SKULKER]);
}
