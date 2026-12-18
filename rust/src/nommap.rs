//! Recherche rapide par nom de carte (2026-12-18, profil callgrind : ≈ 40 % du temps de l'IA passait dans les
//! comparaisons de chaînes des `BTreeMap<String,_>` et `BTreeSet<String>` de `spec()`, `impl_of()` et du registre).
//!
//! Table de hachage FNV-1a, sans dépendance. **Aucune itération n'est exposée** : seules `get`, `contains` et
//! `is_empty` existent, donc l'ordre interne de la table ne peut jamais influencer une partie (même graine = même
//! partie). Les collections ordonnées d'origine restent la source pour tout parcours.
use std::collections::{HashMap, HashSet};
use std::hash::{BuildHasherDefault, Hasher};

/// FNV-1a 64 bits : rapide sur les noms courts, déterministe.
#[derive(Default)]
pub struct Fnv(u64);

impl Hasher for Fnv {
    #[inline]
    fn finish(&self) -> u64 {
        self.0
    }
    #[inline]
    fn write(&mut self, bytes: &[u8]) {
        let mut h = if self.0 == 0 { 0xcbf2_9ce4_8422_2325 } else { self.0 };
        for &b in bytes {
            h ^= b as u64;
            h = h.wrapping_mul(0x0100_0000_01b3);
        }
        self.0 = h;
    }
}

type B = BuildHasherDefault<Fnv>;

/// Index nom → valeur, en lecture seule après construction.
pub struct NomIndex<T: 'static> {
    m: HashMap<&'static str, T, B>,
}

impl<T: 'static> NomIndex<T> {
    pub fn new<'a, I: IntoIterator<Item = (&'static str, T)>>(it: I) -> Self {
        NomIndex { m: it.into_iter().collect() }
    }
    #[inline]
    pub fn get(&self, name: &str) -> Option<&T> {
        self.m.get(name)
    }
}

/// Ensemble de noms : appartenance seulement (remplace `BTreeSet<String>` là où on ne fait que `contains`).
#[derive(Default, Clone, Debug)]
pub struct NomSet {
    s: HashSet<String, B>,
}

impl NomSet {
    #[inline]
    pub fn contains(&self, name: &str) -> bool {
        self.s.contains(name)
    }
    #[inline]
    pub fn is_empty(&self) -> bool {
        self.s.is_empty()
    }
    pub fn insert(&mut self, name: String) -> bool {
        self.s.insert(name)
    }
    pub fn len(&self) -> usize {
        self.s.len()
    }
}
