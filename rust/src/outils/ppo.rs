//! L'apprentissage : parties contre soi-même (et une part contre d'anciennes versions), puis PPO. Seule récompense : +1 pour une
//! victoire, -1 sinon (défaite, partie nulle ou arrêtée : faire durer ne paie pas). Aucun point de règle ni de stratégie n'est donné au réseau.
use super::etude::{Etude, Etudiant};
use super::{exp_search::setup, pool};
use crate::autojeu::agent::{Alea, Coup, Joueur, Trace};
use crate::autojeu::chercheur::{Chercheur, Recherche};
use crate::autojeu::reseau::{charge, niveau_nomme, probas, Passe, Reseau};
use crate::autojeu::vue::Vue;
use crate::game::Agent;
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::{Arc, Mutex};
use std::time::Instant;

#[derive(Clone, Debug)]
pub struct Reglages {
    /// parties par itération, passes sur les données, taille des paquets
    pub parties: usize,
    pub passes: usize,
    pub paquet: usize,
    pub pas: f32,
    pub entropie: f32,
    pub lambda: f32,
    pub coupe: f32,
    /// part des parties jouées contre une ancienne version, une version gardée toutes les `garde` itérations
    pub anciens: f32,
    pub garde: usize,
    /// autres adversaires fixes et leur part des parties : fichier de poids ou « glouton » ; le reste se joue contre soi-même
    pub groupe: Vec<(String, f32)>,
    /// tous les combien mesurer contre le glouton (150 paires, toujours les mêmes) ; 0 : jamais
    pub mesure: usize,
    pub decks: String,
    pub procs: usize,
    /// part des décisions étudiées par simulations (0 : auto-jeu simple), réglages de ces simulations, chaleur de la correction
    /// (basse : on suit les notes de près), poids d'une décision étudiée face à une décision ordinaire
    pub etude: f32,
    pub simu: Recherche,
    pub chaleur: f32,
    pub poids: f32,
    /// poids de départ (une imitation, par exemple) au lieu du hasard
    pub depart: String,
}

impl Default for Reglages {
    fn default() -> Self {
        Reglages {
            parties: 768,
            passes: 2,
            paquet: 2048,
            pas: 5e-4,
            entropie: 0.02,
            lambda: 0.95,
            coupe: 0.2,
            anciens: 0.2,
            garde: 25,
            groupe: vec![],
            mesure: 0,
            decks: "defaut".into(),
            procs: 4,
            etude: 0.0,
            simu: Recherche { mondes: 8, seuil: 0.01, ..Recherche::default() },
            chaleur: 0.15,
            poids: 1.0,
            depart: String::new(),
        }
    }
}

impl Reglages {
    pub fn lire(a: &[String]) -> Reglages {
        let mut r = Reglages::default();
        for x in a {
            let (k, v) = x.split_once('=').unwrap_or_else(|| panic!("réglage attendu « nom=valeur » : {x}"));
            let f = || v.parse::<f32>().unwrap_or_else(|_| panic!("nombre attendu : {x}"));
            match k {
                "parties" => r.parties = f() as usize,
                "passes" => r.passes = f() as usize,
                "paquet" => r.paquet = f() as usize,
                "pas" => r.pas = f(),
                "entropie" => r.entropie = f(),
                "lambda" => r.lambda = f(),
                "coupe" => r.coupe = f(),
                "anciens" => r.anciens = f(),
                "garde" => r.garde = f() as usize,
                // « groupe=v5282.bin:0.2,glouton:0.1 »
                "groupe" => {
                    r.groupe = v
                        .split(',')
                        .filter(|x| !x.is_empty())
                        .map(|x| {
                            let (nom, part) = x.rsplit_once(':').unwrap_or_else(|| panic!("groupe : « nom:part » attendu : {x}"));
                            (nom.into(), part.parse().ok().filter(|p| *p > 0.0).unwrap_or_else(|| panic!("groupe : part positive attendue : {x}")))
                        })
                        .collect()
                }
                "mesure" => r.mesure = f() as usize,
                "decks" => r.decks = v.into(),
                "depart" => r.depart = v.into(),
                "etude" => r.etude = f(),
                "chaleur" => r.chaleur = f(),
                "poids" => r.poids = f(),
                // « simu=m:8,k:5,t:2,s:0.01 »
                "simu" => r.simu = Recherche::lire(&v.replace(':', "="), r.simu),
                "procs" => r.procs = f() as usize,
                _ => panic!("réglage inconnu : {k}"),
            }
        }
        assert!(r.anciens + r.groupe.iter().map(|x| x.1).sum::<f32>() <= 1.0, "anciens et groupe : plus de 100 % des parties");
        assert!(r.etude == 0.0 || r.simu.mondes >= 2 && r.simu.mondes % 2 == 0 && r.chaleur > 0.0, "étude : nombre pair de mondes, chaleur positive");
        r
    }
}

