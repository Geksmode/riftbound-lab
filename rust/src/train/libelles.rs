//! Libellés et vue de la partie envoyée à la page.
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ libellés
/// `_olabel(g, o)` : o désigne un objet de `src` (la partie de la question, ou g lui-même quand `same`).
pub(super) fn olabel(g: &Game, src: &Game, same: bool, o: &Value) -> String {
    let me = ME();
    match o {
        Value::None => tr("aucun", "none"),
        Value::Bool(true) => tr("oui", "yes"),
        Value::Bool(false) => tr("non", "no"),
        Value::Obj(x) => {
            let ob = src.o(*x);
            let on = g.obj(ob.uid).is_some();
            let wh = match ob.loc {
                None => String::new(),
                Some(l) if on => {
                    " (".to_string()
                        + &match l {
                            Loc::Bf(i) => g.bfs[i].name.clone(),
                            Loc::Base => "base".into(),
                        }
                        + ")"
                }
                Some(_) => String::new(),
            };
            let mine = if ob.ctrl == me { String::new() } else { tr(" adverse", " (enemy)") };
            let name = if on {
                if same {
                    g.label(*x)
                } else {
                    src.cname(*x).to_string() // dup_no : l'objet de la partie abandonnée n'est pas sur ce plateau
                }
            } else {
                src.cname(*x).to_string()
            };
            format!("{name}{mine}{wh}")
        }
        Value::Rune(r) => format!("rune {}", src.r(*r).domain),
        Value::Opt(x) => x.label.clone(),
        Value::Loc(Loc::Bf(i)) if *i < g.bfs.len() => g.bfs[*i].name.clone(),
        Value::Int(i) if *i >= 0 && (*i as usize) < g.bfs.len() => g.bfs[*i as usize].name.clone(),
        Value::Loc(Loc::Base) => tr("la base", "base"),
        Value::Str(s) if &**s == "base" => tr("la base", "base"),
        Value::Int(i) => match g.obj(*i as u32) {
            Some(u) => olabel(g, g, true, &Value::Obj(u)),
            None => i.to_string(),
        },
        Value::Map(mp) => crate::cards_helpers::choice_label(g, mp),
        Value::List(l) | Value::Tuple(l) => {
            if l.is_empty() {
                tr("aucun", "none")
            } else {
                l.iter().map(|x| olabel(g, src, same, x)).collect::<Vec<_>>().join(" + ")
            }
        }
        Value::Str(s) => word(s),
        v => short(&crate::actions::py_str(src, v)),
    }
}

pub(super) fn word(o: &str) -> String {
    let (fr, en) = match o {
        "top" => ("sur le dessus du deck", "on top of the deck"),
        "bottom" => ("sous le deck", "at the bottom of the deck"),
        "draw" => ("piocher", "draw"),
        "discard" => ("défausser", "discard"),
        "cards" => ("des cartes", "cards"),
        "runes" => ("des runes", "runes"),
        "buff" => ("renforcer (buff)", "buff"),
        "ready" => ("préparer", "ready"),
        "exhaust" => ("épuiser", "exhaust"),
        "channel" => ("canaliser 1 rune", "channel 1 rune"),
        _ => return o.to_string(),
    };
    if lang::en() {
        en.to_string()
    } else {
        fr.to_string()
    }
}

