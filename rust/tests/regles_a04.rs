//! Écarts entre le moteur et les cartes ou les règles trouvés par l'audit A-04 du 2026-12-30, un test par numéro (16 et 17 : lecture tranchée
//! par l'utilisateur le même jour). Numéros de règle : Core Rules du 2026-07-16.
//! Quand la réponse de l'adversaire n'est pas le sujet, le test change l'état à la main pendant que la capacité est sur la chaîne.
use std::sync::{Arc, Mutex};

use riftbound::actions::{attach, card_choices, play_card, total_cost};
use riftbound::game::{Agent, Counters, Decision, Game, Res, Zone, O};
use riftbound::map;
use riftbound::outils::exp_search::setup;
use riftbound::value::{Loc, Map, Value};

/// (question, options)
type Questions = Arc<Mutex<Vec<(String, Vec<Value>)>>>;

/// Note les questions ; répond `indices` (sorte, rang, plafonné à la dernière option), sinon la première option.
#[derive(Clone)]
struct Note {
    vues: Questions,
    indices: Arc<Mutex<Vec<(&'static str, usize)>>>,
    humain: bool,
}

impl Agent for Note {
    fn choose(&mut self, _g: &mut Game, _pid: usize, kind: &str, options: &[Value], _ctx: &Map) -> Res<usize> {
        self.vues.lock().unwrap().push((kind.to_string(), options.to_vec()));
        let i = self.indices.lock().unwrap().iter().find(|c| c.0 == kind).map_or(0, |c| c.1);
        Ok(i.min(options.len() - 1))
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

const A: Loc = Loc::Bf(0);
const B: Loc = Loc::Bf(1);

/// Partie à la phase principale du joueur du tour (`moi`), mains vides, plateau vide, battlefields sans capacité.
struct Table {
    g: Game,
    moi: usize,
    lui: usize,
    vues: Questions,
    indices: Arc<Mutex<Vec<(&'static str, usize)>>>,
}

impl Table {
    fn new(humain: bool) -> Table {
        let s = setup(71800000, "akali");
        let (vues, indices) = (Questions::default(), Arc::default());
        let n = Note { vues: vues.clone(), indices: Arc::clone(&indices), humain };
        let mut g = Game::new(
            &[s.decks[0].list(), s.decks[1].list()],
            vec![Box::new(n.clone()), Box::new(n)],
            Some(s.first),
            71800000,
            false,
            8,
            Arc::new(Counters::default()),
        );
        while g.advance(false).unwrap().kind != "main" {
            g.apply(&Value::Tuple(vec!["pass".into()]));
        }
        for b in &mut g.bfs {
            b.name = "Windswept Hillock".into(); // sans capacité déclenchée
        }
        for p in 0..2 {
            g.p[p].hand.clear();
            g.p[p].pool_e = 20;
            g.p[p].pool_p.add("A", 10);
        }
        vues.lock().unwrap().clear();
        let moi = g.tp;
        let mut t = Table { g, moi, lui: 1 - moi, vues, indices };
        for p in 0..2 {
            t.legende("Garen, Might of Demacia", p); // rien sans quatre unités
        }
        t
    }

    fn legende(&mut self, nom: &str, pid: usize) {
        let l = self.g.new_obj(nom, pid, false);
        self.g.o_mut(l).zone = Some(Zone::Legend);
        self.g.p[pid].legend = l;
    }

    fn repond(&self, kind: &'static str, i: usize) {
        self.indices.lock().unwrap().push((kind, i));
    }

    /// une unité prête (ou un équipement) ; à un battlefield, son camp le contrôle
    fn pose(&mut self, nom: &str, pid: usize, loc: Loc) -> O {
        let o = self.g.new_obj(nom, pid, false);
        if let Loc::Bf(i) = loc {
            self.g.bfs[i].ctrl = Some(pid);
        }
        self.g.enter_board(o, pid, loc, true)
    }

    fn equipe(&mut self, nom: &str, u: O) -> O {
        let (pid, loc) = (self.g.o(u).ctrl, self.g.o(u).loc.unwrap());
        let x = self.pose(nom, pid, loc);
        attach(&mut self.g, x, u).unwrap();
        x
    }

    fn en_main(&mut self, nom: &str, pid: usize) -> O {
        let o = self.g.new_obj(nom, pid, false);
        self.g.o_mut(o).zone = Some(Zone::Hand);
        self.g.p[pid].hand.push(o);
        o
    }

    fn en_defausse(&mut self, nom: &str, pid: usize) -> O {
        let o = self.g.new_obj(nom, pid, false);
        self.g.o_mut(o).zone = Some(Zone::Trash);
        self.g.p[pid].trash.push(o);
        o
    }

    /// cachée au tour d'avant
    fn cachee(&mut self, nom: &str, pid: usize, bf: usize) -> O {
        let o = self.g.new_obj(nom, pid, false);
        let t = self.g.turn_no - 1;
        let ob = self.g.o_mut(o);
        ob.zone = Some(Zone::Facedown);
        ob.hidden_turn = Some(t);
        ob.hidden_bf = Some(Loc::Bf(bf));
        self.g.bfs[bf].facedowns.push(o);
        o
    }

    /// dessus du deck de `pid` : cinq fois la même carte
    fn dessus(&mut self, nom: &str, pid: usize) {
        for _ in 0..5 {
            let o = self.g.new_obj(nom, pid, false);
            self.g.o_mut(o).zone = Some(Zone::Deck);
            self.g.p[pid].deck.insert(0, o);
        }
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

    fn uid(&self, o: O) -> Value {
        self.g.o(o).uid.into()
    }

    fn vise(&mut self, pid: usize, carte: O, cibles: &[O]) {
        let us: Vec<Value> = cibles.iter().map(|&o| self.uid(o)).collect();
        self.joue(pid, carte, |c| c.g("tg").list() == us);
    }

    fn passe(&mut self, pid: usize) {
        assert_eq!(self.decision().1, pid, "ce n'est pas à lui de passer");
        self.g.apply(&Value::Tuple(vec!["pass".into()]));
    }

    /// déplacement normal (épuise les unités)
    fn attaque(&mut self, u: O, loc: Loc) {
        assert_eq!(self.decision(), ("main", self.moi));
        let u = self.uid(u);
        self.g.apply(&Value::Tuple(vec!["move".into(), Value::Tuple(vec![u]), loc.into()]));
    }

    /// met les déclenchements sur la chaîne
    fn declenche(&mut self) {
        self.g.flush_triggers().unwrap();
    }

    /// résout toute la chaîne, sans réponse
    fn resout(&mut self) {
        self.declenche();
        while !self.g.chain.is_empty() {
            self.g.resolve_top().unwrap();
            self.declenche();
        }
    }

    /// joue `nom` depuis la main par un effet, sans payer ; ses déclenchements restent sur la chaîne
    fn arrive(&mut self, nom: &str, loc: Loc, ex: Map) -> O {
        let c = self.en_main(nom, self.moi);
        let ch = map! { free = true, loc = loc }.merged(&ex);
        play_card(&mut self.g, self.moi, c, "hand", ch, true).unwrap();
        self.declenche();
        c
    }

    fn retire(&mut self, o: O) {
        self.g.to_zone(o, "hand", false, None).unwrap();
    }

    fn chaine(&self) -> Vec<String> {
        self.g.chain.iter().map(|&t| self.g.it(t).name.clone()).collect()
    }

    /// cibles du dernier item de la chaîne
    fn cibles(&self) -> Vec<O> {
        let it = *self.g.chain.last().expect("chaîne vide");
        self.g.it(it).targets.iter().filter_map(|t| self.g.obj(t.0?)).collect()
    }

    fn questions(&self, kind: &str) -> Vec<Vec<Value>> {
        self.vues.lock().unwrap().iter().filter(|q| q.0 == kind).map(|q| q.1.clone()).collect()
    }

    fn vit(&self, o: O) -> bool {
        self.g.board.contains(&o)
    }

    fn compte(&self, nom: &str, pid: usize) -> usize {
        self.g.board.iter().filter(|&&o| self.g.cname(o) == nom && self.g.o(o).ctrl == pid).count()
    }

    fn choix(&mut self, carte: O, src: &str) -> Vec<Map> {
        card_choices(&mut self.g, self.moi, carte, src, false, false, true).unwrap()
    }
}

// ------------------------------------------------------------------ 1
/// 766 (son exemple cite cette phrase) : « Ignore [Deflect] while paying this spell's cost. »
#[test]
fn n01_decree_of_insight_ignore_deflect() {
    let mut t = Table::new(true);
    let (moi, lui) = (t.moi, t.lui);
    let yi = t.pose("Master Yi, Tempered", lui, A);
    t.g.p[lui].xp = 6;
    assert_eq!(t.g.kw_value(yi, "Deflect").unwrap(), 1);
    t.g.p[moi].runes.clear();
    t.g.p[moi].pool_p = Default::default();
    t.g.p[moi].pool_e = 1; // juste le coût du sort
    let c = t.en_main("Decree of Insight", moi);
    let m = t.g.might(yi).unwrap();
    t.vise(moi, c, &[yi]);
    t.resout();
    assert_eq!(t.g.might(yi).unwrap(), m - 5);
}

// ------------------------------------------------------------------ 2
/// 383.2.a.1 : le « if » qui suit la condition en fait partie ; il ne se relit pas à la résolution. Joué par les coups du moteur.
#[test]
fn n02_khazix_garde_son_effet_quand_le_defenseur_part() {
    let mut t = Table::new(true);
    let (moi, lui) = (t.moi, t.lui);
    let seule = t.pose("Shipyard Skulker", lui, A);
    let kha = t.pose("Kha'Zix, Mutating Horror", moi, Loc::Base);
    let retreat = t.en_main("Retreat", lui);
    let (m, xp) = (t.g.might(kha).unwrap(), t.g.p[moi].xp);
    t.attaque(kha, A);
    assert_eq!(t.decision(), ("priority", moi));
    t.passe(moi);
    t.vise(lui, retreat, &[seule]);
    while matches!(t.decision(), ("priority", _)) {
        t.g.apply(&Value::Tuple(vec!["pass".into()]));
    }
    assert!(!t.vit(seule));
    assert_eq!((t.g.might(kha).unwrap(), t.g.p[moi].xp), (m + 2, xp + 2));
}

/// Kha'Zix parti : le +2 est impossible, les 2 XP se gagnent quand même (359.3.e.11).
#[test]
fn n02_khazix_parti_gagne_quand_meme_l_xp() {
    let mut t = Table::new(true);
    let (moi, lui) = (t.moi, t.lui);
    t.pose("Shipyard Skulker", lui, A);
    let kha = t.pose("Kha'Zix, Mutating Horror", moi, Loc::Base);
    t.attaque(kha, A);
    assert_eq!(t.decision(), ("priority", moi));
    t.retire(kha);
    t.resout();
    assert_eq!(t.g.p[moi].xp, 2);
}

/// Les mêmes effets « When you play me, if... » : la condition disparaît pendant que la capacité est sur la chaîne.
#[test]
fn n02_patched_porobot() {
    let mut t = Table::new(true);
    let moi = t.moi;
    let or: Vec<O> = (0..3).map(|_| t.pose("Garbage Grabber", moi, Loc::Base)).collect();
    t.arrive("Patched Porobot", Loc::Base, Map::new());
    t.retire(or[0]);
    let n = t.g.p[moi].hand.len();
    t.resout();
    assert_eq!(t.g.p[moi].hand.len(), n + 1, "Patched Porobot");
}

/// Sans Patched Porobot sur la table : il est aussi un équipement, il tiendrait la condition.
#[test]
fn n02_dropboarder() {
    let mut t = Table::new(true);
    let moi = t.moi;
    let or = [t.pose("Garbage Grabber", moi, Loc::Base), t.pose("Garbage Grabber", moi, Loc::Base)];
    let drop = t.arrive("Dropboarder", Loc::Base, Map::new());
    t.retire(or[1]);
    assert!(t.g.exhausted(drop));
    t.resout();
    assert!(!t.g.exhausted(drop), "Dropboarder");
}

#[test]
fn n02_poro_herder() {
    let mut t = Table::new(true);
    let moi = t.moi;
    let poro = t.pose("Affectionate Poro", moi, Loc::Base);
    let herder = t.arrive("Poro Herder", Loc::Base, Map::new());
    t.retire(poro);
    let n = t.g.p[moi].hand.len();
    t.resout();
    assert_eq!((t.g.p[moi].hand.len(), t.g.o(herder).buff), (n + 1, 1), "Poro Herder");
}

#[test]
fn n02_affectionate_poro_blesse_en_reponse_pioche() {
    let mut t = Table::new(true);
    let moi = t.moi;
    let poro = t.pose("Affectionate Poro", moi, Loc::Base);
    t.g.emit("combat_end", map! { members = vec![poro] }).unwrap();
    t.declenche();
    t.g.deal(Some(poro), 1, "spell", Some(1 - moi), None).unwrap();
    let n = t.g.p[moi].hand.len();
    t.resout();
    assert_eq!(t.g.p[moi].hand.len(), n + 1);
}

/// « When I hold, if there is exactly one other unit you control here » : l'autre unité, ou Shen lui-même, part en réponse.
#[test]
fn n02_shen() {
    let (scourge, leader) = (("Shen, Scourge of Shadows", 0), ("Shen, Leader of the Kinkou Order", 1));
    for ((nom, points), shen_part) in [(scourge, false), (scourge, true), (leader, false), (leader, true)] {
        let mut t = Table::new(true);
        let moi = t.moi;
        let shen = t.pose(nom, moi, A);
        let autre = t.pose("Shipyard Skulker", moi, A);
        t.g.hold(moi, 0).unwrap();
        t.declenche();
        t.retire(if shen_part { shen } else { autre });
        let (n, p) = (t.g.p[moi].hand.len(), t.g.p[moi].points);
        t.resout();
        assert_eq!((t.g.p[moi].hand.len() - n, t.g.p[moi].points - p), (1 - points as usize, points), "{nom}");
    }
}

#[test]
fn n02_grand_plaza_gagne_meme_si_une_unite_part() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.g.bfs[0].name = "The Grand Plaza".into();
    let us: Vec<O> = (0..7).map(|_| t.pose("Shipyard Skulker", moi, A)).collect();
    t.g.hold(moi, 0).unwrap();
    t.declenche();
    t.retire(us[0]);
    assert!(t.g.resolve_top().is_err(), "la partie est gagnée");
    assert_eq!(t.g.winner, Some(moi as i64));
}

/// « if you control 4 or fewer runes » : une cinquième rune arrive en réponse.
#[test]
fn n02_quatre_runes_ou_moins() {
    for nom in ["Eclipse Dragon", "Renekton, Rage Fueled", "Protective Sands"] {
        let mut t = Table::new(true);
        let (moi, lui) = (t.moi, t.lui);
        t.g.p[moi].runes.truncate(4);
        let ennemi = t.pose("Mountain Drake", lui, A);
        if nom == "Protective Sands" {
            t.g.bfs[1].name = nom.into();
            t.pose("Shipyard Skulker", moi, B);
            t.g.conquer(moi, 1).unwrap();
        } else {
            let u = t.pose(nom, moi, Loc::Base);
            t.attaque(u, A);
            assert_eq!(t.decision(), ("priority", moi));
        }
        t.declenche();
        assert_eq!(t.chaine(), [nom]);
        t.g.channel(moi, 5, true).unwrap();
        assert!(t.g.p[moi].runes.len() > 4);
        let n = t.g.p[moi].hand.len();
        t.resout();
        if nom == "Renekton, Rage Fueled" {
            assert_eq!(t.g.o(ennemi).damage, 2, "{nom}");
        } else {
            assert_eq!(t.g.p[moi].hand.len(), n + 1, "{nom}");
        }
    }
}

/// Evelynn : la carte face cachée se compte quand elle tient le battlefield, pas après.
#[test]
fn n02_evelynn_in_control() {
    for avant in [true, false] {
        let mut t = Table::new(true);
        let moi = t.moi;
        t.pose("Evelynn, In Control", moi, A);
        let c = if avant { Some(t.cachee("Teemo, Scout", moi, 0)) } else { None };
        t.g.hold(moi, 0).unwrap();
        t.declenche();
        match c {
            Some(c) => t.retire(c),
            None => {
                t.cachee("Teemo, Scout", moi, 0);
            }
        }
        let p = t.g.p[moi].points;
        t.resout();
        assert_eq!(t.g.p[moi].points - p, avant as i64, "carte cachée avant : {avant}");
    }
}

/// « When you hold here, if your Rune Deck is empty » : lu au Hold, dans les deux sens.
#[test]
fn n02_cosmic_vista() {
    for vide_au_hold in [true, false] {
        let mut t = Table::new(true);
        let moi = t.moi;
        t.g.bfs[0].name = "Cosmic Vista".into();
        t.pose("Shipyard Skulker", moi, A);
        let runes = std::mem::take(&mut t.g.p[moi].rune_deck);
        assert!(!runes.is_empty());
        if !vide_au_hold {
            t.g.p[moi].rune_deck = runes.clone();
        }
        t.g.hold(moi, 0).unwrap();
        t.declenche();
        // l'inverse en réponse
        t.g.p[moi].rune_deck = if vide_au_hold { runes } else { vec![] };
        let p = t.g.p[moi].points;
        t.resout();
        assert_eq!(t.g.p[moi].points - p, vide_au_hold as i64, "Rune Deck vide au Hold : {vide_au_hold}");
    }
}

// ------------------------------------------------------------------ 3
/// 187.9 : le Baron Pit est un battlefield.
#[test]
fn n03_bedeviling_stranger_peut_choisir_le_baron_pit() {
    let mut t = Table::new(true);
    let lui = t.lui;
    let i = t.g.add_battlefield("Baron Pit").unwrap();
    let us: Vec<O> = (0..4).map(|_| t.pose("Shipyard Skulker", lui, Loc::Bf(i))).collect();
    t.arrive("Bedeviling Stranger", Loc::Base, Map::new());
    let q = t.questions("stranger_bf");
    assert_eq!(q[0], [i, 0, 1].map(|b| Value::Loc(Loc::Bf(b))), "le plus peuplé d'abord");
    t.resout();
    assert_eq!(us.iter().filter(|&&u| t.vit(u)).count(), 3);
}

// ------------------------------------------------------------------ 4
/// 315.2.b, 315.3 : les effets de Hold se résolvent dans la Beginning Phase.
#[test]
fn n04_leblanc_fragmented_pioche_deux_pendant_les_effets_de_hold() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.g.bfs[0].name = "Grove of the God-Willow".into();
    let lb = t.pose("LeBlanc, Fragmented", moi, A);
    let autre = t.pose("Shipyard Skulker", moi, A);
    let grip = t.en_main("Deathgrip", moi);
    t.g.stage = "scoring";
    assert_eq!(t.decision(), ("priority", moi));
    assert_eq!(t.chaine(), ["Grove of the God-Willow"]);
    t.vise(moi, grip, &[lb, autre]);
    t.passe(moi);
    t.passe(1 - moi);
    t.decision();
    assert!(!t.vit(lb));
    let n = t.g.p[moi].hand.len();
    assert_eq!(t.chaine().len(), 2, "Grove et le Deathknell : {:?}", t.chaine());
    t.g.resolve_top().unwrap();
    assert_eq!(t.g.p[moi].hand.len(), n + 2);
}

// ------------------------------------------------------------------ 5
/// 359.3.f.2 et 359.3.e.12 : « If I'm [Empowered] » se lit à l'exécution ; partie, elle n'est plus rien.
#[test]
fn n05_akali_deadly_weapon_relit_empowered() {
    for (cas, degats) in [("reste", 2), ("partie", 1), ("désempuissantée", 1)] {
        let mut t = Table::new(true);
        let (moi, lui) = (t.moi, t.lui);
        let drake = t.pose("Mountain Drake", lui, A);
        let akali = t.pose("Akali, Deadly Weapon", moi, Loc::Base);
        t.g.empower(Some(akali), None).unwrap();
        t.attaque(akali, A);
        assert_eq!(t.decision(), ("priority", moi));
        assert_eq!(t.cibles(), [drake]);
        match cas {
            "partie" => t.retire(akali),
            "désempuissantée" => {
                t.g.disempower(Some(akali));
            }
            _ => {}
        }
        t.g.resolve_top().unwrap();
        assert_eq!(t.g.o(drake).damage, degats, "{cas}");
    }
}

// ------------------------------------------------------------------ 6
/// 811.1.b : seul le coût de base est ignoré ; 356.1.b.3 : [Accelerate] reste possible.
#[test]
fn n06_accelerate_pour_une_unite_jouee_face_cachee() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.pose("Rek'Sai, Breacher", moi, A);
    let marai = t.cachee("Mischievous Marai", moi, 0);
    let ch = t.choix(marai, "facedown");
    assert_eq!(ch.iter().map(|c| c.g("acc").truthy()).collect::<Vec<_>>(), [false, true]);
    assert_eq!(total_cost(&mut t.g, moi, marai, &ch[0], "facedown").unwrap(), (0, vec![]));
    let (e, r) = total_cost(&mut t.g, moi, marai, &ch[1], "facedown").unwrap();
    assert_eq!((e, r), (1, vec![["Fury".to_string()].into()]));
    t.joue(moi, marai, |c| c.g("acc").truthy());
    assert!(t.vit(marai) && !t.g.exhausted(marai));
    // sans Rek'Sai, rien de plus
    let mut t = Table::new(true);
    t.pose("Shipyard Skulker", moi, A);
    let marai = t.cachee("Mischievous Marai", moi, 0);
    assert_eq!(t.choix(marai, "facedown").len(), 1);
}

// ------------------------------------------------------------------ 7
/// 718.3 : le texte d'effet s'ajoute à l'unité, donc « I » et « you » sont l'unité et son contrôleur ; 824.1.c.1 pour [Level].
#[test]
fn n07_le_texte_de_l_equipement_suit_le_controleur_de_l_unite() {
    let mut t = Table::new(true);
    let (moi, lui) = (t.moi, t.lui);
    let u = t.pose("Shipyard Skulker", lui, A);
    t.equipe("Soul Sword", u);
    t.g.p[moi].xp = 3;
    let m = t.g.might(u).unwrap();
    let possession = t.en_main("Possession", moi);
    t.vise(moi, possession, &[u]);
    t.resout();
    assert_eq!(t.g.o(u).ctrl, moi);
    assert_eq!(t.g.might(u).unwrap(), m + 1, "Soul Sword");

    let mut t = Table::new(true);
    let u = t.pose("Shipyard Skulker", lui, A);
    t.equipe("Hand Hammer", u);
    t.g.o_mut(u).ctrl = moi;
    let m = t.g.might(u).unwrap();
    t.pose("Shipyard Skulker", moi, A);
    assert_eq!(t.g.might(u).unwrap(), m + 2, "Hand Hammer");

    let mut t = Table::new(true);
    t.g.bfs[0].name = "Grove of the God-Willow".into(); // Windswept Hillock donne [Ganking]
    let u = t.pose("Mountain Drake", lui, A);
    t.equipe("Shurelya's Requiem", u);
    t.g.o_mut(u).ctrl = moi;
    let (amie, ennemie) = (t.pose("Mountain Drake", moi, A), t.pose("Mountain Drake", lui, A));
    assert!(t.g.has_kw(u, "Ganking").unwrap() && t.g.has_kw(amie, "Ganking").unwrap(), "Shurelya's Requiem");
    assert!(!t.g.has_kw(ennemie, "Ganking").unwrap());
}

// ------------------------------------------------------------------ 8
/// 737, 738 : après les tours supplémentaires, la file reprend où elle en était.
#[test]
fn n08_un_tour_supplementaire_ne_mange_pas_le_tour_normal() {
    // qui joue Time Warp pendant le tour de `moi` -> joueurs des tours suivants (0 : moi, 1 : l'autre)
    for (warps, suite) in [(vec![1], [1, 1, 0, 1]), (vec![0], [0, 1, 0, 1]), (vec![1, 0], [0, 1, 1, 0]), (vec![0, 1], [1, 0, 1, 0])] {
        let mut t = Table::new(true);
        let (moi, lui) = (t.moi, t.lui);
        for &w in &warps {
            let p = [moi, lui][w];
            let c = t.en_main("Time Warp", p);
            play_card(&mut t.g, p, c, "hand", map! { free = true }, true).unwrap();
            t.resout();
        }
        let mut vus = vec![];
        for _ in 0..suite.len() {
            t.decision();
            t.g.apply(&Value::Tuple(vec!["end".into()]));
            t.g = { // une copie (recherche de l'IA) garde la file
                let ag = t.g.agents.clone();
                let mut g = t.g.clone_game();
                g.agents = ag;
                g
            };
            while t.decision().0 != "main" {
                t.g.apply(&Value::Tuple(vec!["pass".into()]));
            }
            vus.push((t.g.tp != moi) as usize);
        }
        assert_eq!(vus, suite, "Time Warp joué par {warps:?}");
    }
}

// ------------------------------------------------------------------ 9
/// `moi` joue Promising Future ; le dessus de son deck : cinq fois `nom`. L'adversaire n'a rien à jouer.
fn promising(t: &mut Table, nom: &str) {
    let (moi, lui) = (t.moi, t.lui);
    t.g.p[lui].deck.clear();
    t.dessus(nom, moi);
    let c = t.en_main("Promising Future", moi);
    play_card(&mut t.g, moi, c, "hand", map! { free = true }, true).unwrap();
    t.g.resolve_top().unwrap();
}

/// 356.2.a : un coût additionnel obligatoire se paie, sinon la carte ne se joue pas.
#[test]
fn n09_promising_future_paie_les_couts_additionnels() {
    for nom in ["Cruel Patron", "Ekko, Ingenious", "Stalking Wolf"] {
        let mut t = Table::new(true);
        let moi = t.moi;
        promising(&mut t, nom);
        assert_eq!(t.compte(nom, moi), 0, "{nom} sans rien à payer");

        let mut t = Table::new(true);
        let moi = t.moi;
        let chien = t.pose("Trusty Ramhound", moi, Loc::Base);
        promising(&mut t, nom);
        assert_eq!((t.compte(nom, moi), t.vit(chien)), (1, false), "{nom}");
    }
}

/// 356.1.b.3 : les coûts additionnels facultatifs restent possibles, et leur énergie se paie.
#[test]
fn n09_promising_future_offre_accelerate_et_repeat() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.repond("promising_play", 1);
    let e = t.g.p[moi].pool_e;
    promising(&mut t, "Legion Rearguard");
    let q = t.questions("promising_play");
    assert_eq!(q[0].iter().map(|c| c.map().g("acc").truthy()).collect::<Vec<_>>(), [false, true]);
    let r = *t.g.board.iter().find(|&&o| t.g.cname(o) == "Legion Rearguard").unwrap();
    assert!(!t.g.exhausted(r));
    assert_eq!(t.g.p[moi].pool_e, e - 1);

