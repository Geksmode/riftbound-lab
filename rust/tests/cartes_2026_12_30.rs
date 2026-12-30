//! Corrections de cartes de la chasse aux bugs du 2026-12-30 (`docs/wiki/pages/chasse-bugs-2026-12-30.md`), numéros 19 à
//! 28, et balayage du registre : aucune question ne mélange unités et équipements quand le texte ne vise qu'un des deux
//! (355.9.b). `RB_BALAYAGE=20` : plus de parties par carte (défaut 3).
use std::collections::{BTreeMap, BTreeSet, VecDeque};
use std::sync::{Arc, Mutex};

use riftbound::actions::{attach, card_choices, play_card};
use riftbound::agents::RandomAgent;
use riftbound::cards::registry;
use riftbound::cards_helpers::cibles_legales;
use riftbound::game::{Agent, Counters, Decision, Game, Res, Showdown, Zone, O};
use riftbound::map;
use riftbound::outils::exp_search::setup;
use riftbound::spec::spec;
use riftbound::value::{Loc, Map, Value};

const A: Loc = Loc::Bf(0);
const B: Loc = Loc::Bf(1);

fn unite(g: &mut Game, nom: &str, pid: usize, loc: Loc) -> O {
    let o = g.new_obj(nom, pid, false);
    g.enter_board(o, pid, loc, true)
}

fn en_main(g: &mut Game, nom: &str, pid: usize) -> O {
    let c = g.new_obj(nom, pid, false);
    g.o_mut(c).zone = Some(Zone::Hand);
    g.p[pid].hand.push(c);
    c
}

/// (sorte, item, options)
type Questions = Arc<Mutex<Vec<(String, String, Vec<Value>)>>>;