/// `_alabel(g, ask, o)` : libellé d'une option selon la question. None : l'exception de Python (repli sur
/// `_olabel`).
pub(super) fn alabel_try(g: &Game, ask: &Need, i: usize, o: &Value) -> Option<String> {
    let src = &*ask.ag;
    let me = ME();
    let k = ask.kind.as_str();
    if k == "predict_recycle" {
        return Some(if o.truthy() {
            tr("la recycler (sous le deck)", "recycle it (bottom of the deck)")
        } else {
            tr("la garder sur le dessus", "keep it on top")
        });
    }
    if k == "pay_gold" || k == "pay_rune" {
        let pl = ask.ctx.get("plans")?.list().get(i)?.map().clone();
        let kg = pl.g("gold").int();
        let ru = match o {
            Value::Tuple(t) => Some(t[1].int() as u32),
            _ => None,
        };
        let mut rr: Vec<crate::game::R> = pl.g("recycle").list().iter().map(|r| r.rune()).collect();
        rr.sort_by(|a, b| {
            let (ra, rb) = (src.r(*a), src.r(*b));
            (Some(ra.uid) != ru, &ra.domain).cmp(&(Some(rb.uid) != ru, &rb.domain))
        });
        if let Some(ru) = ru {
            // une rune touchée : on la nomme
            let r = src.r(*rr.iter().find(|x| src.r(**x).uid == ru)?);
            let (fr, en) = if r.exhausted { ("épuisée", "exhausted") } else { ("prête", "ready") };
            return Some(tr(format!("recycler la rune {} {fr}", r.domain), format!("recycle the {en} {} rune", r.domain)));
        }
        let rs: Vec<&str> = rr.iter().map(|r| src.r(*r).domain.as_str()).collect();
        let rs = rs.join(", ");
        let gold = if kg != 0 { tr(format!("utiliser {kg} Gold"), format!("use {kg} Gold")) } else { String::new() };
        let rec = if !rr.is_empty() {
            tr(format!("recycler {} rune(s) ({rs})", rr.len()), format!("recycle {} rune(s) ({rs})", rr.len()))
        } else {
            String::new()
        };
        return Some([gold, rec].into_iter().filter(|x| !x.is_empty()).collect::<Vec<_>>().join(" + "));
    }
    if k == "tank_ou_backline" {
        return Some(if o.truthy() { tr("en premier (Tank)", "first (Tank)") } else { tr("en dernier (Backline)", "last (Backline)") });
    }
    if let (true, Value::Item(it)) = (k == "trigger_order", o) {
        return Some(short(&src.it(*it).name));
    }
    if k == "damage_pick" {
        let ob = src.o(o.opt_obj()?);
        let need = match ask.ctx.get("need") {
            Some(Value::Map(m)) => match m.get(&ob.uid.to_string()) {
                Some(v) => crate::actions::py_str(src, v),
                None => "?".into(),
            },
            _ => "?".into(),
        };
        let l = olabel(g, src, false, o);
        return Some(tr(format!("{l} (mortel : {need} dégâts)"), format!("{l} (lethal: {need} damage)")));
    }
    if (k == "burn_player" || k == "choose_player") && matches!(o, Value::Int(_)) {
        return Some(if o.int() as usize == me { tr("toi", "you") } else { tr("l'adversaire", "the opponent") });
    }
    if k == "bullet_time_x" {
        return Some(format!("X = {}", crate::actions::py_str(src, o)));
    }
    if k == "ava_play" {
        let pl = ask.ctx.get("plays")?.list().get(usize::try_from(o.opt_int()?).ok()?)?.clone();
        let p = pl.list();
        return Some(format!("{} ({})", src.cname(p[0].opt_obj()?), olabel(g, src, false, &p[1])));
    }
    if k == "entourage" {
        let p = o.list();
        let a = p.get(1)?.opt_str()?;
        if let Value::Tuple(r) = p.first()? {
            // légende ajoutée par Neeko : (uid, oid)
            let l = src.legend_by_uid(r.first()?.int() as u32)?;
            let mine = src.o(l).owner == me;
            let n = src.cname(l);
            let suffix = if mine { String::new() } else { tr(" (adverse)", " (opponent's)") };
            return Some(format!("{} {n}{suffix}", word(a)));
        }
        let q = p.first()?.opt_int()?;
        return Some(format!(
            "{} {}",
            word(a),
            if q as usize == me { tr("ta légende", "your legend") } else { tr("la légende adverse", "the opponent's legend") }
        ));
    }
    if k == "split_damage" {
        if !o.truthy() {
            return Some(tr("aucune cible", "no target"));
        }
        let l = o.list();
        if l.iter().all(|x| matches!(x, Value::Int(_) | Value::Bool(_))) {
            return Some(l.iter().map(|x| x.int().to_string()).collect::<Vec<_>>().join(" + ") + &tr(" dégâts", " damage"));
        }
        let mut parts = vec![];
        for x in l {
            let p = x.list();
            let (u, n) = (p.first()?, p.get(1)?);
            let n = crate::actions::py_str(src, n);
            let ul = olabel(g, src, false, u);
            parts.push(tr(format!("{n} à {ul}"), format!("{n} to {ul}")));
        }
        return Some(parts.join(", "));
    }
    if (k == "mf_ready" || k == "ready_pick") && matches!(o, Value::Tuple(_)) {
        if o.list().first()?.opt_str() == Some("xlegend") {
            // légende ajoutée par Neeko : (uid, oid)
            let l = src.legend_by_uid(o.list().get(1)?.list().first()?.int() as u32)?;
            return Some(src.cname(l).to_string());
        }
        return Some(olabel(g, src, false, o.list().get(1)?));
    }
    if k == "bard_move" {
        let p = o.list();
        let (bf, grp) = (p.first()?, p.get(1)?);
        let us: Vec<String> = grp.list().iter().map(|u| olabel(g, src, false, u)).collect();
        let us = if us.is_empty() { tr("aucune unité", "no unit") } else { us.join(" + ") };
        let b = olabel(g, src, false, bf);
        return Some(tr(format!("vers {b} : "), format!("to {b}: ")) + &us);
    }
    if (k == "move_enemy" || k == "profiteer") && matches!(o, Value::Tuple(_)) {
        let p = o.list();
        return Some(format!("{} → {}", olabel(g, src, false, p.first()?), olabel(g, src, false, p.get(1)?)));
    }
    if let Value::Tuple(p) = o {
        if p.len() == 2 {
            if let (Value::Obj(c), Value::Map(_)) = (&p[0], &p[1]) {
                return Some(format!("{} ({})", src.cname(*c), olabel(g, src, false, &p[1])));
            }
        }
    }
    None
}

pub(super) fn alabel(g: &Game, ask: &Need, i: usize, o: &Value) -> String {
    alabel_try(g, ask, i, o).unwrap_or_else(|| olabel(g, &ask.ag, false, o))
}

