//! Valeur apprise d'une position (2026-12-23, réglage `val`, éteint par défaut ; `docs/wiki/pages/nuit-2026-12-23.md`).
//!
//! `evaluate` additionne 17 critères réglés à la main puis par Texel ; elle ignore qui peut prendre quel battlefield, ce que
//! vaut une carte précise (au-delà de son coût et de sa Might), et compte chaque point de 6 à 8 pareil. Ici, la chance de
//! gagner du joueur dont c'est le tour est apprise sur des dizaines de milliers de parties du joueur glouton
//! (`replique`, `outils::valeur`) : critères des deux joueurs séparément, critères croisés (battlefields prenables, victoire
//! visible), un poids par carte en jeu et en main, et une petite couche cachée. La note rendue est le logit divisé par
//! `PENTE`, donc à l'échelle d'`evaluate` : les autres bonus de l'IA gardent leur sens.
#[allow(unused_imports)]
use super::*;
use crate::nommap::NomIndex;

/// Critères par joueur, critères croisés, total (joueur actif, l'autre joueur, croisés).
pub const NJ: usize = 39;
pub const NX: usize = 8;
pub const D: usize = 2 * NJ + NX;

/// Critères du joueur `pid`, écrits dans `f` (longueur `NJ`).
fn joueur(g: &mut Game, pid: usize, f: &mut [f64]) -> Res<()> {
    let v = g.victory;
    let pts = g.p[pid].points;
    f[pts.clamp(0, 7) as usize] = 1.0;
    let mut tenus = 0.0;
    for b in &g.bfs {
        if b.ctrl == Some(pid) {
            tenus += 1.0;
        }
        if b.facedowns.iter().any(|&c| g.o(c).owner == pid) {
            f[9] += 1.0;
        }
    }
    f[8] = tenus;
    let nr = g.p[pid].runes.len() as i64;
    let mut unites = false;
    for o in g.board.clone() {
        if g.o(o).ctrl != pid {
            continue;
        }
        if !is_unit_spec(g, o) {
            f[18] += 1.0;
            continue;
        }
        unites = true;
        let m = 0.max(lasting_might(g, o)?) as f64;
        let bf = is_bf(g.o(o).loc);
        if g.o(o).token && g.cname(o) == "Reflection" || g.has_kw(o, "Temporary")? {
            f[16] += 1.0;
            f[17] += m;
        } else {
            let sp = g.spec(o);
            f[14] += sp.e as f64 + 1.5 * sp.p as f64;
        }
        f[if bf { 11 } else { 10 }] += 1.0;
        f[if bf { 13 } else { 12 }] += m;
        if m > f[15] {
            f[15] = m;
        }
        if g.o(o).empowered {
            f[29] += 1.0;
        }
    }
    f[19] = nr as f64;
    for &c in &g.p[pid].hand {
        let sp = g.spec(c);
        f[20] += 1.0;
        f[21] += sp.e.min(8) as f64;
        if REACTIVE.contains(&g.cname(c)) {
            f[22] += 1.0;
        }
        if unites && is_trick(sp) && (sp.e + sp.p) as i64 <= nr {
            f[23] += 1.0;
        }
        if sp.type_ == "Unit" {
            f[24] += 1.0;
            if (sp.e + sp.p) as i64 <= nr && holds_ambush(g, pid, sp) {
                f[33] += 1.0;
                f[34] += sp.might.unwrap_or(0) as f64;
            }
        }
    }
    f[25] = if g.p[pid].champ.is_empty() { 0.0 } else { 1.0 };
    f[26] = if g.o(g.p[pid].legend).empowered { 1.0 } else { 0.0 };
    f[27] = g.p[pid].xp.min(20) as f64;
    f[28] = if g.p[pid].deck.len() < 3 { 1.0 } else { 0.0 };
    f[30] = if tenus > 0.0 && pts >= v - 1 { 1.0 } else { 0.0 };
    f[31] = if pts == v - 2 { tenus } else { 0.0 };
    f[32] = if pts == v - 3 { tenus } else { 0.0 };
    // runes prêtes et sorts [Action] / [Reaction] qu'elles paient : pour le joueur qui vient de finir son tour, de quoi répondre
    f[35] = g.p[pid].runes.iter().filter(|&&r| !g.r(r).exhausted).count() as f64;
    f[36] = open_count(g, pid) as f64;
    // cartes de la main jouables à son prochain tour (2 runes de plus s'il n'a pas la main), et la plus chère d'entre elles
    let dispo = nr as i32 + if g.tp == pid { 0 } else { 2 };
    for &c in &g.p[pid].hand {
        let e = g.spec(c).e;
        if e <= dispo {
            f[37] += 1.0;
            f[38] = f[38].max(e as f64);
        }
    }
    Ok(())
}

