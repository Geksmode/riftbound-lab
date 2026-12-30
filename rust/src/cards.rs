//! Registre des comportements de cartes (`cards.py` : `Impl`, `IMPL`, `HOOKS`, `AURA`, `ADDERS`...).
//! Une carte = une entrée `card(nom, Impl { ... })` dans un module de `cardsets/`. Les champs qui sont des fonctions
//! en Python sont des `Value::Fn` (arguments et retour en `Value`), pour traduire chaque carte au plus près.
use std::collections::BTreeMap;
use std::sync::OnceLock;

use crate::spec::{specs, Spec};
use crate::value::{Map, Value};

/// Champs de `Impl` lus par le moteur sur les *autres* objets (`HOOK_FIELDS` de `cards.py`) : chaque carte qui en
/// définit un est rangée dans `HOOKS[champ]` (`Game::providers`).
pub const HOOK_FIELDS: &[&str] = &[
    "death_rep", "fx_death_rep",
    "dmg_bonus", "fx_dmg_bonus", "dmg_prevent", "aura_dmg_prevent", "lethal_any",
    "no_combat_damage", "aura_no_combat", "ignore_tank",
    "cost_aura",
    "extra_locs", "aura_locs", "loc_veto", "only_locs", "forbid_play", "card_kw",
    "units_enter_ready", "cant_move", "fx_cant_move", "aura_cant_move", "move_tax",
    "grant_abilities", "aura_untargetable", "aura_tags",
    "no_ready", "aura_no_ready", "channel_mod", "score_veto", "point_rep", "scoring_extra", "fx_swap_scoring",
    "choice_rep", "minus_extra", "no_counter", "gold_extra", "hide_cost", "hide_slots", "token_rep",
    "grant_add",
    "zone_event", "on_seen", "on_reveal", "reveal_rep",
    "dk_extra", "channel_rep", "move_cost", "extra_hide_slots", "spell_opts", "opt_pay", "token_swap",
];

/// `cards.Impl`. Les champs fonction valent `Value::None` quand la carte ne les définit pas.
#[derive(Clone, Debug, Default)]
pub struct Impl {
    pub name: String,
    pub timing: Option<&'static str>,
    pub hidden: bool,
    pub ambush: bool,
    pub accelerate: bool,
    pub quickdraw: bool,
    pub flow: Value,
    pub repeat: Value,
    /// mots-clés statiques {mot-clé: valeur}
    pub kw: Map,
    pub choices: Value,
    pub resolve: Value,
    pub on_play: Value,
    pub deathknell: Value,
    pub on_event: Value,
    pub might_mod: Value,
    pub untargetable: Value,
    pub cost_mod: Value,
    pub as_played: Value,
    pub bf_event: Value,
    pub legend_event: Value,
    pub effect_event: Value,
    pub no_score: Value,
    /// prédicats de cible revérifiés à la résolution (liste de fonctions) ou None
    pub preds: Value,
    pub dk_choose: Value,
    /// capacités activées (dict par capacité)
    pub abilities: Vec<Map>,
    pub uncounterable: bool,
    pub banish_after: bool,
    pub max_choices: i64,
    /// [(cond(g, o), {kw: valeur})]
    pub kw_if: Vec<(Value, Map)>,
    /// [(cond(g, o), montant)]
    pub might_if: Vec<(Value, i64)>,
    /// [(N, dict(might=, kw={}, ready=True))]
    pub levels: Vec<(i64, Map)>,
    pub aura_kw: Value,
    pub aura_might: Value,
    pub equip_kw: Option<Map>,
    /// False, True ou fonction
    pub enter_ready: Value,
    pub enter_exhausted: bool,
    pub enter_loc: Value,
    /// capacités [Add] : dict(e=, p=[...], exhaust=, kill=, can=...)
    pub add: Vec<Map>,
    pub track_mighty: bool,
    pub ignore_deflect: bool,
    pub extra_cost_fn: Value,
    pub pay_extra: Value,
    pub auto: bool,
    pub module: Option<&'static str>,
    /// champs de HOOK_FIELDS (fonction ou valeur)
    pub hooks: Map,
    pub multi_buff: bool,
    pub assign_last: bool,
    pub tie_recall_all: bool,
    pub equip_tags: Option<Vec<String>>,
    pub might_watch: Option<i64>,
    pub fx_deathknell: Value,
    pub on_discard: Value,
    pub on_leave: Value,
    pub opt_parts: Value,
    pub repeat_all: Value,
    pub all_choices: Value,
    pub alt_costs: Value,
    pub show_off: Value,
    pub show_key: Value,
    /// bonus de might d'un équipement (`bonus=` : ajouté à EQUIP_BONUS)
    pub bonus: Option<i64>,
}

