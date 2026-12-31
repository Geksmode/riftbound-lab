//! « here » est l'endroit où se trouve la source quand l'instruction s'exécute (359.3.f.2, exemple de Yasuo, Remorseful),
//! et rien du tout si elle a quitté le plateau (359.3.e.12).
use std::sync::Arc;

use riftbound::cards::registry;
use riftbound::game::{Agent, Counters, Decision, Game, Res, O};
use riftbound::outils::exp_search::setup;
use riftbound::value::{Loc, Map, Value};

/// Prend toujours le premier choix, donc la première cible, et dit oui aux « you may ».
#[derive(Clone)]
struct Premier;
impl Agent for Premier {
    fn choose(&mut self, _g: &mut Game, _pid: usize, _kind: &str, _options: &[Value], _ctx: &Map) -> Res<usize> {
        Ok(0)
    }
    fn decide(&mut self, _g: &mut Game, d: &Decision) -> Res<Value> {
        Ok(d.options.as_ref().unwrap()[0].clone())
    }
    /// comme le joueur humain : toutes les cibles légales, pas seulement celles que l'IA regarde
    fn every_choice(&self) -> bool {
        true
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(Premier)
    }
}

const A: Loc = Loc::Bf(0);
const B: Loc = Loc::Bf(1);

fn partie() -> (Game, usize) {
    let s = setup(71800000, "meta");
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(Premier), Box::new(Premier)];
    let mut g =
        Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 71800000, false, 8, Arc::new(Counters::default()));
    g.advance(false);
    let me = g.tp;
    g.p[me].pool_e = 20;
    g.p[me].pool_p.add("A", 10);
    g.p[me].xp = 10;
    (g, me)
}

fn unite(g: &mut Game, nom: &str, pid: usize, loc: Loc) -> O {
    let o = g.new_obj(nom, pid, false);
    g.enter_board(o, pid, loc, true)
}

#[derive(Clone, Copy, Debug, PartialEq)]
enum Reponse {
    Rien,
    RetourBase,
    Mort,
}

/// Le déclenchement d'attaque : celui de la carte, ou le mot-clé [Disarm X] (831), que le moteur met en file lui-même.
fn declenche_attaque(g: &mut Game, nom: &str, o: O, me: usize) {
    if nom == "Kai'Sa, Rebel" {
        riftbound::cards_helpers::disarm_trigger(g, o, 1).unwrap();
    } else {
        g.emit("attack", riftbound::map! { obj = o, pid = me, bf = 0usize, n = 1usize }).unwrap();
    }
}

/// `nom` attaque en A face à deux unités blessées et à 2 unités de l'adversaire dans sa base ; l'adversaire répond au
/// déclenchement. Rend (dégâts et état des ennemis avant, après la résolution).
fn attaque(nom: &str, rep: Reponse) -> (Vec<String>, Vec<String>) {
    let (mut g, me) = partie();
    let o = unite(&mut g, nom, me, A);
    g.o_mut(o).empowered = true;
    let mut es = vec![];
    for l in [A, A, Loc::Base, Loc::Base] {
        let e = unite(&mut g, "Pakaa Cub", 1 - me, l);
        g.o_mut(e).damage = 1;
        es.push(e);
    }
    let (n0, items) = (g.chain.len(), etat(&mut g, &es));
    declenche_attaque(&mut g, nom, o, me);
    g.flush_triggers().unwrap();
    assert!(g.chain.len() > n0, "{nom} : la capacité d'attaque doit être sur la chaîne");
    match rep {
        Reponse::Rien => {}
        Reponse::RetourBase => {
            g.move_(&[o], Loc::Base, Some(1 - me), false).unwrap();
        }
        Reponse::Mort => {
            g.kill(&[o], Some(1 - me), false).unwrap();
        }
    }
    while g.chain.len() > n0 {
        g.resolve_top().unwrap();
    }
    (items, etat(&mut g, &es))
}