/// Critères croisés : ce que le joueur actif `a` peut prendre tout de suite avec ses unités prêtes de la base, à la Might du
/// plateau.
fn croises(g: &mut Game, a: usize, f: &mut [f64]) -> Res<()> {
    let n = 1 - a;
    let (mut force, mut prets) = (0i64, 0i64);
    for u in g.units(Some(a), Some(Loc::Base)) {
        if !g.o(u).exh && !g.o(u).stunned {
            force += g.might(u)?.max(0);
            prets += 1;
        }
    }
    let mut prenables: Vec<usize> = vec![];
    let mut expose = 0i64;
    let mut faible = i64::MAX;
    for b in 0..g.bfs.len() {
        if g.bfs[b].ctrl == Some(a) {
            continue;
        }
        let mut d = 0;
        for u in g.units(Some(n), Some(Loc::Bf(b))) {
            d += g.might(u)?.max(0);
        }
        faible = faible.min(d);
        if prets > 0 && force > d {
            prenables.push(b);
            expose += d;
        }
    }
    f[0] = prenables.len() as f64;
    f[1] = if prenables.len() >= 2 && crate::vod::peut_prendre(g, n, &prenables)? { 1.0 } else { 0.0 };
    f[2] = if crate::vod::menace(g, n)? { 1.0 } else { 0.0 };
    f[3] = expose as f64;
    f[4] = if faible == i64::MAX { 0.0 } else { (force - faible).clamp(-8, 8) as f64 };
    f[5] = prets as f64;
    // points que l'autre joueur marquera en tenant à son prochain tour, s'il garde tout
    let tenus_n = g.bfs.iter().filter(|b| b.ctrl == Some(n)).count() as i64;
    f[6] = if tenus_n > 0 && g.p[n].points + tenus_n >= g.victory { 1.0 } else { 0.0 };
    f[7] = 1.0;
    Ok(())
}

/// Critères de la position, vus du joueur dont c'est le tour (début de sa phase principale).
pub fn traits(g: &mut Game) -> Res<[f64; D]> {
    let mut x = [0.0; D];
    let a = g.tp;
    joueur(g, a, &mut x[..NJ])?;
    joueur(g, 1 - a, &mut x[NJ..2 * NJ])?;
    croises(g, a, &mut x[2 * NJ..])?;
    Ok(x)
}

/// `f(carte, zone)` pour chaque carte visible du modèle ; zone : 0 en jeu à l'actif, 1 en jeu à l'autre, 2 en main de l'actif,
/// 3 en main de l'autre. Les légendes et les battlefields contrôlés comptent comme des cartes en jeu.
pub fn cartes(g: &Game, mut f: impl FnMut(&str, usize)) {
    let a = g.tp;
    for &o in &g.board {
        f(g.cname(o), if g.o(o).ctrl == a { 0 } else { 1 });
    }
    for b in &g.bfs {
        if let Some(c) = b.ctrl {
            f(&b.name, if c == a { 0 } else { 1 });
        }
    }
    for pid in [a, 1 - a] {
        f(&g.p[pid].legend_name, if pid == a { 0 } else { 1 });
        for &c in &g.p[pid].hand {
            f(g.cname(c), if pid == a { 2 } else { 3 });
        }
    }
}

