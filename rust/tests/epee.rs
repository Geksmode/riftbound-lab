//! Équipements [Quick-Draw] (Long Sword) : `epee_garde` et `epee_cible` (2026-12-24, `vod.rs`).
use std::sync::Arc;

use riftbound::ai::{Cfg, CfgV, PolicyAgent};
use riftbound::game::{Agent, Counters, Game, O};
use riftbound::outils::exp_search::setup;
use riftbound::value::{Loc, Value};
use riftbound::vod::epee_utile;

fn cfg(on: bool) -> Cfg {
    let mut c = Cfg::new();
    for k in ["epee_garde", "epee_cible"] {
        c.set(k, CfgV::Num(on as i64 as f64));
    }
    c.set("choix", CfgV::Num(1.0));
    c
}

fn unite(g: &mut Game, nom: &str, pid: usize, loc: Loc) -> O {
    let o = g.new_obj(nom, pid, false);
    g.enter_board(o, pid, loc, true)
}

fn carte(g: &mut Game, nom: &str, pid: usize) -> O {
    let o = g.new_obj(nom, pid, false);
    g.p[pid].hand = vec![o];
    g.p[pid].pool_e = 20;
    g.p[pid].pool_p.add("A", 10);
    o
}

/// Coup « play » de la carte `c`, sur les cibles `tg` s'il y en a.
fn coup(g: &Game, opts: &[Value], c: O, tg: &[O]) -> Value {
    let veut: Vec<Value> = tg.iter().map(|&u| g.o(u).uid.into()).collect();
    opts.iter()
        .find(|a| {
            let l = a.list();
            l[0].opt_str() == Some("play")
                && l[1] == Value::from(g.o(c).uid)
                && (tg.is_empty() || matches!(&l[3], Value::Map(m) if m.get("tg").is_some_and(|t| t.list() == veut.as_slice())))
        })
        .unwrap_or_else(|| panic!("coup introuvable : {opts:?}"))
        .clone()
}

/// Falling Star (3 dégâts) sur Jhin à la base, Long Sword en réponse : rend (Long Sword est sur Jhin, Jhin vit).
fn falling_star(on: bool) -> (bool, bool) {
    let s = setup(71800000, "meta");
    let pol = || Box::new(PolicyAgent { cfg: Arc::new(cfg(on)), plan: None }) as Box<dyn Agent>;
    let mut g = Game::new(&[s.decks[0].list(), s.decks[1].list()], vec![pol(), pol()], Some(s.first), 71800000, false, 8, Arc::new(Counters::default()));
    g.advance(false);
    let (moi, lui) = (g.tp, 1 - g.tp);
    let visee = unite(&mut g, "Jhin, Murderous Artist", moi, Loc::Base);
    let grosse = unite(&mut g, "Vilemaw", moi, Loc::Bf(0));
    let m = g.might(visee).unwrap();
    g.o_mut(visee).damage = (m - 3) as _; // 3 dégâts la tuent, 2 de Might la sauvent
    let (fs, ls) = (carte(&mut g, "Falling Star", lui), carte(&mut g, "Long Sword", moi));
    // au tour de `moi`, sans combat ni carte adverse : le coup existe, et seul `epee_garde` l'écarte
    let opts = g.options_main(moi).unwrap();
    let a = coup(&g, &opts, ls, &[]);
    assert_eq!(epee_utile(&cfg(on), &g, moi, &a), !on);
    assert!(epee_utile(&cfg(on), &g, moi, opts.last().unwrap()));
    // tour adverse
    g.tp = lui;
    let opts = g.options_main(lui).unwrap();
    let a = coup(&g, &opts, fs, &[grosse, visee]);
    g.apply(&a);
    let mut joue = false;
    for _ in 0..20 {
        let Some(d) = g.advance(false) else { break };
        if d.kind == "main" {
            break;
        }
        let mut a: Value = Value::Tuple(vec!["pass".into()]);
        if d.player == moi && !joue {
            a = coup(&g, d.options.as_ref().unwrap(), ls, &[]);
            assert!(epee_utile(&cfg(on), &g, moi, &a), "une unité est visée : le coup reste permis");
            joue = true;
        }
        g.apply(&a);
    }
    assert!(joue, "aucune fenêtre de réaction");
    let porte = |g: &Game, u: O| g.o(u).attached.contains(&g.o(ls).uid);
    assert!(porte(&g, visee) != porte(&g, grosse), "l'épée est sur l'une des deux");
    (porte(&g, visee), g.board.contains(&visee))
}

#[test]
fn long_sword_sauve_l_unite_visee() {
    assert_eq!(falling_star(false), (false, false), "ancien choix : la plus grosse unité au battlefield, la visée meurt");
    assert_eq!(falling_star(true), (true, true), "avec le réglage : l'unité visée est sauvée");
}
