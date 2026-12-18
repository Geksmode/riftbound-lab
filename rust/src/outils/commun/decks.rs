//! Deck légal au hasard (`rdeck`) : même procédé que `train/t_rand.py` et `exp_general.py`.
use crate::json::{self, Json};
use crate::pyrandom::PyRandom;
use crate::train::{self, TDeck};

struct Cat {
    cards: Vec<Json>,
    leg: Vec<usize>,
    /// terrains dans l'ordre du catalogue (`t_rand`)
    bf: Vec<String>,
    /// terrains triés (`exp_general.BFS`)
    bf_tries: Vec<String>,
}

fn cat() -> &'static Cat {
    static C: std::sync::OnceLock<Cat> = std::sync::OnceLock::new();
    C.get_or_init(|| {
        let j = json::parse(&train::catalog()).expect("catalogue illisible");
        let cards = j.g("cards").arr().to_vec();
        let leg = (0..cards.len()).filter(|&i| cards[i].g("t").str() == Some("Legend") && cards[i].g("m").truthy()).collect();
        let bf: Vec<String> = cards
            .iter()
            .filter(|c| c.g("t").str() == Some("Battlefield") && c.g("m").truthy() && !c.g("ban").truthy())
            .map(|c| c.g("n").str().unwrap().to_string())
            .collect();
        let mut bf_tries = bf.clone();
        bf_tries.sort();
        Cat { cards, leg, bf, bf_tries }
    })
}

fn strs(j: &Json) -> Vec<String> {
    j.arr().iter().map(|x| x.str().unwrap_or("").to_string()).collect()
}

/// Deck au hasard au format de la page (dict). `terrains_tries` : tirer les terrains dans l'ordre alphabétique
/// (`exp_general`) ou dans celui du catalogue (`t_rand`).
pub fn rdeck_json(rng: &mut PyRandom, terrains_tries: bool) -> Json {
    let cat = cat();
    let bf_all = if terrains_tries { &cat.bf_tries } else { &cat.bf };
    for _ in 0..50 {
        let lg = &cat.cards[*rng.choice(&cat.leg)];
        let dom = strs(lg.g("d"));
        let ltg = strs(lg.g("tg"));
        let within = |c: &Json| strs(c.g("d")).iter().all(|x| dom.contains(x));
        let ch: Vec<&Json> = cat
            .cards
            .iter()
            .filter(|c| {
                c.g("t").str() == Some("Unit")
                    && c.g("s").str() == Some("Champion")
                    && c.g("m").truthy()
                    && strs(c.g("tg")).iter().any(|t| ltg.contains(t))
                    && within(c)
            })
            .collect();
        let pool: Vec<String> = cat
            .cards
            .iter()
            .filter(|c| {
                matches!(c.g("t").str(), Some("Unit" | "Spell" | "Gear"))
                    && c.g("m").truthy()
                    && within(c)
                    && !matches!(c.g("s").str(), Some("Champion" | "Signature"))
                    && !c.g("ban").truthy()
                    && !c.g("tx").str().unwrap_or("").contains("Unique")
            })
            .map(|c| c.g("n").str().unwrap().to_string())
            .collect();
        if ch.is_empty() || pool.len() < 14 {
            continue;
        }
        let mut main: Vec<String> = vec![];
        while main.len() < 39 {
            let n = rng.choice(&pool).clone();
            if main.iter().filter(|x| **x == n).count() < 3 {
                main.push(n);
            }
        }
        let champ = rng.choice(&ch).g("n").str().unwrap().to_string();
        let r0 = format!("{} Rune", dom[0]);
        let r1 = format!("{} Rune", dom[dom.len() - 1]);
        let runes: Vec<String> = std::iter::repeat_n(r0, 6).chain(std::iter::repeat_n(r1, 6)).collect();
        let bfs = rng.sample(bf_all, 3);
        let d = crate::jo! {
            "name" => "r", "legend" => lg.g("n").str().unwrap().to_string(), "champion" => champ, "main" => main,
            "runes" => runes, "battlefields" => bfs,
        };
        if !train::validate(&d).iter().any(|x| !x.starts_with('⚠')) {
            return d;
        }
    }
    panic!("RuntimeError: pas de deck")
}

/// `rdeck(rng)` d'`exp_general.py` : deck légal au hasard, terrains triés, au format `TDeck` (face à LeBlanc).
pub fn rdeck(rng: &mut PyRandom) -> TDeck {
    train::deck_arg(&rdeck_json(rng, true), train::leblanc).expect("deck validé")
}
