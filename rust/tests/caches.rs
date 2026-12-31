//! Cartes jouées depuis la face cachée : leurs choix sont limités à ce battlefield (811.1.d.1 à 811.1.d.3).
use std::sync::{Arc, Mutex};

use riftbound::actions::play_card;
use riftbound::game::{Agent, Counters, Decision, Game, Res, Zone, O};
use riftbound::outils::exp_search::setup;
use riftbound::value::{Loc, Map, Value};

type Vu = Arc<Mutex<Vec<(String, Vec<Value>)>>>;

/// Note les choix proposés et prend toujours le premier.
struct Espion(Vu);
impl Agent for Espion {
    fn choose(&mut self, _g: &mut Game, _pid: usize, kind: &str, options: &[Value], _ctx: &Map) -> Res<usize> {
        self.0.lock().unwrap().push((kind.to_string(), options.to_vec()));
        Ok(0)
    }
    fn decide(&mut self, _g: &mut Game, d: &Decision) -> Res<Value> {
        let o = d.options.as_ref().unwrap();
        Ok(o.iter().find(|a| a.list()[0].str() == "pass").unwrap_or(&o[0]).clone())
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(Espion(self.0.clone()))
    }
}

const A: Loc = Loc::Bf(0);
const B: Loc = Loc::Bf(1);

/// Plateau vide au début du premier tour, les deux battlefields contrôlés par le joueur actif.
fn partie() -> (Game, usize, Vu) {
    let s = setup(71800000, "meta");
    let vu = Vu::default();
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(Espion(vu.clone())), Box::new(Espion(vu.clone()))];
    let mut g =
        Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 71800000, false, 8, Arc::new(Counters::default()));
    g.advance(false);
    let me = g.tp;
    for b in 0..2 {
        g.bfs[b].ctrl = Some(me);
    }
    vu.lock().unwrap().clear();
    (g, me, vu)
}

fn unite(g: &mut Game, pid: usize, loc: Loc) -> O {
    let o = g.new_obj("Pakaa Cub", pid, false);
    g.enter_board(o, pid, loc, true)
}

/// Pose `nom` face cachée à A depuis le tour précédent, puis la joue et vide la chaîne.
fn joue_cachee(g: &mut Game, pid: usize, nom: &str, ch: Map) -> O {
    let c = g.new_obj(nom, pid, false);
    let t = g.turn_no;
    let o = g.o_mut(c);
    o.zone = Some(Zone::Facedown);
    o.hidden_turn = Some(t - 1);
    o.hidden_bf = Some(A);
    g.bfs[0].facedowns.push(c);
    play_card(g, pid, c, "facedown", ch, true).unwrap();
    vide(g);
    c
}

fn vide(g: &mut Game) {
    g.flush_triggers().unwrap();
    for _ in 0..10 {
        if g.chain.is_empty() {
            return;
        }
        let Some(d) = g.advance(false) else { return };
        let act = g.agents[d.player].clone_box().decide(g, &d).unwrap();
        g.apply(&act);
    }
}

fn sur_le_plateau(g: &Game, os: &[O]) -> usize {
    os.iter().filter(|&&o| g.board.contains(&o)).count()
}

fn chez(a: Loc) -> Map {
    riftbound::map! { loc = a }
}

#[test]
fn stranger_cache_ne_choisit_que_son_battlefield() {
    let (mut g, me, vu) = partie();
    let loin: Vec<O> = (0..4).map(|_| unite(&mut g, 1 - me, B)).collect();
    joue_cachee(&mut g, me, "Bedeviling Stranger", chez(A));
    assert_eq!(sur_le_plateau(&g, &loin), 4, "rien ne revient en main depuis l'autre battlefield");
    assert!(vu.lock().unwrap().iter().all(|(k, o)| k != "stranger_bf" || !o.contains(&Value::Loc(B))));
}

#[test]
fn stranger_cache_renvoie_une_unite_de_son_battlefield() {
    let (mut g, me, _) = partie();
    let ici: Vec<O> = (0..3).map(|_| unite(&mut g, 1 - me, A)).collect();
    let loin: Vec<O> = (0..5).map(|_| unite(&mut g, 1 - me, B)).collect();
    joue_cachee(&mut g, me, "Bedeviling Stranger", chez(A));
    assert_eq!((sur_le_plateau(&g, &ici), sur_le_plateau(&g, &loin)), (2, 5));
}

