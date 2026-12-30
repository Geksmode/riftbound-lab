//! Un réglage d'IA mal écrit est refusé (2026-12-30) : avant, « niv6@h_mnace=50 » jouait l'IA contre elle-même et rendait 50,0 % ± 0.
use riftbound::ai::{level_opts, REGLAGES};
use riftbound::outils::exp_search::{verifier_joueurs, version};
use std::collections::BTreeSet;
use std::path::Path;

fn refuse(f: impl FnOnce() + std::panic::UnwindSafe) -> bool {
    std::panic::catch_unwind(f).is_err()
}

#[test]
fn nom_inconnu_refuse() {
    for v in ["niv6@h_mnace=50", "turn@h_mnace=50", "niv8@degats=0,ask_sim=1", "old@pol=1"] {
        assert!(refuse(|| drop(version(v))), "{v} accepté");
        assert!(refuse(|| verifier_joueurs(["niv8", v])), "{v} accepté avant les parties");
    }
    assert!(refuse(|| verifier_joueurs(["niv10@mondes=8", "niv8"])), "réglage inconnu d'un joueur appris accepté");
}

#[test]
fn noms_connus_acceptes() {
    verifier_joueurs(["niv8@plan=leg1,h_menace=50,h=2,n=6", "turn@n=6,turn_w=6,react_n=3,open=12,card0=1.8"]);
    verifier_joueurs(["niv10@m=16,k=5", "glouton"]);
    assert_eq!(version("niv6@h_menace=50").4.num("h_menace", 0.0), 50.0);
    (1..=8).for_each(|n| drop(level_opts(n)));
}

fn lues(dir: &Path, out: &mut BTreeSet<String>) {
    for e in std::fs::read_dir(dir).unwrap() {
        let p = e.unwrap().path();
        if p.is_dir() {
            lues(&p, out);
        } else if p.extension().is_some_and(|x| x == "rs") {
            let texte = std::fs::read_to_string(&p).unwrap();
            // num, truthy et text n'existent que sur `Cfg` avec un nom entre guillemets ; `get` existe ailleurs
            for appel in [".num(", ".truthy(", ".text(", "cfg.get("] {
                for suite in texte.split(appel).skip(1) {
                    if let Some(k) = suite.trim_start().strip_prefix('"') {
                        out.insert(k.split('"').next().unwrap().to_string());
                    }
                }
            }
        }
    }
}

/// La liste est exactement celle des clés que le code lit : ni clé lue mais refusée, ni clé acceptée que plus rien ne lit.
#[test]
fn liste_complete() {
    let mut l = BTreeSet::new();
    lues(&Path::new(env!("CARGO_MANIFEST_DIR")).join("src"), &mut l);
    assert_eq!(l, REGLAGES.iter().map(|k| k.to_string()).collect::<BTreeSet<_>>(), "clés lues (à gauche) et ai::REGLAGES (à droite)");
}
