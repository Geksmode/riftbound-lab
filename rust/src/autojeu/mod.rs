//! Auto-jeu (2026-12-29) : une politique apprise en jouant contre elle-même (de zéro, ou après avoir imité une IA), sans recherche ni règle de jeu écrite
//! à la main. Voir `docs/wiki/pages/turnseer.md` (pourquoi) et `docs/wiki/pages/autojeu.md` (comment, mesures).
//!
//! `vue` : ce que le joueur voit, en nombres (jamais la main adverse ni l'ordre des decks) ; `reseau` : politique et valeur,
//! calcul et gradient ; `agent` : le joueur ; `chercheur` : le joueur qui simule la suite. L'apprentissage est un outil : `outils::ppo`, `outils::etude` et
//! `outils::lecons` (apprendre des simulations), et
//! `outils::imite` pour le départ appris sur les coups d'une autre IA (glouton, niveau 8) ; commande `autojeu`.
pub mod agent;
pub mod chercheur;
pub mod reseau;
pub mod vue;
