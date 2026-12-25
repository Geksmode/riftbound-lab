//! Runeblade Anvil : réglage `enclume` (2026-12-25, `vod.rs`), éteint par défaut.
use std::sync::Arc;

use riftbound::ai::{level_opts, Cfg, CfgV, SearchAgent};
use riftbound::game::{Agent, Counters, Game, Zone, O};
use riftbound::train::{default_decks, tload};
use riftbound::value::{Loc, Value};
use riftbound::vod::{bannies, coup_utile};

const ANVIL: &str = "Runeblade Anvil";

fn cfg(x: f64) -> Cfg {
    let mut c = Cfg::new();
    c.set("enclume", CfgV::Num(x));
    c
}

fn sorte(a: &Value) -> &str {
    a.list()[0].str()
}

fn en_main(g: &mut Game, nom: &str) -> O {
    let c = g.new_obj(nom, 0, false);
    g.o_mut(c).zone = Some(Zone::Hand);
    g.p[0].hand.push(c);
    c
}

/// Tour de P0, runes épuisées, `energie` en réserve, main donnée ; son deck : dix fois `dessus` (coût connu).
fn position(energie: i64, main: &[&str], dessus: &str, x: f64) -> (Game, SearchAgent, Vec<O>) {
    let dd = default_decks();
    let deck = |l: &str| tload(&dd[dd.keys().find(|k| k.starts_with(l)).unwrap()]).list();
    let mut o = level_opts(8);
    o.cfg.set("enclume", CfgV::Num(x));
    let ia = SearchAgent::new(1, o);
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(ia.clone()), Box::new(ia.clone())];
    let mut g = Game::new(&[deck("Akali"), deck("Master Yi")], ag, Some(0), 7, true, 8, Arc::new(Counters::default()));
    g.advance(false).unwrap();
    assert_eq!((g.tp, g.stage), (0, "main"));
    g.p[0].hand.clear();
    g.p[0].champ.clear();
    g.p[0].deck = (0..10)
        .map(|_| {
            let c = g.new_obj(dessus, 0, false);
            g.o_mut(c).zone = Some(Zone::Deck);
            c
        })
        .collect();
    for r in g.p[0].runes.clone() {
        g.r_mut(r).exhausted = true;
    }
    g.p[0].pool_e = energie as _;
    g.p[0].pool_p.add("A", 5);
    let cs = main.iter().map(|n| en_main(&mut g, n)).collect();
    (g, ia, cs)
}

fn pose(g: &mut Game, c: O) -> Value {
    let uid = Value::from(g.o(c).uid);
    let o = g.options_main(0).unwrap();
    o.iter().find(|a| sorte(a) == "play" && a.list()[1] == uid).unwrap_or_else(|| panic!("coup introuvable : {o:?}")).clone()
}

#[test]
fn l_anvil_attend_de_quoi_payer_la_carte_bannie() {
    // Lonely Poro coûte 2 : il faut 3 énergies avec l'Anvil
    for (e, permis) in [(1, false), (2, false), (3, true)] {
        let (mut g, _, cs) = position(e, &[ANVIL], "Lonely Poro", 0.35);
        let a = pose(&mut g, cs[0]);
        assert_eq!(coup_utile(&cfg(0.35), &g, 0, &a), permis, "{e} énergies");
        assert!(coup_utile(&Cfg::new(), &g, 0, &a), "éteint : rien n'est écarté");
        assert!(coup_utile(&cfg(0.35), &g, 0, &Value::Tuple(vec!["end".into()])));
    }
    // la capacité de la légende n'a pas de numéro de carte (plantait)
    let (g, ..) = position(5, &[ANVIL], "Lonely Poro", 0.35);
    let l = Value::Tuple(vec!["act".into(), Value::Tuple(vec!["legend".into(), 0i64.into()]), 0i64.into(), riftbound::value::Map::new().into()]);
    assert!(coup_utile(&cfg(0.35), &g, 0, &l));
    // un contre banni ne se joue pas à son propre tour
    let (mut g, _, cs) = position(5, &[ANVIL], "Defy", 0.35);
    let a = pose(&mut g, cs[0]);
    assert!(!coup_utile(&cfg(0.35), &g, 0, &a));
}

#[test]
fn l_anvil_se_pose_pour_quartermaster() {
    let (mut g, _, cs) = position(1, &[ANVIL, "Legion Quartermaster"], "Lonely Poro", 0.35);
    let a = pose(&mut g, cs[0]);
    assert!(coup_utile(&cfg(0.35), &g, 0, &a), "aucun gear : Quartermaster en a besoin");
    let ls = g.new_obj("Long Sword", 0, false);
    g.enter_board(ls, 0, Loc::Base, true);
    assert!(!coup_utile(&cfg(0.35), &g, 0, &a), "un autre gear est déjà là");
}

