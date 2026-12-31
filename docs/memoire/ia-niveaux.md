---
name: ia-niveaux
description: Table, niveaux de l'IA (2026-11-24, demande de l'utilisateur « comme sur Smash » : 10 niveaux ; 9 et 10 supprimés le 2026-12-10, revenus le 2026-12-29 appris par auto-jeu) : réglages (`ai::LEVEL_TABLE`), marches mesurées avec intervalles, temps par décision, compatibilité des anciennes parties
metadata:
  type: project
---
**Demande** (2026-11-24) : « fais-moi 10 niveaux différents comme sur Smash, 1 c'est le plus faible et 10 c'est vraiment très dur ».

**Réglages** : une seule table, `rust/src/ai.rs` (`LEVEL_TABLE`, `level_opts(niveau)`), lue par la table (`train::new`), les
outils (`exp_search` et `sprt` : version `niv1` … `niv10`, sans plan de légende) et le banc des erreurs marquées. Tous les
niveaux cherchent le tour entier (`turn`) avec les réglages de réalisme de la table (`ambush=0.5`, `tie_react=1`, règle 10).

| Niveau | Nom | Coups au hasard (`wild`) | Mondes | Faisceau (`turn_w`) | Mondes hors « main » (`react_n`) |
|---|---|---|---|---|---|
| 1 | Débutant | 70 % | 1 | 3 | 1 |
| 2 | Novice | 50 % | 1 | 3 | 1 |
| 3 | Facile | 35 % | 1 | 3 | 1 |
| 4 | Apprenti | 20 % | 1 | 3 | 1 |
| 5 | Moyen | 8 % | 1 | 3 | 1 |
| 6 | Normal (ancien « Normal ») | 0 | 1 | 3 | 1 |
| 7 | Fort (ancien « Fort ») | 0 | 3 | 3 | 3 |
| 8 | Très fort (6 mondes et faisceau de 6 jusqu'au 2026-12-23) | 0 | 8 | 8 | 3 |
| 9 | Expert | 0 | 12 | 8 | 6 |
| 10 | Maître | 0 | 24 | 12 | 12 |

- Niveaux 1 à 5 : l'IA du niveau 6 qui, avec la probabilité `wild`, prend un coup au hasard parmi les coups légaux
  (`SearchAgent::wild_move`, même procédé que l'IA du tutoriel `train::Gentle` : rarement « finir le tour » s'il y a autre
  chose, souvent « passer » en réaction). Ce sont des erreurs au hasard, pas des erreurs « humaines ».
- Niveau 7 : seulement plus de calcul. **Le niveau 8 a en plus des connaissances que les autres n'ont pas** : règles du 22 décembre 2026, puis valeur apprise, réponse adverse
  cherchée et mulligan appris du 23 ([[ia-valeur]], `docs/wiki/pages/nuit-2026-12-23.md`). Le niveau 0 reste l'IA du tutoriel.

**Mesures** (decks variés `defaut`, IA sans plan de légende, paires appariées, moteur `07aa82b4bd-rust` ; chaque ligne sur ses
propres graines ; 80 paires = coup d'œil, règle 8).

| Marche | Paires | Graines | Score du niveau du haut |
|---|---|---|---|
| 2 contre 1 | 80 | 11001000+ | **61,3 % ± 3,2** |
| 3 contre 2 | 80 | 11002000+ | **61,3 % ± 3,7** |
| 4 contre 3 | 80 | 11003000+ | **64,4 % ± 2,7** |
| 5 contre 4 | 80 | 11004000+ | **56,9 % ± 3,2** |
| 6 contre 5 | 80 | 11005000+ | **57,5 % ± 3,0** |
| 7 contre 6 | 80 | 11006000+ | **58,1 % ± 3,1** |
| 8 contre 7 | 80 | 11007000+ | 51,9 % ± 2,7 : on ne sait pas |
| 9 contre 8 (test séquentiel 1) | 224 | 10000000+ | **gardé, 55,6 % ± 1,8** (LLR 2,96) |
| 9 contre 8 (test séquentiel 2) | en cours | 12000000+ | pas fini au moment de la fusion (53,8 % après 40 paires, non tranché) ; résultat dans `riftbound/engine/results_search.json` et `docs/wiki/log.md` quand il tombe |
| 10 contre 9 | 80 | 11009000+ | 52,5 % ± 2,9 : on ne sait pas |

Un test séquentiel s'arrête quand il franchit sa borne : sa moyenne surestime un peu le vrai gain. Les marches ne
s'additionnent pas (aucun niveau n'a été mesuré contre un niveau éloigné). Le test séquentiel 1 du niveau 9 a été lancé avec
les réglages écrits en toutes lettres (`turn@n=12,turn_w=8,react_n=6,ambush=0.5,tie_react=1` contre
`turn@n=6,turn_w=6,react_n=3,ambush=0.5,tie_react=1`), identiques à `niv9` et `niv8`. 8 contre 7 et 10 contre 9 : pas de test séquentiel fini
(10 contre 9 : 80 paires = 1 h sur 4 cœurs).

**Temps par décision** (`exp_temps 777003,777011 niv6 niv8 niv9 niv10`, moteur natif, un cœur d'une machine cloud à
4 cœurs, 137 positions ; « main » = préparation du tour, les coups suivants de la suite choisie sont immédiats) :
niveau 8 : 0,63 s en moyenne (p95 3,2 s) ; niveau 9 : 1,6 s (p95 7,8 s, max 21 s) ; niveau 10 : 4,2 s (p95 20 s, max 64 s).
Dans le navigateur (WebAssembly) : **non mesuré** ; compter plus lent que le natif.

**Table** : dix boutons 1 à 10 dans le panneau de l'IA (ordinateur) ; sur téléphone (≤ 820 px) « − » et « + » autour de
« Niv. 6 Normal », parce que dix boutons ne tiennent pas sur une rangée et que deux rangées poussaient « Commencer » hors de
l'écran. Choix gardé dans le navigateur (`rbt-niv`, défaut 6 ; l'ancien `rbt-lvl` 1 / 3 / 6 est repris comme 6 / 7 / 8).
Bandeau de la partie et « Mes parties » : « IA niveau N ». Robot `train/verif_vs.mjs` (1400×900 souris et 393×851 toucher
simulé) : vérifié par robot, pas essayé sur un vrai téléphone.

