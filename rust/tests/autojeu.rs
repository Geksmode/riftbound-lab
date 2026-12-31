//! Auto-jeu : gradient exact, information cachée respectée, même graine = même partie.
use riftbound::agents::play_game;
use riftbound::autojeu::agent::{Alea, Joueur, Trace};
use riftbound::autojeu::reseau::{Passe, Reseau};
use riftbound::autojeu::vue::vue;
use riftbound::game::{Agent, Decision, Game, Res, O};
use riftbound::outils::exp_search::setup;
use riftbound::value::{Map, Value};
use std::sync::{Arc, Mutex};

fn joue(graine: i64, net: &Arc<Reseau>) -> (Game, [Trace; 2]) {
    let s = setup(graine, "defaut");
    let tr: [Trace; 2] = Default::default();
    let ag = (0..2)
        .map(|i| {
            let mut j = Joueur::new(net.clone(), graine as u64 * 2 + i as u64, false);
            j.trace = Some(tr[i].clone());
            Box::new(j) as Box<dyn Agent>
        })
        .collect();
    (play_game(&[s.decks[0].list(), s.decks[1].list()], ag, graine as i128, Some(s.first), false, 3000), tr)
}

/// Le gradient écrit à la main vaut la pente mesurée, dans des directions tirées au hasard.
#[test]
fn gradient_exact() {
    let net = Arc::new(Reseau::neuf(3));
    let (_, tr) = joue(41, &net);
    let tr = tr[0].lock().unwrap();
    let mut al = Alea::new(9);
    let mut vus = 0;
    for c in tr.iter().step_by(7) {
        let mut t = Passe::default();
        net.calcul(&c.vue, &mut t);
        let dn: Vec<f32> = t.notes.iter().map(|_| al.normale()).collect();
        let dv = 1.3;
        let mut g = vec![0.0; net.w.len()];
        net.gradient(&c.vue, &t, &dn, dv, &mut g);
        // direction = gradient bruité (pente grande devant l'arrondi), plus un bruit partout : un terme oublié se verrait
        let n = g.iter().map(|x| x * x).sum::<f32>().sqrt();
        let d: Vec<f32> = g.iter().map(|x| x / n * (1.0 + 0.5 * al.normale()) + 2e-4 * al.normale()).collect();
        let exact: f64 = g.iter().zip(&d).map(|(a, b)| (*a * *b) as f64).sum();
        let f = |e: f32| {
            let r = Reseau { w: net.w.iter().zip(&d).map(|(w, d)| w + e * d).collect() };
            let mut t = Passe::default();
            r.calcul(&c.vue, &mut t);
            t.notes.iter().zip(&dn).map(|(a, b)| (*a * *b) as f64).sum::<f64>() + (dv * t.valeur) as f64
        };
        let e = 2e-3;
        let mesure = (f(e) - f(-e)) / (2.0 * e as f64);
        assert!((mesure - exact).abs() < 0.03 * exact.abs() + 1e-3, "pente {mesure}, gradient {exact}");
        vus += 1;
    }
    assert!(vus > 2);
}

/// À chaque décision, change la main adverse, ses cartes cachées et l'ordre des decks : la vue doit rester la même.
#[derive(Clone)]
struct Espion(Joueur, Arc<Mutex<usize>>);

