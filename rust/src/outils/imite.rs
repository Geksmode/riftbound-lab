//! Départ par imitation : le réseau apprend à prédire les coups d'une IA qui joue contre elle-même (glouton, rapide ; niveau 8,
//! plus fort et bien plus lent), et qui a gagné. PPO part ensuite de ces poids au lieu du hasard.
use super::ppo::{joueurs, Adam, Reglages};
use super::{exp_search::setup, pool};
use crate::autojeu::agent::Alea;
use crate::autojeu::reseau::{probas, Passe, Reseau};
use crate::autojeu::vue::{vue, Vue};
use crate::game::{Agent, Decision, Game, Res, O};
use crate::value::{Map, Value};
use std::sync::{Arc, Mutex};
use std::time::Instant;

/// Exemples gardés en mémoire (environ 6 Ko l'un).
const MEMOIRE: usize = 400_000;

type Notes = Arc<Mutex<Vec<(Vue, u16)>>>;

/// Laisse jouer le maître et note ce qu'il voyait et ce qu'il a choisi.
struct Copiste {
    maitre: Box<dyn Agent>,
    notes: Notes,
}

impl Copiste {
    fn note(&self, v: Vue, k: usize) {
        self.notes.lock().unwrap().push((v, k as u16));
    }
}

impl Agent for Copiste {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        let v = if options.len() > 1 { Some(vue(g, pid, kind, options, Some(ctx))?) } else { None };
        let k = self.maitre.choose(g, pid, kind, options, ctx)?;
        if let Some(v) = v {
            self.note(v, k);
        }
        Ok(k)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        let r = self.maitre.mulligan(g, pid)?;
        // les mêmes questions que `Joueur::mulligan`
        for i in 0..2usize {
            let mut o: Vec<Value> = vec![Value::Tuple(vec!["garde".into()])];
            o.extend(g.p[pid].hand.iter().filter(|c| !r[..i.min(r.len())].contains(*c)).map(|&c| Value::Obj(c)));
            let k = r.get(i).and_then(|c| o.iter().position(|x| *x == Value::Obj(*c))).unwrap_or(0);
            let v = vue(g, pid, if i == 0 { "mulligan" } else { "mulligan 2" }, &o, None)?;
            self.note(v, k);
            if k == 0 {
                break;
            }
        }
        Ok(r)
    }
    fn start(&mut self, g: &mut Game) {
        self.maitre.start(g)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let o = d.options.as_ref().expect("décision sans options");
        let v = if o.len() > 1 { Some(vue(g, d.player, d.kind, o, None)?) } else { None };
        let a = self.maitre.decide(g, d)?;
        if let (Some(v), Some(k)) = (v, o.iter().position(|x| *x == a)) {
            self.note(v, k);
        }
        Ok(a)
    }
    fn every_choice(&self) -> bool {
        self.maitre.every_choice()
    }
    fn wide_choice(&self, card: &str) -> bool {
        self.maitre.wide_choice(card)
    }
    fn assigns(&self) -> bool {
        self.maitre.assigns()
    }
    /// Une copie sert aux calculs du maître : elle ne note rien.
    fn clone_box(&self) -> Box<dyn Agent> {
        self.maitre.clone_box()
    }
    fn as_any(&mut self) -> Option<&mut dyn std::any::Any> {
        self.maitre.as_any()
    }
}

struct Lecon {
    vue: Vue,
    pris: u16,
    gain: f32,
}

fn partie(graine: i64, maitre: &str, decks: &str) -> Vec<Lecon> {
    let s = setup(graine, decks);
    let notes: [Notes; 2] = Default::default();
    let ag = joueurs([maitre, maitre], graine, &s, &[None, None])
        .into_iter()
        .zip(&notes)
        .map(|(maitre, n)| Box::new(Copiste { maitre, notes: n.clone() }) as Box<dyn Agent>)
        .collect();
    let g = crate::agents::play_game(&[s.decks[0].list(), s.decks[1].list()], ag, graine as i128, Some(s.first), false, 5000);
    let Some(w) = g.winner.filter(|w| *w >= 0) else { return vec![] };
    let mut out = vec![];
    for (i, n) in notes.iter().enumerate() {
        let gain = if w == i as i64 { 1.0 } else { -1.0 };
        out.extend(std::mem::take(&mut *n.lock().unwrap()).into_iter().map(|(vue, pris)| Lecon { vue, pris, gain }));
    }
    out
}

