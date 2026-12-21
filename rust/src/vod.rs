//! Règles de jeu tirées des VOD de tournois d'après ban (2026-12-09, `docs/wiki/pages/vod-humains.md`) : 1 072 fiches
//! « situation, coup, raison » sur 48 parties ; une règle n'est retenue que si le coup revient dans au moins 3 parties.
//! Chaque règle a son interrupteur de cfg, éteint par défaut (les parties sans interrupteur sont inchangées) :
//! - `vod_sab`    : Sabotage / Decree of Strength recyclent la carte d'interaction (removal, contre) plutôt que la
//!                  plus chère ;
//! - `vod_dk`     : ne pas tuer par un sort une unité qui se venge en mourant (Glasc Mixologist, Rift Herald ; toute
//!                  unité [Deathknell] quand l'adversaire a Karthus, Eternal) ; la renvoyer en main est préféré ;
//! - `vod_nu`     : ne pas poser une unité clé sans runes pour la protéger quand l'adversaire peut payer un removal ;
//! - `vod_moteur` : un sort sur une unité adverse vise de préférence une unité clé du plan adverse ;
//! - `vod_sc`     : Star-Crossed propose tous ses alliés (pas seulement les 2 de plus faible valeur) ;
//! - `vod_lache`  : en réponse à l'adversaire, ne pas payer un sort pour sauver une petite unité (coût 2 ou moins).
//! Les règles ne lisent que ce que voit le joueur (runes prêtes et taille de la main adverses, plateau, main révélée).

use crate::ai::Cfg;
use crate::game::{Game, Res, O};
use crate::value::Value;

/// Bonus ou malus d'un coup : même ordre de grandeur que les plans de légende (`plans.rs`, 1,5 à 4).
pub const BONUS: f64 = 1.5;

/// Unités dont la mort rapporte à l'adversaire (vu dans 4 parties contre LeBlanc et Mordekaiser).
pub const VENGEUSES: [&str; 2] = ["Glasc Mixologist", "Rift Herald"];

fn ready(g: &Game, pid: usize) -> i64 {
    g.p[pid].runes.iter().filter(|&&r| !g.r(r).exhausted).count() as i64
}

fn kind(a: &Value) -> &str {
    match a {
        Value::Tuple(x) | Value::List(x) => x.first().and_then(|k| k.opt_str()).unwrap_or(""),
        _ => "",
    }
}

/// Carte de la main jouée par l'action « play ».
fn played(g: &Game, a: &Value) -> Option<O> {
    if kind(a) != "play" {
        return None;
    }
    match a.list().get(1) {
        Some(Value::Int(u)) => crate::plans::card_of(g, *u),
        _ => None,
    }
}

/// Cibles (`a[3]["tg"]`) d'une action.
fn targets(g: &Game, a: &Value) -> Vec<O> {
    let Some(Value::Map(m)) = a.list().get(3) else { return vec![] };
    match m.get("tg") {
        Some(Value::List(x)) | Some(Value::Tuple(x)) => x
            .iter()
            .filter_map(|u| match u {
                Value::Int(i) => g.obj(*i as u32),
                _ => None,
            })
            .collect(),
        _ => vec![],
    }
}

fn is_bounce(g: &Game, c: O) -> bool {
    let t = g.spec(c).text.to_lowercase();
    t.contains("return") && t.contains("hand")
}

fn has_deathknell(g: &Game, u: O) -> bool {
    g.impl_o(u).is_some_and(|im| !im.deathknell.is_none())
}

fn legend(g: &Game, pid: usize) -> &str {
    g.p[pid].legend_name.as_str()
}

/// Unité adverse « vengeresse » au sens de `vod_dk`.
fn vengeuse(g: &Game, me: usize, u: O) -> bool {
    if g.o(u).ctrl == me {
        return false;
    }
    let karthus = g.board.iter().any(|&o| g.o(o).ctrl != me && g.cname(o) == "Karthus, Eternal");
    VENGEUSES.contains(&g.cname(u)) || karthus && has_deathknell(g, u)
}

/// Bonus des règles `vod_dk`, `vod_nu`, `vod_moteur` pour l'action `a` de `me` (ajouté à `prior_of`).
pub fn prior(cfg: &Cfg, g: &Game, me: usize, a: &Value) -> Res<f64> {
    let dk = cfg.truthy("vod_dk", false);
    let nu = cfg.truthy("vod_nu", false);
    let mo = cfg.truthy("vod_moteur", false);
    if !(dk || nu || mo) {
        return Ok(0.0);
    }
    let Some(c) = played(g, a) else { return Ok(0.0) };
    let opp = 1 - me;
    let sp = g.spec(c);
    let ab = cfg.truthy("vod_cles", false);
    let mut v = 0.0;
    if sp.type_ == "Spell" {
        let bounce = is_bounce(g, c);
        let karthus = g.board.iter().any(|&o| g.o(o).ctrl == opp && g.cname(o) == "Karthus, Eternal");
        let cles_adv = crate::plans_legendes::cles_table(legend(g, opp), ab);
        for u in targets(g, a) {
            if g.o(u).ctrl == me {
                continue;
            }
            let veng = vengeuse(g, me, u);
            if dk && veng {
                v += if bounce { 0.5 * BONUS } else if karthus { -2.0 * BONUS } else { -BONUS };
            }
            if mo && !veng && cles_adv.contains(&g.cname(u)) {
                v += BONUS;
            }
        }
    } else if nu && sp.type_ == "Unit" && crate::plans_legendes::cles_table(legend(g, me), ab).contains(&g.cname(c)) {
        let reste = ready(g, me) - (sp.e + sp.p) as i64;
        if ready(g, opp) >= 2 && !g.p[opp].hand.is_empty() && reste < 1 {
            v -= BONUS;
        }
    }
    Ok(v)
}

