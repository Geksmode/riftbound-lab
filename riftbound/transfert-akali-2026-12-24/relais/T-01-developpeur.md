---
task_id: T-01
from: developpeur
to: relecteur
status: ready
output: copie SCRATCH/ag/vitesse/lab/rust : src/ai/politique.rs, src/ai/recherche.rs, src/outils/valeur.rs, src/bin/banc_deck.rs, tests/sortie.rs (nouveau) ; diff : T-01.diff (même dossier que ce relais)
evidence: src/ai/politique.rs:272 (react), :319 (capacite_legende) ; src/ai/recherche.rs:396 ; src/outils/valeur.rs:52 et :68 ; src/bin/banc_deck.rs:95
  cargo test --release -j 2 --test sortie : 2 passed, 0 failed ; mêmes tests avec h_sortie=0 : 2 FAILED
  golden : 2 passed, et RB_GOLDEN_IA=1 : « 12 parties « ia » identiques à la référence Python »
  banc_deck sans le réglage contre le binaire du dépôt : 320 parties g:1 et 8 parties niv8@plan=leg1, CSV et journaux identiques
done_check: pass
open_questions:
  1. Garder h_sortie au niveau 8 ? Pas de test sprt lancé (règle 9 ou 10) ; coût mesuré sur 8 parties : 57 s -> 76 s.
  2. Joueur rapide : 78 sorties sur 600 abandonnent un battlefield sans adversaire, sans point marqué ensuite dans le tour (le modèle appris 1 le préfère). Accepter, ou interdire la sortie dans ce cas ?
  3. Le gain du joueur rapide n'est pas démontré (moins de 2 erreurs types).
---
# T-01 : l'IA prévoit et joue la sortie par la légende (`h_sortie`)

**Objectif** : avec `h_sortie=1`, la politique de simulation et le joueur rapide `Glouton` activent la capacité [Action] de leur légende en showdown, à leur tour ; sans le réglage, rien ne change.

## Changements
| Fichier:ligne | Changement | Défaut de l'essai |
|---|---|---|
| `src/ai/politique.rs:272` | `react` = `react_cartes` (code d'avant, inchangé) puis `capacite_legende` si « focus », mon tour et `h_sortie` | L'essai comparait la légende à « passer » seulement et la jouait avant de regarder les cartes. Elle est maintenant comparée au coup que la politique aurait joué (carte ou passer) ; à égalité, ce coup |
| `src/ai/politique.rs:319` | Coups pris dans `d.options` s'ils existent ; `Err` (partie simulée finie pendant un calcul) rend le coup de `react_cartes` | - |
| `src/ai/recherche.rs:396` | `tie_break` appelle `react_cartes` | Cette ligne tourne sur la **vraie** partie : l'essai y aurait simulé avec la vraie main adverse |
| `src/outils/valeur.rs:68` | `Glouton` : décision « focus » avec `h_sortie` prise sur une copie `determinize` | Même fuite de la main adverse en partie réelle |
| `src/outils/valeur.rs:52` | `cfg.val` = numéro du modèle du glouton | « g:0:h_sortie=1 » aurait noté la légende avec le modèle 1 et le reste avec `evaluate` |
| `src/bin/banc_deck.rs:95` | `RB_JOUEUR_A` marche aussi avec « g:... », refuse un mélange des deux familles, et figure dans l'en-tête du CSV | Ignoré sans message avec « g: » ; CSV indistinguable |
| `tests/sortie.rs` | 2 tests : glouton (modèles 0 et 1) et niveau 8 | - |

Points relus et gardés :
- **Récursion** : `h_sortie` est éteint dans les essais, un seul niveau.
- **Compteurs d'objets** : rendus après les essais, erreur comprise ; le test compare l'état et les compteurs avant et après chaque décision.
- **RNG** : les essais consomment celui des copies ; `Glouton.rng` ne tire en plus que si `h_sortie` est allumé.
- **Note** : même modèle et même instant (début du tour suivant) que `Replique` et le niveau 8 à l'horizon 0. Les bonus propres à la recherche (`lutte`, `gagne_net`, réponse adverse) n'y sont pas.

## Preuves
Compilation et tests avec `-j 2`, mesures avec 2 processus.

```text
$ cargo test --release -j 2 --test sortie
test entrer_tirer_ressortir_tirer ... ok
test le_niveau_8_prevoit_la_sortie ... ok
test result: ok. 2 passed; 0 failed

$ mêmes tests, h_sortie=1 remplacé par 0 (copie jetable)
modèle 0, avec   left: ["end"]   right: ["move", "act", "end"]
h_sortie=0       left: (false, 2)  right: (true, 0)
test result: FAILED. 0 passed; 2 failed

$ cargo test --release -j 2 --test golden      (copie aux sources identiques, test limité à 2 fils)
test result: ok. 2 passed; 0 failed
$ RB_GOLDEN_IA=1 cargo test ... --test golden parties_ia -- --nocapture
12 parties « ia » identiques à la référence Python

$ banc_deck b1.json 40 331000000 g:1 <8 adversaires> : dépôt, puis copie
320 parties, 0 erreurs (deux fois) ; CSV identiques ; journaux identiques (320)
$ banc_deck b1.json 1 332000000 niv8@plan=leg1 <8 adversaires> : dépôt, puis copie
8 parties, 0 erreurs (deux fois) ; niv8 : 8 parties identiques
```

Autres cibles, toutes vertes : akali_choisir, caches, corrections_2026_12_23, empreinte_niveaux, ev_fin, lutte, mulligan, reactions, replique, valeur.

**En partie réelle** (`RB_JOUEUR_A=g:1:h_sortie=1`, 320 parties, graines 331000000) : 600 activations de la légende par le joueur rapide, contre 0 sans le réglage ; 410 en combat, 190 dans un showdown sans combat, dont 112 suivies d'un point dans le même tour. Même graine rejouée = même CSV (640 parties).

| Mesure | Graines | Sans | Avec | Écart apparié |
|---|---|---|---|---|
| g:1, 320 parties | 331000000 | 57,2 % | 61,6 % | +4,4 ± 3,0 |
| g:1, 640 parties | 333000000 (neuves) | 56,2 % | 60,2 % | +3,9 ± 2,1 |

Moins de 2 erreurs types à chaque fois : **on ne sait pas**.

**Temps** (machine chargée, donc approximatif) : g:1, 31 s -> 53 s pour 640 parties, Akali seule avec le réglage ; niv8, 57 s -> 76 s pour 8 parties. Légende activée au niveau 8 dans ces 8 parties : 7 fois sans, 13 fois avec.

## Choix
- Réglage ouvert à toute légende qui a une capacité jouable en showdown, pas seulement Akali : elle n'est jouée que si sa note est meilleure.
- Un seul niveau de prévision : « jouer une carte, puis ressortir » n'est pas vu d'avance, mais la question est reposée à la fenêtre suivante.
- Position du test : deux Recruit (1) et un Mega-Mech (8), pour que chaque tir tue. Avec un Lonely Poro (2) et une unité de 3, l'IA a gardé « finir » : le choix de cible (`choix.rs`, `heur.rs`) ne vise pas la même unité en prévision d'un second tir.

## Non vérifié
- Porte complète (`scripts/verifier.sh`), WebAssembly, table dans le navigateur, reste des tests.
- Force au niveau 8 : 8 parties ne disent rien.
- Autres légendes que celle d'Akali avec `h_sortie`.
- Le moteur change d'empreinte (`f86dd9f4fd` -> `3ab895f873`) : `compare` refusera de regrouper avec les mesures d'avant.
