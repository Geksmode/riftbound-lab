//! « Jouer autour » (2026-12-29, demande de l'utilisateur : « c'est pas des échecs […] il faut dire à quelle carte on doit jouer autour, avec les
//! runes disponibles, les cartes qui sont passées, le nombre de cartes dans la main, trouver le play qui a le plus de chances de passer »).
//!
//! Ma suite est jouée une fois sans aucune réaction adverse. À chaque fenêtre où l'adversaire pourrait répondre, chaque carte qu'il peut
//! encore avoir (deck, main et cartes cachées confondus : ce que je ne vois pas) est essayée si ses runes la paient : le moteur donne ses
//! coups légaux. Le reste du tour est joué sans autre réaction. Pour chaque carte on garde l'usage qui me fait le plus mal.
//! La probabilité qu'il ait au moins une des cartes d'une liste est exacte (tirage sans remise de sa main parmi les cartes non vues).
//!
//! Limites : une seule carte de réaction à la fois ; ses capacités déjà en jeu ne sont pas utilisées ; sa main est supposée tirée au hasard,
//! alors qu'il garde sans doute ses bonnes cartes plus longtemps.
use std::collections::BTreeMap;

use super::{permis, Juge, Moment, Regles, Segment};
use crate::ai::{counters, determinize, kind_of, set_counters, tup};
use crate::game::{Game, Res, Zone, O};
use crate::pyrandom::PyRandom;
use crate::value::Value;

/// Essais au plus par carte et par fenêtre (une carte peut viser beaucoup de choses).
const ESSAIS: usize = 10;

/// Ce qu'une carte ferait à ma suite : chance brute de mon point de vue après son pire usage.
pub struct Coup {
    pub avec: f64,
    /// coup adverse, et partie au moment où il est joué (pour l'écrire)
    pub texte: String,
    /// position à la fin de mon tour après ce coup
    pub fin: Game,
}

/// Les cartes adverses que je ne vois pas, au début de la suite.
pub struct Inconnues {
    /// nom → (copies non vues, copies dans son deck en tout)
    pub cartes: BTreeMap<String, (usize, usize)>,
    pub main: usize,
    pub total: usize,
    /// cartes cachées ([Hidden]) posées sur le terrain
    pub cachees: usize,
    /// sa main m'a été montrée ce tour-ci : les probabilités valent 0 ou 1
    pub montree: Option<Vec<String>>,
}

impl Inconnues {
    pub fn de(g: &Game, me: usize) -> Inconnues {
        let opp = 1 - me;
        let p = &g.p[opp];
        let fd: Vec<O> = g.bfs.iter().flat_map(|b| b.facedowns.iter().copied()).filter(|&c| g.o(c).owner == opp).collect();
        let mut cartes: BTreeMap<String, (usize, usize)> = BTreeMap::new();
        for &c in p.deck.iter().chain(&p.hand).chain(&fd) {
            cartes.entry(g.cname(c).to_string()).or_default().0 += 1;
        }
        let ailleurs = p.trash.iter().chain(&p.banish).chain(g.board.iter().filter(|&&o| g.o(o).owner == opp && !g.o(o).token));
        for &c in p.deck.iter().chain(&p.hand).chain(&fd).chain(ailleurs) {
            if let Some(x) = cartes.get_mut(g.cname(c)) {
                x.1 += 1;
            }
        }
        let montree = (p.revealed_turn == g.turn_no).then(|| p.hand.iter().map(|&c| g.cname(c).to_string()).collect());
        Inconnues { total: p.deck.len() + p.hand.len() + fd.len(), main: p.hand.len(), cachees: fd.len(), cartes, montree }
    }

