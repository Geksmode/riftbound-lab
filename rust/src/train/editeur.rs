//! Éditeur de deck et validation.
#[allow(unused_imports)]
use super::*;

// ------------------------------------------------------------------ éditeur de deck
/// Lignes de `cards_unique.csv` (dict par ligne, en-têtes du fichier).
pub(super) fn spec_rows() -> &'static Vec<BTreeMap<String, String>> {
    pub(super) static R: std::sync::OnceLock<Vec<BTreeMap<String, String>>> = std::sync::OnceLock::new();
    R.get_or_init(|| {
        let rows = parse_csv(include_str!("../../../riftbound/cards/cards_unique.csv"));
        let head = rows[0].clone();
        rows[1..]
            .iter()
            .filter(|r| r.len() >= head.len())
            .map(|r| head.iter().cloned().zip(r.iter().cloned()).collect())
            .collect()
    })
}

pub(super) fn col<'a>(r: &'a BTreeMap<String, String>, k: &str) -> &'a str {
    r.get(k).map(|s| s.as_str()).unwrap_or("")
}

pub(super) fn bar(s: &str) -> Vec<String> {
    s.split('|').filter(|x| !x.is_empty()).map(|x| x.to_string()).collect()
}

/// `_BAN` : cartes bannies en Standard
pub(super) fn ban() -> &'static BTreeMap<String, String> {
    pub(super) static B: std::sync::OnceLock<BTreeMap<String, String>> = std::sync::OnceLock::new();
    B.get_or_init(|| {
        let mut m = BTreeMap::new();
        for x in spec_rows() {
            let b = col(x, "banned_standard");
            if !b.is_empty() {
                m.insert(col(x, "name").to_string(), b.to_string());
            }
        }
        m
    })
}

pub(super) fn modeled(n: &str) -> bool {
    impl_of(n).is_some()
}

/// Carte jouable par le moteur (outils hors de la table : `outils::prefs`).
pub fn carte_modelisee(n: &str) -> bool {
    modeled(n)
}

/// `catalog()` : toutes les cartes du jeu pour l'éditeur : m=1 si la carte est modélisée (jouable).
pub fn catalog() -> String {
    let mut out = vec![];
    for x in spec_rows() {
        if col(x, "supertype") == "Token" {
            continue;
        }
        let n = col(x, "name");
        out.push(jo! {
            "id" => col(x, "id"), "n" => n, "t" => col(x, "type"), "s" => col(x, "supertype"), "d" => bar(col(x, "domain")),
            "e" => col(x, "energy_cost"), "p" => col(x, "power_cost"), "mi" => col(x, "might"), "tg" => bar(col(x, "tags")),
            "k" => col(x, "keywords"), "tx" => col(x, "text"), "set" => col(x, "set_code"), "r" => col(x, "rarity"),
            "ban" => col(x, "banned_standard"),
            "m" => if modeled(n) || col(x, "type") == "Rune" { 1 } else { 0 },
        });
    }
    let mut pre: Vec<Json> =
        presets().into_iter().map(|(k, name, d)| jo! { "key" => k, "name" => name, "deck" => export(&d) }).collect();
    for (k, m) in decks() {
        let d = tload(k);
        let or_empty = |key: &str| -> Json {
            let v = m.g(key);
            if v.truthy() {
                v.clone()
            } else {
                "".into()
            }
        };
        pre.push(jo! {
            "key" => k.clone(), "name" => k.replace('_', " · "), "deck" => export(&d), "player" => or_empty("player"),
            "event" => or_empty("event"), "place" => or_empty("placement"), "date" => or_empty("date"), "ban" => banned(&d),
        });
    }
    let dflt = default_decks();
    let legends: Vec<Json> = spec_rows()
        .iter()
        .filter(|x| col(x, "type") == "Legend")
        .map(|x| {
            let n = col(x, "name");
            jo! { "n" => n, "d" => bar(col(x, "domain")), "key" => dflt.get(n).cloned() }
        })
        .collect();
    jo! { "cards" => Json::Arr(out), "presets" => Json::Arr(pre), "legends" => Json::Arr(legends) }.dumps(false)
}

