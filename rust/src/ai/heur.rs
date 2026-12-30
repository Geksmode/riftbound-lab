//! Choix heuristiques pendant la résolution (`heur_choose`, mulligan), `FastAgent`, `determinize`.
#[allow(unused_imports)]
use super::*;

// ---------------------------------------------------------------------- choix heuristiques
/// `Heuristics.mulligan(g, pid)` (cfg : `s.cfg`)
pub fn heur_mulligan(cfg: &Cfg, g: &mut Game, pid: usize) -> Res<Vec<O>> {
    let mode = cfg.text("mulligan", "normal");
    let h = g.p[pid].hand.clone();
    let ek = |g: &Game, c: O| -((g.spec(c).e + 2 * g.spec(c).p) as i64);
    if mode == "aggro" {
        // garder les unités de coût 4 ou moins et Shuriken Flip, renvoyer le reste (2 au plus)
        let keep: Vec<O> = h
            .iter()
            .copied()
            .filter(|&c| (g.spec(c).type_ == "Unit" && g.spec(c).e <= 4) || g.cname(c) == "Shuriken Flip")
            .collect();
        let mut rest: Vec<O> = h.iter().copied().filter(|c| !keep.contains(c)).collect();
        rest.sort_by_key(|&c| ek(g, c));
        rest.truncate(2);
        return Ok(rest);
    }
    if mode == "none" {
        return Ok(vec![]);
    }
    if cfg.truthy("mull3", false) {
        if let Some(out) = mulligan_appris(g, pid) {
            return Ok(out);
        }
    }
    // cfg `mull2` (2026-12-22, éteint par défaut) : on garde toutes les unités et les cartes chères, et l'on renvoie au
    // plus 2 cartes non-unités (sorts, équipements) à 2 énergie ou moins, les plus chères d'abord (règle 117).
    if cfg.truthy("mull2", false) {
        let mut out: Vec<O> =
            h.iter().copied().filter(|&c| g.spec(c).type_ != "Unit" && g.spec(c).e <= 2).collect();
        out.sort_by_key(|&c| -g.spec(c).e);
        out.truncate(2);
        return Ok(out);
    }
    let mut out: Vec<O> = vec![];
    let cheap = h.iter().any(|&c| g.spec(c).type_ == "Unit" && g.spec(c).e <= 3);
    let mut by = h.clone();
    by.sort_by_key(|&c| ek(g, c));
    for c in by {
        if out.len() >= 2 {
            break;
        }
        if g.spec(c).e >= 6 {
            out.push(c);
        }
    }
    if !cheap && out.len() < 2 {
        let mut by = h.clone();
        by.sort_by_key(|&c| -(g.spec(c).e as i64));
        let rest: Vec<O> = by.into_iter().filter(|c| !out.contains(c) && g.spec(*c).e >= 4).collect();
        let k = 2 - out.len();
        out.extend(rest.into_iter().take(k));
    }
    Ok(out)
}

/// cfg `mull3` (2026-12-23) : ce que vaut un exemplaire de chaque carte dans la main du premier tour, légende par légende, en points
/// de chance de gagner (`riftbound/engine/texel/fit_mulligan.py`, 184 000 mains du joueur glouton). On renvoie au plus 2 cartes
/// (règle 117), les moins bonnes d'abord, quand une carte prise au hasard dans le deck vaut mieux d'au moins `MARGE`. None : légende
/// absente de la table. C'est ce qui réussit à l'IA avec son jeu, pas un conseil pour un humain (elle se sert mal des contres).
pub fn mulligan_appris(g: &Game, pid: usize) -> Option<Vec<O>> {
    const MARGE: f64 = 0.3;
    static T: OnceLock<BTreeMap<(&'static str, &'static str), f64>> = OnceLock::new();
    let t = T.get_or_init(|| {
        include_str!("mulligan_poids.txt")
            .lines()
            .filter_map(|l| {
                let mut p = l.split('|');
                Some(((p.next()?, p.next()?), p.next()?.trim().parse().ok()?))
            })
            .collect()
    });
    let leg = g.p[pid].legend_name.as_str();
    let v = |c: O| t.get(&(leg, g.cname(c))).copied();
    let connues: Vec<f64> = g.p[pid].hand.iter().chain(g.p[pid].deck.iter()).filter_map(|&c| v(c)).collect();
    if connues.is_empty() {
        return None;
    }
    let moy = fsum(connues.iter().copied()) / connues.len() as f64;
    let mut out: Vec<(f64, O)> = g.p[pid].hand.iter().filter_map(|&c| v(c).filter(|x| *x < moy - MARGE).map(|x| (x, c))).collect();
    out.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap().then(g.o(a.1).uid.cmp(&g.o(b.1).uid)));
    out.truncate(2);
    Some(out.into_iter().map(|x| x.1).collect())
}

