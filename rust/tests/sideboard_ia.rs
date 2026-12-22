//! Sideboard de l'IA en manches 2 et 3 (2026-12-22) : échanges légaux, 1 pour 1, sans carte morte contre Akali.
use riftbound::plans_legendes::META;
use riftbound::train::{deck_ia_sideboard, default_decks, tload};

#[test]
fn echanges_legaux_contre_akali() {
    let dd = default_decks();
    let mut n = 0;
    for lg in META {
        let d = tload(&dd[lg]);
        let Some((nd, k)) = deck_ia_sideboard(&d, "Akali, Rogue Assassin") else {
            println!("{lg} : aucun échange");
            continue;
        };
        n += 1;
        let l = |j: &riftbound::json::Json, z: &str| j.g(z).arr().iter().map(|x| x.str().unwrap().to_string()).collect::<Vec<_>>();
        let (a, b) = (l(&d.json(), "main"), l(&nd, "main"));
        assert_eq!(a.len(), b.len(), "{lg}");
        let diff = |x: &[String], y: &[String]| {
            let mut y = y.to_vec();
            x.iter().filter(|c| y.iter().position(|z| z == *c).map(|i| y.swap_remove(i)).is_none()).cloned().collect::<Vec<_>>()
        };
        let (o, i) = (diff(&a, &b), diff(&b, &a));
        println!("{lg} : {k} échange(s), sort {o:?}, entre {i:?}");
        assert_eq!(i.len() as i64, k);
        assert!((1..=5).contains(&k));
        for c in &i {
            let t = riftbound::spec::spec(c).text.to_lowercase();
            for dom in ["body", "mind", "chaos", "order"] {
                assert!(!t.contains(&format!("enemy {dom}")), "{lg} : {c} ne vise ni Fury ni Calm");
            }
        }
    }
    assert!(n >= 6, "seulement {n} decks sideboardent");
}
