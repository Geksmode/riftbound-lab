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
//! Règles du 2026-12-22 (marques de l'utilisateur et replays, `docs/wiki/pages/nuit-2026-12-22.md`) :
//! - `h_truc` = x   : un sort de combat (Might « this turn », étourdir) joué en phase principale, sans showdown, coûte x
//!                    (la moitié s'il fait piocher). Humains : 28 % de ces sorts avant un showdown (151 sorts, 77 replays),
//!                    niveau 8 : 56 % (40 sorts) ;
//! - `h_ordre`      : attaquer d'abord, jouer le sort de combat pendant le showdown (`SearchAgent::ordre`) ;
//! - `h_offre` = x  : déplacer une unité adverse vers un battlefield où l'on n'a personne lui offre une conquête : coûte x ;
//! - `h_menace` = x : fin de tour sans simulation : coûte x si l'adversaire peut gagner à son prochain tour par ses
//!                    conquêtes, à Might imprimée au plateau (`menace`).
//! Règles tirées de 34 vidéos de tournois d'après ban (2026-12-22, `docs/wiki/pages/nuit-2026-12-22.md`) :
//! - `h_replan` (recherche.rs)   : chercher à nouveau après une pioche ou une réaction ; piocher d'abord ;
//! - `h_contre` (politique.rs)   : l'adversaire simulé contre les gros sorts hors showdown ;
//! - `h_men_mix`                : lire `h_menace` même quand `h_mix` est allumé (oubli du 2026-12-22 : retour avant le test) ;
//! - `h_cle` = x                 : fin de tour, coûte x par unité clé prenable (`cles_exposees`) ;
//! - `h_garde` = x               : garder son dernier contre pour le sort qui compte (`garde_contre`) ;
//! - `h_mix` = m (recherche.rs)  : part de la note prise après un tour adverse simulé, bornée.
//! Équipements [Quick-Draw] à bonus de Might (Long Sword, Sterak's Gage ; 2026-12-24, demande de l'utilisateur) :
//! - `epee_garde` : garder l'équipement en main pour un showdown où l'on a une unité, ou pour répondre à une carte adverse qui
//!                  vise une de ses unités (`epee_utile`), au lieu de l'abattre en phase principale ;
//! - `epee_cible` : en réponse à des dégâts, l'attacher à l'unité qu'il sauve (`cible_epee`).
//! Runeblade Anvil (2026-12-25, demande de l'utilisateur ; 8 cartes bannies jouées sur 59 dans 64 parties du niveau 8 allégé) :
//! - `enclume` = x : ne déclencher l'Anvil que si une part x du deck au moins reste payable après (`enclume_utile`),
//!                   la déclencher d'abord (`enclume_dabord`), chercher à
//!                   nouveau dès qu'une carte bannie devient jouable (`bannies`, recherche.rs) au lieu de suivre la suite prévue.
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
    let (truc, offre) = (cfg.num("h_truc", 0.0), cfg.num("h_offre", 0.0));
    let garde = cfg.num("h_garde", 0.0);
    if !(dk || nu || mo || truc != 0.0 || offre != 0.0 || garde != 0.0) {
        return Ok(0.0);
    }
    let Some(c) = played(g, a) else { return Ok(0.0) };
    let opp = 1 - me;
    let sp = g.spec(c);
    let ab = cfg.truthy("vod_cles", false);
    let mut v = 0.0;
    if truc != 0.0 && g.sd.is_none() && g.chain.is_empty() && sort_de_combat(g, c) {
        v -= if sp.text.to_lowercase().contains("draw 1") { truc / 2.0 } else { truc };
    }
    if offre != 0.0 && offre_conquete(g, me, a) {
        v -= offre;
    }
    if garde != 0.0 {
        v += garde * garde_contre(g, me, a);
    }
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
        let corr = cfg.truthy("cle2", false); // le power se paie aussi avec une rune épuisée ; runes adverses redressées à son tour
        let reste = ready(g, me) - if corr { sp.e } else { sp.e + sp.p } as i64;
        let runes = if corr { g.p[opp].runes.len() as i64 } else { ready(g, opp) };
        if runes >= 2 && !g.p[opp].hand.is_empty() && reste < 1 {
            v -= BONUS;
        }
    }
    Ok(v)
}

