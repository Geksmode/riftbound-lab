//! Tutoriel, duel entre deux joueurs, match BO1 / BO3.
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ tutoriel
pub(super) const TUTO_DECKS: (&str, &str) = ("yi-bladesman_swagalisk_rq-la_6th", "darius_mice-diamondhat_rq-utrecht_6th");
pub(super) const TUTO_SEED: i64 = 202;

/// `tuto()` : partie du tutoriel : donne fixe, tu commences, IA débutante (level 0).
pub(super) fn tuto() -> Result<String, String> {
    new(
        &TUTO_SEED.into(),
        &Json::Null,
        &0i64.into(),
        &0i64.into(),
        &TUTO_DECKS.0.into(),
        &TUTO_DECKS.1.into(),
        &Json::Null,
    )
}

/// `tuto_seeds(n, start)` : donnes où la main de départ du joueur (qui commence) a au moins deux unités à 2 énergie
/// sans puissance.
pub(super) fn tuto_seeds(n: usize, start: i64) -> Result<String, String> {
    let mut found = vec![];
    for seed in start..start + 2000 {
        new(&seed.into(), &Json::Null, &0i64.into(), &0i64.into(), &TUTO_DECKS.0.into(), &TUTO_DECKS.1.into(), &Json::Null)?;
        let mut v = parse(&step()?).unwrap();
        while v.g("busy").truthy() {
            v = parse(&step()?).unwrap();
        }
        if !v.g("ask").truthy() || v.g("ask").g("kind").str() != Some("mulligan") {
            continue;
        }
        let hand = strs(v.g("ask").g("options"));
        let cheap = hand
            .iter()
            .filter(|n| {
                let s = &specs()[n.as_str()];
                s.type_ == "Unit" && s.e <= 2 && s.p == 0 && s.keywords.is_empty()
            })
            .count();
        if cheap >= 2 {
            found.push(Json::Arr(vec![seed.into(), hand.into()]));
            if found.len() >= n {
                break;
            }
        }
    }
    Ok(Json::Arr(found).dumps(true))
}

// ------------------------------------------------------------------ duel entre deux joueurs
/// Identifiant du moteur (`version.engine_md5()` en Python) : posé à la construction (RB_ENGINE).
pub fn engine_id() -> &'static str {
    option_env!("RB_ENGINE").unwrap_or("rust")
}

/// `duel_new(seed, bf0, bf1, first, deck0, deck1, me, names)` : partie à deux humains.
#[allow(clippy::too_many_arguments)]
pub(super) fn duel_new(seed: &Json, bf0: &Json, bf1: &Json, first: &Json, deck0: &Json, deck1: &Json, me: &Json, names: &Json) -> Result<String, String> {
    let me = jplace(me)?;
    let first = jplace(first)?;
    bac_off();
    MODE.with(|m| m.set((me, 1 - me, true)));
    let seed = jint(seed)?;
    set_counters(0, 0);
    let d = [deck_arg(deck0, g2)?, deck_arg(deck1, leblanc)?];
    let pick = |d: &TDeck, b: &Json| match b.str() {
        Some(x) if d.battlefields.iter().any(|y| y == x) => x.to_string(),
        _ => d.battlefields[0].clone(),
    };
    let a = d[0].with_bf(&pick(&d[0], bf0));
    let b = d[1].with_bf(&pick(&d[1], bf1));
    let mut nm: Vec<String> = if names.truthy() { strs(names) } else { vec![short_name(&a), short_name(&b)] };
    if nm[0] == nm[1] {
        nm[1] = format!("{} (2)", nm[1]);
    }
    rp::set_names([nm[0].clone(), nm[1].clone()]);
    let ab = [&a, &b];
    let coach = if stub_ai() { None } else { Some(plans::plan_agent(
        (seed + 900000) as i128,
        Some(plan_for(&ab[me])),
        Some(plan_for(&ab[1 - me])),
        crate::ai::coach_opts(),
    )) };
    let g = tgame([&a, &b], vec![Box::new(Human::default()), Box::new(Human::default())], seed, first);
    W.with(|w| {
        let mut w = w.borrow_mut();
        *w = St::default();
        AILOG.with(|l| l.borrow_mut().clear());
        w.g = Some(g);
        w.coach = coach;
        w.seed = Some(seed);
        w.decks = vec![a.clone(), b.clone()];
        w.set_main();
    });
    Ok(jo! {
        "seed" => seed, "first" => first, "bf" => vec![a.battlefield.clone(), b.battlefield.clone()], "names" => nm,
        "me" => me, "engine" => engine_id(), "decks" => Json::Arr(vec![deck_meta(&a), deck_meta(&b)]),
    }
    .dumps(true))
}

/// `duel_off()` : revenir aux parties contre l'IA (la place locale redevient 0).
pub(super) fn duel_off() -> String {
    MODE.with(|m| m.set((0, 1, false)));
    bac_off();
    "{}".into()
}

// ------------------------------------------------------------------ match BO1 / BO3
pub(super) fn match_new(mode: &Json, seed: &Json, mine: &Json, opp: &Json) -> Result<String, String> {
    let seed = match seed {
        Json::Null => system_seed(),
        Json::Str(s) if s.is_empty() => system_seed(),
        s => jint(s)?,
    };
    let md = deck_arg(mine, g2)?;
    let od = deck_arg(opp, leblanc)?;
    let mode = mode.str().unwrap_or("");
    if mode != "bo1" && mode != "bo3" {
        return Err("AssertionError".into());
    }
    Ok(m::new(mode, seed, [md.battlefields, od.battlefields]).dumps(true))
}