    let mut t = Table::new(true);
    t.repond("promising_play", 1);
    let e = t.g.p[moi].pool_e;
    promising(&mut t, "Downstage Dramatics");
    let n = t.g.p[moi].hand.len();
    t.resout();
    assert_eq!((t.g.p[moi].hand.len() - n, t.g.p[moi].pool_e), (2, e - 2));

    // sans de quoi payer l'énergie d'[Accelerate] : pas proposé
    let mut t = Table::new(true);
    t.g.p[moi].runes.clear();
    t.g.p[moi].pool_e = 0;
    promising(&mut t, "Legion Rearguard");
    assert!(t.questions("promising_play").iter().flatten().all(|c| !c.map().g("acc").truthy()));
    assert_eq!(t.compte("Legion Rearguard", moi), 1);
}

// ------------------------------------------------------------------ 10
/// « Then ready two of them. » : lesquels, c'est un choix.
#[test]
fn n10_arise_demande_quels_jetons_redresser() {
    for (humain, n) in [(true, 3), (true, 2), (false, 3)] {
        let mut t = Table::new(humain);
        let moi = t.moi;
        for _ in 0..n {
            t.pose("Soul Sword", moi, Loc::Base);
        }
        t.repond("ready_target", 9); // le dernier
        let c = t.en_main("Arise!", moi);
        play_card(&mut t.g, moi, c, "hand", map! { free = true }, true).unwrap();
        t.resout();
        let pretes: Vec<bool> =
            t.g.board.iter().filter(|&&o| t.g.cname(o) == "Sand Soldier").map(|&o| !t.g.exhausted(o)).collect();
        let q: Vec<usize> = t.questions("ready_target").iter().map(|o| o.len()).collect();
        if humain && n == 3 {
            assert_eq!((q, pretes), (vec![3, 2], vec![false, true, true]));
        } else {
            assert!(q.is_empty(), "pas de question inutile");
            assert_eq!(pretes, (0..n).map(|i| i < 2).collect::<Vec<_>>());
        }
    }
}

// ------------------------------------------------------------------ 11
/// 383.4.g, 719.1 : le texte d'un équipement attaché, et celui que copie Svellsongur, sont des effets de l'unité.
#[test]
fn n11_reckoner_s_arena_active_les_effets_des_equipements() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.g.bfs[0].name = "Reckoner's Arena".into();
    let u = t.pose("Shipyard Skulker", moi, A);
    t.equipe("Cull", u);
    t.g.hold(moi, 0).unwrap();
    t.resout();
    assert_eq!(t.compte("Gold", moi), 1);

