---
task_id: T-11-r1
from: relecteur
to: lead
status: ready
output: T-11-r1-relecteur.md (ce fichier) ; aucun fichier du dépôt ni du code relu modifié
evidence: cargo test --release -j 2, les 8 fichiers de tests cités : 29 passed, 0 failed ; surprise.rs sur le code de T-08 (copie) : 2 FAILED, 4 ok
  banc_deck, graines neuves 357000000-357000007 : éteint = base 373890f288 ; allumé deux fois = identique (journaux et CSV)
  24 vraies parties enregistrées (riftbound/train/games/games), 120 reprises : même réponse avec l'ancien et le nouveau code
  niveau 8 éteint, 40 reprises : 6 s'écartaient avec l'ancien code, 0 avec le nouveau
  signal adverse : rust/src/actions.rs:1648, rust/src/game_turn.rs:768, rust/src/ai/recherche.rs:121-123, :585, :1092-1096
done_check: pass
open_questions:
  1. (Huy) Le lot change aussi la reprise d'une partie quand le réglage est éteint : le livrer avec h_surprise, ou à part ? Mon avis : à part, c'est une correction utile même si le sprt rejette h_surprise.
  2. (Huy) Format du journal enregistré (coups prévus avec leurs choix, sorts retenus) : d'accord ? Les deux codes lisent les journaux l'un de l'autre.
  3. (Lead) `h_replan` garde les deux défauts d'origine : à corriger ou à laisser signalé ?
---
# T-11-r1 : relecture de T-08-r1 (`h_surprise` corrigé)

**Verdict : OK, 100/100.** Les 4 corrections et la mineure sont faites. Je n'ai trouvé aucune régression. Rien ne dit encore que le réglage fait gagner : c'est l'objet du sprt T-12.

## Notes
| Contrôle | Note | Fichier:ligne | Ligne citée |
|---|---|---|---|
| sources (obligatoire) | 35/35 | - | - |
| done_check | 30/30 | - | - |
| conventions | 20/20 | - | - |
| safety (obligatoire) | 15/15 | - | - |

## Corrections
Aucune.

## 1. Corrections de T-11
| Demande | État | Contrôle |
|---|---|---|
| 1. Voir toute carte adverse | fait | `g.finalized` (recherche.rs:121-123, 585, 1092-1096) |
| 2. Reprise | fait | recherche.rs:249-254 ; agents.rs:197, 223, 240, 283 |
| 3. Test du câblage | fait | 6 tests qui jouent le tour ; 2 échouent sur le code de T-08 (Stupefy, face cachée) |
| 4. Texte de T-08 | fait dans le relais T-08-r1 ; `T-08-ia.md` garde l'ancien texte | chiffres recomptés, tous exacts |
| 5. `opts.len() > 1` | retiré | - |

- **Tours muets** : sur les 178 tours avec une carte adverse, l'ancien signal en laissait 11 sans rien voir ; le nouveau, 0. C'est vrai par construction : la ligne « P1 plays ... from » du journal est écrite juste après l'ajout à `finalized` (actions.rs:1648-1651).
- **Mon cas concret était mal choisi** : graine 351200012, tour 4, il ne reste qu'un coup possible après Stupefy. Le réglage ne peut donc rien y changer, et le tour rejoué est le même.
- **Cas qui le montrent**, rejoués réglage allumé, juste après une Discipline adverse que l'ancien signal ratait :
  - 351200044, tour 6 : Shuriken Flip au lieu d'envoyer Akali vers Seat of Power ;
  - 351300004, tour 5 : Jhin part vers Ravenbloom Conservatory au lieu de Targon's Peak.
- **Recomptage indépendant**, depuis les journaux des 96 parties : 193 coups contre 149, 19 ratés, 5 vus à tort, 0,83 par partie (+4,3 ± 1,8, n = 77), toutes surprises 1,59 (+2,7 ± 1,2, n = 150), aucune surprise 2,35 (+0,0 ± 1,1).

## 2. `g.finalized`
- **Public** : seul le nombre de cartes jouées est lu. Règle 419.4.b : une carte contrée compte comme jouée.
- **Vidé** à chaque nouveau tour, pour les deux joueurs (game_turn.rs:768). La suite prévue est liée au même tour : pas de valeur périmée.
- **Capacités** : non comptées, le seul ajout est dans `play_card`. **Jetons** : non comptés, ils passent par `make_token`.
- Comptées aussi, à raison : les cartes jouées par un effet (4 depuis le bannissement dans les 96 parties).

## 3. Reprise des parties
- **Vrais fichiers anciens** : 24 parties du dépôt, dont 7 avec les coups de l'IA, reprises à 5 endroits au plus. 120 réponses sur 120 identiques entre ancien et nouveau code, ainsi que les 19 suites de 3 coups jouées ensuite. 101 reprises échouent avec les deux codes, car le moteur a changé depuis : ce n'est pas dû à ce lot.
- **Journal écrit par l'ancien code avec sa mémoire** (5 parties de niveau 8, 40 reprises) : lu sans erreur, mêmes 6 écarts qu'avec l'ancien code. Le nouveau n'aggrave rien et ne répare pas un journal déjà incomplet.
- **Journal écrit par le nouveau code** : 40 reprises sur 40 identiques à la partie jamais interrompue. L'ancien code le lit sans erreur, avec ses 6 écarts habituels.
- **Tirages** : inchangés. `avancer` va à une position absolue et rien ne tire entre-temps ; les compteurs enregistrés sont les mêmes dans les suites identiques.
- « En main, seule une recherche tire des nombres » (recherche.rs:247) : vrai, vérifié sur tous les usages de `rng` dans l'IA.

## 4. Éteint / allumé
- Éteint contre base : 8 journaux et CSV identiques. Allumé deux fois : identiques. Allumé contre éteint : 7 journaux différents sur 8.
- Démarrage du sprt rejoué : même résultat que le relais (2 paires, 0 erreur). Ce n'est pas une mesure.

## Preuves
- Tests : `cargo test --release -j 2 --test surprise --test reprise --test golden --test replique --test selection_suite --test sortie --test empreinte_niveaux --test boucle -- --test-threads=2`, dans `ag/pilotage/lab/rust`.
- T-08-r1.diff est identique à l'écart réel entre les deux copies, hors `sonde_pilotage.rs`.
- Scripts et sorties : `SCRATCH/relect-T11r1.b6IR` (`reprise.py`, `vieux_journal.log`, `neuf_journal.log`, `fichiers.log`, `ecart.py`).
- Copie de l'ancien code (T-08, avec le nouveau `surprise.rs`) : `SCRATCH/ancien-T08.1yMa`.
- Graines neuves : 357000000-007, 358000000-004.

## Non vérifié
- Les 7 essais « une correction défaite à la fois » et l'échec des 2 tests de reprise sur l'ancien code : lus, pas rejoués.
- Sorts retenus (4e place du journal) : aucun dans mes 5 parties ; couverts seulement par le test du développeur, qui passe.
- Reprise réglage allumé : couverte par les 2 tests, pas par mes propres parties.
- « 10 reprises sur 63 » : chiffre non rejoué ; mes 6 sur 40 vont dans le même sens.
- Force et temps de calcul du réglage corrigé, porte complète, WebAssembly, table dans le navigateur.