/// Un modèle : logit = biais + w·x + cartes + v·relu(u·x̂ + c), x̂ = critères centrés et réduits.
pub struct Modele {
    biais: f64,
    w: Vec<f64>,
    moy: Vec<f64>,
    ect: Vec<f64>,
    u: Vec<Vec<f64>>,
    c: Vec<f64>,
    v: Vec<f64>,
    cartes: NomIndex<(f64, f64)>,
}

impl Modele {
    /// Texte écrit par `riftbound/engine/texel/fit_valeur.py` : une ligne par champ (« nom valeurs… »), puis une ligne par
    /// carte (« carte<TAB>nom<TAB>en jeu<TAB>en main »).
    pub fn lire(t: &'static str) -> Modele {
        let mut m = Modele { biais: 0.0, w: vec![0.0; D], moy: vec![0.0; D], ect: vec![1.0; D], u: vec![], c: vec![], v: vec![], cartes: NomIndex::new([]) };
        let mut cs: Vec<(&'static str, (f64, f64))> = vec![];
        for l in t.lines() {
            if let Some(r) = l.strip_prefix("carte\t") {
                let mut p = r.split('\t');
                let n = p.next().expect("carte");
                let mut x = || p.next().expect("poids de carte").trim().parse::<f64>().expect("nombre");
                let (a, b) = (x(), x());
                cs.push((n, (a, b)));
                continue;
            }
            let Some((k, r)) = l.split_once(' ') else { continue };
            let x: Vec<f64> = r.split_whitespace().map(|y| y.parse().expect("nombre")).collect();
            match k {
                "biais" => m.biais = x[0],
                "w" => m.w = x,
                "moy" => m.moy = x,
                "ect" => m.ect = x,
                "u" => m.u.push(x),
                "c" => m.c = x,
                "v" => m.v = x,
                _ => {}
            }
        }
        assert!(m.w.len() == D && m.moy.len() == D && m.ect.len() == D, "modèle de valeur : {} critères attendus", D);
        assert!(m.u.iter().all(|r| r.len() == D) && m.u.len() == m.v.len() && m.u.len() == m.c.len(), "modèle de valeur : couche cachée");
        m.cartes = NomIndex::new(cs);
        m
    }

    /// Logit de la victoire du joueur dont c'est le tour.
    pub fn logit(&self, g: &mut Game) -> Res<f64> {
        let x = traits(g)?;
        let mut z = self.biais;
        for i in 0..D {
            z += self.w[i] * x[i];
        }
        if !self.u.is_empty() {
            let mut h = [0.0; D];
            for i in 0..D {
                h[i] = (x[i] - self.moy[i]) / self.ect[i];
            }
            for (j, r) in self.u.iter().enumerate() {
                let mut s = self.c[j];
                for i in 0..D {
                    s += r[i] * h[i];
                }
                if s > 0.0 {
                    z += self.v[j] * s;
                }
            }
        }
        cartes(g, |n, zone| {
            if let Some(&(jeu, main)) = self.cartes.get(n) {
                z += match zone {
                    0 => jeu,
                    1 => -jeu,
                    2 => main,
                    _ => -main,
                };
            }
        });
        Ok(z)
    }
}

/// Modèle numéro `k` : celui du dépôt, ou, pour les essais, `<RB_VALEUR>/<k>.txt`.
pub fn modele(k: usize) -> &'static Modele {
    static M: [OnceLock<Modele>; 10] = [const { OnceLock::new() }; 10];
    M[k].get_or_init(|| match env_var("RB_VALEUR") {
        Some(d) if !d.is_empty() => {
            let t = std::fs::read_to_string(format!("{d}/{k}.txt")).unwrap_or_else(|e| panic!("modèle {k} : {e}"));
            Modele::lire(Box::leak(t.into_boxed_str()))
        }
        _ => Modele::lire(include_str!("valeur_poids.txt")),
    })
}

/// Note de la position pour `me`, à l'échelle d'`evaluate` (partie non finie).
pub fn note(g: &mut Game, me: usize, k: usize) -> Res<f64> {
    let v = modele(k).logit(g)? / replique::PENTE;
    Ok(if g.tp == me { v } else { -v })
}
