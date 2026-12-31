//! Sur la table, le moteur n'a pas ses réseaux au départ : le worker télécharge ceux que `train::besoin` annonce avant chaque appel. Un oubli
//! arrêterait le moteur. Ici (outils : réseaux inclus) chaque appel dit lesquels il a vraiment demandés, comparés à ce qui était annoncé.
use riftbound::autojeu::reseau::{demandes, recevoir, LIVRES};
use riftbound::json::{parse, Json};
use riftbound::train::{besoin, call};

/// Appelle comme la page, et vérifie que rien n'est utilisé sans avoir été annoncé. Rend la réponse et ce qui a servi.
fn c(f: &str, a: &str) -> (Json, u8) {
    let a = parse(a).unwrap();
    let annonce = besoin(f, a.arr()).iter().fold(0u8, |m, i| m | 1 << i);
    demandes();
    let r = call(f, a.arr()).unwrap_or_else(|e| panic!("{f} : {e}"));
    let servi = demandes();
    assert_eq!(servi & !annonce, 0, "{f} utilise un réseau que train::besoin n'annonce pas");
    (parse(&r).unwrap(), servi)
}

/// Une partie jouée jusqu'à un vrai choix (deux options ou plus) après `n` décisions à moi ; rend la partie enregistrée comme la page la garde.
fn partie(niveau: i64, n: usize) -> Json {
    let meta = c("new", &format!("[7,null,0,{niveau},null,null,null]")).0;
    let mut v = c("step", "[]").0;
    let mut coups: Vec<Json> = vec![];
    while v.g("winner").is_null() && (coups.len() < n || v.g("dec").g("options").arr().len() < 2) {
        v = if v.g("busy").truthy() {
            c("step", "[]").0
        } else if !v.g("ask").is_null() {
            let r = if v.g("ask").g("kind").str() == Some("mulligan") { "[]" } else { "0" };
            coups.push(parse(&format!("[\"ans\",{r},\"\"]")).unwrap());
            c("answer", &format!("[{:?}]", r)).0
        } else {
            let o = v.g("dec").g("options");
            let k = o.arr().iter().position(|x| matches!(x.g("k").str(), Some("end" | "pass"))).unwrap_or(0);
            coups.push(parse(&format!("[\"act\",{k},\"\"]")).unwrap());
            c("act", &format!("[{k}]")).0
        };
    }
    let mut g = parse(&format!("{{\"seed\":7,\"first\":0,\"level\":{niveau},\"lvs\":10}}")).unwrap();
    g.set("bf", meta.g("bf").arr()[0].clone());
    g.set("obf", meta.g("bf").arr()[1].clone());
    g.set("moves", Json::Arr(coups));
    g.set("ai", c("ai_script", "[]").0.g("ai").clone());
    g
}

/// Un seul test : `demandes` est commun à tout le programme.
#[test]
fn chaque_appel_annonce_ses_reseaux() {
    // la partie seule : rien jusqu'au niveau 8, un réseau chacun aux niveaux 9, 10 et 11
    for (niveau, masque) in [(1, 0u8), (6, 0), (9, 1), (10, 2), (11, 4)] {
        assert_eq!(c("new", &format!("[7,null,0,{niveau},null,null,null]")).1, masque, "niveau {niveau}");
    }
    assert_eq!(c("new", "[7,null,0,null,null,null,null]").1, 0, "niveau par défaut");
    c("tuto", "[]");
    for niveau in [6, 9, 10, 11] {
        let masque = [0u8, 1, 2, 4][(niveau - 8i64).max(0) as usize];
        let g = partie(niveau, 6);
        let g = Json::Arr(vec![g]).dumps(false);
        // la partie en cours, conseil compris (toujours le niveau 11)
        assert_eq!(c("hint", "[99,null]").1, 4, "conseil");
        c("undo", "[]");
        assert_eq!(c("resume", &g).1, masque, "reprise, niveau {niveau}");
        let r = c("replay_load", &g);
        assert_eq!(r.1, masque, "revoir, niveau {niveau}");
        let n = r.0.g("n").int().expect("nombre d'images") as usize;
        let mut vus = 0;
        for k in 0..n {
            let f = c("replay_frame", &format!("[{k}]")).0;
            let nb = f.g("v").g("dec").g("options").arr().len();
            if nb < 2 || vus > 0 {
                continue;
            }
            vus += 1;
            assert_eq!(c("replay_ia", &format!("[{k},3]")).1, 4);
            assert_eq!(c("replay_hint", &format!("[{k},99,null]")).1, 4);
            assert_eq!(c("replay_judge", &format!("[{k},[0,1],2,1]")).1, 4);
            c("replay_turn", &format!("[{k},[[{k},0]],2,1]"));
            c("replay_from", &format!("[{k}]"));
        }
        assert!(vus > 0, "aucune décision à moi dans le replay");
        c("replay_exit", "[]");
    }
    // bac à sable : chaque camp a son niveau
    assert_eq!(c("bac_new", r#"["{\"seed\":1,\"first\":0,\"ai\":[null,6],\"p\":[{},{}]}"]"#).1, 0);
    assert_eq!(c("bac_new", r#"["{\"seed\":1,\"first\":0,\"ai\":[9,10],\"p\":[{},{}]}"]"#).1, 3);
}

/// Le fichier reçu est contrôlé : le bon est accepté, une page d'erreur ou un fichier coupé est refusé.
#[test]
fn fichier_recu_controle() {
    for l in &LIVRES {
        let b = std::fs::read(format!("{}/../riftbound/engine/autojeu/{}.bin", env!("CARGO_MANIFEST_DIR"), l.nom)).unwrap();
        assert!(recevoir(&b).is_ok(), "{}", l.nom);
        assert!(recevoir(&b[..b.len() - 4]).is_err(), "{} coupé", l.nom);
    }
    assert!(recevoir(b"<!DOCTYPE html>404").is_err());
}
