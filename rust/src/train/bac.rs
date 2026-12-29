//! Bac à sable (position posée à la main).
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ bac à sable (2026-12-10, idée d'UltraRift)
// Une position posée à la main : chaque camp Humain ou IA, les deux mains visibles, « Reprendre » et « Conseil » pour
// la place qui décide. La partie démarre normalement (graine, mulligans joués au hasard) jusqu'à la phase principale du
// joueur actif (tour 1), puis la position demandée remplace mains, dessus du deck, défausse, unités, runes et points.
// Rien n'est posé sans être vérifié : carte inconnue, non modélisée (bloquée, règle permanente n° 4), mauvaise zone,
// points de victoire atteints, deux camps sur un même battlefield (contesté hors combat : 190.3.a, 344.1) → refus.

/// `Some([seat0 est l'IA, seat1 est l'IA])` en bac à sable
pub(super) fn bac() -> Option<[bool; 2]> {
    BAC.with(|b| b.get())
}

pub(super) fn bac_off() {
    BAC.with(|b| b.set(None));
}

/// place humaine du bac à sable (false hors du bac à sable)
pub(super) fn bac_human(p: usize) -> bool {
    bac().is_some_and(|b| !b[p])
}

/// En bac à sable, la place « ME » suit la place humaine qui décide (question posée, sinon décision en cours) : la vue,
/// le conseil et « Reprendre » sont ceux de ce joueur.
pub(super) fn bac_seat(w: &St, ask: Option<&Need>) {
    let Some(b) = bac() else { return };
    let p = match ask {
        Some(a) => Some(a.pid),
        None => w.d.as_ref().map(|d| d.player),
    };
    if let Some(p) = p.filter(|&p| !b[p]) {
        MODE.with(|m| m.set((p, 1 - p, false)));
    }
}

pub(super) const BAC_RUNES: [&str; 6] = ["Body", "Calm", "Chaos", "Fury", "Mind", "Order"];

pub(super) fn card_row(n: &str) -> Option<&'static BTreeMap<String, String>> {
    spec_rows().iter().find(|x| col(x, "name") == n)
}

/// Liste de noms d'un champ de la position ; chaque nom vérifié pour la zone (`unit` : unités seules ; `base` :
/// unités et équipements ; sinon : cartes de Main Deck).
pub(super) fn bac_names(j: &Json, zone: &str, who: usize) -> Result<Vec<String>, String> {
    let a = match j {
        Json::Null => return Ok(vec![]),
        Json::Arr(a) => a,
        _ => return Err(format!("position : « {zone} » doit être une liste")),
    };
    if a.len() > 40 {
        return Err(format!("position : trop de cartes en « {zone} » (40 au plus)"));
    }
    let mut out = vec![];
    for x in a {
        let n = x.str().ok_or(format!("position : nom de carte attendu en « {zone} »"))?;
        let r = card_row(n).ok_or(format!("carte inconnue : {n}"))?;
        let t = col(r, "type");
        if col(r, "supertype") == "Token" {
            return Err(format!("{n} est un jeton : il ne se pose pas dans une position"));
        }
        if !modeled(n) {
            return Err(format!("{n} n'est pas modélisée : carte bloquée, elle ne se pose pas"));
        }
        let ok = match zone {
            "unit" => t == "Unit",
            "base" => t == "Unit" || t == "Gear",
            _ => !["Legend", "Battlefield", "Rune"].contains(&t),
        };
        if !ok {
            return Err(format!("{n} ({t}) ne va pas en « {} » (joueur {})", if zone == "unit" { "battlefield" } else { zone }, who + 1));
        }
        out.push(n.to_string());
    }
    Ok(out)
}

pub(super) struct BacSide {
    pub(super) hand: Vec<String>,
    pub(super) top: Vec<String>,
    pub(super) trash: Vec<String>,
    pub(super) base: Vec<String>,
    pub(super) bfs: Vec<Vec<String>>,
    pub(super) runes: Vec<(String, bool)>,
    pub(super) pts: i64,
}

pub(super) fn bac_side(j: &Json, who: usize, nbf: usize) -> Result<BacSide, String> {
    let bfs_j = j.g("bfs");
    let mut bfs = vec![];
    for i in 0..nbf {
        bfs.push(bac_names(bfs_j.arr().get(i).unwrap_or(&Json::Null), "unit", who)?);
    }
    if bfs_j.arr().len() > nbf {
        return Err(format!("position : {nbf} battlefields seulement"));
    }
    let mut runes = vec![];
    for r in j.g("runes").arr() {
        let (d, e) = match r {
            Json::Arr(x) => (x.first().and_then(|y| y.str()).unwrap_or(""), x.get(1).is_some_and(|y| y.truthy())),
            Json::Str(s) => (s.as_str(), false),
            _ => ("", false),
        };
        if !BAC_RUNES.contains(&d) {
            return Err(format!("rune inconnue : « {d} »"));
        }
        runes.push((d.to_string(), e));
    }
    if runes.len() > 12 {
        return Err(format!("joueur {} : 12 runes au plus (règle 104.3)", who + 1));
    }
    let pts = j.g("pts").int().unwrap_or(0);
    if pts < 0 || pts >= crate::spec::VICTORY as i64 {
        return Err(format!("joueur {} : points entre 0 et {}", who + 1, crate::spec::VICTORY as i64 - 1));
    }
    Ok(BacSide {
        hand: bac_names(j.g("hand"), "hand", who)?,
        top: bac_names(j.g("top"), "top", who)?,
        trash: bac_names(j.g("trash"), "trash", who)?,
        base: bac_names(j.g("base"), "base", who)?,
        bfs,
        runes,
        pts,
    })
}

