//! Choix de jeu, étiquettes et libellés des choix, prise de contrôle.

use crate::actions::{
    as_uid, card_kw, dict_with,
    loc_allowed, pay_ctx, play_card, play_forbidden, py_str, reqs_tuple, total_cost,
    unit_locations_extra,
};
use crate::cards::Impl;
use crate::game::{Game, ItemId, Res, O};
use crate::game_costs::{reqs_of, Req};
use crate::lang::tr;
use crate::value::{Loc, Map, OptV, Value};
use super::*;

/// `extra_label(g, ex)` : libellé d'un choix « as you play me » / coût additionnel (Impl.as_played), pour un humain.
pub fn extra_label(g: &Game, ex: &Map) -> String {
    if ex.0.is_empty() {
        return tr("sans coût additionnel", "no additional cost");
    }
    let mut keys: Vec<&str> = ex.keys().collect();
    keys.sort();
    let mut parts = vec![];
    for k in keys {
        let v = ex.g(k);
        let o = match v {
            Value::Int(u) => g.obj(u as u32),
            _ => None,
        };
        if k == "acc" {
            parts.push(if v.truthy() { tr("payer [Accelerate]", "pay [Accelerate]") } else { tr("sans [Accelerate]", "without [Accelerate]") });
        } else if k == "kill" && o.is_some() {
            let n = g.cname(o.unwrap());
            parts.push(tr(format!("tuer {n}"), format!("kill {n}")));
        } else if k == "kills" {
            parts.push(if v.truthy() {
                let names: Vec<&str> = v.list().iter().filter_map(|u| as_uid(u).and_then(|x| g.obj(x))).map(|x| g.cname(x)).collect();
                tr("tuer ", "kill ") + &names.join(", ")
            } else {
                tr("ne rien tuer", "kill nothing")
            });
        } else if k == "ret_gear" && o.is_some() {
            let n = g.cname(o.unwrap());
            parts.push(tr(format!("renvoyer {n} en main"), format!("return {n} to hand")));
        } else if k == "tag" {
            parts.push(format!("tag {}", py_str(g, &v)));
        } else if k == "xp" {
            parts.push(tr("dépenser de l'XP", "spend XP"));
        } else if let Some(o) = o {
            let n = g.cname(o);
            parts.push(tr(format!("{k} : {n}"), format!("{k}: {n}")));
        } else if v == Value::Bool(true) && matches!(v, Value::Bool(_)) {
            parts.push(tr("payer le coût additionnel", "pay the additional cost"));
        } else {
            parts.push(format!("{k} = {}", py_str(g, &v)));
        }
    }
    parts.join(", ")
}

