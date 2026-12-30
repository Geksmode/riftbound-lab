//! Apprendre des simulations (2026-12-30) : pendant l'auto-jeu, une part des décisions est étudiée. Chaque option crédible est jouée jusqu'à
//! la fin des simulations dans les mêmes mondes, et le réseau apprend la note de **toutes** les options, au lieu du seul résultat de la partie.
//! La partie continue avec le coup tiré par la politique : l'étude ne change pas les positions rencontrées.
use super::agent::{Alea, Joueur};
use super::chercheur::{Chercheur, Recherche};
use super::reseau::{probas, Passe};
use crate::game::{Agent, Decision, Game, Res, O};
use crate::value::{Map, Value};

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

/// Politique corrigée par les notes : `p * exp((note - moyenne) / chaleur)`. Une option non simulée garde la note moyenne.
pub fn corrige(p: &[f32], notes: &[(usize, f32)], chaleur: f32) -> (Vec<f32>, f32) {
    let s: f32 = notes.iter().map(|&(i, _)| p[i]).sum();
    let moy = notes.iter().map(|&(i, q)| p[i] * q).sum::<f32>() / s;
    let mut l: Vec<f32> = p.iter().map(|x| x.max(1e-12).ln()).collect();
    for &(i, q) in notes {
        l[i] += (q - moy) / chaleur;
    }
    let mut c = vec![];
    probas(&l, &mut c);
    (c, moy)
}

/// Joue comme `joueur` et étudie une part de ses décisions.
pub struct Etudiant {
    pub joueur: Joueur,
    pub chercheur: Chercheur,
    pub part: f32,
    pub chaleur: f32,
    /// tirages à part : sans étude, la partie est exactement celle de `joueur`
    pub alea: Alea,
}

impl Etudiant {
    pub fn new(joueur: Joueur, graine: u64, r: Recherche, part: f32, chaleur: f32) -> Etudiant {
        let chercheur = Chercheur::new(joueur.reseau.clone(), graine, r);
        Etudiant { joueur, chercheur, part, chaleur, alea: Alea::new(graine ^ 0x5e7d_0000_0000) }
    }

    /// Notes des options crédibles dans les mêmes mondes ; None s'il n'y en a qu'une.
    fn etudie(&mut self, g: &Game, d: &Decision, p: &[f32]) -> Option<Etude> {
        let (o, r) = (d.options.as_ref()?, self.chercheur.r);
        let mut vifs: Vec<usize> = (0..p.len()).filter(|&i| p[i] >= r.seuil).collect();
        vifs.sort_by(|&a, &b| p[b].total_cmp(&p[a]).then(a.cmp(&b)));
        vifs.truncate(r.options);
        if vifs.len() < 2 {
            return None;
        }
        let graine = self.alea.u() >> 24;
        let moitie = |de: usize, a: usize| -> Vec<(usize, f32)> {
            vifs.iter().map(|&i| (i, (de..a).map(|w| self.chercheur.simule(g, d.player, &o[i], graine + w as u64)).sum::<f32>() / (a - de) as f32)).collect()
        };
        let m = r.mondes / 2;
        let (a, b) = (moitie(0, m), moitie(m, 2 * m));
        let toutes: Vec<(usize, f32)> = a.iter().zip(&b).map(|(x, y)| (x.0, (x.1 + y.1) / 2.0)).collect();
        let croise = |apprend: &[(usize, f32)], juge: &[(usize, f32)]| {
            let c = corrige(p, apprend, self.chaleur).0;
            juge.iter().map(|&(i, q)| (c[i] - p[i]) * q).sum::<f32>()
        };
        let gain = (croise(&a, &b) + croise(&b, &a)) / 2.0;
        let (cible, valeur) = corrige(p, &toutes, self.chaleur);
        let notes = a.iter().zip(&b).map(|(x, y)| (x.0 as u16, x.1, y.1)).collect();
        Some(Etude { cible, valeur, gain, notes })
    }
}

impl Agent for Etudiant {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        self.joueur.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        self.joueur.mulligan(g, pid)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let x = self.joueur.decide(g, d)?;
        if d.options.as_ref().is_some_and(|o| o.len() > 1) && self.alea.reel() < self.part {
            let trace = self.joueur.trace.clone().expect("l'étudiant note ses décisions");
            let (mut t, mut p) = (Passe::default(), vec![]);
            self.joueur.reseau.calcul(&trace.lock().unwrap().last().expect("décision notée").vue, &mut t);
            probas(&t.notes, &mut p);
            if let Some(e) = self.etudie(g, d, &p) {
                let mut tr = trace.lock().unwrap();
                let c = tr.last_mut().unwrap();
                c.valeur = e.valeur;
                c.etude = Some(e);
            }
        }
        Ok(x)
    }
    fn every_choice(&self) -> bool {
        self.joueur.tous
    }
    fn assigns(&self) -> bool {
        self.joueur.degats
    }
    /// Une copie de la partie sert à simuler : elle n'étudie pas et ne note rien.
    fn clone_box(&self) -> Box<dyn Agent> {
        let mut j = self.joueur.clone();
        j.trace = None;
        Box::new(j)
    }
}