impl Espion {
    fn verifie(&self, g: &mut Game, pid: usize, sorte: &str, o: &[Value], ctx: Option<&Map>) -> Res<()> {
        if o.len() < 2 || g.p[1 - pid].hand.is_empty() || g.p[1 - pid].deck.len() < 2 {
            return Ok(());
        }
        if g.p[1 - pid].revealed_turn == g.turn_no {
            return Ok(()); // ses cartes cachées sont montrées ce tour
        }
        let avant = format!("{:?}", vue(g, pid, sorte, o, ctx)?);
        let mut h = g.clone_game();
        let a = 1 - pid;
        for x in h.p[a].hand.clone() {
            h.o_mut(x).name = "Defy".into();
        }
        h.p[a].deck.reverse();
        h.p[pid].deck.reverse();
        h.p[a].rune_deck.reverse();
        h.p[pid].rune_deck.reverse();
        for b in 0..h.bfs.len() {
            for c in h.bfs[b].facedowns.clone() {
                if h.o(c).owner == a {
                    h.o_mut(c).name = "Defy".into();
                }
            }
        }
        let apres = format!("{:?}", vue(&mut h, pid, sorte, o, ctx)?);
        assert_eq!(avant, apres, "{sorte} : la vue dépend d'une carte cachée");
        *self.1.lock().unwrap() += 1;
        Ok(())
    }
}