pub struct Exemple {
    pub vue: Vue,
    pub pris: u16,
    pub lp: f32,
    pub avantage: f32,
    pub cible: f32,
    pub etude: Option<Etude>,
}

/// Avantages (GAE, gamma = 1) d'une suite de décisions d'un même joueur, `r` = résultat final.
pub fn exemples(coups: Vec<Coup>, r: f32, lambda: f32) -> Vec<Exemple> {
    let mut out: Vec<Exemple> = Vec::with_capacity(coups.len());
    let (mut suite, mut a) = (r, 0.0);
    for c in coups.into_iter().rev() {
        let d = suite - c.valeur;
        a = d + lambda * a;
        suite = c.valeur;
        out.push(Exemple { cible: a + c.valeur, avantage: a, vue: c.vue, pris: c.pris, lp: c.lp, etude: c.etude });
    }
    out
}

/// Un adversaire qui n'apprend pas.
#[derive(Clone)]
pub enum Adversaire {
    Fige(Arc<Reseau>),
    Glouton,
}

impl Adversaire {
    fn charge(nom: &str) -> Adversaire {
        match nom {
            "glouton" => Adversaire::Glouton,
            _ => Adversaire::Fige(Arc::new(Reseau::lire(nom))),
        }
    }
}

/// Contre qui se joue une partie, d'après un tirage `u` entre 0 et 1 : 0 = une ancienne version, `i` = le `i`-ième du groupe, rien = soi-même.
pub fn tire(u: f32, anciens: f32, groupe: &[(String, f32)]) -> Option<usize> {
    let mut fin = 0.0;
    std::iter::once(anciens).chain(groupe.iter().map(|x| x.1)).position(|part| {
        fin += part;
        u < fin
    })
}

/// Une partie : (exemples des places qui apprennent, tours, résultat de la place 0).
pub(super) fn partie(graine: u64, actuel: &Arc<Reseau>, ancien: Option<(&Adversaire, usize)>, r: &Reglages) -> (Vec<Exemple>, i64, Option<f32>, bool) {
    let s = setup(graine as i64, &r.decks);
    let traces: [Trace; 2] = Default::default();
    let ag: Vec<Box<dyn Agent>> = (0..2usize)
        .map(|i| {
            let vieux = ancien.filter(|(_, place)| *place == i);
            let net = match vieux {
                None => actuel,
                Some((Adversaire::Fige(n), _)) => n,
                Some((Adversaire::Glouton, _)) => return Box::new(super::valeur::Glouton::new(graine as i128 * 2 + i as i128, "1", 0.0)) as Box<dyn Agent>,
            };
            let mut j = Joueur::new(net.clone(), graine * 2 + i as u64, false);
            if vieux.is_none() {
                j.trace = Some(traces[i].clone());
                if r.etude > 0.0 {
                    return Box::new(Etudiant::new(j, graine * 2 + i as u64, r.simu, r.etude, r.chaleur)) as Box<dyn Agent>;
                }
            }
            Box::new(j) as Box<dyn Agent>
        })
        .collect();
    let g = crate::agents::play_game(&[s.decks[0].list(), s.decks[1].list()], ag, graine as i128, Some(s.first), false, 1500);
    let mut ex = vec![];
    let gain = |i: i64| match g.winner {
        Some(w) if w >= 0 => {
            if w == i {
                1.0
            } else {
                -1.0
            }
        }
        _ => -1.0,
    };
    for (i, t) in traces.iter().enumerate() {
        ex.extend(exemples(std::mem::take(&mut *t.lock().unwrap()), gain(i as i64), r.lambda));
    }
    (ex, g.turn_no, ancien.map(|(_, place)| gain(1 - place as i64)), g.winner.is_none_or(|w| w < 0))
}

