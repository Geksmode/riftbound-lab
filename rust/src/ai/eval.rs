//! Évaluation d'une position (`evaluate`, valeur des unités, des cartes, des points).
#[allow(unused_imports)]
use super::*;

// ---------------------------------------------------------------------- évaluation
/// `lasting_might(g, o)` : Might sans les effets « this turn » (ils expirent avant le prochain tour).
pub fn lasting_might(g: &mut Game, o: O) -> Res<i64> {
    let mut m = g.might(o)?;
    m -= g.o(o).mods.iter().filter(|(_, d)| d.opt_str() == Some("turn")).map(|(a, _)| *a).sum::<i64>();
    Ok(m)
}

/// `holds_ambush(g, pid, spec)` : la politique garde cette carte : unité [Ambush] et pid a une unité sur un
/// battlefield (voir POL_AMBUSH).
pub fn holds_ambush(g: &Game, pid: usize, spec: &Spec) -> bool {
    if spec.type_ != "Unit" || !kw(spec, "Ambush") {
        return false;
    }
    // Rengar, Trophy Hunter : « I can be played to a battlefield where there are enemy units »
    let enemy_ok = spec.text.contains("where there are enemy units");
    g.board.iter().any(|&o| {
        let ob = g.o(o);
        is_unit_spec(g, o) && is_bf(ob.loc) && (ob.ctrl == pid || enemy_ok && ob.ctrl != pid)
    })
}

/// `open_count(g, pid)` : nombre de sorts [Action]/[Reaction] de la main que les runes PRÊTES de pid peuvent payer,
/// les moins chers d'abord. Un sort de combat compte seulement si pid a une unité sur le plateau.
pub fn open_count(g: &Game, pid: usize) -> i64 {
    let pl = &g.p[pid];
    let mut ready = pl.runes.iter().filter(|&&r| !g.r(r).exhausted).count() as i64;
    let units = g.board.iter().any(|&o| g.o(o).ctrl == pid && is_unit_spec(g, o));
    let mut costs: Vec<i64> = pl
        .hand
        .iter()
        .filter(|&&c| {
            let sp = g.spec(c);
            sp.type_ == "Spell" && (kw(sp, "Action") || kw(sp, "Reaction")) && (units || !is_trick(sp))
        })
        .map(|&c| (g.spec(c).e + g.spec(c).p) as i64)
        .collect();
    costs.sort();
    let mut n = 0;
    for k in costs {
        if k > ready {
            break;
        }
        ready -= k;
        n += 1;
    }
    n
}

/// `pid` a une unité sur un battlefield, et l'adversaire a `n` unités ou plus hors des battlefields où `pid` en a
/// (à sa base ou sur un autre battlefield) : de quoi l'attaquer à son tour. Voir cfg `open_ctx`.
pub fn held_and_threatened(g: &Game, pid: usize, n: usize) -> bool {
    let mut held: Vec<usize> = vec![];
    for &o in &g.board {
        if g.o(o).ctrl == pid && is_unit_spec(g, o) {
            if let Some(Loc::Bf(b)) = g.o(o).loc {
                if !held.contains(&b) {
                    held.push(b);
                }
            }
        }
    }
    if held.is_empty() {
        return false;
    }
    let foes = g
        .board
        .iter()
        .filter(|&&o| {
            g.o(o).ctrl != pid
                && is_unit_spec(g, o)
                && match g.o(o).loc {
                    Some(Loc::Bf(b)) => !held.contains(&b),
                    Some(Loc::Base) => true,
                    None => false,
                }
        })
        .count();
    foes >= n
}

/// Unités de `pid` en plus de la première sur chaque battlefield où `pid` a des unités et l'adversaire aucune
/// (renforts d'un battlefield tenu). Voir cfg `renfort`.
pub fn extra_defenders(g: &Game, pid: usize) -> usize {
    let mut mine = vec![0usize; g.bfs.len()];
    let mut foe = vec![false; g.bfs.len()];
    for &o in &g.board {
        if !is_unit_spec(g, o) {
            continue;
        }
        if let Some(Loc::Bf(b)) = g.o(o).loc {
            if b < mine.len() {
                if g.o(o).ctrl == pid {
                    mine[b] += 1;
                } else {
                    foe[b] = true;
                }
            }
        }
    }
    (0..mine.len()).filter(|&b| !foe[b] && mine[b] > 1).map(|b| mine[b] - 1).sum()
}

/// `is_trick(spec)` : sort [Action]/[Reaction] dont le texte change la Might « this turn ».
pub fn is_trick(spec: &Spec) -> bool {
    spec.type_ == "Spell"
        && (kw(spec, "Action") || kw(spec, "Reaction"))
        && spec.text.to_lowercase().contains("might this turn")
}

/// `point_value(p, victory, w)`
pub fn point_value(p: i64, victory: i64, w: &Ev) -> f64 {
    let old = w.pts * p as f64 + w.pts_hi * (0.max(p - (victory - 3))) as f64;
    let r = w.pts_ramp;
    if r == 0.0 || victory < 3 {
        return old;
    }
    let top = victory - 1;
    let span = victory - 2;
    let ssum = |q: i64| {
        let mut t = 0.0;
        for k in 1..=q {
            t += 1.0 + r * (k - 1) as f64 / span as f64;
        }
        t
    };
    let c = (w.pts * top as f64 + w.pts_hi * 2.0) / ssum(top);
    let q = p.min(top);
    c * ssum(q) + if p > top { old - (w.pts * top as f64 + w.pts_hi * 2.0) } else { 0.0 }
}

