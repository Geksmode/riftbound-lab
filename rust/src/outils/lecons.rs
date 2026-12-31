//! Réserve fixe de décisions étudiées (2026-12-30). Les simulations coûtent cher et l'apprentissage presque rien : on simule une fois, puis on compare
//! des réglages sur les mêmes leçons. Une partie sur dix n'est jamais apprise ; le **gain** y dit si le réseau retrouve ce que les simulations
//! avaient trouvé sur des positions nouvelles : `somme (p_après - p_avant) * note`, en chance de gagner de -1 à 1, par décision étudiée.
//! **Il ne classe pas des joueurs** : les coups que le départ juge improbables n'y comptent pas (la 5282, plus faible, y dépasse la 10726).
use super::pool;
use super::ppo::{partie, Adam, Reglages};
use crate::autojeu::agent::Alea;
use crate::autojeu::reseau::{probas, Passe, Reseau};
use crate::autojeu::vue::{Jeton, Vue, NV, NX};
use std::io::Write;
use std::sync::Arc;
use std::time::Instant;

#[derive(Clone, Debug)]
pub struct Lecon {
    pub partie: u64,
    pub vue: Vue,
    /// valeur à apprendre (résultat et avis du réseau mêlés, `ppo::exemples`)
    pub cible: f32,
    /// option, note sur chaque moitié des mondes ; vide : décision ordinaire, gardée pour que la politique n'y bouge pas
    pub notes: Vec<(u16, f32, f32)>,
}

/// Une leçon à la suite de `b` : longueur, puis champs (petit-boutiste). Seuls les critères non nuls des jetons sont écrits.
pub fn ecrire(l: &Lecon, b: &mut Vec<u8>) {
    let debut = b.len();
    b.extend([0; 4]);
    let u = |b: &mut Vec<u8>, x: usize| b.extend((x as u32).to_le_bytes());
    let f = |b: &mut Vec<u8>, x: f32| b.extend(x.to_le_bytes());
    b.extend(l.partie.to_le_bytes());
    f(b, l.cible);
    u(b, l.notes.len());
    for &(i, x, y) in &l.notes {
        u(b, i as usize);
        f(b, x);
        f(b, y);
    }
    let v = &l.vue;
    u(b, v.jetons.len());
    for j in &v.jetons {
        b.extend(j.carte.to_le_bytes());
        b.extend([j.zone, j.groupe, j.x.iter().filter(|x| **x != 0.0).count() as u8]);
        for (i, x) in j.x.iter().enumerate().filter(|(_, x)| **x != 0.0) {
            b.push(i as u8);
            f(b, *x);
        }
    }
    u(b, v.sacs.len());
    for &(s, c) in &v.sacs {
        b.push(s);
        b.extend(c.to_le_bytes());
    }
    v.g.iter().for_each(|x| f(b, *x));
    for t in [&v.ctx, &v.traits] {
        u(b, t.len());
        t.iter().for_each(|x| b.extend(x.to_le_bytes()));
    }
    u(b, v.refs.len());
    v.refs.iter().for_each(|&(r, j)| b.extend([r, j]));
    u(b, v.fins.len());
    for &(d, r) in &v.fins {
        u(b, d as usize);
        u(b, r as usize);
    }
    let n = (b.len() - debut - 4) as u32;
    b[debut..debut + 4].copy_from_slice(&n.to_le_bytes());
}

struct Lit<'a>(&'a [u8]);

impl Lit<'_> {
    fn n<const N: usize>(&mut self) -> [u8; N] {
        let (a, b) = self.0.split_at(N);
        self.0 = b;
        a.try_into().unwrap()
    }
    fn u(&mut self) -> usize {
        u32::from_le_bytes(self.n()) as usize
    }
    fn h(&mut self) -> u16 {
        u16::from_le_bytes(self.n())
    }
    fn o(&mut self) -> u8 {
        self.n::<1>()[0]
    }
    fn f(&mut self) -> f32 {
        f32::from_le_bytes(self.n())
    }
}

/// Débuts et fins des leçons d'une réserve ; une dernière leçon coupée (arrêt brutal) est ignorée.
fn places(b: &[u8]) -> Vec<(usize, usize)> {
    let (mut i, mut out) = (0, vec![]);
    while i + 4 <= b.len() {
        let f = i + 4 + u32::from_le_bytes(b[i..i + 4].try_into().unwrap()) as usize;
        if f > b.len() {
            break;
        }
        out.push((i + 4, f));
        i = f;
    }
    out
}

fn numero(b: &[u8]) -> u64 {
    u64::from_le_bytes(b[..8].try_into().unwrap())
}