/// `_place(k)` : classement du deck (999 sans classement)
pub(super) fn place(k: &str) -> i64 {
    let p = decks()[k].g("placement");
    let s = if p.truthy() { py_str_json(p) } else { String::new() };
    let digits: String = s.chars().filter(|c| c.is_ascii_digit()).collect();
    digits.parse().unwrap_or(999)
}

/// `_banned(d)` : cartes du deck bannies en Standard depuis la liste : jouables, signalées.
pub(super) fn banned(d: &TDeck) -> Vec<String> {
    let mut all: Vec<&String> = vec![&d.legend];
    all.extend(d.champion.iter());
    all.extend(d.main.iter());
    all.extend(d.sideboard.iter());
    all.extend(d.battlefields.iter());
    let s: BTreeSet<String> = all.into_iter().filter(|n| !n.is_empty() && ban().contains_key(*n)).cloned().collect();
    s.into_iter().collect()
}

/// `default_decks()` : deck par défaut de l'IA pour chaque légende (menu de sélection). Parmi les listes jouables :
/// sans carte bannie d'abord, puis la liste retenue à la dernière collecte (en-tête `# defaut:` du fichier brut,
/// `riftbound/decks/README.md`), puis avec sideboard, puis le meilleur classement. Une liste retenue qui reçoit un
/// ban cède donc la place à une liste légale.
pub fn default_decks() -> BTreeMap<String, String> {
    let mut best: BTreeMap<String, ((i64, i64, i64, i64, String), String)> = BTreeMap::new();
    for k in decks().keys() {
        let d = tload(k);
        if validate(&d.json()).iter().any(|e| !e.starts_with('⚠')) {
            continue;
        }
        let rank = (
            if banned(&d).is_empty() { 0 } else { 1 },
            if decks()[k].g("defaut").truthy() { 0 } else { 1 },
            if d.sideboard.is_empty() { 1 } else { 0 },
            place(k),
            k.clone(),
        );
        let better = match best.get(&d.legend) {
            None => true,
            Some((r, _)) => rank < *r,
        };
        if better {
            best.insert(d.legend.clone(), (rank, k.clone()));
        }
    }
    best.into_iter().map(|(lg, (_, k))| (lg, k)).collect()
}

pub(super) fn export(d: &TDeck) -> Json {
    jo! {
        "legend" => d.legend.clone(), "champion" => d.champion.clone(), "main" => d.main.clone(),
        "runes" => d.runes.iter().map(|r| if r.ends_with(" Rune") { r.clone() } else { format!("{r} Rune") }).collect::<Vec<_>>(),
        "battlefields" => d.battlefields.clone(), "sideboard" => d.sideboard.clone(),
        "extra_legends" => d.extra_legends.clone(),
    }
}

/// Liste d'un dict Python (`list(d.get(k) or [])`), textes seulement.
pub(super) fn names_of(d: &Json, k: &str) -> Vec<String> {
    d.g(k).arr().iter().filter_map(|x| x.str().map(|s| s.to_string())).collect()
}

/// La carte qui demande des légendes en plus à la construction (103.1).
pub const NEEKO: &str = "Neeko, Blending In";