    /// Probabilité qu'il ne tienne aucune des cartes `main` maintenant, ni aucune des cartes `apres` à son prochain tour (il pioche une carte).
    pub fn sans_tout(&self, main: &[&str], apres: &[&str]) -> f64 {
        let mut u: Vec<&str> = main.iter().chain(apres).copied().collect();
        u.sort();
        u.dedup();
        let k: usize = apres.iter().filter_map(|n| self.cartes.get(*n)).map(|x| x.0).sum();
        let pioche = if apres.is_empty() { 1.0 } else { 1.0 - (k as f64 / self.total.saturating_sub(self.main).max(1) as f64).min(1.0) };
        self.sans(&u) * pioche
    }

    /// Probabilité qu'il n'ait en main aucune des cartes nommées.
    pub fn sans(&self, noms: &[&str]) -> f64 {
        if let Some(m) = &self.montree {
            return if m.iter().any(|x| noms.contains(&x.as_str())) { 0.0 } else { 1.0 };
        }
        let k: usize = noms.iter().filter_map(|n| self.cartes.get(*n)).map(|x| x.0).sum();
        // produit (N - K - i) / (N - i), i = 0 .. main - 1
        (0..self.main).map(|i| self.total.saturating_sub(k + i) as f64 / (self.total - i).max(1) as f64).product()
    }
}

/// Met la carte `o` dans la main de `pid`, à la place de la dernière : sa main garde sa taille. Faux si sa main est vide.
fn tenir(g: &mut Game, pid: usize, o: O) -> bool {
    if g.p[pid].hand.contains(&o) {
        return true;
    }
    let (Some(i), Some(x)) = (g.p[pid].deck.iter().position(|&x| x == o), g.p[pid].hand.last().copied()) else { return false };
    g.p[pid].hand.pop();
    g.p[pid].hand.push(o);
    g.p[pid].deck[i] = x;
    g.o_mut(x).zone = Some(Zone::Deck);
    g.o_mut(o).zone = Some(Zone::Hand);
    true
}

/// Échange toute copie de `nom` dans la main de `pid` contre la première autre carte de son deck.
fn lacher(g: &mut Game, pid: usize, nom: &str) {
    for k in 0..g.p[pid].hand.len() {
        let h = g.p[pid].hand[k];
        if g.cname(h) != nom {
            continue;
        }
        let Some(j) = g.p[pid].deck.iter().position(|&d| g.cname(d) != nom) else { continue };
        let d = g.p[pid].deck[j];
        (g.p[pid].hand[k], g.p[pid].deck[j]) = (d, h);
        g.o_mut(d).zone = Some(Zone::Hand);
        g.o_mut(h).zone = Some(Zone::Deck);
    }
}

/// Le monde `w` vu de `me`, où l'adversaire tient (`tient`) ou ne tient pas la carte `nom` (`outils::banc_revue`). None : impossible.
pub fn monde_avec(g: &Game, me: usize, pioches: &[O], w: i128, nom: &str, tient: bool) -> Option<Game> {
    let opp = 1 - me;
    let mut c = g.clone_game();
    determinize(&mut c, me, &mut PyRandom::new(w));
    c.rng = PyRandom::new(w * 2 + 1);
    c.p[me].deck.retain(|x| !pioches.contains(x));
    c.p[me].deck.splice(0..0, pioches.iter().copied());
    lacher(&mut c, opp, nom);
    if tient {
        let o = c.p[opp].deck.iter().copied().find(|&o| c.cname(o) == nom)?;
        tenir(&mut c, opp, o).then_some(())?;
    }
    Some(c)
}

/// Ce que l'adversaire tient au début de son prochain tour, et ma chance ensuite : chance avec la carte, sans elle, et son tour.
pub struct Apres {
    pub avec: f64,
    pub sans: f64,
    /// ses coups quand il la joue ; vide s'il ne la joue pas
    pub coups: Vec<String>,
}

impl Juge {
    /// Depuis `fin` (mon tour fini, sans réaction), son prochain tour avec chaque carte non vue dans sa main, puis avec sa main sans elle : même
    /// monde, mêmes tirages. Il joue son tour comme dans `juger`.
    pub fn apres_avec(&self, fin: &Game, me: usize) -> Res<BTreeMap<String, Apres>> {
        let n0 = counters(fin);
        let r = self.apres_monde(fin, me);
        set_counters(fin, n0);
        r
    }

