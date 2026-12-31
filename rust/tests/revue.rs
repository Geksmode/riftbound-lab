//! Revue de partie (`train::replay_judge`, 2026-12-28).
//! - mêmes arguments, mêmes chiffres ; un coup comparé à lui-même a un écart nul partout ;
//! - la partie rejouée n'est pas touchée : mêmes images avant et après ;
//! - une partie perdue finit jugée perdue ; une demande impossible rend `null` ;
//! - un tour entier (`replay_turn`) garde ta suite coup pour coup et la suit sur quatre étapes ;
//! - ce tour se regarde coup par coup : position avant chaque coup, unité déplacée par un sort, réactions des deux joueurs ;
//! - « ce que ça change » se recompte dans le film quand il n'y a qu'un petit nombre de mondes, et un coup ajouté par l'IA à ta suite se voit ;
//! - les tours suivants se jouent avec tes vraies pioches, jamais avec une carte que tu n'as pas eue.
use riftbound::json::{parse, Json};
use riftbound::pyrandom::PyRandom;
use riftbound::train::call;
use riftbound::train::revue::{cout_confirme, mondes_du_coup};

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
    use riftbound::autojeu::reseau::{niveau11, plus_fort};
    assert_eq!(riftbound::ai::LEVEL_MAX, 11);
    assert!(std::sync::Arc::ptr_eq(&plus_fort(), &niveau11()));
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

/// Une position du film, réduite à ce que donne aussi `replay_frame` : points, puis par lieu le contrôle et les unités [uid, camp, Might].
fn position(v: &Json) -> String {
    let us = |l: &Json| l.arr().iter().map(|u| u.arr()).map(|u| format!("{}/{}/{}", u[0].dump(), u[2].dump(), u[3].dump())).collect::<Vec<_>>().join(" ");
    let bfs: Vec<String> = v.g("bfs").arr().iter().map(|b| format!("{} : {}", b.g("c").dump(), us(b.g("u")))).collect();
    format!("{} | {} | {} | {}", v.g("pts").dumps(false), bfs.join(" ; "), us(&v.g("base").arr()[0]), us(&v.g("base").arr()[1]))
}