impl Impl {
    pub fn new(name: &str) -> Self {
        Impl { name: name.to_string(), max_choices: 8, enter_ready: Value::Bool(false), ..Default::default() }
    }
    /// valeur d'un champ de HOOK_FIELDS (None si absent)
    pub fn hook(&self, field: &str) -> Value {
        self.hooks.g(field)
    }
    pub fn kw(&self, k: &str) -> i64 {
        self.kw.get(k).map(|v| v.int()).unwrap_or(0)
    }
}

/// `IMPL`, `HOOKS`, `AURA`, `ADDERS`, `CONVERTERS`, `TRACK_MIGHTY` et les titres des questions (`ASK_TEXT`).
#[derive(Default)]
pub struct Registry {
    pub impls: BTreeMap<String, Impl>,
    /// ensembles de noms : appartenance seulement (`nommap::NomSet`, aucun parcours possible)
    pub hooks: BTreeMap<String, crate::nommap::NomSet>,
    pub aura: crate::nommap::NomSet,
    pub adders: crate::nommap::NomSet,
    pub converters: bool,
    pub track_mighty: bool,
    pub ask_text: BTreeMap<String, String>,
}

impl Registry {
    /// `card(name, **kw)` : enregistre le comportement d'une carte (un nom enregistré deux fois est une erreur).
    pub fn card(&mut self, im: Impl) {
        let name = im.name.clone();
        if let Some(prev) = self.impls.get(&name) {
            panic!("card {name:?} is already registered (by {}); a card has one Impl", prev.module.unwrap_or("cards.rs"));
        }
        if !specs().contains_key(&name) {
            panic!("card {name:?} is not in the card database (game.SPEC)");
        }
        if !im.aura_kw.is_none() || !im.aura_might.is_none() {
            self.aura.insert(name.clone());
        }
        if !im.add.is_empty() {
            self.adders.insert(name.clone());
        }
        if im.track_mighty {
            self.track_mighty = true;
        }
        for f in HOOK_FIELDS {
            if im.hook(f).truthy() {
                self.hooks.entry(f.to_string()).or_default().insert(name.clone());
            }
        }
        if im.tie_recall_all {
            self.hooks.entry("tie_recall_all".into()).or_default().insert(name.clone());
        }
        if im.might_watch.is_some_and(|n| n != 0) {
            self.hooks.entry("might_watch".into()).or_default().insert(name.clone());
        }
        if im.add.iter().any(|ad| ad.g("conv").truthy()) {
            self.converters = true;
        }
        self.impls.insert(name, im);
    }

    /// `ask_text(**kinds)`
    pub fn ask_text(&mut self, kinds: &[(&str, &str)]) {
        for (k, v) in kinds {
            if let Some(prev) = self.ask_text.get(*k) {
                if prev != v {
                    panic!("ask kind {k:?} already has the title {prev:?}");
                }
            }
            self.ask_text.insert(k.to_string(), v.to_string());
        }
    }

    pub fn hook_names(&self, field: &str) -> Option<&crate::nommap::NomSet> {
        self.hooks.get(field).filter(|s| !s.is_empty())
    }
}

/// Le registre, construit une fois par `cardsets::register_all` (ordre de `cardsets/__init__.py : MODULES`), en
/// lecture seule ensuite : partagé par toutes les parties et leurs copies.
pub fn registry() -> &'static Registry {
    static R: OnceLock<Registry> = OnceLock::new();
    R.get_or_init(|| {
        let mut r = Registry::default();
        crate::cardsets::register_all(&mut r);
        r
    })
}