/// `play_unit_free(g, pid, c, src, loc_choices, ignore_energy, alt_cost)` : jouer une unité par un effet, sans son
/// coût (ou sans son coût en énergie). Les restrictions de jeu s'appliquent ; les coûts additionnels sont choisis et
/// payés. alt_cost : jouée pour ce coût à la place du sien (356.1.a). Renvoie la carte jouée ou None.
pub fn play_unit_free(
    g: &mut Game,
    pid: usize,
    c: O,
    src: &str,
    loc_choices: Option<Vec<Loc>>,
    ignore_energy: bool,
    alt_cost: Option<(i64, Vec<Req>)>,
) -> Res<Option<O>> {
    if play_forbidden(g, pid, c, src)? {
        return Ok(None);
    }
    let im = g.impl_o(c);
    let mut extras: Vec<Map> = match im {
        Some(im) if im.as_played.truthy() => {
            im.as_played.call(g, &[pid.into(), c.into()])?.list().iter().map(|x| x.map().clone()).collect()
        }
        _ => vec![Map::new()],
    };
    if card_kw(g, pid, c, "Accelerate", Some(src))? {
        // les coûts additionnels optionnels peuvent encore être payés (356.1.b.3)
        let mut e2: Vec<Map> = extras.iter().map(|ex| dict_with(ex, &[("acc", true.into())])).collect();
        e2.extend(extras);
        extras = e2;
    }
    let mut payable = vec![];
    for ex in extras {
        let ch = dict_with(&ex, &[("free", (!ignore_energy).into()), ("ignore_energy", ignore_energy.into())]);
        let (mut e, mut reqs) = total_cost(g, pid, c, &ch, src)?;
        if let Some((ae, ar)) = &alt_cost {
            e += ae;
            reqs.extend(ar.iter().cloned());
        }
        let ctx = pay_ctx(g, c);
        if g.can_pay(pid, e, &reqs, &ctx)? {
            payable.push((ex, e, reqs));
        }
    }
    if payable.is_empty() {
        return Ok(None);
    }
    let locs = match loc_choices {
        Some(l) => l,
        None => {
            let mut l = vec![Loc::Base];
            l.extend(g.bfs.iter().filter(|b| b.ctrl == Some(pid)).map(|b| Loc::Bf(b.idx)));
            l
        }
    };
    let mut ok = vec![];
    for l in locs {
        if loc_allowed(g, pid, c, l)? {
            ok.push(l);
        }
    }
    if ok.is_empty() {
        return Ok(None);
    }
    let (ex, e, reqs) = if payable.len() > 1 {
        let opts: Vec<Value> = payable
            .iter()
            .map(|(ex, e, r)| {
                OptV { label: extra_label(g, ex), value: Value::Tuple(vec![ex.clone().into(), (*e).into(), reqs_tuple(r)]), obj: Value::None }
                    .into()
            })
            .collect();
        let pick = g.ask(pid, "play_extra", opts, crate::map! { card = c })?;
        let v = pick.opt().value.list().to_vec();
        (v[0].map().clone(), v[1].int(), reqs_of(&v[2]))
    } else {
        payable.swap_remove(0)
    };
    let loc = g.ask(pid, "play_location", ok.into_iter().map(Value::Loc).collect(), crate::map! { card = c })?;
    let mut ch = dict_with(&ex, &[("loc", loc), ("free", (!ignore_energy).into()), ("ignore_energy", ignore_energy.into())]);
    if e != 0 || !reqs.is_empty() {
        ch.set("pay_cost", Value::Tuple(vec![e.into(), reqs_tuple(&reqs)])); // power (ignore_energy) et coûts additionnels
    }
    Ok(play_card(g, pid, c, src, ch, true)?.opt_obj())
}

/// `unit_play_choices(g, pid, c, src, locs)` : choix de jeu d'une unité jouée par un effet (419.3) : emplacements
/// (locs None : les habituels, `unit_locations` ; sinon exactement locs) sans les interdits, x choix « as you play
/// me », x [Accelerate]. Les coûts ne sont pas vérifiés ici.
pub fn unit_play_choices(g: &mut Game, pid: usize, c: O, src: &str, locs: Option<Vec<Loc>>) -> Res<Vec<Map>> {
    let Some(im) = g.impl_o(c) else { return Ok(vec![]) };
    if g.spec(c).type_ != "Unit" || play_forbidden(g, pid, c, src)? {
        return Ok(vec![]);
    }
    let pairs: Vec<(Loc, Map)> = match locs {
        None => unit_locations_extra(g, pid, c, src, false)?,
        Some(ls) => {
            let mut p = vec![];
            for l in ls {
                if loc_allowed(g, pid, c, l)? {
                    p.push((l, Map::new()));
                }
            }
            p
        }
    };
    let extras: Vec<Map> = if im.as_played.truthy() {
        im.as_played.call(g, &[pid.into(), c.into()])?.list().iter().map(|x| x.map().clone()).collect()
    } else {
        vec![Map::new()]
    };
    let acc = card_kw(g, pid, c, "Accelerate", Some(src))?;
    let accs: &[bool] = if acc { &[false, true] } else { &[false] };
    let mut out = vec![];
    for (l, lx) in &pairs {
        for ex in &extras {
            for &a in accs {
                let mut m = dict_with(ex, &[("loc", Value::Loc(*l)), ("acc", a.into())]);
                for (k, v) in &lx.0 {
                    m.set(k, v.clone());
                }
                out.push(m);
            }
        }
    }
    Ok(out)
}

/// Façon de jouer une carte sans coût additionnel (Promising Future n'en proposait pas d'autre avant les règles 2, `train::anciennes`).
pub fn sans_cout_en_plus(ch: &Map) -> bool {
    // une unité a toujours la clé `acc`
    let unite = ch.contains("acc");
    let sienne = |k: &str| matches!(k, "loc" | "acc" | "ignore_energy" | "pay_power");
    ["acc", "rep", "reps"].iter().all(|k| !ch.g(k).truthy()) && (!unite || ch.0.iter().all(|(k, v)| sienne(k) || !v.truthy()))
}