fn position_reelle(k: i64) -> String {
    let f = j("replay_frame", &[Json::Int(k)]);
    let st = f.g("v").g("st");
    let u = |u: &Json, c: Json| Json::Arr(vec![u.g("u").clone(), u.g("n").clone(), c, u.g("m").clone()]);
    let bfs = st.g("bfs").arr().iter().map(|b| {
        let mut l: Vec<Json> = b.g("u").arr().iter().map(|x| u(x, x.g("c").clone())).collect();
        l.sort_by_key(|x| x.arr()[2].int());
        parse(&format!(r#"{{"c": {}, "u": {}}}"#, b.g("c").dump(), Json::Arr(l).dumps(false))).unwrap()
    });
    let base = (0..2).map(|i| Json::Arr(st.g("p").arr()[i].g("base").arr().iter().map(|x| u(x, Json::Int(i as i64))).collect()));
    let (bfs, base) = (Json::Arr(bfs.collect()), Json::Arr(base.collect()));
    position(&parse(&format!(r#"{{"pts": {}, "bfs": {}, "base": {}}}"#, st.g("pts").dumps(false), bfs.dumps(false), base.dumps(false))).unwrap())
}

/// Réactions du film : [rang du coup qui précède, 0 toi | 1 lui, texte, carte cachée retournée s'il y en a une], dans l'ordre. Rend leur nombre.
fn reactions(film: &[Json]) -> usize {
    let mut n = 0;
    for e in film {
        let l: Vec<&[Json]> = e.g("reac").arr().iter().map(|r| r.arr()).collect();
        for r in &l {
            assert!(r.len() == 3 || r.len() == 4 && r[3].int().is_some(), "{}", e.dumps(false));
            assert!((-1..e.g("coups").arr().len() as i64).contains(&r[0].int().unwrap()), "{}", e.dumps(false));
            assert!(matches!(r[1].int(), Some(0 | 1)) && !r[2].str().unwrap().contains("passe"));
        }
        assert!(l.windows(2).all(|w| w[0][0].int() <= w[1][0].int()));
        n += l.len();
    }
    n
}

/// Shuriken Flip déplace une unité alliée : la revue la nomme (texte) et la donne (`mover`), le journal de la partie ne change pas. Les réactions,
/// que la liste des coups ne contient pas, sont relevées à part.
#[test]
fn unite_deplacee_par_un_sort_et_reactions() {
    let _l = seul();
    let game = partie(5101, 120);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    let (mut vus, mut reac) = (0, 0);
    for (k, coups) in tours(&r, &game).iter().take(6) {
        let x = j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(4), Json::Int(1)]);
        for l in [x.g("moi"), x.g("ia")] {
            let f = l.g("film").arr();
            reac += reactions(f);
            for ((p, v), t) in f[0].g("pas").arr().iter().zip(f[0].g("av").arr()).zip(f[0].g("coups").arr()) {
                if p.g("mover").is_null() {
                    continue;
                }
                vus += 1;
                let unites = v.g("bfs").arr().iter().flat_map(|b| b.g("u").arr()).chain(v.g("base").arr()[0].arr());
                let u = unites.map(|u| u.arr()).find(|u| u[0].int() == p.g("mover").int()).expect("l'unité déplacée est sur le plateau");
                assert_eq!(u[2].int(), Some(0));
                let t = t.str().unwrap();
                assert!(t.starts_with("joue Shuriken Flip (") && t.contains(&format!("déplace {}", u[1].str().unwrap())) && t.contains(" vers "), "{t}");
                assert!(l.g("suite").arr().iter().any(|s| s.str() == Some(t)), "{t} : pas dans la suite");
            }
        }
    }
    assert!(vus > 0, "aucun Shuriken Flip : la partie ne teste plus rien");
    assert!(reac > 0, "aucune réaction : la partie ne teste plus rien");
    assert!(!r.g("log").dumps(false).contains("(déplace") && !r.g("log").dumps(false).contains(", déplace"));
    j("replay_exit", &[]);
}

/// Cartes cachées d'une position du film, par battlefield : [uid, nom, camp].
fn cachees(v: &Json) -> Vec<Vec<(i64, String, i64)>> {
    let c = |x: &Json| (x.arr()[0].int().unwrap(), x.arr()[1].str().unwrap().to_string(), x.arr()[2].int().unwrap());
    v.g("bfs").arr().iter().map(|b| b.g("fd").arr().iter().map(c).collect()).collect()
}

/// Cartes cachées ([Hidden], 811) : le film les montre à leur battlefield, celles de l'adversaire sans leur nom ; un coup ou une réaction qui
/// en retourne une le dit, et désigne une carte présente sur la position d'avant.
#[test]
fn cartes_cachees_visibles_dans_le_film() {
    let _l = seul();
    let (mut posees, mut jouees, mut retournees, mut siennes) = (0, 0, 0, 0);
    let game = partie(5121, 110);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    let mut suites: Vec<(i64, Json)> = tours(&r, &game).into_iter().take(4).collect();
    // jouer une carte cachée pendant son propre tour : personne ne le fait dans cette partie, le coup est choisi exprès
    for (k, _) in decisions(&r) {
        let v = j("replay_frame", &[Json::Int(k)]).g("v").clone();
        let miennes: Vec<i64> = v.g("st").g("bfs").arr().iter().flat_map(|b| b.g("fdus").arr()).filter_map(|u| u.int()).collect();
        let i = v.g("dec").g("options").arr().iter().position(|o| o.g("k").str() == Some("play") && miennes.contains(&o.g("src").int().unwrap_or(-1)));
        if let Some(i) = i.filter(|_| v.g("dec").g("kind").str() == Some("main")) {
            suites.push((k, parse(&format!("[[{k}, {i}]]")).unwrap()));
        }
    }
    println!("{} tours joués", suites.len());
    for (k, coups) in suites.iter().take(16) {
        let x = j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(2), Json::Int(1)]);
        for l in [x.g("moi"), x.g("ia")] {
            let f = l.g("film").arr();
            let (av, pas, txt) = (f[0].g("av").arr(), f[0].g("pas").arr(), f[0].g("coups").arr());
            for c in av.iter().chain(f).flat_map(cachees).flatten() {
                assert_eq!(c.1 == "?", c.2 == 1, "nom d'une carte cachée : {c:?}");
                siennes += c.2;
            }
            for (i, (p, t)) in pas.iter().zip(txt).enumerate() {
                let (t, src) = (t.str().unwrap(), p.g("src").int());
                let la = |v: &Json| cachees(v).iter().position(|b| b.iter().any(|c| Some(c.0) == src));
                match p.g("k").str() {
                    Some("hide") => {
                        assert_eq!(la(&av[i]), None);
                        let apres = av.get(i + 1).unwrap_or(&f[0]);
                        // une réaction peut la défausser avant le coup suivant : la perte du battlefield (811.1.d)
                        posees += (la(apres).map(|b| b as i64) == p.g("loc").int()) as usize;
                    }
                    Some("play") => {
                        assert_eq!(la(&av[i]).is_some(), t.contains("(carte cachée"), "{t}");
                        jouees += la(&av[i]).is_some() as usize;
                    }
                    _ => assert!(!t.contains("carte cachée")),
                }
            }
            for e in f {
                for q in e.g("reac").arr().iter().map(|q| q.arr()) {
                    assert_eq!(q.len() == 4, q[2].str().unwrap().contains("(carte cachée"), "{}", q[2].dump());
                    retournees += (q.len() == 4) as usize;
                }
            }
            // la réponse adverse : ce qu'il cache n'est pas nommé
            for t in f[1].g("coups").arr().iter().map(|t| t.str().unwrap()).filter(|t| t.starts_with("cache ")) {
                assert!(t.starts_with("cache une carte à "), "{t}");
            }
        }
    }
    j("replay_exit", &[]);
    println!("posées {posees}, jouées {jouees}, retournées en réaction {retournees}, positions avec une carte adverse {siennes}");
    assert!(posees > 0 && jouees > 0 && retournees > 0 && siennes > 0, "les parties ne testent plus rien");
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
            // mon tour coup par coup : une position et un coup par texte ; la première position est celle de la partie
            let (n, av) = (f[0].g("coups").arr().len(), f[0].g("av").arr());
            assert_eq!((av.len(), f[0].g("pas").arr().len()), (n, n));
            assert!(f[1..].iter().all(|e| e.g("av").is_null() && e.g("pas").is_null()));
            assert_eq!(position(&av[0]), position_reelle(*k), "image {k}");
            reactions(f);
            for w in f.windows(2) {
                assert!((0..2).all(|i| w[1].g("pts").arr()[i].int() >= w[0].g("pts").arr()[i].int()), "les points ne baissent pas");
            }
        }
        assert_eq!(x.dumps(false), j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(6), Json::Int(2)]).dumps(false), "même graine, même film");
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