/// `ASKS`
pub(super) fn asks(kind: &str) -> Option<&'static str> {
    Some(match kind {
        "mulligan" => "Mulligan : choisis jusqu'à 2 cartes à remettre",
        "may" => "Utiliser cet effet optionnel ?",
        "play_location" => "Où poser l'unité ?",
        "equip_target" => "Équiper quelle unité ?",
        "discard" => "Défausser quelle carte ?",
        "copy_target" => "Copier quelle unité ?",
        "sacrifice" => "Sacrifier quelle unité ?",
        "recycle_rune" => "Recycler quelle rune ?",
        "pay_gold" => "Payer la puissance : avec un Gold ou en recyclant une rune ?",
        "pay_rune" => "Payer la puissance : quelle rune recycler ?",
        "hook_pick" => "Baited Hook : quelle unité prendre ?",
        "zhonya_save" => "Zhonya : sauver quelle unité ?",
        "star_spring" => "Star Spring : quelle unité ?",
        "dusk_kill" => "Détruire quelle unité ?",
        "herald_pick" => "Quelle unité ?",
        "herald_dk_pick" => "Quelle carte ?",
        "mixologist_pick" => "Quelle unité ?",
        "ashe_pick" => "Quelle carte ?",
        "target" => "Cible :",
        "damage_order" => "Ordre des dégâts :",
        "damage_pick" => "Combat : quelle unité reçoit d'abord ses dégâts mortels ?",
        "trigger_order" => "Tes effets se déclenchent ensemble : lequel se résout en premier ?",
        "combat_pick" => "Quel battlefield se joue d'abord ?",
        "tank_ou_backline" => "Unité avec Tank et Backline : quand reçoit-elle ses dégâts ?",
        _ => return None,
    })
}

/// `_src(g, a)`
pub(super) fn src(a: &Value) -> Json {
    let l = a.list();
    match l[0].str() {
        "play" | "hide" => val_json(&l[1]),
        "act" => match &l[1] {
            // légende ajoutée par Neeko : son uid (la page la dessine avec cet uid, `xleg`)
            Value::Tuple(t) | Value::List(t) if t.len() > 2 => val_json(&t[2]),
            Value::Tuple(_) | Value::List(_) => "legend".into(),
            v => val_json(v),
        },
        "move" => val_json(&l[1].list()[0]),
        _ => Json::Null,
    }
}

/// Valeur simple du moteur en JSON (uids, emplacements : entier ou « base », textes).
pub(super) fn val_json(v: &Value) -> Json {
    match v {
        Value::None => Json::Null,
        Value::Bool(b) => Json::Bool(*b),
        Value::Int(i) => Json::Int(*i),
        Value::Float(f) => Json::Float(*f),
        Value::Str(s) => Json::Str(s.to_string()),
        Value::Loc(Loc::Base) => "base".into(),
        Value::Loc(Loc::Bf(i)) => (*i).into(),
        Value::List(l) | Value::Tuple(l) => Json::Arr(l.iter().map(val_json).collect()),
        Value::Map(m) => Json::Obj(m.0.iter().map(|(k, x)| (k.to_string(), val_json(x))).collect()),
        _ => Json::Null,
    }
}

pub(super) fn seq(v: &Value) -> Vec<Value> {
    match v {
        Value::List(l) | Value::Tuple(l) => l.clone(),
        Value::None => vec![],
        v => vec![v.clone()],
    }
}

/// `_info(a, g)` : données structurées d'une action pour le glisser-déposer et les flèches.
pub(super) fn info(a: &Value, g: Option<&mut Game>) -> Json {
    let l = a.list();
    let k = l[0].str();
    let me = ME();
    match k {
        "play" => {
            let ch = l[3].map().clone();
            // [Repeat] (820) : nombre de répétitions payées et leurs cibles, quelle que soit la façon dont la carte les code
            let reps = seq(&ch.g("reps"));
            let nrep = (if ch.g("rep").truthy() || ch.g("rep2").truthy() || ch.g("sq").truthy() { 1 } else { 0 })
                + reps.len()
                + seq(&ch.g("rc")).len();
            let mut t2 = seq(&ch.g("tg2"));
            for r in &reps {
                t2.extend(seq(&r.map().g("tg")));
            }
            // `bfc` : le coup choisit un battlefield (clé `bf` : Resonating Strike, « Choose a battlefield you control and
            // a unit you control at a different location. ») ; la table le montre dans `loc` comme une zone à choisir.
            let bfc = ch.get("loc").is_none() && ch.g("dest").is_none() && crate::replay::bf_of(&ch.g("bf")).is_some();
            let loc = match ch.get("loc") {
                Some(v) => v.clone(),
                None if bfc => ch.g("bf"),
                None => ch.g("dest"),
            };
            // `dst` : `loc` est la destination d'une cible (Charm : « Move an enemy unit. »), pas la zone où la carte se joue
            let dst = ch.get("loc").is_none() && !ch.g("dest").is_none();
            let mut out = jo! {
                "t1" => Json::Arr(seq(&ch.g("tg")).iter().map(val_json).collect()),
                "t2" => Json::Arr(t2.iter().map(val_json).collect()),
                "loc" => val_json(&loc), "mover" => val_json(&ch.g("mover")), "acc" => ch.g("acc").truthy(),
                "rep" => nrep, "from_" => val_json(&l[2]),
            };
            if dst {
                out.set("dst", true);
            }
            if bfc {
                out.set("bfc", true);
            }
            if let Some(g) = g {
                if nrep > 0 && !t2.is_empty() {
                    let ns: Vec<String> = t2.iter().filter(|u| matches!(u, Value::Int(_))).map(|u| tname(g, u, me, None)).collect();
                    out.set("t2n", ns.join(&tr(" et ", " and ")));
                }
                if nrep > 0 {
                    if let Some(c) = find(g, me, l[1].opt_int().unwrap_or(-1) as u32) {
                        let ri = crate::actions::repeat_instances(g, me, c).map(|v| v.len()).unwrap_or(0);
                        let has = g.impl_o(c).is_some_and(|im| im.repeat.truthy());
                        if ri + has as usize >= 2 {
                            // plusieurs [Repeat] possibles : la table montre le coût total de chaque façon de répéter
                            if let Ok((e, reqs)) = crate::actions::total_cost(g, me, c, &ch, l[2].str()) {
                                out.set("repc", cost_txt(e, &reqs));
                            }
                        }
                    }
                }
                out.set("xc", crate::cards_helpers::play_cost_parts(g, &ch).join(", "));
                // ce qui distingue ce coup d'un autre de la même carte (unité épuisée, mode, carte de la défausse…)
                let mut sans = ch.clone();
                for k in ["acc", "rep", "rep2", "sq", "reps", "flow"] {
                    sans.remove(k); // la page les montre déjà
                }
                let v = crate::replay::variante(g, &sans).join(", ");
                if !v.is_empty() {
                    out.set("var", v);
                }
                if !ch.g("show").is_none() {
                    // [Show Off] (832) : l'objet montré
                    if let Ok(Value::Map(sh)) = crate::actions::shown_info(g, me, ch.g("show").int() as u32) {
                        out.set("show", val_json(&sh.g("uid")));
                        out.set("showN", val_json(&sh.g("name")));
                        out.set("showW", val_json(&sh.g("where")));
                    }
                }
            }
            out
        }
        "act" => {
            let ch = match l.get(3) {
                Some(Value::Map(m)) => m.clone(),
                _ => Map::new(),
            };
            let bfc = ch.g("dest").is_none() && crate::replay::bf_of(&ch.g("bf")).is_some();
            jo! {
                "t1" => Json::Arr(seq(&ch.g("tg")).iter().map(val_json).collect()),
                "loc" => val_json(&if bfc { ch.g("bf") } else { ch.g("dest") }),
                "exh" => val_json(&ch.g("exh")), "dst" => !ch.g("dest").is_none(), "bfc" => bfc,
            }
        }
        "hide" | "move" => jo! { "loc" => val_json(&l[2]) },
        _ => jo! {},
    }
}

