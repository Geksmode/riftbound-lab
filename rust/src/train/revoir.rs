//! Mode replay (« Mes parties » → « Revoir »).
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ mode replay (« Mes parties » → « Revoir »)
pub(super) fn replay_load(game_json: &Json) -> Result<String, String> {
    let game = load_state(game_json)?;
    let prev = W.with(|w| {
        let mut w = w.borrow_mut();
        // une position du bac à sable n'est pas reprise après le replay (ses deux places ne se rejouent pas hors du bac)
        if w.g.is_some() && bac().is_none() {
            Some(save(&mut w))
        } else {
            None
        }
    });
    let level = saved_level(&game);
    let meta = parse(&new(game.g("seed"), game.g("bf"), game.g("first"), &level, game.g("mine"), game.g("opp"), game.g("obf"))?)
        .unwrap();
    if game.g("ai").truthy() {
        with_w(|w| ai_replay(w, game.g("ai")))?; // coups de l'IA enregistrés : fidèle même si l'IA a changé
    }
    let mut frames: Vec<String> = vec![];
    let mut svs: BTreeMap<usize, Option<Save>> = BTreeMap::new();
    let mut logs: Vec<Json> = vec![];
    let mut mine: Vec<Json> = vec![];
    let mut desync: Option<usize> = None;
    // marques « Erreur de l'IA » (moves « flag ») et longueur du journal de l'IA à chaque image : la marque vise le coup
    // n° `m[3]` de ce journal, montré par la première image prise après lui
    let mut flags: Vec<(usize, Vec<Json>)> = vec![];
    let ailen: RefCell<Vec<usize>> = RefCell::new(vec![]);
    let push = |frames: &mut Vec<String>, logs: &mut Vec<Json>, v: &Json, lab: &str, who: &str| {
        let k = frames.len();
        ailen.borrow_mut().push(AILOG.with(|l| l.borrow().len()));
        for e in v.g("log").arr() {
            let e = e.arr();
            logs.push(Json::Arr(vec![e[0].clone(), e[1].clone(), k.into()]));
        }
        let mut v = v.clone();
        v.set("log", Json::Arr(vec![]));
        frames.push(jo! { "v" => v, "lab" => lab, "who" => who }.dumps(false));
    };
    let drain = |frames: &mut Vec<String>, logs: &mut Vec<Json>, v: Json, lab: String, who: &str| -> Result<Json, String> {
        let (mut v, mut lab, mut who) = (v, lab, who.to_string());
        loop {
            if v.g("log").truthy() || !v.g("busy").truthy() {
                let l = if who == "ia" { short_ai(&v) } else { lab.clone() };
                push(frames, logs, &v, &l, &who);
                lab = String::new();
            }
            if !v.g("busy").truthy() {
                return Ok(v);
            }
            v = parse(&step()?).unwrap();
            who = "ia".into();
        }
    };
    let mut v = drain(&mut frames, &mut logs, parse(&step()?).unwrap(), tr("Début de la partie", "Start of the game"), "jeu")?;
    for mv in game.g("moves").arr() {
        let ma = mv.arr();
        let k = ma.first().and_then(|x| x.str()).unwrap_or("");
        if k == "flag" {
            flags.push((frames.len() - 1, ma.to_vec()));
        }
        if k == "hint" || k == "flag" {
            continue;
        }
        if k == "undo" {
            v = drain(&mut frames, &mut logs, parse(&undo()?).unwrap(), tr("Tu reprends ton dernier coup", "You take back your last move"), "moi")?;
            continue;
        }
        let j = frames.len() - 1; // l'image où tu décides
        let x = ma.get(1).cloned().unwrap_or(Json::Null);
        let nopts = v.g("dec").g("options").arr().len() as i64;
        let xi = match &x {
            Json::Int(i) => Some(*i),
            Json::Bool(b) => Some(*b as i64),
            _ => None,
        };
        if k == "act" && v.g("dec").truthy() && xi.is_some_and(|i| i < nopts && i >= -nopts) {
            let i = xi.unwrap();
            let ii = if i < 0 { i + nopts } else { i } as usize;
            let lab = v.g("dec").g("options").arr()[ii].g("label").str().unwrap_or("").to_string();
            let sv = W.with(|w| save(&mut w.borrow_mut()));
            svs.insert(j, Some(sv));
            mine.push(Json::Arr(vec![j.into(), (tr("Tu joues : ", "You play: ") + &lab).into()]));
            v = drain(&mut frames, &mut logs, parse(&act(&Json::Int(i))?).unwrap(), tr("Toi : ", "You: ") + &lab, "moi")?;
        } else if k == "ans" && v.g("ask").truthy() {
            let a = v.g("ask").clone();
            let ao = a.g("options").arr();
            let lab = match &x {
                Json::Arr(l) => l
                    .iter()
                    .filter_map(|i| match i {
                        Json::Int(i) if *i < ao.len() as i64 && *i >= -(ao.len() as i64) => {
                            let ii = if *i < 0 { i + ao.len() as i64 } else { *i } as usize;
                            Some(ao[ii].str().unwrap_or("").to_string())
                        }
                        _ => None,
                    })
                    .collect::<Vec<_>>()
                    .join(", "),
                Json::Int(i) if *i < ao.len() as i64 && *i >= -(ao.len() as i64) => {
                    let ii = if *i < 0 { i + ao.len() as i64 } else { *i } as usize;
                    ao[ii].str().unwrap_or("").to_string()
                }
                x => py_str_json(x),
            };
            svs.insert(j, None); // une réponse à une question : pas de conseil possible
            let title = a.g("title").str().unwrap_or("").to_string();
            let l2 = if lab.is_empty() { tr("rien", "nothing") } else { lab.clone() };
            mine.push(Json::Arr(vec![
                j.into(),
                tr(format!("Tu réponds ({title}) : {l2}"), format!("You answer ({title}): {l2}")).into(),
            ]));
            v = drain(&mut frames, &mut logs, parse(&answer(&Json::Str(x.dump()))?).unwrap(), tr("Toi : ", "You: ") + &l2, "moi")?;
        } else {
            desync = Some(mine.len());
            break;
        }
    }
    let n = frames.len();
    // [image, raison, texte du coup, précision]
    let flags: Vec<Json> = flags
        .into_iter()
        .map(|(at, m)| {
            let step = m.get(3).and_then(|x| x.int()).filter(|&x| x >= 0);
            let k = step.and_then(|s| ailen.borrow().iter().position(|&n| n > s as usize)).unwrap_or(at).min(at);
            let f = |i: usize| m.get(i).cloned().unwrap_or(Json::Null);
            Json::Arr(vec![k.into(), f(1), f(4), f(5)])
        })
        .collect();
    W.with(|w| w.borrow_mut().rp = Some(Rp { frames, svs, prev }));
    let res = game.g("result");
    let same = !res.truthy() || (res.g("winner") == v.g("winner") && res.g("pts") == v.g("st").g("pts"));
    Ok(jo! {
        "meta" => meta, "n" => n, "log" => Json::Arr(logs), "mine" => Json::Arr(mine), "desync" => desync, "same" => same,
        "flags" => Json::Arr(flags),
        "end" => jo! { "winner" => v.g("winner").clone(), "pts" => v.g("st").g("pts").clone(), "t" => v.g("st").g("t").clone() },
    }
    .dumps(false))
}

