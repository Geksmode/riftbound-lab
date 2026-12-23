//! `valeur gen|duel ...` : joueur glouton et valeur apprise (voir `outils::valeur`).
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    std::process::exit(riftbound::outils::valeur::main(&a));
}
