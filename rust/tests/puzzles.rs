//! Puzzles Akali contre Master Yi (`riftbound/puzzles/puzzles.json`, 2026-12-18) : chaque puzzle est une position du
//! bac à sable de la table (`train::bac_new`), ouverte par un lien `#pos=` depuis la page des puzzles. Ce test vérifie,
//! sur le vrai moteur :
//! - que chaque position se pose (cartes modélisées, zones, battlefields demandés, joueur actif en phase principale) ;
//! - que la solution annoncée se joue et atteint l'objectif contre les défenses écrites (les deux camps joués par le
//!   script : `verif`, `attendu: true`), et que les pièges décrits dans la leçon échouent (`attendu: false`) ;
//! - que la ligne jouée contre l'IA de la table (`contre_ia`) se joue de bout en bout et atteint l'objectif.
//!
//! Coups du script : `"0:texte"` = le joueur 1 (place 0) choisit l'option dont le libellé contient « texte » ;
//! `"1:texte"` = le joueur 2 ; `"*:texte"` = le joueur qui décide ; `"0>texte"` = chacun passe jusqu'à ce que « texte » soit proposé au joueur 1, qui le joue ; `"~"` = chacun passe tant que « passe » est possible ; `"0?texte"` = réponse à une question ; préfixe `=` devant le texte : ce coup doit être le seul possible ; suffixe `#Nom` = l'unité déplacée par l'option
//! (champ `mover`) s'appelle Nom. Un coup qui n'existe pas fait échouer le test (avec la liste des options).
//! `RB_PZ_TRACE=1` imprime chaque décision.
use riftbound::json::{parse, Json};
use riftbound::train::call;

const PUZZLES: &str = include_str!("../../riftbound/puzzles/puzzles.json");

fn trace() -> bool {
    std::env::var("RB_PZ_TRACE").is_ok()
}

fn step() -> Json {
    parse(&call("step", &[]).unwrap()).unwrap()
}

/// avance tant que l'IA calcule
fn settle(mut v: Json) -> Json {
    for _ in 0..500 {
        if !v.g("busy").truthy() {
            return v;
        }
        v = step();
    }
    panic!("la partie n'avance plus");
}

/// nom de l'unité d'uid `u` (plateau)
fn unit_name(v: &Json, u: i64) -> String {
    let st = v.g("st");
    let mut all: Vec<&Json> = vec![];
    for p in st.g("p").arr() {
        all.extend(p.g("base").arr().iter());
    }
    for b in st.g("bfs").arr() {
        all.extend(b.g("u").arr().iter());
    }
    all.iter().find(|x| x.g("u").int() == Some(u)).and_then(|x| x.g("n").str()).unwrap_or("?").to_string()
}

fn options_txt(v: &Json) -> String {
    if !v.g("ask").is_null() {
        return format!("question « {} » : {}", v.g("ask").g("title").str().unwrap_or(""), v.g("ask").g("options").dumps(false));
    }
    v.g("dec").g("options").arr().iter().map(|o| o.g("label").str().unwrap_or("").to_string()).collect::<Vec<_>>().join(" | ")
}