/// L'IA a prévu « Anvil puis finir » ; la vraie carte bannie est jouable : cherche-t-elle à nouveau ?
fn apres_bannie(x: f64) -> (bool, usize) {
    let (mut g, mut ia, cs) = position(3, &[ANVIL], "Lonely Poro", x);
    let a = pose(&mut g, cs[0]);
    ia.tplan = Some(((g.turn_no, 0), vec![Value::Tuple(vec!["end".into()])]));
    g.apply(&a);
    for _ in 0..20 {
        let d = g.advance(false).unwrap();
        if d.kind == "main" {
            assert_eq!(bannies(&g, 0).len(), 1);
            let n = ia.rng.tires();
            let a = ia.decide(&mut g, &d).unwrap();
            let depuis = (sorte(&a) == "play" && a.list()[2].opt_str() == Some("banish")) as usize;
            return (ia.rng.tires() > n, depuis);
        }
        g.apply(&Value::Tuple(vec!["pass".into()]));
    }
    panic!("pas de décision après l'Anvil");
}

#[test]
fn carte_bannie_l_ia_cherche_a_nouveau() {
    assert_eq!(apres_bannie(0.0), (false, 0), "ancien comportement : la suite prévue finit le tour, la carte est perdue");
    assert_eq!(apres_bannie(0.35), (true, 1), "avec le réglage : nouvelle recherche, la carte bannie est jouée");
}

/// L'Anvil est sur la chaîne, Long Sword en main (réaction, 2 énergies) : seul « passer » reste, l'énergie sert à la carte bannie.
#[test]
fn rien_par_dessus_l_anvil() {
    let (mut g, _, cs) = position(3, &[ANVIL, "Long Sword"], "Lonely Poro", 0.35);
    let u = g.new_obj("Vanguard Sergeant", 0, false);
    g.enter_board(u, 0, Loc::Base, true);
    let a = pose(&mut g, cs[0]);
    g.apply(&a);
    let mut vus = 0;
    for _ in 0..20 {
        let d = g.advance(false).unwrap();
        if d.kind == "main" {
            break;
        }
        for o in d.options.as_ref().unwrap() {
            if d.player == 0 && sorte(o) == "play" {
                vus += 1;
                assert!(coup_utile(&Cfg::new(), &g, 0, o));
                assert!(!coup_utile(&cfg(0.35), &g, 0, o));
            }
        }
        g.apply(&Value::Tuple(vec!["pass".into()]));
    }
    assert!(vus > 0, "Long Sword devait être jouable en réponse, sinon le test ne prouve rien");
}

/// Joue `a` puis passe partout jusqu'à la prochaine phase principale de P0 (ou la fin).
fn resous(g: &mut Game, a: &Value) {
    g.apply(a);
    for _ in 0..30 {
        let d = g.advance(false).unwrap();
        if d.kind == "main" {
            return;
        }
        g.apply(&Value::Tuple(vec!["pass".into()]));
    }
    panic!("chaîne sans fin");
}

/// Quartermaster rend l'Anvil (coût, 357.2) : elle se déclenche en partant, puis une seconde fois quand on la rejoue.
#[test]
fn quartermaster_rend_l_anvil() {
    let (mut g, _, cs) = position(10, &["Legion Quartermaster"], "Lonely Poro", 0.0);
    let an = g.new_obj(ANVIL, 0, false);
    g.enter_board(an, 0, Loc::Base, true);
    let a = pose(&mut g, cs[0]);
    resous(&mut g, &a);
    assert!(g.board.contains(&cs[0]), "Quartermaster est en jeu");
    assert_eq!(g.p[0].hand, vec![an], "l'Anvil est revenue en main");
    assert_eq!(bannies(&g, 0).len(), 1);
    let a = pose(&mut g, an);
    resous(&mut g, &a);
    assert_eq!(bannies(&g, 0).len(), 2);
    assert_eq!(g.p[0].deck.len(), 8);
}

/// Deck vide (431.1.b) : Burn Out (défausse recyclée, 1 point à l'adversaire), puis la carte est bannie.
#[test]
fn anvil_deck_vide_burn_out() {
    let (mut g, _, cs) = position(10, &[ANVIL], "Lonely Poro", 0.0);
    let mut d = std::mem::take(&mut g.p[0].deck);
    d.truncate(3);
    for &c in &d {
        g.o_mut(c).zone = Some(Zone::Trash);
    }
    g.p[0].trash = d;
    let avant = g.p[1].points;
    let a = pose(&mut g, cs[0]);
    assert!(!coup_utile(&cfg(0.35), &g, 0, &a), "l'IA n'offre pas un point");
    resous(&mut g, &a);
    assert_eq!((g.p[1].points - avant, g.p[0].deck.len(), bannies(&g, 0).len()), (1, 2, 1));
}

#[test]
fn l_anvil_bannie_n_attend_pas() {
    let (mut g, _, cs) = position(2, &[ANVIL], ANVIL, 0.35);
    let a = pose(&mut g, cs[0]);
    resous(&mut g, &a);
    let o = g.options_main(0).unwrap();
    let a = o.iter().find(|a| sorte(a) == "play" && a.list()[2].opt_str() == Some("banish")).expect("Anvil bannie jouable").clone();
    assert!(coup_utile(&cfg(0.99), &g, 0, &a));
}
