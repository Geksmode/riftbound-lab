//! Juge d'un coup, pour la revue de partie (2026-12-28 ; `train::revue`, `docs/wiki/pages/revue.md`).
//!
//! Depuis le 2026-12-29 (décision de l'utilisateur : « le reviewer doit tout le temps être l'IA la plus haute »), le juge est le joueur du
//! niveau le plus haut de la table (`reseau::plus_fort`) ; avant, la recherche du niveau 8. Il rejoue une suite donnée dans un monde neuf
//! (la même graine pour tous les coups comparés) : le réseau joue tout le reste pour les deux camps, comme dans les simulations du niveau 10,
//! et note la position. Chaque camp décide sans voir la main de l'autre (`autojeu::vue`). Barème inchangé : moitié fin du tour, moitié après
//! la réponse adverse. Jamais appelé par l'IA qui joue : aucun effet sur ses coups.
use std::sync::Arc;

use crate::ai::{counters, determinize, kind_of, set_counters, tup, LEVEL_MAX};
use crate::autojeu::agent::Joueur;
use crate::autojeu::chercheur::{Chercheur, Recherche};
use crate::autojeu::reseau::{plus_fort, Reseau};
use crate::game::{Agent, Agents, Decision, Game, Res, O};
use crate::pyrandom::PyRandom;
use crate::value::Value;

mod fidele;
mod parade;
pub use fidele::{Fait, Fenetre, Segment};
use fidele::Fidele;
pub use parade::*;

/// Pente d'étalonnage de la chance affichée (`etalonner`) : la chance brute du réseau du niveau 10 n'est pas assez tranchée. À remesurer si le
/// réseau change (`valeur calib`) ; mesures : `docs/wiki/pages/revue.md`. L'ancien juge (recherche du niveau 8) avait 0,62.
pub const PENTE_JUGE: f64 = 1.2;

/// Chance brute `p` d'un monde étalonnée : logit multiplié par `pente` (au-dessus de 1, elle s'éloigne de 50 %). Une partie gagnée ou perdue le reste.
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
    /// une réaction va être jouée par ce joueur (décision « focus » ou « priority », autre que passer) : à montrer, jamais comptée
    Reaction(usize, &'a Value),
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
    /// ce qui a suivi chaque coup « main » de la suite dans la partie, dans l'ordre ; vide : le réseau choisit réactions et réponses
    pub fil: &'a [Segment],
    /// le vrai monde : cartes adverses et hasard de la partie, et l'adversaire refait ce que dit `fil`. À montrer, jamais à noter
    pub vrai: bool,
}

/// Part de la note prise après la réponse adverse ; le reste, à la fin de mon tour.
const PART_REPONSE: f64 = 0.5;
/// Décisions jouées au plus d'affilée, et même déplacement refait au plus dans un tour simulé (combos sans fin, voir `rollout_suite`).
const PAS_MAX: usize = 600;
/// Coups notés par un conseil, les préférés du réseau d'abord.
const CONSEIL_MAX: usize = 40;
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
    let r = c.options_main(me).and_then(|o| propose(c, &Decision { kind: "main", player: me, options: Some(o) }, a));
    c.every_choice = avant;
    r
}

/// `a` est-il dans `d`, ou dans les combinaisons de cibles que la table y ajoute pour un humain (`cibles::expand`) ?
fn propose(c: &mut Game, d: &Decision, a: &Value) -> Res<bool> {
    let dans = |d: &Decision| d.options.as_ref().is_some_and(|o| o.contains(a));
    if dans(d) || kind_of(a) != "play" {
        return Ok(dans(d));
    }
    let mut d = d.clone();
    crate::cibles::expand(c, &mut d)?;
    Ok(dans(&d))
}

impl Juge {
    /// Le réseau seul, qui prend toujours l'option préférée.
    fn joueur(&self) -> Joueur {
        Joueur::new(self.reseau.clone(), 0, true)
    }

    pub(super) fn agents(&self) -> Agents {
        Agents((0..2).map(|_| Box::new(self.joueur()) as Box<dyn Agent>).collect())
    }

