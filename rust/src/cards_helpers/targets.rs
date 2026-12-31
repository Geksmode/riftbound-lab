//! Valeurs des unités, ciblage et prédicats de cible.

use crate::actions::{
    as_uid, deflect_reqs, full_choices, loc_of,
};
use crate::game::{Game, ItemId, Res, O};
use crate::game_costs::{reqs_of, Req};
use crate::cards::Impl;
use crate::value::{is_bf, Loc, Map, Value};
use std::collections::BTreeSet;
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

/// Même lieu ? Chaque joueur a sa propre base (107.1.a, 107.1.b) : deux unités adverses à leur base ne sont pas ensemble.
pub fn meme_lieu(g: &Game, a: O, b: O) -> bool {
    g.o(a).loc.is_some() && g.o(a).loc == g.o(b).loc && (is_bf(g.o(a).loc) || g.o(a).ctrl == g.o(b).ctrl)
}

/// Toutes les cibles légales : joueur humain, ou IA d'une partie enregistrée avant le 2026-12-30 (`Game::larges`).
pub fn tout_voir(g: &Game, pid: usize) -> bool {
    g.larges || full_choices(g, Some(pid))
}

/// Bonus (« give a unit +N ») : l'IA ne regarde que ses unités, le joueur humain garde toutes les cibles légales.
/// Bug d'origine (2026-12-30) : au niveau 6, l'IA donnait Call to Glory et Battle Preparations aux unités du joueur.
pub fn siennes(g: &Game, pid: usize, us: Vec<O>) -> Vec<O> {
    if tout_voir(g, pid) {
        return us;
    }
    us.into_iter().filter(|&u| g.o(u).ctrl == pid).collect()
}

