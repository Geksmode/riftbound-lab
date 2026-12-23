//! Choix faits pendant la résolution d'une carte (2026-12-23, cfg `choix`, éteint par défaut), d'après l'audit de l'agent
//! `cartes` sur les 24 decks que joue l'IA (`docs/wiki/pages/nuit-2026-12-23.md`). `heur_choose` y répondait sans regarder le combat en
//! cours : bonus ou étourdissement donnés à une unité qui n'y est pas, ennemi trop gros attiré sur son propre battlefield, meilleur
//! allié échangé avec Tideturner, carte jouable défaussée avant une carte injouable, Predict qui ne recycle jamais, renfort
//! toujours posé à la base. Tout ce qui n'est pas ici reste à `heur_choose`. Aucun parcours de `HashMap` : ordre du plateau, de
//! la main ou des options.
#[allow(unused_imports)]
use super::*;
use super::heur::unit_value;

// ------------------------------------------------------------------ aides
/// `u` est-il sur le battlefield du showdown en cours ?
fn ici(g: &Game, u: O) -> bool {
    g.sd.as_ref().is_some_and(|s| g.o(u).loc == Some(Loc::Bf(s.bf)))
}

/// Nom et unité source du déclencheur qui pose la question (`ctx.item`).
fn origine(g: &Game, ctx: &Map) -> (String, Option<O>) {
    let it = ctx.g("item");
    if it.is_none() {
        return (String::new(), None);
    }
    let x = g.it(it.item());
    (x.name.clone(), x.src.and_then(|u| g.obj(u)))
}

const ATTIRE: [&str; 3] = ["Blitzcrank", "Evelynn, Entrancing", "Irresistible Faefolk"];

/// Ennemi à attirer sur `b` : nous le tuons, ou son battlefield se vide et une unité prête peut le prendre, et cela vaut
/// plus que ce que nous perdons. None : mieux vaut refuser.
fn a_attirer(g: &mut Game, pid: usize, b: usize, cands: &[O]) -> Res<Option<O>> {
    let (nous, eux) = PolicyAgent::new().combat_margin(g, pid, b, &[])?;
    let prete = g.tp == pid && g.units(Some(pid), Some(Loc::Base)).iter().any(|&u| !g.exhausted(u));
    let mut best: Option<(f64, O)> = None;
    for &e in cands {
        let (m, l) = (g.might(e)?.max(0), g.o(e).loc);
        if l == Some(Loc::Bf(b)) || !g.targetable(e, Some(pid))? {
            continue;
        }
        let mut v = 0.0;
        if nous >= eux + (m - g.o(e).damage).max(1) {
            v += unit_value(g, e)?; // nous le tuons
        }
        if prete && is_bf(l) && g.units(Some(1 - pid), l).len() == 1 {
            v += 6.0; // son battlefield se vide : un point à prendre
        }
        let mut reste = eux + if g.o(e).stunned { 0 } else { m };
        let mut miens = vec![];
        for u in g.units(Some(pid), Some(Loc::Bf(b))) {
            miens.push((g.might(u)? - g.o(u).damage, unit_value(g, u)?));
        }
        miens.sort_by_key(|x| x.0);
        for (r, p) in miens {
            if r <= reste {
                reste -= r;
                v -= p; // nos pertes
            }
        }
        if v > best.map_or(0.0, |x| x.0) {
            best = Some((v, e));
        }
    }
    Ok(best.map(|x| x.1))
}

/// Tideturner `t` : l'allié à échanger. En combat, le plus petit qui fait passer de perdu ou égal à gagné ; hors combat,
/// une unité épuisée de la base plus forte que lui. None : refuser (posé à la base, l'échange y ramènerait une unité).
fn a_echanger(g: &mut Game, pid: usize, t: O) -> Res<Option<O>> {
    let Some(Loc::Bf(b)) = g.o(t).loc else { return Ok(None) };
    let (mt, combat) = (g.might(t)?, g.sd.as_ref().is_some_and(|s| s.bf == b));
    let (nous, eux) = PolicyAgent::new().combat_margin(g, pid, b, &[])?;
    let mut best: Option<(i64, O)> = None;
    for u in g.units(Some(pid), None) {
        let (m, l) = (if g.o(u).stunned { 0 } else { g.might(u)? }, g.o(u).loc);
        let ok = if combat { nous <= eux && nous - mt + m > eux } else { l == Some(Loc::Base) && g.exhausted(u) && m > mt };
        let k = if combat { -m } else { m };
        if l != g.o(t).loc && ok && best.is_none_or(|x| k > x.0) {
            best = Some((k, u));
        }
    }
    Ok(best.map(|x| x.1))
}

