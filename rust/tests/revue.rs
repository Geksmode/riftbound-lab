//! Revue de partie (`train::replay_judge`, 2026-12-28).
//! - mêmes arguments, mêmes chiffres ; un coup comparé à lui-même a un écart nul partout ;
//! - la partie rejouée n'est pas touchée : mêmes images avant et après ;
//! - une partie perdue finit jugée perdue ; une demande impossible rend `null` ;
//! - un tour entier (`replay_turn`) garde ta suite coup pour coup et la suit sur quatre étapes ;
//! - les tours suivants se jouent avec tes vraies pioches, jamais avec une carte que tu n'as pas eue.
use riftbound::json::{parse, Json};
use riftbound::pyrandom::PyRandom;
use riftbound::train::call;

fn seul() -> std::sync::MutexGuard<'static, ()> {
    static L: std::sync::Mutex<()> = std::sync::Mutex::new(());
    L.lock().unwrap_or_else(|e| e.into_inner())
}

fn j(f: &str, a: &[Json]) -> Json {
    parse(&call(f, a).unwrap_or_else(|e| panic!("{f} : {e}"))).unwrap()
}

/// Partie jouée au hasard contre l'IA de niveau 1, enregistrée comme le fait la page.
fn partie(graine: i64, coups: usize) -> Json {
    let mut r = PyRandom::new(graine as i128);
    j("new", &[Json::Int(graine), Json::Null, Json::Null, Json::Int(1), Json::Null, Json::Null, Json::Null]);
    let mut moves = vec![];
    let mut v = j("step", &[]);
    for _ in 0..coups {
        while v.g("busy").truthy() {
            v = j("step", &[]);
        }
        if v.g("ask").truthy() {
            let mull = v.g("ask").g("kind").str() == Some("mulligan");
            let x = parse(if mull { "[]" } else { "0" }).unwrap();
            v = j("answer", &[Json::Str(x.dump())]);
            moves.push(Json::Arr(vec!["ans".into(), x]));
            continue;
        }
        let n = v.g("dec").g("options").arr().len() as i64;
        if n == 0 || !v.g("winner").is_null() {
            break;
        }
        let i = r.randrange(n);
        v = j("act", &[Json::Int(i)]);
        moves.push(Json::Arr(vec!["act".into(), Json::Int(i)]));
    }
    let ai = j("ai_script", &[]);
    parse(&format!(
        r#"{{"seed": {graine}, "level": 1, "lvs": 10, "moves": {}, "ai": {}}}"#,
        Json::Arr(moves).dumps(false),
        ai.g("ai").dumps(false)
    ))
    .unwrap()
}

/// Images où tu joues un coup parmi plusieurs : (image, nombre de coups possibles).
fn decisions(r: &Json) -> Vec<(i64, i64)> {
    r.g("mine")
        .arr()
        .iter()
        .filter(|m| m.arr()[1].str().unwrap().starts_with("Tu joues"))
        .map(|m| m.arr()[0].int().unwrap())
        .map(|k| (k, j("replay_frame", &[Json::Int(k)]).g("v").g("dec").g("options").arr().len() as i64))
        .filter(|x| x.1 > 1)
        .collect()
}

fn juge(k: i64, is: &str, n: i64, g: i64) -> Json {
    j("replay_judge", &[Json::Int(k), parse(is).unwrap(), Json::Int(n), Json::Int(g)])
}

