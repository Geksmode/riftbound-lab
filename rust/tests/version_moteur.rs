//! La version du moteur (`build.rs`, `riftbound/train/engine_id.sh`) doit voir tout ce qui change le jeu. Jusqu'au 2026-12-30 elle ignorait la
//! base de cartes, les decks et les réseaux : `compare --pool` regroupait des chiffres de deux jeux différents.
use std::collections::BTreeSet;
use std::path::{Component, Path, PathBuf};

fn sources(dir: &Path, out: &mut Vec<PathBuf>) {
    for e in std::fs::read_dir(dir).unwrap() {
        let p = e.unwrap().path();
        if p.is_dir() {
            sources(&p, out);
        } else if p.extension().is_some_and(|x| x == "rs") {
            out.push(p);
        }
    }
}

/// `a/b/../c` → `a/c`
fn simple(p: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for c in p.components() {
        if c == Component::ParentDir {
            out.pop();
        } else {
            out.push(c);
        }
    }
    out
}

/// Chaque `include_str!` ou `include_bytes!` qui sort de `src/` est dans `donnees.txt`, et rien d'autre n'y est.
#[test]
fn donnees_du_moteur_toutes_dans_la_version() {
    let rust = Path::new(env!("CARGO_MANIFEST_DIR"));
    let (racine, src) = (rust.parent().unwrap(), rust.join("src"));
    let mut fichiers = vec![];
    sources(&src, &mut fichiers);
    let mut lues = BTreeSet::new();
    for f in fichiers {
        let texte = std::fs::read_to_string(&f).unwrap();
        for mac in ["include_str!(", "include_bytes!("] {
            for suite in texte.split(mac).skip(1) {
                let nom = suite.trim_start().strip_prefix('"').unwrap_or_else(|| panic!("{f:?} : {mac} sans chemin écrit en clair"));
                let p = simple(&f.parent().unwrap().join(nom.split('"').next().unwrap()));
                if !p.starts_with(&src) {
                    lues.insert(p.strip_prefix(racine).unwrap().to_str().unwrap().replace('\\', "/"));
                }
            }
        }
    }
    let liste: BTreeSet<String> = include_str!("../donnees.txt").lines().map(String::from).collect();
    assert_eq!(lues, liste, "données lues par le moteur (à gauche) et rust/donnees.txt (à droite)");
}