fn etat(g: &mut Game, es: &[O]) -> Vec<String> {
    es.iter()
        .map(|&e| {
            let m = g.might(e).unwrap();
            format!("{} {} {:?} {} {m}", g.board.contains(&e), g.o(e).damage, g.o(e).loc, g.o(e).stunned)
        })
        .collect()
}

const ATTAQUANTS: &[&str] = &[
    "Yasuo, Remorseful",
    "Vi, Peacekeeper",
    "Atakhan",
    "Crackshot Corsair",
    "Corrupted Dragon",
    "Kha'Zix, Evolving Hunter",
    "Sinister Poro",
    "Renekton, Rage Fueled",
    "Volibear, Furious",
    "Anivia, Primal",
    "Warwick, Hunter",
    "Leona, Determined",
    "Ambessa, Respected and Feared",
    "Kai'Sa, Rebel",
];

#[test]
fn une_attaque_ordinaire_touche_les_ennemis_d_ici() {
    for nom in ATTAQUANTS {
        let (avant, apres) = attaque(nom, Reponse::Rien);
        assert_ne!(avant[..2], apres[..2], "{nom} : sans réponse, l'effet a lieu");
        assert_eq!(avant[2..], apres[2..], "{nom} : la base adverse n'est pas « ici »");
    }
}

#[test]
fn un_attaquant_parti_ne_touche_plus_personne() {
    let mut fautes = vec![];
    for nom in ATTAQUANTS {
        for rep in [Reponse::RetourBase, Reponse::Mort] {
            let (avant, apres) = attaque(nom, rep);
            if avant != apres {
                fautes.push(format!("{nom} ({rep:?})"));
            }
        }
    }
    assert!(fautes.is_empty(), "touchent encore les ennemis de A : {fautes:?}");
}

/// Joue l'effet « When you play me » de `nom`, posé en A, avec une réponse entre le choix de la cible et la résolution.
fn arrivee(nom: &str, reponse: impl Fn(&mut Game, O, usize)) -> (Game, O, O, usize) {
    let (mut g, me) = partie();
    let o = unite(&mut g, nom, me, A);
    let e = unite(&mut g, "Pakaa Cub", 1 - me, B);
    let n0 = g.chain.len();
    registry().impls[nom].on_play.call(&mut g, &[Value::Obj(o), Map::new().into()]).unwrap();
    g.flush_triggers().unwrap();
    reponse(&mut g, o, me);
    while g.chain.len() > n0 {
        g.resolve_top().unwrap();
    }
    (g, o, e, me)
}

#[test]
fn blitzcrank_attire_la_ou_il_est() {
    let (g, _, e, _) = arrivee("Blitzcrank, Impassive", |_, _, _| ());
    assert_eq!(g.o(e).loc, Some(A));
    let (g, _, e, _) = arrivee("Blitzcrank, Impassive", |g, o, me| {
        g.kill(&[o], Some(1 - me), false).unwrap();
    });
    assert_eq!(g.o(e).loc, Some(B), "Blitzcrank mort : personne n'est déplacé");
    let (g, _, e, _) = arrivee("Blitzcrank, Impassive", |g, o, me| {
        g.move_(&[o], Loc::Base, Some(1 - me), false).unwrap();
    });
    assert_eq!(g.o(e).loc, Some(B), "Blitzcrank à sa base : une unité adverse ne peut pas y aller");
}

/// Payer LeBlanc, Deceiver défausse une carte : l'historique et « when you discard » doivent la compter (423.2.a).
#[test]
fn le_cout_de_leblanc_est_une_defausse() {
    let (mut g, me) = partie();
    unite(&mut g, "Pakaa Cub", me, A);
    let leg = g.cur_leg(me);
    g.set_exhausted(leg, false);
    let (main, defaussees) = (g.p[me].hand.len(), g.hist.discarded[me]);
    let info = riftbound::map! { pid = me, bf = 0usize };
    registry().impls["LeBlanc, Deceiver"].legend_event.call(&mut g, &[me.into(), "conquer".into(), info.into()]).unwrap();
    g.flush_triggers().unwrap();
    assert_eq!(g.p[me].hand.len(), main - 1);
    assert_eq!(g.hist.discarded[me], defaussees + 1);
}