/// Dérivées de la perte de PPO pour un exemple ; ajoute les mesures à `m` (entropie, écart de politique, erreur de valeur, coupés).
pub fn derivees(t: &Passe, e: &Exemple, r: &Reglages, p: &mut Vec<f32>, dn: &mut Vec<f32>, m: &mut [f64; 4]) -> f32 {
    probas(&t.notes, p);
    let k = e.pris as usize;
    let lp = p[k].max(1e-12).ln();
    let q = (lp - e.lp).exp();
    let h: f32 = -p.iter().map(|x| x * x.max(1e-12).ln()).sum::<f32>();
    let coupe = e.avantage > 0.0 && q > 1.0 + r.coupe || e.avantage < 0.0 && q < 1.0 - r.coupe;
    let y = if coupe { 0.0 } else { q * e.avantage };
    dn.clear();
    for (i, &x) in p.iter().enumerate() {
        let d = match &e.etude {
            // étudiée : rapprocher la politique de la cible (entropie croisée), toutes les options à la fois
            Some(c) => r.poids * (x - c.cible[i]),
            None => -y * ((i == k) as u8 as f32 - x),
        };
        dn.push(d + r.entropie * x * (x.max(1e-12).ln() + h));
    }
    let dv = t.valeur - e.cible;
    m[0] += h as f64;
    m[1] += (e.lp - lp) as f64;
    m[2] += (dv * dv) as f64;
    m[3] += coupe as u8 as f64;
    dv
}

/// Adam, avec le gradient ramené à une norme d'au plus 1.
pub struct Adam {
    m: Vec<f32>,
    v: Vec<f32>,
    n: i32,
}

impl Adam {
    pub fn new(n: usize) -> Adam {
        Adam { m: vec![0.0; n], v: vec![0.0; n], n: 0 }
    }

    /// `gs` : un gradient par fil, additionnés puis remis à zéro ; `div` : nombre d'exemples.
    pub(super) fn pas(&mut self, w: &mut [f32], gs: &mut [Vec<f32>], div: f32, lr: f32) {
        self.n += 1;
        let (b1, b2) = (0.9f32, 0.999f32);
        let (c1, c2) = (1.0 - b1.powi(self.n), 1.0 - b2.powi(self.n));
        let t = w.len().div_ceil(gs.len());
        let (g0, reste) = gs.split_first_mut().unwrap();
        // somme des fils, par tranches, et norme
        let autres: Vec<Vec<&mut [f32]>> = {
            let mut par: Vec<Vec<&mut [f32]>> = (0..g0.len().div_ceil(t)).map(|_| vec![]).collect();
            for g in reste {
                for (i, c) in g.chunks_mut(t).enumerate() {
                    par[i].push(c);
                }
            }
            par
        };
        let norme: f64 = std::thread::scope(|s| {
            let hs: Vec<_> = g0
                .chunks_mut(t)
                .zip(autres)
                .map(|(a, bs)| {
                    s.spawn(move || {
                        for b in bs {
                            for (x, y) in a.iter_mut().zip(b.iter_mut()) {
                                *x += *y;
                                *y = 0.0;
                            }
                        }
                        a.iter_mut().map(|x| { *x /= div; (*x * *x) as f64 }).sum::<f64>()
                    })
                })
                .collect();
            hs.into_iter().map(|h| h.join().unwrap()).sum()
        });
        let e = (1.0 / norme.sqrt().max(1e-9)).min(1.0) as f32;
        std::thread::scope(|s| {
            for (((w, g), m), v) in w.chunks_mut(t).zip(g0.chunks_mut(t)).zip(self.m.chunks_mut(t)).zip(self.v.chunks_mut(t)) {
                s.spawn(move || {
                    for i in 0..w.len() {
                        let x = g[i] * e;
                        g[i] = 0.0;
                        m[i] = b1 * m[i] + (1.0 - b1) * x;
                        v[i] = b2 * v[i] + (1.0 - b2) * x * x;
                        w[i] -= lr * (m[i] / c1) / ((v[i] / c2).sqrt() + 1e-5);
                    }
                });
            }
        });
    }
}

