//! Politique + simulations : les options préférées du réseau sont départagées en jouant la suite, avec la politique des deux
//! côtés, dans des mondes où la main adverse et les decks sont retirés au hasard (`determinize`, comme le niveau 8 : la liste des
//! cartes restantes est connue, pas leur place). Mêmes mondes pour toutes les options ; la moitié la moins bonne est
//! abandonnée en route. Les choix posés au milieu d'une résolution (`choose`) restent à la politique seule.
use super::agent::Joueur;
use super::reseau::{probas, Passe, Reseau};
use super::vue::vue;
use crate::ai::{counters, determinize, set_counters};
use crate::game::{Agent, Agents, Counters, Decision, Game, Res, O};
use crate::pyrandom::PyRandom;
use crate::value::{Map, Value};
use std::sync::Arc;

#[derive(Clone, Copy, Debug)]
pub struct Recherche {
    /// mondes par option gardée jusqu'au bout, options au plus, tours joués avant de noter la position
    pub mondes: usize,
    pub options: usize,
    pub tours: i64,
    /// probabilité en dessous de laquelle une option n'est pas simulée
    pub seuil: f32,
    /// poids de l'avis de départ du réseau (log-probabilité)
    pub avis: f32,
    /// dans les simulations, chaque joueur prend son coup préféré au lieu de le tirer au hasard selon le réseau
    pub net: bool,
    /// moyenne des notes à chaque début de tour simulé, à partir du tour `moy` (0 = la dernière seulement)
    pub moy: i64,
    /// `Joueur::degats` ; faux = l'ancienne répartition, pour mesurer
    pub degats: bool,
}

impl Default for Recherche {
    fn default() -> Self {
        Recherche { mondes: 16, options: 5, tours: 2, seuil: 0.02, avis: 0.02, net: false, moy: 0, degats: true }
    }
}

impl Recherche {
    /// Réglages des niveaux 9 et 10 de la table, ceux de leurs tests séquentiels du 2026-12-29.
    pub fn table() -> Recherche {
        Recherche { mondes: 32, ..Recherche::default() }
    }

    /// Réglages d'un niveau de la table. Niveau 11 (2026-12-31) : plus d'options, plus loin, position notée à chaque tour simulé
    /// (`docs/wiki/pages/reglage-simulations.md`).
    pub fn du_niveau(niveau: i64) -> Recherche {
        match niveau {
            ..=10 => Recherche::table(),
            _ => Recherche { options: 8, tours: 4, seuil: 0.005, avis: 0.005, moy: 1, ..Recherche::table() },
        }
    }

    /// « m=16,k=5,t=2,s=0.02,a=0.02,net=0,degats=1 », le reste comme `r`
    pub fn lire(t: &str, mut r: Recherche) -> Recherche {
        for x in t.split(',').filter(|x| !x.is_empty()) {
            let (k, v) = x.split_once('=').unwrap_or_else(|| panic!("réglage attendu « nom=valeur » : {x}"));
            let v: f32 = v.parse().unwrap_or_else(|_| panic!("nombre attendu : {x}"));
            match k {
                "m" => r.mondes = v as usize,
                "k" => r.options = v as usize,
                "t" => r.tours = v as i64,
                "s" => r.seuil = v,
                "a" => r.avis = v,
                "moy" => r.moy = v as i64,
                "net" => r.net = v != 0.0,
                "degats" => r.degats = v != 0.0,
                _ => panic!("réglage inconnu : {k}"),
            }
        }
        r
    }
}

#[derive(Clone)]
pub struct Chercheur {
    pub base: Joueur,
    pub r: Recherche,
}

impl Chercheur {
    pub fn new(reseau: Arc<Reseau>, graine: u64, r: Recherche) -> Chercheur {
        Chercheur { base: Joueur { degats: r.degats, ..Joueur::new(reseau, graine, true) }, r }
    }

    /// Valeur de la position pour `moi`, vue du joueur qui doit décider.
    fn note(&self, c: &mut Game, d: &Decision, moi: usize) -> Res<f32> {
        let v = vue(c, d.player, d.kind, d.options.as_ref().expect("décision sans options"), None)?;
        let mut t = Passe::default();
        self.base.reseau.calcul(&v, &mut t);
        Ok(if d.player == moi { t.valeur } else { -t.valeur })
    }