pub(super) fn load_state(s: &Json) -> Result<Json, String> {
    match s {
        Json::Str(t) => parse(t).map_err(|e| format!("JSONDecodeError: {e}")),
        j => Ok(j.clone()),
    }
}

fn match_state(s: &Json) -> Result<Json, String> {
    let st = load_state(s)?;
    m::check(&st)?;
    Ok(st)
}

pub(super) fn match_next(state: &Json, mine: &Json, opp: &Json, human_bf: &Json) -> Result<String, String> {
    let st = match_state(state)?;
    let md = deck_arg(mine, g2)?;
    let od = deck_arg(opp, leblanc)?;
    let ai_side = if m::can_sideboard(&st) { deck_ia_sideboard(&od, &md.legend) } else { None };
    let ch = m::chooser(&st);
    let mut first = m::forced_first(&st);
    if first.is_none() && ch == Some(m::AI as i64) {
        first = Some(m::ai_first(&st));
    }
    let pl = plan_for(&od);
    let f1 = first == Some(1);
    let choose = |ok: &[String]| -> Option<String> {
        pl.battlefield(ok, f1, None).filter(|b| ok.contains(b)).or_else(|| crate::plans_legendes::bf_appris(&od.legend, ok))
    };
    let bfs = m::pick_bfs(&st, Some(&choose), human_bf.str());
    let gn = m::game_no(&st);
    Ok(jo! {
        "game" => gn, "chooser" => ch, "first" => first, "roll" => if gn == 1 { st.g("roll").clone() } else { Json::Null },
        "allowed" => m::allowed_bfs(&st, 0), "ai_bf" => bfs[1].clone(),
        "human_bf" => if st.g("mode").str() == Some("bo1") { Json::from(bfs[0].clone()) } else { Json::Null },
        "sideboard" => m::can_sideboard(&st), "seed" => m::seed_of(&st), "wins" => st.g("wins").clone(), "over" => m::over(&st),
        "ai_deck" => ai_side.as_ref().map(|x| x.0.clone()).unwrap_or(Json::Null), "ai_swaps" => ai_side.map(|x| x.1).unwrap_or(0),
    }
    .dumps(true))
}

/// Deck de l'IA après son sideboard (`match_::sideboard_ia`) et nombre d'échanges ; None sans échange. `opp` est le deck
/// de la manche 1 : chaque manche repart de lui.
pub fn deck_ia_sideboard(od: &TDeck, legende_adv: &str) -> Option<(Json, i64)> {
    let adv = tload(default_decks().get(legende_adv)?).json();
    let d = od.json();
    let (o, i) = m::sideboard_ia(&d, &adv, crate::plans_legendes::cles_table(&od.legend, true));
    if i.is_empty() {
        return None;
    }
    let nd = m::sideboard_swap(&d, &o, &i, None).ok()?;
    validate(&nd).iter().all(|e| e.starts_with('⚠')).then_some((nd, i.len() as i64))
}

pub(super) fn match_duel_next(state: &Json) -> Result<String, String> {
    let st = match_state(state)?;
    let bo1 = if st.g("mode").str() == Some("bo1") { Json::from(m::pick_bfs(&st, None, None).to_vec()) } else { Json::Null };
    let gn = m::game_no(&st);
    Ok(jo! {
        "game" => gn, "chooser" => m::chooser(&st), "first" => m::forced_first(&st),
        "roll" => if gn == 1 { st.g("roll").clone() } else { Json::Null },
        "allowed" => Json::Arr(vec![m::allowed_bfs(&st, 0).into(), m::allowed_bfs(&st, 1).into()]), "bo1_bfs" => bo1,
        "sideboard" => m::can_sideboard(&st), "seed" => m::seed_of(&st), "wins" => st.g("wins").clone(), "over" => m::over(&st),
    }
    .dumps(true))
}

pub(super) fn match_record(state: &Json, first: &Json, bfs: &Json, win: &Json) -> Result<String, String> {
    let st = match_state(state)?;
    let b = load_state(bfs)?;
    if b.arr().len() != 2 {
        return Err("ValueError: deux battlefields attendus".into());
    }
    let mut st = m::record(&st, jplace(first)? as i64, b.arr(), jint(win)?);
    let (o, w) = (m::over(&st), m::winner(&st));
    st.set("over", o);
    st.set("winner", w);
    Ok(st.dumps(true))
}

pub(super) fn match_swap(deck: &Json, out_cards: &Json, in_cards: &Json, champion: &Json) -> Result<String, String> {
    let d = load_state(deck)?;
    let o = strs(&load_state(out_cards)?);
    let i = strs(&load_state(in_cards)?);
    let ch = champion.str().filter(|c| !c.is_empty());
    let d = m::sideboard_swap(&d, &o, &i, ch)?;
    let err: Vec<String> = validate(&d).into_iter().filter(|e| !e.starts_with('⚠')).collect();
    if !err.is_empty() {
        return Err(format!(
            "ValueError: {}{}",
            tr("Deck invalide après sideboard : ", "Invalid deck after sideboarding: "),
            err.join(" ; ")
        ));
    }
    Ok(d.dumps(true))
}
