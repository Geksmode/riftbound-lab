//! Non-régression contre le moteur Python de référence (supprimé à la bascule) : chaque ligne de
//! `data/golden.txt` (produit par `rust/diff/golden.sh` avec le moteur Python ; script supprimé, étiquette git `moteur-python-final`) donne une partie et le MD5 de son
//! journal de trace. Le moteur Rust doit écrire exactement le même journal.
//! Après une correction de règle, les seules parties dont le journal change sont refigées avec le moteur Rust, après
//! comparaison ligne à ligne avec le moteur d'avant (`docs/wiki/pages/porte.md`). Refigées le 2026-11-24 : 11 parties
//! des paquets Ornn et Renata (Patched Porobot est une « Gear Unit », règles 178.2 et 178.3) ; le 2026-12-21 : 2 parties (7094, 7161), la légende
//! d'Akali proposée au tour adverse sur Irelia, Fervent (règles 135.2.b.5.b et 355.8) ; le 2026-12-23 : 3 parties (7052, 7190,
//! 7259), Bedeviling Stranger joué face cachée ne choisit que son battlefield (811.1.d.2) ; puis 1 partie de l'IA (9011), Vi, Peacekeeper n'étourdit
//! plus au battlefield qu'elle a quitté (« here », 359.3.f.2).
//! Le 2026-12-30 : 147 parties au hasard et 8 de l'IA, chasse aux bugs (`docs/wiki/pages/chasse-bugs-2026-12-30.md`) : cibles du mauvais camp retirées
//! à l'IA (105 des 147), priorité rendue après une pose en réaction (31), lieu du jeton de Viktor et Lillia, might de Kennen, coût additionnel offert à
//! une unité rejouée.
//! Le même jour, audit A-04 (`regles_a04.rs`) : 25 parties au hasard et 1 de l'IA. Promising Future propose les coûts additionnels (7028, 7083, 7085,
//! 7152, 7153, 7170, 7174, 7239, 7290, 7292), Bomb sans ennemi ici retirée de la chaîne (7055, 7124, 7193, 7258), [Accelerate] depuis la face
//! cachée avec Rek'Sai, Breacher (7114, 7133, 7168, 7237, 7278), Heedless Resurrection choisit sa carte à la pose (7126, 7142, 7195, 7211, 7264),
//! Forgotten Monument sans effet de conquête (7068, 9010).
//! Les parties de l'IA (lentes) ne tournent qu'avec `RB_GOLDEN_IA=1` ; les parties aléatoires tournent toujours.
use riftbound::md5::md5_hex;
use std::sync::atomic::{AtomicUsize, Ordering};

fn journal(seed: i128, a: &str, b: &str, ia: bool) -> String {
    let mut s = String::new();
    for l in riftbound::trace::run_with(seed, a, b, 1, 2, 5000, ia) {
        s.push_str(&l);
        s.push('\n');
    }
    s
}

fn verifie(mode: &str) {
    let data = include_str!("data/golden.txt");
    let lignes: Vec<Vec<&str>> =
        data.lines().map(|l| l.split(' ').collect::<Vec<_>>()).filter(|f| f[0] == mode).collect();
    assert!(!lignes.is_empty(), "aucune partie de référence « {mode} »");
    let n = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(2);
    let k = AtomicUsize::new(0);
    let fautes: Vec<String> = std::thread::scope(|sc| {
        let hs: Vec<_> = (0..n)
            .map(|_| {
                sc.spawn(|| {
                    let mut f = vec![];
                    loop {
                        let i = k.fetch_add(1, Ordering::Relaxed);
                        let Some(l) = lignes.get(i) else { break };
                        let seed: i128 = l[1].parse().unwrap();
                        let got = md5_hex(journal(seed, l[2], l[3], mode == "ia").as_bytes());
                        if got != l[4] {
                            f.push(format!("{} {} {} {}", l[0], l[1], l[2], l[3]));
                        }
                    }
                    f
                })
            })
            .collect();
        hs.into_iter().flat_map(|h| h.join().unwrap()).collect()
    });
    assert!(fautes.is_empty(), "parties différentes de la référence : {fautes:?}");
    println!("{} parties « {mode} » identiques à la référence", lignes.len());
}

#[test]
fn parties_aleatoires_identiques() {
    verifie("alea");
}

#[test]
fn parties_ia_identiques() {
    if std::env::var("RB_GOLDEN_IA").is_err() {
        return;
    }
    verifie("ia");
}
