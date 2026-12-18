//! Paquets et préréglages de la table.
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ paquets
/// Paquet de la table (dict Python : legend, champion, main, runes, battlefields, battlefield, sideboard, key).
#[derive(Clone, Debug)]
pub struct TDeck {
    pub legend: String,
    pub champion: Option<String>,
    pub main: Vec<String>,
    pub runes: Vec<String>,
    pub battlefields: Vec<String>,
    pub battlefield: String,
    pub sideboard: Vec<String>,
    pub key: String,
    /// 103.1 : les 3 légendes choisies pour Neeko, Blending In (vide sinon)
    pub extra_legends: Vec<String>,
}

impl TDeck {
    pub fn list(&self) -> DeckList {
        DeckList {
            legend: self.legend.clone(),
            champion: self.champion.clone(),
            main: self.main.clone(),
            runes: self.runes.clone(),
            battlefield: self.battlefield.clone(),
            extra_legends: self.extra_legends.clone(),
        }
    }
    pub fn with_bf(&self, bf: &str) -> TDeck {
        let mut d = self.clone();
        d.battlefield = bf.to_string();
        d
    }
    /// le dict Python, pour `validate`
    pub fn json(&self) -> Json {
        jo! {
            "legend" => self.legend.clone(), "champion" => self.champion.clone(), "main" => self.main.clone(),
            "runes" => self.runes.clone(), "battlefields" => self.battlefields.clone(), "sideboard" => self.sideboard.clone(),
            "battlefield" => self.battlefield.clone(), "key" => self.key.clone(),
            "extra_legends" => self.extra_legends.clone(),
        }
    }
}

pub fn tload(key: &str) -> TDeck {
    let l = load(key, None);
    TDeck {
        legend: l.deck.legend,
        champion: l.deck.champion,
        main: l.deck.main,
        runes: l.deck.runes,
        battlefields: l.battlefields,
        battlefield: l.deck.battlefield,
        sideboard: l.sideboard,
        key: l.key,
        extra_legends: l.deck.extra_legends,
    }
}

/// `decks.edit(deck, out, add)`
pub fn edit(d: &TDeck, out: &[(&str, usize)], add: &[(&str, usize)]) -> TDeck {
    let mut d = d.clone();
    for (n, q) in out {
        for _ in 0..*q {
            let i = d.main.iter().position(|x| x == n).unwrap();
            d.main.remove(i);
        }
    }
    for (n, q) in add {
        for _ in 0..*q {
            d.main.push(n.to_string());
        }
    }
    d
}

/// `G2` : Akali G2 (Gorica)
pub fn g2() -> TDeck {
    let g = tload("akali_gorica_rq-singapore");
    let gl = edit(&g, &[("Long Sword", 2)], &[("Akali, Silent", 1), ("Ferrous Forerunner", 1)]);
    edit(&gl, &[("Defy", 3)], &[("Ferrous Forerunner", 1), ("Lonely Poro", 1), ("Scuttle Crab", 1)])
}

/// `L` : LeBlanc IQ#5 (Gyatarina)
pub fn leblanc() -> TDeck {
    tload("leblanc_gyatarina_ccs-iq5_1st")
}

/// `PRESETS`
pub(super) fn presets() -> Vec<(&'static str, &'static str, TDeck)> {
    vec![("akali-g2", "Akali G2 (Gorica)", g2()), ("leblanc-iq5", "LeBlanc IQ#5 (Gyatarina)", leblanc())]
}
/// Harnais différentiel seulement (natif, `RB_TABLE_AI=random`) : l IA de la table est un RandomAgent et aucun plan
/// n est utilisé, des deux côtés (rust/diff/table.py fait de même en Python), tant que l IA n est pas portée.
pub(super) fn stub_ai() -> bool {
    #[cfg(not(target_arch = "wasm32"))]
    {
        std::env::var("RB_TABLE_AI").is_ok_and(|v| v == "random")
    }
    #[cfg(target_arch = "wasm32")]
    {
        false
    }
}


/// `_plan_for(deck)` : plan de jeu connu pour la légende du deck, sinon l'IA générique (aucun plan).
/// Légendes méta d'après ban (`plans_legendes::META`) : plans mesurés (`plan_mesure` : Gorica pour Akali, Hook tempo pour
/// LeBlanc, fiches tirées des listes de tournoi pour les autres), gardés par deux tests séquentiels en mode `meta`
/// (52,9 % ± 1,1 sur 504 paires, graines 12100000 ; 53,0 % ± 1,1 sur 448 paires, graines 12200000). Les fiches tirées
/// des guides ne sont pas branchées (aucun gain démontré) : `docs/memoire/plans-par-legende.md`.
pub(super) fn plan_for(d: &TDeck) -> Arc<dyn Plan> {
    if stub_ai() {
        return Arc::new(NoPlan);
    }
    if crate::plans_legendes::META.contains(&d.legend.as_str()) {
        return crate::plans_legendes::plan_mesure(&d.list());
    }
    Arc::new(NoPlan)
}

pub(super) fn short_name(d: &TDeck) -> String {
    d.legend.split(',').next().unwrap_or("?").to_string()
}

pub(super) fn strs(j: &Json) -> Vec<String> {
    j.arr().iter().map(|x| x.str().unwrap_or("").to_string()).collect()
}

/// `_deck(x, default)` : deck donné par la page : clé de PRESETS, clé de decks.json, ou dict {legend, champion, main,
/// runes, battlefields}.
pub fn deck_arg(x: &Json, default: fn() -> TDeck) -> Result<TDeck, String> {
    match x {
        Json::Null => return Ok(default()),
        Json::Str(s) if s.is_empty() => return Ok(default()),
        Json::Str(s) if !s.trim_start().starts_with('{') => {
            if let Some(p) = presets().into_iter().find(|p| p.0 == s) {
                return Ok(p.2);
            }
            if !decks().contains_key(s.as_str()) {
                return Err(format!("KeyError: {}", py_quote(s)));
            }
            return Ok(tload(s));
        }
        _ => {}
    }
    let d = match x {
        Json::Str(s) => parse(s).map_err(|e| format!("JSONDecodeError: {e}"))?,
        j => j.clone(),
    };
    let err: Vec<String> = validate(&d).into_iter().filter(|e| !e.starts_with('⚠')).collect();
    if !err.is_empty() {
        return Err(format!("ValueError: {}{}", tr("Deck invalide : ", "Invalid deck: "), err.join(" ; ")));
    }
    let bfs = strs(d.g("battlefields"));
    let name = d.g("name");
    Ok(TDeck {
        legend: d.g("legend").str().unwrap_or("").to_string(),
        champion: d.g("champion").str().map(|s| s.to_string()),
        main: strs(d.g("main")),
        runes: strs(d.g("runes")).into_iter().map(|r| r.replace(" Rune", "")).collect(),
        battlefield: bfs[0].clone(),
        battlefields: bfs,
        sideboard: strs(d.g("sideboard")),
        key: if name.truthy() { name.str().unwrap_or("perso").to_string() } else { "perso".into() },
        extra_legends: names_of(&d, "extra_legends"),
    })
}