const COST_KEYS: [&str; 11] = ["acc", "rep", "reps", "flow", "alt", "alt_e", "alt_reqs", "kill", "xp", "free", "ignore_energy"];

fn oids_of(g: &Game, tg: &Value) -> Map {
    let mut m = Map::new();
    for u in tg.list() {
        if let Some(o) = as_uid(u).and_then(|x| g.obj(x)) {
            m.set(&g.o(o).uid.to_string(), g.o(o).oid);
        }
    }
    m
}

/// La liste de choix que voit `pid` : complète pour un joueur humain (`all_choices`), celle de l'IA sinon.
pub fn choix_de(g: &Game, im: &Impl, pid: usize) -> Value {
    if crate::actions::full_choices(g, Some(pid)) && !im.all_choices.is_none() {
        im.all_choices.clone()
    } else {
        im.choices.clone()
    }
}

/// `remake_choices(g, it, pid)` (750-755) : « You may make new choices for it » pour un sort de la chaîne : cibles,
/// modes, emplacements et destinations du sort et de chaque répétition (les choix « as you play » et les coûts
/// additionnels sont gardés, 752.2). Les objets nouvellement choisis reçoivent leurs effets de ciblage (754).
pub fn remake_choices(g: &mut Game, it: ItemId, pid: usize) -> Res<()> {
    if g.it(it).kind != "spell" {
        return Ok(());
    }
    let card = g.it(it).card.unwrap();
    let Some(im) = g.impl_o(card) else { return Ok(()) };
    if im.choices.is_none() {
        return Ok(());
    }
    let ctx = crate::map! { hidden_bf = g.it(it).data.g("hidden_bf"), card = card, src = g.it(it).data.g("from") };
    let cands: Vec<Map> = choix_de(g, &im, pid)
        .call(g, &[pid.into(), ctx.into()])?
        .list()
        .iter()
        .map(|ch| Map(ch.map().0.iter().filter(|(k, _)| !COST_KEYS.contains(&&**k)).cloned().collect()))
        .collect();
    if cands.is_empty() {
        return Ok(());
    }
    let before = g.it(it).chosen.clone();
    let keep: Value = OptV { label: tr("garder les choix actuels", "keep the current choices"), value: Value::None, obj: Value::None }.into();
    let opts_of = |g: &Game, cs: &[&Map]| -> Vec<Value> {
        let mut v: Vec<Value> =
            cs.iter().map(|ch| OptV { label: choice_label(g, ch), value: (*ch).clone().into(), obj: Value::None }.into()).collect();
        v.push(keep.clone());
        v
    };
    let all: Vec<&Map> = cands.iter().collect();
    let opts = opts_of(g, &all);
    let pick = g.ask(pid, "new_choices", opts, crate::map! { item = it })?;
    let preds: Vec<Value> = im.preds.list().to_vec();
    if !pick.is_none() && !pick.opt().value.is_none() {
        let mut ch = pick.opt().value.map().clone();
        completer_choix(g, pid, &mut ch)?;
        for (k, v) in &ch.0 {
            g.it_mut(it).data.set(k, v.clone());
        }
        g.it_mut(it).targets.clear();
        g.it_mut(it).chosen.clear();
        for (i, uid) in ch.g("tg").list().iter().enumerate() {
            match as_uid(uid).and_then(|u| g.obj(u)) {
                Some(o) => {
                    let pred = if preds.is_empty() { Value::None } else { preds[i.min(preds.len() - 1)].clone() };
                    g.add_target(it, o, pred);
                }
                None => g.it_mut(it).targets.push((as_uid(uid), -1, Value::None)),
            }
        }
        for t in g.it(it).data.g("t2").list().to_vec() {
            let u = t.list()[0].int() as u32;
            g.it_mut(it).chosen.insert(u);
        }
        if let Some(u) = as_uid(&ch.g("mover")) {
            g.it_mut(it).chosen.insert(u);
        }
    }
    if !g.it(it).data.g("t2").is_none() {
        // Repeat imprimé : les cibles de la répétition
        let with_tg: Vec<&Map> = cands.iter().filter(|ch| ch.g("tg").truthy()).collect();
        let opts = opts_of(g, &with_tg);
        let pick = g.ask(pid, "new_choices", opts, crate::map! { item = it, repeat = true })?;
        if !pick.is_none() && !pick.opt().value.is_none() {
            let mut t2 = vec![];
            for u in pick.opt().value.map().g("tg").list() {
                if let Some(o) = as_uid(u).and_then(|x| g.obj(x)) {
                    t2.push(Value::Tuple(vec![u.clone(), g.o(o).oid.into()]));
                }
            }
            g.it_mut(it).data.set("t2", Value::List(t2));
        }
    }
    let nreps = g.it(it).data.g("reps").list().len();
    for i in 0..nreps {
        // instances de Repeat données
        let opts = opts_of(g, &all);
        let pick = g.ask(pid, "new_choices", opts, crate::map! { item = it, repeat = true })?;
        if !pick.is_none() && !pick.opt().value.is_none() {
            let mut pv = pick.opt().value.map().clone();
            completer_choix(g, pid, &mut pv)?;
            let mut rc = g.it(it).data.g("reps").list()[i].map().clone();
            rc.0.retain(|(k, _)| k.starts_with('_'));
            for (k, v) in &pv.0 {
                rc.set(k, v.clone());
            }
            let oids = oids_of(g, &rc.g("tg"));
            rc.set("_oids", oids);
            g.it_mut(it).data.get_mut("reps").unwrap().list_mut()[i] = rc.into();
        }
    }
    for t in g.it(it).data.g("t2").list().to_vec() {
        let u = t.list()[0].int() as u32;
        g.it_mut(it).chosen.insert(u);
    }
    for rc in g.it(it).data.g("reps").list().to_vec() {
        for k in rc.map().g("_oids").map_or_empty().keys() {
            let u: u32 = k.parse().unwrap();
            g.it_mut(it).chosen.insert(u);
        }
        if let Some(u) = as_uid(&rc.map().g("mover")) {
            g.it_mut(it).chosen.insert(u);
        }
    }
    let new: Vec<u32> = g.it(it).chosen.difference(&before).copied().collect();
    for uid in new {
        // 754 : effets de ciblage des objets nouvellement choisis
        if let Some(o) = g.obj(uid) {
            let ctrl = g.it(it).ctrl;
            if g.o(o).ctrl != ctrl && g.spec(o).type_ == "Unit" {
                g.hist.chose_enemy[ctrl] = true;
            }
            g.emit("chosen", crate::map! { obj = o, item = it })?;
        }
    }
    Ok(())
}

