//! Niveaux 1 à 8 de l'IA de la table (`LEVEL_TABLE`, `level_opts`).
#[allow(unused_imports)]
use super::*;

/// Nombre de niveaux de l'IA de recherche (1 = le plus faible, `LEVELS` = le plus fort).
pub const LEVELS: i64 = 8;

/// Niveau le plus haut de la table : 9 et 10 = joueurs appris par auto-jeu avec simulations (`autojeu::chercheur`, 2026-12-29, décisions
/// de l'utilisateur) ; 9 bat le niveau 8 et 10 bat le 9 (deux tests séquentiels chacun, `docs/wiki/pages/autojeu.md`). Ils n'ont pas de
/// réglages `SearchOpts` : `level_opts(9)` rend ceux du niveau 8, qui reste le coach et le juge des analyses.
pub const LEVEL_MAX: i64 = 10;

/// Niveau 1 à 8 de l'IA de la table (2026-11-24, demande de l'utilisateur : « 10 niveaux comme sur Smash » ; 9 et 10
/// supprimés le 2026-12-10 à sa demande, sans test de plus : niv9 sans simulation contre niv8, 51,9 % ± 3,1 sur 80
/// paires, on ne sait pas s'il était plus fort ; niv10 jamais mesuré dans cette configuration) :
/// (probabilité d'un coup au hasard, mondes tirés, largeur du faisceau, mondes hors « main »). Niveaux 1 à 5 : l'IA du
/// niveau 6 qui se trompe de moins en moins ; 6, 7, 8 = anciens Normal, Fort, Très fort. Niveau 8 : 6 mondes et un faisceau de 6
/// jusqu'au 2026-12-23, 8 et 8 depuis que la note apprise l'a rendu plus rapide.
/// Mesures : `docs/memoire/ia-niveaux.md`.
pub const LEVEL_TABLE: [(f64, usize, usize, usize); 8] = [
    (0.70, 1, 0, 0),
    (0.50, 1, 0, 0),
    (0.35, 1, 0, 0),
    (0.20, 1, 0, 0),
    (0.08, 1, 0, 0),
    (0.0, 1, 0, 0),
    (0.0, 3, 0, 0),
    (0.0, 8, 8, 3),
];

