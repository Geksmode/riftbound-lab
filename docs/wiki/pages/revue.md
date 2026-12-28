---
titre: Revue de partie (« Analyser »)
resume: revue graphique et explicative d'une partie et de chaque décision, comment un coup est jugé, ce qui est mesuré, limites
maj: 2026-12-28
sources: riftbound/train/revue.js, riftbound/train/revue.css, riftbound/train/verif_revue.mjs, rust/src/train/revue.rs, rust/src/ai/juge.rs, rust/tests/revue.rs
---
Demande de l'utilisateur (2026-12-28) : « un mode review de game et de décision, mais graphique et explicatif ». Il s'ajoute au replay (« Revoir »), dont il se sert.

## Où
« Mes parties » → **Analyser** (sous « ⋯ » au téléphone), écran de fin → **Analyser la partie**, ou le bouton du même nom dans un replay. Parties finies contre Sehuy ; pas les duels.

## Ce qu'on voit
- **La partie** : courbe des chances de gagner après chacun de tes coups, points marqués par chacun, moments qui ont pesé (6 au plus, écart net
  d'au moins 4 points) avec les cartes, ton coup, celui de l'IA et la raison ; liste de toutes les décisions.
- **La décision** : les deux coups fléchés sur le plateau (le tien en vert plein, celui de l'IA en violet pointillé), les chances avec leur marge, le
  « pourquoi » (ce qui change après la réponse adverse : points, battlefields, unités, Might, cartes en main), la suite jouée, les autres coups.
- Au téléphone, les flèches se voient quand le panneau est réduit. La colonne du replay s'élargit pendant la revue (ordinateur).

## Comment un coup est jugé (règle 2 : graines neuves)
1. Le conseil (`replay_hint`) classe tous les coups ; on garde le tien et les 5 premiers.
2. Le **juge** (`replay_judge`, `SearchAgent::juger`) les rejoue dans 12 mondes neufs communs : suite du tour, puis réponse cherchée de l'adversaire
   (`ai::replique`), barème du niveau 8. Le meilleur est le coup préféré.
3. Si ce n'est pas le tien, les deux sont rejoués dans **24 autres mondes** : seul ce passage est affiché, écart apparié ± erreur type. Sous 2 erreurs types : « on ne sait pas ».
- Le « pourquoi » est compté dans ces rejeux, jamais déduit ; seuls les écarts d'au moins 2 erreurs types sont cités. S'il n'y en a pas, la page le dit.
- Les cartes cachées sont mélangées avant chaque rejeu (`determinize`) : la vraie main adverse n'est pas utilisée.
- L'IA qui joue n'appelle jamais le juge : ses coups ne changent pas (`empreinte`).

## Mesuré
`cd riftbound/engine && ../../rust/target/release/valeur calib 120 <graine0> 8 4` (≈ 6 min) : niveau 8 (2 mondes par coup) contre lui-même, decks méta, chance jugée à chaque fin de tour, puis
victoires réelles. **Brute, elle est trop tranchée** (« 85 % » gagnait 72 % ± 5, graines 462000000) : logit multiplié par `PENTE_JUGE` = 0,62, commune à deux lots (0,55 et 0,70 : le réglage lui-même est bruité).
Contrôle sur un troisième lot neuf (464000000, 120 parties, 1 523 fins de tour, ± erreur type par grappes de parties) :

| Annoncé | 3 | 15 | 26 | 35 | 45 | 55 | 65 | 75 | 84 | 96 % |
|---|---|---|---|---|---|---|---|---|---|---|
| Gagné | 1 ± 1 | 21 ± 6 | 21 ± 5 | **22 ± 5** | 44 ± 4 | 49 ± 3 | 70 ± 4 | 80 ± 4 | 80 ± 6 | 96 ± 2 |

Neuf tranches sur dix à moins de 7 points ; celle de 35 % s'écarte de 13. D'où « à une dizaine de points près » sur la page. Un premier essai sur 46 parties avait fait croire la note brute juste : trop peu de parties.
Durée : 33 s dans Chromium pour une partie de 14 tours (62 coups), une seule mesure.

## Limites
- Une estimation d'IA contre IA, pas contre toi : elle suppose que les deux joueurs jouent ensuite comme elle. L'IA peut se tromper.
- Un seul conseil par décision dans l'analyse complète (trois pour « Analyser ce coup ») : un très bon coup peut manquer dans les 5 retenus. La
  revue peut donc rater une erreur ; elle en invente rarement.
- Les réponses à une question (cible, mulligan…) ne sont pas jugées. Les textes des coups gardent la langue de l'analyse.
- Gardé dans le navigateur (`rbt-rev`, 12 parties, ≈ 30 Ko chacune), compris dans la sauvegarde.
- Vérifié par robot (`verif_revue.mjs`, ordinateur et téléphone simulé). **Pas essayé sur un vrai téléphone.**
