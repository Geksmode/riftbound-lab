//! `h_menace` n'était jamais lu quand `h_mix` est allumé (niveau 8 du 2026-12-22) : `h_men_mix` le rétablit.
use riftbound::outils::exp_search::pair;

/// Score et durée d'une paire jouée par deux versions du niveau 6 (rapide), horizon 0 et `h_mix` comme au niveau 8.
fn joue(a: &str, b: &str) -> Vec<String> {
    [75900003].iter().map(|&s| format!("{:?}", pair(s, a, b, "meta").map(|p| (p.score, p.turns)))).collect()
}

#[test]
fn la_menace_compte_avec_h_mix() {
    // `degats=0` : la graine a été choisie avec l'ancienne répartition des dégâts
    let v = |x: &str| format!("niv6@h=0,h_mix=0.35,degats=0,{x}");
    // une version par fil : trois paires jouées en même temps
    let jobs = ["h_menace=0", "h_menace=500", "h_menace=500,h_men_mix=1"].map(|x| (v(x), v("h_menace=0")));
    let r: Vec<_> = std::thread::scope(|s| {
        let h: Vec<_> = jobs.iter().map(|(a, b)| s.spawn(move || joue(a, b))).collect();
        h.into_iter().map(|x| x.join().unwrap()).collect()
    });
    assert_eq!(r[0], r[1], "sans h_men_mix : h_menace sans effet");
    assert_ne!(r[0], r[2], "avec : les parties changent");
}
