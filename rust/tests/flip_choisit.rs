//! Shuriken Flip : « Deal 2 to up to one enemy unit at a battlefield, then move a friendly unit. » L'unité déplacée est
//! une cible (355.10), choisie quand le sort est mis en chaîne (355.14.b) : Irelia, Fervent (« When you choose or ready
//! me, give me +1 might this turn ») se déclenche (383.4.b). Position du bac à sable, comme la table l'ouvre.
use riftbound::json::{parse, Json};
use riftbound::train::call;

/// Akali (place 0) commence, Shuriken Flip dans `zone` ; Irelia et un Lonely Poro en base, un Pit Rookie adverse au Sigil.
fn position(zone: &str) -> Json {
    let spec = format!(
        r#"{{"seed":1,"first":0,"decks":["akali-g2","yi-bladesman_ekpilot_rq-singapore_3rd"],
        "bf":["Sigil of the Storm","Grove of the God-Willow"],"ai":[null,null],"p":[
        {{"{zone}":["Shuriken Flip"],"base":["Irelia, Fervent","Lonely Poro"],"bfs":[[],[]],"runes":["Fury","Fury","Fury"]}},
        {{"hand":[],"base":[],"bfs":[["Pit Rookie"],[]],"runes":[]}}]}}"#
    );
    call("bac_new", &[Json::Str(spec)]).expect("position refusée");
    settle()
}

fn settle() -> Json {
    for _ in 0..500 {
        let v = parse(&call("step", &[]).unwrap()).unwrap();
        if !v.g("busy").truthy() {
            return v;
        }
    }
    panic!("la partie n'avance plus");
}

/// joue la première option qui passe `f` ; aux questions (rune à recycler), répond le premier choix
fn joue(v: &Json, quoi: &str, f: impl Fn(&Json) -> bool) -> Json {
    let i = v.g("dec").g("options").arr().iter().position(f).unwrap_or_else(|| panic!("{quoi} absent"));
    let mut r = parse(&call("act", &[Json::Int(i as i64)]).unwrap()).unwrap();
    while r.g("ask").truthy() {
        r = parse(&call("answer", &[Json::Int(0)]).unwrap()).unwrap();
    }
    settle()
}

fn contient(o: &Json, txt: &str) -> bool {
    o.g("label").str().is_some_and(|l| l.contains(txt))
}

/// l'unité `nom` d'Akali, où qu'elle soit
fn unite(v: &Json, nom: &str) -> Json {
    let st = v.g("st");
    let mut us: Vec<Json> = st.g("p").arr()[0].g("base").arr().to_vec();
    for b in st.g("bfs").arr() {
        us.extend(b.g("u").arr().iter().cloned());
    }
    us.iter().find(|u| u.g("n").str() == Some(nom)).unwrap_or_else(|| panic!("{nom} absente")).clone()
}

/// joue Shuriken Flip sans cible ennemie, en déplaçant `nom` au second battlefield (vide) ; Might d'Irelia avant et après
fn flip(zone: &str, nom: &str) -> (i64, i64) {
    let might = |v: &Json| unite(v, "Irelia, Fervent").g("m").int().unwrap();
    let v = position(zone);
    let (avant, uid) = (might(&v), unite(&v, nom).g("u").int().expect("uid"));
    let mut v = joue(&v, "Shuriken Flip", |o| contient(o, "Shuriken Flip (") && contient(o, "vers Grove") && !contient(o, "cible") && o.g("mover").int() == Some(uid));
    for _ in 0..6 {
        if v.g("st").g("chain").arr().is_empty() {
            break;
        }
        v = joue(&v, "passe", |o| contient(o, "passe"));
    }
    assert!(v.g("st").g("bfs").arr()[1].g("u").arr().iter().any(|u| u.g("u").int() == Some(uid)), "{nom} déplacée");
    (avant, might(&v))
}

#[test]
fn irelia_deplacee_est_choisie() {
    let (avant, apres) = flip("hand", "Irelia, Fervent");
    assert_eq!(apres, avant + 1, "choisie par Shuriken Flip : +1 might");
}

#[test]
fn irelia_choisie_aussi_avec_flow() {
    let (avant, apres) = flip("trash", "Irelia, Fervent");
    assert_eq!(apres, avant + 1, "choisie par Shuriken Flip (Flow) : +1 might");
}

#[test]
fn autre_unite_deplacee_ne_declenche_pas_irelia() {
    let (avant, apres) = flip("hand", "Lonely Poro");
    assert_eq!(apres, avant);
}
