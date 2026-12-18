//! Coûts, capacités, équipement, `when_*`, `repeatable`.
use std::collections::BTreeSet;

use crate::actions::attach;
use crate::cards::Impl;
use crate::game_costs::{any_req, Req};
use crate::spec::DOMAINS;
use crate::value::{is_bf, Map, Value};
use super::*;

// ---------------------------------------------------------------------------------------------- coûts, capacités
fn starts_ci(cs: &[char], i: usize, word: &str) -> bool {
    let w: Vec<char> = word.chars().collect();
    i + w.len() <= cs.len() && cs[i..i + w.len()].iter().zip(w.iter()).all(|(a, b)| a.to_lowercase().eq(b.to_lowercase()))
}

/// `parse_cost(text)` : '2 energy and 1 fury rune' -> (2, [{Fury}]) ; '1 rune of any type' -> (0, [ANY]).
/// Expression de Python : `(\d+)\s+(energy|runes? of any type|(fury|calm|mind|body|chaos|order) runes?)`, re.I.
pub fn parse_cost(text: &str) -> (i64, Vec<Req>) {
    let (mut e, mut reqs) = (0i64, vec![]);
    if text.is_empty() {
        return (e, reqs);
    }
    let cs: Vec<char> = text.chars().collect();
    let mut i = 0;
    while i < cs.len() {
        if !cs[i].is_ascii_digit() {
            i += 1;
            continue;
        }
        let mut j = i;
        while j < cs.len() && cs[j].is_ascii_digit() {
            j += 1;
        }
        let mut k = j;
        while k < cs.len() && cs[k].is_whitespace() {
            k += 1;
        }
        if k == j {
            i += 1;
            continue;
        }
        let n: i64 = cs[i..j].iter().collect::<String>().parse().unwrap();
        // rune(s)? : 's' facultatif glouton
        let runes = |p: usize| -> Option<usize> {
            if !starts_ci(&cs, p, "rune") {
                return None;
            }
            Some(if starts_ci(&cs, p + 4, "s") { p + 5 } else { p + 4 })
        };
        let mut end = None;
        if starts_ci(&cs, k, "energy") {
            e += n;
            end = Some(k + 6);
        } else if let Some(p) = runes(k).and_then(|p| {
            // « runes? of any type » : si « runes » ne suit pas « of any type », pas de retour arrière utile
            if starts_ci(&cs, p, " of any type") {
                Some(p + 12)
            } else {
                None
            }
        }) {
            for _ in 0..n {
                reqs.push(any_req());
            }
            end = Some(p);
        } else {
            for d in DOMAINS {
                if starts_ci(&cs, k, d) && starts_ci(&cs, k + d.len(), " ") {
                    if let Some(p) = runes(k + d.len() + 1) {
                        let r: Req = [d.to_string()].into_iter().collect();
                        for _ in 0..n {
                            reqs.push(r.clone());
                        }
                        end = Some(p);
                        break;
                    }
                }
            }
        }
        match end {
            Some(p) => i = p,
            None => i += 1,
        }
    }
    (e, reqs)
}

/// `power_list(text)` : '1 energy and 1 rune of any type' -> (1, ['A']) ; '1 fury rune' -> (0, ['Fury']).
pub fn power_list(text: &str) -> (i64, Vec<String>) {
    let (e, reqs) = parse_cost(text);
    let any = any_req();
    (e, reqs.iter().map(|r| if *r == any { "A".to_string() } else { r.iter().next().unwrap().clone() }).collect())
}

fn doms_union(reqs: &[Req]) -> Vec<String> {
    let s: BTreeSet<String> = reqs.iter().flat_map(|r| r.iter().cloned()).collect();
    s.into_iter().collect()
}

fn doms_tuple(doms: &[String]) -> Value {
    if doms.is_empty() {
        Value::Tuple(DOMAINS.iter().map(|d| Value::from(*d)).collect())
    } else {
        Value::Tuple(doms.iter().map(|d| Value::from(d.as_str())).collect())
    }
}

/// `repeat_cost(text)` : tuple (énergie, domaines, power) pour `Impl.repeat`.
pub fn repeat_cost(text: &str) -> Value {
    let (e, reqs) = parse_cost(text);
    let doms = doms_union(&reqs);
    Value::Tuple(vec![e.into(), doms_tuple(&doms), reqs.len().into()])
}