/// Sort jouable en showdown ([Action] ou [Reaction]) qui ne compte que pour un combat : Might « this turn » ou étourdir.
pub fn sort_de_combat(g: &Game, c: O) -> bool {
    let sp = g.spec(c);
    let t = sp.text.to_lowercase();
    sp.type_ == "Spell"
        && (t.contains("[action]") || t.contains("[reaction]"))
        && (t.contains("might this turn") || t.contains("stun") || t.contains("swap the might"))
}

/// L'action joue un sort de combat depuis la main.
pub fn est_sort_de_combat(g: &Game, a: &Value) -> bool {
    played(g, a).is_some_and(|c| sort_de_combat(g, c))
}

/// Unités et destination d'une action « move ». `uids` (cfg `ordre2`, 2026-12-23) : l'action porte des numéros d'objets, pas
/// des objets ; sans lui la liste est toujours vide, et `h_ordre` ne retient jamais un bonus de Might sur un attaquant.
fn mouvement(g: &Game, a: &Value, uids: bool) -> Option<(Vec<O>, crate::value::Loc)> {
    let l = a.list();
    let us = match l.get(1)? {
        Value::List(x) | Value::Tuple(x) if uids => x.iter().filter_map(|u| g.obj(crate::actions::as_uid(u)?)).collect(),
        Value::List(x) | Value::Tuple(x) => x.iter().filter_map(|u| u.opt_obj()).collect(),
        _ => vec![],
    };
    Some((us, l.get(2)?.opt_loc()?))
}

/// Le sort `a` vise une unité du déplacement `mv` ou une unité déjà au battlefield attaqué.
pub fn sert_a_l_attaque(g: &Game, a: &Value, mv: &Value, uids: bool) -> bool {
    let Some((us, dest)) = mouvement(g, mv, uids) else { return false };
    let tg = targets(g, a);
    crate::value::is_bf(Some(dest)) && !tg.is_empty() && tg.iter().all(|&u| us.contains(&u) || g.o(u).loc == Some(dest))
}

/// Même carte, jouée du même endroit, sur les mêmes cibles.
pub fn meme_carte_et_cibles(a: &Value, b: &Value) -> bool {
    let tg = |x: &Value| match x.list().get(3) {
        Some(Value::Map(m)) => m.get("tg").cloned(),
        _ => None,
    };
    kind(a) == "play" && kind(b) == "play" && a.list().get(1) == b.list().get(1) && tg(a) == tg(b)
}

/// Showdown en cours : toutes les cibles y sont, et il reste une unité adverse à combattre.
pub fn utile_au_showdown(g: &Game, me: usize, a: &Value) -> bool {
    let tg = targets(g, a);
    let Some(loc) = tg.first().and_then(|&u| g.o(u).loc) else { return false };
    crate::value::is_bf(Some(loc)) && tg.iter().all(|&u| g.o(u).loc == Some(loc)) && !g.units(Some(1 - me), Some(loc)).is_empty()
}

/// L'action joue une carte de la main qui fait piocher tout de suite, hors sort de combat.
pub fn fait_piocher(g: &Game, a: &Value) -> bool {
    played(g, a).is_some_and(|c| {
        let t = g.spec(c).text.to_lowercase();
        !sort_de_combat(g, c) && (t.contains("when you play me, draw") || t.contains("when you play this, draw") || g.spec(c).type_ == "Spell" && t.contains("draw "))
    })
}