/// « Ce que ça change » (`change`) : dans deux mondes, un fait doit y être vrai avec une suite et faux avec l'autre, donc se relire dans le monde
/// montré par le film : battlefield tenu, unité du début du tour (uid) absente du plateau. Et rien de ce qui se voit au film avec un écart de 2
/// n'est inventé. Le film demandé est celui d'un des deux mondes (`tirage`), pas celui de la vraie partie. `mieux` : mondes où ta suite passe devant, puis à égalité.
#[test]
fn ce_que_ca_change_se_relit_dans_le_film() {
    let _l = seul();
    let game = partie(5101, 120);
    let r = j("replay_load", &[Json::Str(game.dump())]);
    let (mut bfs, mut unites, mut tard) = (0, 0, 0);
    for (k, coups) in tours(&r, &game).iter().take(10) {
        let x = j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(2), Json::Int(1), Json::Int(0)]);
        let (moi, ia) = (x.g("moi"), x.g("ia"));
        if x.g("meme").truthy() {
            assert!(moi.g("change").is_null() && moi.g("mieux").is_null());
            continue;
        }
        let m: Vec<i64> = moi.g("mieux").arr().iter().map(|x| x.int().unwrap()).collect();
        assert!(m.len() == 2 && m[0] >= 0 && m[1] >= 0 && m[0] + m[1] <= 2, "{m:?}");
        let d = moi.g("d").g("p").arr()[0].num().unwrap();
        assert!((m[0] == 2 && d > 0.0) || (m[1] == 2 && d == 0.0) || (m[0] + m[1] == 0 && d < 0.0) || m[0] == 1 || m[1] == 1, "{m:?} pour un écart de {d}");
        let debut = &ia.g("film").arr()[0].g("av").arr()[0];
        for f in moi.g("change").arr() {
            let f = f.arr();
            let (e, camp, nom, place) = (f[0].int().unwrap() as usize, f[2].int().unwrap(), f[3].str().unwrap(), f[4].int().unwrap());
            let (a, b) = (f[5].int().unwrap(), f[6].int().unwrap());
            assert_eq!((a - b).abs(), 2, "un écart d'un monde sur deux ne passe pas la moitié : {}", f[3].dump());
            let vrai = |c: &Json| -> bool {
                let v = &c.g("film").arr()[e];
                if f[1].str() == Some("b") {
                    return v.g("bfs").arr().get(place as usize).is_some_and(|b| b.g("c").int() == Some(camp));
                }
                let la = |v: &Json| -> Vec<Json> { v.g("bfs").arr().iter().flat_map(|b| b.g("u").arr()).chain(v.g("base").arr().iter().flat_map(|b| b.arr())).cloned().collect() };
                let pareils: Vec<Json> = la(debut).into_iter().filter(|u| u.arr()[1].str() == Some(nom) && u.arr()[2].int() == Some(camp)).collect();
                assert_eq!(pareils.len() as i64, place, "{nom}");
                let reste = la(v);
                pareils.iter().any(|u| !reste.iter().any(|w| w.arr()[0].int() == u.arr()[0].int()))
            };
            assert_eq!((vrai(moi), vrai(ia)), (a == 2, b == 2), "image {k}, étape {e} : {}", f[3].dump());
            if f[1].str() == Some("b") { bfs += 1 } else { unites += 1 }
            tard += e;
        }
    }
    assert!(bfs > 0 && unites > 0 && tard > 0, "{bfs} battlefields, {unites} unités, {tard} après la réponse : la partie ne teste plus rien");
    j("replay_exit", &[]);
}