trait MapOrEmpty {
    fn map_or_empty(&self) -> Map;
}
impl MapOrEmpty for Value {
    fn map_or_empty(&self) -> Map {
        match self {
            Value::Map(m) => m.clone(),
            _ => Map::new(),
        }
    }
}

/// `_CHOICE_WORDS` / `_CHOICE_WORDS_EN`
const CHOICE_WORDS: &[(&str, &str, &str)] = &[
    ("acc", "avec Accelerate", "with Accelerate"),
    ("free", "gratuitement", "for free"),
    ("ignore_energy", "sans payer l'énergie", "without paying the energy"),
    ("pay_power", "en payant la puissance", "paying the power"),
    ("rep", "répété", "repeated"),
    ("flow", "avec Flow", "with Flow"),
];

/// `_CHOICE_UIDS` / `_CHOICE_UIDS_EN` : (clé, français, anglais)
pub const CHOICE_UIDS: &[(&str, &str, &str)] = &[
    ("kill", "en détruisant", "killing"),
    ("kills", "en détruisant", "killing"),
    ("spend", "en dépensant le buff de", "spending the buff of"),
    ("disc", "en défaussant", "discarding"),
    ("exh", "en épuisant", "exhausting"),
    ("rec", "en recyclant", "recycling"),
    ("ret", "en renvoyant en main", "returning to hand"),
    ("ret_gear", "en renvoyant en main", "returning to hand"),
    ("cards", "cartes :", "cards:"),
    ("cs", "cartes :", "cards:"),
];

