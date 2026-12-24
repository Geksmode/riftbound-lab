//! `banc_bo3` : `banc_deck` en BO3 complet (sideboard et battlefields choisis), mêmes graines pour toutes les listes.
//!
//! ```text
//!   banc_bo3 <decks.json> <plans.json> <matchs> <graine0> <joueur> <légendes séparées par ;> <sortie.csv> [processus]
//! ```
//! `decks.json`, `joueur`, `RB_JOUEUR_A`, `RB_REFUS`, adversaires : comme `banc_deck`. `plans.json` :
//! `{"akali": {"Rengar": {"moins": {"Long Sword": 3}, "plus": {...}, "battlefields": ["Void Gate", ...]}},
//! "adversaires": {"Rengar": {"moins": {...}, "plus": {...}}}}`. « akali » vaut pour toutes les listes de `decks.json`.
//! `battlefields` : le préféré de la manche 1, puis 2, puis 3 (le premier encore permis est joué) ; absent = au hasard.
//! Plan absent = pas d'échange. Un plan illégal est refusé avant la première partie.
//!
//! Règles (`match_`, `docs/wiki/pages/match.md`) : battlefields choisis à chaque manche et retirés après une manche
//! gagnée (486.5) ; le perdant de la manche précédente choisit qui commence (tournoi 407.4) et commence toujours, comme
//! l'IA de la table ; le gagnant du tirage de la manche 1 aussi, une fois sur deux chacun ; sideboard dès qu'une manche
//! a été gagnée (403.5, 403.10), gardé jusqu'à la fin du match ; après une nulle, mêmes battlefields (406.1.b).
//!
//! Une ligne par manche : deck,adversaire,graine,manche,commence,score,tours,battlefield,battlefield adverse ; puis une
//! ligne par match, avec « match » à la place du numéro de manche : commence = manche 1, score 1 ou 0, tours = total
//! (score vide = erreur). `RB_JOURNAL=<dossier>` : un journal par match.
mod commun;
use riftbound::json::{parse, Json};
use riftbound::match_ as m;
use riftbound::outils::commun::args::{arg, procs};
use riftbound::outils::commun::resultats::sc;
use riftbound::outils::{pool, version};
use riftbound::train::{deck_arg, default_decks, g2, TDeck};
use std::fmt::Write as _;
use std::io::Write;

/// Un camp contre un adversaire donné : deck enregistré (manche 1), deck après sideboard, battlefields par préférence.
struct Camp {
    deck: TDeck,
    apres: TDeck,
    prefs: Vec<String>,
    echanges: String,
}

/// `{"carte": nombre}` : la liste des exemplaires.
fn cartes(j: &Json) -> Result<Vec<String>, String> {
    let v = match j {
        Json::Null => return Ok(vec![]),
        Json::Obj(v) => v,
        _ => return Err("« moins » et « plus » s'écrivent {\"carte\": nombre}".into()),
    };
    let mut out = vec![];
    for (n, q) in v {
        let q = q.int().filter(|q| *q > 0).ok_or(format!("{n} : nombre d'exemplaires illisible"))?;
        out.extend((0..q).map(|_| n.clone()));
    }
    Ok(out)
}

/// Le camp d'un deck selon son plan (`Null` = pas d'échange), ou la raison du refus.
fn camp(deck: &TDeck, plan: &Json) -> Result<Camp, String> {
    let (moins, plus) = (cartes(plan.g("moins"))?, cartes(plan.g("plus"))?);
    for (v, zone, nom) in [(&moins, &deck.main, "Main Deck"), (&plus, &deck.sideboard, "sideboard")] {
        for n in v {
            let nb = |l: &[String]| l.iter().filter(|x| *x == n).count();
            if nb(v) > nb(zone) {
                return Err(format!("{n} : {} demandé(s), {} dans le {nom}", nb(v), nb(zone)));
            }
        }
    }
    let prefs: Vec<String> = plan.g("battlefields").arr().iter().map(|b| b.str().unwrap_or("?").to_string()).collect();
    for (i, b) in prefs.iter().enumerate() {
        if !deck.battlefields.contains(b) || prefs[..i].contains(b) {
            return Err(format!("battlefield « {b} » absent de la liste ou cité deux fois ({})", deck.battlefields.join(", ")));
        }
    }
    let apres = deck_arg(&m::sideboard_swap(&deck.json(), &moins, &plus, None)?, g2)?;
    let echanges = if plus.is_empty() { "aucun".into() } else { format!("-[{}] +[{}]", moins.join(" | "), plus.join(" | ")) };
    Ok(Camp { deck: deck.clone(), apres, prefs, echanges })
}