/// carte `n` du joueur `p` : prise dans son deck si elle y est, sinon une nouvelle carte
pub(super) fn bac_take(g: &mut Game, p: usize, n: &str) -> O {
    if let Some(i) = g.p[p].deck.iter().position(|&c| g.cname(c) == n) {
        return g.p[p].deck.remove(i);
    }
    g.new_obj(n, p, false)
}

pub(super) fn bac_place(g: &mut Game, p: usize, s: &BacSide) {
    // main, défausse : rendues au deck, puis remplacées
    let mut back: Vec<O> = std::mem::take(&mut g.p[p].hand);
    back.append(&mut g.p[p].trash);
    for c in back {
        g.o_mut(c).zone = Some(crate::game::Zone::Deck);
        g.p[p].deck.push(c);
    }
    for (dst, names) in [(crate::game::Zone::Hand, &s.hand), (crate::game::Zone::Trash, &s.trash)] {
        for n in names {
            let c = bac_take(g, p, n);
            g.o_mut(c).zone = Some(dst);
            if dst == crate::game::Zone::Hand { g.p[p].hand.push(c) } else { g.p[p].trash.push(c) }
        }
    }
    // dessus du deck : le premier nom est la carte du dessus
    for n in s.top.iter().rev() {
        let c = bac_take(g, p, n);
        g.o_mut(c).zone = Some(crate::game::Zone::Deck);
        g.p[p].deck.insert(0, c);
    }
    // unités et équipements : prêts
    for n in &s.base {
        let c = bac_take(g, p, n);
        g.enter_board(c, p, Loc::Base, true);
    }
    for (b, names) in s.bfs.iter().enumerate() {
        for n in names {
            let c = bac_take(g, p, n);
            g.enter_board(c, p, Loc::Bf(b), true);
        }
        if !names.is_empty() {
            g.bfs[b].ctrl = Some(p); // seul camp présent : il contrôle le battlefield (190.4)
            g.bfs[b].contested = None;
        }
    }
    // runes : celles en jeu rendues au deck de runes, puis prises dedans (ou créées s'il n'en a plus de ce domaine)
    let rs: Vec<crate::game::R> = g.p[p].runes.drain(..).collect();
    for r in rs {
        g.r_mut(r).exhausted = false;
        g.p[p].rune_deck.push(r);
    }
    for (d, e) in &s.runes {
        let r = match g.p[p].rune_deck.iter().position(|&r| g.r(r).domain == *d) {
            Some(i) => g.p[p].rune_deck.remove(i),
            None => {
                let uid = g.counters.next_obj();
                g.runes_arena.push(crate::game::Rune { uid, domain: d.clone(), owner: p, exhausted: false });
                crate::game::R(g.runes_arena.len() as u32 - 1)
            }
        };
        g.r_mut(r).exhausted = *e;
        g.p[p].runes.push(r);
    }
    g.p[p].points = s.pts;
    g.p[p].pool_e = 0;
}