/// Une suite qui s'arrête avant « finir le tour » (partie finie pendant ton tour) : le réseau finit le tour, et ces coups-là portent le rang -1.
/// Les coups adverses du film sont écrits de ton point de vue : ta carte visée est « à toi », jamais « adverse ».
#[test]
fn coups_ajoutes_par_l_ia_et_cibles_a_toi() {
    let _l = seul();
    let rangs = |c: &Json| c.g("film").arr()[0].g("no").arr().iter().map(|x| x.int().unwrap()).collect::<Vec<i64>>();
    let (mut ajoutes, mut a_toi) = (0, 0);
    let game = parse(include_str!("data/battlefield_ajoute.json")).unwrap();
    let r = j("replay_load", &[Json::Str(game.dump())]);
    for (k, coups) in &tours(&r, &game) {
        let l = coups.arr();
        let x = j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(2), Json::Int(1), Json::Int(0)]);
        for c in [x.g("moi"), x.g("ia")] {
            let no = rangs(c);
            assert_eq!(no.len(), c.g("film").arr()[0].g("pas").arr().len());
            assert!(no.iter().all(|i| (0..c.g("pas").arr().len() as i64).contains(i)) && no.windows(2).all(|w| w[0] < w[1]), "suite entière : {no:?}");
            for e in [1, 3] {
                for t in c.g("film").arr()[e].g("coups").arr() {
                    let t = t.str().unwrap();
                    assert!(!t.contains(" adverse"), "{t}");
                    a_toi += t.contains("(à toi)") as usize;
                }
            }
        }
        if l.len() < 2 {
            continue;
        }
        let x = j("replay_turn", &[Json::Int(*k), Json::Arr(l[..l.len() - 1].to_vec()), Json::Int(2), Json::Int(1), Json::Int(0)]);
        let no = rangs(x.g("moi"));
        let n = no.iter().filter(|&&i| i >= 0).count();
        assert!(n < no.len() && no[n..].iter().all(|&i| i == -1) && no[..n].iter().all(|&i| i >= 0), "{no:?}");
        ajoutes += no.len() - n;
    }
    assert!(ajoutes > 0 && a_toi > 0, "{ajoutes} coups ajoutés, {a_toi} cibles à toi : la partie ne teste plus rien");
    j("replay_exit", &[]);
}