fn lecon(x: &[u8]) -> Lecon {
    let mut r = Lit(x);
    let (partie, cible) = (u64::from_le_bytes(r.n()), r.f());
    let notes = (0..r.u()).map(|_| (r.u() as u16, r.f(), r.f())).collect();
    let jetons = (0..r.u())
        .map(|_| {
            let (carte, zone, groupe, k) = (r.h(), r.o(), r.o(), r.o());
            let mut x = [0.0; NX];
            for _ in 0..k {
                let i = r.o() as usize;
                x[i] = r.f();
            }
            Jeton { carte, zone, groupe, x }
        })
        .collect();
    let sacs = (0..r.u()).map(|_| (r.o(), r.h())).collect();
    let g = (0..NV).map(|_| r.f()).collect();
    let ctx = (0..r.u()).map(|_| r.h()).collect();
    let traits = (0..r.u()).map(|_| r.h()).collect();
    let refs = (0..r.u()).map(|_| (r.o(), r.o())).collect();
    let fins = (0..r.u()).map(|_| (r.u() as u32, r.u() as u32)).collect();
    Lecon { partie, cible, notes, vue: Vue { jetons, sacs, g, ctx, traits, refs, fins } }
}

pub fn lire(b: &[u8]) -> Vec<Lecon> {
    places(b).into_iter().map(|(i, f)| lecon(&b[i..f])).collect()
}

/// Réserves (fichiers séparés par des virgules) gardées en octets, environ quatre fois moins de mémoire que des `Lecon` : (octets, leçons à
/// apprendre, leçons étudiées des parties de contrôle).
type Reserve = (Vec<u8>, Vec<(usize, usize)>, Vec<Lecon>);
fn reserve(f: &str) -> Reserve {
    let mut b = vec![];
    for x in f.split(',') {
        let mut t = std::fs::read(x).unwrap_or_else(|e| panic!("{x} : {e}"));
        t.truncate(places(&t).last().map_or(0, |p| p.1));
        b.extend(t);
    }
    let (controle, appris): (Vec<_>, Vec<_>) = places(&b).into_iter().partition(|p| numero(&b[p.0..p.1]) % 10 == 0);
    let controle = controle.into_iter().map(|p| lecon(&b[p.0..p.1])).filter(|l| !l.notes.is_empty()).collect();
    (b, appris, controle)
}

/// `autojeu etudie <réserve> <minutes> <graine> depart=<poids> etude=0.3 simu=m:2` : joue, étudie, ajoute à la réserve. À côté de chaque
/// décision étudiée, une décision ordinaire. Une graine par appel : la même deux fois rejouerait les mêmes parties.
pub fn etudie(f: &str, minutes: f64, graine: u64, r: &Reglages) {
    assert!(r.etude > 0.0 && graine > 0, "etude= et une graine positive");
    let net = Arc::new(Reseau::lire(&r.depart));
    let mut sortie = std::fs::OpenOptions::new().create(true).append(true).open(f).expect("réserve");
    let (t0, mut lot, mut n, mut gain) = (Instant::now(), 0u64, 0usize, 0.0f64);
    while t0.elapsed().as_secs_f64() < minutes * 60.0 {
        let k = 32 * r.procs as u64;
        let graines: Vec<u64> = (0..k).map(|i| graine * 1_000_000_000 + lot * k + i).collect();
        for x in pool::map(r.procs, &graines, |&g| pool::attempt(|| (g, partie(g, &net, None, r).0))) {
            let (g, ex) = match x {
                Ok(x) => x,
                Err(e) => {
                    println!("ERREUR {e}");
                    continue;
                }
            };
            let (etudiees, autres): (Vec<_>, Vec<_>) = ex.into_iter().partition(|e| e.etude.is_some());
            let saut = (autres.len() / etudiees.len().max(1)).max(1);
            let m = etudiees.len();
            let mut b = vec![];
            for e in etudiees.into_iter().chain(autres.into_iter().step_by(saut).take(m)) {
                n += e.etude.is_some() as usize;
                gain += e.etude.as_ref().map_or(0.0, |x| x.gain as f64);
                ecrire(&Lecon { partie: g, cible: e.cible, notes: e.etude.map_or(vec![], |x| x.notes), vue: e.vue }, &mut b);
            }
            sortie.write_all(&b).expect("réserve");
        }
        lot += 1;
        if lot % 8 == 0 {
            println!("{:.0} min | {} parties | {n} étudiées | gain possible {:.4}", t0.elapsed().as_secs_f64() / 60.0, lot * k, gain / n.max(1) as f64);
        }
    }
    println!("fin : {n} étudiées, gain possible {:.4}", gain / n.max(1) as f64);
}