#[test]
fn meme_graine_meme_jugement_et_partie_intacte() {
    let _l = seul();
    let game = partie(5101, 60);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    assert!(r.g("desync").is_null());
    let ds = decisions(&r);
    assert!(ds.len() > 10, "{} décisions", ds.len());
    let avant: Vec<String> = (0..r.g("n").int().unwrap()).map(|k| call("replay_frame", &[Json::Int(k)]).unwrap()).collect();
    for &(k, n) in ds.iter().step_by(4) {
        let is = format!("[{}, {}, {}]", n - 1, 0, n - 1);
        let a = juge(k, &is, 6, 3);
        assert_eq!(a.dumps(false), juge(k, &is, 6, 3).dumps(false), "image {k}");
        let c = a.g("c").arr();
        assert_eq!(c.len(), 3);
        // troisième coup = premier : écart nul, erreur type nulle, mêmes chiffres
        assert_eq!(c[0].g("p").dumps(false), c[2].g("p").dumps(false));
        for part in ["fin", "rep"] {
            assert!(c[2].g("d").g(part).arr().iter().all(|x| x.arr().iter().all(|y| y.num() == Some(0.0))), "image {k}");
        }
        for x in c {
            let p = x.g("p").arr()[0].num().unwrap();
            assert!((0.0..=1.0).contains(&p), "{p}");
            assert!(!x.g("suite").arr().is_empty());
        }
    }
    let apres: Vec<String> = (0..avant.len()).map(|k| call("replay_frame", &[Json::Int(k as i64)]).unwrap()).collect();
    assert_eq!(avant, apres);
    j("replay_exit", &[]);
}

/// Partie perdue jusqu'au bout : les dernières décisions sont jugées perdues, jamais gagnées, et la première garde ses chances.
#[test]
fn une_partie_perdue_finit_jugee_perdue() {
    let _l = seul();
    let game = partie(5102, 400);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    assert_eq!(r.g("end").g("winner").int(), Some(1), "la graine doit donner une défaite : {}", r.g("end").dumps(false));
    let ds = decisions(&r);
    let p = |x: &Json| x.g("c").arr()[0].g("p").arr()[0].num().unwrap();
    let premier = juge(ds[0].0, "[0]", 12, 1);
    assert!(p(&premier) > 0.2, "{}", premier.dumps(false));
    let (k, n) = *ds.last().unwrap();
    let is = Json::Arr((0..n.min(5)).map(Json::Int).collect()).dumps(false);
    let der = juge(k, &is, 12, 1);
    for c in der.g("c").arr() {
        assert_eq!(c.g("gagne").int(), Some(0), "{}", c.dumps(false));
        assert!(c.g("p").arr()[0].num().unwrap() < 0.3, "{}", c.dumps(false));
    }
    j("replay_exit", &[]);
}

/// Une décision absente, un indice hors des coups possibles : `null`, pas une erreur ni un jugement inventé.
#[test]
fn demandes_impossibles() {
    let _l = seul();
    let game = partie(5103, 12);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    let (k, n) = decisions(&r)[0];
    assert!(juge(k, &format!("[{n}]"), 4, 0).is_null());
    assert!(juge(k, "[]", 4, 0).is_null());
    assert!(juge(100_000, "[0]", 4, 0).is_null());
    j("replay_exit", &[]);
}

/// Tours entiers joués par l'humain : [première image, [[image, coup], …]], coups « main » jusqu'à « finir le tour ».
fn tours(r: &Json, game: &Json) -> Vec<(i64, Json)> {
    let (mut out, mut cur): (Vec<(i64, Json)>, Option<(i64, Vec<Json>, i64)>) = (vec![], None);
    for (m, mv) in r.g("mine").arr().iter().zip(game.g("moves").arr()) {
        let k = m.arr()[0].int().unwrap();
        let v = j("replay_frame", &[Json::Int(k)]);
        let v = v.g("v");
        if mv.arr()[0].str() != Some("act") || v.g("dec").g("kind").str() != Some("main") {
            continue;
        }
        let t = v.g("st").g("t").int().unwrap();
        if cur.as_ref().is_none_or(|c| c.2 != t) {
            if let Some(c) = cur.take() {
                out.push((c.0, Json::Arr(c.1)));
            }
            cur = Some((k, vec![], t));
        }
        cur.as_mut().unwrap().1.push(Json::Arr(vec![k.into(), mv.arr()[1].clone()]));
    }
    out.extend(cur.map(|c| (c.0, Json::Arr(c.1))));
    out
}

