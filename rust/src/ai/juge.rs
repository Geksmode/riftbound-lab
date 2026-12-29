//! Juge d'un coup, pour la revue de partie (2026-12-28 ; `train::revue`, `docs/wiki/pages/revue.md`).
//!
//! Depuis le 2026-12-29 (décision de l'utilisateur : « le reviewer doit tout le temps être l'IA la plus haute »), le juge est le joueur du
//! niveau le plus haut de la table (`reseau::plus_fort`) ; avant, la recherche du niveau 8. Il rejoue une suite donnée dans un monde neuf
//! (la même graine pour tous les coups comparés) : le réseau joue tout le reste pour les deux camps, comme dans les simulations du niveau 10,
//! et note la position. Chaque camp décide sans voir la main de l'autre (`autojeu::vue`). Barème inchangé : moitié fin du tour, moitié après
//! la réponse adverse. Jamais appelé par l'IA qui joue : aucun effet sur ses coups.
use std::sync::Arc;

#[allow(unused_imports)]
use super::*;
use crate::autojeu::agent::Joueur;
use crate::autojeu::chercheur::{Chercheur, Recherche};
use crate::autojeu::reseau::{plus_fort, Reseau};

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
    /// après la réponse du joueur suivant, puis après chaque tour joué de plus (`Regles::tours`)
    Reponse,
}

/// Ce qui est imposé au rejeu.
#[derive(Clone, Copy, Default)]
pub struct Regles<'a> {
    /// la décision est « main » ; sinon la suite est la seule réaction, et le réseau finit le tour
    pub principale: bool,
    /// tours joués après la réponse adverse (0 : on s'arrête à la réponse)
    pub tours: usize,
    /// dessus de mon deck, première carte piochée d'abord : mes vraies pioches (du tour, ou tout le deck pour suivre les tours d'après). Sans elles, une carte piochée puis jouée dans
    /// la vraie partie manquerait dans les mondes tirés, et mon tour serait noté sans elle.
    pub pioches: &'a [O],
}

/// Part de la note prise après la réponse adverse ; le reste, à la fin de mon tour.
const PART_REPONSE: f64 = 0.5;
/// Décisions jouées au plus d'affilée, et même déplacement refait au plus dans un tour simulé (combos sans fin, voir `rollout_suite`).
const PAS_MAX: usize = 600;
const MEME_COUP: usize = 3;

/// Le juge : le réseau de l'IA la plus haute de la table.
pub struct Juge {
    pub(super) reseau: Arc<Reseau>,
}

impl Default for Juge {
    fn default() -> Self {
        Juge { reseau: plus_fort() }
    }
}

/// `a` est-il permis à `me` ici ? Tous les choix légaux sont regardés : la suite d'un humain peut sortir des listes courtes de l'IA.
pub(super) fn permis(c: &mut Game, me: usize, a: &Value) -> Res<bool> {
    let avant = std::mem::replace(&mut c.every_choice, true);
    let r = c.options_main(me).map(|o| o.contains(a));
    c.every_choice = avant;
    r
}

impl Juge {
    /// Le réseau seul, qui prend toujours l'option préférée.
    fn joueur(&self) -> Joueur {
        Joueur::new(self.reseau.clone(), 0, true)
    }

    pub(super) fn agents(&self) -> Agents {
        Agents((0..2).map(|_| Box::new(self.joueur()) as Box<dyn Agent>).collect())
    }

    /// La partie `g` dans le monde de graine `w`, tenue par le réseau : cartes cachées tirées au hasard, `pioches` sur mon deck.
    pub(super) fn monde(&self, g: &Game, me: usize, pioches: &[O], w: i128) -> Game {
        let mut c = g.clone_game();
        c.agents = self.agents();
        determinize(&mut c, me, &mut PyRandom::new(w));
        c.rng = PyRandom::new(w * 2 + 1);
        if !pioches.is_empty() {
            c.p[me].deck.retain(|x| !pioches.contains(x));
            c.p[me].deck.splice(0..0, pioches.iter().copied());
        }
        c
    }

