//! Réplique adverse (2026-12-23, réglage `rep`, éteint par défaut ; mesures : `docs/wiki/pages/nuit-2026-12-23.md`).
//!
//! Jusque-là, le tour adverse n'était vu qu'à travers `PolicyAgent` : il pose sa plus grosse unité, vise la première cible de
//! la liste et n'attaque que s'il gagne le combat à la Might du plateau. Ici, le joueur simulé CHERCHE son tour : à chaque
//! étape, chacun de ses coups est essayé sur une copie, le tour est fini aussitôt, et la position est notée de son point de
//! vue au début du tour suivant (tenues marquées comprises) ; il joue le meilleur coup tant qu'il fait mieux que « finir son
//! tour ». `turn_search` s'en sert pour départager ses meilleures suites : combien vaut ma position après la meilleure
//! réponse, dans chacun des mondes tirés ?
#[allow(unused_imports)]
use super::*;

/// Pente de la courbe note → chance de gagner (réglage Texel des poids `Ev::tuned` : 0,036 et 0,037 sur deux ajustements,
/// `riftbound/engine/texel/results_texel.json`).
pub const PENTE: f64 = 0.037;

/// Coups d'un tour simulé au plus.
const COUPS_MAX: usize = 8;

/// Chance de gagner d'une position notée `v` (1 pour une partie gagnée, 0 pour une partie perdue).
pub fn chance(v: f64) -> f64 {
    1.0 / (1.0 + (-PENTE * v).exp())
}

/// Note d'une suite perdue dans tous les mondes, réponse adverse comprise (coach seulement).
pub const PERDU: f64 = -250.0;

/// Note rapprochée de zéro au-delà de ±200, sans jamais dépasser ±250 ni devenir plate : une partie gagnée (10 000) ne pèse pas plus
/// qu'une position écrasante, mais deux positions écrasantes gardent leur ordre. Avec un plafond net, une IA qui menait de loin donnait
/// la même note à tous ses coups et finissait son tour sans rien faire (graine 150000028, 17 Recruit prêtes contre un plateau vide).
pub fn borne(v: f64) -> f64 {
    let a = v.abs();
    if a <= 200.0 {
        return v;
    }
    v.signum() * (200.0 + 50.0 * (1.0 - (-(a - 200.0) / 200.0).exp()))
}

/// Note dont la chance de gagner est `p` : inverse de `chance`, passée par `borne`.
pub fn note_de(p: f64) -> f64 {
    borne((p / (1.0 - p)).ln() / PENTE)
}

/// Coups de `opts` sans les déplacements d'un jeton identique à un autre déjà proposé vers le même endroit : 17 Recruit prêtes ne font
/// qu'un choix.
pub fn sans_jumeaux(g: &Game, opts: &[Value]) -> Vec<Value> {
    let mut vus: Vec<(O, Option<Loc>)> = vec![];
    let pareils = |a: O, b: O| {
        let (x, y) = (g.o(a), g.o(b));
        (x.name.as_str(), x.ctrl, x.loc, x.exh, x.damage, x.buff, x.stunned, x.empowered) == (y.name.as_str(), y.ctrl, y.loc, y.exh, y.damage, y.buff, y.stunned, y.empowered)
            && x.mods == y.mods
            && x.grants == y.grants
            && x.attached.is_empty()
            && y.attached.is_empty()
    };
    opts.iter()
        .filter(|a| {
            let l = a.list();
            if kind_of(a) != "move" || l[1].list().len() != 1 {
                return true;
            }
            let Some(u) = crate::actions::as_uid(&l[1].list()[0]).and_then(|u| g.obj(u)).filter(|&u| g.o(u).token) else { return true };
            let vers = loc_of(&l[2]);
            if vus.iter().any(|&(x, d)| d == vers && pareils(x, u)) {
                return false;
            }
            vus.push((u, vers));
            true
        })
        .cloned()
        .collect()
}

/// Joueur simulé qui cherche son tour.
pub struct Replique<'a> {
    pub pol: &'a PolicyAgent,
    pub ev: Option<&'a Ev>,
    /// agents des copies (choix de résolution)
    pub agents: &'a [Box<dyn Agent>],
}

impl Replique<'_> {
    fn copie(&self, g: &Game) -> Game {
        let mut c = g.clone_game();
        c.agents = Agents(self.agents.iter().map(|a| a.clone_box()).collect());
        c
    }

    /// Le joueur actif finit son tour ; la partie avance jusqu'à la phase principale suivante.
    fn finir(&self, c: &mut Game) {
        c.apply(&tup(&["end"]));
        rollout_policy(c, 0, 600, Some(&self.pol.cfg));
    }

    /// Joue les fenêtres de réaction (politique des deux joueurs) jusqu'à la prochaine décision « main ».
    pub fn regler(&self, c: &mut Game) -> Res<()> {
        for _ in 0..300 {
            let Some(d) = c.advance(true) else { return Ok(()) };
            if d.kind == "main" {
                return Ok(());
            }
            let a = self.pol.decide_pol(c, &d)?;
            c.apply(&a);
        }
        Ok(())
    }

    /// Le coup de `opts` que ce joueur choisirait dans la position `g` (« end » compris) : sert à mesurer sa force seule.
    pub fn meilleur(&self, g: &mut Game, pid: usize, opts: &[Value]) -> Res<Value> {
        let mut best = (f64::NEG_INFINITY, tup(&["end"]));
        for a in opts {
            let mut c = self.copie(g);
            if kind_of(a) != "end" {
                c.apply(a);
                self.regler(&mut c)?;
            }
            if c.winner.is_none() {
                self.finir(&mut c);
            }
            let v = evaluate_res(&mut c, pid, self.ev)?;
            if v > best.0 + 1e-6 {
                best = (v, a.clone());
            }
        }
        Ok(best.1)
    }

    /// Joue tout le tour de `pid` (à sa phase principale) ; renvoie la partie au début de la phase principale suivante. `hasard` :
    /// `pid` choisit sans voir la main de l'autre joueur (tirée à nouveau à chaque coup avec ce générateur) ; None : il voit tout.
    pub fn tour(&self, g: Game, pid: usize, hasard: Option<&mut PyRandom>) -> Res<Game> {
        self.tour_vu(g, pid, hasard, &mut |_, _| Ok(()))
    }

    /// `tour`, en montrant à `vu` chaque coup avant qu'il soit joué (juge de la revue de partie, `juge`).
    pub fn tour_vu(&self, g: Game, pid: usize, mut hasard: Option<&mut PyRandom>, vu: &mut dyn FnMut(&mut Game, &Value) -> Res<()>) -> Res<Game> {
        let mut cur = g;
        for _ in 0..COUPS_MAX {
            if cur.winner.is_some() || cur.tp != pid {
                return Ok(cur);
            }
            let tous = cur.options_main(pid)?;
            let opts = sans_jumeaux(&cur, &tous);
            let mut vue = self.copie(&cur);
            if let Some(r) = hasard.as_deref_mut() {
                determinize(&mut vue, pid, r);
            }
            let a = self.meilleur(&mut vue, pid, &opts)?;
            if kind_of(&a) == "end" {
                break;
            }
            vu(&mut cur, &a)?;
            cur.apply(&a);
            self.regler(&mut cur)?;
        }
        if cur.winner.is_none() && cur.tp == pid {
            self.finir(&mut cur);
        }
        Ok(cur)
    }
}
