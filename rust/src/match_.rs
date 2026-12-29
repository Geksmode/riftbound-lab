//! Match BO1 / BO3 entre le joueur (0) et l'IA (1), fidèle aux règles (`match.py`).
//!
//! - Core Rules 485 (1v1 Duel, BO1) : chaque joueur tire AU HASARD un de ses 3 battlefields (485.5).
//! - Core Rules 486 (1v1 Match, BO3) : chaque joueur CHOISIT un de ses 3 battlefields, en même temps que l'autre
//!   (486.5) ; après une manche gagnée, les battlefields joués sont retirés pour le reste du match ; après une nulle ils
//!   peuvent resservir (486.5.a). Le match se gagne en 2 manches (486.6).
//! - Règles de tournoi 407 : manche 1, un joueur tiré au sort choisit de jouer en premier ou en second (407.1-407.2) ;
//!   ensuite le perdant de la manche précédente choisit (407.4) ; après une nulle, le même joueur recommence (407.4).
//! - Règles de tournoi 403 et 601.1.c : sideboard interdit en manche 1 (403.5) et après une nulle (403.10) ; échanges
//!   1 pour 1 (403.4), le Chosen Champion peut changer (601.1.c.4) ; runes, légende et battlefields fixes (403.4.b).
//!
//! L'état est un objet JSON (la page le garde) ; ces fonctions sont pures. Choix de l'IA : jouer en premier ;
//! battlefield choisi par son plan ou par `plans_legendes::bf_appris` (sinon au hasard) sans connaître celui du joueur (choix
//! simultanés) ; sideboard de l'IA : `sideboard_ia`.
use crate::jo;
use crate::json::Json;
use crate::lang::tr;
use crate::pyrandom::PyRandom;

pub const HUMAN: usize = 0;
pub const AI: usize = 1;

fn strs(j: &Json) -> Vec<String> {
    j.arr().iter().map(|x| x.str().unwrap_or("").to_string()).collect()
}

/// `new(mode, seed, bfs)` : bfs = [battlefields du joueur, battlefields de l'IA] (3 chacun).
pub fn new(mode: &str, seed: i64, bfs: [Vec<String>; 2]) -> Json {
    assert!(mode == "bo1" || mode == "bo3");
    let mut rng = PyRandom::new(seed as i128 * 7907 + 13);
    let roll = rng.randrange(2); // gagnant du tirage au sort de la manche 1 (407.2)
    let [b0, b1] = bfs;
    jo! {
        "mode" => mode, "seed" => seed, "bfs" => Json::Arr(vec![b0.into(), b1.into()]),
        "wins" => vec![0i64, 0], "used" => Json::Arr(vec![Json::Arr(vec![]), Json::Arr(vec![])]),
        "history" => Json::Arr(vec![]), "roll" => roll,
    }
}

/// Forme de l'état avant usage : il vient de la page, et en duel de l'hôte ; les fonctions ci-dessous indexent sans
/// contrôle (un état forgé ferait paniquer le module).
pub fn check(st: &Json) -> Result<(), String> {
    let bad = |what: &str| Err(format!("ValueError: état de match invalide ({what})"));
    let strs_ok = |j: &Json| matches!(j, Json::Arr(v) if v.iter().all(|x| x.str().is_some()));
    let pair = |k: &str| matches!(st.g(k), Json::Arr(v) if v.len() == 2);
    if !matches!(st.g("mode").str(), Some("bo1" | "bo3")) {
        return bad("mode");
    }
    if st.g("seed").int().is_none() {
        return bad("seed");
    }
    if !st.g("roll").is_null() && !matches!(st.g("roll").int(), Some(0 | 1)) {
        return bad("roll");
    }
    if !pair("bfs") || !st.g("bfs").arr().iter().all(|b| strs_ok(b) && !b.arr().is_empty()) {
        return bad("bfs");
    }
    if !pair("used") || !st.g("used").arr().iter().all(strs_ok) {
        return bad("used");
    }
    if !pair("wins") || !st.g("wins").arr().iter().all(|w| w.int().is_some_and(|n| n >= 0)) {
        return bad("wins");
    }
    let Json::Arr(h) = st.g("history") else { return bad("history") };
    if !h.iter().all(|g| matches!(g.g("winner").int(), Some(-1..=1)) && matches!(g.g("first").int(), Some(0 | 1))) {
        return bad("history");
    }
    if st.g("mode").str() == Some("bo3") && !over(st) && (0..2).any(|p| allowed_bfs(st, p).is_empty()) {
        return bad("battlefields épuisés");
    }
    Ok(())
}

