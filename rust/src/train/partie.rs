//! Boucle de la partie.
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ boucle de la partie
/// `_run(op)` : exécute op ; si l'humain doit répondre à une question en cours de résolution, tout est annulé
/// jusqu'à la réponse.
pub(super) fn run(w: &mut St, op: Op) -> Result<String, String> {
    let sv = save(w);
    let hus: Vec<usize> = {
        let g = w.g();
        (0..g.agents.0.len()).filter(|&i| human_of(&mut g.agents.0[i]).is_some()).collect()
    };
    for &i in &hus {
        human_of(&mut w.g().agents.0[i]).unwrap().k = 0;
    }
    w.g().tg.as_mut().unwrap().buf.clear();
    PENDING.with(|p| *p.borrow_mut() = None);
    exec_op(w, &op);
    let pend = PENDING.with(|p| p.borrow_mut().take());
    match pend {
        Some(Interrupt::Err(e)) => Err(e),
        Some(Interrupt::Need(mut e)) => {
            if std::env::var("RB_TRACE_TICK").is_ok() {
                eprintln!("NEED {} pid={}", e.kind, e.pid);
            }
            bac_seat(w, Some(&e));
            let shown = shown_now(w.g()); // main révélée pendant la résolution interrompue (Sabotage…)
            w.ask_shown = shown;
            e.seen = if e.pid == ME() { w.g().tg.as_ref().unwrap().ask_seen.clone() } else { None };
            if let Some(se) = &e.seen {
                w.seen_shown.insert(se.uids.clone()); // déjà montrées dans la question : pas une seconde fois après
            }
            let answers: Vec<(usize, Vec<Json>)> =
                hus.iter().map(|&i| (i, human_of(&mut w.g().agents.0[i]).unwrap().answers.clone())).collect();
            restore(w, &sv);
            for (i, a) in answers {
                // les réponses déjà données restent pour la reprise de op
                human_of(&mut w.g().agents.0[i]).unwrap().answers = a;
            }
            w.g().tg.as_mut().unwrap().buf.clear();
            let v = view(w, Some(&e));
            w.retry = Some((op, e));
            Ok(v)
        }
        None => {
            for &i in &hus {
                human_of(&mut w.g().agents.0[i]).unwrap().answers.clear();
            }
            w.retry = None;
            w.ask_shown = None;
            bac_seat(w, None);
            Ok(view(w, None))
        }
    }
}

pub(super) fn exec_op(w: &mut St, op: &Op) {
    match op {
        Op::Tick => tick(w),
        Op::Act(a) => {
            let a = a.clone();
            w.g().apply(&a);
            w.d = None;
        }
        Op::AskMay(key) => {
            let me = ME();
            if let Ok(v) = w.g().ask(me, "may", vec![Value::Bool(true), Value::Bool(false)], Map::new()) {
                let e = w.extra.entry(key.clone()).or_insert(Json::Arr(vec![]));
                e.arr_mut().push(val_json(&v));
            }
        }
    }
}