/// `autojeu imite <dossier> <maître> <minutes> <parties par lot> <graine>` : écrit `<dossier>/imite.bin` après chaque lot. Chaque
/// lot de parties neuves est d'abord prédit sans être appris (« accord » : mesure honnête), puis ajouté à la mémoire.
pub fn imite(dossier: &str, maitre: &str, minutes: f64, parties: usize, graine: u64, r: &Reglages) {
    std::fs::create_dir_all(dossier).expect("dossier");
    let f = format!("{dossier}/imite.bin");
    let mut net = if r.depart.is_empty() { Reseau::neuf(graine) } else { Reseau::lire(&r.depart) };
    let mut adam = Adam::new(net.w.len());
    let mut gs: Vec<Vec<f32>> = (0..r.procs).map(|_| vec![0.0; net.w.len()]).collect();
    let mut alea = Alea::new(graine);
    let mut memoire: Vec<Lecon> = vec![];
    let (t0, mut lot, mut total) = (Instant::now(), 0usize, 0usize);
    while t0.elapsed().as_secs_f64() < minutes * 60.0 {
        let graines: Vec<i64> = (0..parties).map(|i| (graine as usize * 1_000_000_000 + lot * parties + i) as i64).collect();
        let mut neufs = vec![];
        for x in pool::map(r.procs, &graines, |&g| pool::attempt(|| partie(g, maitre, &r.decks))) {
            match x {
                Ok(l) => neufs.extend(l),
                Err(e) => println!("ERREUR {e}"),
            }
        }
        lot += 1;
        total += neufs.len();
        // perte et accord sur des parties jamais vues
        let (mut t, mut p, mut m) = (Passe::default(), vec![], [0.0f64; 3]);
        for l in neufs.iter().step_by(8) {
            net.calcul(&l.vue, &mut t);
            probas(&t.notes, &mut p);
            let k = l.pris as usize;
            m[0] -= p[k].max(1e-12).ln() as f64;
            m[1] += p.iter().all(|x| *x <= p[k]) as u8 as f64;
            m[2] += ((t.valeur - l.gain) as f64).powi(2);
        }
        let n = neufs.len().div_ceil(8) as f64;
        println!(
            "lot {lot} | {:.0} min | {total} décisions | neuves : perte {:.3}, accord {:.1} %, erreur de valeur {:.3}",
            t0.elapsed().as_secs_f64() / 60.0,
            m[0] / n,
            100.0 * m[1] / n,
            m[2] / n
        );
        let nb = neufs.len();
        for l in neufs {
            if memoire.len() < MEMOIRE {
                memoire.push(l);
            } else {
                let i = alea.sous(MEMOIRE);
                memoire[i] = l;
            }
        }
        for _ in 0..(nb * r.passes).div_ceil(r.paquet) {
            let tire: Vec<usize> = (0..r.paquet).map(|_| alea.sous(memoire.len())).collect();
            std::thread::scope(|s| {
                for (g, part) in gs.iter_mut().zip(tire.chunks(r.paquet.div_ceil(r.procs))) {
                    let (net, memoire) = (&net, &memoire);
                    s.spawn(move || {
                        let (mut t, mut p) = (Passe::default(), vec![]);
                        for &i in part {
                            let l = &memoire[i];
                            net.calcul(&l.vue, &mut t);
                            probas(&t.notes, &mut p);
                            p[l.pris as usize] -= 1.0;
                            net.gradient(&l.vue, &t, &p, t.valeur - l.gain, g);
                        }
                    });
                }
            });
            adam.pas(&mut net.w, &mut gs, r.paquet as f32, r.pas);
        }
        net.ecrire(&f).unwrap();
    }
}