    let mut t = Table::new(true);
    t.g.bfs[0].name = "Reckoner's Arena".into();
    let u = t.pose("Red Brambleback", moi, A);
    t.equipe("Svellsongur", u);
    t.g.hold(moi, 0).unwrap();
    t.declenche();
    t.g.resolve_top().unwrap();
    t.declenche();
    assert_eq!(t.chaine(), ["Red Brambleback", "Red Brambleback"]);
}

// ------------------------------------------------------------------ 12
/// Les cibles d'une répétition et l'unité déplacée par Shuriken Flip sont choisies par le sort (355.10).
#[test]
fn n12_cout_reduit_par_toutes_les_unites_choisies() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.g.bfs[0].name = "Sandswept Tomb".into();
    let ici = t.pose("Shipyard Skulker", moi, A);
    let loin = t.pose("Shipyard Skulker", moi, B);
    let flip = t.en_main("Shuriken Flip", moi);
    let (ui, ul) = (t.uid(ici), t.uid(loin));
    let vide = Value::Tuple(vec![]);
    let mut cout = |ch: Map| total_cost(&mut t.g, moi, flip, &ch, "hand").unwrap().1.len();
    assert_eq!(cout(map! { tg = vide.clone(), mover = ul.clone(), dest = Loc::Base }), 1);
    assert_eq!(cout(map! { tg = vide.clone(), mover = ui.clone(), dest = Loc::Base }), 0, "unité déplacée");
    assert_eq!(cout(map! { tg = Value::Tuple(vec![ul.clone()]), tg2 = Value::Tuple(vec![ui.clone()]) }), 0, "[Repeat] imprimé");
    let rep = map! { tg = Value::Tuple(vec![ui.clone()]), _e = 0, _reqs = Value::Tuple(vec![]) };
    assert_eq!(cout(map! { tg = Value::Tuple(vec![ul.clone()]), reps = Value::Tuple(vec![rep.into()]) }), 0, "[Repeat] donné");

    // même oubli pour Irelia, Graceful : 1 énergie ou 1 rune de moins
    let mut t = Table::new(true);
    let irelia = t.pose("Irelia, Graceful", moi, A);
    let flip = t.en_main("Shuriken Flip", moi);
    let ch = map! { tg = Value::Tuple(vec![]), mover = t.uid(irelia), dest = Loc::Base };
    let (e, r) = total_cost(&mut t.g, moi, flip, &ch, "hand").unwrap();
    assert_eq!(e + r.len() as i64, 1);
}