pub fn game_no(st: &Json) -> i64 {
    st.g("history").arr().len() as i64 + 1
}

fn wins(st: &Json) -> [i64; 2] {
    let w = st.g("wins").arr();
    [w[0].int().unwrap(), w[1].int().unwrap()]
}

pub fn over(st: &Json) -> bool {
    if st.g("mode").str() == Some("bo1") {
        return !st.g("history").arr().is_empty();
    }
    let w = wins(st);
    w[0].max(w[1]) >= 2
}

/// Vainqueur du match : 0, 1, -1 (égalité) ; None tant qu'il n'est pas fini.
pub fn winner(st: &Json) -> Option<i64> {
    if !over(st) {
        return None;
    }
    let w = wins(st);
    if w[0] != w[1] {
        return Some(if w[0] > w[1] { 0 } else { 1 });
    }
    Some(-1)
}

fn last_winner(st: &Json) -> Option<i64> {
    st.g("history").arr().last().and_then(|h| h.g("winner").int())
}

/// Qui choisit de jouer en premier ou en second pour la manche à venir ; None = imposé (après une nulle).
pub fn chooser(st: &Json) -> Option<i64> {
    if st.g("history").arr().is_empty() {
        return st.g("roll").int();
    }
    let w = last_winner(st);
    match w {
        Some(0) | Some(1) => Some(1 - w.unwrap()),
        _ => None,
    }
}

/// Premier joueur imposé après une nulle (407.4) ; None sinon.
pub fn forced_first(st: &Json) -> Option<i64> {
    if !st.g("history").arr().is_empty() && chooser(st).is_none() {
        return st.g("history").arr().last().unwrap().g("first").int();
    }
    None
}

pub fn allowed_bfs(st: &Json, pid: usize) -> Vec<String> {
    let used = strs(&st.g("used").arr()[pid]);
    strs(&st.g("bfs").arr()[pid]).into_iter().filter(|b| !used.contains(b)).collect()
}

pub fn can_sideboard(st: &Json) -> bool {
    st.g("mode").str() == Some("bo3")
        && !st.g("history").arr().is_empty()
        && matches!(last_winner(st), Some(0) | Some(1))
}

pub fn seed_of(st: &Json) -> i64 {
    st.g("seed").int().unwrap() * 10 + game_no(st)
}

/// L'IA, quand elle choisit, joue en premier.
pub fn ai_first(_st: &Json) -> i64 {
    AI as i64
}

/// `pick_bfs(st, choose_ai_bf, human_bf)` : battlefields de la manche : BO1 au hasard pour les deux (485.5) ; BO3
/// choix (486.5), l'IA par `choose_ai_bf(allowed)` ou au hasard. Le choix de l'IA ne dépend pas de celui du joueur.
pub fn pick_bfs(
    st: &Json,
    choose_ai_bf: Option<&dyn Fn(&[String]) -> Option<String>>,
    human_bf: Option<&str>,
) -> [String; 2] {
    let mut rng = PyRandom::new(seed_of(st) as i128 * 31 + 5);
    if st.g("mode").str() == Some("bo1") {
        let b0 = strs(&st.g("bfs").arr()[0]);
        let b1 = strs(&st.g("bfs").arr()[1]);
        let x = rng.choice(&b0).clone();
        let y = rng.choice(&b1).clone();
        return [x, y];
    }
    let ok_ai = allowed_bfs(st, AI);
    // `(choose_ai_bf(ok_ai) if choose_ai_bf else None) or rng.choice(ok_ai)`
    let mut b_ai = match choose_ai_bf.and_then(|f| f(&ok_ai)).filter(|b| !b.is_empty()) {
        Some(b) => b,
        None => rng.choice(&ok_ai).clone(),
    };
    if !ok_ai.contains(&b_ai) {
        b_ai = rng.choice(&ok_ai).clone();
    }
    let ok_h = allowed_bfs(st, HUMAN);
    let b_h = match human_bf {
        Some(h) if ok_h.iter().any(|b| b == h) => h.to_string(),
        _ => rng.choice(&ok_h).clone(),
    };
    [b_h, b_ai]
}