/// « Le coup qui coûte » (`cout`), contrôlé là où la réponse est connue : le tour de l'IA coupé au rang j par « finir le tour ». S'il est signalé et que
/// la page parle, elle désigne ce rang et le coup que l'IA jouait là. Rang 0 : finir tout de suite ; rang 1 : quand mon premier coup est le sien.
#[test]
fn le_coup_qui_coute_est_celui_ou_le_tour_de_l_ia_est_coupe() {
    let _l = seul();
    let (mut signales, mut dits, mut muets) = (0, [0, 0], 0);
    for game in [parse(include_str!("data/battlefield_ajoute.json")).unwrap(), partie(5101, 120)] {
        let r = j("replay_load", &[Json::Str(game.dump())]);
        for (k, coups) in tours(&r, &game).iter().take(6) {
            let l = coups.arr();
            for rang in 0..2.min(l.len()) {
                let image = l[rang].arr()[0].clone();
                let f = j("replay_frame", &[image.clone()]);
                let fin = f.g("v").g("dec").g("options").arr().iter().position(|o| o.g("k").str() == Some("end")).unwrap();
                let mut coupe = l[..rang].to_vec();
                coupe.push(Json::Arr(vec![image, fin.into()]));
                let x = j("replay_turn", &[Json::Int(*k), Json::Arr(coupe), Json::Int(12), Json::Int(1)]);
                let (moi, ia) = (x.g("moi"), x.g("ia"));
                let c = moi.g("cout");
                let (p, loin) = (moi.g("d").g("p").arr(), moi.g("dloin").arr());
                let net = |x: &[Json], seuil: f64| x[0].num().unwrap() <= -seuil && -x[0].num().unwrap() >= 2.0 * x[1].num().unwrap();
                if x.g("meme").truthy() || !net(p, 0.041) || !net(loin, 0.021) {
                    // sous les seuils (au millième près) : rien n'est dit
                    assert!(c.is_null() || net(p, 0.039), "{}", c.dumps(false));
                    muets += c.is_null() as usize;
                    continue;
                }
                if rang == 1 && moi.g("pas").arr()[0].dumps(false) != ia.g("pas").arr()[0].dumps(false) {
                    continue;
                }
                signales += 1;
                if c.is_null() {
                    continue;
                }
                dits[rang] += 1;
                assert_eq!(c.g("i").int(), Some(rang as i64), "image {k} : {}", c.dumps(false));
                assert_eq!((c.g("moi").str(), c.g("ia").dumps(false)), (Some("termine son tour"), ia.g("suite").arr()[rang].dumps(false)), "image {k}");
                let d: Vec<f64> = c.g("d").arr().iter().map(|x| x.num().unwrap()).collect();
                assert!(d[0] >= 0.04 && d[0] >= 2.0 * d[1] && d[0] >= -p[0].num().unwrap() / 2.0 - 0.001, "{d:?}");
            }
        }
        j("replay_exit", &[]);
    }
    assert!(dits[0] > 3 && dits[1] > 0 && muets > 0 && (dits[0] + dits[1]) * 2 >= signales, "{dits:?} dits sur {signales} signalés, {muets} muets");
}