/// Ce coût a changé avec les règles 2 : le rejeu d'une vieille partie s'arrête si Irelia, Graceful est déplacée par le sort ou par une répétition.
#[test]
fn n12_irelia_deplacee_arrete_le_rejeu_d_une_vieille_partie() {
    let ecart = |par_le_sort: bool, par_la_repetition: bool| {
        let mut t = Table::new(true);
        let moi = t.moi;
        t.g.vieille = true;
        let irelia = t.pose("Irelia, Graceful", moi, A);
        let autre = t.pose("Shipyard Skulker", moi, A);
        let flip = t.en_main("Shuriken Flip", moi);
        let depl = |oui: bool| {
            let u = if oui { irelia } else { autre };
            map! { tg = Value::Tuple(vec![]), mover = t.g.o(u).uid, mover_oid = t.g.o(u).oid, dest = Loc::Base }
        };
        let rep = depl(par_la_repetition).merged(&map! { _e = 0, _reqs = Value::Tuple(vec![]) });
        let ch = depl(par_le_sort).merged(&map! { reps = Value::Tuple(vec![rep.into()]) });
        play_card(&mut t.g, moi, flip, "hand", ch, false).unwrap();
        t.g.ecart
    };
    assert_eq!(ecart(false, false), None);
    assert_eq!(ecart(true, false), Some("coût du sort"));
    assert_eq!(ecart(false, true), Some("coût du sort"), "répétition");
}