/// L'IA de la revue est la plus haute de la table : à une décision « main », `replay_ia` donne d'abord le coup que le joueur du niveau
/// `LEVEL_MAX` choisit lui-même, et le tour de l'IA de `replay_turn` finit toujours par « finir le tour ». Mêmes arguments, mêmes coups.
#[test]
fn la_revue_est_faite_par_l_ia_la_plus_haute() {
    use riftbound::autojeu::reseau::{niveau10, plus_fort};
    assert_eq!(riftbound::ai::LEVEL_MAX, 10);
    assert!(std::sync::Arc::ptr_eq(&plus_fort(), &niveau10()));
    let _l = seul();
    let game = partie(5104, 60);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    let mut vus = 0;
    for &(k, n) in decisions(&r).iter().step_by(3) {
        let a = j("replay_ia", &[Json::Int(k), Json::Int(6)]);
        assert_eq!(a.dumps(false), j("replay_ia", &[Json::Int(k), Json::Int(6)]).dumps(false), "image {k}");
        let l: Vec<i64> = a.g("i").arr().iter().map(|x| x.int().unwrap()).collect();
        let mut u = l.clone();
        u.sort();
        u.dedup();
        assert!(!l.is_empty() && l.len() <= 6 && u.len() == l.len() && l.iter().all(|i| (0..n).contains(i)), "image {k} : {l:?} sur {n}");
        vus += 1;
    }
    assert!(vus > 3, "{vus} décisions");
    for (k, coups) in tours(&r, &game).iter().take(3) {
        let x = j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(4), Json::Int(1)]);
        assert_eq!(x.g("ia").g("pas").arr().last().unwrap().g("k").str(), Some("end"));
        assert!(x.g("autres").arr().iter().all(|a| a.arr()[0].dumps(false) != x.g("ia").g("suite").dumps(false)));
    }
    assert!(j("replay_ia", &[Json::Int(100_000), Json::Int(6)]).is_null());
    j("replay_exit", &[]);
}

/// Un tour entier : mêmes arguments, mêmes chiffres ; quatre étapes ; ta suite est la tienne, coup pour
/// coup ; quand l'IA joue la même, les écarts sont nuls ; la partie rejouée n'est pas touchée.
#[test]
fn un_tour_entier() {
    let _l = seul();
    let game = partie(5101, 60);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    let ts = tours(&r, &game);
    assert!(ts.len() >= 4, "{} tours", ts.len());
    let avant = call("replay_frame", &[Json::Int(ts[1].0)]).unwrap();
    let mut memes = 0;
    for (k, coups) in ts.iter().take(5) {
        let x = j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(6), Json::Int(2)]);
        let (moi, ia) = (x.g("moi"), x.g("ia"));
        assert_eq!(moi.g("pas").arr().len(), coups.arr().len());
        for (p, c) in moi.g("pas").arr().iter().zip(coups.arr()) {
            let f = j("replay_frame", &[c.arr()[0].clone()]);
            let o = &f.g("v").g("dec").g("options").arr()[c.arr()[1].int().unwrap() as usize];
            assert_eq!((p.g("k").str(), p.g("src").dumps(false), p.g("loc").dumps(false)), (o.g("k").str(), o.g("src").dumps(false), o.g("loc").dumps(false)));
        }
        assert_eq!((moi.g("traj").arr().len(), ia.g("dtraj").arr().len()), (4, 4));
        // le film : quatre positions, points et unités du monde montré ; la première étape suit mes coups
        for l in [moi, ia] {
            let f = l.g("film").arr();
            assert_eq!(f.len(), 4);
            assert!(!f[0].g("coups").arr().is_empty() && f[0].g("coups").arr()[0].dumps(false) == l.g("suite").arr()[0].dumps(false));
            for e in f {
                assert_eq!((e.g("bfs").arr().len(), e.g("base").arr().len(), e.g("pts").arr().len()), (2, 2, 2));
            }
            for w in f.windows(2) {
                assert!((0..2).all(|i| w[1].g("pts").arr()[i].int() >= w[0].g("pts").arr()[i].int()), "les points ne baissent pas");
            }
        }
        if x.g("meme").truthy() {
            memes += 1;
            assert_eq!(moi.g("d").g("p").dumps(false), "[0.0, 0.0]");
            assert_eq!(moi.g("traj").dumps(false), ia.g("traj").dumps(false));
        }
    }
    println!("{memes} tours sur 5 où l'IA joue la même suite");
    assert_eq!(avant, call("replay_frame", &[Json::Int(ts[1].0)]).unwrap());
    // une réaction ou un coup d'une autre image : `null`
    assert!(j("replay_turn", &[Json::Int(ts[0].0), parse("[]").unwrap(), Json::Int(4), Json::Int(0)]).is_null());
    assert!(j("replay_turn", &[Json::Int(ts[0].0), parse("[[99999, 0]]").unwrap(), Json::Int(4), Json::Int(0)]).is_null());
    j("replay_exit", &[]);
}