/// `_tick()`
pub(super) fn tick(w: &mut St) {
    let (me, ai, duel) = (ME(), AI(), DUEL());
    if w.d.is_none() {
        let d = w.g().advance(false);
        w.d = d;
        if let Some(d) = &w.d {
            if d.player == me || duel || bac_human(d.player) {
                // en duel : mêmes options chez les deux joueurs
                let mut d = d.clone();
                if expand(w.g(), &mut d).is_ok() {
                    w.d = Some(d);
                }
            }
        }
        return;
    }
    let d = w.d.clone().unwrap();
    let opts = d.options.clone().unwrap();
    if (d.player == me || duel || bac_human(d.player)) && opts.len() == 1 {
        // rien à choisir (seulement passer) : on passe pour l'humain
        w.g().apply(&opts[0]);
        w.d = None;
        return;
    }
    let ai = match bac() {
        Some(b) => if b[d.player] { Some(d.player) } else { None },
        None => (d.player == ai && !duel).then_some(ai),
    };
    if let Some(ai) = ai {
        let g = w.g();
        // Python garde l agent dans g.agents pendant sa décision (PolicyAgent.react_margin recopie g.agents) : une copie
        // tient sa place, comme agents::play_game
        let ph = g.agents.0[ai].clone_box();
        let mut agent = std::mem::replace(&mut g.agents.0[ai], ph);
        // L'IA réfléchit sur des copies de la partie, agents compris : l'humain y était interrogé pour un coup imaginé (« Utiliser cet
        // effet ? »), et le rejeu, où l'IA ne réfléchit plus, ne retrouvait pas la question (2026-12-28, `tests/rejeu_question.rs`). Le temps
        // de la réflexion, une politique répond à sa place.
        let humains: Vec<(usize, Box<dyn Agent>)> = (0..g.agents.0.len())
            .filter(|&i| i != ai && human_of(&mut g.agents.0[i]).is_some())
            .collect::<Vec<_>>()
            .into_iter()
            .map(|i| {
                let p = crate::ai::PolicyAgent { cfg: Default::default(), plan: None };
                (i, std::mem::replace(&mut g.agents.0[i], Box::new(p) as Box<dyn Agent>))
            })
            .collect();
        let r = agent.decide(g, &d);
        for (i, h) in humains {
            g.agents.0[i] = h;
        }
        g.agents.0[ai] = agent;
        let a = match r {
            Ok(a) => a,
            Err(_) => {
                if PENDING.with(|p| p.borrow().is_none()) {
                    PENDING.with(|p| *p.borrow_mut() = Some(Interrupt::Err("GameOver".into())));
                }
                return;
            }
        };
        if PENDING.with(|p| p.borrow().is_some()) {
            // l'humain a été interrogé pendant la réflexion de l'IA (copie de la partie avec ses agents, par exemple
            // PolicyAgent.react_margin) : en Python NeedChoice traverse decide, rien n'est noté ni joué
            return;
        }
        let idx = opts.iter().position(|o| *o == a).unwrap();
        let qui = (g.turn_no, ai);
        let mem = memoire(&mut g.agents.0[ai], qui);
        let n = AILOG.with(|l| {
            let mut l = l.borrow_mut();
            let mut e = vec!["d".into(), idx.into(), d.kind.into(), opts.len().into()];
            if !mem.is_null() {
                e.push(mem);
            }
            l.push(Json::Arr(e));
            if std::env::var("RB_TRACE_TICK").is_ok() {
                eprintln!("TICK d {idx} {} n={} len={}", d.kind, opts.len(), l.len());
            }
            l.len()
        });
        let k = a.list()[0].str().to_string();
        w.last_ai = if k != "pass" { Some(opp_describe(w.g(), &a, ai)) } else { None };
        if k != "pass" && opts.len() > 1 {
            // un vrai choix de l'IA : c'est lui que « Erreur de l'IA » marque
            let la = w.last_ai.clone();
            let tg = w.g().tg.as_mut().unwrap();
            tg.last_ai_step = Some(n - 1);
            tg.last_ai_label = la;
        }
        w.last_ai_info = if k != "pass" && k != "end" { Some(opp_info(w.g(), &a)) } else { None };
        w.g().apply(&a);
        w.d = None;
    }
}

pub(super) fn with_w<T>(f: impl FnOnce(&mut St) -> Result<T, String>) -> Result<T, String> {
    W.with(|w| {
        let mut w = w.borrow_mut();
        if w.g.is_none() {
            return Err("KeyError: 'g'".into());
        }
        f(&mut w)
    })
}

/// `step()` : avance d'un cran (une décision de l'IA au plus). La page rappelle step() tant que busy est vrai.
pub(super) fn step() -> Result<String, String> {
    with_w(|w| run(w, Op::Tick))
}

