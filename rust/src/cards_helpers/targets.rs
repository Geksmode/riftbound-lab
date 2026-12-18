//! Valeurs des unités, ciblage et prédicats de cible.

use crate::actions::{
    deflect_reqs, full_choices, loc_of,
};
use crate::game::{Game, ItemId, Res, O};
use crate::game_costs::{reqs_of, Req};
use crate::value::{is_bf, Loc, Map, Value};
use super::*;

// ---------------------------------------------------------------------------------------------- valeurs, cibles
/// `value(g, o)` : valeur grossière d'une unité, pour ordonner les choix de l'IA.
pub fn value(g: &mut Game, o: O) -> Res<f64> {
    let sp = g.spec(o);
    if sp.type_ != "Unit" {
        return Ok(2.0 + sp.e as f64 / 2.0);
    }
    let mut v = g.might(o)? as f64 + (sp.e + 2 * sp.p) as f64 / 3.0;
    if g.cname(o) == "Karthus, Eternal" {
        v += 4.0;
    }
    if g.o(o).token && g.cname(o) == "Reflection" {
        v -= 1.0;
    }
    Ok(v)
}

/// Tri stable par -value (clé calculée une fois par élément, dans l'ordre, comme `sorted`).
fn by_value(g: &mut Game, us: Vec<O>, pid: Option<usize>) -> Res<Vec<O>> {
    let mut keyed = vec![];
    for u in us {
        let first = pid.is_some_and(|p| g.o(u).ctrl == p);
        keyed.push((first, -value(g, u)?, u));
    }
    keyed.sort_by(|a, b| a.0.cmp(&b.0).then(a.1.partial_cmp(&b.1).unwrap_or(std::cmp::Ordering::Equal)));
    Ok(keyed.into_iter().map(|k| k.2).collect())
}

fn filter_where(g: &Game, us: Vec<O>, at_bf: bool, hidden_bf: Option<Loc>) -> Vec<O> {
    let mut us: Vec<O> = us.into_iter().filter(|&u| !at_bf || is_bf(g.o(u).loc)).collect();
    if let Some(hb) = hidden_bf {
        us.retain(|&u| g.o(u).loc == Some(hb));
    }
    us
}

/// `enemies(g, pid, at_bf, hidden_bf, targetable)`
pub fn enemies(g: &mut Game, pid: usize, at_bf: bool, hidden_bf: Option<Loc>, targetable: bool) -> Res<Vec<O>> {
    let mut us = filter_where(g, g.units(Some(1 - pid), None), at_bf, hidden_bf);
    if targetable {
        let mut t = vec![];
        for u in us {
            if g.targetable(u, Some(pid))? {
                t.push(u);
            }
        }
        us = t;
    }
    by_value(g, us, None)
}

/// `friends(g, pid, at_bf, hidden_bf)`
pub fn friends(g: &mut Game, pid: usize, at_bf: bool, hidden_bf: Option<Loc>) -> Res<Vec<O>> {
    let us = filter_where(g, g.units(Some(pid), None), at_bf, hidden_bf);
    by_value(g, us, None)
}

/// `all_units(g, pid, at_bf, hidden_bf)` : ennemies d'abord, puis par valeur.
pub fn all_units(g: &mut Game, pid: usize, at_bf: bool, hidden_bf: Option<Loc>) -> Res<Vec<O>> {
    let us = filter_where(g, g.units(None, None), at_bf, hidden_bf);
    let mut t = vec![];
    for u in us {
        if g.targetable(u, Some(pid))? {
            t.push(u);
        }
    }
    by_value(g, t, Some(pid))
}

/// `hb_ok(it, o)`
pub fn hb_ok(g: &Game, it: ItemId, o: O) -> bool {
    match loc_of(&g.it(it).data.g("hidden_bf")) {
        None => true,
        hb => g.o(o).loc == hb,
    }
}

pub fn p_unit(g: &Game, it: ItemId, o: O) -> bool {
    g.spec(o).type_ == "Unit" && hb_ok(g, it, o)
}
pub fn p_unit_bf(g: &Game, it: ItemId, o: O) -> bool {
    g.spec(o).type_ == "Unit" && is_bf(g.o(o).loc) && hb_ok(g, it, o)
}
pub fn p_enemy(g: &Game, it: ItemId, o: O) -> bool {
    g.spec(o).type_ == "Unit" && g.o(o).ctrl != g.it(it).ctrl && hb_ok(g, it, o)
}
pub fn p_enemy_bf(g: &Game, it: ItemId, o: O) -> bool {
    p_enemy(g, it, o) && is_bf(g.o(o).loc)
}
pub fn p_friend(g: &Game, it: ItemId, o: O) -> bool {
    g.spec(o).type_ == "Unit" && g.o(o).ctrl == g.it(it).ctrl && hb_ok(g, it, o)
}
pub fn p_friend_bf(g: &Game, it: ItemId, o: O) -> bool {
    p_friend(g, it, o) && is_bf(g.o(o).loc)
}
pub fn p_gear(g: &Game, _it: ItemId, o: O) -> bool {
    g.is_gear(o)
}
pub fn p_unit_v() -> Value {
    Value::func("P_unit", |g, a| Ok(p_unit(g, a[0].item(), a[1].obj()).into()))
}
pub fn p_unit_bf_v() -> Value {
    Value::func("P_unit_bf", |g, a| Ok(p_unit_bf(g, a[0].item(), a[1].obj()).into()))
}
pub fn p_enemy_v() -> Value {
    Value::func("P_enemy", |g, a| Ok(p_enemy(g, a[0].item(), a[1].obj()).into()))
}
pub fn p_enemy_bf_v() -> Value {
    Value::func("P_enemy_bf", |g, a| Ok(p_enemy_bf(g, a[0].item(), a[1].obj()).into()))
}
pub fn p_friend_v() -> Value {
    Value::func("P_friend", |g, a| Ok(p_friend(g, a[0].item(), a[1].obj()).into()))
}
pub fn p_friend_bf_v() -> Value {
    Value::func("P_friend_bf", |g, a| Ok(p_friend_bf(g, a[0].item(), a[1].obj()).into()))
}
pub fn p_gear_v() -> Value {
    Value::func("P_gear", |g, a| Ok(p_gear(g, a[0].item(), a[1].obj()).into()))
}

