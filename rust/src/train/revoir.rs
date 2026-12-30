//! Mode replay (« Mes parties » → « Revoir »).
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ mode replay (« Mes parties » → « Revoir »)
pub(super) fn replay_load(game_json: &Json) -> Result<String, String> {
    let game = load_state(game_json)?;
    // une position du bac à sable n'est pas reprise après le replay (ses deux places ne se rejouent pas hors du bac)
    let garde = bac().is_none();
    let prev = mettre_de_cote();
    match replay_load_inner(&game) {
        Ok(r) => {
            if garde && prev.a_une_partie() {
                W.with(|w| w.borrow_mut().rp.as_mut().unwrap().prev = Some(prev));
            }
            Ok(r)
        }
        Err(e) => {
            rendre(prev); // rejeu impossible : la partie en cours reste sur la table
            Err(e)
        }
    }
}

/// Crée la partie enregistrée ; l'IA suit ses coups enregistrés (fidèle même si l'IA a changé).
fn recreer(game: &Json) -> Result<Json, String> {
    let level = saved_level(&game);
    let meta = parse(&new(game.g("seed"), game.g("bf"), game.g("first"), &level, game.g("mine"), game.g("opp"), game.g("obf"))?)
        .unwrap();
    if game.g("ai").truthy() {
        with_w(|w| ai_replay(w, game.g("ai")))?;
    }
    Ok(meta)
}

/// Réponse enregistrée sans question au rejeu : question née de la réflexion de l'IA (parties d'avant le 2026-12-28, voir `tick`), si le
/// coup suivant de l'enregistrement est bien proposé ici, avec le même texte. Sinon, le rejeu s'est écarté.
fn question_fantome(v: &Json, suite: &[Json]) -> bool {
    let Some(m) = suite.iter().map(|m| m.arr()).find(|m| m.first().and_then(|x| x.str()) == Some("act")) else { return false };
    let o = v.g("dec").g("options").arr();
    let Some(o) = m.get(1).and_then(|x| x.int()).and_then(|i| o.get(i as usize)) else { return false };
    m.get(2).and_then(|x| x.str()).is_none_or(|l| l.is_empty() || meme_coup(o.g("label").str().unwrap_or(""), l))
}

/// Le coup `la`, tel qu'il se lit aujourd'hui, est-il celui enregistré sous `note` ? Même carte, et tout ce que disait l'ancien
/// libellé (cible, lieu) y est encore : depuis le 2026-12-30 les libellés disent aussi le reste du choix (« en épuisant X »,
/// « Accelerate », « sort X »).
fn meme_coup(la: &str, note: &str) -> bool {
    let (carte, reste) = note.split_once(" (").unwrap_or((note, ""));
    la.split(" (").next() == Some(carte) && reste.trim_end_matches(')').split(", ").all(|x| la.contains(x))
}

#[cfg(test)]
mod tests {
    use super::meme_coup;

    #[test]
    fn meme_coup_garde_la_cible_et_le_lieu() {
        assert!(meme_coup("joue Meditation (en épuisant Poro)", "joue Meditation"));
        assert!(meme_coup("joue Forecaster (Accelerate, à la base)", "joue Forecaster (à la base)"));
        assert!(!meme_coup("joue Forecaster (à Targon's Peak)", "joue Forecaster (à la base)"));
        assert!(!meme_coup("joue Discipline (cible Poro)", "joue Discipline (cible Kai'Sa, Survivor)"));
        assert!(!meme_coup("joue Defy (sort X)", "joue Discipline"));
    }
}

/// Questions que le moteur ne posait pas avant le 2026-12-30 ; le premier choix est ce qu'il faisait alors.
const QUESTIONS_NEUVES: [&str; 4] = ["trigger_order", "combat_pick", "tank_ou_backline", "token_location"];

