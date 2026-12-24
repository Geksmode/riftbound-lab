# Reprise du travail Akali (état au 2026-12-24, 15 h 30, heure de Paris)

Branche de transfert : ne pas la fusionner dans `main`. Elle apporte à la session cloud ce qui n'existait que sur le Mac.

## But de Huy
Meilleur deck Akali possible pour Châteauroux (Showdown BO3, 16 et 17 janvier 2027). Liste de départ : **lovestorm** (`riftbound/decks/raw/akali_lovestorm_manila-showdown_6th.txt`).
Demandes dans l'ordre : que l'IA joue Akali comme un pro ; tester toutes les cartes rouges (Fury) et vertes (Calm) ; tester aussi les combos, « le plus exhaustif possible » ; vérifier si l'IA sait jouer Long Sword (« tout le monde joue long sword »).

## À faire en premier
**Le moteur du dépôt (`f86dd9f4fd`) ne sait presque pas utiliser la légende d'Akali** : 0 sortie sur 960 parties avec les joueurs rapides, rare au niveau 8. Toute mesure d'Akali faite sans la correction est à refaire.
1. À la racine du dépôt : `patch -p1 < riftbound/transfert-akali-2026-12-24/moteur/moteur.patch` (s'applique sur 27fa932 + `rust/src/bin/banc_deck.rs`, donc sur le commit WIP du cloud), puis `cargo build --release` dans `rust/`. Étiquette attendue : `b2a2d94391-rust`.
2. `cd riftbound/transfert-akali-2026-12-24/scripts && gunzip cb/*.gz n8/*.gz`
3. `python3 combo.py > cb/log2.txt 2>&1` : reprend le tri des combos au lot 16 sur 51 (environ 2 h 30 à 4 h avec 4 cœurs, estimation). Puis `python3 fit.py` (numpy nécessaire).

Vérifié sur le Mac : patch appliqué sur une copie neuve, compilation, 33 tests verts (sortie, surprise, valeur, reprise, replique, golden, selection_suite, empreinte_niveaux, boucle), 120 parties rejouées identiques à celles des lots déjà faits. Non lancés : porte complète, WebAssembly, table dans le navigateur.

## Ce que contient le patch (tout est éteint par défaut, sauf le point 3)
1. `h_sortie=1` : l'IA pense à la capacité de légende en réaction. Relu 100/100 (T-06). Force : +4,4 ± 3,0 puis +3,9 ± 2,1, on ne sait pas. Défaut connu : 77 sorties sur 600 abandonnent un battlefield sans marquer ensuite.
2. `h_surprise=1` : cherche à nouveau le tour après une surprise (carte adverse, ma réaction, pioche). Relu 100/100 (T-11-r1). **Force non mesurée** : sprt arrêté à 120 paires, 51,2 %, LLR +0,12, aucune conclusion.
3. Reprise des parties enregistrées corrigée (journal : deux champs ajoutés, anciennes parties lisibles). Agit aussi réglages éteints. Huy n'a pas encore donné son accord pour le format, ni pour la livrer à part.
4. `RB_MULLIGAN=<fichier>` : autre table de mulligan. `moteur/mull_2.txt` connaît 293 cartes d'Akali au lieu de 16 : à utiliser pour des listes loin de lovestorm (+3,2 ± 0,7), pas pour lovestorm (-2,2 ± 0,6).
5. `banc_bo3` (matchs BO3 avec plans de side, `T-04`), `sonde_pilotage`.
`moteur/sondes-T10-T13.patch` : sondes `sonde_empower` et `sonde_ls` et essai `h_nu` (rejeté), base = copie sans le patch principal ; à adapter, non essayé par-dessus.

## Joueurs
- Rapide : `g:1`, `g:0:mull3=0`. **Classement non fiable** : il équipe mal les objets et a donné de faux gains.
- **Allégé** (12 fois plus rapide que le complet) : `niv8@plan=leg1,n=1,turn_w=3,rep=0,react_n=1,react_mix=0`. Il a retrouvé un résultat du niveau 8 complet. C'est l'outil de tri.
- Complet : `niv8@plan=leg1` (environ 20 s de calcul par partie). Pour confirmer.
- Toujours `RB_REFUS=1` et `RB_JOUEUR_A=<joueur>,h_sortie=1` (côté Akali seulement).

## Résultats (écarts appariés, ± erreur type)
| Mesure | Joueur | Résultat |
|---|---|---|
| Ruined Monastery au lieu de Targon's Peak | allégé, 405000000 | **+3,1 ± 0,9** ; +10,0 ± 2,8 quand il est tiré |
| Le même | complet, 322100000, ancien moteur | +8,4 ± 2,2 quand il est tiré ; Kai'Sa défavorable (-14 ± 7, puis -10 ± 7) |
| **« Forte » contre lovestorm, toutes deux avec Monastery** | allégé, 406000000 | **+3,2 ± 1,1** |
| « Forte », mêmes battlefields | complet, 320000000, ancien moteur | +3,0 ± 1,3 |
| -2 Guardian Angel -1 Sterak's Gage +3 Cleave | allégé, 404000000 | -1,2 ± 1,1 |
| Le même, -2 Long Sword +2 En Garde | allégé | -2,1 ± 1,1 |
| Garde Guardian Angel, -1 Sterak's Gage -2 Long Sword +3 Cleave | allégé | -2,8 ± 1,1 |
| Retirer 2 copies d'une carte (+2 Cleave) | allégé, 405000000 | aucune carte faible démontrée ; Long Sword -0,1 ± 1,5 |

- **« Forte »** = lovestorm -2 Guardian Angel -1 Sterak's Gage -2 Blitzcrank -2 Long Sword -1 Not So Fast, +3 Steel Paws +3 Cleave +2 En Garde, avec Ruined Monastery. On ne sait pas quelles cartes font le gain.
- Plan de side (complet, ancien moteur) : +3 Decree of Focus +1 Vilemaw -3 Long Sword -1 Not So Fast : Rengar +11,8 ± 3,7, Kai'Sa +8,5 ± 3,5.
- Tournoi des 281 variantes (joueurs rapides) : Cleave et Blood Rush +3,0 ± 1,1, Against the Odds +2,3 ; non fiable, voir « Joueurs ».
- 32 listes de tournoi (joueurs rapides) : aucune ne bat lovestorm.
- Empower : l'IA a raison de peu le faire (T-02). Guardian Angel : on ne sait pas ; aucune erreur démontrée au niveau 8 (T-10) ; 14 listes de tournoi sur 31 n'en jouent pas.

## Long Sword (T-13, commencé, aucune conclusion)
- 28 listes d'Akali de tournoi sur 31 en jouent, le plus souvent 2 ou 3.
- Sur 48 parties de niveau 8 avec `h_sortie` : 38 posées, **jamais pendant la phase principale** (0 sur 38) ; 25 à mon tour et 13 au tour adverse ; **23 sur 38 ne changent pas l'issue immédiate**.
- Les règles d'occasion étaient écrites avant les mesures : `long-sword/T13-regle.md` (trop tôt, non jouée, pas rattachée, runes dépensées, posée avant d'attaquer). Aucune fin de partie n'a encore été simulée.
- Piège déjà vu : juger avec des fins de partie du joueur rapide a donné de faux écarts (T-10). Prendre le niveau 8 allégé.
- « Forte » retire 2 Long Sword : si l'IA la joue mal, le gain est peut-être gonflé. Tester aussi « forte » avec 3 Long Sword.

