---
titre: Revue de partie (« Analyser »)
resume: l'histoire d'une partie par phases et par tours entiers, comment un tour est jugé, ce qui est mesuré, limites
maj: 2026-12-30
sources: riftbound/train/duo.js, riftbound/train/film.js, riftbound/train/histoire.js, riftbound/train/revue.js, riftbound/train/revue.css, riftbound/train/verif_revue.mjs, rust/src/train/revue.rs, rust/src/juge/mod.rs, rust/tests/revue.rs, rust/tests/rejeu_question.rs, rust/src/outils/banc_revue.rs
---
Demande de l'utilisateur (2026-12-28) : « un mode review de game et de décision, mais graphique et explicatif ». Il s'ajoute au replay (« Revoir »), dont il se sert.

## Où
« Mes parties » → **Analyser** (sous « ⋯ » au téléphone), écran de fin → **Analyser la partie**, ou le bouton du même nom dans un replay. Parties finies contre Sehuy ; pas les duels.

## Ce qu'on voit (refait le 2026-12-28)
Retour de l'utilisateur : « je comprends pas trop les analyses, il faut […] pas se baser sur 1 instant mais un enchaînement d'instants ». L'unité est
devenue le **tour entier**, et la partie se lit comme une histoire (`histoire.js`) :
- **En deux phrases** : entre quels tours la partie bascule, et le battlefield qui a rapporté le plus au vainqueur.
- **La courbe** (`histoire.js`) : chances après chaque tour, et sous les mêmes tours, qui tient chaque battlefield et les points qui en sortent. La toucher choisit le tour.
- **Le film** (`film.js`, même jour, « plus approfondi, visuel, mais intuitif ») : un mini-plateau par fin de tour, lu dans les images du rejeu ; « Lecture », ◀ ▶, flèches du clavier.
- **« Et si tu avais joué comme l'IA ? »** sur un tour coûteux : ton tour et celui de l'IA côte à côte, dans le même tirage, jusqu'à trois tours plus loin. Dessous, l'écart moyen de tous les tirages. Autres suites essayées, repliées.
- **[Jouer autour](jouer-autour.md)** (2026-12-29) : à chacun de tes tours, les cartes adverses à craindre, leur probabilité, et le tour qui y résiste.
- **À retenir** : ce qui revient dans au moins 2 tours coûteux, et les autres battlefields gardés (2 points ou plus).
- **En profondeur** : d'où viennent les écarts (tes choix, ou les cartes et le jeu de Sehuy), Might / cartes en main / runes laissées tour par tour, cartes restées en main 3 tours ou plus.
- **Récit complet**, replié : phases coupées là où la courbe change de sens (12 points), 3 de tes tours au plus chacune, tour par tour.
- **Écran partagé** (`duo.js`, 2026-12-30 : « on comprend rien avec les flèches, il faudrait un split screen ») : dans le replay, au premier coup d'un tour où l'IA joue autrement, ton tour à gauche et le sien à droite, à la place du plateau (tout l'écran sous 1000 px).
  - À chaque étape : la position **avant** le coup en cours, et ce coup seul fléché ; puis « Fin du tour » (avant de finir le tour) et « Après la réponse de Sehuy » (déjà ton tour suivant : points tenus, pioche). Il s'ouvre sur le premier coup différent. Boutons, liste des coups, flèches du clavier ; « Voir le plateau » ou Échap pour ce tour, « Comparer les deux tours » pour revenir. Jamais pendant la lecture automatique.
  - **Cartes face cachée (Hidden)** (2026-12-30 : « on voit pas bien les moves avec les hidden cartes ») : chaque plateau les montre à leur battlefield, œil barré ; la tienne avec son dessin, celle de Sehuy de dos. `vignette` les donne (`fd` : [uid, nom ou « ? », camp]). Le texte dit « carte cachée à … » (`decrire`) ; une réaction qui en retourne une porte son uid (4e champ de `reac`) : la carte est entourée en doré et son dessin est à côté du texte. Dans les parties essayées, elles sont presque toujours retournées en réaction, pas jouées comme un coup. Les **réactions** des deux joueurs sont écrites sous le coup qui les provoque. Les tiennes y sont choisies par l'IA, pas reprises de ta partie : la page le dit si tu avais réagi. Un de tes coups devenu impossible dans le tirage montré n'est pas joué : la page le dit aussi. Si ta partie s'est finie pendant ce tour et que le tirage continue, les coups ajoutés par l'IA à gauche sont signalés.
  - **Sous le verdict** (aussi dans le panneau quand l'écran est fermé) : dans combien de tirages ton tour fait mieux ; ce que vaut l'annonce ; **« Le coup qui coûte »**, marqué dans la liste ; **« Ce que ça change »**.
- **Sur le vrai plateau** : les deux suites en texte, et la flèche du seul coup joué à cette étape. « Analyser ce coup seul » reste possible.

## Comment un tour est jugé (règle 2 : graines neuves)
**Décision de l'utilisateur (2026-12-29)** : « le reviewer doit tout le temps être l'IA la plus haute ». Tout passe par `juge::Juge` et le réseau du niveau `LEVEL_MAX` (`reseau::plus_fort`) ; avant, la recherche du niveau 8. Un niveau de plus se branche à cet endroit, puis `PENTE_JUGE` est à remesurer.
1. L'IA joue ton tour à ta place, coup par coup comme sur la table (réseau et simulations), sans connaître une carte avant de la piocher (`tour_ia`). C'est « le tour de l'IA », **qu'il batte le tien
   ou non** ; la page écrit ces coups à chacun de tes tours. Quatre autres tours (premiers coups préférés du réseau) sont essayés dans 12 mondes : « Autres suites essayées ».
2. Ton tour et le sien sont rejoués dans **48 mondes neufs** (tes vraies pioches des deux côtés, cartes de Sehuy mélangées) : fin du tour, réponse adverse, puis deux tours de plus, joués par le
   réseau seul pour les deux camps. Chacun décide sans voir la main de l'autre.
3. Un tour n'est **signalé** que si l'écart est net (au moins 4 points et 2 erreurs types) **et tient encore trois tours plus loin**. Sinon la page dit qu'il ne se voit plus.
- **« Ce que ça change »** (`change`, 2026-12-30) : au début du tour de Sehuy puis après sa réponse, chaque tirage compte qui tient chaque battlefield et si une unité du début de ton tour a quitté le plateau. Un fait n'est cité que si l'écart entre les deux tours dépasse la moitié des tirages : trois au plus dans le sens du verdict, et le plus fort dans l'autre sens. Aucun rejeu de plus ; la page dit ce qui change, jamais pourquoi.
- **« Le coup qui coûte »** (`cout`, tours signalés seulement) : les débuts de ton tour, finis par le réseau, sont comparés dans 12 mondes pour trouver le coup après lequel la chance baisse le plus ; l'IA dit ce qu'elle jouerait là ; puis, dans 48 mondes **neufs**, début + son coup (A), début + le tien (B), ton vrai tour (C). Annoncé : A moins le meilleur de B et C. Rien n'est dit sous 4 points, sous 2 erreurs types, sous la moitié de l'écart du tour, ou si un coup devient impossible dans plus d'un monde sur dix.
- « Juste en moyenne ; sur un tour précis, l'erreur peut dépasser 10 points » n'est écrit que sous un tour signalé, le seul cas mesuré juste en moyenne (tableau plus bas). Écart passager : « on ne sait pas s'il coûte des victoires ». Écart et erreur nuls : « Même résultat ». Le trait fin des barres ne mesure que les cartes cachées, pas l'erreur de l'IA.
- Tes réponses pendant le tour de Sehuy sont jugées une par une (`replay_ia` donne le coup de l'IA, `replay_judge` le compare au tien : 24 mondes neufs), sans la suite.
- Les faits (points, prises, pertes, cartes) sont lus dans le journal et les images du rejeu ; le « pourquoi » est compté dans les rejeux, jamais déduit.
- Le tirage montré (« Et si ? ») est le plus proche de la moyenne sur tous les critères et toutes les étapes ; un tirage qui contredit un écart net est écarté (`typique`). L'IA qui joue n'appelle jamais le juge. Avant ce choix, une image disait 6-2 contre 6-5 quand la moyenne disait l'inverse. 15 tours de 4 parties vérifiés, aucun contraire.
- D'où viennent les positions de l'écran partagé : `film()` relève, sur le tirage montré, la vignette avant chaque coup (`av`), le coup (`pas`) et les réactions (`reac`, `Moment::Reaction` du juge). Rien d'autre ne change : sur 43 tours de 6 parties, le résultat de `replay_turn` avant et après est identique, champs neufs et texte de Shuriken Flip mis à part.

## Mesuré (juge = réseau du niveau 10, 2026-12-29 ; graines neuves à chaque lot, ± erreur type par grappes de parties)
**Chances affichées** : `valeur calib <parties> <graine0> 10` (niveau 10 contre lui-même, decks méta, chance jugée à chaque fin de tour, puis victoires réelles). Brute, elle n'est pas assez tranchée
dans les extrêmes : logit multiplié par `PENTE_JUGE` = 1,2. Meilleure pente : 1,30, 1,30 et 1,00 sur trois lots de 120 parties (473, 474, 475000000), 1,20 sur 600 parties (477000000, celle retenue),
1,15 sur le lot de contrôle (478000000, 600 parties : perte 0,4584 avec 1,2, 0,4596 brute). **Niveau 11 (2026-12-31, 480000000, 600 parties, règles 0.4.0) : meilleure pente 1,20, inchangée** ; perte 0,4311, 0,4337 brute. Deux lots de 120 parties ne suffisaient pas.

**Un tour signalé coûte-t-il vraiment des victoires ?** `banc_revue 48 <graine0> 8 <sortie.tsv>` (≈ 6 min sur le Mac) : un joueur imparfait (niveau 6 ou 4) à la place de l'humain ; depuis chaque tour,
ta suite et celle de l'IA jouées dans 8 mondes communs, et **la partie finie** par deux IA de niveau 10 (8 simulations par coup). Aucune partie exclue. Points de victoire perdus :

| Tours | Lot 476000000 (pente 1,3) annoncé / réel | Lot 479000000 (pente 1,2, celle de la page) annoncé / réel |
|---|---|---|
| **Signalés** (109 / 104) | 22,6 / **24,5 ± 2,9** | 22,8 / **24,5 ± 2,3** |
| dont 20 points et plus | 36,1 / 36,5 ± 3,9 | 38,6 / 33,5 ± 4,5 |
| dont 10 à 20 points | 15,0 / 20,2 ± 4,3 | 14,5 / 20,2 ± 2,9 |
| dont 4 à 10 points | 6,8 / 8,0 ± 3,6 | 7,0 / 14,1 ± 5,1 |
| Écart net mais passager | 10,5 / 7,0 ± 3,4 | 10,5 / 2,0 ± 2,9 |
| Petit écart (un par partie) | 0,1 / 2,3 ± 2,5 | − 0,2 / 3,3 ± 1,9 |

- **Le coût annoncé est juste en moyenne**, sur les deux lots. Un écart passager : on ne sait pas s'il coûte.
- Chances affichées, second lot : annoncé 8 / 30 / 50 / 70 / 91 %, gagné 7 ± 1 / 24 ± 2 / 46 ± 4 / 65 ± 4 / 87 ± 2 : 1 à 6 points trop optimistes (premier lot : justes à 6 points près).
- Durée : 2 à 3 s dans Chromium pour la partie du robot (17 étapes, 4 tours jugés).
- Avant ce jour (juge de niveau 8, pente 0,62) : 18,0 annoncés, 18,7 ± 2,3 réels. Autre IA pour finir les parties : à ne pas comparer aux chiffres ci-dessus.

**Le coup qui coûte** (2026-12-30, 48 tirages par tour ; contrôle où la réponse est connue : le tour de l'IA coupé par « finir le tour » au rang j) : 18 parties, 388 tours coupés, 174 signalés ; la page parle dans 164 (94 %) et désigne le bon rang 164 fois sur 164. Ce contrôle ne couvre que l'erreur « finir trop tôt ». Sur de vrais tours, pour la plupart joués au hasard (66 tours de 9 parties, 3 graines), le rang est le même dans les 23 cas où elle parle au moins deux fois. Durée ajoutée à l'analyse d'une partie : 0,5 à 22 % selon la partie (temps de calcul natif, 12 parties, joueur au hasard donc beaucoup de tours signalés) ; dans Chromium, + 15 % et + 7 % sur deux parties de 12 tours (3 passes). Avec 24 mondes de repérage au lieu de 12, mêmes rangs désignés sur 50 tours signalés, mais jusqu'à 29 % de plus.

### Pannes trouvées par ce banc, corrigées le 2026-12-29
- L'IA, en réfléchissant, interrogeait l'humain pour un coup imaginé (« Utiliser cet effet ? ») ; la question manquait au rejeu, qui s'arrêtait. Les vieilles parties se rejouent aussi.
- Une IA avec Star-Crossed voyait moins de coups au rejeu (`wide_choice`) : « Revoir » et « Analyser » s'arrêtaient.
- Baron Nashor, qui ajoute un battlefield pendant le tour, faisait planter l'analyse.

## Limites
- Une estimation d'IA contre IA, pas contre toi, vérifiée elle aussi entre IA : une erreur commune à toutes les versions de l'IA ne se verrait pas. Elle suppose que les deux joueurs jouent ensuite comme elle. L'IA peut se tromper.
- La part « due à tes choix » additionne des écarts : un ordre de grandeur. Une suite fixée d'avance ne s'adapte pas à une carte révélée en route.
- « L'écart tient trois tours plus loin » se lit avec tes vraies pioches : un bon choix peut passer pour passager, ou l'inverse, parce que la carte suivante tombait bien. Les chances affichées en dépendent aussi, moins : leur seconde moitié est notée au début de ton tour suivant, ta vraie prochaine carte déjà piochée (cette page disait l'inverse jusqu'au 2026-12-30).
- **Une partie d'un ancien moteur ne se rejoue souvent que quelques tours** (7 parties d'octobre essayées, toutes arrêtées avant la fin) : la page dit où le rejeu s'arrête.
- « Cartes en main » ne compte pas les cartes face cachée : cacher une carte se lit « 1 carte en main de moins ». Les chances, elles, en tiennent compte (le réseau les voit, et celle de Sehuy est tirée au hasard). Les réponses à une question (cible, mulligan…) ne sont pas jugées. Les textes des coups gardent la langue de l'analyse.
- Un résumé court par partie analysée reste au-delà des 12 (`rbt-cout`, section « Ce qui te coûte » du Bilan, robot `verif_bilan.mjs`). Une réponse est signalée à partir de 4 points, comme un tour. Gardé dans le navigateur (`rbt-rev`, 12 parties, 50 à 55 Ko chacune sur deux parties de 12 tours, dont 8 à 10 Ko pour l'écran partagé), compris dans la sauvegarde. Une revue faite par l'ancien juge (avant la version 6) est à relancer ; une revue d'avant l'écran partagé, ou d'avant « Ce que ça change », se lit sans eux.
- Vérifié par robot (`verif_revue.mjs`, ordinateur et téléphone simulé). **Pas essayé sur un vrai téléphone.**
