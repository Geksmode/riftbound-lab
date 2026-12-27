---
titre: Analyse de 60 parties de l'utilisateur (25 au 27 décembre)
resume: ce qui coûte et ce qui rapporte dans son jeu avec Akali contre le niveau 8, mesuré par rejeu du moteur ; pistes réfutées comprises
maj: 2026-12-27
sources: parties-riftbound-2026-12-27-09-40.json (hors dépôt, fourni par l'utilisateur), rust/src/train/, rust/src/outils/valeur.rs
---
**Réponse : pas de grand défaut général démontré ; 22 moments précis coûteux, surtout des fins de tour à revoir, quelques Blitzcrank mal ciblés et des fins de partie à 7 points.**

## Méthode
- 60 parties, 58 rejouées fidèlement (`my4zmapo` et `my52r323` écartées des simulations). 2 921 décisions, comparées au premier choix du « Conseil ».
- Pour chaque coup : informations cachées retirées au sort, suite de la partie jouée avec les deux coups sur les mêmes graines. Juge rapide `g` (`Glouton`, modèle 1) et juge `n` (`niv8@plan=leg1,n=1,turn_w=3,rep=0,react_n=1,react_mix=0`). Tri à 12 tirages, puis graines neuves. ± = erreur type (par partie pour les moyennes).
- Une erreur n'est retenue que si les **deux** juges dépassent 2 erreurs types. Outil dans le dossier temporaire de la session, pas dans le dépôt.

## Résultats (IA niveau 8)
35 victoires sur 58 finies, 60 % [47-72], 262 « Reprendre ». Nasus et Yi 7/19 = 37 % [19-59], les autres 28/39 = 72 % [56-83] (regroupement fait après coup). Il commence : 7/16 ; l'adversaire commence : 28/42 : on ne sait pas.

| Habitude | Cas | Juge g | Juge n | Lecture |
|---|---|---|---|---|
| Retreat avec un ennemi en face, au lieu de passer | 71 | +14,9 ± 2,4 | +12,7 ± 3,6 | **point fort** |
| Retreat qui annule une conquête, au lieu de passer | 26 | -1,5 ± 3,0 | -0,5 ± 3,4 | neutre |
| Prendre le battlefield libre avant de finir le tour | 67 | +0,5 ± 1,7 | +1,6 ± 1,4 | pas une règle |
| Autre coup que « terminer » (choix du Conseil) | 134 | +4,9 ± 1,1 | -1,8 ± 1,1 | juges opposés : on ne sait pas |
| Autre coup que Blitzcrank (choix du Conseil) | 29 | +7,0 ± 2,5 | +1,3 ± 3,3 | on ne sait pas |
| Autre coup que Ferrous Forerunner (choix du Conseil) | 22 | +3,1 ± 2,9 | -0,4 ± 2,5 | on ne sait pas |
| Autre coup que Shuriken Flip (choix du Conseil) | 28 | +7,4 ± 3,9 | -0,8 ± 2,5 | on ne sait pas |
| Ne pas vider un battlefield tenu | 21 | -7,3 ± 5,2 | -1,8 ± 4,1 | on ne sait pas |

Réactions (702 écarts, juge `g` seul, tri) : -0,1 ± 0,8, aucune perte visible.

**Piège** : cinq relecteurs (agents) lisant les fiches sans chiffres ont tous désigné la « conquête gratuite ratée » comme défaut principal ; la mesure ne le confirme pas en moyenne.

## Moments confirmés par les deux juges (gain g / n, en points)
- Fin de tour : `my2tlx43` T9 Smith vers Sigil (+42/+29) ; `my3bet5v` T11 Shuriken Flip vers Rockfall (+39/+21) ; `my5mur7l` T9 Vilemaw en renfort (+27/+18) ; `my3bmkxa` T4 (+19/+17), `my3aov13` T4 (+12/+22), `my3mjmja` T14 (+7/+11).
- Blitzcrank : `my2vftyx` T10 (+46/+56), `my3aaxol` T10 (+33/+12), `my5n6ij7` T4 (+21/+19), `my39fyyf` T10 (+15/+9).
- À 6-7 points : `my38sm0t` T15 (+92/+7 puis +48/+25), `my2vlvr1` T14 (+60/+33), `my2uwoti` T11 (+27/+38), `my53p4cd` T14 (+20/+4).
- Autres : `my3bmkxa` T12 Not So Fast non joué (+58/+29) ; `my3a0hip` T10 Falling Star (+21/+29) ; `my396ja7` T8, `my4au6zc` T12, `my38mxvn` T6, `my3b3fk9` T5, `my5njje1` T4.

## Non vérifié
Test « unité posée à la base ou sur un battlefield » : non terminé (limite de temps). Juge `n` sur Blitzcrank, Forerunner et Flip : deux lots de graines réunis (12 et 32 tirages). Rien de tout cela n'est mesuré contre un humain ; quatre decks différents.