/// Même résultat que `registry().impls.get(name)`, par l'index rapide (`nommap`).
pub fn impl_of(name: &str) -> Option<&'static Impl> {
    static I: OnceLock<crate::nommap::NomIndex<&'static Impl>> = OnceLock::new();
    I.get_or_init(|| crate::nommap::NomIndex::new(registry().impls.iter().map(|(k, v)| (k.as_str(), v))))
        .get(name)
        .copied()
}

/// Tout ce que le moteur cherche par le nom d'une carte, trouvé une seule fois (2026-12-30 : ces recherches prenaient un quart d'une
/// décision du niveau 8).
#[derive(Debug)]
pub struct Fiche {
    pub nom: &'static str,
    pub spec: &'static Spec,
    pub ugear: &'static Spec,
    pub im: Option<&'static Impl>,
    /// son Impl donne des mots-clés ou de la Might aux autres (`Registry::aura`)
    pub aura: bool,
    /// champs de `HOOK_FIELDS` que la carte définit (`crochet`)
    pub crochets: u64,
}

/// Fiche de la carte `name` ; une carte absente de la base est une erreur, comme pour `spec`.
pub fn fiche(name: &str) -> &'static Fiche {
    static I: OnceLock<crate::nommap::NomIndex<Fiche>> = OnceLock::new();
    I.get_or_init(|| {
        let r = registry();
        crate::nommap::NomIndex::new(specs().iter().map(|(k, sp)| {
            let crochets = r.hooks.iter().enumerate().filter(|(_, (_, s))| s.contains(k)).fold(0, |m, (i, _)| m | 1 << i);
            let f = Fiche { nom: k, spec: sp, ugear: crate::spec::ugear_spec(k), im: impl_of(k), aura: r.aura.contains(k), crochets };
            (k.as_str(), f)
        }))
    })
    .get(name)
    .unwrap_or_else(|| panic!("carte inconnue : {name}"))
}

/// Bit de `Fiche::crochets` pour ce champ ; 0 si aucune carte ne le définit.
pub fn crochet(field: &str) -> u64 {
    static I: OnceLock<crate::nommap::NomIndex<u64>> = OnceLock::new();
    I.get_or_init(|| {
        let h = &registry().hooks;
        assert!(h.len() <= 64, "plus de 64 crochets : élargir Fiche::crochets");
        crate::nommap::NomIndex::new(h.keys().enumerate().map(|(i, k)| (k.as_str(), 1 << i)))
    })
    .get(field)
    .copied()
    .unwrap_or(0)
}

/// Nom imprimé d'un objet : se lit comme un texte et porte sa fiche, donc jamais de fiche périmée. Copie sans allocation.
#[derive(Clone, Copy)]
pub struct Nom(pub &'static Fiche);

impl Nom {
    pub fn as_str(&self) -> &'static str {
        self.0.nom
    }
}
impl std::ops::Deref for Nom {
    type Target = str;
    fn deref(&self) -> &str {
        self.0.nom
    }
}
impl std::fmt::Debug for Nom {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        std::fmt::Debug::fmt(self.0.nom, f)
    }
}
impl std::fmt::Display for Nom {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        std::fmt::Display::fmt(self.0.nom, f)
    }
}
impl PartialEq<str> for Nom {
    fn eq(&self, o: &str) -> bool {
        self.0.nom == o
    }
}
impl PartialEq<&str> for Nom {
    fn eq(&self, o: &&str) -> bool {
        self.0.nom == *o
    }
}
impl PartialEq<String> for Nom {
    fn eq(&self, o: &String) -> bool {
        self.0.nom == o
    }
}
impl From<&str> for Nom {
    fn from(s: &str) -> Nom {
        Nom(fiche(s))
    }
}
impl From<String> for Nom {
    fn from(s: String) -> Nom {
        Nom(fiche(&s))
    }
}
