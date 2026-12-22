---
titre: Mini-Maia : préférences des humains
resume: positions de 134 replays Rift Atlas posées dans le moteur, préférences de fin de tour apprises (logit conditionnel), branchement `h_humain`, accord IA / humains
maj: 2026-12-22
sources: riftbound/replays/riftatlas/positions.js, rust/src/outils/prefs.rs, rust/src/ai/humain.rs, riftbound/engine/humain/apprend.py
---
**Demande** : « que l'IA imite directement les humains, réseau de type Maia peut-être » ; version réduite validée le 2026-12-21.

## Chaîne
1. `node riftbound/replays/riftatlas/positions.js <sortie.jsonl> <dossiers de replays bruts>` : une ligne par tour d'un joueur (état au début de sa phase
   principale, état en fin de tour, cartes jouées). 77 replays de novembre (718 tours), 57 de décembre (516 tours), hors Git.
2. `prefs <positions.jsonl> <sortie.jsonl> [processus]` : pose la position, joue jusqu'à 90 tours possibles (guidés par ce que l'humain a joué, puis au
   hasard), repère la fin de tour la plus proche de la sienne. **94 % des tours se chargent** (1 162 sur 1 234 ; seuil fixé : 60 %).
3. `apprend.py` : logit conditionnel, 23 critères de fin de tour, rappel choisi par validation croisée par replay.

## Résultat (appris sur novembre, jugé sur décembre, jamais vu ; 264 tours retrouvés à 2 écarts près)
| | log-loss | 1er choix |
|---|---|---|
| hasard | 2,636 | 10 % |
| note de position de l'IA | 2,464 ± 0,061 | 22 % |
| préférences apprises | 2,342 ± 0,063 | 27 % |

Écart apparié **-0,122 ± 0,027** (4,5 σ). Critère du plan (2 σ) atteint. Les humains : évitent de recycler leurs runes (7 σ), jouent leurs cartes chères plutôt
que de les garder (6 σ), posent des unités (4 σ), gardent une réaction payable (3 σ) et leurs sorts de combat en main (2,7 σ).
`menace` (laisser une victoire à l'adversaire) : -2,8 ± 0,5 sur les tours retrouvés à 1 écart près, -0,6 ± 0,7 à 2 : instable.

## Dans le jeu : écarté
`h_humain=15` fait **perdre** : 46,5 % ± 1,3 contre le niveau 8 (400 paires `meta`, graines 45000000). Accord avec les tours humains de décembre (511 tours) : aucune version
ne se rapproche nettement (tour identique 14 à 17 % partout ; écart -0,08 ± 0,07 avec `h_humain=15`). Prédire l'humain n'aide pas à gagner ; réglage éteint.

## Limites
Niveau des joueurs inconnu ; simulateur manuel ; Might temporaire, marqueurs et dégâts ignorés ; le tour humain n'est retrouvé (2 écarts au plus) que pour 60 % des
positions. Les poids livrés (`POIDS`) sont réappris sur les deux mois : le chiffre ci-dessus est celui du modèle appris sur novembre seul.