impl Agent for Espion {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        // les cartes révélées par l'effet en cours sont légitimement montrées
        if !options.iter().any(|v| matches!(v, Value::Obj(o) if g.p[1 - pid].hand.contains(o))) {
            self.verifie(g, pid, kind, options, Some(ctx))?;
        }
        self.0.choose(g, pid, kind, options, ctx)
    }
    fn mulligan(&mut self, g: &mut Game, pid: usize) -> Res<Vec<O>> {
        self.0.mulligan(g, pid)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        self.verifie(g, d.player, d.kind, d.options.as_ref().unwrap(), None)?;
        self.0.decide(g, d)
    }
    fn every_choice(&self) -> bool {
        self.0.tous
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

#[test]
fn ne_voit_pas_la_main_adverse() {
    let net = Arc::new(Reseau::neuf(5));
    let n = Arc::new(Mutex::new(0));
    for graine in 0..12 {
        let s = setup(graine, "defaut");
        let ag = (0..2)
            .map(|i| {
                let mut j = Joueur::new(net.clone(), i, false);
                j.tous = graine % 2 == 0;
                Box::new(Espion(j, n.clone())) as Box<dyn Agent>
            })
            .collect();
        play_game(&[s.decks[0].list(), s.decks[1].list()], ag, graine as i128, Some(s.first), false, 3000);
    }
    assert!(*n.lock().unwrap() > 200);
}

#[test]
fn meme_graine_meme_partie() {
    let net = Arc::new(Reseau::neuf(1));
    let f = |g: i64| {
        let (p, tr) = joue(g, &net);
        let c: Vec<(u16, u32)> = tr.iter().flat_map(|t| t.lock().unwrap().iter().map(|c| (c.pris, c.lp.to_bits())).collect::<Vec<_>>()).collect();
        (p.winner, p.turn_no, c)
    };
    for g in 100..104 {
        assert_eq!(f(g), f(g));
    }
}

/// Deux options différentes ne doivent presque jamais être confondues par le réseau (runes et cartes identiques mises à part).
#[test]
fn options_distinctes() {
    let net = Arc::new(Reseau::neuf(2));
    let (mut opts, mut conf) = (0, 0);
    for g in 200..230 {
        for t in &joue(g, &net).1 {
            for c in t.lock().unwrap().iter() {
                opts += c.vue.fins.len();
                conf += c.vue.confondues().len();
            }
        }
    }
    assert!(conf * 100 < opts, "{conf} options confondues sur {opts}");
}

/// Une carte ajoutée à la base ne perd pas l'entraînement : les poids suivent les noms, la nouvelle carte part de zéro.
#[test]
fn poids_suivent_les_noms() {
    use riftbound::autojeu::reseau::{DB, DT};
    use riftbound::autojeu::vue::{nb_cartes, noms_cartes, NS, NX, NZ};
    let net = Reseau::neuf(8);
    let (noms, n, k) = (noms_cartes(), nb_cartes(), 40usize); // carte n° k, inconnue du vieux fichier
    let sac = n * DT + (NZ + NX) * DT;
    let absent = |i: usize| {
        i / DT == k && i < n * DT || (0..NS).any(|s| i >= sac + (s * n + k) * DB && i < sac + (s * n + k + 1) * DB)
    };
    let vieux: Vec<&str> = noms.iter().enumerate().filter(|(i, _)| i + 1 != k).map(|(_, x)| *x).collect();
    let texte = vieux.join("\n");
    let mut b = b"RBAJ0002".to_vec();
    b.extend((texte.len() as u32).to_le_bytes());
    b.extend(texte.as_bytes());
    net.w.iter().enumerate().filter(|(i, _)| !absent(*i)).for_each(|(_, x)| b.extend(x.to_le_bytes()));
    let lu = Reseau::octets(&b).unwrap();
    assert_eq!(lu.w.len(), net.w.len());
    for (i, (x, y)) in lu.w.iter().zip(&net.w).enumerate() {
        assert_eq!(*x, if absent(i) { 0.0 } else { *y }, "poids {i}");
    }
}

/// Le niveau 9 finit une partie contre le niveau 10, et la même graine redonne la même partie.
#[test]
fn niveaux_9_et_10_jouent() {
    let joue = || {
        let s = setup(77, "meta");
        let nets = ["niv9", "niv10"].map(riftbound::autojeu::reseau::charge);
        assert!(nets[0].as_ref().unwrap().w != nets[1].as_ref().unwrap().w, "mêmes poids aux niveaux 9 et 10");
        let ag = riftbound::outils::ppo::joueurs(["niv9", "niv10"], 77, &s, &nets);
        let g = play_game(&[s.decks[0].list(), s.decks[1].list()], ag, 77, Some(s.first), true, 3000);
        (g.winner, g.lines)
    };
    let a = joue();
    assert!(a.0.is_some_and(|w| w >= 0));
    assert_eq!(a, joue());
}

/// La table donne à chaque niveau appris ses propres poids (le nombre de mondes lu par le robot `verif_vs` est le même pour tous) et ses réglages.
#[test]
fn poids_du_niveau_sur_la_table() {
    use riftbound::autojeu::chercheur::Chercheur;
    use riftbound::autojeu::reseau::{niveau10, niveau11, niveau9};
    for (niveau, net, tours) in [(9, niveau9(), 2), (10, niveau10(), 2), (11, niveau11(), 4)] {
        let mut a = riftbound::train::appris(niveau, 1).0;
        let c = a.as_any().unwrap().downcast_mut::<Chercheur>().unwrap();
        assert!(Arc::ptr_eq(&c.base.reseau, &net), "niveau {niveau}");
        assert_eq!(c.r.tours, tours, "réglages du niveau {niveau}");
    }
}

/// Sur la table, les niveaux 9 et 10 gardent leur recherche d'un bout à l'autre. Le 2026-12-29, la première copie de la partie le changeait en réseau
/// seul : aucune erreur, juste un joueur plus faible. Chaque coup du journal doit porter l'état de ses tirages, et cet état doit avancer.
#[test]
fn niveau_9_cherche_sur_la_table() {
    cherche_sur_la_table(9);
}

#[test]
fn niveau_10_cherche_sur_la_table() {
    cherche_sur_la_table(10);
}

#[test]
fn niveau_11_cherche_sur_la_table() {
    cherche_sur_la_table(11);
}

/// Dans les outils, « niv11 » est exactement le joueur mesuré : les poids 16961 et ses réglages écrits en entier.
#[test]
fn niv11_des_outils() {
    use riftbound::autojeu::chercheur::Recherche;
    let r = Recherche::lire("m=32,k=8,s=0.005,t=4,a=0.005,moy=1", Recherche::default());
    assert_eq!(format!("{r:?}"), format!("{:?}", Recherche::du_niveau(11)));
    assert_eq!(format!("{:?}", Recherche::table()), format!("{:?}", Recherche::du_niveau(10)));
    let f = concat!(env!("CARGO_MANIFEST_DIR"), "/../riftbound/engine/autojeu/v16961.bin");
    assert!(riftbound::autojeu::reseau::charge(f).unwrap().w == riftbound::autojeu::reseau::charge("niv11").unwrap().w);
}

fn cherche_sur_la_table(niveau: i64) {
    use riftbound::json::{parse, Json};
    let c = |f: &str, a: &str| parse(&riftbound::train::call(f, parse(a).unwrap().arr()).unwrap()).unwrap();
    c("new", &format!("[7,null,1,{niveau},null,null,null]"));
    let mut v = c("step", "[]");
    for _ in 0..70 {
        if !v.g("winner").is_null() {
            break;
        }
        v = if v.g("busy").truthy() {
            c("step", "[]")
        } else if !v.g("ask").is_null() {
            c("answer", "[\"0\"]")
        } else {
            let o = v.g("dec").g("options");
            let k = o.arr().iter().position(|x| matches!(x.g("k").str(), Some("end") | Some("pass"))).unwrap_or(0);
            c("act", &format!("[{k}]"))
        };
    }
    let journal = c("ai_script", "[]");
    let j = journal.g("ai");
    let coups: Vec<&[Json]> = j.arr().iter().map(|e| e.arr()).filter(|e| e[0].str() == Some("d")).collect();
    let etat = |e: &[Json]| e.get(4).and_then(|m| m.arr().first()).and_then(|x| x.str()).map(str::to_string);
    assert!(coups.iter().all(|e| etat(e).is_some()), "un coup sans mémoire : ce n'est plus lui qui joue");
    // à chaque vrai choix (deux options ou plus), il tire une graine pour ses mondes
    let choix = coups.windows(2).filter(|w| w[1][3].int() > Some(1)).collect::<Vec<_>>();
    assert!(choix.len() >= 5, "{} vrais choix", choix.len());
    assert!(choix.iter().all(|w| etat(w[0]) != etat(w[1])), "un choix sans tirage : il ne cherche pas");
}

/// Étudier des décisions ne change ni la partie ni les positions rencontrées ; la cible est une loi de probabilité, tournée vers les options bien notées.
#[test]
fn etudier_ne_change_pas_la_partie() {
    use riftbound::autojeu::chercheur::Recherche;
    use riftbound::outils::etude::{corrige, Etudiant};
    let net = riftbound::autojeu::reseau::niveau9();
    let joue = |part: f32| {
        let s = setup(901, "defaut");
        let tr: [Trace; 2] = Default::default();
        let ag = (0..2)
            .map(|i| {
                let mut j = Joueur::new(net.clone(), 1802 + i as u64, false);
                j.trace = Some(tr[i].clone());
                let r = Recherche { mondes: 2, options: 3, tours: 1, seuil: 0.05, avis: 0.0, ..Recherche::default() };
                Box::new(Etudiant::new(j, 1802 + i as u64, r, part, 0.15)) as Box<dyn Agent>
            })
            .collect();
        let g = play_game(&[s.decks[0].list(), s.decks[1].list()], ag, 901, Some(s.first), true, 1500);
        let mut coups = vec![];
        for t in &tr {
            for c in t.lock().unwrap().iter() {
                if let Some(e) = &c.etude {
                    assert_eq!(e.cible.len(), c.vue.fins.len());
                    assert!((e.cible.iter().sum::<f32>() - 1.0).abs() < 1e-4 && e.valeur.abs() <= 1.0 && c.valeur == e.valeur);
                }
                coups.push((c.pris, c.lp.to_bits(), c.etude.as_ref().map(|e| e.valeur.to_bits())));
            }
        }
        (g.lines, coups)
    };
    let (sans, avec, encore) = (joue(0.0), joue(1.0), joue(1.0));
    assert_eq!(avec, encore, "même graine, études différentes");
    assert_eq!(sans.0, avec.0, "étudier a changé la partie");
    let (vrai, tr) = joue_net(901, &net);
    assert_eq!(vrai, sans.0, "l'étudiant ne joue pas comme le joueur");
    assert_eq!(tr, sans.1.iter().map(|c| c.0).collect::<Vec<_>>());
    let nu = |x: &[(u16, u32, Option<u32>)]| x.iter().map(|c| (c.0, c.1)).collect::<Vec<_>>();
    assert_eq!(nu(&sans.1), nu(&avec.1));
    assert!(sans.1.iter().all(|c| c.2.is_none()) && avec.1.iter().filter(|c| c.2.is_some()).count() > 10);

    let p = [0.5, 0.3, 0.2];
    let (c, v) = corrige(&p, &[(0, -0.2), (1, 0.4)], 0.2);
    assert!((v - 0.025).abs() < 1e-5, "moyenne pesée par la politique : {v}");
    assert!(c[1] > p[1] && c[0] < p[0] && (c.iter().sum::<f32>() - 1.0).abs() < 1e-5);
}

/// La même partie jouée par `Joueur` lui-même : (journal, options prises).
fn joue_net(graine: i64, net: &Arc<Reseau>) -> (Vec<String>, Vec<u16>) {
    let s = setup(graine, "defaut");
    let tr: [Trace; 2] = Default::default();
    let ag = (0..2)
        .map(|i| {
            let mut j = Joueur::new(net.clone(), graine as u64 * 2 + i as u64, false);
            j.trace = Some(tr[i].clone());
            Box::new(j) as Box<dyn Agent>
        })
        .collect();
    let g = play_game(&[s.decks[0].list(), s.decks[1].list()], ag, graine as i128, Some(s.first), true, 1500);
    (g.lines, tr.iter().flat_map(|t| t.lock().unwrap().iter().map(|c| c.pris).collect::<Vec<_>>()).collect())
}

/// Une réserve de décisions étudiées se relit à l'identique, et réviser fait monter le gain sur les décisions apprises.
#[test]
fn reserve_relue_et_revisee() {
    use riftbound::outils::lecons::{ecrire, gain, lire, Lecon};
    use riftbound::autojeu::vue::Vue;
    let net = Arc::new(Reseau::neuf(4));
    let (_, tr) = joue(43, &net);
    let vues: Vec<Vue> = tr[0].lock().unwrap().iter().map(|c| c.vue.clone()).take(30).collect();
    let l: Vec<Lecon> = vues.into_iter().enumerate().map(|(i, vue)| Lecon { partie: i as u64, cible: 0.25, notes: if i % 2 == 0 { vec![(0, 0.5, 0.1), (1, -0.25, 0.0)] } else { vec![] }, vue }).collect();
    let mut b = vec![];
    l.iter().for_each(|x| ecrire(x, &mut b));
    assert_eq!(format!("{:?}", lire(&b)), format!("{l:?}"));
    // une fin coupée (arrêt brutal) est ignorée
    assert_eq!(lire(&b[..b.len() - 3]).len(), l.len() - 1);
    // sans changer de politique, rien à gagner
    assert_eq!(gain(&net, &net, &l, 2).0, 0.0);
}

/// Groupe d'adversaires : parts respectées, et sans groupe exactement les tirages d'avant.
#[test]
fn groupe_adversaires() {
    use riftbound::outils::ppo::{tire, Reglages};
    let r = Reglages::lire(&["anciens=0.1".into(), "groupe=a/v5282.bin:0.2,glouton:0.1".into()]);
    assert_eq!(r.groupe, [("a/v5282.bin".to_string(), 0.2), ("glouton".to_string(), 0.1)]);
    let mut n = [0; 4];
    for i in 0..1000 {
        n[tire((i as f32 + 0.5) / 1000.0, r.anciens, &r.groupe).map_or(3, |q| q)] += 1;
    }
    assert_eq!(n, [100, 200, 100, 600]); // anciens, 5282, glouton, soi-même
    for i in 0..1000 {
        let u = i as f32 / 1000.0;
        assert_eq!(tire(u, 0.2, &[]).is_some(), u < 0.2);
    }
}
