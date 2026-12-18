//! Jetons, Disarm, Deflect.

use crate::actions::{
    deflect_reqs, keyword_play_triggers,
    loc_allowed, others_enter_ready,
};
use crate::game::{Game, ItemId, Res, O};
use crate::game_board::loc_str;
use crate::spec::spec;
use crate::value::{Loc, Value};
use super::*;

// ---------------------------------------------------------------------------------------------- jetons, Disarm
/// `token_locations(g, pid, name, locs)` : où pid peut jouer un jeton unité de ce nom (184.2, 355.2), sans les
/// emplacements interdits (loc_allowed). Le jeton témoin ne prend pas d'uid.
pub fn token_locations(g: &mut Game, pid: usize, name: &str, locs: Option<Vec<Loc>>) -> Res<Vec<Loc>> {
    let probe = g.new_probe(name, pid);
    let locs = locs.unwrap_or_else(|| {
        let mut l = vec![Loc::Base];
        l.extend(g.bfs.iter().filter(|b| b.ctrl == Some(pid)).map(|b| Loc::Bf(b.idx)));
        l
    });
    let mut out = vec![];
    let mut err = None;
    for l in locs {
        match loc_allowed(g, pid, probe, l) {
            Ok(true) => out.push(l),
            Ok(false) => {}
            Err(e) => {
                err = Some(e);
                break;
            }
        }
    }
    g.drop_probe(probe);
    match err {
        Some(e) => Err(e),
        None => Ok(out),
    }
}

/// `make_token(g, name, pid, loc, ready)` : jouer un jeton (185.2.a, 187) : le seul chemin des jetons joués par un
/// effet. None quand un jeton unité ne peut pas être joué là (358.3.a).
pub fn make_token(g: &mut Game, name: &str, pid: usize, loc: Loc, ready: bool) -> Res<Option<O>> {
    make_token_inner(g, name, pid, loc, ready, true)
}

fn make_token_inner(g: &mut Game, name: &str, pid: usize, loc: Loc, ready: bool, copy: bool) -> Res<Option<O>> {
    let mut name = name.to_string();
    let mut ready = ready;
    if copy && spec(&name).type_ == "Unit" {
        for (src, im) in g.providers("token_swap") {
            // Heimerdinger, Academy Instructor (remplacement facultatif)
            let nn = im.hook("token_swap").call(g, &[src, pid.into(), name.as_str().into(), Value::Loc(loc)])?;
            if nn.truthy() && nn.str() != name {
                let ctx = crate::map! { token = name.as_str(), new = nn.clone() };
                if g.ask(pid, "token_swap", vec![true.into(), false.into()], ctx)?.truthy() {
                    name = nn.str().to_string();
                    break;
                }
            }
        }
    }
    let t = g.new_token(&name, pid);
    if spec(&name).type_ == "Unit" && !loc_allowed(g, pid, t, loc)? {
        let l = loc_str(Some(loc));
        g.log(|| format!("  a {name} token can't be played at {l}"));
        return Ok(None);
    }
    let mut extra = 0;
    if copy && spec(&name).type_ == "Unit" {
        for (src, im) in g.providers("token_rep") {
            if im.hook("token_rep").call(g, &[src, pid.into(), name.as_str().into()])?.truthy() {
                extra += 1;
            }
        }
    }
    g.o_mut(t).played_to = Some(loc);
    if !ready && others_enter_ready(g, pid, t)? {
        ready = true; // « Your tokens enter ready » (369.3)
    }
    g.enter_board(t, pid, loc, ready);
    let l = loc_str(Some(loc));
    g.log(|| format!("  P{pid} plays a {name} token at {l}{}", if ready { " ready" } else { "" }));
    keyword_play_triggers(g, pid, t, None)?;
    g.played_event(pid, t, None)?;
    for _ in 0..extra {
        make_token_inner(g, &name, pid, loc, ready, false)?;
    }
    Ok(Some(t))
}

/// `disarm_trigger(g, u, n)` : [Disarm X] (831) : « When I attack, give an enemy unit here -X might this turn » (un
/// déclenchement avec la valeur totale, 831.1.d.1). Cible choisie à la finalisation (Deflect payé, 809).
pub fn disarm_trigger(g: &mut Game, u: O, n: i64) -> Res<()> {
    let here = g.o(u).loc;
    let res = Value::func("disarm", |g, a| {
        let it = a[0].item();
        if let Some(e) = g.legal(it, 0)? {
            let n = g.it(it).data.g("n").int();
            g.mod_(e, -n, "turn".into(), None)?;
        }
        Ok(Value::None)
    });
    let opts = Value::func("disarm_options", move |g, a| {
        let ctrl = g.it(a[0].item()).ctrl;
        let es = enemies(g, ctrl, false, None, true)?;
        Ok(es.into_iter().filter(|&e| g.o(e).loc == here).collect::<Vec<O>>().into())
    });
    let pred = Value::func("disarm_pred", move |g, a| {
        let e = a[1].obj();
        Ok((g.o(e).ctrl != g.it(a[0].item()).ctrl && g.o(e).loc == here).into())
    });
    let choose = trig_target(opts, pred, "disarm_target", false, true);
    let (ctrl, uid, cn) = (g.o(u).ctrl, g.o(u).uid, g.cname(u).to_string());
    g.queue_trigger(ctrl, &format!("Disarm {cn}"), res, crate::map! { n = n }, Some(uid), false, choose, Value::None);
    Ok(())
}

/// `pay_deflect(g, it, o)` (809) : payer le Deflect de o pour une capacité déclenchée. False si impayable.
pub fn pay_deflect(g: &mut Game, it: ItemId, o: O) -> Res<bool> {
    let ctrl = g.it(it).ctrl;
    let reqs = deflect_reqs(g, ctrl, &crate::map! { tg = Value::Tuple(vec![g.o(o).uid.into()]) })?;
    if reqs.is_empty() {
        return Ok(true);
    }
    g.pay(ctrl, 0, &reqs, &crate::map! { kind = "ability" }.into())
}
