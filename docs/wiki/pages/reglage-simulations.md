---
titre: Auto-jeu : réglage des simulations
resume: profondeur, nombre d'options, poids de l'avis du réseau et nombre de mondes du joueur « politique + simulations » ; la combinaison k=8, s=0.005, t=4, a=0.005 bat le niveau 10 (deux sprt gardés), environ 3 fois plus lente ; score à citer : environ 58 %
maj: 2026-12-31
sources: rust/src/autojeu/chercheur.rs, riftbound/engine/results_search.json
---
Suite de l'[auto-jeu](autojeu.md), demandée par l'utilisateur après la fermeture de la piste [apprendre des simulations](apprendre-simulations.md). Réseau figé (`v10726.bin`), aucun entraînement. Réglages de la table :
`m=32,k=5,t=2,s=0.02,a=0.02` (mondes, options au plus, tours simulés, probabilité minimale d'une option simulée, poids de l'avis de départ du réseau). Decks `defaut`, graines neuves à chaque ligne, moteur 0.2.0.

**Tri** : `v10726.bin` avec un seul réglage changé contre elle-même, m=16 des deux côtés, 300 paires.

| Réglage | Score | Lecture |
|---|---|---|
| t=1 | 45,3 % ± 1,3 | recul net |
| t=3 | 49,2 % ± 1,4 | on ne sait pas |
| t=4 | 51,3 % ± 1,3 | on ne sait pas |
| k=8, s=0.005 | 51,3 % ± 0,9 | on ne sait pas |
| a=0.1 | 44,5 % ± 1,3 | recul net |
| a=0.005 | 51,0 % ± 1,1 | on ne sait pas |

**Comme sur la table** : m=32 contre les réglages de la table.

| Réglage | Paires, graines | Score |
|---|---|---|
| k=8, s=0.005 | 400, 741000000 | 51,9 % ± 0,9 |
| t=4 | 400, 741010000 | 51,6 % ± 1,2 |
| **k=8, s=0.005, t=4, a=0.005** | 400, 741020000 | 54,8 % ± 1,3 |
| m=64 | 400, 741030000 | 49,9 % ± 0,9 : pas de gain visible |
| **la combinaison, rejouée** | 800, 742000000 | **55,5 % ± 0,8** |

**Contre le niveau 10** (`v10726.bin@m=32,k=8,s=0.005,t=4,a=0.005` contre `niv10`) : `sprt` n° 1 **gardé** (144 paires, 743000000, 58,3 % ± 2,2 affichés) ; n° 2 **gardé** (144 paires, 744000000,
56,9 % ± 1,9 affichés). Avec les anciens réglages, la même version donnait 51,7 % ± 1,1 : l'essentiel du gain vient des simulations, pas de l'entraînement de la nuit. Score à citer (taille fixe) : **58,6 % ± 1,3** (400 paires, 745000000). Voir plus bas : environ 58 % aussi avec `moy=1` et k=12.

**Temps**, 229 positions de parties `defaut` (graines 777003, 777011, 777019), un fil, natif : 18 ms par décision en moyenne avec les réglages de la table, 53 avec la combinaison (p95 115 et 274, au pire
213 et 490). k=8 seul : 26 ; t=4 seul : 38 ; combinaison à m=16 : 27, force non mesurée. Dans Chromium
(moteur WebAssembly dans le Web Worker de la table, 8 parties par joueur, coups humains au hasard, graines 7 à 14, positions différentes d'un joueur à l'autre) : niveau 10 actuel 192 ms par vraie réflexion
(119 réflexions, p95 496, au pire 577), combinaison sur la 10726 348 ms (110, p95 919, au pire 1 197). Attente la plus longue entre deux coups du joueur : 1,9 s et 3,0 s.

**Niveau 11 : décision de l'utilisateur (2026-12-30)** : seulement une IA qui bat le niveau 10 à **65 %** (nombre de paires fixé d'avance, graines neuves). À 58,6 %, la combinaison n'était pas mise sur la table ; décision changée le 2026-12-31, voir plus bas.
Suite : variantes de la combinaison contre elle-même (`net=1` : dans les simulations, chaque joueur prend son coup préféré au lieu de le tirer au hasard ; éteint par défaut).

**Second tri** : la combinaison avec un réglage changé contre elle-même, m=16, 300 paires chacun (746000000, puis +10000 par ligne). **Aucun gain : ces réglages plafonnent.**