/// Le rejeu pose une question neuve que l'enregistrement ne connaît pas : le coup suivant n'est pas sa réponse.
fn question_neuve(v: &Json, mv: &Json) -> bool {
    let Some(k) = v.g("ask").g("kind").str().filter(|k| QUESTIONS_NEUVES.contains(k)) else { return false };
    let m = mv.arr();
    match m.first().and_then(|x| x.str()) {
        Some("ans") => m.get(2).and_then(|x| x.str()).is_some_and(|l| !l.is_empty() && !l.starts_with(k)),
        Some("act") => true,
        _ => false,
    }
}

/// Partie d'avant le 2026-12-30 : un sort proposait au joueur des cibles que son texte interdit (Twilight Shroud sur une unité
/// adverse). Quand le coup enregistré n'est pas dans la liste actuelle mais dans l'ancienne, c'est l'ancienne qui sert.
fn coups_d_avant(v: Json, i: i64, lab: Option<&str>) -> Json {
    let bon = |v: &Json| {
        let o = usize::try_from(i).ok().and_then(|i| v.g("dec").g("options").arr().get(i));
        o.is_some_and(|o| lab.is_none_or(|l| meme_coup(o.g("label").str().unwrap_or(""), l)))
    };
    if !v.g("dec").truthy() || bon(&v) {
        return v;
    }
    let vue = W.with(|w| {
        let w = &mut *w.borrow_mut();
        let garde = w.d.clone()?;
        let g = w.g();
        g.larges = true;
        let o = match garde.kind {
            "main" => g.options_main(garde.player),
            "focus" => g.options_focus(garde.player),
            _ => g.options_priority(garde.player),
        };
        let mut d = Decision { options: o.ok(), ..garde.clone() };
        let ok = d.options.is_some() && expand(g, &mut d).is_ok();
        g.larges = false;
        if ok {
            w.d = Some(d);
            let vue = parse(&view(w, None)).ok().filter(|x| bon(x));
            if vue.is_some() {
                return vue;
            }
            w.d = Some(garde);
        }
        None
    });
    vue.unwrap_or(v)
}

fn ailog_len() -> usize {
    AILOG.with(|l| l.borrow().len())
}