/// `h_cle` (12 matchs de pros) : en fin de tour, nombre d'unités clés de `me` seules face à une Might adverse supérieure
/// sur leur battlefield (+2 si l'adversaire a 2 runes et une carte), sans réaction payable. Rien si tenir gagne la partie.
/// `corr` (cfg `cle2`, 2026-12-23) : les runes adverses se redressent toutes à son tour, et seules peuvent venir ses unités de la
/// base ou qui ont [Ganking].
pub fn cles_exposees(g: &mut Game, me: usize, corr: bool) -> Res<i64> {
    let opp = 1 - me;
    if crate::ai::open_count(g, me) > 0 || g.p[me].points >= g.victory - 1 {
        return Ok(0);
    }
    let cles = crate::plans_legendes::cles_table(legend(g, me), true);
    let runes = if corr { g.p[opp].runes.len() as i64 } else { ready(g, opp) };
    let sur = if runes >= 2 && !g.p[opp].hand.is_empty() { 2 } else { 0 };
    let mut n = 0;
    for b in 0..g.bfs.len() {
        let loc = crate::value::Loc::Bf(b);
        let us = g.units(Some(me), Some(loc));
        let k = us.iter().filter(|&&u| cles.contains(&g.cname(u))).count() as i64;
        if k == 0 {
            continue;
        }
        let mut d = 0;
        for &u in &us {
            d += g.might(u)?.max(0);
        }
        let mut a = sur;
        for u in g.units(Some(opp), None) {
            if g.o(u).loc != Some(loc) && (!corr || g.o(u).loc == Some(crate::value::Loc::Base) || g.has_kw(u, "Ganking")?) {
                a += g.might(u)?.max(0);
            }
        }
        if a > d {
            n += k;
        }
    }
    Ok(n)
}

/// `h_garde` (13 matchs de pros) : l'action est le seul contre de la main ; malus si le sort adverse ne compte pas, bonus
/// s'il compte et que l'adversaire ne peut pas le rejouer.
fn garde_contre(g: &Game, me: usize, a: &Value) -> f64 {
    let Some(Value::Map(m)) = a.list().get(3) else { return 0.0 };
    let Some(Value::Int(id)) = m.get("item") else { return 0.0 };
    let Some(&it) = g.chain.iter().find(|&&i| g.it(i).id as i64 == *id as i64) else { return 0.0 };
    let i = g.it(it);
    let Some(c) = i.card.filter(|_| i.ctrl != me && i.kind == "spell") else { return 0.0 };
    let contres = g.p[me].hand.iter().filter(|&&h| g.spec(h).type_ == "Spell" && g.spec(h).text.contains("Counter")).count();
    if contres != 1 {
        return 0.0;
    }
    let sp = g.spec(c);
    let cles = crate::plans_legendes::cles_table(legend(g, me), true);
    let mes: Vec<O> = i.targets.iter().filter_map(|t| t.0).filter_map(|u| g.obj(u)).filter(|&u| g.o(u).ctrl == me).collect();
    let compte = sp.e + sp.p >= 5 || mes.len() >= 2 || mes.iter().any(|&u| cles.contains(&g.cname(u))) || g.sd.is_some();
    if !compte {
        -3.0
    } else if ready(g, 1 - me) < sp.e as i64 {
        1.5
    } else {
        0.0
    }
}

/// Le coup déplace une unité adverse vers un battlefield qu'elle ne contrôle pas et où `me` n'a aucune unité.
fn offre_conquete(g: &Game, me: usize, a: &Value) -> bool {
    let Some(Value::Map(m)) = a.list().get(3) else { return false };
    let Some(vers @ crate::value::Loc::Bf(b)) = m.get("dest").and_then(|d| d.opt_loc()) else { return false };
    let Some(bf) = g.bfs.get(b) else { return false };
    targets(g, a).iter().any(|&u| g.o(u).ctrl != me && g.o(u).loc != Some(vers)) && bf.ctrl != Some(1 - me) && g.units(Some(me), Some(vers)).is_empty()
}