/// Plan de `plans[cote]` pour la légende `l`. Une clé qui ne désigne aucune légende est refusée (faute de frappe).
fn plan<'a>(plans: &'a Json, cote: &str, l: &str) -> Result<&'a Json, String> {
    let dd = default_decks();
    let mut trouve = &Json::Null;
    for (k, p) in plans.g(cote).obj() {
        let lg = dd.keys().find(|x| x.starts_with(k.as_str())).ok_or(format!("{cote} : légende inconnue « {k} »"))?;
        if lg == l {
            trouve = p;
        }
    }
    Ok(trouve)
}

/// Premier joueur et battlefields de la manche à venir.
fn preparer(st: &Json, prefs: [&[String]; 2]) -> (usize, [String; 2]) {
    if let Some(f) = m::forced_first(st) {
        let b = st.g("history").arr().last().unwrap().g("bfs").arr();
        return (f as usize, [0, 1].map(|p| b[p].str().unwrap().to_string()));
    }
    let choix = |p: usize, ok: &[String]| prefs[p].iter().find(|b| ok.contains(b)).cloned();
    let a = choix(0, &m::allowed_bfs(st, 0));
    (m::chooser(st).unwrap() as usize, m::pick_bfs(st, Some(&|ok: &[String]| choix(1, ok)), a.as_deref()))
}

/// Une manche jouée : (premier joueur, battlefields, score d'Akali, tours) ; Err : message de l'erreur.
type Manche = (usize, [String; 2], Result<(f64, i64), String>);

/// Joue le match : ses manches et son journal (vide sans `journal`).
fn jouer(graine: i64, premier: i64, camps: [&Camp; 2], versions: [&str; 2], journal: bool) -> (Vec<Manche>, String) {
    let tri = |c: &Camp| {
        let mut b = c.deck.battlefields.clone();
        b.sort();
        b
    };
    let mut st = m::new("bo3", graine, camps.map(tri));
    st.set("roll", premier); // tirage de la manche 1 : chacun une fois sur deux, au lieu du hasard
    let (mut decks, mut manches, mut texte) = (camps.map(|c| &c.deck), vec![], String::new());
    while !m::over(&st) {
        let side = m::can_sideboard(&st);
        if side {
            decks = camps.map(|c| &c.apres);
        }
        let (f, bfs) = preparer(&st, camps.map(|c| c.prefs.as_slice()));
        if journal {
            writeln!(texte, "===== Manche {} : joueur {f} commence", m::game_no(&st)).unwrap();
            for p in 0..2 {
                let ech = if side { &camps[p].echanges } else { "interdit" };
                let ok = m::allowed_bfs(&st, p).join(", ");
                writeln!(texte, "  joueur {p} : sideboard {ech} ; battlefield {} (permis : {ok})", bfs[p]).unwrap();
            }
        }
        let g = m::seed_of(&st);
        let res = pool::attempt(|| {
            let d = [0, 1].map(|p| decks[p].with_bf(&bfs[p]));
            let listes = [d[0].list(), d[1].list()];
            let ag = commun::joueurs(g, d, f, versions);
            riftbound::agents::play_game(&listes, ag, g as i128, Some(f), journal, usize::MAX)
        })
        .and_then(|p| p.winner.map(|w| (w, p)).ok_or("partie arrêtée sans résultat".into()));
        match res {
            Ok((w, p)) => {
                if journal {
                    writeln!(texte, "{}\n  gagnant : {w}", p.lines.join("\n")).unwrap();
                }
                st = m::record(&st, f as i64, &bfs.clone().map(Json::from), w);
                manches.push((f, bfs, Ok((sc(Some(w), 0), p.turn_no))));
            }
            Err(e) => {
                manches.push((f, bfs, Err(e)));
                break;
            }
        }
    }
    (manches, texte)
}

fn refuser(e: String) -> ! {
    eprintln!("refusé : {e}");
    std::process::exit(2)
}

fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    if a.len() < 7 {
        eprintln!("banc_bo3 <decks.json> <plans.json> <matchs> <graine0> <joueur> <légendes;...> <sortie.csv> [processus]");
        std::process::exit(2);
    }
    let decks = commun::lire_decks(&a[0]);
    let plans = parse(&std::fs::read_to_string(&a[1]).expect("plans illisibles")).unwrap_or_else(|e| refuser(format!("{} : {e}", a[1])));
    let (n, s0): (i64, i64) = (arg(&a, 2, "matchs"), arg(&a, 3, "graine0"));
    let joueur = &a[4];
    let joueur_a = std::env::var("RB_JOUEUR_A").unwrap_or_else(|_| joueur.to_string());
    let advs = commun::adversaires(&a[5]);
    // camps[o][d] : la liste d contre l'adversaire o ; adverses[o] : l'adversaire o
    let (mut camps, mut adverses): (Vec<Vec<Camp>>, Vec<Camp>) = (vec![], vec![]);
    for (nom, o) in &advs {
        let lire = |cote: &str, qui: &str, d: &TDeck| {
            let c = plan(&plans, cote, &o.legend).and_then(|p| camp(d, p));
            let c = c.unwrap_or_else(|e| refuser(format!("plan « {cote} », {qui}, match contre {nom} : {e}")));
            println!("{nom} · {qui} : échanges {} ; battlefields {}", c.echanges, if c.prefs.is_empty() { "au hasard".into() } else { c.prefs.join(" > ") });
            c
        };
        camps.push(decks.iter().map(|(k, d)| lire("akali", k, d)).collect());
        adverses.push(lire("adversaires", &o.key, o));
    }
    let mut taches = vec![];
    for g in 0..n {
        for o in 0..advs.len() {
            for d in 0..decks.len() {
                taches.push((g, o, d));
            }
        }
    }
    let mut f = std::io::BufWriter::new(std::fs::File::create(&a[6]).expect("sortie"));
    let qui = if joueur_a == *joueur { joueur.to_string() } else { format!("{joueur_a} contre {joueur}") };
    writeln!(f, "# {} · {qui} · graines {s0}-{}", version::engine_md5(), s0 + n * advs.len() as i64 - 1).unwrap();
    let journal = std::env::var("RB_JOURNAL").ok().filter(|x| !x.is_empty());
    let mut errs = 0;
    pool::imap(
        procs(&a, 7, 14),
        &taches,
        |&(g, o, d)| {
            let graine = s0 + g * advs.len() as i64 + o as i64; // une graine par (match, adversaire)
            let (manches, texte) = jouer(graine, g % 2, [&camps[o][d], &adverses[o]], [&joueur_a, joueur], journal.is_some());
            if let Some(j) = &journal {
                let nom = format!("{}_{}_{graine}.txt", decks[d].0.replace([' ', ':', ','], "-"), advs[o].0);
                std::fs::write(std::path::Path::new(j).join(nom), texte).expect("journal");
            }
            (graine, manches)
        },
        |i, (graine, manches)| {
            let (_, o, d) = taches[i];
            let tete = format!("{},{},{graine}", decks[d].0, advs[o].0);
            let (mut total, mut fin) = (0, String::new());
            for (k, (premier, bfs, res)) in manches.iter().enumerate() {
                let t = match res {
                    Ok((s, t)) => {
                        fin = s.to_string(); // le gagnant de la dernière manche gagne le match
                        total += t;
                        t
                    }
                    Err(e) => {
                        errs += 1;
                        fin = String::new();
                        println!("ERREUR {} {graine} manche {} : {e}", advs[o].0, k + 1);
                        &0
                    }
                };
                writeln!(f, "{tete},{},{},{fin},{t},{},{}", k + 1, (*premier == 0) as u8, bfs[0], bfs[1]).unwrap();
            }
            writeln!(f, "{tete},match,{},{fin},{total},,", (manches[0].0 == 0) as u8).unwrap();
            f.flush().unwrap();
            true
        },
    );
    println!("{} matchs, {errs} erreurs", taches.len());
}

#[cfg(test)]
mod tests {
    use super::*;

    // Après une nulle : même premier joueur (407.4), mêmes battlefields (406.1.b), pas de sideboard (403.10)
    #[test]
    fn nulle() {
        let d = g2();
        let st = m::new("bo3", 7, [d.battlefields.clone(), d.battlefields.clone()]);
        let (f, b) = preparer(&st, [&[], &[]]);
        let nul = m::record(&st, f as i64, &b.clone().map(Json::from), -1);
        assert_eq!(preparer(&nul, [&[], &[]]), (f, b));
        assert!(!m::can_sideboard(&nul));
    }

    // Après une manche gagnée : le perdant commence, les battlefields joués sont retirés, la préférence suivante sert
    #[test]
    fn manche_gagnee() {
        let d = g2();
        let st = m::new("bo3", 7, [d.battlefields.clone(), d.battlefields.clone()]);
        let prefs = [&d.battlefields[..], &[]];
        let (f, b) = preparer(&st, prefs);
        assert_eq!(b[0], d.battlefields[0]);
        let st = m::record(&st, f as i64, &b.clone().map(Json::from), 1);
        let (f2, b2) = preparer(&st, prefs);
        assert_eq!((f2, &b2[0]), (0, &d.battlefields[1]));
        assert_ne!(b2[1], b[1]);
        assert!(m::can_sideboard(&st));
    }
}