    /// Avant le coup « main » suivant : chacun refera ce que `s` dit de la partie ; None : le réseau décide de tout.
    pub(super) fn suivre(&self, c: &mut Game, me: usize, s: Option<&Segment>, vrai: bool) {
        c.agents = self.agents();
        if let Some(s) = s {
            c.agents.0[me] = Box::new(Fidele { base: self.joueur(), faits: s.moi.clone(), humain: true, vrai });
            if vrai {
                c.agents.0[1 - me] = Box::new(Fidele { base: self.joueur(), faits: s.lui.clone(), humain: false, vrai });
            }
        }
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
    /// reçoit chaque coup « main » et chaque réaction avant qu'ils soient joués.
    fn jouer(&self, c: &mut Game, stop: &dyn Fn(&Game, &Decision) -> bool, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<()> {
        let mut faits: (i64, Vec<Value>) = (c.turn_no, vec![]);
        for _ in 0..PAS_MAX {
            let Some(d) = c.advance(false) else { return Ok(()) };
            if stop(c, &d) {
                return Ok(());
            }
            let mut j = std::mem::replace(&mut c.agents.0[d.player], Box::new(self.joueur()));
            let a = j.decide(c, &d);
            c.agents.0[d.player] = j;
            let mut a = a?;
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
                vu(c, Moment::Coup(d.player, &a))?;
            } else if matches!(d.kind, "focus" | "priority") && kind_of(&a) != "pass" {
                vu(c, Moment::Reaction(d.player, &a))?;
            }
            c.apply(&a);
        }
        Ok(())
    }

    /// Les fenêtres de réaction, jusqu'à la prochaine décision « main » (elle n'est pas prise : `vu` ne reçoit que des réactions).
    fn regler(&self, c: &mut Game, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<()> {
        self.jouer(c, &|_, d| d.kind == "main", vu)
    }

    /// Le tour en cours joué jusqu'au bout ; `vu` ne reçoit pas « finir le tour ».
    fn tour(&self, c: &mut Game, vu: &mut dyn FnMut(&mut Game, Moment) -> Res<()>) -> Res<()> {
        let t = c.turn_no;
        self.jouer(c, &|c, d| d.kind == "main" && c.turn_no != t, &mut |c, m| match m {
            Moment::Coup(_, a) if kind_of(a) == "end" => Ok(()),
            m => vu(c, m),
        })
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

    /// Mon tour entier joué par l'IA la plus haute, ses coups « main » choisis comme sur la table (réseau et simulations), depuis ma décision
    /// « main » de `g`. Les fenêtres de réaction, les siennes comprises, sont jouées par le réseau seul, dans un seul monde. Elle ne connaît une
    /// pioche qu'une fois faite. Rend ses coups « main », « finir le tour » compris.
    pub fn tour_ia(&self, g: &Game, me: usize, pioches: &[O], w: i128) -> Res<Vec<Value>> {
        let mut ia = Chercheur::new(self.reseau.clone(), w as u64, Recherche::du_niveau(LEVEL_MAX));
        self.derouler_tour(g, me, pioches, w, &mut |c, d| ia.decide(c, d))
    }

    /// Le coup que l'IA la plus haute jouerait à ma décision « main » qui suit le début `debut` de mon tour, dans le monde `w` et choisi comme dans
    /// `tour_ia`. None : un coup de `debut` n'est pas permis dans ce monde, ou le tour s'y finit avant.
    pub fn coup_apres(&self, g: &Game, me: usize, pioches: &[O], debut: &[Value], w: i128) -> Res<Option<Value>> {
        let mut ia = Chercheur::new(self.reseau.clone(), w as u64, Recherche::du_niveau(LEVEL_MAX));
        let (mut suite, mut coup) = (debut.iter(), None);
        self.derouler_tour(g, me, pioches, w, &mut |c, d| {
            if let Some(a) = suite.next() {
                return Ok(if permis(c, me, a)? { a.clone() } else { tup(&["end"]) });
            }
            if coup.is_none() {
                coup = Some(ia.decide(c, d)?);
            }
            Ok(tup(&["end"]))
        })?;
        Ok(coup)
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
        for a in ordre.into_iter().map(|(i, _)| &o[i]).filter(|a| !sauf.contains(a)).take(n) {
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
                self.regler(&mut c, &mut |_, _| Ok(()))?;
            }
            Ok(seq)
        })();
        set_counters(g, n0);
        r
    }

    /// La décision `d` avec la liste de l'IA, plus courte que celle d'un humain : ce que le niveau le plus haut regarde vraiment. Seulement des
    /// coups de `d` ; toute la liste si aucun n'y est. `c` est tenue par le réseau (`agents`).
    fn siennes(&self, c: &mut Game, d: &Decision) -> Res<Decision> {
        let toutes = d.options.as_ref().expect("décision sans options");
        let l = match d.kind {
            "main" => c.options_main(d.player)?,
            "focus" => c.options_focus(d.player)?,
            "priority" => c.options_priority(d.player)?,
            _ => toutes.clone(),
        };
        let l: Vec<Value> = l.into_iter().filter(|a| toutes.contains(a)).collect();
        Ok(Decision { kind: d.kind, player: d.player, options: Some(if l.is_empty() { toutes.clone() } else { l }) })
    }

    /// Les coups de ma décision en cours, de la préférée de l'IA la plus haute à la moins bonne, `n` au plus : le premier est celui qu'elle
    /// jouerait sur la table, les suivants les préférés du réseau. Indices dans `d.options`.
    pub fn choix_ia(&self, g: &Game, d: &Decision, w: i128, n: usize) -> Res<Vec<usize>> {
        let n0 = counters(g);
        let r = (|| {
            let mut c = self.monde(g, d.player, &[], w);
            let toutes = d.options.as_ref().expect("décision sans options");
            let d = self.siennes(&mut c, d)?;
            let o = d.options.as_ref().unwrap();
            let mut l = vec![Chercheur::new(self.reseau.clone(), w as u64, Recherche::du_niveau(LEVEL_MAX)).decide(&mut c, &d)?];
            l.extend(self.joueur().preferes(&mut c, &d)?.into_iter().map(|(i, _)| o[i].clone()).filter(|a| *a != l[0]).collect::<Vec<_>>());
            Ok(l.iter().filter_map(|a| toutes.iter().position(|x| x == a)).take(n).collect())
        })();
        set_counters(g, n0);
        r
    }

    /// Conseil : la note de chaque coup de ma décision en cours dans les `n` mêmes mondes, simulé comme le fait l'IA la plus haute avant de jouer
    /// (`Chercheur::simule`). Rend, le meilleur d'abord, puis par écart : (indice dans `d.options`, écart avec le meilleur en points de chances
    /// étalonnées, chance étalonnée après ce coup, regardé, perdu dans tous les mondes). Le meilleur est l'un des coups qu'elle regarderait elle-même (`regardé` :
    /// `Recherche::options`, `seuil`) : parmi des dizaines d'autres, le hasard des mondes en ferait toujours passer un devant, avec un écart
    /// positif ici. `CONSEIL_MAX` coups au plus, les siens d'abord, et toujours le coup d'indice `aussi` (celui que l'humain a joué).
    pub fn conseil(&self, g: &Game, d: &Decision, w: i128, n: usize, aussi: Option<usize>) -> Res<Vec<(usize, f64, f64, bool, bool)>> {
        let n0 = counters(g);
        let r = (|| {
            let o = d.options.as_ref().expect("décision sans options");
            let ia = Chercheur::new(self.reseau.clone(), 0, Recherche::du_niveau(LEVEL_MAX));
            let mut c = g.clone_game();
            c.agents = self.agents();
            let s = self.siennes(&mut c, d)?;
            let siens = s.options.as_ref().unwrap();
            let mut ordre: Vec<(usize, bool)> = vec![];
            for (rang, (i, p)) in self.joueur().preferes(&mut c, &s)?.into_iter().enumerate() {
                let k = o.iter().position(|a| *a == siens[i]).expect("coup de l'IA hors de la liste");
                ordre.push((k, rang == 0 || rang < ia.r.options && p >= ia.r.seuil));
            }
            for (i, _) in self.joueur().preferes(&mut c, d)? {
                if !ordre.iter().any(|x| x.0 == i) {
                    ordre.push((i, false));
                }
            }
            ordre.truncate(CONSEIL_MAX);
            if let Some(i) = aussi.filter(|&i| i < o.len() && !ordre.iter().any(|x| x.0 == i)) {
                ordre.push((i, false));
            }
            let graine = PyRandom::new(w).getrandbits(30);
            let notes: Vec<(usize, f64, bool)> = ordre
                .into_iter()
                .map(|(i, sien)| {
                    let v = (0..n as u64).map(|m| ia.simule(&c, d.player, &o[i], graine + m) as f64).sum::<f64>() / n as f64;
                    (i, etalonner((1.0 + v) / 2.0, PENTE_JUGE), sien)
                })
                .collect();
            let mut b = 0; // à égalité, le préféré du réseau
            for (i, x) in notes.iter().enumerate() {
                if x.2 && x.1 > notes[b].1 {
                    b = i;
                }
            }
            let mut l: Vec<(usize, f64, f64, bool, bool)> = notes.iter().map(|&(i, p, sien)| (i, p - notes[b].1, p, sien, p <= 0.0)).collect();
            let premier = l.remove(b);
            l.sort_by(|a, b| b.1.total_cmp(&a.1));
            l.insert(0, premier);
            Ok(l)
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
        let mut c = if r.vrai { g.clone_game() } else { self.monde(g, me, r.pioches, w) };
        let tour = c.turn_no;
        for (i, a) in seq.iter().enumerate() {
            if i > 0 {
                // les fenêtres de réaction, puis ma prochaine décision du même tour
                self.regler(&mut c, vu)?;
                if c.winner.is_some() || c.tp != me || c.turn_no != tour {
                    break;
                }
                if !permis(&mut c, me, a)? {
                    continue;
                }
            }
            self.suivre(&mut c, me, r.fil.get(i), r.vrai);
            vu(&mut c, Moment::Coup(me, a))?;
            c.apply(a);
        }
        // tour déjà fini en route : s'arrêter à la prochaine décision « main », sans jouer le tour suivant
        self.jouer(&mut c, &|c, d| d.kind == "main" && c.turn_no != tour, vu)?;
        c.agents = self.agents();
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
