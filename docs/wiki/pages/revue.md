---
titre: Revue de partie (« Analyser »)
resume: l'histoire d'une partie par phases et par tours entiers, comment un tour est jugé, ce qui est mesuré, limites
maj: 2026-12-28
sources: riftbound/train/film.js, riftbound/train/histoire.js, riftbound/train/revue.js, riftbound/train/revue.css, riftbound/train/verif_revue.mjs, rust/src/train/revue.rs, rust/src/ai/juge.rs, rust/tests/revue.rs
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
- **À retenir** : ce qui revient dans au moins 2 tours coûteux, et les autres battlefields gardés (2 points ou plus).
- **En profondeur** : d'où viennent les écarts (tes choix, ou les cartes et le jeu de Sehuy), Might / cartes en main / runes laissées tour par tour, cartes restées en main 3 tours ou plus.
- **Récit complet**, replié : phases coupées là où la courbe change de sens (12 points), 3 de tes tours au plus chacune, tour par tour.
- **Sur le vrai plateau** : ta suite et celle de l'IA pas à pas, flèches numérotées. « Analyser ce coup seul » reste possible.

## Comment un tour est jugé (règle 2 : graines neuves)
1. Depuis le début du tour, l'IA cherche 3 fois ses suites (`replay_turn`) ; les 6 meilleures et la tienne passent dans 12 mondes communs.
2. La première devient « le tour de l'IA » ; les deux sont rejouées dans **48 autres mondes** (tes vraies pioches du tour, cartes de Sehuy mélangées) : fin du
   tour, réponse adverse cherchée, puis deux tours de plus.
3. Un tour n'est **signalé** que si l'écart est net (au moins 4 points et 2 erreurs types) **et tient encore trois tours plus loin**. Sinon la page dit qu'il ne se voit plus.
- Tes réponses pendant le tour de Sehuy sont jugées une par une (`replay_judge`, 12 puis 24 mondes neufs), sans la suite.
- Les faits (points, prises, pertes, cartes) sont lus dans le journal et les images du rejeu ; le « pourquoi » est compté dans les rejeux, jamais déduit.
- Le tirage montré (« Et si ? ») est le plus proche de la moyenne sur tous les critères et toutes les étapes ; un tirage qui contredit un écart net est écarté (`typique`).
  Avant ce choix, une image disait 6-2 contre 6-5 quand la moyenne disait l'inverse. 15 tours de 4 parties vérifiés, aucun contraire.
- L'IA qui joue n'appelle jamais le juge : ses coups ne changent pas (`empreinte`).

## Mesuré
`cd riftbound/engine && ../../rust/target/release/valeur calib 120 <graine0> 8 4` (≈ 6 min) : niveau 8 (2 mondes par coup) contre lui-même, decks méta, chance jugée à chaque fin de tour, puis
victoires réelles. **Brute, elle est trop tranchée** (« 85 % » gagnait 72 % ± 5, graines 462000000) : logit multiplié par `PENTE_JUGE` = 0,62, commune à deux lots (0,55 et 0,70 : le réglage lui-même est bruité).
Contrôle sur un troisième lot neuf (464000000, 120 parties, 1 523 fins de tour, ± erreur type par grappes de parties) :

| Annoncé | 3 | 15 | 26 | 35 | 45 | 55 | 65 | 75 | 84 | 96 % |
|---|---|---|---|---|---|---|---|---|---|---|
| Gagné | 1 ± 1 | 21 ± 6 | 21 ± 5 | **22 ± 5** | 44 ± 4 | 49 ± 3 | 70 ± 4 | 80 ± 4 | 80 ± 6 | 96 ± 2 |

Neuf tranches sur dix à moins de 7 points ; celle de 35 % s'écarte de 13. D'où « à une dizaine de points près » sur la page. Un premier essai sur 46 parties avait fait croire la note brute juste : trop peu de parties.
L'étalonnage porte sur « finir le tour » ; la note trois tours plus loin suit la même pente, sans mesure à part (elle ne sert qu'au sens de l'écart).
Stabilité (2026-12-28, 24 mondes, 4 parties d'essai, 27 tours, 4 analyses chacune avec d'autres graines) : chances à 1 à 4 points près, même verdict 4 fois sur 4 pour 23 tours ; les
4 autres sont à la limite (48 mondes depuis). Durée : 41 s dans Chromium pour 14 tours, une seule mesure.

## Limites
- Une estimation d'IA contre IA, pas contre toi : elle suppose que les deux joueurs jouent ensuite comme elle. L'IA peut se tromper.
- Une suite fixée d'avance ne s'adapte pas à une carte révélée en route. La tienne profite de tes vraies pioches, celle de l'IA non : la revue accuse plutôt trop peu.
- La part « due à tes choix » additionne des écarts mesurés tour par tour : un ordre de grandeur.
- **Une partie d'un ancien moteur ne se rejoue souvent que quelques tours** (7 parties d'octobre essayées, toutes arrêtées avant la fin) : la page dit où le rejeu s'arrête.
- Les réponses à une question (cible, mulligan…) ne sont pas jugées. Les textes des coups gardent la langue de l'analyse.
- Gardé dans le navigateur (`rbt-rev`, 12 parties, ≈ 50 Ko chacune), compris dans la sauvegarde. Une revue d'avant le film est à relancer.
- Vérifié par robot (`verif_revue.mjs`, ordinateur et téléphone simulé). **Pas essayé sur un vrai téléphone.**