    /// Joue `a` dans le monde `w` puis la suite ; valeur finale pour `moi`, de -1 à 1. Une fin de partie dans la copie ne remonte
    /// jamais à la vraie partie (pas de `?` ici).
    pub(crate) fn simule(&self, g: &Game, moi: usize, a: &Value, w: u64) -> f32 {
        let mut c = g.clone_game();
        // compteurs à part : les jetons créés ici ne décalent pas les numéros de la vraie partie
        c.counters = Arc::new(Counters::default());
        set_counters(&c, counters(g));
        let joueur = |i| Joueur { degats: self.base.degats, ..Joueur::new(self.base.reseau.clone(), w * 2 + i, self.r.net) };
        c.agents = Agents((0..2).map(|i| Box::new(joueur(i)) as Box<dyn Agent>).collect());
        let mut r = PyRandom::new(w as i128);
        determinize(&mut c, moi, &mut r);
        for p in 0..2 {
            // l'ordre des runes à venir est caché lui aussi
            let mut x = std::mem::take(&mut c.p[p].rune_deck);
            r.shuffle(&mut x);
            c.p[p].rune_deck = x;
        }
        c.rng = PyRandom::new(w as i128 * 2 + 1);
        let fin = c.turn_no + self.r.tours;
        c.apply(a);
        let (mut notes, mut nb, mut vu) = (0.0f32, 0u32, c.turn_no);
        let debut = c.turn_no + self.r.moy;
        let moyenne = |v: f32, notes: f32, nb: u32| (notes + v) / (nb + 1) as f32;
        for k in 0..400 {
            let Some(d) = c.advance(false) else { break };
            if k == 399 || c.turn_no >= fin && d.kind == "main" {
                if let Ok(v) = self.note(&mut c, &d, moi) {
                    return moyenne(v, notes, nb);
                }
                break;
            }
            if self.r.moy > 0 && c.turn_no > vu && c.turn_no >= debut && d.kind == "main" {
                vu = c.turn_no;
                if let Ok(v) = self.note(&mut c, &d, moi) {
                    notes += v;
                    nb += 1;
                }
            }
            let mut j = std::mem::replace(&mut c.agents[d.player], Box::new(crate::game_events::FirstChoice));
            let x = j.decide(&mut c, &d);
            c.agents[d.player] = j;
            match x {
                Ok(x) => c.apply(&x),
                Err(_) => break,
            }
        }
        match c.winner {
            Some(w) if w == moi as i64 => moyenne(1.0, notes, nb),
            Some(w) if w >= 0 => moyenne(-1.0, notes, nb),
            _ => 0.0,
        }
    }
}

impl Agent for Chercheur {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        self.base.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        self.base.mulligan(g, pid)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        let o = d.options.as_ref().expect("décision sans options");
        if o.len() < 2 {
            return Ok(o[0].clone());
        }
        let v = vue(g, d.player, d.kind, o, None)?;
        let (mut t, mut p) = (Passe::default(), vec![]);
        self.base.reseau.calcul(&v, &mut t);
        probas(&t.notes, &mut p);
        let mut vifs: Vec<usize> = (0..o.len()).collect();
        vifs.sort_by(|&a, &b| p[b].total_cmp(&p[a]).then(a.cmp(&b)));
        vifs.truncate(self.r.options);
        let premier = vifs[0];
        vifs.retain(|&i| p[i] >= self.r.seuil || i == premier);
        let graine = self.base.alea.u() >> 24;
        let mut somme = vec![0.0f32; o.len()];
        let mut faits = 0usize;
        while vifs.len() > 1 && faits < self.r.mondes {
            for &i in &vifs {
                somme[i] += self.simule(g, d.player, &o[i], graine + faits as u64);
            }
            faits += 1;
            // à mi-chemin, puis aux trois quarts : garde la meilleure moitié
            if (faits == self.r.mondes / 2 || faits == self.r.mondes * 3 / 4) && vifs.len() > 2 {
                self.trie(&mut vifs, &somme, faits, &p);
                vifs.truncate(vifs.len().div_ceil(2));
            }
        }
        if faits > 0 {
            self.trie(&mut vifs, &somme, faits, &p);
        }
        Ok(o[vifs[0]].clone())
    }
    fn every_choice(&self) -> bool {
        self.base.tous
    }
    fn assigns(&self) -> bool {
        self.base.degats
    }
    fn as_any(&mut self) -> Option<&mut dyn std::any::Any> {
        Some(self)
    }
    /// Copie entière : la table recopie la partie à chaque coup (« Reprendre »), le joueur doit y garder sa recherche.
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

impl Chercheur {
    fn trie(&self, vifs: &mut [usize], somme: &[f32], n: usize, p: &[f32]) {
        let note = |i: usize| somme[i] / n as f32 + self.r.avis * p[i].max(1e-6).ln();
        vifs.sort_by(|&a, &b| note(b).total_cmp(&note(a)).then(a.cmp(&b)));
    }
}