fn replay_load_inner(game: &Json) -> Result<String, String> {
    let meta = recreer(game)?;
    let mut points: Vec<(usize, usize, usize)> = vec![];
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
    let moves = game.g("moves").arr();
    for (mi, mv) in moves.iter().enumerate() {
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
        while question_neuve(&v, mv) {
            v = drain(&mut frames, &mut logs, parse(&answer(&Json::Int(0))?).unwrap(), String::new(), "moi")?;
        }
        let j = frames.len() - 1; // l'image où tu décides
        let x = ma.get(1).cloned().unwrap_or(Json::Null);
        let xi = match &x {
            Json::Int(i) => Some(*i),
            Json::Bool(b) => Some(*b as i64),
            _ => None,
        };
        if let ("act", Some(i)) = (k, xi) {
            v = coups_d_avant(v, i, ma.get(2).and_then(|x| x.str()).filter(|l| !l.is_empty()));
        }
        let nopts = v.g("dec").g("options").arr().len() as i64;
        if k == "act" && v.g("dec").truthy() && xi.is_some_and(|i| i < nopts && i >= -nopts) {
            let i = xi.unwrap();
            let ii = if i < 0 { i + nopts } else { i } as usize;
            let lab = v.g("dec").g("options").arr()[ii].g("label").str().unwrap_or("").to_string();
            let sv = W.with(|w| save(&mut w.borrow_mut()));
            svs.insert(j, Some(sv));
            points.push((j, mi, ailog_len()));
            mine.push(Json::Arr(vec![j.into(), (tr("Tu joues : ", "You play: ") + &lab).into()]));
            // moteur changé depuis (l'IA ne retrouve plus son coup enregistré) : le replay s'arrête à cette décision
            match act(&Json::Int(i)).and_then(|r| drain(&mut frames, &mut logs, parse(&r).unwrap(), tr("Toi : ", "You: ") + &lab, "moi")) {
                Ok(x) => v = x,
                Err(_) => {
                    desync = Some(mine.len() - 1);
                    break;
                }
            }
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
            points.push((j, mi, ailog_len()));
            svs.insert(j, None); // une réponse à une question : pas de conseil possible
            let title = a.g("title").str().unwrap_or("").to_string();
            let l2 = if lab.is_empty() { tr("rien", "nothing") } else { lab.clone() };
            mine.push(Json::Arr(vec![
                j.into(),
                tr(format!("Tu réponds ({title}) : {l2}"), format!("You answer ({title}): {l2}")).into(),
            ]));
            // moteur changé depuis (l'IA ne retrouve plus son coup enregistré) : le replay s'arrête à cette décision
            match answer(&Json::Str(x.dump())).and_then(|r| drain(&mut frames, &mut logs, parse(&r).unwrap(), tr("Toi : ", "You: ") + &l2, "moi")) {
                Ok(x) => v = x,
                Err(_) => {
                    desync = Some(mine.len() - 1);
                    break;
                }
            }
        } else if k == "ans" && question_fantome(&v, &moves[mi + 1..]) {
            // réponse à une question née de la réflexion de l'IA (parties d'avant le 2026-12-28, voir `tick`) : elle n'a rien changé à la
            // partie. Gardée dans la liste, pour que les numéros de décision restent ceux de l'enregistrement, à l'image de la précédente.
            let k = mine.last().map_or(j as i64, |m| m.arr()[0].int().unwrap_or(j as i64));
            let l = ma.get(2).and_then(|x| x.str()).unwrap_or("?");
            mine.push(Json::Arr(vec![k.into(), tr(format!("Tu réponds : {l}"), format!("You answer: {l}")).into()]));
        } else {
            desync = Some(mine.len());
            if v.g("dec").truthy() || v.g("ask").truthy() {
                points.push((j, mi, ailog_len()));
            }
            break;
        }
    }
    let n = frames.len();
    if desync.is_none() && (v.g("dec").truthy() || v.g("ask").truthy()) {
        points.push((n - 1, moves.len(), ailog_len())); // partie non finie : ta décision en attente
    }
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
    W.with(|w| w.borrow_mut().rp = Some(Rp { frames, svs, prev: None, game: game.clone(), points, lignes: None }));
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

/// `replay_hint(k, n, i)` : conseil de l'IA à ta décision de l'image k (état gardé au rejeu) ; la partie rejouée n'est
/// pas touchée.
pub(super) fn replay_hint(k: &Json, n: &Json, i: &Json) -> Result<String, String> {
    let k = jint(k)? as usize;
    let n = if n.is_null() { 5 } else { jint(n)? as usize };
    let i = i.int().map(|i| i as usize);
    with_w(|w| replay_hint_w(w, k, n, i))
}

pub(super) fn replay_hint_w(w: &mut St, k: usize, n: usize, i: Option<usize>) -> Result<String, String> {
    let sv = w.rp.as_ref().ok_or("KeyError: 'rp'")?.svs.get(&k).cloned().flatten();
    let Some(sv) = sv else { return Ok("[]".into()) };
    let cur = save(w);
    restore(w, &sv);
    let r = hint_w(w, n, i);
    restore(w, &cur);
    r
}

/// `replay_exit()` : la partie en cours avant le replay est rendue telle quelle.
pub(super) fn replay_exit() -> String {
    let prev = W.with(|w| w.borrow_mut().rp.take()).and_then(|rp| rp.prev);
    jo! { "prev" => prev.is_some_and(rendre) }.dumps(true)
}

// ------------------------------------------------------------------ « Jouer d'ici » et reprise d'une partie enregistrée
/// `replay_from(k)` : partie d'exercice qui reprend le replay à ta décision de l'image k (sinon ta décision suivante) :
/// mêmes donne, decks et niveau, tes coups et ceux de l'IA jusque-là ; ensuite l'IA joue elle-même. Rend `null` s'il n'y
/// a plus de décision à toi. Le replay n'est pas touché ; les marques et conseils demandés ne sont pas repris.
pub(super) fn replay_from(k: &Json) -> Result<String, String> {
    let k = jint(k)?.max(0) as usize;
    with_w(|w| {
        let rp = w.rp.as_ref().ok_or("KeyError: 'rp'")?;
        let Some(&(j, mi, na)) = rp.points.iter().find(|p| p.0 >= k) else { return Ok("null".into()) };
        let mut rec = jo! {};
        for c in ["ver", "seed", "bf", "first", "obf", "mine", "opp", "names", "level", "lvs", "bfs", "whoFirst"] {
            if let Some(v) = rp.game.get(c) {
                rec.set(c, v.clone());
            }
        }
        let moves = rp.game.g("moves").arr()[..mi].iter().filter(|m| !matches!(m.arr().first().and_then(|x| x.str()), Some("hint" | "flag")));
        rec.set("moves", Json::Arr(moves.cloned().collect()));
        rec.set("ai", Json::Arr(AILOG.with(|l| l.borrow()[..na].to_vec())));
        Ok(jo! { "k" => j, "rec" => rec }.dumps(false))
    })
}

/// Libellé enregistré avec un coup = libellé du même coup dans la partie rejouée, dans l'une des deux langues (la partie
/// a pu être commencée dans l'autre). Sans libellé enregistré (vieille partie), rien à comparer.
fn meme_libelle(note: Option<&Json>, pareil: fn(&str, &str) -> bool, lab: impl Fn(&mut St) -> String) -> Result<bool, String> {
    let Some(note) = note.and_then(|x| x.str()).filter(|s| !s.is_empty()) else { return Ok(true) };
    with_w(|w| {
        if pareil(&lab(w), note) {
            return Ok(true);
        }
        let en = lang::en();
        lang::set_en(!en);
        let r = pareil(&lab(w), note);
        lang::set_en(en);
        Ok(r)
    })
}

/// `resume(game)` : remet sur la table une partie enregistrée non finie, au point exact où elle s'était arrêtée :
/// { meta, v, log, stack (longueurs du journal avant chacun de tes coups, pour « Reprendre »), lastai, aii }. Si l'IA
/// était en train de jouer, `v.busy` : la page appelle step() comme d'habitude. Si le rejeu s'écarte de la partie
/// enregistrée (moteur changé depuis) : { desync: n° de ta décision, why } et la table reste comme avant l'appel.
pub(super) fn reprendre(game_json: &Json) -> Result<String, String> {
    let game = load_state(game_json)?;
    if game.g("duel").truthy() || game.g("kind").str() == Some("duel") {
        return Err("ValueError: duel".into());
    }
    let avant = mettre_de_cote();
    let r = reprendre_inner(&game);
    if !matches!(&r, Ok(j) if j.get("desync").is_none()) {
        rendre(avant);
    }
    r.map(|j| j.dumps(false))
}

fn reprendre_inner(game: &Json) -> Result<Json, String> {
    let meta = recreer(game)?;
    let script = game.g("ai").arr().len();
    let moves: Vec<&Json> =
        game.g("moves").arr().iter().filter(|m| !matches!(m.arr().first().and_then(|x| x.str()), Some("hint" | "flag"))).collect();
    let mut log: Vec<Json> = vec![];
    let mut stack: Vec<usize> = vec![];
    let (mut lastai, mut aii) = (Json::Null, Json::Null);
    let mut n = 0usize;
    let ecart = |n: usize, why: String| Ok(jo! { "desync" => n, "why" => why });
    // comme la page : note le journal et le dernier coup de l'IA, puis avance jusqu'à ta décision. Après ton dernier
    // coup, l'IA ne va pas au-delà de ses coups enregistrés : sa réflexion se fait ensuite sur la table, sous tes yeux.
    let mut avance = |v: Json, log: &mut Vec<Json>, dernier: bool| -> Result<Json, String> {
        let mut v = v;
        aii = Json::Null; // la page efface la flèche du dernier coup de l'IA quand tu joues
        loop {
            log.extend(v.g("log").arr().iter().cloned());
            if v.g("ai").truthy() {
                lastai = v.g("ai").clone();
            }
            if v.g("aii").truthy() {
                aii = v.g("aii").clone();
            }
            if !v.g("busy").truthy() || (dernier && ailog_len() >= script) {
                return Ok(v);
            }
            v = parse(&step()?).unwrap();
        }
    };
    let mut v = match step().and_then(|s| avance(parse(&s).unwrap(), &mut log, moves.is_empty())) {
        Ok(v) => v,
        Err(e) => return ecart(0, e),
    };
    for (mi, mv) in moves.iter().enumerate() {
        let ma = mv.arr();
        let x = ma.get(1).cloned().unwrap_or(Json::Null);
        let dernier = mi + 1 == moves.len();
        while question_neuve(&v, mv) {
            v = match answer(&Json::Int(0)).and_then(|s| avance(parse(&s).unwrap(), &mut log, false)) {
                Ok(v) => v,
                Err(e) => return ecart(n, e),
            };
        }
        let r = match ma.first().and_then(|x| x.str()).unwrap_or("") {
            "undo" => {
                if W.with(|w| w.borrow().hist.is_empty()) {
                    return ecart(n, "rien à reprendre".into());
                }
                log.truncate(stack.pop().unwrap_or(log.len()));
                undo()
            }
            "act" => {
                n += 1;
                if let Some(i) = x.int() {
                    v = coups_d_avant(v, i, ma.get(2).and_then(|x| x.str()).filter(|l| !l.is_empty()));
                }
                let nopts = v.g("dec").g("options").arr().len() as i64;
                let Some(i) = x.int().filter(|i| v.g("dec").truthy() && (0..nopts).contains(i)) else {
                    return ecart(n, "coup impossible".into());
                };
                let ok = meme_libelle(ma.get(2), meme_coup, |w| {
                    let a = w.d.as_ref().unwrap().options.as_ref().unwrap()[i as usize].clone();
                    let g = w.g();
                    if a.list()[0].str() == "act" { act_label(g, &a) } else { describe(g, &a, 0, None) }
                })?;
                if !ok {
                    return ecart(n, "coup différent".into());
                }
                stack.push(log.len());
                act(&Json::Int(i))
            }
            "ans" => {
                n += 1;
                let ask = v.g("ask").clone();
                let no = ask.g("options").arr().len() as i64;
                let ids: Vec<i64> = match &x {
                    Json::Arr(l) => l.iter().map(|i| i.int().unwrap_or(-1)).collect(),
                    i => vec![i.int().unwrap_or(-1)],
                };
                if !ask.truthy() && question_fantome(&v, &moves[mi + 1..].iter().map(|m| (*m).clone()).collect::<Vec<_>>()) {
                    continue;
                }
                if !ask.truthy() || ids.iter().any(|i| !(0..no).contains(i)) {
                    return ecart(n, "réponse impossible".into());
                }
                let ok = meme_libelle(ma.get(2), |a, b| a == b, |w| {
                    let e = w.retry.as_ref().unwrap().1.clone();
                    let g = w.g();
                    let l: Vec<String> = ids.iter().map(|&i| alabel(g, &e, i as usize, &e.options[i as usize])).collect();
                    format!("{} : {}", e.kind, l.join(", "))
                })?;
                if !ok {
                    return ecart(n, "question différente".into());
                }
                answer(&Json::Str(x.dump()))
            }
            k => return ecart(n, format!("coup inconnu : {k}")),
        };
        v = match r.and_then(|s| avance(parse(&s).unwrap(), &mut log, dernier)) {
            Ok(v) => v,
            Err(e) => return ecart(n, e),
        };
    }
    v.set("log", Json::Arr(vec![]));
    Ok(jo! { "meta" => meta, "v" => v, "log" => Json::Arr(log), "stack" => stack, "lastai" => lastai, "aii" => aii, "n" => n })
}