    fn apres_monde(&self, fin: &Game, me: usize) -> Res<BTreeMap<String, Apres>> {
        let opp = 1 - me;
        let mut out = BTreeMap::new();
        if fin.winner.is_some() || fin.tp != opp || fin.p[opp].hand.is_empty() {
            return Ok(out);
        }
        let regles = Regles { principale: true, ..Default::default() };
        let mut noms: BTreeMap<String, O> = BTreeMap::new();
        for &o in fin.p[opp].hand.iter().chain(&fin.p[opp].deck) {
            noms.entry(fin.cname(o).to_string()).or_insert(o);
        }
        let essai = |c: Game, lui: &mut Vec<String>| -> Res<f64> {
            let r = self.noter(c, me, regles, &mut |g, m| {
                if let Moment::Coup(p, a) = m {
                    if p == opp {
                        lui.push(crate::replay::describe(g, a, opp, None));
                    }
                }
                Ok(())
            });
            r.map(|x| x.0)
        };
        let pose = || {
            let mut c = fin.clone_game();
            c.agents = self.agents();
            c
        };
        let mut lui = vec![];
        let base = essai(pose(), &mut lui)?;
        for (nom, o) in noms {
            let tenue = fin.p[opp].hand.iter().any(|&h| fin.cname(h) == nom);
            let mut coups = vec![];
            let avec = if tenue {
                coups = lui.clone();
                base
            } else {
                let mut c = pose();
                tenir(&mut c, opp, o);
                essai(c, &mut coups)?
            };
            // le monde la lui donnait déjà : la même main sans elle, et ses coups de ce monde
            let sans = if tenue {
                let mut c = pose();
                lacher(&mut c, opp, &nom);
                essai(c, &mut vec![])?
            } else {
                base
            };
            if !coups.iter().any(|t| t.contains(&nom)) {
                coups.clear();
            }
            out.insert(nom, Apres { avec, sans, coups });
        }
        Ok(out)
    }

    /// Ma suite `seq` sans réaction adverse, dans le monde `w`, et le pire usage de chaque carte adverse possible : (fin de mon tour sans
    /// réaction, nom → coup). `fil` : mes réactions et réponses de la partie (`Regles::fil`). Les compteurs d'objets sont rendus.
    pub fn parades(&self, g: &Game, me: usize, pioches: &[O], seq: &[Value], fil: &[Segment], w: i128) -> Res<(Game, BTreeMap<String, Coup>)> {
        let n0 = counters(g);
        let r = self.parades_monde(g, me, pioches, seq, fil, w);
        set_counters(g, n0);
        r
    }