/// `tg_choices(units)` : [dict(tg=(uid,))]
pub fn tg_choices(g: &Game, units: &[O]) -> Vec<Map> {
    units.iter().map(|&u| crate::map! { tg = Value::Tuple(vec![g.o(u).uid.into()]) }).collect()
}

/// `cap(g, seq, n, pid)` : les n premiers pour l'IA, tout pour un humain.
pub fn cap<T>(g: &Game, seq: Vec<T>, n: usize, pid: Option<usize>) -> Vec<T> {
    if full_choices(g, pid) {
        seq
    } else {
        seq.into_iter().take(n).collect()
    }
}

/// `item_by_id(g, iid)` : l'item de la chaîne de cet id.
pub fn item_by_id(g: &Game, iid: i64) -> Option<ItemId> {
    g.chain.iter().copied().find(|&it| g.it(it).id as i64 == iid)
}

/// `trig_target(options_fn, pred, kind, optional, deflect)` : choix de la cible d'une capacité déclenchée, à la
/// finalisation. options_fn(g, it) -> [obj], pred(g, it, o) ou None. Les cibles ennemies avec [Deflect] se paient
/// (809.1.c), les impayables ne sont pas proposées. Renvoie choose(g, it) -> bool, avec l'attribut `options`
/// (flush_triggers : pas de question « may » sans cible). `optional` n'est pas lu (comme en Python).
pub fn trig_target(options_fn: Value, pred: Value, kind: &'static str, _optional: bool, deflect: bool) -> Value {
    let p2 = pred.clone();
    let opts_of = Value::func("opts_of", move |g, a| {
        let it = a[0].item();
        let ctrl = g.it(it).ctrl;
        let mut opts: Vec<O> = options_fn.call(g, a)?.list().iter().map(|v| v.obj()).collect();
        if !p2.is_none() && full_choices(g, Some(ctrl)) {
            // un humain peut choisir n'importe quelle cible légale
            let mut more = vec![];
            for o in g.board.clone() {
                if !opts.contains(&o) && g.targetable(o, Some(ctrl))? && p2.call(g, &[it.into(), o.into()])?.truthy() {
                    more.push(o);
                }
            }
            more.sort_by_key(|&o| (g.o(o).ctrl == ctrl, g.o(o).uid));
            opts.extend(more);
        }
        if deflect {
            let mut keep = vec![];
            for o in opts {
                let reqs = deflect_reqs(g, ctrl, &crate::map! { tg = Value::Tuple(vec![g.o(o).uid.into()]) })?;
                if g.can_pay(ctrl, 0, &reqs, &Value::None)? {
                    keep.push(o);
                }
            }
            opts = keep;
        }
        Ok(opts.into())
    });
    let of = opts_of.clone();
    Value::func_attrs("choose", crate::map! { options = opts_of }, move |g, a| {
        let it = a[0].item();
        let opts = of.call(g, a)?;
        if opts.list().is_empty() {
            return Ok(false.into());
        }
        let ctrl = g.it(it).ctrl;
        let o = g.ask(ctrl, kind, opts.list().to_vec(), crate::map! { item = it })?;
        let Some(o) = o.opt_obj() else { return Ok(false.into()) };
        if deflect && !pay_deflect(g, it, o)? {
            return Ok(false.into());
        }
        g.add_target(it, o, pred.clone());
        Ok(true.into())
    })
}

/// `may_pay(e, reqs_fn)` : coût optionnel cost(g, it) avec les attributs can, label, label_en.
pub fn may_pay(e: i64, reqs_fn: Value) -> Value {
    let rf = reqs_fn.clone();
    let reqs_of_it = move |g: &mut Game, it: &Value, rf: &Value| -> Res<Vec<Req>> {
        Ok(if rf.is_none() { vec![] } else { reqs_of(&rf.call(g, std::slice::from_ref(it))?) })
    };
    let rf2 = rf.clone();
    let can = Value::func("can", move |g, a| {
        let ctrl = g.it(a[0].item()).ctrl;
        let reqs = reqs_of_it(g, &a[0], &rf2)?;
        Ok(g.can_pay(ctrl, e, &reqs, &Value::None)?.into())
    });
    let has = !reqs_fn.is_none();
    let attrs = crate::map! {
        can = can,
        label = format!("{e} énergie{}", if has { " et des runes" } else { "" }),
        label_en = format!("{e} energy{}", if has { " and runes" } else { "" }),
    };
    Value::func_attrs("cost", attrs, move |g, a| {
        let ctrl = g.it(a[0].item()).ctrl;
        let reqs = reqs_of_it(g, &a[0], &rf)?;
        if !g.can_pay(ctrl, e, &reqs, &Value::None)? {
            return Ok(false.into());
        }
        Ok(g.pay(ctrl, e, &reqs, &Value::None)?.into())
    })
}