/// `act(i)`
pub(super) fn act(i: &Json) -> Result<String, String> {
    with_w(|w| {
        let Some(d) = w.d.clone() else { return Err("AttributeError: 'NoneType' object has no attribute 'options'".into()) };
        let opts = d.options.clone().unwrap();
        let a = opts[py_index(&Json::Int(jint(i)?), opts.len())?].clone();
        let (me, duel) = (ME(), DUEL());
        if duel && d.player != me {
            // coup de l'adversaire reçu : affiché comme les coups de l'IA
            let k = a.list()[0].str().to_string();
            w.last_ai = if k != "pass" { Some(opp_describe(w.g(), &a, d.player)) } else { None };
            w.last_ai_info = if k != "pass" && k != "end" { Some(opp_info(w.g(), &a)) } else { None };
        }
        let sv = save(w);
        w.hist.push(sv); // en duel aussi : la page n'autorise « Reprendre » que tant que le joueur garde la main
        let n = w.hist.len();
        if n > 40 {
            w.hist.drain(..n - 40);
        }
        if !duel || d.player == me {
            // coup du joueur : les cartes vues avant ne sont plus montrées
            w.g().tg.as_mut().unwrap().seen_log.clear();
            w.seen_shown.clear();
        }
        run(w, Op::Act(a))
    })
}

/// `answer(x)`
pub(super) fn answer(x: &Json) -> Result<String, String> {
    with_w(|w| {
        let Some((op, e)) = w.retry.clone() else { return Err("TypeError: cannot unpack non-iterable NoneType object".into()) };
        let v = match x {
            Json::Str(s) => parse(s).map_err(|e| format!("JSONDecodeError: {e}"))?,
            j => j.clone(),
        };
        let pid = e.pid;
        human_of(&mut w.g().agents.0[pid]).ok_or("AttributeError: answers")?.answers.push(v);
        run(w, op)
    })
}

/// `undo()` : reprend le dernier coup du joueur (état juste avant ce coup, y compris les réponses de l'IA qui ont
/// suivi).
pub(super) fn undo() -> Result<String, String> {
    with_w(|w| {
        if let Some(sv) = w.hist.pop() {
            restore(w, &sv);
            let me = ME();
            for p in 0..2 {
                if p == me || bac_human(p) {
                    if let Some(h) = human_of(&mut w.g().agents.0[p]) {
                        h.answers.clear();
                    }
                }
            }
            w.retry = None;
            if DUEL() {
                // la flèche du coup repris ne doit pas rester chez l'adversaire
                w.last_ai = None;
                w.last_ai_info = None;
            }
        }
        w.g().tg.as_mut().unwrap().buf.clear();
        bac_seat(w, None);
        Ok(view(w, None))
    })
}

/// `ai_script()` : journal de l'IA de la partie, avec la graine de la partie.
pub(super) fn ai_script() -> String {
    let seed = W.with(|w| w.borrow().seed);
    let log = AILOG.with(|l| l.borrow().clone());
    jo! { "seed" => seed, "ai" => Json::Arr(log) }.dumps(true)
}

/// `flag()` : dernier vrai choix de l'IA (celui que le joueur peut marquer comme une erreur).
pub(super) fn flag() -> String {
    let (step, label) = W.with(|w| {
        let w = w.borrow();
        match w.g.as_ref().and_then(|g| g.tg.as_ref()) {
            Some(t) => (t.last_ai_step, t.last_ai_label.clone()),
            None => (None, None),
        }
    });
    let n = AILOG.with(|l| l.borrow().len());
    jo! { "step" => step, "label" => label, "n" => n }.dumps(false)
}

/// `ai_replay(script)` : après new(), l'IA suit les coups enregistrés (ScriptAI) au lieu de les recalculer.
pub(super) fn ai_replay(w: &mut St, script: &Json) -> Result<(), String> {
    let sc = load_state(script)?;
    let ai = AI();
    let g = w.g();
    let inner = std::mem::replace(&mut g.agents.0[ai], Box::new(crate::game_events::FirstChoice));
    g.agents.0[ai] = Box::new(ScriptAI { ag: inner, script: sc.arr().to_vec(), capture: vec![] });
    CAUGHT.with(|c| c.borrow_mut().clear());
    Ok(())
}

/// `_opp_describe(g, a, pid)` : coup de l'adversaire tel que tu le vois : une carte cachée reste secrète (421, 811).
pub(super) fn opp_describe(g: &mut Game, a: &Value, pid: usize) -> String {
    let l = a.list();
    if l[0].str() == "hide" {
        let b = g.bfs[rp::bf_of(&l[2]).unwrap()].name.clone();
        return tr(format!("cache une carte à {b}"), format!("hides a card at {b}"));
    }
    describe(g, a, pid, Some(ME()))
}