/// `_PAID_FLAGS` : coûts additionnels optionnels choisis en jouant une unité ou un équipement.
const PAID_FLAGS: [&str; 13] = ["akshan", "bard", "bb", "bcc", "boar", "calm_paid", "cg", "cub", "gm", "masa", "paid", "pyke", "zed"];
/// `_PLAY_COST_UIDS`
const PLAY_COST_UIDS: [&str; 5] = ["kill", "kills", "ret", "ret_gear", "spend"];

fn choice_uids(k: &str) -> Option<(&'static str, &'static str)> {
    CHOICE_UIDS.iter().find(|x| x.0 == k).map(|x| (x.1, x.2))
}

fn as_seq(v: &Value) -> Vec<Value> {
    match v {
        Value::List(l) | Value::Tuple(l) => l.clone(),
        v => vec![v.clone()],
    }
}

/// `play_cost_parts(g, ch)` : coût additionnel choisi en jouant une carte, en texte (une ligne par façon de payer).
pub fn play_cost_parts(g: &Game, ch: &Map) -> Vec<String> {
    let mut parts = vec![];
    for k in PLAY_COST_UIDS {
        let v = ch.g(k);
        let vs = if v.is_none() { vec![] } else { as_seq(&v) };
        if !vs.is_empty() {
            let (fr, en) = choice_uids(k).unwrap();
            let names: Vec<String> = vs.iter().map(|x| uid_name(g, x)).collect();
            parts.push(tr(fr, en) + " " + &names.join(", "));
        }
    }
    if PAID_FLAGS.iter().any(|k| ch.g(k).truthy()) {
        parts.push(tr("avec le coût supplémentaire", "paying the additional cost"));
    }
    if ch.g("xp").truthy() {
        let x = if let Value::Bool(_) = ch.g("xp") { "3".to_string() } else { py_str(g, &ch.g("xp")) }; // comme `play_card`
        parts.push(tr(format!("en dépensant {x} XP"), format!("spending {x} XP")));
    }
    parts
}

/// Modes « Choose one » (clé `mode`, `modes`, `cc`) : (clé, français, anglais)
const MODES: &[(&str, &str, &str)] = &[
    ("draw", "piocher", "draw"),
    ("recycle", "recycler des cartes", "recycle cards"),
    ("ready", "redresser", "ready"),
    ("dmg", "infliger des dégâts", "deal damage"),
    ("deal", "infliger 2", "deal 2"),
    ("stun", "étourdir", "stun"),
    ("gank", "donner Ganking", "give Ganking"),
    ("ganking", "donner Ganking", "give Ganking"),
    ("counter", "contrer", "counter"),
    ("birds", "jouer des Birds", "play Birds"),
    ("dis", "retirer Empowered", "disempower"),
    ("emp", "rendre Empowered", "empower"),
    ("gear", "équipement", "gear"),
    ("look", "regarder le dessus du deck", "look at the top of the deck"),
    ("minus", "réduire le might", "reduce might"),
    ("move", "déplacer", "move"),
    ("return", "renvoyer en main", "return to hand"),
    ("recruits", "jouer deux Recruits", "play two Recruits"),
    ("plus", "+1 might", "+1 might"),
    ("d2", "2 dégâts", "2 damage"),
    ("d3", "3 dégâts", "3 damage"),
    ("m4", "-4 might", "-4 might"),
];

fn mode_txt(v: &Value) -> Option<String> {
    let k = v.opt_str()?;
    MODES.iter().find(|x| x.0 == k).map(|x| tr(x.1, x.2))
}

fn lieu_txt(g: &Game, v: &Value) -> Option<String> {
    match v {
        Value::Loc(Loc::Bf(i)) => Some(g.bfs[*i].name.clone()),
        Value::Int(i) => g.bfs.get(usize::try_from(*i).ok()?).map(|b| b.name.clone()),
        Value::Loc(Loc::Base) => Some(tr("la base", "base")),
        Value::Str(s) if &**s == "base" => Some(tr("la base", "base")),
        _ => None,
    }
}