// ------------------------------------------------------------------ 13
// 355.5, 402.2 : la cible se choisit à la mise sur la chaîne. Partie en réponse, rien d'autre n'est touché.
/// La choisir déclenche Irelia, Blade Dancer (« When you choose a friendly unit »).
#[test]
fn n13_vanguard_helm() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.legende("Irelia, Blade Dancer", moi);
    t.pose("Vanguard Helm", moi, Loc::Base);
    let (morte, autre) = (t.pose("Shipyard Skulker", moi, A), t.pose("Shipyard Skulker", moi, A));
    t.g.o_mut(morte).buff = 1;
    t.g.set_exhausted(autre, true);
    t.g.kill(&[morte], None, false).unwrap();
    t.declenche();
    assert_eq!((t.chaine(), t.cibles()), (vec!["Vanguard Helm".into()], vec![autre]));
    t.declenche();
    assert_eq!(t.chaine(), ["Vanguard Helm", "Irelia, Blade Dancer"]);
    t.resout();
    assert_eq!((t.g.o(autre).buff, t.g.exhausted(autre)), (1, false));
}

#[test]
fn n13_red_brambleback() {
    let mut t = Table::new(true);
    let moi = t.moi;
    let bramble = t.pose("Red Brambleback", moi, A);
    let autre = t.pose("Shipyard Skulker", moi, B);
    t.repond("brambleback_buff", 1); // l'autre unité, pas lui-même
    t.g.conquer(moi, 0).unwrap();
    t.declenche();
    assert_eq!(t.cibles(), [autre]);
    t.retire(autre);
    t.resout();
    assert_eq!(t.g.o(bramble).buff, 0);
}