/// `_opp_info(g, a)` : flèche du dernier coup adverse ; pour une carte cachée, ni son nom ni son identifiant.
pub(super) fn opp_info(_g: &mut Game, a: &Value) -> Json {
    let mut out = info(a, None);
    let k = a.list()[0].str();
    out.set("k", k);
    out.set("src", if k == "hide" { Json::Null } else { src(a) });
    out
}

/// `hint(n)` : ce que l'IA (plan de ta légende) jouerait ici : les meilleures options et l'écart de score.
pub(super) fn hint_w(w: &mut St, n: usize) -> Result<String, String> {
    let me = ME();
    let Some(d) = w.d.clone() else { return Ok("[]".into()) };
    let opts0 = d.options.clone().unwrap();
    if d.player != me || opts0.len() < 2 {
        return Ok("[]".into());
    }
    // Calcul sur une COPIE : la partie en cours n'est jamais remplacée.
    let (n0, i0) = get_counters();
    let mut g2 = deep(w.g());
    let d2 = d.clone();
    let c = if me == 1 && w.coach1.is_some() { w.coach1.as_mut().unwrap() } else { w.coach.as_mut().ok_or("conseil indisponible")? };
    let mut opts = opts0.clone();
    if opts.len() > c.max_cands {
        let mut o = vec![opts[0].clone()];
        o.extend(c.rng.sample(&opts[1..], c.max_cands - 1));
        opts = o;
    }
    PENDING.with(|p| *p.borrow_mut() = None);
    c.tplan = None; // la suite du conseil précédent n'est pas forcément celle que le joueur suit
    c.prepare_reaction(&g2, &d2);
    let r = c.pick(&mut g2, &d2, &opts);
    set_counters(n0, i0);
    if let Some(i) = PENDING.with(|p| p.borrow_mut().take()) {
        // la copie garde l'agent humain : une question pendant le calcul lève NeedChoice en Python (hint échoue)
        return Err(match i {
            Interrupt::Need(_) => "NeedChoice: ".into(),
            Interrupt::Err(e) => e,
        });
    }
    let (_best, best_v, mut scored) = r.map_err(|_| "GameOver".to_string())?;
    scored.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let g = w.g();
    let mut idx: BTreeMap<String, usize> = BTreeMap::new();
    for (i, a) in opts0.iter().enumerate() {
        idx.insert(crate::actions::py_repr(g, a), i);
    }
    let mut out = vec![];
    for (v, a) in scored.iter().take(n) {
        let gap = v - best_v;
        let i = idx.get(&crate::actions::py_repr(g, a)).copied();
        out.push(jo! {
            "i" => i, "label" => describe(g, a, me, None),
            // perdu dans tous les mondes : `PERDU` (± 0,25) pour une suite de tour, -10 000 par monde ailleurs
            "gap" => if *v < -5000.0 || (d.kind == "main" && *v <= crate::ai::replique::PERDU + 1.0) { Json::from(tr("perd la partie", "loses the game")) } else { Json::Float(round1(gap)) },
        });
    }
    Ok(Json::Arr(out).dumps(false))
}

/// `round(x, 1)` de Python (arrondi correct de la valeur décimale exacte)
pub fn round1(x: f64) -> f64 {
    format!("{x:.1}").parse().unwrap()
}

pub(super) fn hint(n: &Json) -> Result<String, String> {
    let n = if n.is_null() { 4 } else { jint(n)? as usize };
    with_w(|w| hint_w(w, n))
}

pub(super) fn cards() -> Result<String, String> {
    with_w(|w| {
        let mut names: BTreeSet<String> = BTreeSet::new();
        for d in &w.decks {
            names.extend(d.main.iter().cloned());
            names.insert(d.legend.clone());
            if let Some(c) = &d.champion {
                names.insert(c.clone());
            }
            names.insert(d.battlefield.clone());
            names.extend(d.battlefields.iter().cloned());
        }
        for (n, sp) in specs() {
            if sp.super_ == "Token" {
                names.insert(n.clone());
            }
        }
        for n in ["Mech", "Reflection", "Gold"] {
            names.insert(n.into());
        }
        Ok(rp::card_db(names.iter().filter(|n| !n.is_empty()).map(|n| n.as_str())).dumps(false))
    })
}