**Anciennes parties** : une partie enregistrée porte `level` et, depuis ce changement, `lvs: 10`. Sans `lvs`, `level` est
l'ancien nombre de mondes (1, 3, 6) et se lit comme niveau 6, 7, 8 (`ai::level_from_saved`, `train::saved_level` côté moteur,
`lvlOf` côté page) : mêmes réglages qu'avant. Le rejeu suit de toute façon les coups enregistrés de l'IA (`ScriptAI`).

**Ce qui reste inconnu** : la force face à un humain (tout est mesuré IA contre IA) ; l'effet avec les plans de légende de la
table (Akali, LeBlanc) ; le temps réel dans un navigateur et sur téléphone ; la marche 10 contre 9.

**2026-12-03 : niveaux 9 et 10 sans simulation** (horizon 0 dans `level_opts`, décision de l'utilisateur) : niv8 sans
simulation bat niv8 à 54,4 % ± 1,5 (deux `sprt`), 2,8 fois plus rapide ; avec tous les niveaux sans simulation, niv9 ne
battait plus niv8 (48,1 % ± 2,4). Après le changement (9 sans simulation, 8 avec) : niv9 contre niv8 **51,9 % ± 3,1**
(80 paires, graines 5000000) : on ne sait pas si 9 reste plus fort ; niv9 est désormais un peu plus rapide que niv8
(0,37 s contre 0,41 s par décision). Les temps et la marche 9 contre 8 ci-dessus datent d'avant ce changement.

**2026-12-10 : niveaux 9 et 10 supprimés** (demande de l'utilisateur : « si le niveau 9 et 10 ne font aucune diff par
rapport au 8 supprime-les », sans nouveau test). Base : niv9 contre niv8 51,9 % ± 3,1 sur 80 paires (on ne sait pas) ;
niv10 jamais mesuré dans la configuration sans simulation. `LEVELS` = 8, `LEVEL_TABLE` à 8 lignes, plus d'horizon 0 dans
`level_opts` ; table : huit boutons, un niveau enregistré 9 ou 10 (`rbt-niv`) repasse à 8 ; « niv9 » / « niv10 » des outils
donnaient niv8 (jusqu'au 2026-12-29) ; `niv8@h=0` garde l'essai sans simulation. Les anciennes parties de niveau 9 ou 10 gardent leur
étiquette dans « Mes parties » ; le banc des erreurs (`humain.rs`) les rejoue au niveau 8. Les sections ci-dessus
décrivent l'état d'avant.

Related: [[riftbound-search-ai]], [[ia-sprt]], [[riftbound-training-table]].

**2026-12-21 : niveau 8 sans simulation** (horizon 0, décision de l'utilisateur). Mesuré sur le moteur d'après la refonte : 56,2 % ± 1,4 contre
l'ancien niveau 8 (400 paires `meta` à taille fixe, graines 21000000, avec les plans de la table), 208 ms par décision au lieu de 546. L'ancien
réglage reste accessible dans les outils : « niv8@h=2 ». Les chiffres « niv8 » d'avant cette date parlent de l'ancien. Marche 8 contre 7 : 63,5 % ± 2,0 (200 paires, 33000000).

**2026-12-22 : niveau 8 + règles de la nuit** (`h_mix`, `lutte`, `h_menace`, `h_cle`, `h_garde`, `h_ordre`, `h_offre`), gardées par la règle 10 : deux
tests de non-infériorité gardés. Détail et mesures : `docs/wiki/pages/nuit-2026-12-22.md`. Le niveau 8 de la veille : tous ces réglages à 0.

**2026-12-29 : niveau 9 « Expert »** (décision de l'utilisateur) : réseau appris par auto-jeu, avec simulations (`autojeu`, « niv9 » dans les outils). Deux `sprt` gardés
contre le niveau 8, 58,0 % ± 3,3 à taille fixe (100 paires). `LEVELS` reste 8 (IA de recherche, coach, analyses), `LEVEL_MAX` = 9. Détail : `docs/wiki/pages/autojeu.md`.

**2026-12-29 : niveau 10 « Maître »** (décision de l'utilisateur) : la version 5282 du même réseau, « niv10 » dans les outils. Deux `sprt` gardés contre « niv9 », 60,5 % ± 1,9 à taille
fixe (200 paires). `LEVEL_MAX` = 10. Une partie enregistrée au niveau 9 ou 10 avant ce jour reste comptée et rejouée au niveau 8.

**2026-12-31 : niveau 11 « Grand maître »** (décision de l'utilisateur : « push le niveau 11 sur les dernier poids », alors qu'il avait d'abord demandé 65 % contre le niveau 10) : version 16961, « niv11 » dans les
outils, réglages `Recherche::du_niveau(11)` (32 mondes, 8 options, 4 tours, position notée à chaque tour simulé). Contre « niv10 » : **57,9 % ± 1,3** avec les règles de la 0.4.0 (400 paires fixées d'avance, 771000000 ; 56,1 % ± 1,3 avant elles, 770000000) ; pas de `sprt`, rien contre un
humain, pas essayé sur un vrai téléphone. Dessin de Sehuy : celui du niveau 10. `LEVEL_MAX` = 11, donc Conseil, exercices et revue sont faits par lui.

**2026-12-29 : « Conseil », exercices et revue faits par le niveau le plus haut** (décision de l'utilisateur : « le reviewer doit tout le temps être l'IA la plus haute », puis « mets conseil niveau
10 ») : `juge::Juge`, réseau `reseau::plus_fort`. L'ancien coach (`coach_opts`, `note_tous`, niveau 8 avec plans de légende) est supprimé. Un conseil note 40 coups au plus dans 4 mondes (et toujours le coup joué,
pour les exercices), la page en fait 8. Le meilleur est pris parmi les coups que l'IA regarderait elle-même ; un autre ne passe devant que s'il gagne au moins 3 en note et 5 erreurs types.
Sur 38 décisions de 3 parties : même coup que l'IA 24 fois, à moins de 2 points de chances 35 fois. Dans Chromium (43 conseils, 4 parties) : 0,3 s en médiane, 1,7 s au pire ; 3 fois un coup
qu'elle n'aurait pas regardé passe devant. Limites : « 10 valent environ 9 % » reprend la pente mesurée pour la revue, pas mesurée à part pour le conseil ; pas essayé sur un vrai téléphone.
