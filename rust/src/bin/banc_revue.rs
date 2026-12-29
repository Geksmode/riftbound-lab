//! `banc_revue ...` : les tours signalés par la revue de partie coûtent-ils vraiment des victoires ? (voir `outils::banc_revue`)
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    std::process::exit(riftbound::outils::banc_revue::main(&a));
}
