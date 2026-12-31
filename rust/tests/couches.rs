//! Couches du crate, de bas en haut : un module n'utilise que sa couche et celles d'en dessous. Avant le 2026-12-30 la règle était un `grep` à lancer à
//! la main ; l'IA de recherche et l'auto-jeu avaient fini par dépendre l'un de l'autre. Schéma : `docs/wiki/pages/architecture.md`.
//!
//! Ce test échoue ? Déplacer le code dans la bonne couche (ou descendre la brique commune), pas l'exception. Nouveau module de `src/` : l'ajouter ici.
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

const COUCHES: [(&str, &[&str]); 8] = [
    ("base", &["json", "lang", "md5", "nommap", "pyrandom", "regex", "spec"]),
    (
        "moteur",
        &["actions", "cards", "cards_helpers", "cardsets", "game", "game_board", "game_costs", "game_events", "game_turn", "observateurs", "value"],
    ),
    ("appuis", &["agents", "cibles", "decks", "match_", "probe", "replay"]),
    ("IA de recherche", &["ai", "plans", "plans_general", "plans_legendes", "vod"]),
    ("joueur appris", &["autojeu"]),
    ("juge", &["juge"]),
    ("table", &["train", "train_dbg", "wasm"]),
    ("outils", &["outils", "replay_rec", "trace"]),
];

fn rang(module: &str) -> Option<usize> {
    COUCHES.iter().position(|(_, l)| l.contains(&module))
}

fn fichiers(dir: &Path, out: &mut Vec<PathBuf>) {
    for e in std::fs::read_dir(dir).unwrap() {
        let p = e.unwrap().path();
        if p.is_dir() {
            fichiers(&p, out);
        } else if p.extension().is_some_and(|x| x == "rs") {
            out.push(p);
        }
    }
}

fn mot(s: &str) -> &str {
    let s = s.trim_start();
    &s[..s.find(|c: char| !c.is_alphanumeric() && c != '_').unwrap_or(s.len())]
}

/// Premier nom de chaque chemin qui part de la racine du crate : `crate::a::b`, `crate::{a, b::{c, d}}`. `racine` : « crate:: », ou « super:: »
/// dans un fichier posé à la racine de `src/`.
fn utilises(texte: &str, racine: &str) -> Vec<String> {
    let mut out = vec![];
    for suite in texte.split(racine).skip(1) {
        let Some(liste) = suite.strip_prefix('{') else {
            out.push(mot(suite).to_string());
            continue;
        };
        let (mut prof, mut debut) = (0, 0);
        for (i, c) in liste.char_indices() {
            match c {
                '{' => prof += 1,
                '}' if prof > 0 => prof -= 1,
                ',' | '}' if prof == 0 => {
                    out.push(mot(&liste[debut..i]).to_string());
                    debut = i + 1;
                    if c == '}' {
                        break;
                    }
                }
                _ => {}
            }
        }
    }
    out
}

#[test]
fn lecture_des_imports() {
    let t = "use crate::ai::{self, b}; use crate::{game::{A, B}, json, value::Loc}; crate::outils::x();";
    assert_eq!(utilises(t, "crate::"), ["ai", "game", "json", "value", "outils"]);
}

#[test]
fn chaque_module_reste_dans_sa_couche() {
    let src = Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let mut l = vec![];
    fichiers(&src, &mut l);
    let (mut modules, mut fautes) = (BTreeSet::new(), BTreeSet::new());
    for f in &l {
        let rel = f.strip_prefix(&src).unwrap();
        let m = rel.components().next().unwrap().as_os_str().to_str().unwrap().trim_end_matches(".rs").to_string();
        if m != "lib" && m != "bin" {
            modules.insert(m);
        }
    }
    for f in &l {
        let rel = f.strip_prefix(&src).unwrap();
        let seul = rel.components().count() == 1;
        let m = rel.components().next().unwrap().as_os_str().to_str().unwrap().trim_end_matches(".rs");
        if m == "lib" || m == "bin" {
            continue;
        }
        let ici = rang(m).unwrap_or_else(|| panic!("module « {m} » sans couche : l'ajouter à COUCHES"));
        // sans les commentaires : ils citent souvent une couche d'au-dessus
        let texte: String = std::fs::read_to_string(f).unwrap().lines().map(|l| l.split("//").next().unwrap()).collect::<Vec<_>>().join("\n");
        let mut noms = utilises(&texte, "crate::");
        if seul {
            noms.extend(utilises(&texte, "super::"));
        }
        for d in noms.iter().filter(|d| modules.contains(*d)) {
            let la = rang(d).unwrap();
            if la > ici {
                fautes.insert(format!("{} ({}) utilise {d} ({})", rel.display(), COUCHES[ici].0, COUCHES[la].0));
            }
        }
    }
    assert!(modules.len() > 30, "{} modules lus : le test ne voit plus src/", modules.len());
    assert!(fautes.is_empty(), "un module utilise une couche au-dessus de la sienne :\n{}", fautes.into_iter().collect::<Vec<_>>().join("\n"));
}
