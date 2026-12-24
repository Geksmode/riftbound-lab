//! Reprise d'une partie enregistrée (train::resume) et « Jouer d'ici » (train::replay_from), 2026-12-21.
//! - une partie reprise après un rechargement de la page a la même suite, vue par vue, que la partie jamais
//!   interrompue : plateau, coups possibles, questions, journal, « Reprendre » et journal de l'IA (hasard compris) ;
//! - « Jouer d'ici » remet la position de l'image affichée, et la suite se joue ;
//! - un rejeu qui s'écarte le dit et laisse la table comme elle était ;
//! - le replay rend la partie en cours entière (« Reprendre » compris).
use riftbound::json::{parse, Json};
use riftbound::pyrandom::PyRandom;
use riftbound::train::call;

/// Langue et noms des joueurs sont communs à tout le programme : un test à la fois.
fn seul() -> std::sync::MutexGuard<'static, ()> {
    static L: std::sync::Mutex<()> = std::sync::Mutex::new(());
    L.lock().unwrap_or_else(|e| e.into_inner())
}

fn j(f: &str, a: &[Json]) -> Json {
    parse(&call(f, a).unwrap_or_else(|e| panic!("{f} : {e}"))).unwrap()
}

/// La table telle que la page la tient : vue, journal, longueurs du journal et coups enregistrés.
struct Table {
    v: Json,
    log: Vec<Json>,
    stack: Vec<usize>,
    moves: Vec<Json>,
    r: PyRandom,
    /// réglage de l'IA allumé en plus de son niveau ; pas de « Reprendre » alors : les états gardés au rejeu ne l'ont pas
    regle: Option<&'static str>,
}

