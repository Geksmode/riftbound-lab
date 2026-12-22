//! `prefs <positions.jsonl> <sortie.jsonl> [processus]` : listes de choix du mini-Maia (voir `outils::prefs`).
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    std::process::exit(riftbound::outils::prefs::main(&a));
}