/// `h_menace` : début de la phase principale adverse. Vrai si l'adversaire peut prendre dans ce tour tous les battlefields
/// qu'il n'a pas encore marqués et arriver ainsi à la victoire (règle du dernier point : tous les battlefields
/// marqués). Might actuelle, sans les cartes en main : une menace visible au plateau.
pub fn menace(g: &mut Game, me: usize) -> Res<bool> {
    let opp = 1 - me;
    let libres: Vec<usize> = (0..g.bfs.len()).filter(|&b| !g.bfs[b].scored.contains(&opp)).collect();
    if g.winner.is_some() || libres.is_empty() || g.p[opp].points + (libres.len() as i64) < g.victory {
        return Ok(false);
    }
    peut_prendre(g, me, &libres)
}

/// Même question en fin de tour de `me` : l'adversaire marquera d'abord ce qu'il tient.
pub fn menace_brute(g: &mut Game, me: usize) -> Res<bool> {
    let opp = 1 - me;
    let tenus = g.bfs.iter().filter(|b| b.ctrl == Some(opp)).count() as i64;
    let libres: Vec<usize> = (0..g.bfs.len()).filter(|&b| g.bfs[b].ctrl != Some(opp)).collect();
    let pts = g.p[opp].points + tenus;
    if pts >= g.victory {
        return Ok(true);
    }
    if libres.is_empty() || pts + (libres.len() as i64) < g.victory {
        return Ok(false);
    }
    peut_prendre(g, me, &libres)
}