fn allume(regle: Option<&str>) {
    if let Some(k) = regle {
        j("dbg", &[parse(&format!(r#"[["ai_set", "{k}", 1]]"#)).unwrap()]);
    }
}

impl Table {
    fn pose(&mut self, v: Json) {
        self.log.extend(v.g("log").arr().iter().cloned());
        self.v = v;
    }
    fn pompe(&mut self) {
        while self.v.g("busy").truthy() {
            let v = j("step", &[]);
            self.pose(v);
        }
    }
    /// un coup du joueur, tiré au hasard (parfois « Reprendre »), enregistré comme le fait la page
    fn coup(&mut self) {
        let undo = self.v.g("undo").int().unwrap_or(0) > 0;
        if self.regle.is_none() && self.v.g("dec").truthy() && undo && self.r.random() < 0.12 {
            self.moves.push(parse(r#"["undo"]"#).unwrap());
            let n = self.stack.pop().unwrap_or(self.log.len());
            self.log.truncate(n);
            self.v = j("undo", &[]);
            return self.pompe();
        }
        if self.v.g("ask").truthy() {
            let a = self.v.g("ask").clone();
            let o = a.g("options").arr();
            let kind = a.g("kind").str().unwrap();
            let (x, lab) = if kind == "mulligan" {
                (parse("[1]").unwrap(), o[1].str().unwrap().to_string())
            } else {
                let i = self.r.randrange(o.len() as i64);
                (Json::Int(i), o[i as usize].str().unwrap_or("").to_string())
            };
            self.moves.push(Json::Arr(vec!["ans".into(), x.clone(), format!("{kind} : {lab}").into(), 0.into()]));
            let v = j("answer", &[Json::Str(x.dump())]);
            self.pose(v);
            return self.pompe();
        }
        let o = self.v.g("dec").g("options").arr();
        // comme un joueur : plutôt un vrai coup que « passer »
        let i = if o.len() > 1 && self.r.random() < 0.8 { self.r.randrange2(1, o.len() as i64) } else { 0 };
        let lab = o[i as usize].g("label").clone();
        self.moves.push(Json::Arr(vec!["act".into(), i.into(), lab, 0.into()]));
        self.stack.push(self.log.len());
        let v = j("act", &[Json::Int(i)]);
        self.pose(v);
        self.pompe();
    }
    fn finie(&self) -> bool {
        !self.v.g("winner").is_null()
    }
    fn partie(&self, graine: i64, niv: i64, mine: &str, opp: &str) -> Json {
        let mut g = parse(&format!(
            r#"{{"seed": {graine}, "bf": null, "first": null, "mine": "{mine}", "opp": "{opp}", "level": {niv}, "lvs": 10}}"#
        ))
        .unwrap();
        g.set("moves", Json::Arr(self.moves.clone()));
        g.set("ai", j("ai_script", &[]).g("ai").clone());
        g
    }
    fn neuve(graine: i64, niv: i64, mine: &str, opp: &str) -> Table {
        Table::neuve_avec(graine, niv, mine, opp, None)
    }
    fn neuve_avec(graine: i64, niv: i64, mine: &str, opp: &str, regle: Option<&'static str>) -> Table {
        call("new", &[graine.into(), Json::Null, Json::Null, niv.into(), mine.into(), opp.into(), Json::Null]).unwrap();
        allume(regle);
        let mut t = Table { v: Json::Null, log: vec![], stack: vec![], moves: vec![], r: PyRandom::new(graine as i128 + 77), regle };
        let v = j("step", &[]);
        t.pose(v);
        t.pompe();
        t
    }
    fn reprise(rec: &Json, r: PyRandom) -> Table {
        Table::reprise_avec(rec, r, None)
    }
    fn reprise_avec(rec: &Json, r: PyRandom, regle: Option<&'static str>) -> Table {
        let x = j("resume", &[Json::Str(rec.dump())]);
        assert!(x.get("desync").is_none(), "écart : {} {}", x.g("desync").dump(), x.g("why").dump());
        let mut t = Table {
            v: x.g("v").clone(),
            log: x.g("log").arr().to_vec(),
            stack: x.g("stack").arr().iter().map(|n| n.int().unwrap() as usize).collect(),
            moves: rec.g("moves").arr().to_vec(),
            r,
            regle,
        };
        allume(regle);
        t.pompe();
        t
    }
    /// tout ce que la page affiche ou enregistre
    fn empreinte(&self) -> String {
        let mut v = self.v.clone();
        for k in ["log", "ai", "aii"] {
            v.set(k, Json::Null); // le journal est comparé en entier ; le dernier coup de l'IA est rendu à part (lastai)
        }
        format!("{}\n{}\n{:?}", v.dump(), Json::Arr(self.log.clone()).dump(), self.stack)
    }
}

const CAS: [(i64, i64, &str, &str); 4] = [
    (31, 6, "akali-g2", "leblanc-iq5"),
    (32, 3, "leblanc-iq5", "akali-g2"),
    (33, 1, "yi-bladesman_swagalisk_rq-la_6th", "darius_mice-diamondhat_rq-utrecht_6th"),
    (34, 6, "darius_mice-diamondhat_rq-utrecht_6th", "akali-g2"),
];

#[test]
fn partie_reprise_comme_si_elle_n_avait_pas_ete_interrompue() {
    let _seul = seul();
    let (mut undos, mut rep) = (0, 0);
    for (graine, niv, mine, opp) in CAS {
        let mut t = Table::neuve(graine, niv, mine, opp);
        let mut points = vec![];
        let mut vues = vec![t.empreinte()];
        for n in 0..40 {
            if t.finie() {
                break;
            }
            if [1, 7, 14, 23].contains(&n) {
                points.push((n, t.partie(graine, niv, mine, opp), t.r.clone()));
            }
            t.coup();
            vues.push(t.empreinte());
        }
        let fin = t.partie(graine, niv, mine, opp).dump();
        undos += t.moves.iter().filter(|m| m.arr()[0].str() == Some("undo")).count();
        rep += t.moves.iter().filter(|m| m.arr()[0].str() == Some("ans")).count();
        assert!(points.len() >= 3, "graine {graine} : partie trop courte");
        for (n0, rec, r) in points {
            let mut u = Table::reprise(&rec, r);
            assert_eq!(u.empreinte(), vues[n0], "graine {graine}, reprise au coup {n0}");
            for (n, vue) in vues.iter().enumerate().skip(n0 + 1) {
                u.coup();
                assert_eq!(&u.empreinte(), vue, "graine {graine}, reprise au coup {n0}, coup {n}");
            }
            assert_eq!(u.partie(graine, niv, mine, opp).dump(), fin, "graine {graine}, reprise au coup {n0} : enregistrement");
        }
    }
    assert!(undos >= 4 && rep >= 8, "le test doit couvrir « Reprendre » ({undos}) et les questions ({rep})");
}

/// Réglage `h_surprise` : l'IA reprise au milieu de son tour sait ce qu'elle savait en choisissant sa suite (main, cartes adverses jouées,
/// réaction jouée depuis), et retrouve une suite qui joue des cartes. Reprise à chaque décision du joueur pendant le tour de l'IA.
#[test]
fn reprise_au_milieu_du_tour_avec_h_surprise() {
    let _seul = seul();
    let (niv, mine, opp, regle) = (8, "leblanc-iq5", "akali-g2", Some("h_surprise"));
    let (mut essais, mut ecarts) = (0, vec![]);
    for graine in [355000003, 355000005] {
        let mut t = Table::neuve_avec(graine, niv, mine, opp, regle);
        // journal de l'IA compris : il dit si elle a cherché à nouveau
        let etat = |t: &Table| t.empreinte() + &t.partie(graine, niv, mine, opp).dump();
        let (mut points, mut vues) = (vec![], vec![etat(&t)]);
        for n in 0..40 {
            if t.finie() {
                break;
            }
            if !matches!(t.v.g("dec").g("kind").str(), None | Some("main")) {
                points.push((n, t.partie(graine, niv, mine, opp), t.r.clone()));
            }
            t.coup();
            vues.push(etat(&t));
        }
        for (n0, rec, r) in points {
            let mut u = Table::reprise_avec(&rec, r, regle);
            essais += 1;
            if vues.iter().skip(n0 + 1).take(4).any(|vue| {
                u.coup();
                etat(&u) != *vue
            }) {
                ecarts.push((graine, n0));
            }
        }
    }
    assert!(essais >= 20, "{essais} reprises seulement");
    assert!(ecarts.is_empty(), "{} reprises sur {essais} s'écartent (graine, coup) : {ecarts:?}", ecarts.len());
}

/// Page fermée au milieu du tour de l'IA, juste après une réaction qu'elle a jouée ou un sort de combat retenu pour le showdown (`h_ordre`) :
/// la suite est la même, journal de l'IA compris (il dit si elle a cherché à nouveau).
#[test]
fn page_fermee_apres_une_reaction_ou_un_sort_retenu() {
    let _seul = seul();
    let (niv, mine, opp, regle) = (8, "leblanc-iq5", "akali-g2", Some("h_surprise"));
    let (mut reactions, mut retenus) = (0, 0);
    for (graine, coups) in [(355000001, 8), (355000017, 12)] {
        let mut t = Table::neuve_avec(graine, niv, mine, opp, regle);
        let mut cas = vec![];
        for _ in 0..coups {
            let n = t.partie(graine, niv, mine, opp).g("ai").arr().len();
            t.coup();
            let p = t.partie(graine, niv, mine, opp);
            let ai = p.g("ai").arr();
            for k in n..ai.len() {
                let e = ai[k].arr();
                // mémoire : 3e élément, la suite prévue ; 4e, les sorts retenus
                let m = e.get(4).map_or(0, |m| m.arr().len());
                let reaction = m == 3 && e[2].str() != Some("main") && e[1].int() != Some(0);
                if m == 4 || reaction {
                    let mut rec = p.clone();
                    rec.set("ai", Json::Arr(ai[..=k].to_vec()));
                    cas.push((rec, t.r.clone(), t.empreinte(), p.dump()));
                    if m == 4 { retenus += 1 } else { reactions += 1 }
                }
            }
        }
        for (rec, r, vue, p) in cas {
            let k = rec.g("ai").arr().len();
            let u = Table::reprise_avec(&rec, r, regle);
            assert_eq!(u.partie(graine, niv, mine, opp).dump(), p, "graine {graine}, {k} décisions reprises : journal de l'IA");
            assert_eq!(u.empreinte(), vue, "graine {graine}, {k} décisions reprises");
            // journal d'avant le 2026-12-24, sans sorts retenus : il se reprend toujours, coups enregistrés compris
            let (mut vieux, mut ai) = (rec.clone(), rec.g("ai").arr().to_vec());
            for e in ai.iter_mut().filter(|e| e.arr().len() == 5) {
                let m = e.arr()[4].arr().iter().take(2).cloned().collect();
                e.arr_mut()[4] = Json::Arr(m);
            }
            vieux.set("ai", Json::Arr(ai));
            assert!(j("resume", &[Json::Str(vieux.dump())]).get("desync").is_none(), "journal d'avant");
        }
    }
    assert!(reactions > 0 && retenus > 0, "{reactions} réactions, {retenus} sorts retenus : le test ne prouve rien");
}

#[test]
fn onglet_tue_pendant_que_l_ia_joue() {
    let _seul = seul();
    // le dernier coup est enregistré, pas les coups de l'IA qui ont suivi : elle les rejoue à l'identique
    let (graine, niv, mine, opp) = CAS[0];
    let mut t = Table::neuve(graine, niv, mine, opp);
    let mut rec = Json::Null;
    for _ in 0..12 {
        let ai = t.partie(graine, niv, mine, opp).g("ai").clone();
        let n = ai.arr().len();
        t.coup();
        let p = t.partie(graine, niv, mine, opp);
        if p.g("ai").arr().len() >= n + 2 && t.moves.last().unwrap().arr()[0].str() != Some("undo") {
            rec = p;
            rec.set("ai", ai);
            break;
        }
    }
    assert!(!rec.is_null(), "aucun coup suivi de deux décisions de l'IA");
    assert_eq!(Table::reprise(&rec, t.r.clone()).empreinte(), t.empreinte());
}

#[test]
fn jouer_d_ici() {
    let _seul = seul();
    let (graine, niv, mine, opp) = CAS[0];
    let mut t = Table::neuve(graine, niv, mine, opp);
    for _ in 0..30 {
        if !t.finie() {
            t.coup();
        }
    }
    let rec = t.partie(graine, niv, mine, opp);
    let avant = rec.dump();
    let ici = t.empreinte();
    let r = j("replay_load", &[Json::Str(rec.dump())]);
    assert!(r.g("desync").is_null());
    let n = r.g("n").int().unwrap();
    let mut essais = 0;
    for k in [0, n / 4, n / 2, 3 * n / 4, n - 1] {
        let f = j("replay_from", &[k.into()]);
        if f.is_null() {
            continue; // partie finie : plus de décision après cette image
        }
        let kd = f.g("k").int().unwrap();
        assert!(kd >= k);
        let img = j("replay_frame", &[kd.into()]);
        j("replay_exit", &[]);
        let mut u = Table::reprise(f.g("rec"), PyRandom::new(k as i128));
        for c in ["st", "dec", "ask", "undo"] {
            assert_eq!(u.v.g(c).dump(), img.g("v").g(c).dump(), "image {k} → {kd} : {c}");
        }
        for _ in 0..6 {
            if !u.finie() {
                u.coup(); // la suite se joue, l'IA décide elle-même
            }
        }
        essais += 1;
        j("replay_load", &[Json::Str(rec.dump())]);
    }
    assert!(essais >= 4, "{essais} points essayés");
    j("replay_exit", &[]);
    assert_eq!(rec.dump(), avant);
    // la partie d'origine se reprend toujours là où elle était
    assert_eq!(Table::reprise(&rec, t.r.clone()).empreinte(), ici);
}

#[test]
fn ecart_dit_et_table_intacte() {
    let _seul = seul();
    let (graine, niv, mine, opp) = CAS[0];
    let mut t = Table::neuve(graine, niv, mine, opp);
    while t.stack.len() < 3 {
        t.coup();
    }
    let bon = t.partie(graine, niv, mine, opp);
    let k = t.moves.iter().position(|m| m.arr()[0].str() == Some("act")).unwrap();
    for (i, x) in [(1, Json::Int(999)), (2, Json::from("Un coup qui n'existe pas"))] {
        let mut rec = bon.clone();
        rec.get_mut("moves").unwrap().arr_mut()[k].arr_mut()[i] = x;
        let r = j("resume", &[Json::Str(rec.dump())]);
        assert!(r.g("desync").int().unwrap() >= 1, "{}", r.dump());
    }
    let mut rec = bon.clone();
    let e = rec.get_mut("ai").unwrap().arr_mut()[0].arr_mut();
    e[2] = "autre".into();
    assert!(j("resume", &[Json::Str(rec.dump())]).get("desync").is_some(), "journal de l'IA différent");
    // après ces essais et un replay d'une autre partie, la partie en cours continue, « Reprendre » compris
    let mut autre = bon.clone();
    autre.set("mine", CAS[3].2);
    autre.set("moves", Json::Arr(vec![]));
    autre.set("ai", Json::Null);
    j("replay_load", &[Json::Str(autre.dump())]);
    assert_eq!(j("replay_exit", &[]).g("prev"), &Json::Bool(true));
    assert_eq!(t.partie(graine, niv, mine, opp).g("ai").dump(), bon.g("ai").dump(), "journal de l'IA rendu");
    let n = t.v.g("undo").int().unwrap();
    assert_eq!(j("undo", &[]).g("undo").int(), Some(n - 1), "« Reprendre » après un replay");
    // la langue ne compte pas : partie commencée en français, reprise en anglais
    call("set_lang", &["en".into()]).unwrap();
    let r = j("resume", &[Json::Str(bon.dump())]);
    call("set_lang", &["fr".into()]).unwrap();
    assert!(r.get("desync").is_none(), "{}", r.dump());
}

/// Le mulligan de l'IA est dans son journal et le rejeu le suit (2026-12-22) : un changement du mulligan de l'IA ne rend plus
/// les parties impossibles à rejouer. Une partie plus ancienne (journal sans « m ») garde ses indices.
#[test]
fn mulligan_de_l_ia_enregistre_et_rejoue() {
    let _seul = seul();
    let m = |ai: &Json| ai.arr().iter().filter(|e| e.arr()[0].str() == Some("m")).cloned().collect::<Vec<_>>();
    let (mut rendus, mut deux) = (0, 0);
    for (graine, mine, opp) in [(41, "akali-g2", "leblanc-iq5"), (42, "leblanc-iq5", "akali-g2"), (43, "akali-g2", "leblanc-iq5"), (44, "leblanc-iq5", "akali-g2")] {
        let mut t = Table::neuve(graine, 8, mine, opp);
        for _ in 0..4 {
            t.coup();
        }
        let rec = t.partie(graine, 8, mine, opp);
        let e = m(rec.g("ai"));
        // deux lignes identiques si l'IA commence : l'étape est refaite après le mulligan du joueur
        assert!(matches!(e.len(), 1 | 2) && e.iter().all(|x| x.dump() == e[0].dump()), "mulligan au journal : {e:?}");
        deux += (e.len() == 2) as usize;
        assert_eq!((e[0].arr()[2].str(), e[0].arr()[3].int()), (Some("mulligan"), Some(4)));
        assert_eq!(rec.g("ai").arr()[0].dump(), e[0].dump(), "avant tous ses coups");
        rendus += e[0].arr()[1].arr().len();
        let r = Table::reprise(&rec, PyRandom::new(1));
        assert_eq!(r.empreinte(), t.empreinte(), "graine {graine}");
        // autre mulligan écrit au journal : c'est lui qui est suivi, pas celui que l'IA ferait aujourd'hui
        let autre = if e[0].arr()[1].arr().len() == 2 { "[]" } else { "[0, 1]" };
        let mut faux = rec.clone();
        faux.set("moves", Json::Arr(rec.g("moves").arr()[..1].to_vec()));
        faux.set("ai", Json::Arr(vec![Json::Arr(vec!["m".into(), parse(autre).unwrap(), "mulligan".into(), 4.into()])]));
        let suivi = Table::reprise(&faux, PyRandom::new(1)).partie(graine, 8, mine, opp);
        assert!(m(suivi.g("ai")).iter().all(|x| x.arr()[1].dump() == parse(autre).unwrap().dump()), "{}", suivi.g("ai").dump());
        // journal d'avant (un seul coup, sans « m ») : aucune ligne « m » ajoutée, les indices des coups ne bougent pas
        let mut vieux = faux.clone();
        vieux.set("ai", parse(r#"[["x", 0, "x", 0]]"#).unwrap());
        if let Some(v) = j("resume", &[Json::Str(vieux.dump())]).get("v") {
            assert!(!v.is_null());
            assert!(m(j("ai_script", &[]).g("ai")).is_empty());
        }
    }
    assert!(rendus > 0 && deux > 0, "aucune carte rendue, ou l'IA ne commence jamais : le test ne prouve rien");
}