/// `autojeu apprend <dossier> <minutes> <graine> [nom=valeur...]` : reprend `<dossier>/dernier.bin` s'il existe (moments d'Adam
/// remis à zéro), garde une version `v<itération>.bin` toutes les `garde` itérations, une ligne de mesures par itération.
pub fn apprend(dossier: &str, minutes: f64, graine: u64, r: &Reglages) {
    std::fs::create_dir_all(dossier).expect("dossier");
    let f = |n: &str| format!("{dossier}/{n}");
    let mut it: usize = std::fs::read_to_string(f("iteration.txt")).ok().and_then(|s| s.trim().parse().ok()).unwrap_or(0);
    assert!(it > 0 || !std::path::Path::new(&f("dernier.bin")).exists() || std::path::Path::new(&f("iteration.txt")).exists(), "{dossier} : poids sans numéro d'itération, rien n'est écrasé");
    assert!(graine > 0, "graine 0 : ses parties recouvriraient celles des duels");
    let mut net = match (it, r.depart.as_str()) {
        (0, "") => Reseau::neuf(graine),
        (0, d) => Reseau::lire(d),
        _ => Reseau::lire(&f("dernier.bin")),
    };
    let mut anciens: Vec<Adversaire> = (0..=it).filter(|i| i % r.garde == 0).map(|i| f(&format!("v{i}.bin"))).filter(|x| std::path::Path::new(x).exists()).map(|x| Adversaire::charge(&x)).collect();
    let groupe: Vec<Adversaire> = r.groupe.iter().map(|x| Adversaire::charge(&x.0)).collect();
    if it == 0 {
        net.ecrire(&f("v0.bin")).unwrap();
        std::fs::write(f("iteration.txt"), "0").unwrap();
    }
    let mut adam = Adam::new(net.w.len());
    let mut gs: Vec<Vec<f32>> = (0..r.procs).map(|_| vec![0.0; net.w.len()]).collect();
    println!("{} poids, {r:?}", net.w.len());
    let t0 = Instant::now();
    while t0.elapsed().as_secs_f64() < minutes * 60.0 {
        let t1 = Instant::now();
        let actuel = Arc::new(net.clone());
        let mut alea = Alea::new(graine ^ (it as u64 + 1) << 20);
        let taches: Vec<(u64, Option<(usize, usize, usize)>)> = (0..r.parties)
            .map(|i| {
                let tirage = if anciens.is_empty() && groupe.is_empty() { None } else { tire(alea.reel(), r.anciens, &r.groupe) };
                // pas encore d'ancienne version (premières itérations) : contre soi-même
                let qui = tirage.filter(|&q| q > 0 || !anciens.is_empty());
                let g = graine * 1_000_000_000 + (it * r.parties + i) as u64;
                (
                    g,
                    qui.map(|q| {
                        // anciennes versions : surtout des récentes, parfois une très ancienne
                        let k = if q == 0 {
                            let u = alea.reel();
                            let n = anciens.len();
                            n - 1 - ((u * u * n as f32) as usize).min(n - 1)
                        } else {
                            q - 1
                        };
                        (q, k, alea.sous(2))
                    }),
                )
            })
            .collect();
        let res = pool::map(r.procs, &taches, |&(g, v)| pool::attempt(|| partie(g, &actuel, v.map(|(q, k, p)| (if q == 0 { &anciens[k] } else { &groupe[k] }, p)), r)));
        let (mut ex, mut tours, mut errs, mut nulles) = (vec![], 0, 0, 0);
        let mut contre: Vec<Vec<f32>> = vec![vec![]; r.groupe.len() + 1];
        for (x, &(_, v)) in res.into_iter().zip(&taches) {
            match x {
                Ok((e, t, c, nulle)) => {
                    nulles += nulle as usize;
                    ex.extend(e);
                    tours += t;
                    if let (Some(c), Some((q, ..))) = (c, v) {
                        contre[q].push((c + 1.0) / 2.0);
                    }
                }
                Err(e) => {
                    errs += 1;
                    if errs == 1 {
                        println!("ERREUR {e}");
                    }
                }
            }
        }
        let jeu = t1.elapsed().as_secs_f64();
        let n = ex.len() as f32;
        let moy = ex.iter().map(|e| e.avantage).sum::<f32>() / n;
        let ect = (ex.iter().map(|e| (e.avantage - moy).powi(2)).sum::<f32>() / n).sqrt() + 1e-6;
        let etudes: Vec<f32> = ex.iter().filter_map(|e| e.etude.as_ref().map(|x| x.gain)).collect();
        let mc = ex.iter().map(|e| e.cible).sum::<f32>() / n;
        let vc = ex.iter().map(|e| (e.cible - mc).powi(2)).sum::<f32>() / n;
        ex.iter_mut().for_each(|e| e.avantage = (e.avantage - moy) / ect);
        let mut ordre: Vec<usize> = (0..ex.len()).collect();
        let (mut m, mut vus) = ([0.0f64; 4], 0usize);
        'passes: for _ in 0..r.passes {
            for i in (1..ordre.len()).rev() {
                ordre.swap(i, alea.sous(i + 1));
            }
            let mut mp = 0.0;
            for lot in ordre.chunks(r.paquet) {
                // par petits morceaux, pris par le premier fil libre : un Mac mêle des cœurs rapides et lents. L'ordre des sommes change
                // donc d'une fois à l'autre : deux entraînements de même graine diffèrent à l'arrondi (les parties, elles, non).
                let suite = AtomicUsize::new(0);
                let ms = std::thread::scope(|s| {
                    let hs: Vec<_> = gs
                        .iter_mut()
                        .map(|g| {
                            let (net, ex, suite) = (&net, &ex, &suite);
                            s.spawn(move || {
                                let (mut t, mut p, mut dn, mut m) = (Passe::default(), vec![], vec![], [0.0f64; 4]);
                                while let Some(part) = lot.get(suite.fetch_add(32, Relaxed)..).filter(|x| !x.is_empty()) {
                                    for &i in &part[..part.len().min(32)] {
                                        net.calcul(&ex[i].vue, &mut t);
                                        let dv = derivees(&t, &ex[i], r, &mut p, &mut dn, &mut m);
                                        net.gradient(&ex[i].vue, &t, &dn, dv, g);
                                    }
                                }
                                m
                            })
                        })
                        .collect();
                    hs.into_iter().map(|h| h.join().unwrap()).collect::<Vec<_>>()
                });
                for x in ms {
                    (0..4).for_each(|i| m[i] += x[i]);
                    mp += x[1];
                }
                vus += lot.len();
                adam.pas(&mut net.w, &mut gs, lot.len() as f32, r.pas);
            }
            if mp / ordre.len() as f64 > 0.03 {
                break 'passes; // la politique s'est assez éloignée de celle qui a joué
            }
        }
        it += 1;
        assert!(net.w.iter().all(|x| x.is_finite()), "poids non finis à l'itération {it}");
        let k = vus as f64;
        let scores: Vec<String> = std::iter::once("anciens")
            .chain(r.groupe.iter().map(|x| x.0.rsplit('/').next().unwrap().trim_end_matches(".bin")))
            .zip(&contre)
            .map(|(nom, c)| format!("{nom} {:.0} % ({})", 100.0 * c.iter().fold(0.0, |a, x| a + x) / c.len().max(1) as f32, c.len()))
            .collect();
        println!(
            "it {it} | {:.0} min | {} décisions | tours {:.1} | nulles {nulles} | entropie {:.3} | kl {:.4} | valeur expliquée {:.2} | coupés {:.2} | contre {} | jeu {jeu:.1} s, total {:.1} s{}{}",
            t0.elapsed().as_secs_f64() / 60.0,
            ex.len(),
            tours as f64 / r.parties as f64,
            m[0] / k,
            m[1] / k,
            1.0 - m[2] / k / vc as f64,
            m[3] / k,
            scores.join(", "),
            t1.elapsed().as_secs_f64(),
            if etudes.is_empty() { String::new() } else { format!(" | {} étudiées, gain {:.4}", etudes.len(), etudes.iter().sum::<f32>() / etudes.len() as f32) },
            if errs > 0 { format!(" | {errs} erreurs") } else { String::new() }
        );
        if it % r.garde == 0 {
            net.ecrire(&f(&format!("v{it}.bin"))).unwrap();
            anciens.push(Adversaire::Fige(Arc::new(net.clone())));
        }
        net.ecrire(&f("dernier.bin")).unwrap();
        std::fs::write(f("iteration.tmp"), it.to_string()).unwrap();
        std::fs::rename(f("iteration.tmp"), f("iteration.txt")).unwrap();
        if r.mesure > 0 && it % r.mesure == 0 {
            let x = f(&format!("v{it}.bin"));
            net.ecrire(&x).unwrap();
            duel(150, 700_600_000, &x, "glouton", "defaut", r.procs);
        }
    }
}