/// Un coup possible tel que la page le reçoit : indice, sorte, source, texte, cibles et destination (`info`).
pub(super) fn option_json(g: &mut Game, a: &Value, i: usize, me: usize) -> Json {
    let l = a.list();
    let k = l[0].str();
    let label = if k == "act" { act_label(g, a) } else { describe(g, a, me, None) };
    let mut o = jo! {
        "i" => i, "k" => k, "src" => src(a),
        "us" => if k == "move" { val_json(&l[1]) } else { Json::Null }, "label" => label,
    };
    if let Json::Obj(kv) = info(a, Some(g)) {
        for (kk, vv) in kv {
            o.set(&kk, vv);
        }
    }
    o
}

/// `_cost_txt(e, reqs)`
pub(super) fn cost_txt(e: i64, reqs: &[crate::game_costs::Req]) -> String {
    let mut parts = if e != 0 { vec![tr(format!("{e} énergie"), format!("{e} energy"))] } else { vec![] };
    let any = crate::game_costs::any_req();
    let mut cnt: Vec<(String, i64)> = vec![];
    for r in reqs {
        let k = if *r == any {
            tr("rune au choix", "rune of any type")
        } else {
            r.iter().cloned().collect::<Vec<_>>().join(&tr(" ou ", " or "))
        };
        match cnt.iter_mut().find(|x| x.0 == k) {
            Some(x) => x.1 += 1,
            None => cnt.push((k, 1)),
        }
    }
    parts.extend(cnt.into_iter().map(|(k, n)| format!("{n} {k}")));
    if parts.is_empty() {
        tr("gratuit", "free")
    } else {
        parts.join(" + ")
    }
}

/// `_act_label(g, a)` : nom et coût d'une capacité activée.
pub(super) fn act_label(g: &mut Game, a: &Value) -> String {
    let me = ME();
    let l = a.list();
    let ch = match l.get(3) {
        Some(Value::Map(m)) => m.clone(),
        _ => Map::new(),
    };
    let (obj, name, im) = match &l[1] {
        Value::Tuple(t) | Value::List(t) => {
            let p = t[1].int() as usize;
            // ('legend', pid) : Champion Legend ; ('legend', pid, uid) : légende ajoutée (Neeko)
            let lo = match t.get(2) {
                Some(u) => g.legend_by_uid(u.int() as u32).unwrap_or(g.p[p].legend),
                None => g.p[p].legend,
            };
            let n = g.cname(lo).to_string();
            (Some(lo), n.clone(), impl_of(&n))
        }
        v => {
            let o = v.opt_int().and_then(|u| g.obj(u as u32));
            let n = o.map(|o| g.cname(o).to_string()).unwrap_or_else(|| "?".into());
            (o, n, o.and_then(|o| g.impl_o(o)))
        }
    };
    let r = (|| -> Option<String> {
        let im = im?;
        let obj = obj?;
        let ab = im.abilities.get(l[2].opt_int()? as usize)?.clone();
        let c = ab.g("cost").call(g, &[me.into(), obj.into(), ch.clone().into()]).ok()?;
        let (e, reqs) = crate::actions::cost_of(&c);
        let mut extra = String::new();
        // Coût choisi (« en épuisant X »…) avant la cible : la table regroupe les variantes par libellé sans la cible
        let mut keys: Vec<&str> = ch.keys().collect();
        keys.sort();
        for k in keys {
            if let Some((fr, en)) = crate::cards_helpers::CHOICE_UIDS.iter().find(|x| x.0 == k).map(|x| (x.1, x.2)) {
                let v = ch.g(k);
                if !v.is_none() {
                    let vs = seq(&v);
                    if !vs.is_empty() {
                        let ns: Vec<String> = vs.iter().map(|x| crate::cards_helpers::uid_name(g, x)).collect();
                        extra += &format!(", {} {}", tr(fr, en), ns.join(", "));
                    }
                }
            }
        }
        if ch.g("tg").truthy() {
            let ns: Vec<String> = ch.g("tg").list().iter().map(|u| tname(g, u, me, None)).collect();
            extra += &(tr(", cible ", ", target ") + &ns.join(&tr(" et ", " and ")));
        }
        let mut exh = if ab.g("exhaust").truthy() { tr(", épuise", ", exhausts") } else { String::new() };
        // Akali au tour adverse : l'unité est seulement choisie (« If it's your turn, move… »)
        if name == "Akali, Rogue Assassin" && ab.g("name").str() == "Retreat" && g.tp != me {
            exh += &tr(", choisit sans déplacer", ", chooses without moving");
        }
        let an = crate::actions::py_str(g, &ab.g("name"));
        Some(format!("{an}{}{name} ({}{exh}{extra})", tr(" : ", ": "), cost_txt(e, &reqs)))
    })();
    match r {
        Some(s) => s,
        None => describe(g, a, me, None),
    }
}