/// joue un coup du script ; renvoie la vue suivante
fn play(mut v: Json, mv: &str, ctx: &str) -> Json {
    if mv == "~" {
        // tout le monde passe, tant que « passe » est possible (fin du showdown, de la chaîne)
        for _ in 0..40 {
            if v.g("ask").g("kind").str() == Some("trigger_order") {
                // ordre de déclenchements simultanés (383.3.d) : sans effet sur ces exercices, premier choix
                v = settle(parse(&call("answer", &[Json::Int(0)]).unwrap()).unwrap());
                continue;
            }
            let has = v.g("ask").is_null() && v.g("dec").g("options").arr().iter().any(|o| o.g("label").str() == Some("passe"));
            if !has {
                return v;
            }
            v = play(v, "*:passe", ctx);
        }
        panic!("{ctx} : « ~ » ne finit pas");
    }
    if let Some((seat, txt)) = mv.split_once('>') {
        // « 0>texte » : chacun passe jusqu'à ce que l'option « texte » soit proposée au joueur 1, qui la joue
        for _ in 0..60 {
            let has = v.g("ask").is_null() && v.g("dec").g("options").arr().iter().any(|o| o.g("label").str().unwrap_or("").contains(txt));
            if has {
                return play(v, &format!("{seat}:{txt}"), ctx);
            }
            if v.g("dec").g("options").arr().iter().any(|o| o.g("label").str() == Some("termine son tour")) && v.g("me").int() == seat.parse().ok() {
                panic!("{ctx} : « {txt} » n'est jamais proposé : le tour revient au joueur {} sans ({})", seat, options_txt(&v));
            }
            v = play(v, "*:passe", ctx);
        }
        panic!("{ctx} : « {mv} » ne finit pas");
    }
    let (seat, ask, rest) = match (mv.get(..1), mv.get(1..2)) {
        (Some(s), Some(":")) => (s.parse::<i64>().unwrap_or(-1), false, &mv[2..]),
        (Some(s), Some("?")) => (s.parse::<i64>().unwrap_or(-1), true, &mv[2..]),
        _ => panic!("{ctx} : coup mal écrit « {mv} »"),
    };
    // « =texte » : ce coup est le seul possible (l'adversaire n'a rien d'autre)
    let (rest, seul) = match rest.strip_prefix('=') {
        Some(r) => (r, true),
        None => (rest, false),
    };
    let (txt, mover) = match rest.split_once('#') {
        Some((t, m)) => (t, Some(m)),
        None => (rest, None),
    };
    let seat = if seat < 0 { v.g("me").int().unwrap_or(0) } else { seat };
    assert_eq!(v.g("me").int(), Some(seat), "{ctx} : « {mv} » attendu du joueur {}, mais c'est au joueur {} ({})", seat + 1, v.g("me").int().unwrap_or(-1) + 1, options_txt(&v));
    if trace() {
        println!("    [{}] {}  ⇒ {mv}", seat + 1, options_txt(&v));
    }
    if ask {
        assert!(!v.g("ask").is_null(), "{ctx} : question attendue pour « {mv} », options : {}", options_txt(&v));
        let i = v.g("ask").g("options").arr().iter().position(|o| o.str().unwrap_or("").contains(txt));
        let i = i.unwrap_or_else(|| panic!("{ctx} : réponse « {txt} » introuvable : {}", options_txt(&v)));
        return settle(parse(&call("answer", &[Json::Int(i as i64)]).unwrap()).unwrap());
    }
    assert!(v.g("ask").is_null(), "{ctx} : question inattendue avant « {mv} » : {}", options_txt(&v));
    let o = v.g("dec").g("options").arr().iter().find(|o| {
        o.g("label").str().unwrap_or("").contains(txt) && mover.is_none_or(|m| o.g("mover").int().is_some_and(|u| unit_name(&v, u) == m))
    });
    let o = o.unwrap_or_else(|| panic!("{ctx} : coup « {mv} » introuvable. Options : {}", options_txt(&v)));
    assert!(!seul || v.g("dec").g("options").arr().len() == 1, "{ctx} : « {mv} » devait être le seul coup possible : {}", options_txt(&v));
    settle(parse(&call("act", &[o.g("i").clone()]).unwrap()).unwrap())
}

/// unités de la place `p` sur le plateau : (nom, battlefield ou None pour la base)
fn units(v: &Json, p: i64) -> Vec<(String, Option<usize>)> {
    let st = v.g("st");
    let mut out: Vec<(String, Option<usize>)> =
        st.g("p").arr()[p as usize].g("base").arr().iter().map(|u| (u.g("n").str().unwrap_or("").to_string(), None)).collect();
    for (i, b) in st.g("bfs").arr().iter().enumerate() {
        for u in b.g("u").arr() {
            if u.g("c").int() == Some(p) {
                out.push((u.g("n").str().unwrap_or("").to_string(), Some(i)));
            }
        }
    }
    out
}