/// Un choix fait en jouant une carte, en clair (« en épuisant Stalwart Poro », « piocher »…), ou None quand la clé est
/// interne ou déjà montrée ailleurs (cible, lieu, Show Off). Sert au libellé des coups et au journal de la table : deux
/// coups différents ne doivent jamais avoir le même texte (tests/variantes.rs).
pub fn choix_texte(g: &Game, ch: &Map, k: &str) -> Option<String> {
    let v = ch.g(k);
    if !v.truthy() && !matches!(v, Value::Int(0)) {
        return None;
    }
    let nom = |x: &Value| uid_name(g, x);
    let tg = |i: usize| match ch.g("tg") {
        Value::List(l) | Value::Tuple(l) => l.get(i).map(nom),
        _ => None,
    };
    Some(match k {
        "acc" => "Accelerate".into(),
        "rep" | "rep2" | "sq" | "reps" => "Repeat".into(),
        "flow" => "Flow".into(),
        "mode" => mode_txt(&v)?,
        "modes" => as_seq(&v).iter().filter_map(mode_txt).collect::<Vec<_>>().join(" + "),
        "cc" => {
            // Curtain Call : chaque mode avec sa cible, dans l'ordre de `tg`
            let mut i = 0;
            let mut out = vec![];
            for m in as_seq(&v) {
                let t = mode_txt(&m)?;
                if m.opt_str() == Some("draw") {
                    out.push(t);
                } else {
                    out.push(match tg(i) {
                        Some(n) => tr(format!("{t} à {n}"), format!("{t} to {n}")),
                        None => t,
                    });
                    i += 1;
                }
            }
            out.join(" + ")
        }
        "rc" => {
            let c = [tr("1 énergie", "1 energy"), tr("1 rune", "1 rune"), tr("1 énergie et 1 rune", "1 energy and 1 rune")];
            let l: Vec<String> = as_seq(&v).iter().filter_map(|x| c.get(x.opt_int()? as usize).cloned()).collect();
            "Repeat : ".to_string() + &l.join(" + ")
        }
        "tag" => format!("tag {}", v.opt_str()?),
        "d1" | "d2" => format!("{} → {}", tg((k == "d2") as usize).unwrap_or_else(|| "?".into()), lieu_txt(g, &v)?),
        "dest2" => {
            // destination de la répétition (Temptation)
            let l = lieu_txt(g, &v)?;
            tr(format!("répétition vers {l}"), format!("repeat to {l}"))
        }
        "x" => tr(format!("payer {} puissance", v.opt_int()?), format!("pay {} power", v.opt_int()?)),
        "split" => {
            let l = as_seq(&v);
            let parts = l.iter().enumerate().filter_map(|(i, n)| {
                let (n, u) = (n.opt_int()?, tg(i)?);
                Some(tr(format!("{n} à {u}"), format!("{n} to {u}")))
            });
            parts.collect::<Vec<_>>().join(", ")
        }
        "pick" => nom(as_seq(&v).first()?),
        "c" => nom(&v),
        "item" => {
            let n = v.opt_int().and_then(|i| item_by_id(g, i)).map(|x| g.it(x).name.clone())?;
            tr(format!("sort {n}"), format!("spell {n}"))
        }
        _ if PAID_FLAGS.contains(&k) => tr("avec le coût supplémentaire", "paying the additional cost"),
        "xp" => play_cost_parts(g, &crate::map! { xp = v }).join(""),
        _ => {
            let (fr, en) = choice_uids(k)?;
            if matches!(v, Value::Bool(_)) {
                return Some(tr(format!("{fr} une carte"), format!("{en} a card"))); // la carte est demandée ensuite
            }
            tr(fr, en) + " " + &as_seq(&v).iter().map(nom).collect::<Vec<_>>().join(", ")
        }
    })
}

/// Le joueur choisit jusqu'à `n` objets de `cands`, un par un (« up to », 355.13) ; None : il s'arrête là.
fn demande_jusqua(g: &mut Game, pid: usize, kind: &str, mut cands: Vec<Value>, n: usize) -> crate::game::Res<Vec<Value>> {
    let mut pris = vec![];
    while pris.len() < n && !cands.is_empty() {
        let mut o = cands.clone();
        o.push(Value::None);
        let v = g.ask(pid, kind, o, Map::new())?;
        if v.is_none() {
            break;
        }
        cands.retain(|x| *x != v);
        pris.push(v);
    }
    Ok(pris)
}

