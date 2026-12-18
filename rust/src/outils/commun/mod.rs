//! Briques communes des outils (`outils/*.rs`) : ce qui était recopié d'un outil à l'autre.
//!
//! - [`partie`] : démarrage des agents et boucle de partie (`advance` / `decide` / `apply`) ;
//! - [`stats`] : moyenne, écart-type, intervalle de Wilson, écart-type par grappes ;
//! - [`decks`] : deck légal au hasard (`rdeck`) ;
//! - [`resultats`] : fichiers `results*.json`, fusion des deux parties d'une paire, mesures de temps ;
//! - [`args`] : nombre de processus et lecture des arguments de la ligne de commande.
//!
//! Règle : une fonction d'ici ne change ni l'ordre des appels au générateur aléatoire ni l'ordre des sommes flottantes
//! des outils d'origine (les sorties chiffrées restent identiques au caractère près).
pub mod args;
pub mod decks;
pub mod partie;
pub mod resultats;
pub mod stats;
