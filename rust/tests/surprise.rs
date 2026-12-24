//! Réglage `h_surprise` (2026-12-24, éteint par défaut) : après une surprise, la suite prévue du tour n'est plus suivie, l'IA cherche à
//! nouveau. Chaque cas joue le tour pour de bon : l'IA choisit sa suite, envoie une unité, la surprise arrive pendant le showdown, puis on
//! regarde si la décision suivante est une recherche (elle tire des nombres) ou la suite prévue (elle n'en tire pas).
use std::sync::Arc;

use riftbound::ai::{level_opts, CfgV, SearchAgent};
use riftbound::game::{Agent, Counters, Decision, Game, Zone};
use riftbound::train::{default_decks, tload};
use riftbound::value::{Loc, Value};

#[derive(Clone, Copy, PartialEq, Debug)]
enum Cas {
    Rien,
    /// l'adversaire joue Stupefy de sa main (pioche 1 : sa main garde le même nombre de cartes)
    Main,
    /// le même Stupefy, contré
    Contre,
    /// l'adversaire joue Consult the Past face cachée (pioche 2)
    Cachee,
    /// ma légende, activée pendant le showdown
    Reaction,
    /// Kai'Sa, Survivor pioche en conquérant
    Pioche,
}

fn sorte(a: &Value) -> &str {
    a.list()[0].str()
}

/// Tour de P0 : trois unités prêtes en base, battlefields vides, rien de jouable en main.
fn position(cas: Cas, h_surprise: f64) -> (Game, SearchAgent) {
    let dd = default_decks();
    let deck = |l: &str| tload(&dd[dd.keys().find(|k| k.starts_with(l)).unwrap()]).list();
    let mut o = level_opts(8);
    o.cfg.set("h_surprise", CfgV::Num(h_surprise));
    let ia = SearchAgent::new(1, o);
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(ia.clone()), Box::new(ia.clone())];
    let mut g = Game::new(&[deck("Akali"), deck("Master Yi")], ag, Some(0), 7, true, 8, Arc::new(Counters::default()));
    g.advance(false).unwrap();
    assert_eq!((g.tp, g.stage), (0, "main"));
    for p in 0..2 {
        let mut main = std::mem::take(&mut g.p[p].hand);
        g.p[p].deck.append(&mut main);
        g.p[p].champ.clear();
    }
    for r in g.p[0].runes.clone() {
        g.r_mut(r).exhausted = true;
    }
    let garde = g.new_obj("Mega-Mech", 0, false);
    g.o_mut(garde).zone = Some(Zone::Hand);
    g.p[0].hand.push(garde);
    for nom in [if cas == Cas::Pioche { "Kai'Sa, Survivor" } else { "Vanguard Sergeant" }, "Vanguard Sergeant", "Vanguard Sergeant"] {
        let u = g.new_obj(nom, 0, false);
        g.enter_board(u, 0, Loc::Base, true);
    }
    match cas {
        Cas::Main | Cas::Contre => {
            let c = g.new_obj("Stupefy", 1, false);
            g.o_mut(c).zone = Some(Zone::Hand);
            g.p[1].hand.push(c);
            g.p[1].pool_e = 1;
        }
        Cas::Cachee => {
            let (c, t) = (g.new_obj("Consult the Past", 1, false), g.turn_no);
            let o = g.o_mut(c);
            (o.zone, o.hidden_turn, o.hidden_bf) = (Some(Zone::Facedown), Some(t - 1), Some(Loc::Bf(1)));
            g.bfs[1].facedowns.push(c);
            g.bfs[1].ctrl = Some(1);
            // une unité à lui, sans quoi il perdrait le battlefield et sa carte
            let u = g.new_obj("Mega-Mech", 1, false);
            g.enter_board(u, 1, Loc::Bf(1), true);
        }
        _ => {}
    }
    (g, ia)
}

/// Décisions « main » de P0 après la première, jusqu'à la fin du tour ou à la troisième : l'IA cherche-t-elle à nouveau (vrai) ou suit-elle
/// la suite prévue ? La surprise arrive avant la première de ces décisions, rien ensuite.
fn cherche(cas: Cas, h_surprise: f64) -> Vec<bool> {
    let (mut g, mut ia) = position(cas, h_surprise);
    let (mut faite, mut vues) = (matches!(cas, Cas::Rien | Cas::Pioche), vec![]);
    for _ in 0..60 {
        let mut d = g.advance(false).unwrap();
        if ia.tplan.is_none() {
            // premier coup : une seule unité vers le battlefield 0, pour qu'il reste un choix après le showdown
            d.options.as_mut().unwrap().retain(|a| sorte(a) == "move" && a.list()[1].list().len() == 1 && a.list()[2] == Value::Loc(Loc::Bf(0)));
        }
        let opts = d.options.clone().unwrap();
        if d.kind == "main" {
            let suite = ia.tplan.as_ref().map(|t| t.1.clone());
            let n = ia.rng.tires();
            let a = ia.decide(&mut g, &d).unwrap();
            if let Some(s) = suite {
                assert!(faite, "{cas:?} : surprise non jouée");
                assert!(opts.contains(&s[0]), "{cas:?} : la suite prévue doit rester légale, sinon le test ne prouve rien");
                assert!(sorte(&a) == "end" || opts.len() > 1, "{cas:?} : un vrai choix");
                vues.push(ia.rng.tires() > n);
            }
            if vues.len() == 2 || sorte(&a) == "end" {
                return vues;
            }
            g.apply(&a);
            continue;
        }
        let voulu = |a: &&Value| match cas {
            _ if faite => false,
            Cas::Reaction => d.player == 0 && sorte(a) != "pass",
            _ => d.player == 1 && sorte(a) == "play",
        };
        let coup = opts.iter().find(voulu).cloned();
        let surprise = coup.is_some();
        let a = coup.unwrap_or_else(|| opts.iter().find(|a| sorte(a) == "pass").unwrap().clone());
        // une seule option : le coup de P0 passe par `decide`, sans choix
        let a = if d.player == 0 { ia.decide(&mut g, &Decision { options: Some(vec![a]), ..d }).unwrap() } else { a };
        g.apply(&a);
        if surprise {
            faite = true;
            if cas == Cas::Contre {
                let it = *g.chain.last().unwrap();
                assert!(g.counter(it).unwrap());
            }
        }
    }
    panic!("{cas:?} : tour trop long");
}

fn verifie(cas: Cas) {
    let v = cherche(cas, 1.0);
    assert!(v[0], "{cas:?} : la surprise doit faire chercher à nouveau");
    assert!(!v[1..].contains(&true), "{cas:?} : la nouvelle suite est suivie, plus de surprise depuis");
    assert!(!cherche(cas, 0.0).contains(&true), "{cas:?}, réglage éteint : la suite prévue est suivie");
}

#[test]
fn sans_surprise_la_suite_est_suivie() {
    assert_eq!(cherche(Cas::Rien, 1.0), [false, false]);
}

#[test]
fn carte_adverse_qui_se_remplace_en_main() {
    verifie(Cas::Main);
}

#[test]
fn carte_adverse_contree() {
    verifie(Cas::Contre);
}

#[test]
fn carte_adverse_jouee_face_cachee() {
    verifie(Cas::Cachee);
}

#[test]
fn ma_reaction() {
    verifie(Cas::Reaction);
}

#[test]
fn ma_pioche() {
    verifie(Cas::Pioche);
}