/// `flow_cost(text)` : tuple (énergie, power, domaines) pour `Impl.flow`.
pub fn flow_cost(text: &str) -> Value {
    let (e, reqs) = parse_cost(text);
    let doms = doms_union(&reqs);
    Value::Tuple(vec![e.into(), reqs.len().into(), doms_tuple(&doms)])
}

/// `add_ability(text, exhaust, kill, can)` : entrée d'`Impl.add` (capacité [Add] utilisable en payant).
pub fn add_ability(text: &str, exhaust: bool, kill: bool, can: Value) -> Map {
    let (e, p) = power_list(text);
    crate::map! { e = e, p = Value::List(p.into_iter().map(Value::from).collect()), exhaust = exhaust, kill = kill, can = can }
}

/// `ability(name, cost, timing, exhaust, xp, kill_self, resolve, choices, preds, can, **extra)` : dict d'une capacité
/// activée (Impl.abilities).
pub fn ability(name: &str, a: AbilityArgs) -> Map {
    let resolve = if a.resolve.is_none() { Value::func("noop", |_g, _a| Ok(Value::None)) } else { a.resolve };
    let mut ab = crate::map! { name = name, timing = a.timing, exhaust = a.exhaust, cost = a.cost.func(), resolve = resolve };
    if !a.choices.is_none() {
        ab.set("choices", a.choices);
    }
    if !a.preds.is_none() {
        ab.set("preds", a.preds);
    }
    let xp = a.xp;
    let mut conds = vec![];
    if !a.can.is_none() {
        conds.push(a.can.clone());
    }
    if xp != 0 {
        conds.push(Value::func("xp_can", move |g, a| Ok((g.p[a[0].int() as usize].xp >= xp).into())));
    }
    if !conds.is_empty() {
        ab.set(
            "can",
            Value::func("can", move |g, a| {
                for c in &conds {
                    if !c.call(g, a)?.truthy() {
                        return Ok(false.into());
                    }
                }
                Ok(true.into())
            }),
        );
    }
    let extra_fn = a.extra_cost;
    let kill_self = a.kill_self;
    if xp != 0 || kill_self || !extra_fn.is_none() {
        ab.set(
            "extra_cost",
            Value::func("pay_extra", move |g, a| {
                let (pid, o) = (a[0].int() as usize, a[1].obj());
                if xp != 0 {
                    g.spend_xp(pid, xp)?;
                }
                let mut r = Value::None;
                if !extra_fn.is_none() {
                    r = extra_fn.call(g, a)?;
                }
                if kill_self && g.on_board(o) {
                    g.kill(&[o], Some(pid), true)?;
                }
                // le choix modifié par extra_fn est rendu à l'appelant (convention de `actions`)
                Ok(if matches!(r, Value::Map(_)) { r } else { Value::None })
            }),
        );
    }
    for (k, v) in a.extra.0 {
        ab.set(&k, v);
    }
    ab
}

fn equip_choices() -> Value {
    Value::func("equip_choices", |g, a| {
        let (pid, o) = (a[0].int() as usize, a[1].obj());
        let at = g.o(o).attached_to;
        let fs = friends(g, pid, false, None)?;
        Ok(Value::List(
            fs.into_iter()
                .filter(|&u| Some(g.o(u).uid) != at)
                .map(|u| crate::map! { tg = Value::Tuple(vec![g.o(u).uid.into()]) }.into())
                .collect(),
        ))
    })
}

fn equip_resolve() -> Value {
    Value::func("equip_resolve", |g, a| {
        let it = a[0].item();
        if g.legal(it, 0)?.is_some() {
            if let Some(src) = g.it(it).src.and_then(|s| g.obj(s)) {
                let u = g.legal(it, 0)?.unwrap();
                attach(g, src, u)?;
            }
        }
        Ok(Value::None)
    })
}

/// `equip_ability(domain)` : Equip au coût d'un power de ce domaine.
pub fn equip_ability(domain: &str) -> Map {
    let r: Req = [domain.to_string()].into_iter().collect();
    crate::map! {
        name = "Equip", timing = "main", choices = equip_choices(), cost = Cost::Parts(0, vec![r]).func(),
        preds = Value::List(vec![p_friend_v()]), resolve = equip_resolve(),
    }
}

