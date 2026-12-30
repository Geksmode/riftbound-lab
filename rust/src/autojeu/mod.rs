//! Auto-jeu (2026-12-29) : une politique apprise en jouant contre elle-même (de zéro, ou après avoir imité une IA), sans recherche ni règle de jeu écrite
//! à la main. Voir `docs/wiki/pages/turnseer.md` (pourquoi) et `docs/wiki/pages/autojeu.md` (comment, mesures).
//!
//! `vue` : ce que le joueur voit, en nombres (jamais la main adverse ni l'ordre des decks) ; `reseau` : politique et valeur,
//! calcul et gradient ; `agent` : le joueur ; `chercheur` : le joueur qui simule la suite ; `ppo` : l'apprentissage ; `etude` : apprendre des simulations ; `lecons` : la même chose sur une réserve fixe ; `imite` : départ appris sur les coups
//! d'une autre IA (glouton, niveau 8) ; outil `autojeu`.
pub mod agent;
pub mod chercheur;
pub mod etude;
pub mod imite;
pub mod lecons;
pub mod ppo;
pub mod reseau;
pub mod vue;