/// `record(st, first, bfs, win)` : enregistre une manche finie : premier joueur, battlefields joués, vainqueur (0, 1
/// ou -1 pour nulle).
pub fn record(st: &Json, first: i64, bfs: &[Json], win: i64) -> Json {
    let mut st = st.clone();
    // dict(st, wins=list(...), used=[list(x)...], history=list(...)) : les clés gardent leur place
    let w = st.g("wins").clone();
    st.set("wins", w);
    let u = st.g("used").clone();
    st.set("used", u);
    let h = st.g("history").clone();
    st.set("history", h);
    let gn = game_no(&st);
    st.get_mut("history").unwrap().arr_mut().push(jo! {
        "game" => gn, "first" => first, "bfs" => Json::Arr(bfs.to_vec()), "winner" => win,
    });
    if win == 0 || win == 1 {
        let wv = st.get_mut("wins").unwrap().arr_mut();
        let cur = wv[win as usize].int().unwrap();
        wv[win as usize] = Json::Int(cur + 1);
        for p in 0..2 {
            let b = bfs[p].clone();
            st.get_mut("used").unwrap().arr_mut()[p].arr_mut().push(b); // retirés pour le reste du match (486.5)
        }
    }
    st
}

/// `list.remove(x)` : ValueError si absent.
fn remove_one(v: &mut Vec<String>, n: &str) -> Result<(), String> {
    match v.iter().position(|x| x == n) {
        Some(i) => {
            v.remove(i);
            Ok(())
        }
        None => Err("ValueError: list.remove(x): x not in list".into()),
    }
}

/// `sideboard_swap(deck, out_cards, in_cards, champion)` : échange 1 pour 1 (403.4) : out_cards quittent le Main Deck
/// pour le sideboard, in_cards font l'inverse. Le Chosen Champion peut être changé pour une unité Champion du Main Deck
/// ou du sideboard (601.1.c.4) ; l'ancien va alors au sideboard. Venu du sideboard, c'est un échange 1 pour 1 ; venu du
/// Main Deck, il faut faire entrer une carte de plus qu'il n'en sort pour garder la taille du Main Deck (403.4.c).
pub fn sideboard_swap(deck: &Json, out_cards: &[String], in_cards: &[String], champion: Option<&str>) -> Result<Json, String> {
    let n_main = strs(deck.g("main")).len();
    let mut main = strs(deck.g("main"));
    let mut side = strs(deck.g("sideboard"));
    for n in out_cards {
        remove_one(&mut main, n)?;
    }
    for n in in_cards {
        remove_one(&mut side, n)?;
    }
    main.extend(in_cards.iter().cloned());
    side.extend(out_cards.iter().cloned());
    let mut d = deck.clone();
    let cur = deck.g("champion").str().map(|s| s.to_string());
    if let Some(champion) = champion.filter(|c| !c.is_empty()) {
        if Some(champion) != cur.as_deref() {
            let in_main = main.iter().any(|x| x == champion);
            if !in_main && !side.iter().any(|x| x == champion) {
                return Err(format!(
                    "ValueError: {}",
                    tr(
                        "le nouveau Chosen Champion doit venir du Main Deck ou du sideboard (601.1.c.4)",
                        "the new Chosen Champion must come from the Main Deck or the sideboard (601.1.c.4)"
                    )
                ));
            }
            if in_main {
                remove_one(&mut main, champion)?;
            } else {
                remove_one(&mut side, champion)?;
            }
            // l'ancien champion va au sideboard (deck["champion"] : KeyError s'il manque)
            match deck.get("champion") {
                Some(Json::Str(c)) => side.push(c.clone()),
                Some(_) => return Err("TypeError: champion".into()),
                None => return Err("KeyError: 'champion'".into()),
            }
            d.set("champion", champion);
        }
    }
    if main.len() != n_main {
        return Err(format!(
            "ValueError: {}",
            tr(
                "échange 1 pour 1 : autant de cartes sortent que de cartes entrent, le Main Deck garde sa taille (règles 403.4, 403.4.c)",
                "1-for-1 swap: as many cards go out as come in, the Main Deck keeps its size (rules 403.4, 403.4.c)"
            )
        ));
    }
    d.set("main", main);
    d.set("sideboard", side);
    Ok(d)
}

