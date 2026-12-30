//! Un sort reste jouable quand un seul camp a des unités : si le prédicat de la carte accepte une unité en jeu, le joueur
//! humain doit pouvoir la choisir (355.8). Les choix de l'IA peuvent être triés ; ceux de l'humain, jamais vides à tort.
//! Bug d'origine (audit du 2026-12-23) : Discipline, « Give a unit +2 might… Draw 1 », pas proposée sans unité à soi.
use std::collections::BTreeSet;
use std::sync::Arc;

use riftbound::actions::card_choices;
use riftbound::agents::RandomAgent;
use riftbound::cards::registry;
use riftbound::game::{Agent, Counters, Game, Item, ItemId, Zone};
use riftbound::outils::exp_search::setup;
use riftbound::spec::spec;
use riftbound::value::{Loc, Map, Value};

/// Joueur actif riche, au début du premier tour ; un seul camp a des unités, deux à sa base et deux à chaque battlefield.
fn partie(a_moi: bool) -> (Game, usize) {
    let s = setup(71800000, "meta");
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(RandomAgent::new(1)), Box::new(RandomAgent::new(2))];
    let mut g =
        Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 71800000, false, 8, Arc::new(Counters::default()));
    g.advance(false);
    let me = g.tp;
    g.p[me].pool_e = 60;
    g.p[me].pool_p.add("A", 30);
    let pid = if a_moi { me } else { 1 - me };
    for l in [Loc::Base, Loc::Base, Loc::Bf(0), Loc::Bf(0), Loc::Bf(1), Loc::Bf(1)] {
        let o = g.new_obj("Pakaa Cub", pid, false);
        g.enter_board(o, pid, l, true);
    }
    (g, me)
}

/// Le premier prédicat de la carte accepte-t-il au moins une unité en jeu ?
fn cible_permise(g: &mut Game, me: usize, pred: &Value) -> bool {
    let it = Item {
        id: 0,
        kind: "spell",
        ctrl: me,
        name: String::new(),
        fn_: Value::None,
        card: None,
        src: None,
        data: Map::new(),
        targets: vec![],
        chosen: BTreeSet::new(),
        uncounterable: false,
    };
    g.items.push(std::sync::Arc::new(it));
    let id = ItemId(g.items.len() as u32 - 1);
    let ok = g.board.clone().into_iter().any(|o| {
        g.targetable(o, Some(me)).unwrap() && pred.call(g, &[Value::Item(id), Value::Obj(o)]).is_ok_and(|v| v.truthy())
    });
    g.items.pop();
    ok
}

/// Refus voulus : ce que le texte exige en plus de la cible manque sur ces plateaux.
const REFUS_LEGITIMES: &[(&str, &str)] = &[
    ("Call to Battle", "« a battlefield you control »"),
    ("Cataclysm", "« an occupied enemy battlefield »"),
    ("Decree of Focus", "en combat avec une unité adverse Fury, ou visée par un sort Fury"),
    ("Ki Burst", "coût : épuiser une unité alliée"),
    ("Moonfall", "« a battlefield where you have units »"),
    ("Parallel Convergence", "coût : renvoyer une unité alliée en main"),
    ("Repulse", "contre un sort ou une capacité adverse"),
    ("Resonating Strike", "« a battlefield you control »"),
    ("Riposte", "contre un sort"),
    ("Shadow Dash", "« a battlefield where you have units »"),
];

/// Sorts à une cible (ou à cibles de même nature, répétables) refusés à tort, avec le camp qui a des unités.
fn refuses() -> Vec<String> {
    let mut out = vec![];
    for (nom, im) in &registry().impls {
        if spec(nom).type_ != "Spell" || im.preds.is_none() || im.preds.list().is_empty() || !im.choices.truthy() {
            continue;
        }
        for a_moi in [true, false] {
            let (mut g, me) = partie(a_moi);
            let preds = im.preds.list().to_vec();
            if !preds.iter().all(|p| cible_permise(&mut g, me, p)) {
                continue;
            }
            let c = g.new_obj(nom, me, false);
            g.o_mut(c).zone = Some(Zone::Hand);
            g.p[me].hand.push(c);
            if REFUS_LEGITIMES.iter().any(|(n, _)| n == nom) {
                continue;
            }
            if card_choices(&mut g, me, c, "hand", false, false, true).unwrap().is_empty() {
                out.push(format!("{nom} ({})", if a_moi { "mes unités seules" } else { "unités adverses seules" }));
            }
        }
    }
    out
}

#[test]
fn aucun_sort_refuse_a_tort() {
    let r = refuses();
    assert!(r.is_empty(), "{} refus :\n{}", r.len(), r.join("\n"));
}

/// L'IA garde ses listes : Discipline ne lui propose pas une unité adverse.
#[test]
fn l_ia_garde_ses_choix() {
    let (mut g, me) = partie(false);
    let c = g.new_obj("Discipline", me, false);
    g.o_mut(c).zone = Some(Zone::Hand);
    g.p[me].hand.push(c);
    assert!(card_choices(&mut g, me, c, "hand", false, false, false).unwrap().is_empty());
}