## Suite prévue
1. Finir le tri des combos (graines 407000000 et suivantes) : `fit.py` donne les meilleures cartes et les meilleurs combos. Le tri est imprécis (56 parties par combo) : sur données inventées, 19 des 20 meilleurs restent dans les 150 premiers.
2. Affiner : 100 à 150 meilleurs combos, tous les duos entre les 16 meilleures cartes seules, « forte » carte par carte (dont avec 3 Long Sword), puis mélanges. Augmenter les parties à chaque tour.
3. Confirmer la meilleure liste au niveau 8 complet sur graines neuves, puis en BO3 avec `banc_bo3` et `sideboards.json` (12 sideboards adverses, 11 déduits).
4. sprt de `h_surprise` : `cd riftbound/engine && ../../rust/target/release/sprt <graine neuve> "niv8@plan=leg1,h_sortie=1,h_surprise=1" "niv8@plan=leg1,h_sortie=1" defaut`, puis un second sur d'autres graines s'il dit « garde » (règle 9).
5. Mettre à jour `docs/wiki/pages/nuit-2026-12-24.md` (elle ne contient que la nuit), l'index, le journal et `etat.md`, puis `python3 scripts/wiki_lint.py`.

**Graines libres** : 409000000 et suivantes (allégé), 343000000 et suivantes (complet), 382000000 et suivantes (sprt). Utilisées : 300 à 323, 330, 331, 333, 341, 342, 351 à 373, 375, 380, 391, 398,5 à 399,7, 401 à 407, 991, 992 millions.

## Règles de Huy à respecter
- Français, tutoiement, réponses courtes, réponse d'abord. Toujours ± erreur type ; « on ne sait pas » sous 2.
- **Accord avant tout commit, push ou PR** ; PR en brouillon. Jamais « fait » ou « testé » sans vérification montrée.
- Graines neuves pour confirmer ; ne jamais regrouper deux versions du moteur. Exception vérifiée : les 15 premiers lots (`78ef1774ab`) et `b2a2d94391` jouent les mêmes parties (120 sur 120 identiques) ; `fit.py` les lit donc ensemble.
- Réglage d'IA gardé seulement avec +2 points démontrés par `sprt`, puis confirmés.
- Conseil actuel donné à Huy : garder ses cartes, remplacer seulement Targon's Peak par Ruined Monastery ; BO3 non vérifié.

`relais/` : rapports complets des agents (T-01 à T-11). Dans les textes, `SCRATCH` désigne le dossier temporaire du Mac, absent ici.