/// Un joueur par son nom : fichier de poids (« x.bin », ou « x.bin@m=16,k=5,t=2 » avec simulations), « niv9 », « niv10 », « niv11 », « glouton », « hasard », sinon une version d'`exp_search` (« niv8 »).
pub fn joueurs(noms: [&str; 2], graine: i64, s: &super::exp_search::Setup, nets: &[Option<Arc<Reseau>>; 2]) -> Vec<Box<dyn Agent>> {
    (0..2usize)
        .map(|i| -> Box<dyn Agent> {
            let g = graine as i128 * 2 + i as i128;
            match (&nets[i], noms[i]) {
                (Some(n), x) => match x.split_once('@') {
                    Some((nom, r)) => {
                        let base = niveau_nomme(nom).map_or_else(Recherche::default, Recherche::du_niveau);
                        Box::new(Chercheur::new(n.clone(), g as u64, Recherche::lire(r, base)))
                    }
                    None => match niveau_nomme(x) {
                        Some(niveau) => Box::new(Chercheur::new(n.clone(), g as u64, Recherche::du_niveau(niveau))),
                        None => Box::new(Joueur::new(n.clone(), g as u64, true)),
                    },
                },
                (_, "glouton") => Box::new(super::valeur::Glouton::new(g, "1", 0.0)),
                (_, "hasard") => Box::new(crate::agents::RandomAgent::new(g)),
                (_, v) => {
                    let mut a = super::exp_search::agents(graine, s, v, v);
                    Box::new(a.swap_remove(i))
                }
            }
        })
        .collect()
}