/// `validate(d)` : règles de construction (103) et cartes non modélisées. Renvoie la liste des problèmes (vide =
/// jouable).
pub fn validate(d: &Json) -> Vec<String> {
    let s = specs();
    let mut err = vec![];
    let lg = d.g("legend").str().filter(|x| !x.is_empty()).map(|x| x.to_string());
    let ch = d.g("champion").str().filter(|x| !x.is_empty()).map(|x| x.to_string());
    let main = names_of(d, "main");
    let runes = names_of(d, "runes");
    let bfs = names_of(d, "battlefields");
    let side = names_of(d, "sideboard");
    let is_type = |n: &str, t: &str| s.get(n).is_some_and(|x| x.type_ == t);
    let lg_ok = lg.as_deref().is_some_and(|l| is_type(l, "Legend"));
    let mut ident: BTreeSet<String> = BTreeSet::new();
    let mut ltags: BTreeSet<String> = BTreeSet::new();
    if !lg_ok {
        err.push(tr("choisis une légende", "choose a legend"));
    } else {
        let l = &s[lg.as_deref().unwrap()];
        ident = l.domains.iter().cloned().collect();
        ltags = l.tags.clone();
    }
    let ch_ok = ch.as_deref().is_some_and(|c| s.get(c).is_some_and(|x| x.super_ == "Champion" && x.type_ == "Unit"));
    if !ch_ok {
        err.push(tr("choisis un champion (unité Champion)", "choose a champion (Champion unit)"));
    } else if lg_ok && s[ch.as_deref().unwrap()].tags.intersection(&ltags).next().is_none() {
        let c = ch.as_deref().unwrap();
        let lt: Vec<&str> = ltags.iter().map(|x| x.as_str()).collect();
        err.push(tr(
            format!("{c} n'a pas le tag de la légende ({})", lt.join(", ")),
            format!("{c} doesn't have the legend's tag ({})", lt.join(", ")),
        ));
    }
    let nmain = main.len() + if ch.is_some() { 1 } else { 0 };
    if nmain < 40 {
        err.push(tr(
            format!("deck principal : {nmain}/40 cartes (champion compris)"),
            format!("main deck: {nmain}/40 cards (champion included)"),
        ));
    }
    // Counter(main + [ch]) : ordre d'arrivée
    let mut cnt: Vec<(String, i64)> = vec![];
    let add = |c: &mut Vec<(String, i64)>, n: &str| match c.iter_mut().find(|x| x.0 == n) {
        Some(e) => e.1 += 1,
        None => c.push((n.to_string(), 1)),
    };
    for n in main.iter().chain(ch.iter()) {
        add(&mut cnt, n);
    }
    if side.len() > 10 {
        err.push(tr(format!("sideboard : {}/10 cartes au plus", side.len()), format!("sideboard: {}/10 cards at most", side.len())));
    }
    let mut tot = cnt.clone();
    for n in &side {
        add(&mut tot, n);
    }
    tot.sort();
    for (n, q) in &tot {
        if *q > 3 {
            err.push(if side.contains(n) {
                tr(format!("{n} : {q} exemplaires (3 au plus, sideboard compris)"), format!("{n}: {q} copies (3 at most, sideboard included)"))
            } else {
                tr(format!("{n} : {q} exemplaires (3 au plus)"), format!("{n}: {q} copies (3 at most)"))
            });
        }
        if s.get(n.as_str()).is_some_and(|x| x.text.contains("Unique")) && *q > 1 {
            err.push(tr(format!("{n} est Unique : 1 exemplaire au plus"), format!("{n} is Unique: 1 copy at most")));
        }
    }
    let sig: i64 = cnt.iter().filter(|(n, _)| s.get(n.as_str()).is_some_and(|x| x.super_ == "Signature")).map(|x| x.1).sum();
    if sig > 3 {
        err.push(tr(format!("{sig} cartes Signature (3 au plus)"), format!("{sig} Signature cards (3 at most)")));
    }
    if lg.is_some() && !ident.is_empty() {
        let all: BTreeSet<&String> = cnt.iter().map(|x| &x.0).chain(side.iter()).collect();
        for n in all {
            let Some(sp) = s.get(n.as_str()) else {
                err.push(tr(format!("carte inconnue : {n}"), format!("unknown card: {n}")));
                continue;
            };
            if matches!(sp.type_.as_str(), "Rune" | "Battlefield" | "Legend") {
                let ins = side.contains(n);
                err.push(tr(
                    format!("{n} ne va pas dans le deck principal{}", if ins { " ni dans le sideboard" } else { "" }),
                    format!("{n} can't go in the main deck{}", if ins { " or the sideboard" } else { "" }),
                ));
            }
            // 103.2.b.5 : une carte sans domaine (Neutral, « Colorless » dans la base : Neeko) va dans tout deck
            if !sp.domains.iter().all(|x| x == "Colorless" || ident.contains(x)) {
                err.push(tr(format!("{n} est hors des domaines de la légende"), format!("{n} is outside the legend's domains")));
            }
            if sp.super_ == "Signature" && sp.tags.intersection(&ltags).next().is_none() {
                err.push(tr(format!("{n} est une Signature d'un autre champion"), format!("{n} is another champion's Signature")));
            }
        }
    }
    if runes.len() != 12 {
        err.push(format!("runes : {}/12", runes.len()));
    }
    let rs: BTreeSet<&String> = runes.iter().collect();
    for r in rs {
        let dom = r.replace(" Rune", "");
        if !ident.is_empty() && !ident.contains(&dom) {
            err.push(tr(format!("{r} hors des domaines de la légende"), format!("{r} is outside the legend's domains")));
        }
    }
    let ub: BTreeSet<&String> = bfs.iter().collect();
    if bfs.len() != 3 || ub.len() != 3 {
        err.push(tr(format!("battlefields : {}/3 différents", ub.len()), format!("battlefields: {}/3 different", ub.len())));
    }
    for b in &bfs {
        if !is_type(b, "Battlefield") {
            err.push(tr(format!("{b} n'est pas un battlefield"), format!("{b} is not a battlefield")));
        } else if crate::cards_helpers::is_token(b) {
            // Baron Pit, Brush : « You can't start the game with a token battlefield. »
            err.push(tr(format!("{b} est un jeton : on ne peut pas commencer la partie avec"), format!("{b} is a token: you can't start the game with it")));
        }
    }
    // 103.1 : « If Neeko is in your deck, choose 3 different legends in addition to your starting legend. (Different
    // means none match names.) » ; choix fait à la construction (sideboard compris : il peut entrer en BO3).
    let extra = names_of(d, "extra_legends");
    let neeko = cnt.iter().any(|x| x.0 == NEEKO) || side.iter().any(|x| x == NEEKO);
    if neeko {
        let ux: BTreeSet<&String> = extra.iter().collect();
        if extra.len() != 3 || ux.len() != 3 {
            err.push(tr(
                format!("{NEEKO} : choisis 3 légendes différentes en plus de ta légende ({}/3)", ux.len()),
                format!("{NEEKO}: choose 3 different legends in addition to your legend ({}/3)", ux.len()),
            ));
        }
        for x in &ux {
            if !is_type(x, "Legend") {
                err.push(tr(format!("{x} n'est pas une légende"), format!("{x} is not a legend")));
            } else if lg.as_deref() == Some(x.as_str()) {
                err.push(tr(format!("{x} est déjà ta légende de départ"), format!("{x} is already your starting legend")));
            }
        }
    } else if !extra.is_empty() {
        err.push(tr(
            format!("⚠ légendes supplémentaires sans {NEEKO} : elles ne serviront pas"),
            format!("⚠ extra legends without {NEEKO}: they won't be used"),
        ));
    }
    let mut every: BTreeSet<&String> = cnt.iter().map(|x| &x.0).chain(side.iter()).chain(bfs.iter()).collect();
    if let Some(l) = &lg {
        every.insert(l);
    }
    if neeko {
        every.extend(extra.iter());
    }
    let todo: Vec<&str> = every.iter().filter(|n| s.contains_key(n.as_str()) && !modeled(n)).map(|n| n.as_str()).collect();
    if !todo.is_empty() {
        err.push(tr("pas encore modélisées : ", "not modelled yet: ") + &todo.join(", "));
    }
    let bn: Vec<&str> = every.iter().filter(|n| s.contains_key(n.as_str()) && ban().contains_key(n.as_str())).map(|n| n.as_str()).collect();
    if !bn.is_empty() {
        err.push(tr("⚠ bannies en Standard : ", "⚠ banned in Standard: ") + &bn.join(", "));
    }
    err
}

pub(super) fn check(x: &Json) -> Result<String, String> {
    let d = load_state(x)?;
    Ok(Json::from(validate(&d)).dumps(false))
}