    /// Le réseau joue les deux camps jusqu'à la première décision où `stop` est vrai (elle reste à prendre), ou la fin de la partie. `vu`
    /// reçoit chaque coup « main » avant qu'il soit joué.
    fn jouer(&self, c: &mut Game, stop: &dyn Fn(&Game, &Decision) -> bool, vu: &mut dyn FnMut(&mut Game, usize, &Value) -> Res<()>) -> Res<()> {
        let mut j = self.joueur();
        let mut faits: (i64, Vec<Value>) = (c.turn_no, vec![]);
        for _ in 0..PAS_MAX {
            let Some(d) = c.advance(false) else { return Ok(()) };
            if stop(c, &d) {
                return Ok(());
            }
            let mut a = j.decide(c, &d)?;
            if d.kind == "main" {
                if kind_of(&a) == "move" {
                    if faits.0 != c.turn_no {
                        faits = (c.turn_no, vec![]);
                    }
                    if faits.1.iter().filter(|x| **x == a).count() >= MEME_COUP {
                        a = tup(&["end"]);
                    } else {
                        faits.1.push(a.clone());
                    }
                }
                vu(c, d.player, &a)?;
            }
            c.apply(&a);
        }
        Ok(())
    }

    /// Les fenêtres de réaction, jusqu'à la prochaine décision « main ».
    fn regler(&self, c: &mut Game) -> Res<()> {
        self.jouer(c, &|_, d| d.kind == "main", &mut |_, _, _| Ok(()))
    }