/// `_ask_uid(g, o)` : objet d'un choix cliquable sur la table : unité ou équipement en jeu, ou carte de ta main.
pub(super) fn ask_uid(g: &Game, src: &Game, o: &Value) -> Json {
    let me = ME();
    let uid = match o {
        Value::Obj(x) => src.o(*x).uid,
        Value::Rune(r) => {
            let u = src.r(*r).uid;
            if g.p[me].runes.iter().any(|&x| g.r(x).uid == u) {
                return u.into(); // une de tes runes : on la touche sur le plateau
            }
            u
        }
        _ => return Json::Null,
    };
    // La question vient d'une copie de l'état (rejouée ensuite) : on compare par uid, pas par identité.
    if g.obj(uid).is_some() || g.p[me].hand.iter().any(|&c| g.o(c).uid == uid) {
        return uid.into();
    }
    Json::Null
}

/// Questions dont les options entières ne sont pas des battlefields.
pub(super) const NOT_LOC: [&str; 6] = ["pay_gold", "pay_rune", "bullet_time_x", "burn_player", "choose_player", "ava_play"];

/// `_pay_gold_uids(g, ask)` : l'option ("r", uid) se répond en touchant cette rune, l'option k en touchant le k-ième
/// Gold prêt.
pub(super) fn pay_gold_uids(g: &Game, ask: &Need) -> Vec<Json> {
    let golds = g.golds(ask.pid);
    let mine: BTreeSet<u32> = g.p[ask.pid].runes.iter().map(|&r| g.r(r).uid).collect();
    let mut out = vec![];
    for o in &ask.options {
        match o {
            Value::Tuple(t) => {
                let u = t[1].int() as u32;
                out.push(if mine.contains(&u) { u.into() } else { Json::Null });
            }
            v => {
                let k = v.int();
                out.push(if 0 < k && k as usize <= golds.len() { g.o(golds[k as usize - 1]).uid.into() } else { Json::Null });
            }
        }
    }
    if ask.pid == ME() {
        out
    } else {
        vec![Json::Null; out.len()]
    }
}

/// `_ask_play(g, ask, o)` : option « jouer telle carte avec tel choix » : {n, u, tg} ou None.
pub(super) fn ask_play(ask: &Need, o: &Value) -> Json {
    let src = &*ask.ag;
    let mut o = o.clone();
    if ask.kind == "ava_play" {
        if let Value::Int(i) = o {
            match ask.ctx.get("plays").and_then(|p| p.list().get(i as usize).cloned()) {
                Some(x) => o = x,
                None => return Json::Null,
            }
        }
    }
    if let Value::Tuple(p) = &o {
        if p.len() == 2 {
            if let (Value::Obj(c), Value::Map(ch)) = (&p[0], &p[1]) {
                let tg: Vec<Json> = seq(&ch.g("tg")).iter().filter(|u| matches!(u, Value::Int(_))).map(val_json).collect();
                return jo! { "n" => src.cname(*c), "u" => src.o(*c).uid, "tg" => Json::Arr(tg) };
            }
        }
    }
    Json::Null
}

/// `_ask_multi(g, ask)` : question « jusqu'à N unités » : pour chaque option, la liste de ses uid.
pub(super) fn ask_multi(g: &Game, ask: &Need) -> Json {
    if NOT_LOC.contains(&ask.kind.as_str()) || ask.pid != ME() {
        return Json::Null;
    }
    let mut out = vec![];
    for o in &ask.options {
        let Value::Opt(x) = o else { return Json::Null };
        let Value::Tuple(v) = &x.value else { return Json::Null };
        if !v.iter().all(|u| matches!(u, Value::Int(i) if g.obj(*i as u32).is_some())) {
            return Json::Null;
        }
        out.push(Json::Arr(v.iter().map(val_json).collect()));
    }
    if out.iter().any(|x| x.truthy()) {
        Json::Arr(out)
    } else {
        Json::Null
    }
}

/// `_ask_src(g, ask)`
pub(super) fn ask_src(g: &Game, ask: &Need) -> Json {
    let src = &*ask.ag;
    if let Some(Value::Item(it)) = ask.ctx.get("item") {
        if let Some(s) = src.it(*it).src {
            if g.obj(s).is_some() {
                return s.into();
            }
        }
    }
    match ask.ctx.get("card") {
        Some(Value::Obj(c)) => src.o(*c).uid.into(),
        Some(Value::Rune(r)) => src.r(*r).uid.into(),
        _ => Json::Null,
    }
}