/// Choix laissé ouvert par la carte pour le joueur humain (clé `demande`) : trop d'ensembles possibles pour les lister tous, il
/// prend donc ses objets un par un. `deja` : ceux pris pour ce sort ou une répétition précédente, qui ne servent plus à rien.
fn completer(g: &mut Game, pid: usize, ch: &mut Map, deja: &mut Vec<Value>) -> crate::game::Res<()> {
    let quoi = ch.g("demande").opt_str().unwrap_or("").to_string();
    ch.remove("demande");
    let uid = |g: &Game, v: &Value| -> Value {
        match v {
            Value::Rune(r) => g.r(*r).uid.into(),
            v => g.o(v.obj()).uid.into(),
        }
    };
    let (kind, n, mut cands): (&str, usize, Vec<Value>) = match quoi.as_str() {
        // Acceleration Gate : unités, équipements et runes épuisés
        "gate" => {
            let mut os = g.units(Some(pid), None);
            os.extend(g.gear(Some(pid)));
            let mut c: Vec<Value> = os.into_iter().filter(|&o| g.exhausted(o)).map(Value::Obj).collect();
            c.extend(g.p[pid].runes.iter().copied().filter(|&r| g.r(r).exhausted).map(Value::Rune));
            ("gate_ready", 4, c)
        }
        // Shadows of the Past : unités des deux défausses
        "shadows" => {
            let us = |g: &Game, p: usize| -> Vec<Value> {
                g.p[p].trash.iter().copied().filter(|&c| g.spec(c).type_ == "Unit").map(Value::Obj).collect()
            };
            ("shadows_pick", 2, [us(g, pid), us(g, 1 - pid)].concat())
        }
        // Disposal Order : défausse adverse
        "disposal" => ("disposal_pick", 3, g.p[1 - pid].trash.iter().map(|&c| Value::Obj(c)).collect()),
        _ => return Ok(()),
    };
    cands.retain(|c| !deja.contains(c));
    let pris = demande_jusqua(g, pid, kind, cands, n)?;
    deja.extend(pris.iter().cloned());
    if quoi == "gate" {
        let (runes, tg): (Vec<&Value>, Vec<&Value>) = pris.iter().partition(|v| matches!(v, Value::Rune(_)));
        ch.set("tg", Value::Tuple(tg.into_iter().map(|v| uid(g, v)).collect()));
        ch.set("runes", Value::Tuple(runes.into_iter().map(|v| uid(g, v)).collect()));
    } else {
        let k = if quoi == "shadows" { "cs" } else { "cards" };
        ch.set(k, Value::Tuple(pris.iter().map(|v| uid(g, v)).collect()));
    }
    Ok(())
}

/// Complète les choix ouverts d'un sort qu'on joue, répétitions comprises : chacune a ses propres choix (820.2).
pub fn completer_choix(g: &mut Game, pid: usize, ch: &mut Map) -> crate::game::Res<()> {
    let mut deja = vec![];
    if ch.contains("demande") {
        completer(g, pid, ch, &mut deja)?;
    }
    if ch.g("reps").truthy() && ch.g("reps").list().iter().any(|r| r.map().contains("demande")) {
        let mut reps = vec![];
        for r in ch.g("reps").list() {
            let mut r = r.map().clone();
            completer(g, pid, &mut r, &mut deja)?;
            reps.push(Value::Map(r));
        }
        ch.set("reps", Value::Tuple(reps));
    }
    Ok(())
}

/// `_uid_name(g, x)` : nom d'un objet (plateau, puis mains, défausses, decks, bannis), sinon le texte de x.
pub fn uid_name(g: &Game, x: &Value) -> String {
    let mut o = as_uid(x).and_then(|u| g.obj(u));
    if o.is_none() {
        if let Some(u) = as_uid(x) {
            o = g
                .p
                .iter()
                .flat_map(|p| p.hand.iter().chain(p.trash.iter()).chain(p.deck.iter()).chain(p.banish.iter()))
                .copied()
                .find(|&c| g.o(c).uid == u);
        }
    }
    match o {
        Some(o) => g.label(o),
        None => py_str(g, x),
    }
}