#[test]
fn n13_mask_mother() {
    let mut t = Table::new(true);
    let moi = t.moi;
    let (a, b) = (t.pose("Shipyard Skulker", moi, A), t.pose("Shipyard Skulker", moi, B));
    let masque = t.en_main("Mask Mother", moi);
    t.g.discard(moi, masque).unwrap();
    t.declenche();
    let cible = t.cibles();
    assert_eq!(cible.len(), 1);
    t.retire(cible[0]);
    t.resout();
    let reste = if cible[0] == a { b } else { a };
    assert_eq!(t.g.might(reste).unwrap(), 3);
}

/// Un équipement ennemi, jamais une unité ni un équipement allié (355.9.b).
#[test]
fn n13_akshan() {
    let mut t = Table::new(true);
    let (moi, lui) = (t.moi, t.lui);
    let (x, y) = (t.pose("Soul Sword", lui, Loc::Base), t.pose("Hand Hammer", lui, Loc::Base));
    t.pose("Soul Sword", moi, Loc::Base);
    t.pose("Shipyard Skulker", lui, A);
    let akshan = t.arrive("Akshan, Mischievous", Loc::Base, map! { akshan = true });
    assert_eq!(t.questions("akshan_gear"), [vec![Value::Obj(y), Value::Obj(x)]]);
    assert_eq!(t.cibles(), [y]);
    t.resout();
    assert_eq!((t.g.o(y).ctrl, t.g.o(y).attached_to), (moi, Some(t.g.o(akshan).uid)));
}