/// `card_value(c, w)`
pub fn card_value(g: &Game, c: O, w: &Ev) -> f64 {
    let n = g.cname(c);
    if REACTIVE.contains(&n) {
        return w.react;
    }
    let sp = g.spec(c);
    if w.react_kw != 0.0 && kw(sp, "Reaction") {
        return w.react;
    }
    w.card0 + w.card_e * sp.e.min(8) as f64
}

/// `unit_eval(g, u, w)`
pub fn unit_eval(g: &mut Game, u: O, w: &Ev) -> Res<f64> {
    let m = 0.max(lasting_might(g, u)?);
    let sp = g.spec(u);
    let mut v = w.unit0 + w.might * m as f64 + w.cost * (sp.e as f64 + 1.5 * sp.p as f64);
    if g.o(u).token && g.cname(u) == "Reflection" || g.has_kw(u, "Temporary")? {
        v = 0.4 + 0.4 * m as f64;
    }
    if g.cname(u) == "Mech" {
        v = 0.8 + 0.8 * m as f64;
    }
    if g.cname(u) == "Karthus, Eternal" {
        v += 2.5;
    }
    if g.o(u).empowered {
        v += 0.5;
    }
    if is_bf(g.o(u).loc) {
        v += w.on_bf;
    }
    Ok(v)
}

/// `GEAR_V.get(name)`
pub fn gear_v(name: &str) -> Option<f64> {
    Some(match name {
        "Zhonya's Hourglass" => 2.5,
        "Baited Hook" => 3.0,
        "Gold" => 0.9,
        "Long Sword" => 0.8,
        "Sterak's Gage" => 1.0,
        "Pendulum Blade" => 0.8,
        _ => return None,
    })
}

/// `danger(g, me)` : l'adversaire est à portée de victoire (6+ sur 8) : plus de long terme.
pub fn danger(g: &Game, me: usize) -> bool {
    g.p[1 - me].points >= g.victory - 2
}

/// `evaluate(g, me, w)` (w None : `EV`)
pub fn evaluate(g: &mut Game, me: usize, w: Option<&Ev>) -> f64 {
    evaluate_res(g, me, w).expect("GameOver pendant evaluate")
}

pub(super) fn evaluate_res(g: &mut Game, me: usize, w: Option<&Ev>) -> Res<f64> {
    let cf = conf();
    let w = w.unwrap_or(&cf.ev);
    if let Some(win) = g.winner {
        let t = if cf.tempo { 25.0 * g.turn_no as f64 } else { 0.0 }; // gagner tôt, perdre le plus tard possible
        if win == me as i64 {
            return Ok(10000.0 - t);
        }
        if win == 1 - me as i64 {
            return Ok(-10000.0 + t);
        }
        return Ok(0.0);
    }
    if w.val != 0 {
        return valeur::note(g, me, w.val);
    }
    let mut s = 0.0;
    let commun = w;
    if let Some(a) = &commun.actif {
        s += if g.tp == me { -a.1 } else { a.1 };
    }
    for (pid, sign) in [(me, 1.0), (1 - me, -1.0)] {
        // cfg `ev_fin` : poids du joueur dont c'est le tour
        let w = match &commun.actif {
            Some(a) if g.tp == pid => &a.0,
            _ => commun,
        };
        let mut v = point_value(g.p[pid].points, g.victory, w);
        let mut held = 0;
        for b in &g.bfs {
            if b.ctrl == Some(pid) {
                v += w.bf;
                held += 1;
                if let Some(fd) = b.facedown() {
                    if g.o(fd).owner == pid {
                        v += w.fd;
                    }
                }
            }
        }
        if cf.tempo && held > 0 && g.p[pid].points >= g.victory - 1 {
            v += w.hold_win; // tenue gagnante au début de son prochain tour
        }
        for o in g.board.clone() {
            if g.o(o).ctrl != pid {
                continue;
            }
            if is_unit_spec(g, o) {
                v += unit_eval(g, o, w)?;
            } else {
                v += gear_v(g.cname(o)).unwrap_or(1.0);
            }
        }
        // sum(card_value(c, w) for c in pl.hand) : `sum` de Python (3.12+) compense les erreurs d'arrondi
        let hs = fsum(g.p[pid].hand.iter().map(|&c| card_value(g, c, w)));
        v += hs;
        if w.trick != 0.0 && g.board.iter().any(|&o| g.o(o).ctrl == pid && is_unit_spec(g, o)) {
            let nr = g.p[pid].runes.len() as i64;
            let n = g.p[pid]
                .hand
                .iter()
                .filter(|&&c| is_trick(g.spec(c)) && (g.spec(c).e + g.spec(c).p) as i64 <= nr)
                .count();
            v += w.trick * n as f64;
        }
        if let Some(ah) = w.amb_hold.filter(|&x| x != 0.0) {
            // (2026-10-28, voir POL_AMBUSH) une unité [Ambush] gardée en main là où elle peut servir, et payable
            let nr = g.p[pid].runes.len() as i64;
            for &c in &g.p[pid].hand {
                let sp = g.spec(c);
                if (sp.e + sp.p) as i64 <= nr && holds_ambush(g, pid, sp) {
                    v += ah * (w.unit0 + w.might * sp.might.unwrap_or(0) as f64 + w.cost * (sp.e as f64 + 1.5 * sp.p as f64));
                }
            }
        }
        v += w.rune * g.p[pid].runes.len() as f64;
        if g.o(g.p[pid].legend).empowered {
            v += w.leg_emp;
        }
        v += w.xp * g.p[pid].xp as f64;
        if g.p[pid].deck.len() < 3 {
            v -= w.deck_low;
        }
        s += sign * v;
    }
    Ok(s)
}