/// « Il me propose Tryndamere mais je ne l'ai pas pioché » (2026-12-29) : à ton tour suivant, des deux côtés, une carte jouée depuis la main
/// est une carte que tu as eue dans la vraie partie, ou l'une des suivantes de ton deck (une suite peut piocher plus que la partie finie).
#[test]
fn les_tours_suivants_gardent_tes_vraies_pioches() {
    let _l = seul();
    let (mut vus, mut inventees) = (0, vec![]);
    for graine in [5102, 5104] {
        let game = partie(graine, 400);
        let suivantes = j("dbg", &[parse(r#"[{"as": "d", "op": ["deck_top", "me", 4]}]"#).unwrap()]).g("d").dumps(false);
        let r = j("replay_load", &[Json::Str(game.dump())]);
        // ce que tu as eu (main, plateau, défausse, champion) à partir de chaque image
        let eu: Vec<String> = (0..r.g("n").int().unwrap()).map(|k| j("replay_frame", &[Json::Int(k)]).g("v").g("st").g("p").arr()[0].dumps(false)).collect();
        for (k, coups) in tours(&r, &game).iter().take(5) {
            let x = j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(4), Json::Int(2)]);
            for l in [x.g("moi"), x.g("ia")] {
                for c in l.g("film").arr()[2].g("coups").arr() {
                    let Some(nom) = c.str().unwrap().strip_prefix("Joue ").or(c.str().unwrap().strip_prefix("joue ")) else { continue };
                    let nom = nom.split(" (").next().unwrap();
                    vus += 1;
                    if !suivantes.contains(nom) && !eu[*k as usize..].iter().any(|e| e.contains(nom)) {
                        inventees.push(format!("graine {graine}, image {k} : {nom}"));
                    }
                }
            }
        }
        j("replay_exit", &[]);
    }
    assert!(vus > 5, "{vus} cartes jouées : le test ne vérifie plus rien");
    assert!(inventees.is_empty(), "{} cartes sur {vus} jamais piochées : {inventees:?}", inventees.len());
}

/// Baron Nashor ajoute un battlefield pendant le tour : les coups suivants y vont, alors qu'il n'existe pas dans la position du début du tour.
/// L'analyse plantait (trouvé par `banc_revue`, graine 471000043).
#[test]
fn battlefield_ajoute_pendant_le_tour() {
    let _l = seul();
    let game = parse(include_str!("data/battlefield_ajoute.json")).unwrap();
    let r = j("replay_load", &[Json::Str(game.dump())]);
    assert!(r.g("desync").is_null());
    let mut neuf = 0;
    for (k, coups) in tours(&r, &game) {
        let bfs = j("replay_frame", &[Json::Int(k)]).g("v").g("st").g("bfs").arr().len() as i64;
        let x = j("replay_turn", &[Json::Int(k), coups.clone(), Json::Int(4), Json::Int(1)]);
        assert_eq!(x.g("moi").g("pas").arr().len(), coups.arr().len());
        neuf += [x.g("moi"), x.g("ia")].iter().flat_map(|c| c.g("pas").arr()).filter(|p| p.g("loc").int().is_some_and(|l| l >= bfs)).count();
    }
    assert!(neuf > 0, "aucun coup vers un battlefield ajouté : la partie ne teste plus rien");
}

/// « Jouer autour » (`ai::parade`) : la probabilité est celle d'un tirage sans remise, comptée ici main par main.
#[test]
fn probabilite_qu_il_ait_la_carte() {
    use riftbound::ai::Inconnues;
    let cartes = [("A", 2), ("B", 1), ("C", 4)].map(|(n, k)| (n.to_string(), (k, k))).into_iter().collect();
    let inc = Inconnues { cartes, main: 3, total: 7, cachees: 0, montree: None };
    let deck = ["A", "A", "B", "C", "C", "C", "C"];
    let compte = |noms: &[&str], taille: u32| {
        let mains: Vec<u32> = (0..1u32 << 7).filter(|m| m.count_ones() == taille).collect();
        mains.iter().filter(|&&m| (0..7).all(|i| m >> i & 1 == 0 || !noms.contains(&deck[i]))).count() as f64 / mains.len() as f64
    };
    for noms in [&["A"][..], &["B"], &["A", "B"], &["C"], &["A", "B", "C"], &[]] {
        assert!((inc.sans(noms) - compte(noms, 3)).abs() < 1e-12, "{noms:?}");
        // à son prochain tour, il a pioché une carte
        assert!((inc.sans_tout(&[], noms) - compte(noms, 4)).abs() < 1e-12, "{noms:?} après");
    }
    assert!((inc.sans_tout(&["B"], &["A"]) - compte(&["A", "B"], 3) * 0.5).abs() < 1e-12);
    let vue = Inconnues { montree: Some(vec!["B".into()]), ..inc };
    assert_eq!((vue.sans(&["B"]), vue.sans(&["A"])), (0.0, 1.0));
}

/// Tour 10 de cette partie : l'adversaire a 5 runes prêtes et 3 cartes en main ; aux tours 2, 4 et 8, aucune rune. Les réactions citées suivent.
#[test]
fn jouer_autour_des_cartes_payables() {
    let _l = seul();
    let game = parse(include_str!("data/ia_star_crossed.json")).unwrap();
    let r = j("replay_load", &[Json::Str(game.dump())]);
    let mut vus = 0;
    for (k, coups) in tours(&r, &game) {
        let f = call("replay_frame", &[Json::Int(k)]).unwrap();
        let v = parse(&f).unwrap().g("v").clone();
        let pretes = v.g("st").g("p").arr()[1].g("runes").arr().iter().filter(|x| !x.str().unwrap().ends_with('x')).count();
        let x = j("replay_turn", &[Json::Int(k), coups, Json::Int(2), Json::Int(1)]);
        assert_eq!(call("replay_frame", &[Json::Int(k)]).unwrap(), f, "la partie rejouée a changé");
        let mut l: Vec<Json> = x.g("autres").arr().iter().map(|a| a.arr()[2].clone()).collect();
        l.extend([x.g("moi").g("autour").clone(), x.g("ia").g("autour").clone()]);
        // `e` : ma chance en comptant ses réactions ; sous `p` seulement s'il a de quoi en payer une
        for a in l.iter().filter(|a| !a.is_null()) {
            let (p, e) = (a.g("p").num().unwrap(), a.g("e").num().unwrap());
            assert!(pretes > 0 || p == e, "réaction sans rune prête : {}", a.dumps(false));
            vus += (e < p) as usize;
        }
        for c in l.iter().filter(|a| !a.is_null()).flat_map(|a| a.g("c").arr()) {
            let c = c.arr();
            if c[6].int() != Some(0) {
                continue;
            }
            assert!(pretes > 0, "{} sans rune prête", c[0].dumps(false));
            if c[0].str() == Some("Punch First") {
                // 3 copies parmi 31 cartes non vues, 3 en main
                assert!((c[1].num().unwrap() - (1.0 - 28.0 * 27.0 * 26.0 / (31.0 * 30.0 * 29.0))).abs() < 0.001);
            }
        }
    }
    assert!(vus > 0, "aucune réaction trouvée");
}