/// `autojeu duel <paires> <graine0> <A> <B> [mode] [procs]` : même donne jouée deux fois, places échangées.
pub fn duel(n: i64, s0: i64, a: &str, b: &str, mode: &str, procs: usize) -> (f64, f64, usize) {
    assert!(s0 + n < 1_000_000_000, "graines à partir de 1 000 000 000 : réservées à l'apprentissage");
    super::exp_search::verifier_joueurs([a, b]);
    let (ra, rb) = (charge(a), charge(b));
    let graines: Vec<i64> = (0..n).map(|i| s0 + i).collect();
    let tours = Mutex::new((0i64, 0i64));
    let res = pool::map(procs, &graines, |&s| {
        pool::attempt(|| {
            let mut tot = 0.0;
            for place in 0..2usize {
                let st = setup(s, mode);
                let (noms, nets) = if place == 0 { ([a, b], [ra.clone(), rb.clone()]) } else { ([b, a], [rb.clone(), ra.clone()]) };
                let ag = joueurs(noms, s, &st, &nets);
                let g = crate::agents::play_game(&[st.decks[0].list(), st.decks[1].list()], ag, s as i128, Some(st.first), false, 5000);
                tot += super::commun::resultats::sc(g.winner, place as i64);
                let mut t = tours.lock().unwrap();
                *t = (t.0 + g.turn_no, t.1 + 1);
            }
            tot / 2.0
        })
    });
    let bons: Vec<f64> = res.iter().filter_map(|x| x.as_ref().ok().copied()).collect();
    if let Some(e) = res.iter().find_map(|x| x.as_ref().err()) {
        println!("ERREUR {e}");
    }
    let m = bons.iter().sum::<f64>() / bons.len() as f64;
    let se = (bons.iter().map(|x| (x - m).powi(2)).sum::<f64>() / (bons.len() as f64 - 1.0) / bons.len() as f64).sqrt();
    let t = tours.into_inner().unwrap();
    println!(
        "{a} contre {b} · {mode} : {:.1} % ± {:.1} ({} paires, graines {s0}-{}, {} erreurs, {:.1} tours, moteur {})",
        100.0 * m,
        100.0 * se,
        bons.len(),
        s0 + n - 1,
        res.len() - bons.len(),
        t.0 as f64 / t.1 as f64,
        super::version::engine_md5()
    );
    (m, se, bons.len())
}
