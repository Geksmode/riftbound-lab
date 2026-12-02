//! `mesures <n> <graine0> <version> <dossier> [processus]` : parties IA contre IA enregistrées pour les mesures
//! « jeu humain » (voir `outils::mesures`).
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    std::process::exit(riftbound::outils::mesures::main(&a));
}
