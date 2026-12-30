// Version du moteur Rust (`version.py engine_md5`, adaptée) : MD5 des sources du moteur, calculé à la compilation pour
// que le binaire porte la version des sources dont il est fait. Même recette que Python (chemin relatif + contenu de
// chaque fichier, dans l'ordre des chemins, 10 caractères hexadécimaux), sur les fichiers .rs et .txt de `src/` (sous-dossiers
// compris ; .txt : poids de `ai::valeur`, battlefields de l'IA) hors `src/bin/` (interfaces en ligne de commande), puis sur les
// données compilées dans le moteur depuis l'extérieur de `src/` (`donnees.txt` : cartes, decks, réseaux ; 2026-12-30). Le suffixe
// « -rust » vient de `outils::version`.
#[allow(dead_code)]
mod md5 {
    include!("src/outils/md5.rs");
}
use md5::Md5;

fn walk(dir: &std::path::Path, root: &std::path::Path, out: &mut Vec<(String, std::path::PathBuf)>) {
    let mut ents: Vec<_> = std::fs::read_dir(dir).unwrap().map(|e| e.unwrap().path()).collect();
    ents.sort();
    for p in ents {
        let rel: Vec<String> =
            p.strip_prefix(root).unwrap().components().map(|c| c.as_os_str().to_string_lossy().into_owned()).collect();
        let rel = rel.join("/");
        if p.is_dir() {
            if rel != "bin" {
                walk(&p, root, out);
            }
        } else if rel.ends_with(".rs") || rel.ends_with(".txt") {
            out.push((rel, p));
        }
    }
}

fn main() {
    let root = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("src");
    let mut files = vec![];
    walk(&root, &root, &mut files);
    files.sort_by(|a, b| a.0.cmp(&b.0));
    let mut h = Md5::new();
    for (rel, p) in &files {
        h.update(rel.as_bytes());
        h.update(&std::fs::read(p).unwrap());
    }
    // chemins depuis la racine du dépôt ; `tests/version_moteur.rs` vérifie que la liste est complète
    let racine = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    for f in std::fs::read_to_string("donnees.txt").unwrap().lines() {
        let octets = std::fs::read(racine.join(f)).unwrap_or_else(|e| panic!("donnees.txt : {f} : {e}"));
        h.update(f.as_bytes());
        h.update(&octets);
        // réseau « v5282.bin » : RB_MD5_V5282, son adresse sur la table et le contrôle à la réception (`autojeu::reseau::LIVRES`)
        if let Some(nom) = f.rsplit('/').next().and_then(|n| n.strip_suffix(".bin")) {
            let mut m = Md5::new();
            m.update(&octets);
            println!("cargo:rustc-env=RB_MD5_{}={}", nom.to_uppercase(), &m.hexdigest()[..12]);
        }
        println!("cargo:rerun-if-changed=../{f}");
    }
    println!("cargo:rustc-env=RB_ENGINE_SRC_MD5={}", &h.hexdigest()[..10]);
    println!("cargo:rerun-if-changed=src");
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=donnees.txt");
}