/// Sideboard de l'IA (2026-12-22, `docs/wiki/pages/match.md`) : (sorties, entrées) contre un deck de référence `adv` de la
/// légende adverse. L'IA connaît la légende et la liste habituelle, comme un joueur qui a vu la manche 1 ; jamais la
/// liste exacte. Lecture des textes de cartes : une carte qui vise un domaine (« enemy Fury ») sert ou est morte ; une
/// carte qui tue un équipement vaut selon le nombre d'équipements ; un contre selon les sorts qu'il prend. Les cartes
/// mortes du Main Deck sortent d'abord, puis des sorts en un ou deux exemplaires. `cles` : cartes jamais sorties.
pub fn sideboard_ia(deck: &Json, adv: &Json, cles: &[&str]) -> (Vec<String>, Vec<String>) {
    use crate::spec::spec;
    const DOM: [&str; 6] = ["Body", "Calm", "Chaos", "Fury", "Mind", "Order"];
    let am = strs(adv.g("main"));
    let ar = strs(adv.g("runes"));
    let dom_adv: Vec<&str> = DOM.iter().copied().filter(|d| ar.iter().any(|r| r.starts_with(d))).collect();
    let n = |f: &dyn Fn(&str) -> bool| am.iter().filter(|c| f(c)).count();
    let gears = n(&|c| spec(c).type_ == "Gear");
    let gros = n(&|c| spec(c).type_ == "Spell" && spec(c).p >= 2);
    let vises = n(&|c| spec(c).type_ == "Spell" && spec(c).text.to_lowercase().contains("unit"));
    let val = |c: &str| -> f64 {
        let t = spec(c).text.to_lowercase();
        let vise: Vec<&&str> = DOM.iter().filter(|d| t.contains(&format!("enemy {}", d.to_lowercase()))).collect();
        if !vise.is_empty() {
            return if vise.iter().any(|d| dom_adv.contains(d)) { 3.0 } else { -5.0 };
        }
        if c == "Decree of Strength" {
            return if dom_adv.contains(&"Mind") { 3.0 } else { -5.0 };
        }
        if t.contains("kill a gear") || t.contains("kill all gear") || t.contains("choose an enemy gear") {
            return if gears >= 6 { 2.5 } else if gears >= 4 { 1.0 } else if t.contains("may kill a gear") { 0.0 } else { -3.0 };
        }
        if t.contains("counter a spell with power cost 2") {
            return if gros >= 3 { 2.2 } else { -3.0 };
        }
        if t.contains("counter an enemy spell or ability that chooses") {
            return if vises >= 10 { 1.0 } else { 0.0 };
        }
        0.0
    };
    let main = strs(deck.g("main"));
    let ex = |c: &str| main.iter().filter(|x| x.as_str() == c).count();
    let mut entrees: Vec<(f64, String)> = strs(deck.g("sideboard")).into_iter().map(|c| (val(&c), c)).filter(|x| x.0 >= 1.0).collect();
    entrees.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap().then(a.1.cmp(&b.1)));
    let mut sorties: Vec<(f64, String)> = main
        .iter()
        .filter(|c| !cles.contains(&c.as_str()))
        .filter_map(|c| {
            let v = val(c);
            // carte sans effet particulier : seulement un sort ou un équipement en un ou deux exemplaires
            let souple = spec(c).type_ != "Unit" && ex(c) <= 2;
            (v < 0.0 || v == 0.0 && souple).then(|| (v + if v == 0.0 { 0.1 * ex(c) as f64 } else { 0.0 }, c.clone()))
        })
        .collect();
    sorties.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap().then(a.1.cmp(&b.1)));
    let (mut o, mut i) = (vec![], vec![]);
    for ((vi, ci), (vo, co)) in entrees.into_iter().zip(sorties) {
        // une carte morte se remplace par tout ce qui sert ; une carte correcte, seulement par une carte forte
        if i.len() >= 5 || vi - vo < 2.0 {
            break;
        }
        i.push(ci);
        o.push(co);
    }
    (o, i)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn deck() -> Json {
        crate::json::parse(r#"{"champion":"A","main":["A2","x","y"],"sideboard":["B","z"]}"#).unwrap()
    }
    fn s(v: &[&str]) -> Vec<String> {
        v.iter().map(|x| x.to_string()).collect()
    }

    // 601.1.c.4 : l'ancien Chosen Champion va au sideboard
    #[test]
    fn champion_du_sideboard() {
        let d = sideboard_swap(&deck(), &[], &[], Some("B")).unwrap();
        assert_eq!(d.g("champion").str(), Some("B"));
        assert_eq!(strs(d.g("main")), s(&["A2", "x", "y"]));
        assert_eq!(strs(d.g("sideboard")), s(&["z", "A"]));
    }

    // venu du Main Deck : une entrée de plus est exigée (403.4.c)
    #[test]
    fn champion_du_main_deck() {
        assert!(sideboard_swap(&deck(), &[], &[], Some("A2")).is_err());
        let d = sideboard_swap(&deck(), &[], &s(&["z"]), Some("A2")).unwrap();
        assert_eq!(d.g("champion").str(), Some("A2"));
        assert_eq!(strs(d.g("main")), s(&["x", "y", "z"]));
        assert_eq!(strs(d.g("sideboard")), s(&["B", "A"]));
    }
}
