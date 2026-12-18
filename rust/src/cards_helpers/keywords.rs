//! Contrôle des decks, mots-clés et cartes faites seulement de mots-clés (`register_auto`).
use std::collections::BTreeSet;

use crate::cards::{registry, Impl, Registry};
use crate::spec::{spec, specs};
use crate::value::Map;
use super::*;

// ---------------------------------------------------------------------------------------------- decks, mots-clés
/// `deck_problems(deck)` : cartes non modélisées (absentes d'IMPL), jetons, cartes [Unique] en plusieurs exemplaires
/// (825).
pub fn deck_problems(deck: &DeckArg) -> Vec<String> {
    let (cards_, names): (Vec<String>, Vec<String>) = match deck {
        DeckArg::Dict { legend, champion, main, runes, battlefields } => {
            let mut cards_: Vec<String> = champion.iter().cloned().collect();
            cards_.extend(main.iter().cloned());
            cards_.retain(|n| !n.is_empty());
            let mut others: Vec<String> = legend.iter().cloned().collect();
            others.extend(battlefields.iter().cloned());
            others.extend(runes.iter().map(|r| if r.ends_with(" Rune") { r.clone() } else { format!("{r} Rune") }));
            let mut names = cards_.clone();
            names.extend(others.into_iter().filter(|n| !n.is_empty()));
            (cards_, names)
        }
        DeckArg::Names(n) => (n.clone(), n.clone()),
    };
    let mut out = vec![];
    let set: BTreeSet<&String> = names.iter().collect();
    for n in set {
        if !registry().impls.contains_key(n) {
            out.push(format!("{n}: not modelled"));
        } else if is_token(n) {
            out.push(format!("{n}: a token can't be put in a deck (rule 187)"));
        }
    }
    let mut cnt: std::collections::BTreeMap<&String, usize> = std::collections::BTreeMap::new();
    for n in &cards_ {
        *cnt.entry(n).or_default() += 1;
    }
    for (n, c) in cnt {
        if specs().contains_key(n) && keywords_of(n).contains("Unique") && c > 1 {
            out.push(format!("{n}: [Unique], {c} copies"));
        }
    }
    out
}

/// `re.sub(r"\([^)]*\)", rep, text)`
fn strip_parens(text: &str, rep: &str) -> String {
    let cs: Vec<char> = text.chars().collect();
    let mut out = String::new();
    let mut i = 0;
    while i < cs.len() {
        if cs[i] == '(' {
            if let Some(j) = cs[i + 1..].iter().position(|&c| c == ')') {
                out.push_str(rep);
                i += j + 2;
                continue;
            }
        }
        out.push(cs[i]);
        i += 1;
    }
    out
}

/// `keywords_of(name)` : mots-clés imprimés (entre crochets, texte de rappel retiré).
pub fn keywords_of(name: &str) -> BTreeSet<String> {
    let t: Vec<char> = strip_parens(&spec(name).text, "").chars().collect();
    let mut out = BTreeSet::new();
    let mut i = 0;
    // r"\[([A-Z][A-Za-z\-]+)"
    while i < t.len() {
        if t[i] == '[' && i + 2 < t.len() && t[i + 1].is_ascii_uppercase() {
            let mut j = i + 2;
            while j < t.len() && (t[j].is_ascii_alphabetic() || t[j] == '-') {
                j += 1;
            }
            if j > i + 2 {
                out.insert(t[i + 1..j].iter().collect());
                i = j;
                continue;
            }
        }
        i += 1;
    }
    out
}

/// `_KW_SIMPLE`
const KW_SIMPLE: [&str; 14] = [
    "Action", "Reaction", "Accelerate", "Hidden", "Tank", "Ganking", "Backline", "Temporary", "Ambush", "Unique", "Vision",
    "Weaponmaster", "Quick-Draw", "Deploy",
];
/// `_KW_VALUE`
const KW_VALUE: [&str; 5] = ["Assault", "Shield", "Deflect", "Hunt", "Disarm"];

/// `_collect(m, fields)`
fn collect(simple: Option<&str>, valued: Option<&str>, n: Option<i64>, f: &mut KwFields) {
    match simple {
        Some("Action") => f.timing = Some("action"),
        Some("Reaction") => f.timing = Some("reaction"),
        Some("Accelerate") => f.accelerate = true,
        Some("Hidden") => f.hidden = true,
        Some("Ambush") => f.ambush = true,
        Some("Quick-Draw") => f.quickdraw = true,
        Some(s) => f.kw.get_or_insert_with(Map::new).set(s, 1),
        None => {
            let v = valued.unwrap();
            let kw = f.kw.get_or_insert_with(Map::new);
            let cur = kw.g(v).opt_int().unwrap_or(0);
            kw.set(v, cur + n.unwrap_or(1));
        }
    }
}