/// `cards.value(g, o)`
pub(super) fn unit_value(g: &mut Game, o: O) -> Res<f64> {
    crate::cards_helpers::value(g, o)
}

/// Dégâts de combat à répartir (`damage_pick`, 465.2.c) : une unité du groupe qui a le plus de valeur parmi ceux que les
/// dégâts restants (`left`) peuvent tuer en entier (`need` : dégâts mortels par uid). Sac à dos : `best[d]` = meilleur groupe
/// pour `d` dégâts.
fn meilleure_repartition(g: &mut Game, options: &[Value], ctx: &Map) -> Res<usize> {
    let left = ctx.g("left").int().max(0) as usize;
    let mut best: Vec<(f64, Option<usize>)> = vec![(0.0, None); left + 1]; // (valeur, première unité du groupe)
    for (i, o) in options.iter().enumerate() {
        let u = o.obj();
        let need = ctx.g("need").map().g(&g.o(u).uid.to_string()).int() as usize;
        // Counter Strike : ses prochains dégâts sont prévenus, elle ne mourra pas
        let (uid, oid) = (g.o(u).uid as i64, g.o(u).oid);
        if need > left || g.effects_kind("prevent_next").iter().any(|e| e.d.g("uid").int() == uid && e.d.g("oid").int() == oid) {
            continue;
        }
        let v = unit_value(g, u)?;
        for d in (need..=left).rev() {
            let (w, first) = best[d - need];
            if w + v > best[d].0 {
                best[d] = (w + v, first.or(Some(i)));
            }
        }
    }
    Ok(best[left].1.unwrap_or(0))
}

/// `Heuristics.choose(g, pid, kind, options, ctx)` : indice de l'option choisie.
pub fn heur_choose(g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
    let objs = |options: &[Value]| -> Vec<O> { options.iter().map(|o| o.obj()).collect() };
    let by_unit_value = |g: &mut Game, xs: &[O]| -> Res<Vec<f64>> {
        let mut k = vec![];
        for &x in xs {
            k.push(unit_value(g, x)?);
        }
        Ok(k)
    };
    match kind {
        "may" => {
            let it = ctx.g("item");
            let name = if it.is_none() { String::new() } else { g.it(it.item()).name.clone() };
            let r = if name.starts_with("Star Spring") {
                false
            } else if name.starts_with("Dusk Rose Lab") {
                let mut any = false;
                for u in g.units(Some(pid), None) {
                    if g.o(u).ctrl == pid && (DK_FODDER.contains(&g.cname(u)) || g.has_kw(u, "Temporary")?) {
                        any = true;
                        break;
                    }
                }
                any
            } else {
                true
            };
            Ok(idx_of(options, &Value::Bool(r)))
        }
        "dusk_kill" => {
            let mut fod = vec![];
            for (i, u) in options.iter().enumerate() {
                if let Some(u) = u.opt_obj() {
                    if g.has_kw(u, "Temporary")? || DK_FODDER.contains(&g.cname(u)) {
                        fod.push((i, u));
                    }
                }
            }
            if fod.is_empty() {
                return Ok(idx_of(options, &Value::None));
            }
            let xs: Vec<O> = fod.iter().map(|x| x.1).collect();
            let k = by_unit_value(g, &xs)?;
            Ok(fod[first_min(&k)].0)
        }
        "target" => {
            let it = ctx.g("item");
            // préférer une unité adverse que l'effet tue, puis la plus précieuse
            let dmg = if it.is_none() { Value::Int(0) } else { g.it(it.item()).data.get("dmg").cloned().unwrap_or(Value::Int(0)) };
            let enemies: Vec<usize> = (0..options.len()).filter(|&i| g.o(options[i].obj()).ctrl != pid).collect();
            if dmg.truthy() {
                let mut kills = vec![];
                for &i in &enemies {
                    let o = options[i].obj();
                    let vg = match g.o(o).loc {
                        Some(Loc::Bf(b)) if g.bfs[b].name == "Void Gate" => 1,
                        _ => 0,
                    };
                    if g.might(o)? - g.o(o).damage <= dmg.int() + vg {
                        kills.push(i);
                    }
                }
                if !kills.is_empty() {
                    let xs: Vec<O> = kills.iter().map(|&i| options[i].obj()).collect();
                    let k = by_unit_value(g, &xs)?;
                    return Ok(kills[first_max(&k)]);
                }
            }
            if !enemies.is_empty() {
                let xs: Vec<O> = enemies.iter().map(|&i| options[i].obj()).collect();
                let k = by_unit_value(g, &xs)?;
                return Ok(enemies[first_max(&k)]);
            }
            Ok(0)
        }
        "zhonya_save" | "copy_target" => {
            let k = by_unit_value(g, &objs(options))?;
            Ok(first_max(&k))
        }
        "damage_pick" => meilleure_repartition(g, options, ctx),
        "damage_order" => panic!("damage_order : jamais posée (une seule option)"),
        "hook_pick" | "mixologist_pick" | "herald_pick" => {
            Ok(options.iter().position(|o| !o.is_none()).unwrap_or_else(|| idx_of(options, &Value::None)))
        }
        "herald_dk_pick" => Ok(0),
        "sacrifice" => {
            let k = by_unit_value(g, &objs(options))?;
            Ok(first_min(&k))
        }
        "discard" => {
            let w = ev();
            let k: Vec<f64> = options
                .iter()
                .map(|c| {
                    let c = c.obj();
                    card_value(g, c, w) + 0.05 * g.spec(c).e as f64
                })
                .collect();
            Ok(first_min(&k))
        }
        "play_location" => Ok(options
            .iter()
            .position(|o| matches!(o, Value::Loc(Loc::Base)) || o.opt_str() == Some("base"))
            .unwrap_or(0)),
        "pay_gold" | "pay_rune" => Ok(0), // le paiement du planificateur (Gold gardé quand une rune peut payer)
        "recycle_rune" => {
            let mut cnt: BTreeMap<String, i64> = BTreeMap::new();
            for &r in &g.p[pid].runes {
                *cnt.entry(g.r(r).domain.clone()).or_default() += 1;
            }
            let mut ex: Vec<usize> = (0..options.len()).filter(|&i| g.r(options[i].rune()).exhausted).collect();
            if ex.is_empty() {
                ex = (0..options.len()).collect();
            }
            let k: Vec<i64> = ex.iter().map(|&i| cnt.get(&g.r(options[i].rune()).domain).copied().unwrap_or(0)).collect();
            Ok(ex[first_max(&k)])
        }
        "equip_target" => {
            let mut k = vec![];
            for o in options {
                let u = o.obj();
                k.push((is_bf(g.o(u).loc), g.might(u)?));
            }
            Ok(first_max(&k))
        }
        _ => Ok(0), // star_spring, ashe_pick et le reste : la première option
    }
}

