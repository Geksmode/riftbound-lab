//! Akali, Rogue Assassin au tour adverse : « [Action][>] [E]: If it's your turn, move a friendly unit in a showdown to
//! base and if I'm [Empowered], ready it. » « If it's your turn » ne conditionne que les instructions, à la résolution
//! (135.2.b.5.b, qui cite cette carte) ; l'unité est choisie dès la mise en chaîne (355.8). La légende s'active donc
//! aussi au tour adverse : rien ne bouge, mais l'unité est choisie (383.4.b) et Irelia, Fervent (« When you choose or
//! ready me, give me +1 might this turn ») gagne +1. Position du bac à sable, comme la table l'ouvre.
use riftbound::json::{parse, Json};
use riftbound::train::call;

/// `first` commence (tour en cours) ; Akali (place 0) a Irelia sur le battlefield 0, Yi (place 1) un Pit Rookie en base.
fn position(first: usize, akali_bf: &str, akali_base: &str, yi_bf: &str, yi_base: &str) -> Json {
    let q = |s: &str| if s.is_empty() { "[]".to_string() } else { format!("[\"{s}\"]") };
    let spec = format!(
        r#"{{"seed":1,"first":{first},"decks":["akali-g2","yi-bladesman_ekpilot_rq-singapore_3rd"],
        "bf":["Sigil of the Storm","Grove of the God-Willow"],"ai":[null,null],"p":[
        {{"hand":[],"base":{},"bfs":[{},[]],"runes":[]}},{{"hand":[],"base":{},"bfs":[{},[]],"runes":[]}}]}}"#,
        q(akali_base), q(akali_bf), q(yi_base), q(yi_bf)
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

fn labels(v: &Json) -> Vec<String> {
    v.g("dec").g("options").arr().iter().map(|o| o.g("label").str().unwrap_or("").to_string()).collect()
}

fn joue(v: &Json, txt: &str) -> Json {
    let l = labels(v);
    let i = l.iter().position(|x| x.contains(txt)).unwrap_or_else(|| panic!("« {txt} » absent : {l:?}"));
    call("act", &[Json::Int(i as i64)]).unwrap();
    settle()
}

/// passe (les deux camps) jusqu'à ce que `txt` soit proposé
fn jusqu_a(mut v: Json, txt: &str) -> Json {
    for _ in 0..10 {
        if labels(&v).iter().any(|x| x.contains(txt)) {
            return v;
        }
        v = joue(&v, "passe");
    }
    panic!("« {txt} » jamais proposé : {:?}", labels(&v));
}

fn irelia(v: &Json, zone: &str) -> Option<Json> {
    let l = if zone == "base" { v.g("st").g("p").arr()[0].g("base").clone() } else { v.g("st").g("bfs").arr()[0].g("u").clone() };
    l.arr().iter().find(|u| u.g("n").str() == Some("Irelia, Fervent")).cloned()
}

#[test]
fn tour_adverse_choisit_sans_deplacer() {
    let v = position(1, "Irelia, Fervent", "", "", "Pit Rookie");
    let v = joue(&v, "Pit Rookie vers Sigil");
    let v = jusqu_a(v, "Retreat");
    let avant = irelia(&v, "bf").unwrap();
    let mut v = joue(&v, "Retreat");
    // la capacité et le déclenchement d'Irelia se résolvent : tant que la chaîne n'est pas vide, on passe
    for _ in 0..6 {
        if v.g("st").g("chain").arr().is_empty() {
            break;
        }
        v = joue(&v, "passe");
    }
    let apres = irelia(&v, "bf").expect("Irelia ne bouge pas au tour adverse");
    assert_eq!(apres.g("m").int().unwrap(), avant.g("m").int().unwrap() + 1, "choisie : +1 might");
    assert!(!labels(&v).iter().any(|x| x.contains("Retreat")), "la légende est épuisée");
}

#[test]
fn son_tour_deplace_a_la_base() {
    let v = position(0, "", "Irelia, Fervent", "Pit Rookie", "");
    let v = joue(&v, "Irelia, Fervent vers Sigil");
    let mut v = joue(&jusqu_a(v, "Retreat"), "Retreat");
    for _ in 0..6 {
        if irelia(&v, "base").is_some() {
            return;
        }
        v = joue(&v, "passe");
    }
    panic!("Irelia devait rentrer à la base");
}