// ------------------------------------------------------------------ 14
/// 355.10.a : la carte de la défausse est une cible, choisie à l'étape 2 ; l'unité meurt à l'étape 4 (357).
#[test]
fn n14_heedless_resurrection_choisit_avant_de_tuer() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.g.p[moi].trash.clear();
    let u = t.pose("Shipyard Skulker", moi, Loc::Base); // coûte 3
    let c = t.en_main("Heedless Resurrection", moi);
    assert!(t.choix(c, "hand").is_empty(), "défausse vide : injouable");
    let cher = t.en_defausse("Mountain Drake", moi);
    assert!(t.choix(c, "hand").is_empty(), "trop cher : injouable");
    let petit = t.en_defausse("Legion Rearguard", moi);
    let ch = t.choix(c, "hand");
    assert_eq!(ch.len(), 1);
    t.joue(moi, c, |_| true);
    assert!(t.g.p[moi].trash.contains(&u) && !t.vit(petit));
    t.resout();
    assert!(t.vit(petit) && t.g.p[moi].trash.contains(&u) && t.g.p[moi].trash.contains(&cher));
}

/// 752 : après Mystic Reversal, « your trash » est celle du nouveau contrôleur, et le coût celui de l'unité déjà tuée.
#[test]
fn n14_heedless_resurrection_volee_par_mystic_reversal() {
    let mut t = Table::new(true);
    let (moi, lui) = (t.moi, t.lui);
    t.pose("Shipyard Skulker", moi, Loc::Base);
    t.en_defausse("Legion Rearguard", moi);
    let (petit, _cher) = (t.en_defausse("Legion Rearguard", lui), t.en_defausse("Mountain Drake", lui));
    t.pose("Mountain Drake", lui, Loc::Base);
    let c = t.en_main("Heedless Resurrection", moi);
    let vol = t.en_main("Mystic Reversal", lui);
    t.joue(moi, c, |_| true);
    t.passe(moi);
    t.joue(lui, vol, |_| true);
    t.resout();
    let q = t.questions("new_choices");
    assert_eq!(q[0].len(), 2, "sa carte, ou garder les choix : {q:?}");
    assert!(t.vit(petit) && t.g.o(petit).ctrl == lui);
    assert_eq!(t.compte("Legion Rearguard", moi), 0);
}

