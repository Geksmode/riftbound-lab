//! `autojeu apprend|duel ...` : politique apprise de zéro contre elle-même (voir `autojeu`, `docs/wiki/pages/autojeu.md`).
use riftbound::autojeu::{imite::imite, lecons, ppo::{apprend, duel, Reglages}};
use riftbound::outils::commun::args::{arg, arg_ou, procs};

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    match a.first().map(|s| s.as_str()) {
        Some("apprend") if a.len() >= 4 => apprend(&a[1], arg(&a, 2, "minutes"), arg(&a, 3, "graine"), &Reglages::lire(&a[4..])),
        Some("imite") if a.len() >= 6 => imite(&a[1], &a[2], arg(&a, 3, "minutes"), arg(&a, 4, "parties"), arg(&a, 5, "graine"), &Reglages::lire(&a[6..])),
        Some("etudie") if a.len() >= 4 => lecons::etudie(&a[1], arg(&a, 2, "minutes"), arg(&a, 3, "graine"), &Reglages::lire(&a[4..])),
        Some("revise") if a.len() >= 4 => lecons::revise(&a[1], &a[2], arg(&a, 3, "graine"), &Reglages::lire(&a[4..])),
        Some("examine") if a.len() >= 4 => {
            let (reglages, poids): (Vec<String>, Vec<String>) = a[2..].iter().cloned().partition(|x| x.contains('='));
            lecons::examine(&a[1], &poids, &Reglages::lire(&reglages))
        }
        Some("copie") if a.len() == 3 => riftbound::autojeu::reseau::Reseau::lire(&a[1]).ecrire(&a[2]).expect("écriture"), // au format du jour
        Some("duel") if a.len() >= 5 => {
            duel(arg(&a, 1, "paires"), arg(&a, 2, "graine0"), &a[3], &a[4], &arg_ou(&a, 5, "mode", "defaut".to_string()), procs(&a, 6, 4));
        }
        _ => {
            eprintln!(
                "autojeu apprend <dossier> <minutes> <graine> [parties=768 passes=2 paquet=2048 pas=0.0005 entropie=0.02 lambda=0.95 coupe=0.2 anciens=0.2 garde=25 mesure=0 etude=0 simu=m:8,k:5,t:2,s:0.01 chaleur=0.15 poids=1 decks=defaut procs=4 depart=<poids>]\nautojeu imite <dossier> <glouton|niv8> <minutes> <parties par lot> <graine> [réglages]\nautojeu etudie <réserve> <minutes> <graine> depart=<poids> [etude= simu= procs=]   (ajoute à la réserve)\nautojeu revise <réserve> <sortie.bin> <graine> depart=<poids> [passes= paquet= pas= chaleur= poids= procs=]\nautojeu examine <réserve> <poids>... depart=<poids>\nautojeu duel <paires> <graine0> <A> <B> [defaut|meta] [processus]   (joueur : fichier .bin, glouton, hasard, niv8, niv9...)\nautojeu copie <a.bin> <b.bin>"
            );
            std::process::exit(2);
        }
    }
}
