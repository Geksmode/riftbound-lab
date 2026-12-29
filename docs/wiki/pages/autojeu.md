---
titre: Auto-jeu : politique apprise contre elle-même
resume: le réseau qui apprend à jouer contre lui-même (départ par imitation, PPO en Rust), le joueur « politique + simulations », les commandes, les mesures et les pièges
maj: 2026-12-29
sources: rust/src/autojeu/, rust/src/bin/autojeu.rs, rust/tests/autojeu.rs
---
**Demande (2026-12-29)** : « l'IA de Turnseer est super performante, cherche comment et pourquoi, et surtout je veux l'implémenter ici », puis « continue jusqu'à battre
le niveau 8 ». Pourquoi cette méthode : [Turnseer](turnseer.md). Les niveaux de la table ne sont pas touchés.

## Pièces (`rust/src/autojeu/`)
- `vue.rs` : ce que le joueur voit, en nombres. **Jamais la main adverse, une carte cachée adverse, ni l'ordre d'un deck.** Un jeton par carte visible, des sacs (deck restant, défausses,
  bannies), 120 critères généraux, et chaque option décrite par des traits et par les cartes qu'elle cite. Général : aucune carte n'a de code à elle.
- `reseau.rs` : environ 1 million de poids ; une note par option, une valeur de -1 à 1. Calcul et gradient à la main, sans dépendance.
- `agent.rs` : la politique seule. `chercheur.rs` : les options préférées départagées en jouant la suite, politique des deux côtés, dans des mondes tirés au hasard.
- `imite.rs` : départ appris sur les coups d'une autre IA. `ppo.rs` : l'auto-jeu ; seule récompense, gagner.

## Commandes
Compiler à part avec les instructions du processeur (deux fois plus rapide, non mesuré finement) : `RUSTFLAGS="-C target-cpu=native" CARGO_TARGET_DIR=<dossier> cargo build --release --bin autojeu`.
1. `autojeu imite <dossier> glouton 8 600 <graine> passes=3 paquet=1024 pas=0.001` ;
2. `autojeu apprend <dossier> <minutes> <graine> depart=<poids> parties=512 paquet=1024 pas=0.0004 entropie=0.01 garde=20` (relancer la même commande reprend) ;
3. `autojeu duel <paires> <graine0> <A> <B>` ; joueurs : `x.bin`, `x.bin@m=16,k=5,t=2` (avec simulations), `glouton`, `hasard`, `niv8`. Graines sous 1 000 000 000.

@MESURES@