#[test]
fn elnuk_cache_ne_renforce_qu_ici() {
    let (mut g, me, _) = partie();
    let ici = unite(&mut g, me, A);
    let loin = unite(&mut g, me, B);
    g.o_mut(loin).buff = 1;
    let (m_ici, m_loin) = (g.might(ici).unwrap(), g.might(loin).unwrap());
    joue_cachee(&mut g, me, "Elnuk Herd", chez(A));
    assert_eq!((g.might(ici).unwrap(), g.might(loin).unwrap()), (m_ici + 3, m_loin));
}

#[test]
fn here_to_help_cache_ne_joue_qu_ici() {
    let (mut g, me, vu) = partie();
    let c = g.new_obj("Pakaa Cub", me, false);
    g.o_mut(c).zone = Some(Zone::Hand);
    g.p[me].hand = vec![c];
    joue_cachee(&mut g, me, "Here to Help", Map::new());
    let vu = vu.lock().unwrap();
    let (_, o) = vu.iter().find(|(k, _)| k == "here_to_help").expect("choix proposé");
    let lieux: Vec<Loc> =
        o.iter().filter(|v| !v.is_none()).map(|v| v.list()[1].map().g("loc").loc()).collect();
    assert!(!lieux.is_empty() && lieux.iter().all(|&l| l == A), "{lieux:?}");
}

#[test]
fn stranger_de_la_main_propose_les_deux_battlefields() {
    let (mut g, me, vu) = partie();
    let c = g.new_obj("Bedeviling Stranger", me, false);
    g.o_mut(c).zone = Some(Zone::Hand);
    g.p[me].hand = vec![c];
    play_card(&mut g, me, c, "hand", chez(A), true).unwrap();
    vide(&mut g);
    assert!(vu.lock().unwrap().iter().any(|(k, o)| k == "stranger_bf" && o.len() == 2));
}

/// Sans autre alliée ici, la capacité entière est retirée (402.4 à la lettre, décision de l'utilisateur du 2026-12-30) : pas de recyclage.
#[test]
fn elnuk_cache_sans_allie_ici_ne_fait_rien() {
    let (mut g, me, _) = partie();
    let loin = unite(&mut g, me, B);
    let m = g.might(loin).unwrap();
    let elnuk = joue_cachee(&mut g, me, "Elnuk Herd", chez(A));
    assert_eq!(g.might(loin).unwrap(), m);
    assert!(g.board.contains(&elnuk), "pas recyclé");
}

/// Comme le joueur de la table : voit tous les choix légaux.
struct Humain(Espion);
impl Agent for Humain {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        self.0.choose(g, pid, kind, options, ctx)
    }
    fn every_choice(&self) -> bool {
        true
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(Humain(Espion((self.0).0.clone())))
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        self.0.decide(g, d)
    }
}

/// Joue `nom` face cachée à A avec une unité à B : elle ne doit jamais être proposée.
fn rien_ailleurs(nom: &str) {
    rien_ailleurs_avec(nom, 1);
}

fn rien_ailleurs_avec(nom: &str, amis_ici: usize) {
    let (mut g, me, vu) = partie();
    g.agents = riftbound::game::Agents(vec![Box::new(Humain(Espion(vu.clone()))), Box::new(Humain(Espion(vu.clone())))]);
    g.add_pool(me, 2, &[]);
    unite(&mut g, 1 - me, A);
    (0..amis_ici).for_each(|_| {
        unite(&mut g, me, A);
    });
    let loin = [unite(&mut g, 1 - me, B), unite(&mut g, me, B)];
    joue_cachee(&mut g, me, nom, chez(A));
    let vu = vu.lock().unwrap();
    let ailleurs: Vec<_> = vu.iter().filter(|(_, o)| loin.iter().any(|&u| o.contains(&Value::Obj(u)))).collect();
    assert!(!vu.is_empty(), "{nom} : aucun choix proposé");
    assert!(ailleurs.is_empty(), "{nom} : {ailleurs:?}");
}

#[test]
fn humain_blastcone_cachee_ne_vise_qu_ici() {
    rien_ailleurs("Blastcone Fae");
}

#[test]
fn humain_kennen_cache_ne_vise_qu_ici() {
    rien_ailleurs("Kennen, Keeper of Balance");
}

#[test]
fn humain_stranger_et_elnuk_caches_ne_visent_qu_ici() {
    rien_ailleurs_avec("Elnuk Herd", 2);
    let (mut g, me, vu) = partie();
    g.agents = riftbound::game::Agents(vec![Box::new(Humain(Espion(vu.clone()))), Box::new(Humain(Espion(vu.clone())))]);
    let loin: Vec<O> = (0..4).map(|_| unite(&mut g, 1 - me, B)).collect();
    joue_cachee(&mut g, me, "Bedeviling Stranger", chez(A));
    assert_eq!(sur_le_plateau(&g, &loin), 4);
}