    fn parades_monde(&self, g: &Game, me: usize, pioches: &[O], seq: &[Value], fil: &[Segment], w: i128) -> Res<(Game, BTreeMap<String, Coup>)> {
        let pose = |g: &Game| {
            let mut c = g.clone_game();
            c.agents = self.agents();
            c
        };
        let opp = 1 - me;
        let mut c = self.monde(g, me, pioches, w);
        let tour = c.turn_no;
        let mut fenetres: Vec<(Game, usize, bool)> = vec![];
        self.suivre(&mut c, me, fil.first(), false);
        c.apply(&seq[0]);
        self.derouler(&mut c, me, tour, seq, fil, 1, Some(&mut fenetres))?;
        let mut pires: BTreeMap<String, Coup> = BTreeMap::new();
        for (f, i, prio) in fenetres {
            // une carte de chaque nom dans sa main, pour demander au moteur ce qui est jouable et payable ici
            let mut tout = pose(&f);
            if f.p[opp].revealed_turn != f.turn_no {
                let mut noms: Vec<String> = tout.p[opp].hand.iter().map(|&o| f.cname(o).to_string()).collect();
                for o in f.p[opp].deck.clone() {
                    let n = f.cname(o).to_string();
                    if !noms.contains(&n) {
                        noms.push(n);
                        tout.o_mut(o).zone = Some(Zone::Hand);
                        tout.p[opp].hand.push(o);
                    }
                }
                let main = tout.p[opp].hand.clone();
                tout.p[opp].deck.retain(|o| !main.contains(o));
            }
            let opts = if prio { tout.options_priority(opp)? } else { tout.options_focus(opp)? };
            let mut vus: BTreeMap<String, usize> = BTreeMap::new();
            for a in opts {
                let l = a.list();
                if kind_of(&a) != "play" || l[2].opt_str() != Some("hand") {
                    continue;
                }
                let Some(o) = crate::actions::as_uid(&l[1]).and_then(|u| tout.p[opp].hand.iter().copied().find(|&o| tout.o(o).uid == u)) else { continue };
                let nom = tout.cname(o).to_string();
                let v = vus.entry(nom.clone()).or_default();
                *v += 1;
                if *v > ESSAIS {
                    continue;
                }
                let mut b = pose(&f);
                if !tenir(&mut b, opp, o) {
                    continue; // main vide : il n'a rien à jouer
                }
                let texte = crate::replay::describe(&mut b, &a, opp, None);
                b.agents = crate::game::Agents(f.agents.0.clone()); // mes décisions de la partie qui restent à refaire
                b.apply(&a);
                self.derouler(&mut b, me, tour, seq, fil, i, None)?;
                let avec = self.chance(&mut b, me)?;
                if pires.get(&nom).is_none_or(|p| avec < p.avec) {
                    pires.insert(nom, Coup { avec, texte, fin: b });
                }
            }
        }
        Ok((c, pires))
    }

    /// Joue la suite à partir de son coup `i` : l'adversaire passe toujours, mes propres réactions sont celles de la partie (`fil`), sinon du réseau. S'arrête à la phase
    /// principale du tour suivant. `fen` reçoit chaque fenêtre adverse : (partie, prochain coup de la suite, priorité ou focus).
    #[allow(clippy::too_many_arguments)]
    fn derouler(&self, c: &mut Game, me: usize, tour: i64, seq: &[Value], fil: &[Segment], mut i: usize, mut fen: Option<&mut Vec<(Game, usize, bool)>>) -> Res<()> {
        for _ in 0..600 {
            let Some(d) = c.advance(false) else { break };
            if d.kind == "main" {
                if d.player != me || c.turn_no != tour {
                    break;
                }
                self.suivre(c, me, None, false);
                let mut a = tup(&["end"]);
                while i < seq.len() {
                    i += 1;
                    if permis(c, me, &seq[i - 1])? {
                        a = seq[i - 1].clone();
                        self.suivre(c, me, fil.get(i - 1), false);
                        break;
                    }
                }
                c.apply(&a);
            } else if d.player == me {
                let mut j = std::mem::replace(&mut c.agents.0[me], Box::new(self.joueur()));
                let a = j.decide(c, &d);
                c.agents.0[me] = j;
                c.apply(&a?);
            } else {
                if let Some(f) = fen.as_deref_mut().filter(|_| c.turn_no == tour) {
                    let mut x = c.clone_game();
                    x.agents = crate::game::Agents(c.agents.0.clone());
                    f.push((x, i, d.kind == "priority"));
                }
                c.apply(&tup(&["pass"]));
            }
        }
        c.agents = self.agents();
        Ok(())
    }

    /// Chance (0 à 1, non étalonnée) d'une position où mon tour vient de finir, réponse adverse comprise : même barème que `juger`.
    pub fn chance_apres(&self, c: Game, me: usize) -> Res<f64> {
        let n0 = counters(&c);
        let r = Regles { principale: true, ..Default::default() };
        let copie = {
            let mut x = c.clone_game();
            x.agents = self.agents();
            x
        };
        let v = self.noter(copie, me, r, &mut |_, _| Ok(()));
        set_counters(&c, n0);
        v.map(|x| x.0)
    }
}
