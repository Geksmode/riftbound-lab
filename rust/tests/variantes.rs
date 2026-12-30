//! Deux coups différents d'une même carte ne doivent jamais avoir l'air identiques pour la page : elle les fusionnerait et en
//! jouerait un au hasard. Bug d'origine (2026-12-30) : Meditation épuisait une unité sans demander, Undying Loyalty choisissait
//! seule l'unité de la défausse, Void Assault les destinations. Chaque carte jouable du registre est mise en main sur un plateau
//! riche ; la clé est celle de la page (`uniq` dans src.html), texte `var` compris.
use std::collections::BTreeMap;

use riftbound::cards::registry;
use riftbound::json::{parse, Json};
use riftbound::spec::spec;
use riftbound::train::call;

/// Options de `nom` posée en main, vues par la page.
fn options(nom: &str) -> Vec<Json> {
    let runes: Vec<String> =
        ["Body", "Calm", "Chaos", "Fury", "Mind", "Order"].iter().flat_map(|d| vec![format!(r#"["{d}", false]"#); 2]).collect();
    let runes = runes.join(",");
    let n = nom.replace('"', "\\\"");
    let p0 = format!(
        r#"{{"hand": ["{n}", "Hextech Ray", "Stalwart Poro"], "base": ["Mountain Drake", "Stalwart Poro", "Long Sword"],
        "bfs": [["Shipyard Skulker", "Playful Phantom"], []], "trash": ["Watchful Sentry", "Honest Broker", "Long Sword", "Hextech Ray"], "runes": [{runes}]}}"#
    );
    let p1 = r#"{"base": ["Playful Phantom", "Cloth Armor"], "bfs": [[], ["Vanguard Sergeant", "Mega-Mech"]], "trash": ["Soaring Scout", "Void Seeker"], "runes": [["Calm", false]]}"#;
    let s = format!(r#"{{"seed": 11, "first": 0, "decks": ["akali-g2", "leblanc-iq5"], "ai": [null, null], "p": [{p0}, {p1}]}}"#);
    call("bac_new", &[Json::Str(s)]).unwrap_or_else(|e| panic!("{nom} : {e}"));
    call("step", &[]).unwrap();
    call("dbg", &[Json::Str(r#"[["pool_e", "me", 12], ["d_none"]]"#.into())]).unwrap();
    for _ in 0..20 {
        let v = parse(&call("step", &[]).unwrap()).unwrap();
        if !v.g("dec").is_null() {
            return v.g("dec").g("options").arr().iter().filter(|o| o.g("k").str() == Some("play") && o.g("label").str().unwrap().contains(nom)).cloned().collect();
        }
    }
    panic!("{nom} : pas de décision")
}

fn cle(o: &Json) -> String {
    // l'ordre des cibles compte (Deathgrip : la première meurt) : la page suit celui où le joueur les touche
    let t1: Vec<String> = o.g("t1").arr().iter().map(|x| x.dumps(false)).collect();
    let autres: Vec<String> = ["t2", "acc", "rep", "repc", "show", "loc", "xc", "mover", "from_", "var"].iter().map(|k| o.g(k).dumps(false)).collect();
    format!("{t1:?} {autres:?}")
}

#[test]
fn aucun_coup_confondu() {
    balayage();
}

fn balayage() {
    let mut fautes = vec![];
    let mut vues = 0;
    for (nom, _) in registry().impls.iter().filter(|(n, _)| matches!(spec(n).type_.as_str(), "Spell" | "Unit" | "Gear") && !["Gold", "Bomb"].contains(&n.as_str())) {
        if call("bac_new", &[Json::Str(format!(r#"{{"seed": 1, "decks": ["akali-g2", "leblanc-iq5"], "ai": [null, null], "p": [{{"hand": ["{}"]}}, {{}}]}}"#, nom))]).is_err() {
            continue; // jeton : jamais en main
        }
        let mut m: BTreeMap<String, Vec<String>> = BTreeMap::new();
        let os = options(nom);
        vues += !os.is_empty() as usize;
        for o in &os {
            m.entry(cle(o)).or_default().push(format!("{} [{}]", o.g("label").str().unwrap(), o.g("var").dumps(false)));
        }
        if let Some(v) = m.values().find(|v| v.len() > 1) {
            fautes.push(format!("{nom} ({} coups) : {} / {}", os.len(), v[0], v[1]));
        }
    }
    println!("{vues} cartes jouables sur ce plateau");
    assert!(vues > 700, "{vues}");
    assert!(fautes.is_empty(), "{} cartes :\n{}", fautes.len(), fautes.join("\n"));
}