/// `parse_keywords(name)` : si le texte n'est fait que de mots-clés et de texte de rappel, les champs d'Impl qui le
/// modélisent, sinon None.
pub fn parse_keywords(name: &str) -> Option<KwFields> {
    let sp = specs().get(name)?;
    let t: Vec<char> = strip_parens(&sp.text, " ").chars().collect();
    let mut f = KwFields { kw: Some(Map::new()), ..Default::default() };
    let mut rest = String::new();
    let mut i = 0;
    // r"\[(SIMPLE)\]|\[(VALUE)(?: (\d+))?\]"
    while i < t.len() {
        if t[i] == '[' {
            if let Some(j) = t[i + 1..].iter().position(|&c| c == ']') {
                let inner: String = t[i + 1..i + 1 + j].iter().collect();
                let mut hit = false;
                if KW_SIMPLE.contains(&inner.as_str()) {
                    collect(Some(&inner), None, None, &mut f);
                    hit = true;
                } else if KW_VALUE.contains(&inner.as_str()) {
                    collect(None, Some(&inner), None, &mut f);
                    hit = true;
                } else if let Some((w, d)) = inner.split_once(' ') {
                    if KW_VALUE.contains(&w) && !d.is_empty() && d.chars().all(|c| c.is_ascii_digit()) {
                        collect(None, Some(w), Some(d.parse().unwrap()), &mut f);
                        hit = true;
                    }
                }
                if hit {
                    rest.push(' ');
                    i += j + 2;
                    continue;
                }
            }
        }
        rest.push(t[i]);
        i += 1;
    }
    if !rest.trim_matches(|c| matches!(c, ' ' | '.' | '\n' | '\t')).is_empty() {
        return None;
    }
    if f.kw.as_ref().is_some_and(|m| m.0.is_empty()) {
        f.kw = None;
    }
    Some(f)
}

/// L'Impl d'une carte faite seulement de mots-clés (sans l'enregistrer), ou None.
fn build_auto(name: &str) -> Option<Impl> {
    let f = parse_keywords(name)?;
    let sp = spec(name);
    if matches!(sp.type_.as_str(), "Rune" | "Battlefield" | "Legend") {
        return None;
    }
    if sp.type_ == "Gear" && sp.tags.contains("Equipment") {
        return None; // le bonus de Might n'est pas dans la base (EQUIP_BONUS)
    }
    let mut im = Impl::new(name);
    im.timing = f.timing;
    im.accelerate = f.accelerate;
    im.hidden = f.hidden;
    im.ambush = f.ambush;
    im.quickdraw = f.quickdraw;
    if let Some(kw) = f.kw {
        im.kw = kw;
    }
    im.auto = true;
    Some(im)
}

/// `auto_keywords(name, register)` : l'Impl d'une carte dont le texte n'est que mots-clés et texte de rappel
/// (Sunlit Guardian : [Shield] [Tank]) ; r = Some(registre) l'enregistre.
pub fn auto_keywords(r: Option<&mut Registry>, name: &str) -> Option<Impl> {
    let im = build_auto(name)?;
    if let Some(r) = r {
        r.card(im.clone());
    }
    Some(im)
}

/// `NOT_CARDS` : imprimées dans la base mais pas des cartes jouables.
pub const NOT_CARDS: &[&str] = &["Buff", "XP Tracker"];
/// `TOKEN_NAMES` : jetons sans le supertype Token dans la base.
pub const TOKEN_NAMES: &[&str] = &["Bird", "Sprite", "Gold", "Reflection", "Recruit (NX)", "Mech", "Brush", "Bomb", "Baron Pit"];

/// `is_token(name)` : un jeton (187) ne va pas dans un deck.
pub fn is_token(name: &str) -> bool {
    specs().get(name).is_some_and(|sp| sp.super_ == "Token" || TOKEN_NAMES.contains(&name))
}

/// `register_keyword_only_cards()` : à appeler après les modules de cartes. Renvoie les noms enregistrés.
pub fn register_auto(r: &mut Registry) -> Vec<String> {
    let mut out = vec![];
    for name in specs().keys() {
        if r.impls.contains_key(name) || NOT_CARDS.contains(&name.as_str()) {
            continue;
        }
        if let Some(mut im) = build_auto(name) {
            im.module = Some("auto_keywords");
            r.card(im);
            out.push(name.clone());
        }
    }
    out
}