/// Réglages de l'IA de la table au niveau `level` (borné à 1..=LEVELS) : recherche du tour entier, réglages de
/// réalisme de la table (`ambush`, `tie_react`, règle 10) et ligne de `LEVEL_TABLE`.
pub fn level_opts(level: i64) -> SearchOpts {
    let (wild, n, w, rn) = LEVEL_TABLE[(level.clamp(1, LEVELS) - 1) as usize];
    let mut c = Cfg::new();
    c.set("ambush", CfgV::Num(0.5));
    c.set("tie_react", CfgV::Num(1.0));
    if w > 0 {
        c.set("turn_w", CfgV::Num(w as f64));
        c.set("react_n", CfgV::Num(rn as f64));
    }
    if wild > 0.0 {
        c.set("wild", CfgV::Num(wild));
    }
    // Règles tirées des VOD de joueurs humains (`vod.rs`, règle 10) : non-infériorité gardée deux fois au niveau 8
    // (graines 9300000 et 9400000, `docs/wiki/pages/vod-humains.md`). `vod_sab` reste éteinte (trop rare).
    for k in ["vod_dk", "vod_nu", "vod_moteur", "vod_sc", "vod_lache"] {
        c.set(k, CfgV::Num(1.0));
    }
    // Niveau 8 sans simulation de la suite (horizon 0) depuis le 2026-12-21, décision de l'utilisateur : 56,2 % ± 1,4 contre
    // l'ancien niveau 8 (400 paires `meta` à taille fixe, graines 21000000), 2,6 fois plus rapide. Ancien : « niv8@h=2 ».
    // Règles de la nuit du 2026-12-22 (matchs de pros d'après ban et erreurs marquées par l'utilisateur, règle 10 ;
    // mesures : `docs/wiki/pages/nuit-2026-12-22.md`). Sans elles : « niv8@h_mix=0,lutte=0,h_menace=0,h_cle=0,h_garde=0,
    // h_ordre=0,h_offre=0 ».
    if level >= LEVELS {
        for (k, v) in [("h_mix", 0.35), ("lutte", 0.04), ("h_menace", 25.0), ("h_cle", 4.0), ("h_garde", 1.0), ("h_ordre", 1.0), ("h_offre", 6.0)] {
            c.set(k, CfgV::Num(v));
        }
    }
    // Mulligan `mull2` (2026-12-22, règle 9 : gardé par deux tests séquentiels à +2 points, graines 76000000 et 79000000,
    // `docs/wiki/pages/swarm-ia-2026-12-22.md`) ; 2 = remplace aussi le mulligan des plans. Sans : « niv8@mull2=0 ».
    if level >= LEVELS {
        c.set("mull2", CfgV::Num(2.0));
        // Réactions (règle 9, même page : gardé deux fois, graines 77000000 et 80000000) : la simulation d'une réaction suit la
        // suite prévue du tour, et 35 % de sa note vient de trois tours plus loin. Sans : « niv8@react_plan=0,react_mix=0 ».
        c.set("react_plan", CfgV::Num(1.0));
        c.set("react_mix", CfgV::Num(0.35));
        // Deux corrections (même page, règle 10 : non-infériorité gardée deux fois, graines 75100000 et 82000000) : `h_menace` lu
        // malgré `h_mix`, et coups prévus sur les jetons créés dans le tour. Sans : « niv8@h_men_mix=0,jetons=0 ».
        c.set("h_men_mix", CfgV::Num(1.0));
        c.set("jetons", CfgV::Num(1.0));
    }
    // Nuit du 2026-12-23 (règle 9 : gardé par deux tests séquentiels, `docs/wiki/pages/nuit-2026-12-23.md`) : valeur d'une position
    // apprise sur les parties d'un joueur glouton (`valeur`), réponse adverse cherchée (`replique`) à la place des trois tours simulés de
    // `h_mix`, choix de résolution (`choix`), corrections de l'audit. Sans : « niv8@n=6,turn_w=6,val=0,h_mix=0.35,rep=0,choix=0,ordre2=0,cle2=0,gagne_net=0,mull3=0 ».
    if level >= LEVELS {
        for (k, v) in [("val", 1.0), ("h_mix", 0.0), ("rep", 0.5), ("choix", 1.0), ("ordre2", 1.0), ("cle2", 1.0), ("gagne_net", 0.04), ("mull3", 1.0), ("rep_k", 10.0)] {
            c.set(k, CfgV::Num(v));
        }
    }
    let horizon = if level >= LEVELS { 0 } else { SearchOpts::default().horizon };
    // Anciens niveaux 9 et 10 (horizon 0, sans simulation de la suite, 2026-12-03) supprimés le 2026-12-10 (demande de
    // l'utilisateur, `docs/memoire/ia-niveaux.md`). « niv9 » et « niv10 » dans les outils sont les joueurs appris.
    SearchOpts { samples: n, search: Some("turn".into()), horizon, cfg: c, ..SearchOpts::default() }
}

/// Réglages du coach (« Conseil », « Trouver mes erreurs », exercices) : le niveau le plus fort de la table, qui note en plus
/// tous les premiers coups à fond (`note_tous`), pour que l'écart affiché d'un mauvais coup soit le sien. Deux mondes par calcul au
/// lieu de 8 : la page fait la moyenne de 8 calculs (`PZ_REP`), soit 16 mondes, et en tire l'erreur type.
pub fn coach_opts() -> SearchOpts {
    let mut o = level_opts(LEVELS);
    o.samples = 2;
    o.cfg.set("note_tous", CfgV::Num(1.0));
    o
}

/// Niveau d'une partie enregistrée, sur l'échelle 1 à 10 : les parties d'avant le 2026-11-24 (sans `lvs`) portent le
/// nombre de mondes (1 Normal, 3 Fort, 6 Très fort) = niveaux 6, 7, 8 ; 0 reste l'IA du tutoriel.
pub fn level_from_saved(level: i64, scale10: bool) -> i64 {
    if scale10 || level == 0 {
        return level;
    }
    match level {
        3 => 7,
        6 => 8,
        _ => 6,
    }
}