/// Utilité d'une carte au prochain tour (2 runes de plus) : son coût si elle est jouable, 0 sinon.
fn utile(g: &Game, pid: usize, c: O) -> f64 {
    let s = g.spec(c);
    let e = s.e as i64;
    if e > g.p[pid].runes.len() as i64 + 2 {
        0.0
    } else if kw(s, "Reaction") {
        e.max(3) as f64
    } else {
        e as f64
    }
}

// ------------------------------------------------------------------ réponses
/// Indice de l'option choisie ; None : ce choix reste à `heur_choose`.
pub fn choisir(g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<Option<usize>> {
    let objs = |options: &[Value]| -> Vec<O> { options.iter().map(|o| o.obj()).collect() };
    let i: Res<usize> = match kind {
        "may" => {
            let (nom, src) = origine(g, ctx);
            let r = match nom.as_str() {
                n if ATTIRE.contains(&n) => match src.and_then(|o| g.o(o).loc) {
                    Some(Loc::Bf(b)) => {
                        let c = g.units(Some(1 - pid), None);
                        a_attirer(g, pid, b, &c)?.is_some()
                    }
                    _ => false,
                },
                "Tideturner" => match src {
                    Some(t) => a_echanger(g, pid, t)?.is_some(),
                    None => false,
                },
                // l'effet abîme sa cible : non s'il ne reste que nos objets à viser
                "Akali, Deadly Weapon" | "Disarming Rake" | "Adaptatron" | "Pickpocket" => {
                    let it = ctx.g("item");
                    let f = g.it(it.item()).data.g("_choose").attr("options");
                    if f.is_none() {
                        true
                    } else {
                        f.call(g, &[it])?.list().iter().any(|x| g.o(x.obj()).ctrl != pid)
                    }
                }
                // garder le gear-unité qui tient déjà un battlefield
                "Orianna, Lady of Clockwork" => !g.gear(Some(pid)).iter().any(|&x| g.o(x).ugear && is_bf(g.o(x).loc)),
                // A MESURER. Une rune recyclée : à notre tour, pour une unité qui peut encore se déplacer, ou Irelia,
                // Fervent en combat (la redresser lui donne +1 might)
                "Irelia, Blade Dancer" => {
                    let u = g.obj(g.it(ctx.g("item").item()).data.g("u").int() as u32);
                    match u {
                        Some(u) => {
                            g.tp == pid && (g.o(u).loc == Some(Loc::Base) || g.has_kw(u, "Ganking")?)
                                || ici(g, u) && g.cname(u) == "Irelia, Fervent"
                        }
                        None => false,
                    }
                }
                "Irelia, Blade Dancer (conquer)" => g.exhausted(g.cur_leg(pid)),
                "Ruined Monastery" => !g.p[pid].rune_deck.is_empty(),
                _ => return Ok(None), // Star Spring, Dusk Rose Lab, et oui pour le reste
            };
            Ok(idx_of(options, &Value::Bool(r)))
        }
        // les autres `buff_target` (Pit Rookie...) gardent l'option 0 : leur liste est déjà triée, sans buff d'abord
        "buff_target" if origine(g, ctx).0 != "Frigid Jewel" => return Ok(None),
        "target" | "faefolk_target" | "buff_target" | "rengar_target" => {
            let (us, (nom, src)) = (objs(options), origine(g, ctx));
            let mut vals = vec![];
            for &u in &us {
                vals.push(unit_value(g, u)?);
            }
            if ATTIRE.contains(&nom.as_str()) {
                if let Some(Loc::Bf(b)) = src.and_then(|o| g.o(o).loc) {
                    let e = a_attirer(g, pid, b, &us)?;
                    return Ok(Some(us.iter().position(|&u| Some(u) == e).unwrap_or(first_min(&vals))));
                }
            }
            let bonus = matches!(kind, "buff_target" | "rengar_target")
                || matches!(nom.as_str(), "Elnuk Herd" | "Abandoned Hall" | "Portable Portal");
            if !bonus && us.iter().all(|&u| g.o(u).ctrl == pid) {
                return Ok(None); // listes d'alliés déjà triées par la carte
            }
            let mut dmg = if ctx.g("item").is_none() { 0 } else { g.it(ctx.g("item").item()).data.g("dmg").opt_int().unwrap_or(0) };
            if nom.contains("Ruined Rex") {
                dmg = 4;
            }
            if nom.contains("Mischievous Marai") {
                dmg = 2;
            }
            let mut k = vec![];
            for (i, &u) in us.iter().enumerate() {
                let (a, etourdie, epuisee, pris, l) =
                    (g.o(u).ctrl == pid, g.o(u).stunned, g.exhausted(u), g.o(u).damage, g.o(u).loc);
                let vg = matches!(l, Some(Loc::Bf(b)) if g.bfs[b].name == "Void Gate") as i64;
                k.push(if bonus {
                    (a, ici(g, u), !etourdie, g.tp == pid && !epuisee, vals[i])
                } else {
                    let tue = dmg > 0 && g.might(u)? - pris <= dmg + vg;
                    (!a, tue, ici(g, u), nom != "Vi" || !etourdie, vals[i])
                });
            }
            Ok(first_max(&k))
        }
        "equip_target" => {
            let mut k = vec![];
            for u in objs(options) {
                k.push((ici(g, u), is_bf(g.o(u).loc), g.might(u)?));
            }
            Ok(first_max(&k))
        }
        "friend_target" if origine(g, ctx).0 != "Tideturner" => return Ok(None), // Gust Monk…
        "friend_target" => {
            let e = match origine(g, ctx).1 {
                Some(t) => a_echanger(g, pid, t)?,
                None => None,
            };
            Ok(options.iter().position(|o| e.is_some() && o.opt_obj() == e).unwrap_or(0))
        }
        "discard" => {
            let (w, runes) = (ev(), g.p[pid].runes.len() as i64);
            let ranime = g.p[pid].hand.iter().any(|&c| matches!(g.cname(c), "The Harrowing" | "Soulgorger"));
            let hwei = ctx.g("reason").opt_str() == Some("hwei");
            let k: Vec<f64> = options
                .iter()
                .map(|o| {
                    let c = o.obj();
                    let (e, t) = (g.spec(c).e as i64, g.spec(c).type_.as_str());
                    if e > runes + 4 || ranime && t == "Unit" && e >= 7 {
                        return -3.0; // injouable avant deux tours, ou à ranimer depuis la défausse
                    }
                    let mut v = card_value(g, c, w) + 0.05 * e as f64;
                    if g.impl_o(c).is_some_and(|im| im.flow.truthy()) {
                        v -= 2.0; // [Flow] : encore jouable depuis la défausse
                    }
                    if hwei && t == "Spell" {
                        v -= 3.0; // Hwei : un sort défaussé pioche 1
                    }
                    v
                })
                .collect();
            Ok(first_min(&k))
        }
        "predict_recycle" => {
            let c = ctx.g("card").obj();
            let d = &g.p[pid].deck;
            let moy = d.iter().map(|&x| utile(g, pid, x)).sum::<f64>() / d.len().max(1) as f64;
            // Diana, Lunari révèle ensuite le dessus et pioche un sort
            let lunari = g.units(Some(pid), None).into_iter().any(|u| ici(g, u) && g.cname(u) == "Diana, Lunari");
            let r = if lunari { g.spec(c).type_ != "Spell" } else { utile(g, pid, c) < moy };
            Ok(idx_of(options, &Value::Bool(r)))
        }
        "predict_top" => {
            let k: Vec<f64> = options.iter().map(|o| utile(g, pid, o.obj())).collect();
            Ok(first_max(&k))
        }
        "play_location" | "token_location" => {
            let m = match (ctx.g("card").opt_obj(), ctx.g("token").opt_str()) {
                (Some(c), _) => g.spec(c).might.unwrap_or(0) as i64,
                (None, Some(t)) => crate::spec::spec(t).might.unwrap_or(0) as i64,
                _ => 0,
            };
            let mut att = 0;
            for u in g.units(Some(1 - pid), Some(Loc::Base)) {
                att += g.might(u)?.max(0);
            }
            let mut k = vec![];
            for o in options {
                let Some(Loc::Bf(b)) = o.opt_loc() else {
                    k.push(1);
                    continue;
                };
                let (mut def, mut dure) = (0, false);
                for u in g.units(Some(pid), Some(Loc::Bf(b))) {
                    def += g.might(u)?.max(0);
                    dure |= !g.has_kw(u, "Temporary")?;
                }
                // seulement des [Temporary] : elles meurent avant le score (816), le renfort garde le point
                k.push(if !dure { 3 } else if def <= att && def + m > att { 2 } else { 0 });
            }
            Ok(first_max(&k))
        }
        "tracker_targets" => {
            let mut k = vec![];
            for o in options {
                let mut v = 0;
                for x in o.opt().value.list() {
                    let Some(u) = g.obj(x.int() as u32) else { continue };
                    let p = if g.might(u)? - g.o(u).damage <= 1 { 8 } else { 1 };
                    v += if g.o(u).ctrl == pid { -p } else { p };
                }
                k.push(v);
            }
            Ok(first_max(&k))
        }
        "innovator_mode" => {
            let pioche = g.p[pid].hand.len() <= 1 && !g.golds(pid).is_empty();
            let v = if pioche { "draw" } else { "gold" };
            Ok(options.iter().position(|o| o.opt().value.opt_str() == Some(v)).unwrap_or(0))
        }
        _ => return Ok(None),
    };
    i.map(Some)
}
