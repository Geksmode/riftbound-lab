//! Cibles pour l'humain (`expand`).
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ cibles pour l'humain
/// clé d'une action (`repr(a[:3] + (sorted(a[3].items()),))`)
pub(super) fn akey(g: &Game, a: &Value) -> String {
    let l = a.list();
    if l.len() > 3 {
        if let Value::Map(m) = &l[3] {
            let mut items: Vec<(&str, &Value)> = m.0.iter().map(|(k, v)| (&**k, v)).collect();
            items.sort_by(|x, y| x.0.cmp(y.0));
            let its: Vec<Value> = items.into_iter().map(|(k, v)| Value::Tuple(vec![k.into(), v.clone()])).collect();
            let mut t: Vec<Value> = l[..3].to_vec();
            t.push(Value::List(its));
            return crate::actions::py_repr(g, &Value::Tuple(t));
        }
    }
    crate::actions::py_repr(g, a)
}

/// Item factice (`_It`) pour évaluer les prédicats de cible au moment du choix ; retiré ensuite (aucun numéro pris).
pub(super) fn fake_item(g: &mut Game, pid: usize, hb: Option<Loc>) -> crate::game::ItemId {
    let mut data = Map::new();
    data.set("hidden_bf", hb);
    g.items.push(crate::game::Item {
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
    });
    crate::game::ItemId(g.items.len() as u32 - 1)
}

pub(super) fn combos(n: usize, k: usize, rep: bool) -> Vec<Vec<usize>> {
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

/// `_expand(g, d)` : pour le joueur humain, toutes les combinaisons de cibles légales (prédicats de la carte, Deflect
/// payé), et toutes les variantes des sorts « cible puis déplacement ».
pub(super) fn expand(g: &mut Game, d: &mut Decision) -> Res<()> {
    let pid = d.player;
    let mut opts = d.options.clone().unwrap();
    let mut seen: BTreeSet<String> = opts.iter().map(|a| akey(g, a)).collect();
    // groupes : (uid, src, show) -> actions, dans l'ordre d'apparition
    let mut groups: Vec<((Value, Value, Value), Vec<Value>)> = vec![];
    for a in &opts {
        let l = a.list();
        if l[0].str() == "play" {
            if let Value::Map(ch) = &l[3] {
                if ch.contains("tg") && ch.keys().all(|k| k == "tg" || k == "flow" || k == "show") {
                    let key = (l[1].clone(), l[2].clone(), ch.g("show"));
                    match groups.iter_mut().find(|x| x.0 == key) {
                        Some(x) => x.1.push(a.clone()),
                        None => groups.push((key, vec![a.clone()])),
                    }
                }
            }
        }
    }
    for ((uid, srcv, _show), lst) in groups {
        let tg0 = lst[0].list()[3].map().g("tg");
        let n = tg0.list().len();
        if n == 0
            || lst.iter().any(|a| {
                let t = a.list()[3].map().g("tg");
                t.list().len() != n || !t.list().iter().all(|x| matches!(x, Value::Int(_) | Value::Bool(_)))
            })
        {
            continue;
        }
        let card = find(g, pid, uid.int() as u32);
        let Some(card) = card else { continue };
        let Some(im) = g.impl_o(card) else { continue };
        let preds = im.preds.list().to_vec();
        if preds.is_empty() {
            continue;
        }
        let pr: Vec<Value> = (0..n).map(|i| preds[i.min(preds.len() - 1)].clone()).collect();
        let hb = if srcv.str() == "facedown" { g.o(card).hidden_bf } else { None };
        let it = fake_item(g, pid, hb);
        let rep = lst.iter().any(|a| {
            let t: BTreeSet<i64> = a.list()[3].map().g("tg").list().iter().map(|x| x.int()).collect();
            t.len() < n
        });
        // `p is pr[0]` : les prédicats nommés du moteur (P_unit...) sont une seule fonction en Python ; en Rust chaque
        // `p_*_v()` crée sa fermeture : même nom = même fonction
        let same = pr.iter().all(|p| *p == pr[0] || matches!((p, &pr[0]), (Value::Fn(a), Value::Fn(b)) if a.1 == b.1));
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
        r?;
        let mut extra = lst[0].list()[3].map().clone();
        extra.remove("tg");
        for c in cs {
            let mut ch = extra.clone();
            ch.set("tg", Value::Tuple(c.iter().map(|&o| Value::from(g.o(o).uid)).collect()));
            let a = Value::Tuple(vec!["play".into(), uid.clone(), srcv.clone(), ch.clone().into()]);
            let k = akey(g, &a);
            if seen.contains(&k) || !crate::actions::affordable(g, pid, card, &ch, srcv.str())? {
                continue;
            }
            seen.insert(k);
            opts.push(a);
        }
    }
    // Sorts « cible puis déplacement » (Shuriken Flip) : l'humain a droit à toutes les combinaisons.
    let mut mgroups: Vec<((Value, Value), Vec<Value>)> = vec![];
    for a in d.options.as_ref().unwrap() {
        let l = a.list();
        if l[0].str() == "play" {
            if let Value::Map(ch) = &l[3] {
                if ch.contains("mover") {
                    let key = (l[1].clone(), l[2].clone());
                    match mgroups.iter_mut().find(|x| x.0 == key) {
                        Some(x) => x.1.push(a.clone()),
                        None => mgroups.push((key, vec![a.clone()])),
                    }
                }
            }
        }
    }
    for ((uid, srcv), lst) in mgroups {
        let Some(card) = find(g, pid, uid.int() as u32) else { continue };
        let Some(im) = g.impl_o(card) else { continue };
        let hb = if srcv.str() == "facedown" { g.o(card).hidden_bf } else { None };
        let it = fake_item(g, pid, hb);
        let r = (|| -> Res<(Vec<O>, Vec<O>)> {
            let mut ens = vec![];
            for e in crate::cards_helpers::enemies(g, pid, false, hb, true)? {
                if im.preds.list().is_empty() || im.preds.list()[0].call(g, &[Value::Item(it), Value::Obj(e)])?.truthy() {
                    ens.push(e);
                }
            }
            let mut fr = crate::cards_helpers::friends(g, pid, false, None)?;
            if hb.is_some() {
                let f2: Vec<O> = fr.iter().copied().filter(|&u| g.o(u).loc == hb).collect();
                if !f2.is_empty() {
                    fr = f2;
                }
            }
            Ok((ens, fr))
        })();
        g.items.pop();
        let (ens, fr) = r?;
        let mut extra = lst[0].list()[3].map().clone();
        for k in ["tg", "mover", "mover_oid", "dest"] {
            extra.remove(k);
        }
        let mut ts: Vec<Value> = ens.iter().map(|&e| Value::Tuple(vec![g.o(e).uid.into()])).collect();
        ts.push(Value::Tuple(vec![]));
        for t in ts {
            for &u in &fr {
                for dst in g.locs() {
                    if Some(dst) == g.o(u).loc {
                        continue;
                    }
                    let mut ch = extra.clone();
                    ch.set("tg", t.clone());
                    ch.set("mover", g.o(u).uid);
                    ch.set("mover_oid", g.o(u).oid);
                    ch.set("dest", dst);
                    let a = Value::Tuple(vec!["play".into(), uid.clone(), srcv.clone(), ch.clone().into()]);
                    let k = akey(g, &a);
                    if seen.contains(&k) || !crate::actions::affordable(g, pid, card, &ch, srcv.str())? {
                        continue;
                    }
                    seen.insert(k);
                    opts.push(a);
                }
            }
        }
    }
    d.options = Some(opts);
    Ok(())
}