/// Gain du réseau `net` sur celui de départ, par décision étudiée, et son écart-type (décisions d'une même partie groupées).
pub fn gain(avant: &Reseau, net: &Reseau, l: &[Lecon], procs: usize) -> (f64, f64) {
    let morceaux: Vec<&[Lecon]> = l.chunk_by(|a, b| a.partie == b.partie).collect();
    let v = pool::map(procs, &morceaux, |m| {
        let (mut t, mut p, mut q, mut s, mut n) = (Passe::default(), vec![], vec![], 0.0f64, 0usize);
        for x in m.iter().filter(|x| !x.notes.is_empty()) {
            avant.calcul(&x.vue, &mut t);
            probas(&t.notes, &mut p);
            net.calcul(&x.vue, &mut t);
            probas(&t.notes, &mut q);
            // notes centrées : déplacer du poids vers une option non simulée ne rapporte ni ne coûte
            let w: f32 = x.notes.iter().map(|n| p[n.0 as usize]).sum();
            let moy = x.notes.iter().map(|n| p[n.0 as usize] * (n.1 + n.2) / 2.0).sum::<f32>() / w;
            s += x.notes.iter().map(|n| (q[n.0 as usize] - p[n.0 as usize]) * ((n.1 + n.2) / 2.0 - moy)).sum::<f32>() as f64;
            n += 1;
        }
        (s, n as f64)
    });
    let n: f64 = v.iter().map(|x| x.1).sum::<f64>().max(1.0);
    let m = v.iter().map(|x| x.0).sum::<f64>() / n;
    (m, v.iter().map(|x| (x.0 - m * x.1).powi(2)).sum::<f64>().sqrt() / n)
}

/// Plusieurs réserves : « a.bin,b.bin ». `autojeu revise <réserve> <sortie.bin> <graine> depart=<poids>` : apprend la réserve en `passes` passages, mesure après chacun sur les parties
/// jamais apprises, garde les poids du dernier.
pub fn revise(f: &str, sortie: &str, graine: u64, r: &Reglages) {
    let avant = Reseau::lire(&r.depart);
    let (octets, appris, controle) = reserve(f);
    let lit = |p: &(usize, usize)| lecon(&octets[p.0..p.1]);
    println!("{} leçons apprises, étudiées ou non, {} étudiées gardées pour le contrôle, {r:?}", appris.len(), controle.len());
    let debut: Vec<Lecon> = appris[..appris.len() / 10].iter().map(lit).collect();
    // la politique de départ, une fois pour toutes
    let p0: Vec<Vec<f32>> = pool::map(r.procs, &appris.chunks(4096).collect::<Vec<_>>(), |m| {
        let mut t = Passe::default();
        m.iter()
            .map(|x| {
                let l = lit(x);
                avant.calcul(&l.vue, &mut t);
                let mut p = vec![];
                probas(&t.notes, &mut p);
                if !l.notes.is_empty() {
                    let n: Vec<(usize, f32)> = l.notes.iter().map(|n| (n.0 as usize, (n.1 + n.2) / 2.0)).collect();
                    p = super::etude::corrige(&p, &n, r.chaleur).0;
                }
                p
            })
            .collect::<Vec<_>>()
    })
    .into_iter()
    .flatten()
    .collect();
    let mut net = avant.clone();
    let mut adam = Adam::new(net.w.len());
    let mut gs: Vec<Vec<f32>> = (0..r.procs).map(|_| vec![0.0; net.w.len()]).collect();
    let mut alea = Alea::new(graine);
    let mut ordre: Vec<usize> = (0..appris.len()).collect();
    let pas_total = r.passes * ordre.len().div_ceil(r.paquet);
    let mut fait = 0;
    for passe in 1..=r.passes {
        for i in (1..ordre.len()).rev() {
            ordre.swap(i, alea.sous(i + 1));
        }
        for lot in ordre.chunks(r.paquet) {
            std::thread::scope(|s| {
                for (g, part) in gs.iter_mut().zip(lot.chunks(lot.len().div_ceil(r.procs))) {
                    let (net, appris, p0, lit) = (&net, &appris, &p0, &lit);
                    s.spawn(move || {
                        let (mut t, mut p) = (Passe::default(), vec![]);
                        for &i in part {
                            let l = lit(&appris[i]);
                            net.calcul(&l.vue, &mut t);
                            probas(&t.notes, &mut p);
                            p.iter_mut().zip(&p0[i]).for_each(|(x, c)| *x = r.poids * (*x - c));
                            net.gradient(&l.vue, &t, &p, t.valeur - l.cible, g);
                        }
                    });
                }
            });
            // le pas descend jusqu'à zéro
            let lr = r.pas * (1.0 - fait as f32 / pas_total as f32);
            adam.pas(&mut net.w, &mut gs, lot.len() as f32, lr);
            fait += 1;
        }
        let (a, b) = (gain(&avant, &net, &debut, r.procs), gain(&avant, &net, &controle, r.procs));
        println!("passe {passe} | gain sur l'appris {:.5} ± {:.5} | gain sur le contrôle {:.5} ± {:.5}", a.0, a.1, b.0, b.1);
    }
    net.ecrire(sortie).expect("poids");
}

/// `autojeu examine <réserve> <poids>... depart=<poids>` : gain de chaque fichier de poids sur les parties de contrôle de la réserve.
pub fn examine(f: &str, poids: &[String], r: &Reglages) {
    let avant = Reseau::lire(&r.depart);
    let l = reserve(f).2;
    for x in poids {
        let (m, e) = gain(&avant, &Reseau::lire(x), &l, r.procs);
        println!("{x} : gain {m:.5} ± {e:.5} ({} décisions)", l.len());
    }
}