/// `_tg_name(g, u)` : cible d'un choix (« Shipyard Skulker #2 » quand elle a des homonymes en jeu).
fn tg_name(g: &Game, u: &Value) -> String {
    match as_uid(u).and_then(|x| g.obj(x)) {
        Some(o) => g.label(o),
        None => py_str(g, u),
    }
}

/// `_choice_label(g, ch)` : libellé d'un choix pour un humain. Une clé sans texte est interne : jamais montrée (tests/libelles_questions.rs).
pub fn choice_label(g: &Game, ch: &Map) -> String {
    let mut keys: Vec<&str> = ch.keys().collect();
    keys.sort();
    let mut parts: Vec<String> = vec![];
    for k in keys {
        let v = ch.g(k);
        if k == "tg2" && v.list().is_empty() && ch.get("tg").is_none() {
            continue; // [Repeat] d'un sort sans cible
        }
        if k == "tg" || k == "tg2" {
            let names: Vec<String> = v.list().iter().map(|u| tg_name(g, u)).collect();
            let names = names.join(", ");
            parts.push(if !names.is_empty() {
                (if k == "tg" { tr("cible ", "target ") } else { tr("cible répétée ", "repeat target ") }) + &names
            } else {
                tr("aucune cible", "no target")
            });
        } else if k == "item" {
            parts.push(match v.opt_int().and_then(|i| item_by_id(g, i)) {
                Some(x) => {
                    let n = &g.it(x).name;
                    tr(format!("sort {n}"), format!("spell {n}"))
                }
                None => tr("un sort", "a spell"),
            });
        } else if k == "reps" {
            for r in v.list() {
                // chaque [Repeat] donné, avec ses propres choix ; nommé, car son prix n'est pas celui du [Repeat] imprimé
                let rc = Map(r.map().0.iter().filter(|(k, _)| !k.starts_with('_') && !COST_KEYS.contains(&&**k)).cloned().collect());
                let t = tr("Repeat donné", "granted Repeat");
                parts.push(if rc.0.is_empty() { t } else { format!("{t} ({})", choice_label(g, &rc)) });
            }
        } else if k == "loc" || k == "dest" || k == "bf" {
            match v {
                Value::Loc(Loc::Base) => parts.push(tr("à la base", "to base")),
                Value::Loc(Loc::Bf(i)) => parts.push(g.bfs[i].name.clone()),
                Value::Int(i) => parts.push(g.bfs[i as usize].name.clone()),
                Value::Str(ref s) if &**s == "base" => parts.push(tr("à la base", "to base")),
                _ => {}
            }
        } else if k == "mover" && as_uid(&v).and_then(|u| g.obj(u)).is_some() {
            let l = g.label(as_uid(&v).and_then(|u| g.obj(u)).unwrap());
            parts.push(tr(format!("déplace {l}"), format!("moves {l}")));
        } else if let Some(w) = CHOICE_WORDS.iter().find(|w| w.0 == k) {
            if v.truthy() {
                parts.push(tr(w.1, w.2));
            }
        } else if k == "mover_oid" || k == "oid" {
            continue;
        } else if k == "demande" {
            parts.push(tr("choisir de nouveau", "choose again"));
        } else if choice_uids(k).is_some() && !v.is_none() && !matches!(v, Value::Bool(_)) {
            let (fr, en) = choice_uids(k).unwrap();
            let names: Vec<String> = as_seq(&v).iter().map(|x| uid_name(g, x)).collect();
            if !names.is_empty() {
                parts.push(tr(fr, en) + " " + &names.join(", "));
            }
        } else if let Some(t) = choix_texte(g, ch, k) {
            parts.push(t);
        }
    }
    let s = parts.join(&tr(" ; ", "; "));
    if s.is_empty() {
        tr("sans choix", "no choice")
    } else {
        s
    }
}

/// `gain_control_item(g, it, pid)` (359.3.f) : le contrôleur de l'item change ; celui qui a joué la carte l'a
/// toujours jouée (it.data['played_by']).
pub fn gain_control_item(g: &mut Game, it: ItemId, pid: usize) {
    let ctrl = g.it(it).ctrl;
    if !g.it(it).data.contains("played_by") {
        g.it_mut(it).data.set("played_by", ctrl);
    }
    g.it_mut(it).ctrl = pid;
    let n = g.it(it).name.clone();
    g.log(|| format!("  P{pid} gains control of {n}"));
}