/// `bac_new(spec)` : `{seed, first, decks: [d0, d1], bf: [b0, b1], ai: [niveau ou null, ...], p: [camp0, camp1]}` ;
/// un camp : `{hand, top, trash, base, bfs: [[...], [...]], runes: [[domaine, épuisée], ...], pts}`.
pub(super) fn bac_new(spec: &Json) -> Result<String, String> {
    let spec = match spec {
        Json::Str(s) => parse(s).map_err(|e| format!("position illisible : {e}"))?,
        j => j.clone(),
    };
    let seed = if spec.g("seed").is_null() { system_seed() } else { jint(spec.g("seed"))? };
    let first = spec.g("first").int().unwrap_or(0);
    if first != 0 && first != 1 {
        return Err("position : joueur actif 0 ou 1".into());
    }
    let first = first as usize;
    let dk = spec.g("decks").arr();
    let d = [deck_arg(dk.first().unwrap_or(&Json::Null), g2)?, deck_arg(dk.get(1).unwrap_or(&Json::Null), leblanc)?];
    let bfj = spec.g("bf").arr();
    let pick = |d: &TDeck, b: Option<&Json>| match b.and_then(|b| b.str()) {
        Some(x) if d.battlefields.iter().any(|y| y == x) => x.to_string(),
        _ => d.battlefields[0].clone(),
    };
    let decks = [d[0].with_bf(&pick(&d[0], bfj.first())), d[1].with_bf(&pick(&d[1], bfj.get(1)))];
    let nbf = 2;
    let pj = spec.g("p").arr();
    let side = [bac_side(pj.first().unwrap_or(&Json::Null), 0, nbf)?, bac_side(pj.get(1).unwrap_or(&Json::Null), 1, nbf)?];
    for b in 0..nbf {
        if !side[0].bfs[b].is_empty() && !side[1].bfs[b].is_empty() {
            return Err(format!(
                "battlefield {} : les deux camps y ont des unités. Hors combat, c'est interdit : le battlefield serait \
                 contesté et un combat s'ouvrirait (190.3.a, 344.1)",
                b + 1
            ));
        }
    }
    let lv: Vec<Option<i64>> = (0..2)
        .map(|i| spec.g("ai").arr().get(i).and_then(|x| x.int()).map(|l| l.clamp(1, crate::ai::LEVEL_MAX)))
        .collect();
    // départ normal jusqu'à la phase principale du joueur actif (mulligans au hasard : la main est remplacée ensuite)
    bac_off();
    MODE.with(|m| m.set((0, 1, false)));
    set_counters(0, 0);
    let tmp: Vec<Box<dyn Agent>> = (0..2)
        .map(|i| Box::new(crate::agents::RandomAgent::new((seed + 700000 + i) as i128)) as Box<dyn Agent>)
        .collect();
    let mut g = tgame([&decks[0], &decks[1]], tmp, seed, first);
    let mut ok = false;
    for _ in 0..400 {
        let Some(dc) = g.advance(false) else { break };
        if dc.kind == "main" && dc.player == first && g.chain.is_empty() {
            ok = true;
            break;
        }
        let pl = dc.player;
        let ph = g.agents.0[pl].clone_box();
        let mut ag = std::mem::replace(&mut g.agents.0[pl], ph);
        let a = ag.decide(&mut g, &dc);
        g.agents.0[pl] = ag;
        let a = a.map_err(|_| "GameOver".to_string())?;
        g.apply(&a);
    }
    if !ok || g.winner.is_some() {
        return Err("position : la partie n'a pas atteint la phase principale".into());
    }
    for p in 0..2 {
        bac_place(&mut g, p, &side[p]);
    }
    if !g.chain.is_empty() || !g.trigq.is_empty() {
        return Err("position : un effet s'est déclenché pendant la mise en place".into());
    }
    g.need_cleanup = true;
    // agents définitifs
    let ab = [&decks[0], &decks[1]];
    for p in 0..2 {
        g.agents.0[p] = match lv[p] {
            Some(l) if !stub_ai() && l > crate::ai::LEVELS => appris(l, (seed + 500000 + p as i64) as u64).0,
            Some(l) if !stub_ai() => Box::new(plans::plan_agent(
                (seed + 500000 + p as i64) as i128,
                Some(plan_for(ab[p])),
                Some(plan_for(ab[1 - p])),
                crate::ai::level_opts(l),
            )),
            Some(_) => Box::new(crate::agents::RandomAgent::new((seed + 500000 + p as i64) as i128)),
            None => Box::new(Human::default()),
        };
    }
    if let Some(t) = g.tg.as_mut() {
        t.buf.clear();
    }
    let coach = |p: usize| {
        if stub_ai() {
            None
        } else {
            Some(plans::plan_agent((seed + 900000 + p as i64) as i128, Some(plan_for(ab[p])), Some(plan_for(ab[1 - p])), crate::ai::coach_opts()))
        }
    };
    let seats = [lv[0].is_some(), lv[1].is_some()];
    let me = if !seats[first] { first } else if !seats[1 - first] { 1 - first } else { 0 };
    MODE.with(|m| m.set((me, 1 - me, false)));
    BAC.with(|b| b.set(Some(seats)));
    let mut nm = [short_name(&decks[0]), short_name(&decks[1])];
    if nm[0] == nm[1] {
        nm[1] = format!("{} (2)", nm[1]);
    }
    rp::set_names(nm.clone());
    W.with(|w| {
        let mut w = w.borrow_mut();
        *w = St::default();
        AILOG.with(|l| l.borrow_mut().clear());
        w.g = Some(g);
        w.coach = coach(0);
        w.coach1 = coach(1);
        w.seed = Some(seed);
        w.decks = vec![decks[0].clone(), decks[1].clone()];
        w.set_main();
    });
    Ok(jo! {
        "seed" => seed, "first" => first, "bf" => vec![decks[0].battlefield.clone(), decks[1].battlefield.clone()],
        "names" => nm.to_vec(), "me" => me, "engine" => engine_id(), "bac" => vec![seats[0], seats[1]],
        "decks" => Json::Arr(vec![deck_meta(&decks[0]), deck_meta(&decks[1])]),
    }
    .dumps(true))
}