/// `equip_ability_cost(cost, timing)` (818) : attacher cet équipement à une unité contrôlée.
pub fn equip_ability_cost(cost: Cost, timing: &'static str) -> Map {
    crate::map! {
        name = "Equip", timing = timing, choices = equip_choices(), cost = cost.func(),
        preds = Value::List(vec![p_friend_v()]), resolve = equip_resolve(),
    }
}

/// `empower_ability(cost, timing, exhaust)` (827) : « Empower this. Use only if not Empowered » (permanents et
/// légendes).
pub fn empower_ability(cost: Cost, timing: &'static str, exhaust: bool) -> Map {
    let resolve = Value::func("empower_resolve", |g, a| {
        let it = a[0].item();
        let src = g.it(it).src;
        let mut o = src.and_then(|s| g.obj(s));
        if o.is_none() {
            o = g.item_legend(it); // capacités de légende : item.src est l'uid de la légende
        }
        if let Some(o) = o {
            g.empower(Some(o), None)?;
        }
        Ok(Value::None)
    });
    let can = Value::func("empower_can", |g, a| Ok((!g.o(a[1].obj()).empowered).into()));
    ability("Empower", AbilityArgs { cost, timing, exhaust, resolve, can, ..Default::default() })
}

/// `Impl(..., equip=cost)` : ajoute la capacité Equip s'il n'y en a pas.
pub fn impl_equip(im: &mut Impl, cost: Cost) {
    if !im.abilities.iter().any(|a| a.g("name").opt_str() == Some("Equip")) {
        im.abilities.push(equip_ability_cost(cost, "main"));
    }
}

/// `Impl(..., empower=cost)` : la capacité Empower en tête.
pub fn impl_empower(im: &mut Impl, cost: Cost) {
    im.abilities.insert(0, empower_ability(cost, "main", false));
}

/// `when_level(n)` : cond(g, o) de kw_if / might_if
pub fn when_level(n: i64) -> Value {
    Value::func("when_level", move |g, a| Ok((g.p[g.o(a[0].obj()).ctrl].xp >= n).into()))
}
pub fn when_empowered() -> Value {
    Value::func("when_empowered", |g, a| Ok(g.o(a[0].obj()).empowered.into()))
}
pub fn when_mighty() -> Value {
    Value::func("when_mighty", |g, a| Ok(g.mighty(a[0].obj())?.into()))
}
pub fn when_legion() -> Value {
    Value::func("when_legion", |g, a| {
        let o = a[0].obj();
        Ok(g.legion(g.o(o).ctrl, Some(o)).into())
    })
}
pub fn when_at_bf() -> Value {
    Value::func("when_at_bf", |g, a| Ok(is_bf(g.o(a[0].obj()).loc).into()))
}

/// `repeatable(fn)` (820) : quand le coût de Repeat est payé, fn rejoue avec les cibles de la répétition ('t2',
/// vérifiées avec les mêmes prédicats).
pub fn repeatable(f: Value) -> Value {
    Value::func("repeatable", move |g, a| {
        let it = a[0].item();
        f.call(g, &[it.into()])?;
        if g.it(it).data.g("rep").truthy() {
            let mut data = g.it(it).data.clone();
            data.set("rep", false);
            let (ctrl, name, card, src) = (g.it(it).ctrl, g.it(it).name.clone(), g.it(it).card, g.it(it).src);
            let it2 = g.new_item("spell", ctrl, &name, Value::None, card, src, data);
            let preds: Vec<Value> = card.and_then(|c| g.impl_o(c)).map(|im| im.preds.list().to_vec()).unwrap_or_default();
            for (i, t) in g.it(it).data.g("t2").list().to_vec().iter().enumerate() {
                let t = t.list();
                let pred = if preds.is_empty() { Value::None } else { preds[i.min(preds.len() - 1)].clone() };
                g.it_mut(it2).targets.push((Some(t[0].int() as u32), t[1].int(), pred));
            }
            f.call(g, &[it2.into()])?;
        }
        Ok(Value::None)
    })
}
