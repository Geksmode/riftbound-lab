//! Réglage `h_sortie` (2026-12-24, éteint par défaut) : le joueur simulé, et le joueur glouton en partie réelle, activent leur légende
//! en showdown. Position : Akali, Deadly Weapon (Might 3, 1 dégât par déplacement) en base ; au battlefield adverse, deux Recruit (1)
//! et un Mega-Mech (8) ; l'autre battlefield est déjà à moi. Rester au combat, c'est perdre Akali contre deux jetons. La bonne ligne :
//! entrer (un Recruit meurt), ressortir par Akali, Rogue Assassin (l'autre meurt) : Akali est à la base.
use std::sync::Arc;

use riftbound::ai::{counters, level_opts, CfgV, SearchAgent};
use riftbound::cards_helpers::make_token;
use riftbound::game::{Agent, Counters, Game, O};
use riftbound::outils::valeur::Glouton;
use riftbound::train::{default_decks, tload};
use riftbound::value::{Loc, Value};

fn position(ia: &dyn Agent) -> (Game, O) {
    let dd = default_decks();
    let deck = |l: &str| tload(&dd[dd.keys().find(|k| k.starts_with(l)).unwrap()]).list();
    let ag = vec![ia.clone_box(), ia.clone_box()];
    let mut g = Game::new(&[deck("Akali"), deck("Master Yi")], ag, Some(0), 7, true, 8, Arc::new(Counters::default()));
    g.advance(false).unwrap();
    assert_eq!((g.tp, g.stage), (0, "main"));
    for p in 0..2 {
        // rien d'autre à jouer
        let mut main = std::mem::take(&mut g.p[p].hand);
        g.p[p].deck.append(&mut main);
        g.p[p].champ.clear();
        for r in g.p[p].runes.clone() {
            g.r_mut(r).exhausted = true;
        }
    }
    let mut pose = |nom: &str, p: usize, l: Loc, prete: bool| {
        let o = g.new_obj(nom, p, false);
        g.enter_board(o, p, l, prete)
    };
    let akali = pose("Akali, Deadly Weapon", 0, Loc::Base, true);
    pose("Vanguard Sergeant", 0, Loc::Bf(1), false);
    pose("Mega-Mech", 1, Loc::Bf(0), true);
    for _ in 0..2 {
        make_token(&mut g, "Recruit", 1, Loc::Bf(0), true).unwrap().unwrap();
    }
    (g.bfs[0].ctrl, g.bfs[1].ctrl) = (Some(1), Some(0));
    (g, akali)
}

/// Joue le tour de P0 (l'adversaire passe) ; renvoie les coups de P0.
fn tour(g: &mut Game, ia: &mut dyn Agent) -> Vec<String> {
    let mut coups = vec![];
    for _ in 0..100 {
        let Some(d) = g.advance(false) else { break };
        if d.player != 0 {
            g.apply(&Value::Tuple(vec!["pass".into()]));
            continue;
        }
        let (avant, n0) = (riftbound::replay::snap(g).dump(), counters(g));
        let a = ia.decide(g, &d).unwrap();
        assert!(d.options.as_ref().unwrap().contains(&a), "coup illégal {a:?}");
        assert!(avant == riftbound::replay::snap(g).dump() && n0 == counters(g), "décider ne change pas la partie");
        let k = a.list()[0].str().to_string();
        if k != "pass" {
            coups.push(k.clone());
        }
        if k == "end" {
            break;
        }
        g.apply(&a);
    }
    coups
}

fn recruits(g: &Game) -> usize {
    g.board.iter().filter(|&&o| g.cname(o) == "Recruit").count()
}

#[test]
fn entrer_tirer_ressortir_tirer() {
    for modele in ["0", "1"] {
        let mut sans = Glouton::new(1, modele, 0.0);
        let (mut g, _) = position(&sans);
        let coups = tour(&mut g, &mut sans);
        assert!(!coups.contains(&"act".to_string()) && recruits(&g) == 2, "modèle {modele}, sans : il n'attaque pas\n{}", g.lines.join("\n"));

        let mut avec = Glouton::new(1, &format!("{modele}:h_sortie=1"), 0.0);
        let (mut g, akali) = position(&avec);
        assert_eq!(tour(&mut g, &mut avec), ["move", "act", "end"], "modèle {modele}, avec\n{}", g.lines.join("\n"));
        assert_eq!((g.o(akali).loc, recruits(&g)), (Some(Loc::Base), 0), "deux tirs, et Akali est rentrée");
    }
}

#[test]
fn le_niveau_8_prevoit_la_sortie() {
    for (h, act, reste) in [(0.0, false, 2), (1.0, true, 0)] {
        let mut o = level_opts(8);
        o.cfg.set("h_sortie", CfgV::Num(h));
        let mut ia = SearchAgent::new(1, o);
        let (mut g, _) = position(&ia);
        let coups = tour(&mut g, &mut ia);
        assert_eq!((coups.contains(&"act".to_string()), recruits(&g)), (act, reste), "h_sortie={h}\n{}", g.lines.join("\n"));
    }
}
