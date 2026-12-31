//! Le joueur : à chaque vraie décision (deux options ou plus), le réseau note les options ; il en tire une (apprentissage) ou
//! prend la mieux notée (jeu). Aucune recherche, aucun tirage du monde caché.
use super::reseau::{probas, Passe, Reseau};
use super::vue::{vue, Vue};
use crate::game::{Agent, Decision, Game, Res, O};
use crate::value::{Map, Value};
use std::sync::{Arc, Mutex};

/// Tirages (xorshift64*), propres à l'auto-jeu : la même graine donne la même partie.
#[derive(Clone, Debug)]
pub struct Alea(u64);

impl Alea {
    pub fn new(g: u64) -> Alea {
        let mut a = Alea(g.wrapping_mul(0x9e37_79b9_7f4a_7c15) ^ 0x1234_5678_9abc_def1);
        if a.0 == 0 {
            a.0 = 1;
        }
        for _ in 0..4 {
            a.u();
        }
        a
    }
    /// État du générateur (partie enregistrée puis reprise).
    pub fn etat(&self) -> u64 {
        self.0
    }
    pub fn reprend(etat: u64) -> Alea {
        Alea(etat.max(1))
    }
    pub fn u(&mut self) -> u64 {
        self.0 ^= self.0 >> 12;
        self.0 ^= self.0 << 25;
        self.0 ^= self.0 >> 27;
        self.0.wrapping_mul(0x2545_f491_4f6c_dd1d)
    }
    pub fn reel(&mut self) -> f32 {
        (self.u() >> 40) as f32 / (1u64 << 24) as f32
    }
    pub fn sous(&mut self, n: usize) -> usize {
        (self.u() >> 16) as usize % n
    }
    pub fn normale(&mut self) -> f32 {
        let (a, b) = (self.reel().max(1e-7), self.reel());
        (-2.0 * a.ln()).sqrt() * (std::f32::consts::TAU * b).cos()
    }
}

/// Ce que les simulations ont dit d'une décision.
#[derive(Clone, Debug)]
pub struct Etude {
    /// probabilités à apprendre, une par option
    pub cible: Vec<f32>,
    /// valeur de la position : moyenne des notes, pesées par la politique qui joue
    pub valeur: f32,
    /// gain par décision si on suivait les notes, mesuré sans biais : cible tirée d'une moitié des mondes, notée sur l'autre
    pub gain: f32,
    /// notes brutes : option, moyenne sur chaque moitié des mondes
    pub notes: Vec<(u16, f32, f32)>,
}

/// Une décision jouée : ce qui était vu, l'option prise, sa log-probabilité, la valeur estimée.
pub struct Coup {
    pub vue: Vue,
    pub pris: u16,
    pub lp: f32,
    pub valeur: f32,
    /// ce que les simulations en ont dit, si la décision a été étudiée (`outils::etude`)
    pub etude: Option<Etude>,
}

pub type Trace = Arc<Mutex<Vec<Coup>>>;

#[derive(Clone)]
pub struct Joueur {
    pub reseau: Arc<Reseau>,
    pub alea: Alea,
    /// Vrai : prend toujours l'option la mieux notée.
    pub meilleur: bool,
    /// Décisions gardées pour l'apprentissage.
    pub trace: Option<Trace>,
    /// Voir tous les choix légaux, comme le joueur humain (`every_choice`) ; sinon les mêmes listes que le niveau 8, plus courtes.
    pub tous: bool,
    /// Répartit ses dégâts de combat (`Agent::assigns`), par la règle du niveau 8 : le réseau n'a pas appris cette question.
    pub degats: bool,
}

impl Joueur {
    pub fn new(reseau: Arc<Reseau>, graine: u64, meilleur: bool) -> Joueur {
        Joueur { reseau, alea: Alea::new(graine), meilleur, trace: None, tous: false, degats: true }
    }

    /// Indices des options de `d` et leur probabilité, de la préférée du réseau à la moins bonne.
    pub fn preferes(&self, g: &mut Game, d: &Decision) -> Res<Vec<(usize, f32)>> {
        let o = d.options.as_ref().expect("décision sans options");
        let mut t = Passe::default();
        self.reseau.calcul(&vue(g, d.player, d.kind, o, None)?, &mut t);
        let mut p = vec![];
        probas(&t.notes, &mut p);
        let mut l: Vec<(usize, f32)> = p.into_iter().enumerate().collect();
        l.sort_by(|a, b| b.1.total_cmp(&a.1).then(a.0.cmp(&b.0)));
        Ok(l)
    }

    /// Chance de gagner de `moi` selon le réseau (0 à 1, non étalonnée), vue du joueur qui doit décider.
    pub fn chance(&self, g: &mut Game, d: &Decision, moi: usize) -> Res<f64> {
        let mut t = Passe::default();
        self.reseau.calcul(&vue(g, d.player, d.kind, d.options.as_ref().expect("décision sans options"), None)?, &mut t);
        Ok((1.0 + if d.player == moi { t.valeur } else { -t.valeur } as f64) / 2.0)
    }

    fn joue(&mut self, g: &mut Game, pid: usize, sorte: &str, options: &[Value], ctx: Option<&Map>) -> Res<usize> {
        if options.len() < 2 {
            return Ok(0);
        }
        let v = vue(g, pid, sorte, options, ctx)?;
        let mut t = Passe::default();
        self.reseau.calcul(&v, &mut t);
        let mut p = vec![];
        probas(&t.notes, &mut p);
        let mut k = 0;
        if self.meilleur {
            for i in 1..p.len() {
                if p[i] > p[k] {
                    k = i;
                }
            }
        } else {
            let mut x = self.alea.reel();
            k = p.len() - 1;
            for (i, q) in p.iter().enumerate() {
                x -= q;
                if x < 0.0 {
                    k = i;
                    break;
                }
            }
        }
        if let Some(tr) = &self.trace {
            tr.lock().unwrap().push(Coup { vue: v, pris: k as u16, lp: p[k].max(1e-12).ln(), valeur: t.valeur, etude: None });
        }
        Ok(k)
    }
}

impl Agent for Joueur {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        if kind == "damage_pick" {
            return crate::ai::heur_choose(g, pid, kind, options, ctx);
        }
        self.joue(g, pid, kind, options, Some(ctx))
    }

    /// Une carte à la fois : en remettre une (deux au plus) ou garder.
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        let mut rendues = vec![];
        while rendues.len() < 2 {
            let mut o: Vec<Value> = vec![Value::Tuple(vec!["garde".into()])];
            o.extend(g.p[pid].hand.iter().filter(|c| !rendues.contains(*c)).map(|&c| Value::Obj(c)));
            let k = self.joue(g, pid, if rendues.is_empty() { "mulligan" } else { "mulligan 2" }, &o, None)?;
            if k == 0 {
                break;
            }
            rendues.push(o[k].obj());
        }
        Ok(rendues)
    }

    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let o = d.options.as_ref().expect("décision sans options");
        let k = self.joue(g, d.player, d.kind, o, None)?;
        Ok(o[k].clone())
    }

    fn every_choice(&self) -> bool {
        self.tous
    }
    fn assigns(&self) -> bool {
        self.degats
    }

    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}