// ------------------------------------------------------------------ 15
/// « The next unit you play this turn (even from face down) can be played to any battlefield. »
#[test]
fn n15_last_caress_vaut_pour_une_unite_face_cachee() {
    let mut t = Table::new(true);
    let moi = t.moi;
    t.pose("Shipyard Skulker", moi, A);
    let teemo = t.cachee("Teemo, Scout", moi, 0);
    let lieux = |t: &mut Table| t.choix(teemo, "facedown").iter().map(|c| c.g("loc").loc()).collect::<Vec<_>>();
    assert_eq!(lieux(&mut t), [A]);
    let caress = t.en_main("Last Caress", moi);
    t.joue(moi, caress, |_| true);
    t.resout();
    assert_eq!(lieux(&mut t), [A, B]);
    t.joue(moi, teemo, |c| c.g("loc") == Value::Loc(B));
    t.resout();
    assert_eq!((t.g.o(teemo).loc, t.g.o(teemo).buff), (Some(B), 1));
}

// ------------------------------------------------------------------ 16
/// 402.4 et 355.8 : sans choix légal pour une cible obligatoire, la capacité est retirée, aucune de ses instructions ne se fait.
#[test]
fn n16_janna_sans_ennemi_ici_ne_soigne_pas() {
    for ennemi_ici in [false, true] {
        let mut t = Table::new(true);
        let (moi, lui) = (t.moi, t.lui);
        let blessee = t.pose("Mountain Drake", moi, A);
        t.g.o_mut(blessee).damage = 3;
        let e = t.pose("Shipyard Skulker", lui, if ennemi_ici { A } else { Loc::Base });
        t.g.bfs[0].ctrl = Some(moi);
        t.arrive("Janna, Savior", A, Map::new());
        t.resout();
        assert_eq!(t.g.o(blessee).damage, if ennemi_ici { 0 } else { 3 });
        assert_eq!(t.g.o(e).loc, Some(Loc::Base));
    }
}

#[test]
fn n16_elnuk_herd_sans_autre_alliee_n_est_pas_recyclee() {
    for (alliee, recyclee) in [(false, false), (true, true)] {
        let mut t = Table::new(true);
        let moi = t.moi;
        if alliee {
            t.pose("Shipyard Skulker", moi, A);
        }
        t.g.bfs[0].ctrl = Some(moi);
        let elnuk = t.cachee("Elnuk Herd", moi, 0);
        play_card(&mut t.g, moi, elnuk, "facedown", map! { loc = A }, true).unwrap();
        t.resout();
        assert_eq!(!t.vit(elnuk), recyclee, "autre alliée : {alliee}");
    }
}

#[test]
fn n16_beast_below_demande_une_alliee_et_une_ennemie() {
    for (alliee, ennemie) in [(true, false), (false, true), (true, true)] {
        let mut t = Table::new(true);
        let (moi, lui) = (t.moi, t.lui);
        let a = alliee.then(|| t.pose("Shipyard Skulker", moi, A));
        let e = ennemie.then(|| t.pose("Shipyard Skulker", lui, B));
        t.arrive("Beast Below", Loc::Base, Map::new());
        t.resout();
        for u in [a, e].into_iter().flatten() {
            assert_eq!(t.vit(u), !(alliee && ennemie), "alliée {alliee}, ennemie {ennemie}");
        }
    }
}

/// 187.12 : « Deal 2 to an enemy unit here and kill all other Bombs you control here. »
#[test]
fn n16_bomb_sans_ennemi_ici_laisse_les_autres_bombs() {
    for ennemi_ici in [false, true] {
        let mut t = Table::new(true);
        let (moi, lui) = (t.moi, t.lui);
        let e = t.pose("Mountain Drake", lui, if ennemi_ici { A } else { B });
        let bombs: Vec<O> = (0..2)
            .map(|_| {
                let o = t.g.new_obj("Bomb", moi, true);
                t.g.enter_board(o, moi, A, true)
            })
            .collect();
        t.g.kill(&bombs[..1], None, false).unwrap();
        t.g.flush_triggers().unwrap();
        assert_eq!(t.chaine().len(), ennemi_ici as usize);
        if ennemi_ici {
            t.g.resolve_top().unwrap();
        }
        assert_eq!((t.vit(bombs[1]), t.g.o(e).damage), (!ennemi_ici, 2 * ennemi_ici as i64));
    }
}

// ------------------------------------------------------------------ 17
/// 471.2.c : les effets de conquête (carte, équipement, [Hunt], légende, battlefield) ne se déclenchent que si le battlefield est marqué.
#[test]
fn n17_forgotten_monument_sans_point_ni_effet_de_conquete() {
    for tours in [1, 2, 3] {
        let mut t = Table::new(true);
        let moi = t.moi;
        t.g.bfs[0].name = "Forgotten Monument".into();
        t.g.p[moi].turns = tours;
        let u = t.pose("Master Yi, Tempered", moi, Loc::Base); // [Hunt 2]
        t.equipe("Cull", u);
        let autre = t.pose("Red Brambleback", moi, Loc::Base);
        let p = t.g.p[moi].points;
        assert_eq!(t.decision(), ("main", moi));
        let us = Value::Tuple(vec![t.uid(u), t.uid(autre)]);
        t.g.apply(&Value::Tuple(vec!["move".into(), us, A.into()]));
        while t.decision().0 != "main" {
            t.g.apply(&Value::Tuple(vec!["pass".into()]));
        }
        assert_eq!(t.g.bfs[0].ctrl, Some(moi), "conquis quand même");
        let marque = tours >= 3;
        let buffs = t.g.o(u).buff + t.g.o(autre).buff;
        // Red Brambleback double les effets de conquête « here »
        assert_eq!((t.g.p[moi].points - p, t.compte("Gold", moi) > 0, t.g.p[moi].xp > 0, buffs > 0), (marque as i64, marque, marque, marque), "tour {tours}");
    }
}
