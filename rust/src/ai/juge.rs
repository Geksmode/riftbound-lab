//! Juge d'un coup, pour la revue de partie (2026-12-28 ; `train::revue`, `docs/wiki/pages/revue.md`).
//!
//! La recherche (`turn_search`) choisit la meilleure suite parmi des dizaines, sur quelques mondes : la note de la gagnante est
//! surestimée. Le juge ne choisit rien : il rejoue une suite donnée dans un monde neuf (la même graine pour tous les coups comparés),
//! jusqu'à la fin du tour, puis laisse le joueur suivant chercher son tour (`replique`). Même barème que la réplique du niveau 8 :
//! chance de gagner = (1 - `rep`) × fin du tour + `rep` × après la réponse. Jamais appelé par l'IA qui joue : aucun effet sur ses coups.
#[allow(unused_imports)]
use super::*;

/// Pente d'étalonnage de la chance affichée (`etalonner`) : la chance brute est trop tranchée. Commune à deux lots de 120 parties (graines
/// 462000000 : 0,55 ; 463000000 : 0,70), écart entre lots compris dans le bruit ; contrôle sur un troisième lot : `docs/wiki/pages/revue.md`.
pub const PENTE_JUGE: f64 = 0.62;

/// Chance brute `p` d'un monde ramenée vers 50 % : logit multiplié par `pente`. Une partie gagnée ou perdue le reste.
pub fn etalonner(p: f64, pente: f64) -> f64 {
    if p <= 1e-9 || p >= 1.0 - 1e-9 {
        return p.round();
    }
    1.0 / (1.0 + (-pente * (p / (1.0 - p)).ln()).exp())
}

/// Ce que le juge montre pendant le rejeu d'une suite.
pub enum Moment<'a> {
    /// un coup va être joué par ce joueur
    Coup(usize, &'a Value),
    /// fin du tour en cours
    FinTour,
    /// après la réponse du joueur suivant, puis après chaque tour cherché de plus (`Regles::tours`)
    Reponse,
}

/// Ce qui est imposé au rejeu.
#[derive(Clone, Copy, Default)]
pub struct Regles<'a> {
    /// la décision est « main » ; sinon la suite est la seule réaction
    pub principale: bool,
    /// tours cherchés après la réponse adverse (0 : on s'arrête à la réponse)
    pub tours: usize,
    /// dessus de mon deck, première carte piochée d'abord : mes vraies pioches (du tour, ou tout le deck pour suivre les tours d'après). Sans elles, une carte piochée puis jouée dans
    /// la vraie partie manquerait dans les mondes tirés, et mon tour serait noté sans elle.
    pub pioches: &'a [O],
}

impl SearchAgent {
    /// Rejoue `seq` (coups de `me` à partir de la décision en cours de `g`) dans le monde de graine `w` ; un coup devenu illégal
    /// dans ce monde est sauté. Réaction : la fin du tour suit la politique (et `prepare_reaction`), comme dans `one`. Rend la chance du
    /// barème et celle du dernier état atteint (`Regles::tours`). Les compteurs d'objets sont rendus.
    pub fn juger(&self, g: &Game, me: usize, r: Regles, seq: &[Value], w: i128, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<(f64, f64)> {
        let n0 = counters(g);
        let r = self.juger_monde(g, me, r, seq, w, vu);
        set_counters(g, n0);
        r
    }

    /// Le monde de graine `w`, ma suite jouée et mon tour fini : ce que juge `juger`, et d'où `banc_revue` joue la partie jusqu'au bout. Les
    /// compteurs d'objets ne sont pas rendus.
    pub fn apres_suite(&self, g: &Game, me: usize, r: Regles, seq: &[Value], w: i128, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<Game> {
        let principale = r.principale;
        let ags = self.policies(me);
        let pol = PolicyAgent { cfg: self.cfg.clone(), plan: None };
        let rep = replique::Replique { pol: &pol, ev: self.ev.as_ref(), agents: &ags };
        let mut c = g.clone_game();
        c.agents = Agents(ags.iter().map(|a| a.clone_box()).collect());
        determinize(&mut c, me, &mut PyRandom::new(w));
        c.rng = PyRandom::new(w * 2 + 1);
        if !r.pioches.is_empty() {
            c.p[me].deck.retain(|x| !r.pioches.contains(x));
            c.p[me].deck.splice(0..0, r.pioches.iter().copied());
        }
        let tour = c.turn_no;
        for (i, a) in seq.iter().enumerate() {
            if i > 0 {
                // les fenêtres de réaction, puis ma prochaine décision du même tour
                rep.regler(&mut c)?;
                if c.winner.is_some() || c.tp != me || c.turn_no != tour {
                    break;
                }
                if !c.options_main(me)?.contains(a) {
                    continue;
                }
            }
            vu(&mut c, Moment::Coup(me, a))?;
            c.apply(a);
        }
        let suite: &[Value] = if principale { &[] } else { &self.suite_react };
        // tour déjà fini en route : s'arrêter à la prochaine décision « main », sans jouer le tour suivant
        let horizon = if c.turn_no == tour { 0 } else { -1 };
        rollout_suite(&mut c, horizon, 600, Some(&self.cfg), me, suite);
        Ok(c)
    }

    fn juger_monde(&self, g: &Game, me: usize, r: Regles, seq: &[Value], w: i128, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<(f64, f64)> {
        let mut c = self.apres_suite(g, me, r, seq, w, vu)?;
        vu(&mut c, Moment::FinTour)?;
        self.noter(c, me, r, w, vu)
    }

    /// La note d'une position où mon tour vient de finir : barème, puis réponse adverse cherchée et tours suivis (`Regles::tours`).
    pub(super) fn noter(&self, mut c: Game, me: usize, r: Regles, w: i128, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<(f64, f64)> {
        let ags = self.policies(me);
        let pol = PolicyAgent { cfg: self.cfg.clone(), plan: None };
        let rep = replique::Replique { pol: &pol, ev: self.ev.as_ref(), agents: &ags };
        let p0 = replique::chance(self.value(&mut c, me)?);
        let mut alea = PyRandom::new(w * 7 + 3);
        if c.winner.is_none() && r.principale && c.tp == me {
            c = rep.tour(c, me, Some(&mut alea))?; // tour supplémentaire (Time Warp)
        }
        if c.winner.is_none() {
            let qui = c.tp;
            c = rep.tour_vu(c, qui, Some(&mut alea), &mut |g, a| vu(g, Moment::Coup(qui, a)))?;
        }
        vu(&mut c, Moment::Reponse)?;
        let p1 = replique::chance(self.value(&mut c, me)?);
        for _ in 0..r.tours {
            if c.winner.is_none() {
                let qui = c.tp;
                c = rep.tour_vu(c, qui, Some(&mut alea), &mut |g, a| vu(g, Moment::Coup(qui, a)))?;
            }
            vu(&mut c, Moment::Reponse)?;
        }
        let loin = if r.tours > 0 { replique::chance(self.value(&mut c, me)?) } else { p1 };
        let m = self.cfg.num("rep", 0.0);
        Ok(((1.0 - m) * p0 + m * p1, loin))
    }
}