/// Les gardes du « coup qui coûte » : confirmé dans des mondes neufs (règle 2), contre la meilleure des deux suites de comparaison, et tu si un coup
/// de l'une des trois suites est devenu impossible dans plus d'un monde sur dix.
#[test]
fn le_coup_qui_coute_se_confirme_dans_des_mondes_neufs() {
    for base in [17, 1_007_939, 471_000_043] {
        let mut r = PyRandom::new(base);
        let jugement: Vec<i128> = (0..48).map(|_| r.getrandbits(30) as i128).collect();
        let [reperes, neufs] = mondes_du_coup(base);
        assert_eq!((reperes.len(), neufs.len()), (12, 48));
        assert!(neufs.iter().all(|m| !reperes.contains(m) && !jugement.contains(m)), "base {base} : la confirmation reprend des mondes déjà vus");
        assert!(reperes.iter().all(|m| !jugement.contains(m)), "base {base} : le repérage reprend des mondes du jugement");
    }
    let [a, haut, bas] = [0.60, 0.50, 0.30].map(|p| vec![p; 48]);
    let d = |b: &[f64], c: &[f64]| cout_confirme((&a, 0), (b, 0), (c, 0), 0.1).map(|(m, e)| ((m * 1000.0).round(), (e * 1000.0).round()));
    assert_eq!((d(&haut, &bas), d(&bas, &haut)), (Some((100.0, 0.0)), Some((100.0, 0.0))), "écart à la meilleure des deux suites, pas à l'autre");
    assert_eq!((d(&a, &bas), d(&bas, &a)), (None, None), "l'une des deux fait aussi bien : rien à dire");
    for i in 0..3 {
        let saute = |n: usize| [0, 1, 2].map(|j| if i == j { n } else { 0 });
        let dit = |s: [usize; 3]| cout_confirme((&a, s[0]), (&haut, s[1]), (&bas, s[2]), 0.1).is_some();
        assert!(dit(saute(4)) && !dit(saute(5)), "suite {i} : muet au-delà d'un monde sur dix");
    }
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

/// « Jouer autour » (`juge::parade`) : la probabilité est celle d'un tirage sans remise, comptée ici main par main.
#[test]
fn probabilite_qu_il_ait_la_carte() {
    use riftbound::juge::Inconnues;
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

/// Ce que j'ai vraiment fait à chacun de mes tours, coups repris (« Reprendre ») exclus : (première image, [[image, coup], …], par coup « main » mes
/// réactions autres que passer).
fn tours_gardes(r: &Json, game: &Json) -> Vec<(i64, Json, Vec<Vec<String>>)> {
    let (mut garde, mut n): (Vec<(usize, bool, Json)>, usize) = (vec![], 0);
    for m in game.g("moves").arr() {
        match m.arr()[0].str() {
            Some("undo") => {
                let q = garde.iter().rposition(|x| x.1).unwrap();
                garde.truncate(q);
            }
            Some(t @ ("act" | "ans")) => {
                garde.push((n, t == "act", m.arr()[1].clone()));
                n += 1;
            }
            _ => {}
        }
    }
    let mut out: Vec<(i64, i64, Vec<Json>, Vec<Vec<String>>)> = vec![];
    for (d, _, i) in garde.iter().filter(|x| x.1) {
        let k = r.g("mine").arr()[*d].arr()[0].int().unwrap();
        let f = j("replay_frame", &[Json::Int(k)]);
        let v = f.g("v");
        if v.g("st").g("tp").int() != Some(0) {
            continue;
        }
        let (t, o) = (v.g("st").g("t").int().unwrap(), &v.g("dec").g("options").arr()[i.int().unwrap() as usize]);
        if v.g("dec").g("kind").str() == Some("main") {
            if out.last().is_none_or(|x| x.0 != t) {
                out.push((t, k, vec![], vec![]));
            }
            let x = out.last_mut().unwrap();
            x.2.push(Json::Arr(vec![k.into(), i.clone()]));
            x.3.push(vec![]);
        } else if o.g("k").str() != Some("pass") && out.last().is_some_and(|x| x.0 == t) {
            out.last_mut().unwrap().3.last_mut().unwrap().push(o.g("label").str().unwrap().to_string());
        }
    }
    out.into_iter().map(|(_, k, c, re)| (k, Json::Arr(c), re)).collect()
}

/// « Ton tour » est celui de la partie (2026-12-31, partie de l'utilisateur : « il ne fait pas du tout le tour que je fais ») : mêmes coups, mes
/// réactions, mes réponses (cibles, runes) et celles de l'adversaire. La position avant chaque coup est celle du rejeu. Le dernier tour gagne 8 à 6 ;
/// il était montré perdu, et noté 23 %, parce que l'IA choisissait mes réactions et que les cartes adverses étaient tirées au hasard.
#[test]
fn ton_tour_est_celui_de_la_partie() {
    let _l = seul();
    let game = parse(include_str!("data/tour_fidele.json")).unwrap();
    let r = j("replay_load", &[Json::Str(game.dump())]);
    assert!(r.g("desync").is_null() && r.g("same").truthy());
    let ts = tours_gardes(&r, &game);
    assert_eq!(ts.len(), 7);
    let mut reac = 0;
    for (n, (k, coups, reactions)) in ts.iter().enumerate() {
        let x = j("replay_turn", &[Json::Int(*k), coups.clone(), Json::Int(12), Json::Int(1)]);
        let (moi, f) = (x.g("moi"), &x.g("moi").g("film").arr()[0]);
        let no: Vec<i64> = f.g("no").arr().iter().map(|i| i.int().unwrap()).collect();
        assert_eq!(no, (0..coups.arr().len() as i64).collect::<Vec<_>>(), "image {k} : tous mes coups, et rien d'autre");
        for (v, c) in f.g("av").arr().iter().zip(coups.arr()) {
            let i = c.arr()[0].int().unwrap();
            assert_eq!(position(v), position_reelle(i), "image {i}");
        }
        for (c, l) in reactions.iter().enumerate() {
            let vus: Vec<&str> = f.g("reac").arr().iter().map(|r| r.arr()).filter(|r| r[1].int() == Some(0) && r[0].int() == Some(c as i64)).map(|r| r[2].str().unwrap()).collect();
            assert_eq!(vus.len(), l.len(), "image {k}, coup {c} : {vus:?} au lieu de {l:?}");
            for (a, b) in vus.iter().zip(l) {
                let carte = |s: &str| s.split(" (").next().unwrap().to_string();
                assert!(carte(a) == carte(b) || b.starts_with("Retreat : Akali") && a.starts_with("active Akali"), "{a} au lieu de {b}");
            }
            reac += l.len();
        }
        if n + 1 == ts.len() {
            assert_eq!((f.g("fin").int(), f.g("pts").dumps(false)), (Some(0), "[8, 6]".to_string()));
            println!("dernier tour : {}", moi.g("p").dumps(false));
        }
    }
    assert_eq!(reac, 5, "mes réactions : deux Retreat, En Garde, deux Defy");
    j("replay_exit", &[]);
}