pub(super) fn short_ai(v: &Json) -> String {
    if v.g("ai").truthy() {
        format!("{}{}{}", rp::names()[AI()], tr(" : ", ": "), v.g("ai").str().unwrap_or(""))
    } else {
        String::new()
    }
}

pub(super) fn replay_frame(k: &Json) -> Result<String, String> {
    let k = jint(k)?;
    W.with(|w| {
        let w = w.borrow();
        let rp = w.rp.as_ref().ok_or("KeyError: 'rp'")?;
        let n = rp.frames.len() as i64;
        let i = if k < 0 { k + n } else { k };
        if i < 0 || i >= n {
            return Err("IndexError: list index out of range".into());
        }
        Ok(rp.frames[i as usize].clone())
    })
}

/// `replay_hint(k, n)` : conseil de l'IA à ta décision de l'image k (état gardé au rejeu) ; la partie rejouée n'est
/// pas touchée.
pub(super) fn replay_hint(k: &Json, n: &Json) -> Result<String, String> {
    let k = jint(k)? as usize;
    let n = if n.is_null() { 5 } else { jint(n)? as usize };
    with_w(|w| {
        let sv = w.rp.as_ref().ok_or("KeyError: 'rp'")?.svs.get(&k).cloned().flatten();
        let Some(sv) = sv else { return Ok("[]".into()) };
        let cur = save(w);
        restore(w, &sv);
        let r = hint_w(w, n);
        restore(w, &cur);
        r
    })
}

/// `replay_exit()` : la partie en cours avant le replay est rendue telle quelle.
pub(super) fn replay_exit() -> String {
    W.with(|w| {
        let mut w = w.borrow_mut();
        let rp = w.rp.take();
        if let Some(Rp { prev: Some(prev), .. }) = rp {
            restore(&mut w, &prev);
            return jo! { "prev" => true }.dumps(true);
        }
        jo! { "prev" => false }.dumps(true)
    })
}