| Réglage | Score |
|---|---|
| net=1 | 50,0 % ± 1,4 |
| t=6 | 49,0 % ± 1,4 |
| a=0.001 | 49,2 % ± 0,7 |
| k=12, s=0.002 | 50,5 % ± 1,3 |
| t=8 | 44,7 % ± 1,5 : recul net |
| net=1, t=6 | 47,0 % ± 1,4 : recul |
| m=64 contre m=32 (747000000) | 52,2 % ± 1,3 : on ne sait pas, deux fois plus lent |
| note moyenne des réseaux 10726 et 5282 (748010000, essai hors dépôt) | 48,8 % ± 0,8 : pas de gain |
| moyenne des notes à chaque début de tour simulé, `moy=1` (748020000) | 52,8 % ± 1,2 : meilleur de plusieurs, donc rejoué |
| **`moy=1` rejoué, m=32** (500 paires, 749000000) | **52,8 % ± 1,0** : gain confirmé, le chiffre à citer |
| `moy=1`, m=64 contre la nouvelle IA à m=32 (749010000) | 53,2 % ± 1,5 : doubler les mondes n'ajoute rien de visible |
| `moy=2`, t=6 (748030000) / `moy=1` et les deux réseaux (748040000) | 52,0 % ± 1,3 / 50,0 % ± 1,3 : on ne sait pas |

**Apport de la nuit du 29 au 30 décembre, mêmes nouveaux réglages des deux côtés** : 10726 contre 5282, m=16, 300 paires (748000000) : **53,2 % ± 1,4**. Une nuit de plus qui rapporterait autant
mènerait vers 62 % contre le niveau 10 (59 à 64 selon la marge), pas 65 % : il manque environ 57 % contre la nouvelle IA. Commande : `scripts/entrainer.sh nuit 8`, puis `scripts/entrainer.sh nuit juge`.

**Troisième tri, avec `moy=1` des deux côtés**, m=16, 300 paires chacun (751000000, puis +10000 par ligne) : t=6 48,3 % ± 1,2 ; m=32 contre m=16 49,3 % ± 1,2 (pas de gain visible à doubler les mondes) ;
k=12, s=0.002 54,0 % ± 1,2, rejoué : **53,2 % ± 0,9** (500 paires, 752000000), gain confirmé en duel direct.

**Contre le niveau 10** (2026-12-31, taille fixe, m=32, t=4, a=0.005) : ces gains contre soi-même **ne s'y retrouvent pas**.

| Réglage | 400 paires | 800 paires, mêmes graines (754000000) | Les deux ensemble (1 200) |
|---|---|---|---|
| k=8, s=0.005, `moy=1` | 61,0 % ± 1,3 (750000000) | 56,4 % ± 0,9 | **57,9 % ± 0,7** |
| k=12, s=0.002, `moy=1` | 58,8 % ± 1,4 (753000000) | 58,2 % ± 0,9 | 58,4 % ± 0,8 |
| k=8, sans `moy` (rappel) | 58,6 % ± 1,3 (745000000) | | |

Les trois sont indiscernables : **environ 58 %**. Le 61,0 % annoncé d'abord était un lot chanceux (écart de 2,9 écarts-types avec les 800 paires). À retenir : juger un réglage contre le niveau 10, sur 800 paires
au moins, pas seulement contre soi-même. `moy` coûte 52 ms par décision contre 50, il est dans le dépôt, éteint par défaut, et `nuit juge` l'utilise. Il manque environ 57 % contre cette IA : une nuit de plus qui
rapporterait encore 53,2 % mènerait vers 61 % (59 à 63), si ce gain se retrouve contre le niveau 10. Les réglages plafonnent : la suite passe par l'entraînement.

**Nuit du 30 au 31 décembre** (Mac de l'utilisateur, 6 235 itérations depuis la 10726 : version 16961, `v16961.bin`, SHA-256 `cbb913b6…`) : réseaux seuls contre 10726 54,0 % ± 1,4 (400, 766235000) ; mêmes simulations contre `niv10`
59,0 % ± 2,1 (200, 766235500), puis la mesure fixée d'avance : **56,1 % ± 1,3** (400, 770000000). **Avec simulations, pas de progrès démontré** (référence 57,9 % ± 0,7) ; réseau seul, un petit progrès : [mesures](groupe-adversaires.md).

**Niveau 11 de la table (2026-12-31, décision de l'utilisateur, sans attendre 65 %)** : version 16961 avec ces réglages et `moy=1`, « niv11 » dans les outils. Voir [niveaux](../../memoire/ia-niveaux.md). **Pas fait** : decks `meta`, téléphone.
