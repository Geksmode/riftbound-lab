//! Préférences des humains (mini-Maia, 2026-12-22, `docs/wiki/pages/mini-maia.md`) : penchant ajouté à la recherche.
//! Un logit conditionnel appris sur les tours de replays Rift Atlas (`outils::prefs`, `riftbound/engine/humain/apprend.py`)
//! dit, parmi les fins de tour possibles, laquelle un humain choisit. cfg `h_humain` = x ajoute x fois ce score à la note
//! d'une suite qui finit le tour. La recherche, les règles et la note de position ne changent pas.
#[allow(unused_imports)]
use super::*;

/// Critères vus en fin de tour : ceux de la note de position (camp de `me` moins camp adverse), puis `PLUS`.
pub const CLES: [&str; 11] = ["pts", "bf", "unit0", "might", "cost", "on_bf", "card0", "card_e", "react", "rune", "trick"];

/// Poids appris (ordre : `CLES`, puis `PLUS`), en unités de logit.
///
/// 2026-12-22 : 698 tours de 134 replays (novembre et décembre 2026). Appris sur novembre seul et jugé sur décembre, jamais
/// vu : log-loss 2,342 contre 2,464 pour la note de position (écart apparié -0,122 ± 0,027).
#[rustfmt::skip]
pub const POIDS: [f64; 23] = [
    0.0993, 0.1412, 0.2913, 0.0733, 0.0505, 0.0923, 0.3241, -0.1423, 0.4261, 0.5363, 0.1770,
    0.0564, 0.2635, 0.1224, 0.1339, -0.1421, 0.2903, -0.2029, -1.0671, 0.1376, -0.1305, -0.0446, 0.0808,
];

/// Critères ajoutés à ceux de Texel (`KEYS`), vus par le joueur actif en fin de tour.
pub const PLUS: [&str; 12] = [
    "runes_pretes", "sorts_ouverts", "base_pretes", "base_nb", "renforts", "seules", "expose", "menace", "trucs_main", "main_nb", "conquetes", "adv_tuees",
];

pub fn plus(g: &mut Game, me: usize, pts0: i64, adv0: usize) -> Vec<f64> {
    let opp = 1 - me;
    let runes = g.p[me].runes.iter().filter(|&&r| !g.r(r).exhausted).count();
    let base = g.units(Some(me), Some(Loc::Base));
    let pretes = base.iter().filter(|&&u| !g.o(u).exh).count();
    let att: i64 = g.units(Some(opp), None).iter().map(|&u| g.might(u).unwrap_or(0).max(0)).sum();
    let (mut seules, mut expose) = (0, 0);
    for b in 0..g.bfs.len() {
        let us = g.units(Some(me), Some(Loc::Bf(b)));
        if us.is_empty() {
            continue;
        }
        seules += (us.len() == 1) as i32;
        let d: i64 = us.iter().map(|&u| g.might(u).unwrap_or(0).max(0)).sum();
        expose += (att > d) as i32;
    }
    let trucs = g.p[me].hand.iter().filter(|&&c| crate::vod::sort_de_combat(g, c)).count();
    let menace = crate::vod::menace_brute(g, me).unwrap_or(false);
    vec![
        runes as f64,
        open_count(g, me) as f64,
        pretes as f64,
        base.len() as f64,
        extra_defenders(g, me) as f64,
        seules as f64,
        expose as f64,
        menace as i32 as f64,
        trucs as f64,
        g.p[me].hand.len() as f64,
        (g.p[me].points - pts0) as f64,
        adv0 as f64 - g.units(Some(opp), None).len() as f64,
    ]
}

/// Valeurs de `CLES` (mêmes définitions que `outils::texel::features`, sans les constantes).
pub fn base(g: &mut Game, me: usize) -> Res<[f64; 11]> {
    let mut f = [0.0f64; 11];
    for (pid, s) in [(me, 1.0f64), (1 - me, -1.0f64)] {
        f[0] += s * g.p[pid].points as f64;
        f[1] += s * g.bfs.iter().filter(|b| b.ctrl == Some(pid)).count() as f64;
        let mut unite = false;
        for o in g.board.clone() {
            if g.o(o).ctrl != pid || !is_unit_spec(g, o) {
                continue;
            }
            unite = true;
            let m = 0.max(lasting_might(g, o)?) as f64;
            let sp = g.spec(o);
            if !(g.cname(o) == "Mech" || g.o(o).token && g.cname(o) == "Reflection" || g.has_kw(o, "Temporary")?) {
                f[2] += s;
                f[3] += s * m;
                f[4] += s * (sp.e as f64 + 1.5 * sp.p as f64);
            }
            if is_bf(g.o(o).loc) {
                f[5] += s;
            }
        }
        for &c in &g.p[pid].hand {
            if REACTIVE.contains(&g.cname(c)) {
                f[8] += s;
            } else {
                f[6] += s;
                f[7] += s * g.spec(c).e.min(8) as f64;
            }
        }
        let nr = g.p[pid].runes.len() as i64;
        f[9] += s * nr as f64;
        if unite {
            f[10] += s * g.p[pid].hand.iter().filter(|&&c| is_trick(g.spec(c)) && (g.spec(c).e + g.spec(c).p) as i64 <= nr).count() as f64;
        }
    }
    Ok(f)
}

/// Score « humain » (logit) de l'état `g` juste avant que `me` finisse son tour ; `pts0`, `adv0` : ses points et le nombre
/// d'unités adverses au début de la recherche.
pub fn score(g: &mut Game, me: usize, pts0: i64, adv0: usize) -> Res<f64> {
    let b = base(g, me)?;
    let p = plus(g, me, pts0, adv0);
    Ok(b.iter().chain(p.iter()).zip(POIDS.iter()).map(|(x, w)| x * w).sum())
}