/// Dégâts ou renvoi : l'IA ne vise pas ses propres unités, sauf celles dont la mort lui rapporte ([Deathknell]).
pub fn pas_les_siennes(g: &Game, pid: usize, us: Vec<O>) -> Vec<O> {
    if tout_voir(g, pid) {
        return us;
    }
    us.into_iter().filter(|&u| g.o(u).ctrl != pid || g.impl_o(u).is_some_and(|im| im.deathknell.truthy())).collect()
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

/// uids des objets choisis par ce coup (355.10) : cibles, unité déplacée (`mover`) et cibles de chaque répétition, comme `play_card`.
pub fn objets_choisis(ch: &Map) -> Vec<u32> {
    let mut out: Vec<u32> = ["tg", "tg2"].iter().flat_map(|k| ch.g(k).list().iter().filter_map(as_uid).collect::<Vec<_>>()).collect();
    out.extend(as_uid(&ch.g("mover")));
    for r in ch.g("reps").list() {
        out.extend(objets_choisis(r.map()));
    }
    out
}

/// Retire les choix qui visent un objet que `pid` ne peut pas choisir (Ruin Runner, règles 355.9.b et 758), répétitions
/// comprises. Seules les clés de cible comptent : un coût (`kill`, `exh`...) ne cible pas (355.10.c).
pub fn sans_inciblables(g: &mut Game, pid: usize, choix: Vec<Map>) -> Res<Vec<Map>> {
    fn vise(ch: &Map, non: &[i64]) -> bool {
        ch.0.iter().any(|(k, v)| match &**k {
            "tg" | "tg2" => v.list().iter().any(|u| u.opt_int().is_some_and(|u| non.contains(&u))),
            "mover" => v.opt_int().is_some_and(|u| non.contains(&u)),
            "reps" => v.list().iter().any(|r| vise(r.map(), non)),
            _ => false,
        })
    }
    if choix.iter().all(|ch| ch.0.iter().all(|(k, _)| !matches!(&**k, "tg" | "tg2" | "mover" | "reps"))) {
        return Ok(choix);
    }
    let mut non = vec![];
    for o in g.board.clone() {
        if g.o(o).ctrl != pid && !g.targetable(o, Some(pid))? {
            non.push(g.o(o).uid as i64);
        }
    }
    if non.is_empty() {
        return Ok(choix);
    }
    Ok(choix.into_iter().filter(|ch| !vise(ch, &non)).collect())
}

/// `choices` d'une carte passé par `sans_inciblables` (posé sur toutes les cartes par `cardsets::register_all`).
pub fn choix_ciblables(choices: Value) -> Value {
    Value::func("choix_ciblables", move |g, a| {
        let choix = choices.call(g, a)?.list().iter().map(|c| c.map().clone()).collect();
        let choix = sans_inciblables(g, a[0].int() as usize, choix)?;
        Ok(Value::List(choix.into_iter().map(Value::Map).collect()))
    })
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
        let mut permis = vec![];
        for o in opts {
            // la carte peut donner toutes les unités : celles qu'on ne peut pas choisir sont retirées ici (355.9.b)
            if g.targetable(o, Some(ctrl))? {
                permis.push(o);
            }
        }
        opts = permis;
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

/// Item factice (`_It`) pour évaluer les prédicats de cible au moment du choix ; retiré ensuite (aucun numéro pris).
pub fn fake_item(g: &mut Game, pid: usize, hb: Option<Loc>) -> crate::game::ItemId {
    let mut data = Map::new();
    data.set("hidden_bf", hb);
    g.items.push(std::sync::Arc::new(crate::game::Item {
        id: 0,
        kind: "spell",
        ctrl: pid,
        name: String::new(),
        fn_: Value::None,
        card: None,
        src: None,
        data,
        targets: vec![],
        chosen: BTreeSet::new(),
        uncounterable: false,
    }));
    crate::game::ItemId(g.items.len() as u32 - 1)
}

fn combos(n: usize, k: usize, rep: bool) -> Vec<Vec<usize>> {
    let mut out = vec![];
    let mut cur = vec![];
    fn rec(n: usize, k: usize, rep: bool, start: usize, cur: &mut Vec<usize>, out: &mut Vec<Vec<usize>>) {
        if cur.len() == k {
            out.push(cur.clone());
            return;
        }
        for i in start..n {
            cur.push(i);
            rec(n, k, rep, if rep { i } else { i + 1 }, cur, out);
            cur.pop();
        }
    }
    rec(n, k, rep, 0, &mut cur, &mut out);
    out
}

/// `p is pr[0]` : les prédicats nommés du moteur (P_unit...) sont une seule fonction en Python ; en Rust chaque `p_*_v()`
/// crée sa fermeture : même nom = même fonction
fn meme_pred(pr: &[Value]) -> bool {
    pr.iter().all(|p| *p == pr[0] || matches!((p, &pr[0]), (Value::Fn(a), Value::Fn(b)) if a.1 == b.1))
}

/// Toutes les combinaisons de cibles légales, une par prédicat (355.8). `rep` : la même cible peut servir plusieurs fois.
pub fn cibles_legales(g: &mut Game, pid: usize, pr: &[Value], rep: bool, hb: Option<Loc>) -> Res<Vec<Vec<O>>> {
    let n = pr.len();
    let it = fake_item(g, pid, hb);
    let same = meme_pred(pr);
    let mut cs: Vec<Vec<O>> = vec![];
    let r = (|| -> Res<()> {
        if same {
            let mut slot = vec![];
            for o in g.board.clone() {
                if g.targetable(o, Some(pid))? && pr[0].call(g, &[Value::Item(it), Value::Obj(o)])?.truthy() {
                    slot.push(o);
                }
            }
            for c in combos(slot.len(), n, rep) {
                cs.push(c.into_iter().map(|i| slot[i]).collect());
            }
        } else {
            // prédicats dépendants (la 2e cible selon la 1re) : it.targets se remplit au fil des cibles
            fn walk(g: &mut Game, it: crate::game::ItemId, pr: &[Value], pid: usize, rep: bool, i: usize, pre: &mut Vec<O>, out: &mut Vec<Vec<O>>) -> Res<()> {
                if i == pr.len() {
                    out.push(pre.clone());
                    return Ok(());
                }
                let ts: Vec<(Option<u32>, i64, Value)> = pre.iter().map(|&o| (Some(g.o(o).uid), g.o(o).oid, Value::None)).collect();
                let ch: BTreeSet<u32> = pre.iter().map(|&o| g.o(o).uid).collect();
                g.it_mut(it).targets = ts;
                g.it_mut(it).chosen = ch;
                let mut cand = vec![];
                for o in g.board.clone() {
                    if g.targetable(o, Some(pid))? && pr[i].call(g, &[Value::Item(it), Value::Obj(o)])?.truthy() {
                        cand.push(o);
                    }
                }
                for o in cand {
                    if rep || !pre.contains(&o) {
                        pre.push(o);
                        walk(g, it, pr, pid, rep, i + 1, pre, out)?;
                        pre.pop();
                    }
                }
                Ok(())
            }
            walk(g, it, &pr, pid, rep, 0, &mut vec![], &mut cs)?;
        }
        Ok(())
    })();
    g.items.pop();
    r.map(|_| cs)
}

/// Tous les choix du joueur humain : ceux de la carte, dans leur ordre, puis les cibles légales qu'elle n'a pas proposées
/// (« a unit » vise aussi une unité à soi, ou à l'adversaire). L'IA garde les choix de la carte.
pub fn toutes_les_cibles(im: &Impl, rep: bool) -> Value {
    let (choices, preds) = (im.choices.clone(), im.preds.list().to_vec());
    Value::func("toutes_les_cibles", move |g, a| {
        let pid = a[0].int() as usize;
        let mut out = choices.call(g, a)?.list().to_vec();
        // deux cibles de même nature : leur ordre ne compte pas
        let cle = |tg: &Value| {
            let mut v: Vec<i64> = tg.list().iter().map(|x| x.int()).collect();
            if meme_pred(&preds) {
                v.sort();
            }
            v
        };
        let vus: BTreeSet<Vec<i64>> = out.iter().map(|ch| cle(&ch.map().g("tg"))).collect();
        for c in cibles_legales(g, pid, &preds, rep, loc_of(&a[1].map().g("hidden_bf")))? {
            let tg = Value::Tuple(c.iter().map(|&o| g.o(o).uid.into()).collect());
            if !vus.contains(&cle(&tg)) {
                out.push(crate::map! { tg = tg }.into());
            }
        }
        Ok(Value::List(out))
    })
}

/// « here » d'une capacité déclenchée : l'endroit où se trouve sa source, relu à chaque instruction (359.3.f.2, exemple
/// de Yasuo, Remorseful ramené à sa base), et nulle part si elle a quitté le plateau (359.3.e.12).
#[derive(Clone, Copy)]
pub struct Ici {
    uid: u32,
    oid: i64,
}

impl Ici {
    pub fn de(g: &Game, source: O) -> Ici {
        Ici { uid: g.o(source).uid, oid: g.o(source).oid }
    }
    fn source(self, g: &Game) -> Option<O> {
        g.obj(self.uid).filter(|&o| g.o(o).oid == self.oid)
    }
    pub fn lieu(self, g: &Game) -> Option<Loc> {
        self.source(g).and_then(|o| g.o(o).loc)
    }
    /// L'unité `u` est-elle « ici » ? Un équipement est au même endroit que son porteur (719.3), mais n'est pas une unité. Une base appartient à un joueur : deux unités adverses à leur base ne sont pas ensemble.
    pub fn a(self, g: &Game, u: O) -> bool {
        self.source(g).is_some_and(|me| {
            let l = g.o(me).loc;
            l.is_some() && g.spec(u).type_ == "Unit" && g.o(u).loc == l && (is_bf(l) || g.o(u).ctrl == g.o(me).ctrl)
        })
    }
    pub fn unites(self, g: &Game, ctrl: Option<usize>) -> Vec<O> {
        g.units(ctrl, self.lieu(g)).into_iter().filter(|&u| self.a(g, u)).collect()
    }
}
