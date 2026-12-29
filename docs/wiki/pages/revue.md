---
titre: Revue de partie (« Analyser »)
resume: l'histoire d'une partie par phases et par tours entiers, comment un tour est jugé, ce qui est mesuré, limites
maj: 2026-12-29
sources: riftbound/train/film.js, riftbound/train/histoire.js, riftbound/train/revue.js, riftbound/train/revue.css, riftbound/train/verif_revue.mjs, rust/src/train/revue.rs, rust/src/ai/juge.rs, rust/tests/revue.rs, rust/tests/rejeu_question.rs, rust/src/outils/banc_revue.rs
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
- **« Et si tu avais joué comme l'IA ? »** sur un tour coûteux : ton tour et celui de l'IA côte à côte, dans le même tirage, jusqu'à trois tours plus loin. Dessous, l'écart
  moyen de tous les tirages. Autres suites essayées, repliées.
- **[Jouer autour](jouer-autour.md)** (2026-12-29) : à chacun de tes tours, les cartes adverses à craindre, leur probabilité, et le tour qui y résiste.
- **À retenir** : ce qui revient dans au moins 2 tours coûteux, et les autres battlefields gardés (2 points ou plus).
- **En profondeur** : d'où viennent les écarts (tes choix, ou les cartes et le jeu de Sehuy), Might / cartes en main / runes laissées tour par tour, cartes restées en main 3 tours ou plus.
- **Récit complet**, replié : phases coupées là où la courbe change de sens (12 points), 3 de tes tours au plus chacune, tour par tour.
- **Sur le vrai plateau** : ta suite et celle de l'IA pas à pas, flèches numérotées. « Analyser ce coup seul » reste possible.

## Comment un tour est jugé (règle 2 : graines neuves)
**Décision de l'utilisateur (2026-12-29)** : « le reviewer doit tout le temps être l'IA la plus haute ». Tout passe par `ai::Juge` et le réseau du niveau `LEVEL_MAX` (`reseau::plus_fort`) ; avant,
la recherche du niveau 8. Un niveau de plus se branche à cet endroit, puis `PENTE_JUGE` est à remesurer.
1. L'IA joue ton tour à ta place, coup par coup comme sur la table (réseau et simulations), sans connaître une carte avant de la piocher (`tour_ia`). C'est « le tour de l'IA », **qu'il batte le tien
   ou non** ; la page écrit ces coups à chacun de tes tours. Quatre autres tours (premiers coups préférés du réseau) sont essayés dans 12 mondes : « Autres suites essayées ».
2. Ton tour et le sien sont rejoués dans **48 mondes neufs** (tes vraies pioches des deux côtés, cartes de Sehuy mélangées) : fin du tour, réponse adverse, puis deux tours de plus, joués par le
   réseau seul pour les deux camps. Chacun décide sans voir la main de l'autre.
3. Un tour n'est **signalé** que si l'écart est net (au moins 4 points et 2 erreurs types) **et tient encore trois tours plus loin**. Sinon la page dit qu'il ne se voit plus.
- Tes réponses pendant le tour de Sehuy sont jugées une par une (`replay_ia` donne le coup de l'IA, `replay_judge` le compare au tien : 24 mondes neufs), sans la suite.
- Les faits (points, prises, pertes, cartes) sont lus dans le journal et les images du rejeu ; le « pourquoi » est compté dans les rejeux, jamais déduit.
- Le tirage montré (« Et si ? ») est le plus proche de la moyenne sur tous les critères et toutes les étapes ; un tirage qui contredit un écart net est écarté (`typique`). L'IA qui joue n'appelle jamais le juge.
  Avant ce choix, une image disait 6-2 contre 6-5 quand la moyenne disait l'inverse. 15 tours de 4 parties vérifiés, aucun contraire.

## Mesuré (juge = réseau du niveau 10, 2026-12-29 ; graines neuves à chaque lot, ± erreur type par grappes de parties)
**Chances affichées** : `valeur calib <parties> <graine0> 10` (niveau 10 contre lui-même, decks méta, chance jugée à chaque fin de tour, puis victoires réelles). Brute, elle n'est pas assez tranchée
dans les extrêmes : logit multiplié par `PENTE_JUGE` = 1,2. Meilleure pente : 1,30, 1,30 et 1,00 sur trois lots de 120 parties (473, 474, 475000000), 1,20 sur 600 parties (477000000, celle retenue),
1,15 sur le lot de contrôle (478000000, 600 parties : perte 0,4584 avec 1,2, 0,4596 brute). Deux lots de 120 parties ne suffisaient pas.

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

### Pannes trouvées par ce banc, corrigées le 2026-12-29
- L'IA, en réfléchissant, interrogeait l'humain pour un coup imaginé (« Utiliser cet effet ? ») ; la question manquait au rejeu, qui s'arrêtait. Les vieilles parties se rejouent aussi.
- Une IA avec Star-Crossed voyait moins de coups au rejeu (`wide_choice`) : « Revoir » et « Analyser » s'arrêtaient.
- Baron Nashor, qui ajoute un battlefield pendant le tour, faisait planter l'analyse.

## Limites
- Une estimation d'IA contre IA, pas contre toi, vérifiée elle aussi entre IA : une erreur commune à toutes les versions de l'IA ne se verrait pas. Elle suppose que les deux joueurs jouent ensuite comme elle. L'IA peut se tromper.
- La part « due à tes choix » additionne des écarts : un ordre de grandeur. Une suite fixée d'avance ne s'adapte pas à une carte révélée en route.
- « L'écart tient trois tours plus loin » se lit avec tes vraies pioches : un bon choix peut passer pour passager, ou l'inverse, parce que la carte suivante tombait bien. Les chances affichées s'arrêtent à la réponse de Sehuy, avant ta pioche suivante : elles bougent peu.
- **Une partie d'un ancien moteur ne se rejoue souvent que quelques tours** (7 parties d'octobre essayées, toutes arrêtées avant la fin) : la page dit où le rejeu s'arrête.
- Les réponses à une question (cible, mulligan…) ne sont pas jugées. Les textes des coups gardent la langue de l'analyse.
- Gardé dans le navigateur (`rbt-rev`, 12 parties, ≈ 55 Ko chacune), compris dans la sauvegarde. Une revue faite par l'ancien juge (avant la version 6) est à relancer.
- Vérifié par robot (`verif_revue.mjs`, ordinateur et téléphone simulé). **Pas essayé sur un vrai téléphone.**