/// Les unités adverses de la base peuvent prendre ensemble tous les battlefields `libres` (Might strictement supérieure).
pub fn peut_prendre(g: &mut Game, me: usize, libres: &[usize]) -> Res<bool> {
    let opp = 1 - me;
    let mut def = vec![];
    for &b in libres {
        let mut d = 0;
        for u in g.units(Some(me), Some(crate::value::Loc::Bf(b))) {
            d += g.might(u)?.max(0);
        }
        def.push(d);
    }
    let mut att = vec![];
    for u in g.units(Some(opp), Some(crate::value::Loc::Base)) {
        if !g.o(u).exh {
            att.push(g.might(u)?.max(0));
        }
    }
    att.truncate(10);
    // chaque attaquant va vers un des battlefields libres (ou reste) : essai de toutes les répartitions
    fn essai(att: &[i64], i: usize, s: &mut Vec<(i64, usize)>, def: &[i64]) -> bool {
        if s.iter().zip(def).all(|(&(m, n), &d)| n > 0 && m >= d && (m > d || d == 0)) {
            return true;
        }
        if i == att.len() {
            return false;
        }
        for b in 0..def.len() {
            s[b].0 += att[i];
            s[b].1 += 1;
            let r = essai(att, i + 1, s, def);
            s[b].0 -= att[i];
            s[b].1 -= 1;
            if r {
                return true;
            }
        }
        essai(att, i + 1, s, def)
    }
    Ok(essai(&att, 0, &mut vec![(0, 0); def.len()], &def))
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

/// Équipement [Quick-Draw] (819) dont le bonus de Might est connu.
pub fn est_epee(g: &Game, c: O) -> bool {
    let n = g.cname(c);
    crate::spec::equip_bonus(n) > 0 && crate::cards::impl_of(n).is_some_and(|i| i.quickdraw)
}

/// Une unité de `me` est au showdown ouvert, ou une carte adverse de la chaîne vise une de ses unités.
fn moment_epee(g: &Game, me: usize) -> bool {
    if g.sd.as_ref().is_some_and(|s| !g.units(Some(me), Some(crate::value::Loc::Bf(s.bf))).is_empty()) {
        return true;
    }
    g.chain.iter().any(|&i| {
        let it = g.it(i);
        it.ctrl != me && it.targets.iter().filter_map(|t| t.0).filter_map(|u| g.obj(u)).any(|u| g.o(u).ctrl == me && g.o(u).loc.is_some())
    })
}

/// `epee_garde` : ce coup n'est pas un équipement [Quick-Draw] joué de la main sans combat ni menace.
pub fn epee_utile(cfg: &Cfg, g: &Game, me: usize, a: &Value) -> bool {
    if kind(a) != "play" || !cfg.truthy("epee_garde", false) {
        return true;
    }
    !played(g, a).is_some_and(|c| est_epee(g, c)) || moment_epee(g, me)
}

/// `epee_garde` et `enclume` : ce coup n'est pas écarté.
pub fn coup_utile(cfg: &Cfg, g: &Game, me: usize, a: &Value) -> bool {
    epee_utile(cfg, g, me, a) && enclume_utile(cfg, g, me, a)
}

const ENCLUME: &str = "Runeblade Anvil";
const INTENDANT: &str = "Legion Quartermaster";

/// Uids des cartes que `me` peut jouer depuis le bannissement (Runeblade Anvil ; Akali, Brash).
pub fn bannies(g: &Game, me: usize) -> std::collections::BTreeSet<i64> {
    let e = g.effects.iter().filter(|e| e.d.g("kind").opt_str() == Some("play_banished") && e.d.g("pid") == Value::from(me));
    e.map(|e| e.d.g("uid").int()).collect()
}

/// Ce coup de `me` déclenche l'Anvil : la poser, la tuer, ou jouer Legion Quartermaster en la reprenant. Rend (énergie payée, vient
/// du bannissement).
fn declenche(g: &Game, me: usize, a: &Value) -> Option<(i64, bool)> {
    let k = kind(a);
    let &Value::Int(uid) = a.list().get(1)? else { return None }; // la légende est (« legend », joueur)
    let meme = |c: &O| Value::from(g.o(*c).uid) == Value::Int(uid);
    if k == "act" {
        // (`Game::obj` ne voit que le plateau) ; la rune Fury se recycle même épuisée (164.2)
        return g.obj(uid as u32).filter(|&c| g.cname(c) == ENCLUME).map(|_| (2, false));
    }
    if k != "play" {
        return None;
    }
    let ban = g.p[me].banish.iter().copied().find(|c| meme(c));
    let c = ban.or_else(|| g.p[me].hand.iter().copied().find(|c| meme(c)))?;
    let e = g.spec(c).e as i64;
    if g.cname(c) == ENCLUME {
        // Ornn's Forge : le premier gear du tour coûte 1 de moins
        let forge = g.hist.gear_played[me] == 0 && g.bfs.iter().any(|b| b.name == "Ornn's Forge" && b.ctrl == Some(me));
        return Some(((e - forge as i64).max(0), ban.is_some()));
    }
    let Some(Value::Map(m)) = a.list().get(3) else { return None };
    let rend = m.get("ret_gear").and_then(|u| if let Value::Int(u) = u { g.obj(*u as u32) } else { None });
    (g.cname(c) == INTENDANT && rend.is_some_and(|x| g.cname(x) == ENCLUME)).then_some((e, ban.is_some()))
}

/// Part du reste du deck (composition connue du joueur, ordre inconnu) jouable ce tour après avoir payé `cout`.
fn part_jouable(g: &Game, me: usize, cout: i64) -> f64 {
    let (reste, runes) = (g.p[me].pool_e as i64 + ready(g, me) - cout, g.p[me].runes.len() as i64);
    let deck = &g.p[me].deck;
    let jouables = deck.iter().filter(|&&d| {
        let sp = g.spec(d);
        let t = sp.text.to_lowercase();
        let e = sp.e as i64 - if t.contains("[legion]") && t.contains("i cost 2 energy less") { 2 } else { 0 }; // une carte vient d'être jouée
        e <= reste && sp.p as i64 <= runes && !(sp.type_ == "Spell" && t.contains("counter")) // un contre attend le sort adverse
    });
    jouables.count() as f64 / deck.len().max(1) as f64
}

/// `enclume` = x : la carte bannie n'est jouable que jusqu'à la fin du tour, donc poser ou tuer l'Anvil attend qu'une part x au
/// moins du reste du deck soit payable avec ce qui reste. Exceptions : la poser pour que Legion Quartermaster, en main, ait un gear
/// à reprendre ; l'Anvil elle-même bannie, perdue si elle attend. Quartermaster n'est pas retenu (son corps vaut son prix), mais
/// `enclume_dabord` le fait jouer tant qu'il reste de quoi payer la suite.
pub fn enclume_utile(cfg: &Cfg, g: &Game, me: usize, a: &Value) -> bool {
    let k = kind(a);
    if k != "play" && k != "act" {
        return true;
    }
    let x = cfg.num("enclume", 0.0);
    if x <= 0.0 {
        return true;
    }
    // le déclenchement de l'Anvil attend sur la chaîne, sans carte adverse : ne rien dépenser avant d'avoir vu la carte bannie
    if g.chain.iter().any(|&i| g.it(i).name.starts_with(ENCLUME)) && g.chain.iter().all(|&i| g.it(i).ctrl == me) {
        return false; // « pass » reste
    }
    let Some((cout, bannie)) = declenche(g, me, a) else { return true };
    if g.p[me].deck.is_empty() {
        return false; // Burn Out : un point à l'adversaire (431.1.b)
    }
    let pose = k == "play" && cout < 3;
    if k == "play" && (bannie || !pose) || pose && g.gear(Some(me)).is_empty() && g.p[me].hand.iter().any(|&h| g.cname(h) == INTENDANT) {
        return true;
    }
    part_jouable(g, me, cout) >= x
}

/// `enclume` : bonus d'une suite qui déclenche l'Anvil tôt dans le tour, quand la carte bannie a de bonnes chances d'être payable
/// (même idée que `h_replan`, qui pioche d'abord). 0 sans le réglage.
pub fn enclume_dabord(cfg: &Cfg, g: &Game, me: usize, a: &Value, rang: usize) -> f64 {
    let x = cfg.num("enclume", 0.0);
    if x <= 0.0 {
        return 0.0;
    }
    match declenche(g, me, a) {
        Some((cout, _)) if part_jouable(g, me, cout) >= x => (BONUS - 0.3 * rang as f64).max(0.0),
        _ => 0.0,
    }
}

/// Dégâts « Deal N » du texte d'une carte (0 : pas de nombre fixe).
fn degats_texte(t: &str) -> i64 {
    let t = t.to_lowercase();
    t.split("deal ").nth(1).map_or(0, |r| r.chars().take_while(|c| c.is_ascii_digit()).collect::<String>().parse().unwrap_or(0))
}

/// `epee_cible` : l'unité la plus chère que le bonus de l'équipement sauve des sorts adverses en attente. None : choix habituel.
pub fn cible_epee(cfg: &Cfg, g: &mut Game, pid: usize, kind: &str, options: &[Value], gear: Option<O>) -> Res<Option<usize>> {
    if kind != "equip_target" || !cfg.truthy("epee_cible", false) {
        return Ok(None);
    }
    let bonus = gear.map_or(0, |c| crate::spec::equip_bonus(g.cname(c))) as i64;
    let mut coups: Vec<(O, i64)> = vec![];
    for &i in &g.chain {
        let it = g.it(i);
        let Some(c) = it.card.filter(|_| it.ctrl != pid) else { continue };
        let n = degats_texte(&g.spec(c).text);
        coups.extend(it.targets.iter().filter_map(|t| t.0).filter_map(|u| g.obj(u)).map(|u| (u, n)));
    }
    let mut best: Option<(i32, usize)> = None;
    for (i, o) in options.iter().enumerate() {
        let Some(u) = o.opt_obj() else { continue };
        let d: i64 = coups.iter().filter(|x| x.0 == u).map(|x| x.1).sum();
        let reste = g.might(u)? - g.o(u).damage as i64 - d;
        let prix = g.spec(u).e + g.spec(u).p;
        if d > 0 && reste <= 0 && reste + bonus > 0 && best.is_none_or(|b| prix > b.0) {
            best = Some((prix, i));
        }
    }
    Ok(best.map(|b| b.1))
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
