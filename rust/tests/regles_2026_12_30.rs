//! Règles du combat, de la chaîne et des déclenchements (chasse aux bugs du 2026-12-30, numéros 30 à 37 et 50 de
//! `docs/wiki/pages/chasse-bugs-2026-12-30.md`). Chaque partie est jouée par les coups que le moteur propose ; l'agent `Note` retient les
//! questions posées et suit ses consignes.
use std::sync::{Arc, Mutex};

use riftbound::game::{Agent, Counters, Decision, Desig, Game, Res, Zone, O};
use riftbound::json::{parse, Json};
use riftbound::outils::exp_search::setup;
use riftbound::train::call;
use riftbound::value::{Loc, Map, Value};

/// (joueur, question, options)
type Questions = Arc<Mutex<Vec<(usize, String, Vec<String>)>>>;

/// Répond à la question `consignes[i].0` par l'option qui porte le nom `consignes[i].1`, sinon par la première.
#[derive(Clone)]
struct Note {
    vues: Questions,
    consignes: Vec<(&'static str, &'static str)>,
    humain: bool,
}

impl Agent for Note {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], _ctx: &Map) -> Res<usize> {
        let noms: Vec<String> = options.iter().map(|o| nom(g, o)).collect();
        let i = self.consignes.iter().find(|c| c.0 == kind).map(|c| noms.iter().position(|n| n == c.1).expect("réponse absente"));
        self.vues.lock().unwrap().push((pid, kind.to_string(), noms));
        Ok(i.unwrap_or(0))
    }
    fn decide(&mut self, _g: &mut Game, _d: &Decision) -> Res<Value> {
        unreachable!("les tests jouent eux-mêmes les coups")
    }
    fn every_choice(&self) -> bool {
        self.humain
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

fn nom(g: &Game, o: &Value) -> String {
    match o {
        Value::Obj(o) => g.cname(*o).to_string(),
        Value::Item(it) => g.it(*it).name.clone(),
        o => format!("{o:?}"),
    }
}

const A: Loc = Loc::Bf(0);
const B: Loc = Loc::Bf(1);

/// Partie à la phase principale du joueur du tour (`moi`), mains vides, battlefields sans effet pendant le combat.
struct Table {
    g: Game,
    moi: usize,
    lui: usize,
    vues: Questions,
}

impl Table {
    fn new(humain: bool, consignes: &[(&'static str, &'static str)]) -> Table {
        let s = setup(71800000, "akali");
        let vues = Questions::default();
        let ag = |_| Box::new(Note { vues: vues.clone(), consignes: consignes.to_vec(), humain }) as Box<dyn Agent>;
        let mut g = Game::new(
            &[s.decks[0].list(), s.decks[1].list()],
            vec![ag(0), ag(1)],
            Some(s.first),
            71800000,
            false,
            8,
            Arc::new(Counters::default()),
        );
        while g.advance(false).unwrap().kind != "main" {
            g.apply(&Value::Tuple(vec!["pass".into()]));
        }
        g.bfs[0].name = "Forgotten Monument".into();
        g.bfs[1].name = "Dusk Rose Lab".into();
        for p in 0..2 {
            g.p[p].hand.clear();
            g.p[p].pool_e = 20;
            g.p[p].pool_p.add("A", 10);
        }
        vues.lock().unwrap().clear();
        let moi = g.tp;
        Table { g, moi, lui: 1 - moi, vues }
    }

    /// une unité prête ; seule à un battlefield, son camp le contrôle
    fn unite(&mut self, nom: &str, pid: usize, loc: Loc) -> O {
        let o = self.g.new_obj(nom, pid, false);
        if let Loc::Bf(i) = loc {
            self.g.bfs[i].ctrl = Some(pid);
        }
        self.g.enter_board(o, pid, loc, true)
    }

    fn main_(&mut self, nom: &str, pid: usize) -> O {
        let o = self.g.new_obj(nom, pid, false);
        self.g.o_mut(o).zone = Some(Zone::Hand);
        self.g.p[pid].hand.push(o);
        o
    }

    /// (type de décision, joueur)
    fn decision(&mut self) -> (&'static str, usize) {
        let d = self.g.advance(false).expect("partie finie");
        (d.kind, d.player)
    }

    /// `pid` joue `carte` : le premier coup proposé qui convient à `f`
    fn joue(&mut self, pid: usize, carte: O, f: impl Fn(&Map) -> bool) {
        let d = self.g.advance(false).unwrap();
        assert_eq!(d.player, pid, "{} : ce n'est pas à lui de jouer", self.g.cname(carte));
        let uid = Value::from(self.g.o(carte).uid);
        let opts = d.options.unwrap();
        let a = opts.iter().find(|a| a.list()[0].str() == "play" && a.list()[1] == uid && f(a.list()[3].map()));
        let a = a.unwrap_or_else(|| panic!("{} : coup absent de {opts:?}", self.g.cname(carte))).clone();
        self.g.apply(&a);
    }

    fn vise(&mut self, pid: usize, carte: O, cible: O) {
        let u = Value::from(self.g.o(cible).uid);
        self.joue(pid, carte, |c| c.g("tg").list() == [u.clone()]);
    }

    fn passe(&mut self, pid: usize) {
        assert_eq!(self.decision().1, pid, "ce n'est pas à lui de passer");
        self.g.apply(&Value::Tuple(vec!["pass".into()]));
    }

    /// déplacement normal (épuise les unités)
    fn attaque(&mut self, us: &[O], loc: Loc) {
        assert_eq!(self.decision(), ("main", self.moi));
        let uids: Vec<Value> = us.iter().map(|&u| self.g.o(u).uid.into()).collect();
        self.g.apply(&Value::Tuple(vec!["move".into(), Value::Tuple(uids), loc.into()]));
    }

    /// tout le monde passe jusqu'à la phase principale
    fn fin(&mut self) {
        for _ in 0..60 {
            if self.decision().0 == "main" {
                return;
            }
            self.g.apply(&Value::Tuple(vec!["pass".into()]));
        }
        panic!("la partie n'avance plus");
    }

    fn chaine(&self) -> Vec<String> {
        self.g.chain.iter().map(|&t| self.g.it(t).name.clone()).collect()
    }

    fn questions(&self, kind: &str) -> Vec<(usize, Vec<String>)> {
        self.vues.lock().unwrap().iter().filter(|q| q.1 == kind).map(|q| (q.0, q.2.clone())).collect()
    }

    fn vit(&self, o: O) -> bool {
        self.g.board.contains(&o)
    }
}

// ------------------------------------------------------------------ 30
/// 337.2, 339.1, 340.4 : une unité ou un équipement posé en réaction se résout tout de suite ; les passes d'avant ne comptent plus et le
/// contrôleur du dernier item de la chaîne reçoit la priorité.
#[test]
fn n30_apres_une_pose_en_reaction_l_autre_peut_repondre() {
    for carte in ["Soulspinner", "Sumpworks Map"] {
        let mut t = Table::new(true, &[]);
        let (moi, lui) = (t.moi, t.lui);
        let drake = t.unite("Mountain Drake", lui, A);
        let (seeker, touch, posee) = (t.main_("Void Seeker", moi), t.main_("Frigid Touch", moi), t.main_(carte, lui));
        t.vise(moi, seeker, drake);
        t.passe(moi);
        t.joue(lui, posee, |_| true);
        assert_eq!(t.decision(), ("priority", moi), "{carte}");
        assert!(t.vit(posee) && t.chaine() == ["Void Seeker"], "{carte}");
        t.vise(moi, touch, drake); // il peut répondre
        assert_eq!(t.chaine(), ["Void Seeker", "Frigid Touch"]);
        for p in [moi, lui] {
            t.passe(p);
        }
        // il faut encore deux passes pour Void Seeker
        assert_eq!(t.decision(), ("priority", moi));
        t.passe(moi);
        assert_eq!((t.decision(), t.g.o(drake).damage), (("priority", lui), 0));
        t.passe(lui);
        assert_eq!((t.decision(), t.g.o(drake).damage), (("main", moi), 4));
    }
}

// ------------------------------------------------------------------ 31
/// Showdown ouvert par `moi` en A, où il est seul ; `moi` a passé.
fn showdown() -> (Table, O) {
    let mut t = Table::new(true, &[]);
    let moi = t.moi;
    let phantom = t.unite("Playful Phantom", moi, Loc::Base);
    t.attaque(&[phantom], A);
    assert_eq!(t.decision(), ("focus", moi));
    (t, phantom)
}

/// 347.1.b et 464.2.c.1.b : le showdown devient un combat, le Focus reste où il est puis passe quand la chaîne se ferme.
#[test]
fn n31_le_focus_passe_quand_le_defenseur_change_le_showdown_en_combat() {
    let (mut t, _) = showdown();
    let (moi, lui) = (t.moi, t.lui);
    let rengar = t.main_("Rengar, Trophy Hunter", lui);
    t.passe(moi);
    t.joue(lui, rengar, |c| c.g("loc") == Value::Loc(A));
    assert_eq!(t.decision(), ("focus", moi), "Rengar");
    let sd = t.g.sd.as_ref().unwrap();
    assert_eq!((sd.combat, sd.attacker, sd.passes), (true, moi, 0));

    let (mut t, _) = showdown();
    let skulker = t.unite("Shipyard Skulker", lui, Loc::Base);
    let ride = t.main_("Ride The Wind", lui);
    t.passe(moi);
    let u = Value::from(t.g.o(skulker).uid);
    t.joue(lui, ride, |c| c.g("tg").list() == [u.clone()] && c.g("dest") == Value::Loc(A));
    t.passe(lui);
    t.passe(moi);
    assert_eq!(t.decision(), ("focus", moi), "Ride The Wind");
    assert!(t.g.sd.as_ref().unwrap().combat);
}

/// Témoin (déjà juste avant la correction) : l'attaquant change le showdown en combat, le Focus passe au défenseur.
#[test]
fn n31_moonfall_par_l_attaquant_donne_le_focus_au_defenseur() {
    let (mut t, _) = showdown();
    let (moi, lui) = (t.moi, t.lui);
    let skulker = t.unite("Shipyard Skulker", lui, Loc::Base);
    let moonfall = t.main_("Moonfall", moi);
    t.vise(moi, moonfall, skulker);
    t.passe(moi);
    t.passe(lui);
    assert_eq!(t.decision(), ("focus", lui));
    let sd = t.g.sd.as_ref().unwrap();
    assert_eq!((sd.combat, sd.attacker), (true, moi));
}

/// 464.2.c.1.a : un combat ouvert directement donne le Focus à l'attaquant.
#[test]
fn n31_un_combat_direct_donne_le_focus_a_l_attaquant() {
    let mut t = Table::new(true, &[]);
    let (moi, lui) = (t.moi, t.lui);
    t.unite("Shipyard Skulker", lui, A);
    let phantom = t.unite("Playful Phantom", moi, Loc::Base);
    t.attaque(&[phantom], A);
    assert_eq!(t.decision(), ("focus", moi));
    assert!(t.g.sd.as_ref().unwrap().combat);
}

// ------------------------------------------------------------------ 32
/// Kayn, à la base de `moi`, a déjà bougé deux fois ce tour et il est prêt.
fn kayn(t: &mut Table) -> O {
    let k = t.unite("Kayn, Unleashed", t.moi, Loc::Base);
    for l in [B, Loc::Base] {
        t.g.move_(&[k], l, Some(t.moi), false).unwrap();
    }
    k
}

/// 465.2.c.10, exemple de la règle : Kayn, Unleashed, qui ne peut pas recevoir de dégâts, est ignoré pour l'assignation, même après avoir
/// évité d'autres dégâts pendant le showdown.
#[test]
fn n32_kayn_qui_ne_prend_pas_de_degats_est_ignore() {
    for humain in [true, false] {
        for deja_touche in [false, true] {
            let mut t = Table::new(humain, &[]);
            t.unite("Playful Phantom", t.lui, A);
            let (k, promoter) = (kayn(&mut t), t.unite("Enthusiastic Promoter", t.moi, Loc::Base));
            t.attaque(&[k, promoter], A);
            assert_eq!(t.decision(), ("focus", t.moi));
            if deja_touche {
                let ctx = riftbound::map! { kind = "spell", by = t.lui, item = Value::None, target = k };
                assert_eq!(t.g.damage_replace(k, 4, &ctx).unwrap(), 0);
            }
            t.fin();
            assert!(t.vit(k) && !t.vit(promoter), "Promoter (Backline) reçoit les 5 dégâts ; humain : {humain}, touché : {deja_touche}");
        }
    }
}

/// Cibles de `lui` en A, puis assignation de `total` dégâts : (nom, dégâts).
fn assigne(t: &mut Table, us: &[O], total: i64) -> Vec<(String, i64)> {
    let r = t.g.assign_damage(t.moi, total, us).unwrap();
    r.into_iter().map(|(u, n)| (t.g.cname(u).to_string(), n)).collect()
}

#[test]
fn n32_seul_kayn_reste_assigne() {
    let mut t = Table::new(true, &[]);
    let k = kayn(&mut t);
    assert_eq!(assigne(&mut t, &[k], 5), [("Kayn, Unleashed".to_string(), 5)]);
}

/// Kayn n'a bougé qu'une fois, ou Ki Barrier (7 dégâts prévenus) : l'unité peut encore recevoir des dégâts.
#[test]
fn n32_une_prevention_partielle_n_exempte_pas() {
    let mut t = Table::new(false, &[]);
    let (k, promoter) = (t.unite("Kayn, Unleashed", t.lui, Loc::Base), t.unite("Enthusiastic Promoter", t.lui, A));
    t.g.move_(&[k], A, Some(t.lui), false).unwrap();
    assert_eq!(assigne(&mut t, &[k, promoter], 5), [("Kayn, Unleashed".to_string(), 5)]);
    t.g.o_mut(k).prevent = 7;
    assert_eq!(assigne(&mut t, &[k, promoter], 14)[0], ("Kayn, Unleashed".to_string(), 13));
}

/// 465.2.c.10, second exemple : Counter Strike n'exempte pas.
#[test]
fn n32_counter_strike_n_exempte_pas() {
    let mut t = Table::new(true, &[]);
    let (moi, lui) = (t.moi, t.lui);
    let (yordle, skulker) = (t.unite("Lecturing Yordle", lui, A), t.unite("Shipyard Skulker", lui, A));
    let strike = t.main_("Counter Strike", moi);
    t.vise(moi, strike, yordle);
    t.fin();
    // Lecturing Yordle (2, Tank) d'abord, bien que ses dégâts soient prévenus
    let r = assigne(&mut t, &[skulker, yordle], 4);
    assert_eq!(r, [("Lecturing Yordle".to_string(), 2), ("Shipyard Skulker".to_string(), 2)]);
}

// ------------------------------------------------------------------ 33
/// 465.2.c.4.a et 465.2.c.5 : 2 dégâts, doublés en 4, suffisent sur une unité de 3 sous Lotus Trap.
#[test]
fn n33_lotus_trap_compte_des_l_assignation() {
    let mut t = Table::new(true, &[]);
    let (moi, lui) = (t.moi, t.lui);
    let (s1, s2) = (t.unite("Shipyard Skulker", lui, A), t.unite("Shipyard Skulker", lui, A));
    let phantom = t.unite("Playful Phantom", moi, Loc::Base);
    let trap = t.main_("Lotus Trap", moi);
    t.vise(moi, trap, s1);
    t.fin();
    assert_eq!((t.g.lethal_need(s1, Some(moi)).unwrap(), t.g.lethal_need(s2, Some(moi)).unwrap()), (2, 3));
    t.attaque(&[phantom], A);
    t.fin();
    assert!(!t.vit(s1) && !t.vit(s2), "2 + 3 dégâts : les deux meurent");
}

/// Troisième exemple de 465.2.c.5 : 2 de might, 2 dégâts prévenus d'abord, puis doublement : 3 dégâts suffisent.
#[test]
fn n33_prevention_puis_doublement() {
    let mut t = Table::new(true, &[]);
    let (moi, lui) = (t.moi, t.lui);
    let u = t.unite("Honest Broker", lui, A);
    let trap = t.main_("Lotus Trap", moi);
    t.vise(moi, trap, u);
    t.fin();
    t.g.o_mut(u).prevent = 2;
    assert_eq!(t.g.lethal_need(u, Some(moi)).unwrap(), 3);
    let ctx = riftbound::map! { kind = "combat", by = moi, item = Value::None, target = u };
    assert_eq!(t.g.damage_replace(u, 3, &ctx).unwrap(), 2);
}

// ------------------------------------------------------------------ 34
/// 464.2.e.1 : à l'ouverture du combat, l'attaquant place ses déclenchements d'abord, même hors de son tour ; ceux du défenseur se
/// résolvent donc en premier.
#[test]
fn n34_l_attaquant_place_ses_declenchements_d_abord() {
    let mut t = Table::new(true, &[]);
    let (moi, lui) = (t.moi, t.lui);
    t.unite("Ahri, Inquisitive", moi, A);
    let leona = t.unite("Leona, Determined", lui, Loc::Base);
    let charm = t.main_("Charm", moi);
    let u = Value::from(t.g.o(leona).uid);
    t.joue(moi, charm, |c| c.g("tg").list() == [u.clone()] && format!("{c:?}").contains("Bf(0)"));
    t.passe(moi);
    t.passe(lui);
    assert_eq!(t.decision(), ("priority", moi));
    assert_eq!(t.g.sd.as_ref().unwrap().attacker, lui);
    assert_eq!(t.g.o(leona).desig, Some(Desig::Att));
    assert_eq!(t.chaine(), ["Leona, Determined", "Ahri, Inquisitive"]);
}

/// 383.3.d.1 : une fois le combat ouvert, l'ordre redevient celui du tour.
#[test]
fn n34_ensuite_le_joueur_du_tour_d_abord() {
    let mut t = Table::new(true, &[]);
    let (moi, lui) = (t.moi, t.lui);
    t.unite("Shipyard Skulker", moi, A);
    let phantom = t.unite("Playful Phantom", lui, Loc::Base);
    t.g.move_(&[phantom], A, Some(moi), false).unwrap();
    assert_eq!(t.decision(), ("focus", lui));
    let (a, b) = (t.unite("Watchful Sentry", moi, Loc::Base), t.unite("Honest Broker", lui, Loc::Base));
    t.g.kill(&[b, a], None, false).unwrap();
    t.decision();
    assert_eq!(t.chaine(), ["Deathknell Watchful Sentry", "Deathknell Honest Broker"]);
}

// ------------------------------------------------------------------ 35
/// `noms` de `pid` meurent ensemble ; rend la chaîne et les questions d'ordre.
fn morts(t: &mut Table, noms: &[&str]) -> (Vec<String>, Vec<(usize, Vec<String>)>) {
    let us: Vec<O> = noms.iter().map(|n| t.unite(n, t.moi, Loc::Base)).collect();
    t.g.kill(&us, None, false).unwrap();
    t.decision();
    (t.chaine(), t.questions("trigger_order"))
}

const BROKER: &str = "Deathknell Honest Broker";
const SENTRY: &str = "Deathknell Watchful Sentry";

/// 383.3.d et 808.2.a : le joueur choisit l'ordre de ses déclenchements simultanés ; celui qu'il nomme se résout en premier.
#[test]
fn n35_le_joueur_ordonne_ses_declenchements() {
    for (premier, second) in [(BROKER, SENTRY), (SENTRY, BROKER)] {
        let mut t = Table::new(true, &[("trigger_order", premier)]);
        let (chaine, q) = morts(&mut t, &["Honest Broker", "Watchful Sentry"]);
        assert_eq!(chaine, [second, premier], "le dernier de la chaîne se résout en premier");
        assert_eq!(q.len(), 1);
        assert_eq!((q[0].0, q[0].1.len()), (t.moi, 2));
        let (main, plateau) = (t.g.p[t.moi].hand.len(), t.g.board.len());
        t.passe(t.moi);
        t.passe(t.lui);
        t.decision();
        let pioche = t.g.p[t.moi].hand.len() > main;
        assert_eq!((pioche, t.g.board.len() > plateau), (premier == SENTRY, premier == BROKER));
    }
}

/// Premier choix proposé partout = l'ordre d'arrivée, celui de l'IA et des parties d'avant.
#[test]
fn n35_le_premier_choix_garde_l_ordre_d_arrivee() {
    let noms = ["Honest Broker", "Watchful Sentry", "Soaring Scout"];
    let (ia, q) = morts(&mut Table::new(false, &[]), &noms);
    assert!(q.is_empty(), "aucune question à l'IA : {q:?}");
    let (humain, q) = morts(&mut Table::new(true, &[]), &noms);
    assert_eq!(q.iter().map(|x| x.1.len()).collect::<Vec<_>>(), [3, 2]);
    assert_eq!(humain, ia);
}

#[test]
fn n35_aucune_question_quand_l_ordre_ne_change_rien() {
    let (chaine, q) = morts(&mut Table::new(true, &[]), &["Watchful Sentry", "Watchful Sentry"]);
    assert_eq!((chaine.len(), q.len()), (2, 0), "même nom");
    // deux jetons Sprite [Temporary] : le nom du déclenchement porte leur numéro, ce sont pourtant les mêmes effets
    let mut t = Table::new(true, &[]);
    for _ in 0..2 {
        t.unite("Sprite", t.moi, Loc::Base);
    }
    t.g.emit("beginning_start", riftbound::map! { pid = t.moi }).unwrap();
    t.decision();
    let tmp = t.chaine().iter().filter(|n| n.starts_with("Temporary Sprite")).count();
    assert_eq!((tmp, t.questions("trigger_order").len()), (2, 0), "deux [Temporary]");
}

/// Ruined Rex (« Deal 4 to an enemy unit ») sans ennemi : retiré (402.4), il n'entre pas dans la question.
#[test]
fn n35_un_effet_sans_cible_n_est_pas_propose() {
    let noms = ["Ruined Rex", "Watchful Sentry"];
    let (chaine, q) = morts(&mut Table::new(true, &[]), &noms);
    assert_eq!((chaine, q.len()), (vec![SENTRY.to_string()], 0));
    let mut t = Table::new(true, &[]);
    t.unite("Mountain Drake", t.lui, A);
    let (chaine, q) = morts(&mut t, &noms);
    assert_eq!((chaine.len(), q.len()), (2, 1), "avec un ennemi, il y est");
}

// ------------------------------------------------------------------ 36
/// Void Assault : Mountain Drake va en B, Playful Phantom (adverse) en A, tenu par Shipyard Skulker.
fn void_assault(humain: bool, consignes: &[(&'static str, &'static str)], garde_b: bool) -> Table {
    let mut t = Table::new(humain, consignes);
    let (moi, lui) = (t.moi, t.lui);
    t.unite("Shipyard Skulker", moi, A);
    let drake = t.unite("Mountain Drake", moi, Loc::Base);
    let phantom = t.unite("Playful Phantom", lui, Loc::Base);
    if garde_b {
        t.unite("Vanguard Sergeant", lui, B);
    }
    let assault = t.main_("Void Assault", moi);
    let tg = Value::Tuple(vec![t.g.o(drake).uid.into(), t.g.o(phantom).uid.into()]);
    assert_eq!(t.decision(), ("main", moi));
    // coup donné tel quel : la liste de l'IA, plus courte, ne le contient pas
    let ch = riftbound::map! { tg = tg, d1 = B, d2 = A };
    t.g.apply(&Value::Tuple(vec!["play".into(), t.g.o(assault).uid.into(), "hand".into(), ch.into()]));
    t.passe(moi);
    t.passe(lui);
    t.decision();
    t
}

/// 461.1 et 323.13 : le joueur du tour choisit le combat qui se joue d'abord ; l'autre suit.
#[test]
fn n36_le_joueur_du_tour_choisit_le_premier_combat() {
    for (rep, premier) in [("Loc(Bf(0))", 0), ("Loc(Bf(1))", 1)] {
        let mut t = void_assault(true, &[("combat_pick", rep)], true);
        assert_eq!(t.questions("combat_pick"), [(t.moi, vec!["Loc(Bf(0))".to_string(), "Loc(Bf(1))".to_string()])]);
        let sd = t.g.sd.as_ref().unwrap();
        assert_eq!((sd.bf, sd.combat), (premier, true));
        for _ in 0..2 {
            let p = t.decision().1;
            t.passe(p);
        }
        t.decision();
        assert_eq!(t.g.sd.as_ref().map(|s| (s.bf, s.combat)), Some((1 - premier, true)), "puis l'autre combat");
        t.fin();
        assert_eq!(t.questions("combat_pick").len(), 1);
    }
    let t = void_assault(false, &[], true);
    assert_eq!((t.questions("combat_pick").len(), t.g.sd.as_ref().unwrap().bf), (0, 0), "aucune question à l'IA");
}

/// 323.12 avant 323.13 : le showdown sans combat s'ouvre d'abord.
#[test]
fn n36_le_showdown_avant_le_combat() {
    for humain in [true, false] {
        let mut t = void_assault(humain, &[], false);
        let vu = |t: &Table| t.g.sd.as_ref().map(|s| (s.bf, s.combat));
        assert_eq!(vu(&t), Some((1, false)));
        for _ in 0..2 {
            let p = t.decision().1;
            t.passe(p);
        }
        t.decision();
        assert_eq!(vu(&t), Some((0, true)));
        assert!(t.questions("combat_pick").is_empty(), "un seul de chaque : rien à choisir");
    }
}

// ------------------------------------------------------------------ 37
/// Playful Phantom (5) attaque Enthusiastic Promoter (2, Backline, puis [Shield 3] et [Tank] par Block) et Shipyard Skulker (3).
/// Rend (Promoter vivant, Skulker vivant, nombre de questions).
fn block(humain: bool, consignes: &[(&'static str, &'static str)]) -> (bool, bool, usize) {
    let mut t = Table::new(humain, consignes);
    let (moi, lui) = (t.moi, t.lui);
    let (promoter, skulker) = (t.unite("Enthusiastic Promoter", lui, A), t.unite("Shipyard Skulker", lui, A));
    let phantom = t.unite("Playful Phantom", moi, Loc::Base);
    let block = t.main_("Block", lui);
    t.attaque(&[phantom], A);
    t.passe(moi);
    t.vise(lui, block, promoter);
    t.fin();
    let q = t.questions("tank_ou_backline");
    assert!(q.iter().all(|x| x.0 == moi), "celui qui assigne choisit");
    (t.vit(promoter), t.vit(skulker), q.len())
}

/// 465.2.c.8 : Tank et Backline s'excluent, le joueur qui assigne applique l'un ou l'autre.
#[test]
fn n37_tank_ou_backline_au_choix() {
    assert_eq!(block(true, &[("tank_ou_backline", "Bool(true)")]), (false, true, 1), "Tank : Promoter d'abord");
    assert_eq!(block(true, &[("tank_ou_backline", "Bool(false)")]), (true, false, 1), "Backline : Skulker d'abord");
    assert_eq!(block(false, &[]), (false, true, 0), "l'IA garde Tank, sans question");
}

// ------------------------------------------------------------------ 50
/// Bac à sable, une IA à chaque place : la partie avance seule, sans rien demander à la page.
#[test]
fn n50_deux_ia_jouent_seules() {
    let camp = r#"{"hand": ["Stalwart Poro"], "base": ["Stalwart Poro"], "runes": [["Body", false], ["Body", false]]}"#;
    let spec = format!(r#"{{"seed": 11, "first": 0, "decks": ["akali-g2", "leblanc-iq5"], "ai": [1, 1], "p": [{camp}, {camp}]}}"#);
    call("bac_new", &[Json::Str(spec)]).unwrap();
    let mut tour = 0;
    for _ in 0..400 {
        let v = parse(&call("step", &[]).unwrap()).unwrap();
        assert!(v.g("dec").is_null() && v.g("ask").is_null(), "la page attend un joueur : {}", v.g("dec").dumps(false));
        tour = v.g("st").g("t").int().unwrap();
        if tour >= 4 || !v.g("winner").is_null() {
            return;
        }
        assert!(v.g("busy").truthy(), "la page n'appelle plus step()");
    }
    panic!("toujours au tour {tour}");
}