/// Carte d'interaction : un sort ou une réaction qui vise, abîme, étourdit, renvoie ou contre une unité ou un sort.
fn interaction(g: &Game, c: O) -> bool {
    let t = g.spec(c).text.to_lowercase();
    ["kill", "damage", "deal ", "stun", "return", "counter", "enemy unit", "banish"].iter().any(|k| t.contains(k))
}

/// Choix de `vod_sab` (Sabotage, Decree of Strength) : la première carte d'interaction dans l'ordre proposé (coût
/// décroissant), sinon None (règle par défaut : la plus chère).
pub fn choose(cfg: &Cfg, g: &Game, kind: &str, options: &[Value]) -> Option<usize> {
    if !(kind == "sabotage" || kind == "decree_strength") || !cfg.truthy("vod_sab", false) {
        return None;
    }
    options.iter().position(|o| o.opt_obj().is_some_and(|c| interaction(g, c)))
}

/// Comptage de `vod_sab` (appelé par l'agent avant son choix, si `log_on`).
pub fn log_choose(g: &Game, kind: &str, options: &[Value]) {
    if kind == "sabotage" || kind == "decree_strength" {
        stat("vod_sab situations");
        if options.iter().position(|o| o.opt_obj().is_some_and(|c| interaction(g, c))).is_some_and(|i| i != 0) {
            stat("vod_sab la carte la plus chère n'est pas une interaction (la règle change le choix)");
        }
    }
}

/// `vod_lache` : en réponse à une carte adverse, retire les sorts de la main qui ne visent que des petites unités à soi
/// (coût 2 ou moins). « pass » et les autres coups restent ; si tout est retiré, rien n'est retiré.
pub fn filtre_reactions(cfg: &Cfg, g: &Game, me: usize, opts: Vec<Value>) -> Vec<Value> {
    if !cfg.truthy("vod_lache", false) {
        return opts;
    }
    let adverse = g.chain.last().is_some_and(|&it| g.it(it).ctrl == 1 - me);
    if !adverse {
        return opts;
    }
    let keep: Vec<Value> = opts
        .iter()
        .filter(|a| {
            let Some(c) = played(g, a) else { return true };
            if g.spec(c).type_ != "Spell" {
                return true;
            }
            let tg = targets(g, a);
            // petite unité à soi, sauf la dernière qui tient un battlefield (la sauver empêche une conquête)
            let petit = |u: O| {
                let s = g.spec(u);
                let seule_au_bf = match g.o(u).loc {
                    Some(l) if crate::value::is_bf(Some(l)) => g.units(Some(me), Some(l)).len() == 1,
                    _ => false,
                };
                g.o(u).ctrl == me && s.type_ == "Unit" && s.e + s.p <= 2 && !seule_au_bf
            };
            tg.is_empty() || !tg.iter().all(|&u| petit(u))
        })
        .cloned()
        .collect();
    if keep.is_empty() {
        opts
    } else {
        keep
    }
}

// ------------------------------------------------------------------------------------------------ comptage
// `RB_VOD_LOG=1` : compte, aux décisions réelles, les situations de chaque règle et les coups que la règle
// changerait (outil `examples/vod_compte.rs`). Sans la variable, rien n'est compté.

static STATS: std::sync::Mutex<std::collections::BTreeMap<String, i64>> =
    std::sync::Mutex::new(std::collections::BTreeMap::new());

pub fn log_on() -> bool {
    static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    *ON.get_or_init(|| std::env::var("RB_VOD_LOG").is_ok_and(|v| v != "0"))
}

pub fn stat(k: &str) {
    *STATS.lock().unwrap().entry(k.to_string()).or_default() += 1;
}

pub fn stats() -> std::collections::BTreeMap<String, i64> {
    STATS.lock().unwrap().clone()
}

fn seul(k: &str) -> Cfg {
    let mut c = Cfg::new();
    c.set(k, crate::ai::CfgV::Num(1.0));
    c
}

/// Décision réelle `d` (options `opts`) où l'agent a choisi `a`.
pub fn log_decision(g: &Game, me: usize, kind_d: &str, opts: &[Value], a: &Value) -> Res<()> {
    for r in ["vod_dk", "vod_nu", "vod_moteur"] {
        let c = seul(r);
        let mut any = false;
        let mut best = f64::MIN;
        for o in opts {
            let p = prior(&c, g, me, o)?;
            any |= p != 0.0;
            best = best.max(p);
        }
        if any {
            stat(&format!("{r} situations"));
            let pa = prior(&c, g, me, a)?;
            if pa < 0.0 {
                stat(&format!("{r} coup choisi avec malus (erreur humaine)"));
            }
            if pa < best {
                stat(&format!("{r} un autre coup avait un meilleur bonus"));
            }
        }
    }
    if kind_d != "main" {
        let f = filtre_reactions(&seul("vod_lache"), g, me, opts.to_vec());
        if f.len() < opts.len() {
            stat("vod_lache situations");
            if !f.contains(a) {
                stat("vod_lache coup choisi retiré par la règle (erreur humaine)");
            }
        }
    }
    if let Some(c) = played(g, a) {
        if g.cname(c) == "Star-Crossed" {
            stat("vod_sc Star-Crossed joué");
            let n = g.units(Some(me), None).len();
            if n > 2 {
                stat("vod_sc joué avec plus de 2 alliés (la règle ajoute des choix)");
            }
        }
    }
    Ok(())
}