/// `_src_name(n)` : nom de carte de l'effet en cours : « Baited Hook: Hook » (capacité) → « Baited Hook ».
pub(super) fn src_name(n: &str) -> Option<String> {
    let mut n = n.to_string();
    if !n.is_empty() && !specs().contains_key(&n) {
        if let Some((a, _)) = n.rsplit_once(": ") {
            if specs().contains_key(a) {
                n = a.to_string();
            }
        }
    }
    let s = short(&n);
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

/// `_opt_card_uid(o)`
pub(super) fn opt_card_uid(src: &Game, o: &Value) -> Option<u32> {
    match o {
        Value::Obj(x) => Some(src.o(*x).uid),
        _ => None,
    }
}

/// `_seen_title(se)` : légende des cartes vues : qui les voit, d'où, par quel effet.
pub(super) fn seen_title(se: &Seen) -> String {
    let me = ME();
    let src = se.src.as_ref().map(|s| format!("{s} : ")).unwrap_or_default();
    let n = se.names.len();
    if se.ev == "look" {
        let whose = if se.owner == me { tr("ton deck", "your deck") } else { tr("le deck adverse", "the opponent's deck") };
        return src
            + &tr(
                format!("tu regardes {} du dessus de {whose}", if n == 1 { "la carte".to_string() } else { format!("les {n} cartes") }),
                format!("you look at the top {} of {whose}", if n == 1 { "card".to_string() } else { format!("{n} cards") }),
            );
    }
    let ai = &rp::names()[AI()];
    let who = if se.pid == me { tr("Tu révèles", "You reveal") } else { tr(format!("{ai} révèle"), format!("{ai} reveals")) };
    let whose = if se.owner == me {
        tr("ton deck", "your deck")
    } else if se.pid == se.owner {
        tr("son deck", "their deck")
    } else {
        tr("le deck adverse", "the opponent's deck")
    };
    src + &tr(
        format!("{who} {} du dessus de {whose}", if n == 1 { "la carte".to_string() } else { format!("{n} cartes") }),
        format!("{who} the top {} of {whose}", if n == 1 { "card".to_string() } else { format!("{n} cards") }),
    )
}

/// `_ask_title(g, ask)` : titre de la question, précédé du nom de la carte qui demande quand il n'y figure pas déjà.
pub(super) fn ask_title(g: &Game, ask: &Need) -> String {
    let src = &*ask.ag;
    if ask.kind == "predict_recycle" {
        let cn = match ask.ctx.get("card") {
            Some(Value::Obj(c)) => src.cname(*c).to_string(),
            _ => "?".into(),
        };
        let n = ask.ctx.get("n").map(|v| v.int()).unwrap_or(1);
        let i = ask.ctx.get("i").map(|v| v.int()).unwrap_or(0);
        let (cf, ce) = if n > 1 { (format!(" (carte {}/{n})", i + 1), format!(" (card {}/{n})", i + 1)) } else { (String::new(), String::new()) };
        return tr(
            format!("Predict : dessus de ton deck{cf} : {cn}. La recycler sous le deck, ou la garder ? (règle 436)"),
            format!("Predict: top of your deck{ce}: {cn}. Recycle it to the bottom of the deck, or keep it? (rule 436)"),
        );
    }
    if ask.kind == "predict_top" {
        return tr(
            "Predict : quelle carte remettre sur le dessus ? (la première choisie sera piochée en premier)",
            "Predict: which card do you put back on top? (the first one chosen will be drawn first)",
        );
    }
    if ask.kind == "damage_pick" {
        let left = crate::actions::py_str(src, &ask.ctx.g("left"));
        return tr(
            format!("Combat : il te reste {left} dégâts à assigner. Quelle unité reçoit d'abord ses dégâts mortels ? (règle 465.2.c : mortel en entier avant la suivante, l'excédent va à la dernière)"),
            format!("Combat: you have {left} damage left to assign. Which unit receives its lethal damage first? (rule 465.2.c: lethal in full before the next one, the excess goes to the last one)"),
        );
    }
    let mut t = asks(&ask.kind).map(|s| s.to_string()).or_else(|| registry().ask_text.get(&ask.kind).cloned());
    if let Some(x) = &t {
        t = Some(lang::ask_title(&ask.kind, x));
    }
    let mut nm = match ask.ctx.get("item") {
        Some(Value::Item(it)) => src.it(*it).name.clone(),
        _ => String::new(),
    };
    if nm.is_empty() {
        if let Json::Int(u) = ask_src(g, ask) {
            if let Some(o) = g.obj(u as u32) {
                nm = g.cname(o).to_string();
            }
        }
    }
    let t = t.unwrap_or_else(|| tr("Choisis une option :", "Choose an option:"));
    if !nm.is_empty() && !t.contains(&short(&nm)) && ask.kind != "mulligan" {
        return format!("{} — {t}", short(&nm));
    }
    t
}

/// `_shown_now(g)` : main révélée telle qu'elle est maintenant : {pid, cards: [[uid, nom, révélée?]...]}.
pub(super) fn shown_now(g: &Game) -> Option<Json> {
    let sh = g.shown_hand.as_ref()?;
    let pid = sh.g("pid").int() as usize;
    let uids: Vec<i64> = sh.g("uids").list().iter().map(|u| u.int()).collect();
    let cards: Vec<Json> = g.p[pid]
        .hand
        .iter()
        .map(|&c| {
            let u = g.o(c).uid;
            Json::Arr(vec![u.into(), g.cname(c).into(), uids.contains(&(u as i64)).into()])
        })
        .collect();
    Some(jo! { "pid" => pid, "cards" => Json::Arr(cards) })
}

/// `_view(ask)` : ce que la page affiche.
pub(super) fn view(w: &mut St, ask: Option<&Need>) -> String {
    let (me, ai, duel) = (ME(), AI(), DUEL());
    let ask_shown = w.ask_shown.clone();
    let last_ai = w.last_ai.take();
    let last_ai_info = w.last_ai_info.take();
    let hist_n = w.hist.len();
    let seen_shown = w.seen_shown.clone();
    let d = w.d.clone();
    let g = w.g.as_mut().unwrap();
    let mut st = snap(g);
    // Main de l'adversaire cachée, sauf les cartes qu'un effet vient de révéler (Sabotage, Scuttle Crab… 424)
    let sh = (if ask.is_some() { ask_shown } else { None }).or_else(|| shown_now(g));
    let sh_pid = sh.as_ref().map(|s| s.g("pid").int().unwrap() as usize);
    {
        let p = st.get_mut("p").unwrap().arr_mut();
        if bac().is_some() {
            // bac à sable : les deux mains visibles
        } else if sh_pid == Some(ai) {
            let hand: Vec<Json> = sh
                .as_ref()
                .unwrap()
                .g("cards")
                .arr()
                .iter()
                .map(|c| {
                    let c = c.arr();
                    Json::Arr(vec![0.into(), if c[2].truthy() { c[1].clone() } else { "?".into() }])
                })
                .collect();
            p[ai].set("hand", Json::Arr(hand));
            p[ai].set("rv", 1);
        } else {
            let n = p[ai].g("hand").arr().len();
            p[ai].set("hand", Json::Arr((0..n).map(|_| Json::Arr(vec![0.into(), "?".into()])).collect()));
        }
        if sh_pid == Some(me) {
            p[me].set("rv", 1); // ta main est révélée à l'adversaire
        }
    }
    let look = g.p[ai].revealed_turn == g.turn_no || bac().is_some(); // Scuttle Crab : « you can look at their facedown cards this turn »
    for b in st.get_mut("bfs").unwrap().arr_mut() {
        if !b.g("fd").is_null() && b.g("fd").arr()[0].int() == Some(ai as i64) && !look {
            b.set("fd", Json::Arr(vec![ai.into(), "?".into()]));
        }
        if !look {
            let fds: Vec<Json> = b
                .g("fds")
                .arr()
                .iter()
                .map(|x| {
                    let x = x.arr();
                    if x[0].int() == Some(ai as i64) {
                        Json::Arr(vec![ai.into(), "?".into()])
                    } else {
                        Json::Arr(vec![x[0].clone(), x[1].clone()])
                    }
                })
                .collect();
            b.set("fds", Json::Arr(fds));
        }
    }
    let tg = g.tg.as_mut().unwrap();
    let buf: Vec<Json> = tg.buf.iter().map(|(i, t)| Json::Arr(vec![(*i).into(), t.clone().into()])).collect();
    let cw = std::mem::take(&mut tg.cw); // vainqueurs des combats terminés depuis le dernier rendu (467)
    let seen_log = tg.seen_log.clone();
    {
        let chain = st.get_mut("chain").unwrap().arr_mut();
        for (c, it) in chain.iter_mut().zip(g.chain.iter()) {
            let it = g.it(*it);
            let mut t: Vec<Json> = seq(&it.data.g("tg")).iter().map(val_json).collect();
            t.extend(seq(&it.data.g("tg2")).iter().map(val_json));
            c.set("tg", Json::Arr(t));
            c.set("src", it.src);
        }
    }
    {
        let pl = &g.p[me];
        let pm = &mut st.get_mut("p").unwrap().arr_mut()[me];
        pm.set("champu", Json::Arr(pl.champ.iter().map(|&c| g.o(c).uid.into()).collect()));
        pm.set("runeu", Json::Arr(pl.runes.iter().map(|&r| g.r(r).uid.into()).collect()));
        pm.set("trashu", Json::Arr(pl.trash.iter().map(|&c| Json::Arr(vec![g.o(c).uid.into(), g.cname(c).into()])).collect()));
        pm.set("banu", Json::Arr(pl.banish.iter().map(|&c| Json::Arr(vec![g.o(c).uid.into(), g.cname(c).into()])).collect()));
        let mut kt = vec![]; // dessus connu (Predict, Vision) : tant qu'il reste dessus
        for &c in &pl.deck {
            if !pl.seen.contains(&g.o(c).uid) {
                break;
            }
            kt.push(Json::from(g.cname(c)));
        }
        pm.set("known_top", Json::Arr(kt));
    }
    for (b, gb) in st.get_mut("bfs").unwrap().arr_mut().iter_mut().zip(g.bfs.iter()) {
        if let Some(fd) = gb.facedown() {
            if g.o(fd).owner == me {
                b.set("fdu", g.o(fd).uid);
            }
        }
        b.set("fdus", Json::Arr(gb.facedowns.iter().map(|&c| if g.o(c).owner == me { g.o(c).uid.into() } else { Json::Null }).collect()));
    }
    let mut out = jo! {
        "st" => st, "log" => Json::Arr(buf), "winner" => g.winner, "ai" => last_ai, "aii" => last_ai_info,
        "cw" => cw, "undo" => hist_n,
    };
    if bac().is_some() {
        out.set("me", me); // bac à sable : place qui décide, vue de son côté
    }
    if ask.is_none() {
        // cartes vues ou révélées sans question à poser : montrées jusqu'au prochain coup du joueur (act)
        let seen: Vec<Json> = seen_log
            .iter()
            .filter(|e| !seen_shown.contains(&e.uids))
            .map(|e| jo! { "t" => seen_title(e), "cards" => e.names.clone() })
            .collect();
        out.set("seen", Json::Arr(seen));
    }
    if let (Some(a), true) = (ask, duel) {
        if a.pid != me {
            out.set("wait", "adversaire"); // question posée à l'adversaire : on attend sa réponse
            out.set("me", me);
            return out.dumps(false);
        }
    }
    if let Some(a) = ask {
        let gg: &Game = g;
        let src = &*a.ag;
        let options: Vec<Json> = a.options.iter().enumerate().map(|(i, o)| alabel(gg, a, i, o).into()).collect();
        let uids: Vec<Json> = if a.kind == "pay_gold" || a.kind == "pay_rune" {
            pay_gold_uids(gg, a)
        } else {
            a.options.iter().map(|o| ask_uid(gg, src, o)).collect()
        };
        let nb = gg.bfs.len();
        let zs: Vec<Json> = a
            .options
            .iter()
            .map(|o| {
                if NOT_LOC.contains(&a.kind.as_str()) {
                    return Json::Null;
                }
                match o {
                    Value::Loc(Loc::Base) => "base".into(),
                    Value::Str(s) if &**s == "base" => "base".into(),
                    Value::Loc(Loc::Bf(i)) if *i < nb => i.to_string().into(),
                    Value::Int(i) if *i >= 0 && (*i as usize) < nb => i.to_string().into(),
                    _ => Json::Null,
                }
            })
            .collect();
        let item = match a.ctx.get("item") {
            Some(Value::Item(it)) => {
                let s = short(&src.it(*it).name);
                if s.is_empty() {
                    Json::Null
                } else {
                    s.into()
                }
            }
            _ => Json::Null,
        };
        let mut aj = jo! {
            "kind" => a.kind.clone(), "title" => ask_title(gg, a), "options" => Json::Arr(options), "uids" => Json::Arr(uids),
            "zs" => Json::Arr(zs), "src" => ask_src(gg, a), "item" => item,
            "pc" => Json::Arr(a.options.iter().map(|o| ask_play(a, o)).collect()), "tg" => ask_multi(gg, a),
        };
        if a.kind == "predict_recycle" && a.ctx.get("card").is_some_and(|c| !c.is_none()) {
            // les cartes vues (Predict N), en grand dans la question
            let top = match a.ctx.get("top") {
                Some(t) if t.truthy() => t.list().to_vec(),
                _ => vec![a.ctx.g("card")],
            };
            aj.set("show", Json::Arr(top.iter().map(|c| Json::from(src.cname(c.obj()))).collect()));
            aj.set("cur", a.ctx.get("i").map(|v| v.int()).unwrap_or(0));
        } else if let Some(se) = &a.seen {
            // cartes regardées ou révélées par cet effet : toutes en grand, et pour chacune l'indice du choix qui la prend
            aj.set("show", se.names.clone());
            let pick: Vec<Json> = se
                .uids
                .iter()
                .map(|u| {
                    let ix: Vec<usize> =
                        a.options.iter().enumerate().filter(|(_, o)| opt_card_uid(src, o) == Some(*u)).map(|(i, _)| i).collect();
                    if ix.len() == 1 {
                        Json::from(ix[0])
                    } else {
                        Json::Int(-1)
                    }
                })
                .collect();
            aj.set("pick", Json::Arr(pick));
            aj.set("seenT", seen_title(se));
        }
        out.set("ask", aj);
    } else if g.winner.is_some() {
    } else if d.as_ref().is_some_and(|d| place_humaine(d.player) && d.player == me) {
        let d = d.unwrap();
        let opts = d.options.clone().unwrap();
        // Le moteur ne donne des options qu'à un exemplaire par nom de carte : les autres renvoient vers celui-là.
        let mut have: Vec<((String, String), Json)> = vec![];
        for a in &opts {
            let l = a.list();
            let k = l[0].str();
            if k == "play" || k == "hide" {
                if let Some(c) = find(g, me, l[1].opt_int().unwrap_or(-1) as u32) {
                    let key = (g.cname(c).to_string(), if k == "play" { l[2].str().to_string() } else { "hand".into() });
                    if !have.iter().any(|x| x.0 == key) {
                        have.push((key, val_json(&l[1])));
                    }
                }
            }
        }
        let mut alias = jo! {};
        for &c in &g.p[me].hand {
            let key = (g.cname(c).to_string(), "hand".to_string());
            if let Some((_, u)) = have.iter().find(|x| x.0 == key) {
                if u.int() != Some(g.o(c).uid as i64) {
                    alias.set(&g.o(c).uid.to_string(), u.clone());
                }
            }
        }
        out.set("alias", alias);
        let mut dopts = vec![];
        for (i, a) in opts.iter().enumerate() {
            dopts.push(option_json(g, a, i, me));
        }
        out.set("dec", jo! { "kind" => d.kind, "options" => Json::Arr(dopts) });
    } else if duel && d.as_ref().is_some_and(|d| d.player != me) {
        out.set("wait", "adversaire"); // décision de l'adversaire : on attend son coup
    } else {
        out.set("busy", true);
    }
    out.set("me", me);
    out.dumps(false)
}