    /// Le tour en cours joué jusqu'au bout ; `vu` ne reçoit pas « finir le tour ».
    fn tour(&self, c: &mut Game, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<()> {
        let t = c.turn_no;
        self.jouer(c, &|c, d| d.kind == "main" && c.turn_no != t, &mut |c, p, a| if kind_of(a) == "end" { Ok(()) } else { vu(c, Moment::Coup(p, a)) })
    }

    /// Chance de gagner de `me` dans la position `c` (0 à 1, non étalonnée).
    pub(super) fn chance(&self, c: &mut Game, me: usize) -> Res<f64> {
        let d = c.advance(false);
        match (c.winner, d) {
            (Some(w), _) => Ok(if w == me as i64 { 1.0 } else if w >= 0 { 0.0 } else { 0.5 }),
            (None, Some(d)) => self.joueur().chance(c, &d, me),
            (None, None) => Ok(0.5),
        }
    }

    /// Mon tour entier joué par l'IA la plus haute, coup par coup comme sur la table (réseau et simulations), depuis ma décision « main » de
    /// `g`. Elle ne connaît une pioche qu'une fois faite. Rend ses coups « main », « finir le tour » compris.
    pub fn tour_ia(&self, g: &Game, me: usize, pioches: &[O], w: i128) -> Res<Vec<Value>> {
        let mut ia = Chercheur::new(self.reseau.clone(), w as u64, Recherche::table());
        self.derouler_tour(g, me, pioches, w, &mut |c, d| ia.decide(c, d))
    }

    /// D'autres tours possibles : les `n` premiers coups préférés du réseau (sauf `sauf`), chacun suivi de ce qu'il jouerait ensuite.
    pub fn tours_proches(&self, g: &Game, me: usize, pioches: &[O], w: i128, sauf: &[&Value], n: usize) -> Res<Vec<Vec<Value>>> {
        let n0 = counters(g);
        let mut c = self.monde(g, me, pioches, w);
        let d = Decision { kind: "main", player: me, options: Some(c.options_main(me)?) };
        let ordre = self.joueur().preferes(&mut c, &d)?;
        set_counters(g, n0);
        let o = d.options.unwrap();
        let mut out = vec![];
        for a in ordre.into_iter().map(|i| &o[i]).filter(|a| !sauf.contains(a)).take(n) {
            let (mut premier, mut j) = (Some(a.clone()), self.joueur());
            out.push(self.derouler_tour(g, me, pioches, w, &mut |c, d| premier.take().map_or_else(|| j.decide(c, d), Ok))?);
        }
        Ok(out)
    }

    fn derouler_tour(&self, g: &Game, me: usize, pioches: &[O], w: i128, choix: &mut dyn FnMut(&mut Game, &Decision) -> Res<Value>) -> Res<Vec<Value>> {
        let n0 = counters(g);
        let r = (|| {
            let mut c = self.monde(g, me, pioches, w);
            let tour = c.turn_no;
            let mut seq: Vec<Value> = vec![];
            while seq.len() < 40 && c.winner.is_none() && c.tp == me && c.turn_no == tour {
                let d = Decision { kind: "main", player: me, options: Some(c.options_main(me)?) };
                let a = choix(&mut c, &d)?;
                let fini = kind_of(&a) == "end" || seq.iter().filter(|x| **x == a).count() >= MEME_COUP;
                seq.push(if fini { tup(&["end"]) } else { a.clone() });
                if fini {
                    break;
                }
                c.apply(&a);
                self.regler(&mut c)?;
            }
            Ok(seq)
        })();
        set_counters(g, n0);
        r
    }

    /// Les coups de ma décision en cours, de la préférée de l'IA la plus haute à la moins bonne, `n` au plus : le premier est celui qu'elle
    /// jouerait sur la table, les suivants les préférés du réseau. Indices dans `d.options`.
    pub fn choix_ia(&self, g: &Game, d: &Decision, w: i128, n: usize) -> Res<Vec<usize>> {
        let n0 = counters(g);
        let r = (|| {
            let toutes = d.options.as_ref().expect("décision sans options");
            let mut c = self.monde(g, d.player, &[], w);
            // les listes de l'IA, plus courtes que celles de l'humain
            let siennes = match d.kind {
                "main" => c.options_main(d.player)?,
                "focus" => c.options_focus(d.player)?,
                "priority" => c.options_priority(d.player)?,
                _ => toutes.clone(),
            };
            let siennes: Vec<Value> = siennes.into_iter().filter(|a| toutes.contains(a)).collect();
            let d = Decision { kind: d.kind, player: d.player, options: Some(if siennes.is_empty() { toutes.clone() } else { siennes }) };
            let o = d.options.as_ref().unwrap();
            let mut l = vec![Chercheur::new(self.reseau.clone(), w as u64, Recherche::table()).decide(&mut c, &d)?];
            l.extend(self.joueur().preferes(&mut c, &d)?.into_iter().map(|i| o[i].clone()).filter(|a| *a != l[0]).collect::<Vec<_>>());
            Ok(l.iter().filter_map(|a| toutes.iter().position(|x| x == a)).take(n).collect())
        })();
        set_counters(g, n0);
        r
    }

    /// Rejoue `seq` (coups de `me` à partir de la décision en cours de `g`) dans le monde de graine `w` ; un coup devenu illégal
    /// dans ce monde est sauté. Suite plus courte que le tour, ou réaction : le réseau finit le tour. Rend la chance du
    /// barème et celle du dernier état atteint (`Regles::tours`). Les compteurs d'objets sont rendus.
    pub fn juger(&self, g: &Game, me: usize, r: Regles, seq: &[Value], w: i128, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<(f64, f64)> {
        let n0 = counters(g);
        let r = self.juger_monde(g, me, r, seq, w, vu);
        set_counters(g, n0);
        r
    }

    /// Le monde de graine `w`, ma suite jouée et le tour fini : ce que juge `juger`, et d'où `banc_revue` joue la partie jusqu'au bout. Les
    /// compteurs d'objets ne sont pas rendus.
    pub fn apres_suite(&self, g: &Game, me: usize, r: Regles, seq: &[Value], w: i128, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<Game> {
        let mut c = self.monde(g, me, r.pioches, w);
        let tour = c.turn_no;
        for (i, a) in seq.iter().enumerate() {
            if i > 0 {
                // les fenêtres de réaction, puis ma prochaine décision du même tour
                self.regler(&mut c)?;
                if c.winner.is_some() || c.tp != me || c.turn_no != tour {
                    break;
                }
                if !permis(&mut c, me, a)? {
                    continue;
                }
            }
            vu(&mut c, Moment::Coup(me, a))?;
            c.apply(a);
        }
        // tour déjà fini en route : s'arrêter à la prochaine décision « main », sans jouer le tour suivant
        self.jouer(&mut c, &|c, d| d.kind == "main" && c.turn_no != tour, &mut |c, p, a| vu(c, Moment::Coup(p, a)))?;
        Ok(c)
    }

    fn juger_monde(&self, g: &Game, me: usize, r: Regles, seq: &[Value], w: i128, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<(f64, f64)> {
        let mut c = self.apres_suite(g, me, r, seq, w, vu)?;
        vu(&mut c, Moment::FinTour)?;
        self.noter(c, me, r, vu)
    }

    /// La note d'une position où mon tour vient de finir : barème, puis réponse adverse et tours suivis (`Regles::tours`).
    pub(super) fn noter(&self, mut c: Game, me: usize, r: Regles, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<(f64, f64)> {
        let p0 = self.chance(&mut c, me)?;
        if c.winner.is_none() && r.principale && c.tp == me {
            self.tour(&mut c, &mut |_, _| Ok(()))?; // tour supplémentaire (Time Warp)
        }
        if c.winner.is_none() {
            self.tour(&mut c, vu)?;
        }
        vu(&mut c, Moment::Reponse)?;
        let p1 = self.chance(&mut c, me)?;
        for _ in 0..r.tours {
            if c.winner.is_none() {
                self.tour(&mut c, vu)?;
            }
            vu(&mut c, Moment::Reponse)?;
        }
        let loin = if r.tours > 0 { self.chance(&mut c, me)? } else { p1 };
        Ok(((1.0 - PART_REPONSE) * p0 + PART_REPONSE * p1, loin))
    }
}