/// « When I hold … here » (Trevor, Promoter) et « When you play me … here » (Frisky Hunter) : rien si la source est morte. Pas Shen, Scourge
/// of Shadows : son « here » est dans la condition (383.2.a.1), pas dans l'effet (`regles_a04.rs`, 2).
#[test]
fn une_source_morte_n_a_plus_d_ici() {
    for (nom, tenir) in [("Trevor Snoozebottom", true), ("Enthusiastic Promoter", true), ("Frisky Hunter", false)] {
        for morte in [false, true] {
            let (mut g, me) = partie();
            let o = unite(&mut g, nom, me, A);
            let ami = unite(&mut g, "Pakaa Cub", me, A);
            let n0 = g.chain.len();
            if tenir {
                g.emit("hold", riftbound::map! { pid = me, bf = 0usize, units = Value::from(vec![o, ami]) }).unwrap();
            } else {
                registry().impls[nom].on_play.call(&mut g, &[Value::Obj(o), Map::new().into()]).unwrap();
            }
            g.flush_triggers().unwrap();
            assert!(g.chain.len() > n0, "{nom} : la capacité doit être sur la chaîne");
            if morte {
                g.kill(&[o], Some(1 - me), false).unwrap();
            }
            let photo = |g: &mut Game| (g.units(None, Some(A)).len(), g.p[me].hand.len(), g.might(ami).unwrap());
            let avant = photo(&mut g);
            while g.chain.len() > n0 {
                g.resolve_top().unwrap();
            }
            assert_eq!(avant == photo(&mut g), morte, "{nom}, source morte : {morte}");
        }
    }
}

/// Un objet qui quitte le plateau et y revient est un nouvel objet (124) : l'ancienne capacité n'a plus de « here ».
#[test]
fn une_source_revenue_est_un_autre_objet() {
    for nom in ["Royal Guard", "Industrious Mechsmith", "Sprite Mother"] {
        for partie_revenue in [false, true] {
            let (mut g, me) = partie();
            let o = unite(&mut g, nom, me, A);
            let n0 = g.chain.len();
            registry().impls[nom].on_play.call(&mut g, &[Value::Obj(o), Map::new().into()]).unwrap();
            g.flush_triggers().unwrap();
            assert!(g.chain.len() > n0, "{nom} : la capacité doit être sur la chaîne");
            if partie_revenue {
                g.to_zone(o, "banish", false, None).unwrap();
                g.p[me].banish.clear();
                g.enter_board(o, me, A, true);
            }
            let avant = g.board.len();
            while g.chain.len() > n0 {
                g.resolve_top().unwrap();
            }
            assert_eq!(g.board.len() > avant, !partie_revenue, "{nom}, revenue : {partie_revenue}");
        }
    }
}

/// « an enemy unit here » : l'équipement d'une unité est au même endroit qu'elle (719.3), mais ce n'est pas une unité (355.9.b).
#[test]
fn un_equipement_n_est_pas_une_unite_d_ici() {
    for nom in ATTAQUANTS {
        let (mut g, me) = partie();
        let o = unite(&mut g, nom, me, A);
        g.o_mut(o).empowered = true;
        let gear = unite(&mut g, "Brutalizer", 1 - me, A);
        let n0 = g.chain.len();
        declenche_attaque(&mut g, nom, o, me);
        g.flush_triggers().unwrap();
        while g.chain.len() > n0 {
            let it = *g.chain.last().unwrap();
            let c = format!("{:?}", g.it(it).chosen);
            assert!(!c.contains(&format!("{}", g.o(gear).uid)), "{nom} vise un équipement : {c}");
            g.resolve_top().unwrap();
        }
    }
}