/// `FastAgent` : politique de simulation qui passe et finit le tour, choix heuristiques.
#[derive(Clone, Default)]
pub struct FastAgent;

impl Agent for FastAgent {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        heur_choose(g, pid, kind, options, ctx)
    }
    fn decide(&mut self, _g: &mut Game, d: &Decision) -> Res<Value> {
        if d.kind == "main" {
            return Ok(tup(&["end"]));
        }
        Ok(tup(&["pass"]))
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// `determinize(g, me, rng)` : retire au hasard ce que `me` ne voit pas (main et cartes cachées adverses, ordre des
/// deux decks).
pub fn determinize(g: &mut Game, me: usize, rng: &mut PyRandom) {
    let opp = 1 - me;
    if g.p[opp].revealed_turn != g.turn_no {
        let hidden_fd: Vec<usize> = (0..g.bfs.len())
            .filter(|&b| g.bfs[b].facedown().is_some_and(|c| g.o(c).owner == opp))
            .collect();
        let mut pool: Vec<O> = g.p[opp].deck.iter().chain(g.p[opp].hand.iter()).copied().collect();
        rng.shuffle(&mut pool);
        let nh = g.p[opp].hand.len();
        let deck = pool.split_off(nh);
        g.p[opp].hand = pool;
        g.p[opp].deck = deck;
        for c in g.p[opp].hand.clone() {
            g.o_mut(c).zone = Some(Zone::Hand);
        }
        for c in g.p[opp].deck.clone() {
            g.o_mut(c).zone = Some(Zone::Deck);
        }
        for b in hidden_fd {
            let cands: Vec<O> =
                g.p[opp].deck.iter().copied().filter(|&c| g.impl_o(c).is_some_and(|im| im.hidden)).collect();
            if !cands.is_empty() && rng.random() < 0.85 {
                let new = *rng.choice(&cands);
                let old = g.bfs[b].facedown().unwrap();
                let pos = g.p[opp].deck.iter().position(|&x| x == new).unwrap();
                g.p[opp].deck.remove(pos);
                let (ht, hb) = (g.o(old).hidden_turn, g.o(old).hidden_bf);
                {
                    let n = g.o_mut(new);
                    n.zone = Some(Zone::Facedown);
                    n.hidden_turn = ht;
                    n.hidden_bf = hb;
                }
                {
                    let o = g.o_mut(old);
                    o.zone = Some(Zone::Deck);
                    o.hidden_turn = None;
                    o.hidden_bf = None;
                }
                g.p[opp].deck.push(old);
                g.bfs[b].set_facedown(Some(new));
            }
        }
        rng.shuffle(&mut g.p[opp].deck);
    } else {
        rng.shuffle(&mut g.p[opp].deck);
    }
    rng.shuffle(&mut g.p[me].deck);
}