/// l'objectif `but` est-il atteint dans la vue `v` ? (raison si non)
fn goal(v: &Json, but: &Json) -> Result<(), String> {
    let bfs = v.g("st").g("bfs").arr();
    if let Json::Arr(c) = but.g("ctrl") {
        let (b, p) = (c[0].int().unwrap() as usize, c[1].int());
        if bfs[b].g("c").int() != p {
            return Err(format!("{} contrôlé par {:?}", bfs[b].g("n").str().unwrap_or(""), bfs[b].g("c").int()));
        }
    }
    if let Json::Arr(c) = but.g("sur_bf") {
        // unité vivante, sur un battlefield que son camp contrôle
        let (p, n) = (c[0].int().unwrap(), c[1].str().unwrap());
        let ok = units(v, p).iter().any(|(m, b)| m == n && b.is_some_and(|b| bfs[b].g("c").int() == Some(p)));
        if !ok {
            return Err(format!("{n} n'est pas sur un battlefield contrôlé par le joueur {} : {:?}", p + 1, units(v, p)));
        }
    }
    if let Json::Arr(c) = but.g("vivant") {
        let (p, n) = (c[0].int().unwrap(), c[1].str().unwrap());
        if !units(v, p).iter().any(|(m, _)| m == n) {
            return Err(format!("{n} est mort : {:?}", units(v, p)));
        }
    }
    if let Json::Arr(c) = but.g("unites") {
        let (p, n) = (c[0].int().unwrap(), c[1].int().unwrap() as usize);
        if units(v, p).len() != n {
            return Err(format!("{} unités au lieu de {n} : {:?}", units(v, p).len(), units(v, p)));
        }
    }
    Ok(())
}

fn with_ai(pos: &Json, ai: [Json; 2]) -> String {
    let mut s = pos.clone();
    s.set("ai", Json::Arr(ai.to_vec()));
    s.dumps(false)
}

fn run(spec: &str, coups: &[Json], ctx: &str) -> Json {
    call("bac_new", &[Json::Str(spec.into())]).unwrap_or_else(|e| panic!("{ctx} : position refusée : {e}"));
    let mut v = settle(step());
    for c in coups {
        v = play(v, c.str().unwrap(), ctx);
    }
    if trace() {
        println!("    fin : {}  joueur {} : {}", options_txt(&v), v.g("me").int().unwrap_or(-1) + 1, v.g("st").g("bfs").dumps(false));
    }
    v
}

#[test]
fn puzzles_sur_le_vrai_moteur() {
    let all = parse(PUZZLES).expect("puzzles.json illisible");
    let mut n = 0;
    for pz in all.arr() {
        let id = pz.g("id").str().unwrap();
        let pos = pz.g("position");
        let z = pz.g("z").int().expect("z : place jugée");
        // la position telle que la page l'ouvre : place jugée humaine, l'autre jouée par l'IA
        assert!(pos.g("ai").arr()[z as usize].is_null(), "{id} : la place jugée doit être humaine");
        let m = parse(&call("bac_new", &[Json::Str(pos.dumps(false))]).unwrap_or_else(|e| panic!("{id} : position refusée : {e}"))).unwrap();
        assert_eq!(m.g("bf").dumps(false), pos.g("bf").dumps(false), "{id} : battlefields");
        if trace() {
            println!("== {id}");
        }
        // lignes écrites (les deux camps joués par le script)
        for vf in pz.g("verif").arr() {
            let ctx = format!("{id} / {}", vf.g("nom").str().unwrap_or(""));
            let v = run(&with_ai(pos, [Json::Null, Json::Null]), vf.g("coups").arr(), &ctx);
            let r = goal(&v, vf.g("but"));
            let attendu = vf.g("attendu").truthy();
            if trace() {
                println!("  {ctx} : {:?}", r);
            }
            assert_eq!(r.is_ok(), attendu, "{ctx} : objectif {} ({r:?})", if attendu { "non atteint" } else { "atteint alors que la ligne doit échouer" });
            n += 1;
        }
        // contre l'IA de la table, telle que la page l'ouvre
        let ia = pz.g("contre_ia");
        if !ia.is_null() {
            let ctx = format!("{id} / contre l'IA");
            let v = run(&pos.dumps(false), ia.g("coups").arr(), &ctx);
            let r = goal(&v, ia.g("but"));
            if trace() {
                println!("  {ctx} : {:?}", r);
            }
            assert!(r.is_ok(), "{ctx} : objectif non atteint ({r:?})");
            n += 1;
        }
    }
    assert!(n >= 12, "{n} lignes vérifiées");
}