/// Joueur de test : note les questions et prend dans l'ordre les réponses de `veut`, sinon le premier choix.
/// `humain` : toutes les cibles légales, comme à la table ; sinon la liste réduite de l'IA.
#[derive(Clone, Default)]
struct Joueur {
    questions: Questions,
    veut: Arc<Mutex<VecDeque<Value>>>,
    humain: bool,
}
impl Agent for Joueur {
    fn choose(&mut self, g: &mut Game, _pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        let nom = if let Value::Item(i) = ctx.g("item") { g.it(i).name.clone() } else { String::new() };
        self.questions.lock().unwrap().push((kind.into(), nom, options.to_vec()));
        let mut veut = self.veut.lock().unwrap();
        let i = veut.front().and_then(|v| options.iter().position(|o| o == v));
        if i.is_some() {
            veut.pop_front();
        }
        Ok(i.unwrap_or(0))
    }
    fn decide(&mut self, _g: &mut Game, d: &Decision) -> Res<Value> {
        Ok(d.options.as_ref().unwrap()[0].clone())
    }
    fn every_choice(&self) -> bool {
        self.humain
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// Partie au premier tour, plateau vide, joueur actif riche. Rend (partie, joueur actif, son agent).
fn partie(humain: bool) -> (Game, usize, Joueur) {
    let s = setup(71800000, "meta");
    let j = Joueur { humain, ..Default::default() };
    let ag: Vec<Box<dyn Agent>> = vec![Box::new(j.clone()), Box::new(j.clone())];
    let mut g =
        Game::new(&[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), 71800000, false, 8, Arc::new(Counters::default()));
    g.advance(false);
    let me = g.tp;
    g.p[me].pool_e = 40;
    g.p[me].pool_p.add("A", 30);
    for b in &mut g.bfs {
        b.name = "Windswept Hillock".into(); // sans capacité déclenchée
    }
    j.questions.lock().unwrap().clear();
    (g, me, j)
}

fn uid(g: &Game, o: O) -> i64 {
    g.o(o).uid as i64
}

fn tg(g: &Game, os: &[O]) -> Value {
    Value::Tuple(os.iter().map(|&o| Value::from(uid(g, o))).collect())
}

/// Les choix de `nom` en main : ensembles de cibles.
fn cibles(g: &mut Game, me: usize, nom: &str) -> (O, Vec<Map>) {
    let c = en_main(g, nom, me);
    (c, card_choices(g, me, c, "hand", false, false, false).unwrap())
}

fn vises(chs: &[Map]) -> BTreeSet<Vec<i64>> {
    chs.iter().map(|ch| ch.g("tg").list().iter().map(|u| u.int()).collect()).collect()
}

fn finir(g: &mut Game) {
    g.flush_triggers().unwrap();
    while !g.chain.is_empty() {
        g.resolve_top().unwrap();
        g.flush_triggers().unwrap();
    }
}

fn joue(g: &mut Game, me: usize, c: O, ch: Map) {
    play_card(g, me, c, "hand", ch, false).unwrap();
    finir(g);
}

fn joue_sur(g: &mut Game, me: usize, nom: &str, cs: &[O]) {
    let c = en_main(g, nom, me);
    let ch = map! { tg = tg(g, cs) };
    joue(g, me, c, ch);
}

fn combat(g: &mut Game, bf: usize, attacker: usize) {
    g.sd = Some(Showdown {
        bf,
        combat: true,
        attacker,
        defender: 1 - attacker,
        focus: attacker,
        passes: 0,
        stage: "open",
        att_seen: BTreeSet::new(),
        def_seen: BTreeSet::new(),
        members: vec![],
        recalled: false,
        assigned: Value::None,
        excess: [0, 0],
        result: None,
        attrs: Map::new(),
    });
}

// ------------------------------------------------------------------------------------------------ 19. type de la cible
/// Des unités et des équipements des deux joueurs à leur base et aux deux battlefields (équipements portés, 719.3).
fn plateau_mixte(g: &mut Game) {
    for p in 0..2 {
        for l in [Loc::Base, A, B] {
            let u = unite(g, "Pakaa Cub", p, l);
            let porte = unite(g, "Brutalizer", p, Loc::Base);
            attach(g, porte, u).unwrap();
        }
        unite(g, "Brutalizer", p, Loc::Base);
    }
}

type Declenche = fn(&mut Game, usize) -> O;
type Permis = fn(&Game, usize, O, O) -> bool;

fn arrive(g: &mut Game, me: usize, nom: &str, loc: Loc, ctx: Map) -> O {
    let o = unite(g, nom, me, loc);
    registry().impls[nom].on_play.call(g, &[Value::Obj(o), ctx.into()]).unwrap();
    o
}

fn evenement(g: &mut Game, me: usize, nom: &str, loc: Loc, ev: &str, info: impl Fn(O) -> Map) -> O {
    let o = unite(g, nom, me, loc);
    registry().impls[nom].on_event.call(g, &[Value::Obj(o), ev.into(), info(o).into()]).unwrap();
    o
}

/// Capacité d'un battlefield posé en A ; `info` reçoit une de mes unités qui s'y trouve.
fn battlefield(g: &mut Game, me: usize, nom: &str, ev: &str, info: impl Fn(O) -> Map) -> O {
    let o = g.units(Some(me), Some(A))[0];
    registry().impls[nom].bf_event.call(g, &[Value::Int(0), ev.into(), info(o).into()]).unwrap();
    o
}

fn unite_a(g: &Game, o: O, l: Loc) -> bool {
    g.spec(o).type_ == "Unit" && g.o(o).loc == Some(l)
}

fn face_cachee(l: Loc) -> Map {
    map! { src = "facedown", hidden_bf = l }
}

/// (carte, déclenchement, cibles que le texte permet : partie, joueur, source, objet)
const CIBLES: &[(&str, Declenche, Permis)] = &[
    (
        "Tomb-Raider Barbara", // « choose an enemy gear »
        |g, me| {
            g.channel(me, 8, false).unwrap();
            arrive(g, me, "Tomb-Raider Barbara", Loc::Base, Map::new())
        },
        |g, me, _, o| g.spec(o).type_ == "Gear" && g.o(o).ctrl != me,
    ),
    (
        "Tideturner", // « choose a friendly unit »
        |g, me| arrive(g, me, "Tideturner", A, Map::new()),
        |g, me, s, o| g.spec(o).type_ == "Unit" && g.o(o).ctrl == me && o != s,
    ),
    (
        "Elnuk Herd", // « another friendly unit »
        |g, me| arrive(g, me, "Elnuk Herd", Loc::Base, Map::new()),
        |g, me, s, o| g.spec(o).type_ == "Unit" && g.o(o).ctrl == me && o != s,
    ),
    (
        "Evelynn, Entrancing", // « an enemy unit at a different location »
        |g, me| arrive(g, me, "Evelynn, Entrancing", A, face_cachee(A)),
        |g, me, _, o| g.spec(o).type_ == "Unit" && g.o(o).ctrl != me && g.o(o).loc != Some(A),
    ),
    (
        "Jarvan IV, Exemplar of Demacia", // « move a friendly unit »
        |g, me| {
            let nom = "Jarvan IV, Exemplar of Demacia";
            let l = g.new_obj(nom, me, false);
            let z = g.o(g.p[me].legend).zone;
            g.o_mut(l).zone = z;
            g.p[me].legend = l;
            let x = unite(g, "Banner of Conquest", me, A);
            let info = map! { pid = me, card = x };
            registry().impls[nom].legend_event.call(g, &[me.into(), "played".into(), info.into()]).unwrap();
            l
        },
        |g, me, _, o| g.spec(o).type_ == "Unit" && g.o(o).ctrl == me,
    ),
    (
        "Durand Memorial", // « choose a unit you control here »
        |g, me| {
            combat(g, 0, 1 - me);
            battlefield(g, me, "Durand Memorial", "defend", |u| map! { obj = u, bf = 0usize })
        },
        |g, me, _, o| unite_a(g, o, A) && g.o(o).ctrl == me,
    ),
    (
        "Abandoned Hall", // « a unit they control here »
        |g, me| {
            let c = en_main(g, "Discipline", me);
            battlefield(g, me, "Abandoned Hall", "played", move |_| map! { pid = me, card = c })
        },
        |g, me, _, o| unite_a(g, o, A) && g.o(o).ctrl == me,
    ),
    (
        "Edge of Night", // « attach it to a unit you control here »
        |g, me| arrive(g, me, "Edge of Night", A, face_cachee(A)),
        |g, me, _, o| unite_a(g, o, A) && g.o(o).ctrl == me,
    ),
    (
        "Reaver's Row", // « a friendly unit here »
        |g, me| {
            combat(g, 0, 1 - me);
            battlefield(g, me, "Reaver's Row", "defend", |u| map! { obj = u, bf = 0usize })
        },
        |g, me, _, o| unite_a(g, o, A) && g.o(o).ctrl == me,
    ),
    (
        "Iascylla", // « move an enemy unit to this battlefield »
        |g, me| {
            let o = evenement(g, me, "Iascylla", A, "hold", |o| map! { pid = me, bf = 0usize, units = Value::from(vec![o]) });
            finir(g);
            g.emit("main_start", map! { pid = me }).unwrap();
            o
        },
        |g, me, _, o| g.spec(o).type_ == "Unit" && g.o(o).ctrl != me,
    ),
    (
        "Ribbon Dancer", // « another friendly unit »
        |g, me| evenement(g, me, "Ribbon Dancer", A, "move", |o| map! { obj = o, frm = Loc::Base, to = A }),
        |g, me, s, o| g.spec(o).type_ == "Unit" && g.o(o).ctrl == me && o != s,
    ),
    // trouvées par le balayage
    (
        "Ahri, Inquisitive", // « an enemy unit here »
        |g, me| evenement(g, me, "Ahri, Inquisitive", A, "attack", |o| map! { obj = o, pid = me, bf = 0usize }),
        |g, me, _, o| unite_a(g, o, A) && g.o(o).ctrl != me,
    ),
    (
        "Ezreal, Dashing", // « an enemy unit here »
        |g, me| evenement(g, me, "Ezreal, Dashing", A, "attack", |o| map! { obj = o, pid = me, bf = 0usize }),
        |g, me, _, o| unite_a(g, o, A) && g.o(o).ctrl != me,
    ),
    (
        "Icevale Archer", // « a unit here »
        |g, me| evenement(g, me, "Icevale Archer", A, "attack", |o| map! { obj = o, pid = me, bf = 0usize }),
        |g, _, _, o| unite_a(g, o, A),
    ),
    (
        "Teemo, Strategist", // « an enemy unit here »
        |g, me| arrive(g, me, "Teemo, Strategist", A, face_cachee(A)),
        |g, me, _, o| unite_a(g, o, A) && g.o(o).ctrl != me,
    ),
    (
        "Akali, Deadly Weapon", // « a unit at a battlefield I moved to or from »
        |g, me| evenement(g, me, "Akali, Deadly Weapon", A, "move", |o| map! { obj = o, frm = Loc::Base, to = A }),
        |g, _, _, o| unite_a(g, o, A),
    ),
    (
        "Amateur Recital", // « a unit at a battlefield »
        |g, me| battlefield(g, me, "Amateur Recital", "hold", |_| map! { pid = me, bf = 0usize }),
        |g, _, _, o| unite_a(g, o, A) || unite_a(g, o, B),
    ),
    (
        "Navori Fighting Pit", // « a unit here »
        |g, me| battlefield(g, me, "Navori Fighting Pit", "hold", |_| map! { pid = me, bf = 0usize }),
        |g, _, _, o| unite_a(g, o, A),
    ),
    (
        "Lulu, Whimsical", // « another unit »
        |g, me| evenement(g, me, "Lulu, Whimsical", A, "move", |o| map! { obj = o, frm = Loc::Base, to = A }),
        |g, _, s, o| g.spec(o).type_ == "Unit" && o != s,
    ),
    (
        "Windsinger", // « another unit at a battlefield with 3 might or less »
        |g, me| arrive(g, me, "Windsinger", Loc::Base, Map::new()),
        |g, _, s, o| (unite_a(g, o, A) || unite_a(g, o, B)) && o != s,
    ),
    (
        "Zaunite Bouncer", // « another unit at a battlefield »
        |g, me| arrive(g, me, "Zaunite Bouncer", A, Map::new()),
        |g, _, s, o| (unite_a(g, o, A) || unite_a(g, o, B)) && o != s,
    ),
    (
        "Demacian Standard", // « friendly units attack here, give one of them +2 might »
        |g, me| {
            combat(g, 0, me);
            let u = g.units(Some(me), Some(A))[0];
            g.o_mut(u).desig = Some(riftbound::game::Desig::Att);
            evenement(g, me, "Demacian Standard", A, "attack", |_| map! { obj = u, pid = me, bf = 0usize })
        },
        |g, me, _, o| unite_a(g, o, A) && g.o(o).ctrl == me,
    ),
];

/// 355.9.b : la question d'un joueur humain propose exactement les objets que le texte permet.
#[test]
fn n19_la_cible_est_du_type_que_dit_le_texte() {
    let mut fautes = vec![];
    for (nom, declenche, permis) in CIBLES {
        let (mut g, me, j) = partie(true);
        plateau_mixte(&mut g);
        // une seconde unité partout : avec une seule cible, le moteur ne poserait pas la question
        for p in 0..2 {
            for l in [Loc::Base, A, B] {
                unite(&mut g, "Pakaa Cub", p, l);
            }
        }
        let source = declenche(&mut g, me);
        let mut attendu = BTreeSet::new();
        for o in g.board.clone() {
            // Windsinger : « with 3 might or less » (la might se calcule, `permis` ne peut pas la lire)
            if permis(&g, me, source, o) && (*nom != "Windsinger" || g.might(o).unwrap() <= 3) {
                attendu.insert(uid(&g, o));
            }
        }
        assert!(attendu.len() > 1, "{nom} : plateau trop pauvre");
        g.flush_triggers().unwrap();
        let q = j.questions.lock().unwrap();
        let vu: Option<BTreeSet<i64>> = q
            .iter()
            .rev()
            .find(|(k, n, _)| n.starts_with(nom) && k != "may")
            .map(|(_, _, os)| os.iter().filter_map(|v| v.opt_obj()).map(|o| uid(&g, o)).collect());
        if vu.as_ref() != Some(&attendu) {
            let noms = |s: &BTreeSet<i64>| {
                s.iter().map(|&u| g.obj(u as u32).map(|o| format!("{}#{u}", g.cname(o))).unwrap_or_default()).collect::<Vec<_>>()
            };
            let vu = vu.unwrap_or_default();
            let (trop, manque) = (&vu - &attendu, &attendu - &vu);
            fautes.push(format!("{nom} : en trop {:?}, manquent {:?}", noms(&trop), noms(&manque)));
        }
    }
    assert!(fautes.is_empty(), "{}", fautes.join("\n"));
}

// ------------------------------------------------------------------------------------------------ 20. lieu du jeton
#[test]
fn n20_viktor_et_lillia_laissent_choisir_le_lieu_du_jeton() {
    for (nom, jeton, pret) in [("Viktor, Herald of the Arcane", "Recruit", false), ("Lillia, Bashful Bloom", "Sprite", true)] {
        for (humain, lieu) in [(true, A), (false, Loc::Base)] {
            let (mut g, me, j) = partie(humain);
            let garde = unite(&mut g, "Pakaa Cub", me, A);
            unite(&mut g, "Pakaa Cub", 1 - me, B);
            g.bfs[0].ctrl = Some(me);
            g.bfs[1].ctrl = Some(1 - me);
            j.veut.lock().unwrap().push_back(Value::Loc(lieu));
            let it = g.new_item("ability", me, nom, Value::None, None, None, Map::new());
            registry().impls[nom].abilities[0].g("resolve").call(&mut g, &[Value::Item(it)]).unwrap();
            {
                let q = j.questions.lock().unwrap();
                assert_eq!(q.len(), 1, "{nom}");
                assert_eq!((&*q[0].0, &q[0].2), ("token_location", &vec![Value::Loc(Loc::Base), Value::Loc(A)]), "{nom} (355.2.a)");
            }
            let t = g.units(Some(me), None).into_iter().find(|&u| u != garde).unwrap();
            assert_eq!((g.cname(t), g.o(t).loc, !g.exhausted(t)), (jeton, Some(lieu), pret));
        }
    }
}

// ------------------------------------------------------------------------------------------------ 21. une base par joueur
#[test]
fn n21_kennen_et_leona_ne_voient_pas_l_autre_base() {
    for (l, ici) in [(Loc::Base, false), (A, true)] {
        let (mut g, me, _) = partie(true);
        let k = unite(&mut g, "Kennen, Keeper of Balance", me, l);
        let e = unite(&mut g, "Pakaa Cub", 1 - me, l);
        g.stun(Some(e), Some(me)).unwrap();
        assert_eq!(g.might(k).unwrap(), if ici { 4 } else { 2 }, "Kennen en {l:?}");
        // même comparaison dans Leona, Zealot : « Stunned enemy units here have -8 might, to a minimum of 1 »
        unite(&mut g, "Leona, Zealot", me, l);
        assert_eq!(g.might(e).unwrap(), if ici { 1 } else { 3 }, "Leona en {l:?}");
    }
}

#[test]
fn n21_bellows_breath_ne_touche_qu_un_lieu() {
    let (mut g, me, _) = partie(true);
    let miennes = [unite(&mut g, "Pakaa Cub", me, Loc::Base), unite(&mut g, "Pakaa Cub", me, Loc::Base)];
    let siennes = [unite(&mut g, "Pakaa Cub", 1 - me, Loc::Base), unite(&mut g, "Pakaa Cub", 1 - me, Loc::Base)];
    let (_, chs) = cibles(&mut g, me, "Bellows Breath");
    let mut attendu = BTreeSet::from([vec![]]);
    for [a, b] in [miennes, siennes] {
        attendu.extend([vec![uid(&g, a)], vec![uid(&g, b)], vec![uid(&g, a), uid(&g, b)]]);
    }
    assert_eq!(vises(&chs), attendu, "de une à trois unités d'un même lieu");

    // choisies ensemble en A, puis renvoyées chacune à sa base : elles ne sont plus au même lieu
    let (mut g, me, _) = partie(true);
    let (a, b) = (unite(&mut g, "Pakaa Cub", me, A), unite(&mut g, "Pakaa Cub", 1 - me, A));
    let c = en_main(&mut g, "Bellows Breath", me);
    let ch = map! { tg = tg(&g, &[a, b]) };
    play_card(&mut g, me, c, "hand", ch, false).unwrap();
    for o in [a, b] {
        let p = g.o(o).ctrl;
        g.move_(&[o], Loc::Base, Some(p), false).unwrap();
    }
    finir(&mut g);
    assert_eq!(g.o(a).damage + g.o(b).damage, 1, "une seule des deux bases est touchée");
}

#[test]
fn n21_heroic_charge_reste_au_meme_lieu() {
    let preds = registry().impls["Heroic Charge"].preds.list().to_vec();
    for humain in [true, false] {
        let (mut g, me, _) = partie(humain);
        let ma = [unite(&mut g, "Pakaa Cub", me, Loc::Base), unite(&mut g, "Pakaa Cub", me, A)];
        let sa = [unite(&mut g, "Pakaa Cub", 1 - me, Loc::Base), unite(&mut g, "Pakaa Cub", 1 - me, A)];
        let (_, chs) = cibles(&mut g, me, "Heroic Charge");
        assert_eq!(vises(&chs), BTreeSet::from([vec![uid(&g, ma[1]), uid(&g, sa[1])]]));
        // la table complète avec les prédicats de la carte (train/cibles.rs)
        assert_eq!(cibles_legales(&mut g, me, &preds, false, None).unwrap(), vec![vec![ma[1], sa[1]]]);
    }
    let (mut g, me, _) = partie(true);
    let (a, b) = (unite(&mut g, "Pakaa Cub", me, A), unite(&mut g, "Pakaa Cub", 1 - me, A));
    let c = en_main(&mut g, "Heroic Charge", me);
    let ch = map! { tg = tg(&g, &[a, b]) };
    play_card(&mut g, me, c, "hand", ch, false).unwrap();
    for o in [a, b] {
        let p = g.o(o).ctrl;
        g.move_(&[o], Loc::Base, Some(p), false).unwrap();
    }
    finir(&mut g);
    assert!(g.might(a).unwrap() == 4 && !g.o(b).stunned, "le bonus a lieu, pas l'étourdissement de l'autre base");
}

#[test]
fn n21_graves_et_dune_drake_rentres_a_leur_base() {
    for rentre in [false, true] {
        let (mut g, me, _) = partie(true);
        let graves = unite(&mut g, "Graves, Blasting Through", me, A);
        let drake = unite(&mut g, "Dune Drake", me, A);
        let (ici, base) = (unite(&mut g, "Mountain Drake", 1 - me, A), unite(&mut g, "Mountain Drake", 1 - me, Loc::Base));
        for o in [ici, base] {
            g.set_exhausted(o, false);
        }
        for o in [graves, drake] {
            let nom = g.cname(o).to_string();
            let info = map! { obj = o, pid = me, bf = 0usize };
            registry().impls[&*nom].on_event.call(&mut g, &[Value::Obj(o), "attack".into(), info.into()]).unwrap();
        }
        g.flush_triggers().unwrap();
        if rentre {
            g.move_(&[graves, drake], Loc::Base, Some(me), false).unwrap();
        }
        finir(&mut g);
        assert_eq!((g.o(ici).damage, g.o(base).damage), (if rentre { 0 } else { 4 }, 0), "Graves rentré : {rentre}");
        assert_eq!(g.might(drake).unwrap(), if rentre { 5 } else { 7 }, "Dune Drake rentré : {rentre}");
    }
}

// ------------------------------------------------------------------------------------------------ 22 et 23. cibles des sorts
#[test]
fn n22_twilight_shroud_ne_vise_que_ses_unites() {
    for humain in [true, false] {
        let (mut g, me, _) = partie(humain);
        let mut miennes = BTreeSet::new();
        for l in [Loc::Base, A, B] {
            let o = unite(&mut g, "Pakaa Cub", me, l);
            miennes.insert(vec![uid(&g, o)]);
            unite(&mut g, "Pakaa Cub", 1 - me, l);
        }
        let (_, chs) = cibles(&mut g, me, "Twilight Shroud");
        assert_eq!(vises(&chs), miennes, "humain : {humain}");
    }
}

#[test]
fn n23_salvage_peut_detruire_son_propre_equipement() {
    let (mut g, me, _) = partie(true);
    let (a_moi, a_lui) = (unite(&mut g, "Treasure Trove", me, Loc::Base), unite(&mut g, "Brutalizer", 1 - me, Loc::Base));
    let (c, chs) = cibles(&mut g, me, "Salvage");
    assert_eq!(vises(&chs), BTreeSet::from([vec![], vec![uid(&g, a_moi)], vec![uid(&g, a_lui)]]));
    let ch = map! { tg = tg(&g, &[a_moi]) };
    joue(&mut g, me, c, ch);
    assert!(!g.on_board(a_moi) && g.on_board(a_lui));
    // l'IA ne regarde toujours que les équipements adverses, et peut ne rien détruire
    let (mut g, me, _) = partie(false);
    unite(&mut g, "Treasure Trove", me, Loc::Base);
    assert_eq!(vises(&cibles(&mut g, me, "Salvage").1), BTreeSet::from([vec![]]));
}

// ------------------------------------------------------------------------------------------------ 24 et 25. « any number », « up to »
#[test]
fn n24_emperor_s_divide_deplace_n_importe_quel_groupe() {
    let (mut g, me, _) = partie(true);
    let us: Vec<O> = (0..3).map(|_| unite(&mut g, "Pakaa Cub", me, A)).collect();
    let ailleurs = unite(&mut g, "Pakaa Cub", me, B);
    let (c, chs) = cibles(&mut g, me, "Emperor's Divide");
    let vus: BTreeSet<BTreeSet<i64>> = vises(&chs).into_iter().map(|v| v.into_iter().collect()).collect();
    let mut attendu: BTreeSet<BTreeSet<i64>> =
        (0..8).map(|m| (0..3).filter(|i| m >> i & 1 == 1).map(|i| uid(&g, us[i])).collect()).collect();
    attendu.insert(BTreeSet::from([uid(&g, ailleurs)]));
    assert_eq!(vus, attendu);
    assert_eq!(chs.len(), attendu.len(), "chaque groupe une seule fois");
    let ch = map! { tg = tg(&g, &us[..2]) };
    joue(&mut g, me, c, ch);
    assert_eq!(us.iter().map(|&u| g.o(u).loc).collect::<Vec<_>>(), [Some(Loc::Base), Some(Loc::Base), Some(A)]);
}

#[test]
fn n25_curtain_call_offre_tous_les_modes_et_toutes_les_cibles() {
    let (mut g, me, _) = partie(true);
    let mut bf = vec![];
    let mut base = vec![];
    for p in [me, 1 - me, 1 - me] {
        bf.push(unite(&mut g, "Pakaa Cub", p, A));
        base.push(unite(&mut g, "Mountain Drake", p, Loc::Base));
    }
    let (c, chs) = cibles(&mut g, me, "Curtain Call");
    // un choix : le mode et sa cible ; l'ordre des modes est fixe
    let vus: BTreeSet<Vec<(String, i64)>> = chs
        .iter()
        .map(|ch| {
            let mut t = ch.g("tg").list().to_vec().into_iter();
            ch.g("cc").list().iter().map(|m| (m.str().to_string(), if m.str() == "draw" { 0 } else { t.next().unwrap().int() })).collect()
        })
        .collect();
    let mut attendu: BTreeSet<Vec<(String, i64)>> = BTreeSet::from([vec![]]);
    for (mode, us) in [("m4", &bf), ("d2", &bf), ("d3", &base), ("draw", &vec![])] {
        let us: Vec<i64> = if mode == "draw" { vec![0] } else { us.iter().map(|&u| uid(&g, u)).collect() };
        for pris in attendu.clone() {
            attendu.extend(us.iter().map(|&u| [pris.clone(), vec![(mode.to_string(), u)]].concat()));
        }
    }
    attendu.remove(&vec![]);
    assert_eq!(vus, attendu, "355.3, 355.5");
    // jouer le mode « Deal 3 to a unit at a base » sur la seconde unité adverse à sa base
    let ch = chs.iter().find(|ch| ch.g("cc") == Value::Tuple(vec!["d3".into()]) && ch.g("tg") == tg(&g, &[base[2]])).unwrap().clone();
    joue(&mut g, me, c, ch);
    assert_eq!(base.iter().map(|&u| g.o(u).damage).collect::<Vec<_>>(), [0, 0, 3]);
}

#[test]
fn n25_acceleration_gate_redresse_de_zero_a_quatre_objets_au_choix() {
    for n in 0..=4usize {
        let (mut g, me, j) = partie(true);
        let mut objets: Vec<Value> = vec![];
        for nom in ["Pakaa Cub", "Magma Wurm", "Brutalizer", "Pakaa Cub"] {
            let o = unite(&mut g, nom, me, Loc::Base);
            g.set_exhausted(o, true);
            objets.push(Value::Obj(o));
        }
        for r in g.channel(me, 2, true).unwrap() {
            objets.push(Value::Rune(r));
        }
        // le dernier équipement, une rune et la première unité d'abord : aucun ordre imposé
        let ordre = [2usize, 5, 0, 3];
        {
            let mut v = j.veut.lock().unwrap();
            v.extend(ordre[..n].iter().map(|&i| objets[i].clone()));
            v.push_back(Value::None);
        }
        let (c, chs) = cibles(&mut g, me, "Acceleration Gate");
        assert_eq!(chs.len(), 1);
        joue(&mut g, me, c, chs[0].clone());
        let q: Vec<Vec<Value>> =
            j.questions.lock().unwrap().iter().filter(|q| q.0 == "gate_ready").map(|q| q.2.clone()).collect();
        assert_eq!(q.len(), (n + 1).min(4), "une question par objet, puis « aucun »");
        for (i, os) in q.iter().enumerate() {
            assert!(os.contains(&Value::None) && ordre[..i].iter().all(|&k| !os.contains(&objets[k])), "pas deux fois le même objet");
            assert!((0..objets.len()).filter(|k| !ordre[..i].contains(k)).all(|k| os.contains(&objets[k])), "tous les autres restent");
        }
        for (i, o) in objets.iter().enumerate() {
            let epuise = match o {
                Value::Rune(r) => g.r(*r).exhausted,
                o => g.exhausted(o.obj()),
            };
            assert_eq!(epuise, !ordre[..n].contains(&i), "{n} objets choisis, objet {i}");
        }
    }
}

// ------------------------------------------------------------------------------------------------ 26. dégâts des unités
#[test]
fn n26_realm_of_death_inflige_des_degats_d_unites() {
    let (mut g, me, _) = partie(true);
    let (e, f) = (unite(&mut g, "Mountain Drake", 1 - me, A), unite(&mut g, "Mountain Drake", me, A));
    let c = en_main(&mut g, "Unyielding Spirit", me);
    joue(&mut g, me, c, Map::new());
    joue_sur(&mut g, me, "Void Seeker", &[e]);
    assert_eq!(g.o(e).damage, 0, "les dégâts de sort sont bien prévenus");
    joue_sur(&mut g, me, "Realm of Death", &[e, f]);
    // 10 - 2 et 10 + 2 : l'unité adverse meurt, la mienne reçoit 8 (417.6.b.3, exemple de Challenge)
    assert_eq!((g.on_board(e), g.o(e).damage, g.might(e).unwrap()), (true, 12, 8));
    assert_eq!(g.o(f).damage, 8);
}

// ------------------------------------------------------------------------------------------------ 27. couples de cibles
#[test]
fn n27_public_execution_exige_une_unite_adverse_plus_faible() {
    let (mut g, me, _) = partie(true);
    let miennes = [unite(&mut g, "Lonely Poro", me, Loc::Base), unite(&mut g, "Dune Drake", me, A)];
    let siennes =
        [unite(&mut g, "Lonely Poro", 1 - me, Loc::Base), unite(&mut g, "Pakaa Cub", 1 - me, A), unite(&mut g, "Magma Wurm", 1 - me, A)];
    let im = &registry().impls["Public Execution"];
    let permis = cibles_legales(&mut g, me, im.preds.list(), false, None).unwrap();
    assert_eq!(permis, vec![vec![miennes[1], siennes[0]], vec![miennes[1], siennes[1]]], "355.9.b");
    let (_, chs) = cibles(&mut g, me, "Public Execution");
    assert!(!chs.is_empty() && vises(&chs).iter().all(|t| permis.iter().any(|p| *t == p.iter().map(|&o| uid(&g, o)).collect::<Vec<_>>())));
    joue_sur(&mut g, me, "Public Execution", &permis[1].clone());
    assert!(!g.on_board(siennes[1]) && g.on_board(siennes[0]));
}

#[test]
fn n27_angle_shot_exige_le_meme_controleur() {
    let (mut g, me, _) = partie(true);
    let mut attendu = BTreeSet::new();
    for p in [me, 1 - me] {
        let us = [unite(&mut g, "Pakaa Cub", p, Loc::Base), unite(&mut g, "Pakaa Cub", p, A)];
        let x = unite(&mut g, "Long Sword", p, Loc::Base);
        unite(&mut g, "Treasure Trove", p, Loc::Base); // un gear, pas un Equipment
        attendu.extend(us.map(|u| vec![uid(&g, u), uid(&g, x)]));
    }
    let im = &registry().impls["Angle Shot"];
    let permis: BTreeSet<Vec<i64>> = cibles_legales(&mut g, me, im.preds.list(), false, None)
        .unwrap()
        .iter()
        .map(|p| p.iter().map(|&o| uid(&g, o)).collect())
        .collect();
    assert_eq!(permis, attendu);
    assert_eq!(vises(&cibles(&mut g, me, "Angle Shot").1), attendu);
}

// ------------------------------------------------------------------------------------------------ 28. le buff dépensé
#[test]
fn n28_call_to_glory_laisse_choisir_le_buff_depense() {
    for humain in [true, false] {
        let (mut g, me, _) = partie(humain);
        let (petite, grosse) = (unite(&mut g, "Lonely Poro", me, Loc::Base), unite(&mut g, "Magma Wurm", me, A));
        for u in [petite, grosse] {
            g.buff(Some(u), None).unwrap();
        }
        let (c, chs) = cibles(&mut g, me, "Call to Glory");
        let depenses: BTreeSet<i64> = chs.iter().filter(|ch| ch.g("free").truthy()).map(|ch| ch.g("spend").int()).collect();
        let attendu = if humain { BTreeSet::from([uid(&g, petite), uid(&g, grosse)]) } else { BTreeSet::from([uid(&g, petite)]) };
        assert_eq!(depenses, attendu, "humain : {humain}");
        if humain {
            let ch = map! { tg = tg(&g, &[petite]), free = true, spend = uid(&g, grosse) };
            joue(&mut g, me, c, ch);
            assert_eq!((g.o(petite).buff, g.o(grosse).buff), (1, 0));
            assert_eq!(g.might(petite).unwrap(), 2 + 1 + 3);
        }
    }
}

// ------------------------------------------------------------------------------------------------ listes réduites de l'IA
/// Un bonus, des dégâts ou un renvoi : l'humain garde chaque cible que le prédicat permet ; l'IA, une partie d'entre elles.
#[test]
fn l_humain_garde_toutes_les_cibles_des_listes_reduites() {
    let sorts = [
        "Combat Experience", "Feral Strength", "Friendship", "Brawl", "Consult the Heavens", "Battle Preparations", "Hold 'Em",
        "Square Up", "Blood Rush", "Cleave", "Call to Glory", "Gust", "Hextech Ray", "Incinerate", "Void Seeker", "Smite", "Disintegrate", "Lotus Trap",
        "Twilight Shroud", "Salvage",
    ];
    let mut fautes = vec![];
    for nom in sorts {
        let mut vus = vec![];
        for humain in [true, false] {
            let (mut g, me, _) = partie(humain);
            plateau_mixte(&mut g);
            for p in 0..2 {
                unite(&mut g, "Lonely Poro", p, A);
            }
            let permis: BTreeSet<i64> = cibles_legales(&mut g, me, &registry().impls[nom].preds.list()[..1], false, None)
                .unwrap()
                .iter()
                .map(|p| uid(&g, p[0]))
                .collect();
            let v: BTreeSet<i64> = vises(&cibles(&mut g, me, nom).1).into_iter().filter_map(|t| t.first().copied()).collect();
            if (humain && v != permis) || (!humain && !v.is_subset(&permis)) {
                fautes.push(format!("{nom}, humain {humain} : {v:?}, permis {permis:?}"));
            }
            vus.push(v);
        }
        if vus[1].is_empty() && nom != "Gust" {
            fautes.push(format!("{nom} : l'IA n'a plus de cible"));
        }
    }
    assert!(fautes.is_empty(), "{}", fautes.join("\n"));
}

#[test]
fn l_humain_garde_toutes_les_cibles_des_capacites() {
    for (nom, permis) in [
        ("Miss Fortune, Bounty Hunter", 2), // « a unit »
        ("Kennen, Heart of the Tempest", 2), // « a unit »
        ("Shen, Eye of Twilight", 1), // « a friendly unit »
        ("Arena Kingpin", 2),
        ("Heart of Dark Ice", 2),
    ] {
        let (mut g, me, _) = partie(true);
        for p in 0..2 {
            for l in [Loc::Base, A] {
                let o = unite(&mut g, "Pakaa Cub", p, l);
                g.set_exhausted(o, l == A); // une unité épuisée reste une cible légale
            }
        }
        let source = g.new_obj(nom, me, false);
        let ab = registry().impls[nom].abilities.iter().find(|ab| ab.g("choices").truthy()).unwrap();
        let chs = ab.g("choices").call(&mut g, &[me.into(), source.into()]).unwrap();
        assert_eq!(chs.list().len(), 2 * permis, "{nom}");
    }
}

/// « give a unit +N » quand la source est jouée : l'effet est obligatoire. Sans unité à elle (la source est partie avant la
/// finalisation), l'IA vise une unité adverse au lieu de rester sans cible.
#[test]
fn l_ia_a_toujours_une_cible_pour_un_effet_obligatoire() {
    for nom in ["Field Musicians", "Whiteflame Protector", "War Scout", "Dangerous Duo"] {
        for alliee in [false, true] {
            let (mut g, me, _) = partie(false);
            let e = unite(&mut g, "Pakaa Cub", 1 - me, A);
            let o = unite(&mut g, nom, me, Loc::Base);
            g.finalized[me].extend(["Discipline".into(), nom.into()]); // [Legion]
            registry().impls[nom].on_play.call(&mut g, &[Value::Obj(o), Map::new().into()]).unwrap();
            g.to_zone(o, "hand", false, None).unwrap();
            let a = alliee.then(|| unite(&mut g, "Pakaa Cub", me, A));
            g.flush_triggers().unwrap();
            let it = *g.chain.last().unwrap_or_else(|| panic!("{nom} : pas de capacité"));
            assert_eq!(g.it(it).chosen, BTreeSet::from([g.o(a.unwrap_or(e)).uid]), "{nom}, unité alliée : {alliee}");
        }
    }
}

// ------------------------------------------------------------------------------------------------ balayage
/// « question » -> exemple d'options, quand une question propose à la fois des unités et des équipements en jeu.
type Melanges = Arc<Mutex<BTreeMap<String, String>>>;

/// Joueur humain (`every_choice`) qui joue au hasard et relève les questions mélangées.
#[derive(Clone)]
struct Sonde {
    r: RandomAgent,
    vus: Melanges,
    posees: Arc<Mutex<BTreeSet<String>>>,
}

impl Sonde {
    fn note(&self, g: &Game, quoi: String, os: &[O]) {
        // un « Gear Unit » (Patched Porobot, 178.3) est des deux types : il ne dit rien
        let unite = os.iter().find(|&&o| g.on_board(o) && !g.is_gear(o) && g.spec(o).type_ == "Unit");
        let gear = os.iter().find(|&&o| g.on_board(o) && g.spec(o).type_ == "Gear");
        if let (Some(&u), Some(&x)) = (unite, gear) {
            self.vus.lock().unwrap().entry(quoi.clone()).or_insert(format!("{} | {}", g.cname(u), g.cname(x)));
        }
        self.posees.lock().unwrap().insert(quoi);
    }
}

impl Agent for Sonde {
    fn choose(&mut self, g: &mut Game, pid: usize, kind: &str, options: &[Value], ctx: &Map) -> Res<usize> {
        let nom = match (ctx.g("item"), ctx.g("src"), g.resolving) {
            (Value::Item(i), ..) | (_, _, Some(i)) => g.it(i).name.clone(),
            (_, Value::Obj(o), _) => g.cname(o).to_string(),
            _ => String::new(),
        };
        // une option est un objet, ou un groupe qui en contient (couple unité et lieu, sous-ensemble…)
        let mut os = vec![];
        for v in options {
            match v {
                Value::Obj(o) => os.push(*o),
                Value::List(l) | Value::Tuple(l) => os.extend(l.iter().filter_map(|x| x.opt_obj())),
                _ => {}
            }
        }
        self.note(g, format!("{nom} [{kind}]"), &os);
        self.r.choose(g, pid, kind, options, ctx)
    }
    fn decide(&mut self, g: &mut Game, d: &Decision) -> Res<Value> {
        // cartes et capacités : chaque rang de cible, tous choix d'une même carte ensemble
        let mut rangs: BTreeMap<(String, usize), Vec<O>> = BTreeMap::new();
        for a in d.options.as_ref().unwrap() {
            let l = a.list();
            let Some(Value::Map(ch)) = l.last() else { continue };
            let source = match &l[1] {
                Value::Int(u) => g.obj(*u as u32).or_else(|| {
                    let p = &g.p[d.player];
                    p.hand.iter().chain(&p.trash).copied().find(|&o| g.o(o).uid == *u as u32)
                }),
                _ => Some(g.p[d.player].legend),
            };
            let nom = source.map(|o| g.cname(o).to_string()).unwrap_or_else(|| format!("{:?}", l[1]));
            let numero = if l[0].str() == "play" { String::new() } else { format!(" {:?}", l[2]) };
            for (i, u) in ch.g("tg").list().iter().enumerate() {
                if let Some(o) = u.opt_int().and_then(|u| g.obj(u as u32)) {
                    rangs.entry((format!("{nom} [{}{numero}]", l[0].str()), i)).or_default().push(o);
                }
            }
        }
        for ((quoi, i), os) in rangs {
            self.note(g, format!("{quoi} cible {}", i + 1), &os);
        }
        self.r.decide(g, d)
    }
    fn every_choice(&self) -> bool {
        true
    }
    fn clone_box(&self) -> Box<dyn Agent> {
        Box::new(self.clone())
    }
}

/// Une partie au hasard où les deux joueurs ont `nom` (en main, face cachée, et en jeu si c'est un permanent), des unités
/// à la base et aux deux battlefields, et des équipements à la base et sur ces unités.
fn balaie(nom: &str, graine: i64, sonde: &Sonde) {
    let s = setup(71800000 + graine, "meta");
    let ag: Vec<Box<dyn Agent>> = (0..2)
        .map(|i| Box::new(Sonde { r: RandomAgent::new((graine * 2 + i) as i128), ..sonde.clone() }) as Box<dyn Agent>)
        .collect();
    let mut g = Game::new(
        &[s.decks[0].list(), s.decks[1].list()], ag, Some(s.first), graine as i128, false, 30, Arc::new(Counters::default()),
    );
    g.advance(false);
    let ty = spec(nom).type_.clone();
    for p in 0..2 {
        for l in [Loc::Base, Loc::Bf(p)] {
            let u = unite(&mut g, "Pakaa Cub", p, l);
            unite(&mut g, "Lonely Poro", p, l);
            for x in ["Brutalizer", "Long Sword"] {
                let x = unite(&mut g, x, p, Loc::Base);
                if l != Loc::Base {
                    attach(&mut g, x, u).unwrap();
                }
            }
        }
        unite(&mut g, "Banner of Conquest", p, Loc::Bf(p));
        g.channel(p, 6, false).unwrap();
        g.p[p].pool_e = 40;
        g.p[p].pool_p.add("A", 30);
        g.p[p].xp = 10;
        match ty.as_str() {
            "Legend" => {
                let o = g.new_obj(nom, p, false);
                let z = g.o(g.p[p].legend).zone;
                g.o_mut(o).zone = z;
                g.p[p].legend = o;
                en_main(&mut g, "Banner of Conquest", p);
            }
            "Battlefield" => g.bfs[p].name = nom.to_string(),
            _ => {
                en_main(&mut g, nom, p);
                en_main(&mut g, nom, p);
                if registry().impls[nom].hidden {
                    let c = g.new_obj(nom, p, false);
                    let ob = g.o_mut(c);
                    ob.zone = Some(Zone::Facedown);
                    ob.hidden_turn = Some(-1);
                    ob.hidden_bf = Some(Loc::Bf(p));
                    g.bfs[p].facedowns.push(c);
                }
                if ty == "Unit" {
                    let o = unite(&mut g, nom, p, Loc::Bf(p));
                    g.o_mut(o).empowered = graine % 2 == 0;
                } else if ty == "Gear" {
                    unite(&mut g, nom, p, Loc::Base);
                }
            }
        }
    }
    for _ in 0..100 {
        let Some(d) = g.advance(false) else { break };
        let Ok(a) = riftbound::outils::commun::partie::decider(&mut g, &d) else { break };
        g.apply(&a);
    }
}

/// Cartes dont le texte imprimé vise les deux types, avec l'extrait qui le dit (vérifié dans la base de cartes).
const DEUX_TYPES: &[(&str, &str)] = &[
    ("Bottled Constellation", "kill 3 other friendly units and/or gear"),
    ("Burn Away", "Banish a unit with 3 might or less or a gear"),
    ("Decree of Unity", "Kill an enemy Chaos (1 chaos rune) unit or gear"),
    ("Detonation Amplifier", "kill another friendly unit or gear"),
    ("Fading Memories", "Give a unit at a battlefield or a gear [Temporary]"),
    ("Lost to the Sands", "Deal 4 to a unit at a battlefield.Kill a gear"),
    ("Malzahar, Fanatic", "Kill a friendly unit or gear"),
    ("Miss Fortune, Captain", "ready something else that's exhausted"),
    ("Mordekaiser, Dominating", "discard 1 to kill a unit or gear"),
    ("Mournful Spirit", "kill a unit or gear here"),
    ("Pack of Wonders", "Return another friendly gear, unit, or [Hidden] card"),
    ("Profiteer", "disempower something you control to empower a legend, unit, or gear"),
    ("Rocket Barrage", "Deal 4 to a unit in a base.Kill a gear"),
    ("Tornado Warrior", "empower something here"),
];

#[test]
fn aucune_question_ne_melange_unites_et_equipements() {
    let sonde = Sonde { r: RandomAgent::new(0), vus: Default::default(), posees: Default::default() };
    let noms: Vec<String> = registry().impls.keys().cloned().collect();
    let n: i64 = std::env::var("RB_BALAYAGE").ok().and_then(|x| x.parse().ok()).unwrap_or(3);
    let fils = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(2);
    std::thread::scope(|sc| {
        for k in 0..fils {
            let (noms, sonde) = (&noms, &sonde);
            sc.spawn(move || {
                for (i, nom) in noms.iter().enumerate().filter(|(i, _)| i % fils == k) {
                    for g in 0..n {
                        balaie(nom, i as i64 * 100 + g, sonde);
                    }
                }
            });
        }
    });
    let (vus, posees) = (sonde.vus.lock().unwrap(), sonde.posees.lock().unwrap());
    // la sonde voit les questions, et les cartes qui visent les deux types
    assert!(posees.len() > 600 && vus.keys().any(|k| k.starts_with("Rocket Barrage [play]")), "{} questions vues", posees.len());
    let permis = |k: &str| DEUX_TYPES.iter().any(|(n, _)| k.trim_start_matches("Deathknell ").starts_with(&format!("{n} [")));
    let fautes: Vec<String> = vus.iter().filter(|(k, _)| !permis(k)).map(|(k, v)| format!("{k} : {v}")).collect();
    assert!(fautes.is_empty(), "{} questions mélangées :\n{}", fautes.len(), fautes.join("\n"));
}

/// La liste blanche cite le texte imprimé.
#[test]
fn la_liste_blanche_cite_le_texte_imprime() {
    let base = std::fs::read_to_string("../riftbound/cards/cards_unique.csv").unwrap();
    for (nom, extrait) in DEUX_TYPES {
        assert!(base.lines().any(|l| l.contains(nom) && l.contains(extrait)), "{nom} : « {extrait} » n'est pas dans la base");
    }
}

/// Rockfall Path, « Units can't be played here. » : bannie par Temporal Breach, l'unité ne peut pas être rejouée au même endroit et
/// reste bannie. Bug signalé par l'utilisateur le 2026-12-30 : elle revenait. Bone Skewer : l'unité choisie reste en main.
#[test]
fn rockfall_path_interdit_aussi_les_effets_qui_jouent_une_unite() {
    for rockfall in [true, false] {
        for a_moi in [true, false] {
            let (mut g, me, _) = partie(true);
            if rockfall {
                g.bfs[0].name = "Rockfall Path".into();
            }
            let p = if a_moi { me } else { 1 - me };
            let u = unite(&mut g, "Pakaa Cub", p, A);
            let c = en_main(&mut g, "Temporal Breach", me);
            let cible = tg(&g, &[u]);
            play_card(&mut g, me, c, "hand", map! { tg = cible, free = true }, false).unwrap();
            g.resolve_top().unwrap();
            assert_eq!(g.units(Some(p), Some(A)).len(), !rockfall as usize, "Rockfall {rockfall}, à moi {a_moi}");
            assert_eq!(g.p[p].banish.len(), rockfall as usize, "bannie : Rockfall {rockfall}, à moi {a_moi}");
        }
        let (mut g, me, _) = partie(true);
        if rockfall {
            g.bfs[0].name = "Rockfall Path".into();
        }
        g.p[1 - me].hand.clear();
        en_main(&mut g, "Pakaa Cub", 1 - me);
        let c = en_main(&mut g, "Bone Skewer", me);
        play_card(&mut g, me, c, "hand", map! { bf = 0usize, free = true }, false).unwrap();
        g.resolve_top().unwrap();
        assert_eq!(g.units(Some(1 - me), Some(A)).len(), !rockfall as usize, "Bone Skewer, Rockfall {rockfall}");
        assert_eq!(g.p[1 - me].hand.len(), rockfall as usize, "Bone Skewer, main, Rockfall {rockfall}");
    }
}

/// Un Repeat donné (The Academy, Temporal Portal) a ses propres choix (820.2) ; le joueur les fait aussi un objet à la fois.
/// Trouvé à la relecture du 2026-12-30 : la répétition était payée et ne faisait rien.
#[test]
fn les_choix_un_par_un_valent_aussi_pour_les_repetitions() {
    let deux = |d: &str, extra: Map| {
        let rep = extra.merged(&map! { demande = d, _key = "test", _e = 0, _reqs = Value::Tuple(vec![]) });
        let mut ch = extra.merged(&map! { demande = d, free = true });
        ch.set("reps", Value::Tuple(vec![rep.into()]));
        ch
    };
    let (mut g, me, _) = partie(true);
    let us: Vec<O> = (0..9).map(|_| unite(&mut g, "Pakaa Cub", me, Loc::Base)).collect();
    for &u in &us {
        g.set_exhausted(u, true);
    }
    let c = en_main(&mut g, "Acceleration Gate", me);
    play_card(&mut g, me, c, "hand", deux("gate", Map::new()), false).unwrap();
    g.resolve_top().unwrap();
    assert_eq!(us.iter().filter(|&&u| !g.exhausted(u)).count(), 8, "Acceleration Gate répétée : 4 + 4");

    let (mut g, me, _) = partie(true);
    for p in [me, me, me, 1 - me, 1 - me] {
        let o = g.new_obj("Pakaa Cub", p, false);
        g.o_mut(o).zone = Some(Zone::Trash);
        g.p[p].trash.push(o);
    }
    let avant = g.p[me].hand.len() + g.p[1 - me].hand.len();
    let c = en_main(&mut g, "Shadows of the Past", me);
    play_card(&mut g, me, c, "hand", deux("shadows", Map::new()), false).unwrap();
    g.resolve_top().unwrap();
    assert_eq!(g.p[me].hand.len() + g.p[1 - me].hand.len(), avant + 4, "Shadows of the Past répétée : 2 + 2");

    let (mut g, me, _) = partie(true);
    for _ in 0..7 {
        let o = g.new_obj("Pakaa Cub", 1 - me, false);
        g.o_mut(o).zone = Some(Zone::Trash);
        g.p[1 - me].trash.push(o);
    }
    let c = en_main(&mut g, "Disposal Order", me);
    play_card(&mut g, me, c, "hand", deux("disposal", map! { mode = "recycle" }), false).unwrap();
    g.resolve_top().unwrap();
    assert_eq!(g.p[1 - me].trash.len(), 1, "Disposal Order répétée : 3 + 3");
}

/// « You may make new choices for it » (Mystic Reversal, Rebuttal) redemande les objets un par un.
#[test]
fn les_nouveaux_choix_redemandent_les_objets() {
    let (mut g, me, _) = partie(true);
    let c = en_main(&mut g, "Acceleration Gate", 1 - me);
    let vide = map! { tg = Value::Tuple(vec![]), runes = Value::Tuple(vec![]), free = true };
    play_card(&mut g, 1 - me, c, "hand", vide, false).unwrap();
    let us: Vec<O> = (0..2).map(|_| unite(&mut g, "Pakaa Cub", me, Loc::Base)).collect();
    for &u in &us {
        g.set_exhausted(u, true);
    }
    let it = *g.chain.last().unwrap();
    g.it_mut(it).ctrl = me;
    riftbound::cards_helpers::remake_choices(&mut g, it, me).unwrap();
    g.resolve_top().unwrap();
    assert!(us.iter().all(|&u| !g.exhausted(u)), "les nouveaux choix redressent mes unités");
}
