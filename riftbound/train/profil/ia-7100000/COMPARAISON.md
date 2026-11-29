## Toi contre l'IA à ta place (mêmes decks, même niveau adverse, même premier joueur)

| Mesure | Toi (24 parties) | IA à ta place (96 parties) | Écart | z |
|---|---|---|---|---|
| Cartes jouées par tour (dans son tour) | 1.46 ± 0.06 (231/158) | 1.71 ± 0.03 (1154/673) | -0.25 ± 0.07 | -3.6 ** |
| … tours 1 à 3 | 1.15 ± 0.06 (82/71) | 1.35 ± 0.03 (389/288) | -0.20 ± 0.07 | -2.9 ** |
| … tours 4 à 6 | 1.90 ± 0.11 (110/58) | 2.07 ± 0.06 (583/281) | -0.18 ± 0.13 | -1.4 (on ne sait pas) |
| … tours 7 et après | 1.34 ± 0.26 (39/29) | 1.75 ± 0.13 (182/104) | -0.41 ± 0.29 | -1.4 (on ne sait pas) |
| Unités jouées par tour | 1.02 ± 0.07 (161/158) | 1.09 ± 0.03 (733/673) | -0.07 ± 0.07 | -1.0 (on ne sait pas) |
| Sorts joués par tour | 0.41 ± 0.06 (64/158) | 0.53 ± 0.03 (358/673) | -0.13 ± 0.07 | -1.9 (on ne sait pas) |
| Tours sans rien faire (ni carte, ni déplacement, ni capacité) | 0.11 ± 0.02 (17/158) | 0.05 ± 0.01 (37/673) | +0.05 ± 0.03 | +2.1 ** |
| Part des sorts joués pendant un showdown ou un combat | 0.30 ± 0.09 (19/64) | 0.35 ± 0.03 (127/358) | -0.06 ± 0.09 | -0.6 (on ne sait pas) |
| Part des sorts joués dans son tour hors showdown | 0.62 ± 0.08 (40/64) | 0.60 ± 0.03 (214/358) | +0.03 ± 0.08 | +0.3 (on ne sait pas) |
| Sorts joués pendant le tour adverse, par tour adverse | 0.06 ± 0.02 (9/149) | 0.07 ± 0.01 (45/672) | -0.01 ± 0.02 | -0.3 (on ne sait pas) |
| Part des unités posées directement sur un battlefield | 0.37 ± 0.04 (59/161) | 0.19 ± 0.02 (142/733) | +0.17 ± 0.04 | +4.1 ** |
| Part des unités jouées en showdown ou au tour adverse | 0.17 ± 0.04 (28/161) | 0.08 ± 0.01 (58/733) | +0.09 ± 0.04 | +2.5 ** |
| Déplacements par tour | 0.95 ± 0.07 (150/158) | 0.89 ± 0.03 (601/673) | +0.06 ± 0.07 | +0.8 (on ne sait pas) |
| Retours volontaires à la base par tour | 0.06 ± 0.02 (10/158) | 0.10 ± 0.01 (70/673) | -0.04 ± 0.02 | -2.0 (on ne sait pas) |
| Cartes cachées par tour | 0.13 ± 0.03 (21/158) | 0.09 ± 0.01 (62/673) | +0.04 ± 0.03 | +1.4 (on ne sait pas) |
| Capacités activées (légende comprise) par tour | 0.43 ± 0.05 (68/158) | 0.27 ± 0.02 (183/673) | +0.16 ± 0.05 | +3.0 ** |
| Combats lancés dans son tour (attaquant) par tour | 0.44 ± 0.05 (70/158) | 0.42 ± 0.02 (282/673) | +0.02 ± 0.05 | +0.5 (on ne sait pas) |
| Battlefields pris sans défenseur par tour | 0.32 ± 0.05 (51/158) | 0.44 ± 0.02 (297/673) | -0.12 ± 0.05 | -2.4 ** |
| Part de ces combats avec moins de Might que la défense au moment des dégâts | 0.10 ± 0.05 (4/39) | 0.30 ± 0.03 (74/247) | -0.20 ± 0.06 | -3.2 ** |
| Part de ces combats finis sans dégâts (un des deux camps s'est retiré) | 0.44 ± 0.06 (31/70) | 0.12 ± 0.02 (35/282) | +0.32 ± 0.06 | +5.3 ** |
| Premier tour (le sien) avec une unité sur un battlefield | 2.74 ± 0.11 (63/23) | 2.19 ± 0.04 (210/96) | +0.55 ± 0.12 | +4.6 ** |
| Part des points marqués par tenue | 0.53 ± 0.04 (78/147) | 0.36 ± 0.02 (223/614) | +0.17 ± 0.05 | +3.7 ** |
| Points par tour | 0.93 ± 0.07 (147/158) | 0.91 ± 0.02 (614/673) | +0.02 ± 0.07 | +0.3 (on ne sait pas) |

Parties de l'IA : graines 7100000 et suivantes, 4 par partie modèle, moteur bc70d451e4-rust ; l'IA à ta place gagne 53/96.

## L'IA adverse, face à toi et face à l'IA (contrôle : ce qui change quand l'adversaire est humain)

| Mesure | IA adverse contre toi (24 parties) | IA adverse contre IA (96 parties) | Écart | z |
|---|---|---|---|---|
| Cartes jouées par tour (dans son tour) | 1.44 ± 0.07 (214/149) | 1.49 ± 0.04 (1001/672) | -0.05 ± 0.08 | -0.7 (on ne sait pas) |
| … tours 1 à 3 | 1.21 ± 0.08 (86/71) | 1.22 ± 0.03 (352/288) | -0.01 ± 0.08 | -0.1 (on ne sait pas) |
| … tours 4 à 6 | 1.82 ± 0.13 (104/57) | 1.86 ± 0.06 (522/280) | -0.04 ± 0.15 | -0.3 (on ne sait pas) |
| … tours 7 et après | 1.14 ± 0.23 (24/21) | 1.22 ± 0.13 (127/104) | -0.08 ± 0.26 | -0.3 (on ne sait pas) |
| Unités jouées par tour | 1.07 ± 0.07 (160/149) | 1.20 ± 0.04 (805/672) | -0.12 ± 0.08 | -1.5 (on ne sait pas) |
| Sorts joués par tour | 0.46 ± 0.08 (68/149) | 0.41 ± 0.03 (276/672) | +0.05 ± 0.09 | +0.5 (on ne sait pas) |
| Tours sans rien faire (ni carte, ni déplacement, ni capacité) | 0.09 ± 0.02 (13/149) | 0.09 ± 0.01 (60/672) | -0.00 ± 0.02 | -0.1 (on ne sait pas) |
| Part des sorts joués pendant un showdown ou un combat | 0.19 ± 0.05 (13/68) | 0.32 ± 0.03 (87/276) | -0.12 ± 0.06 | -2.1 ** |
| Part des sorts joués dans son tour hors showdown | 0.76 ± 0.06 (52/68) | 0.62 ± 0.03 (170/276) | +0.15 ± 0.07 | +2.3 ** |
| Sorts joués pendant le tour adverse, par tour adverse | 0.05 ± 0.02 (8/158) | 0.08 ± 0.01 (51/673) | -0.03 ± 0.02 | -1.3 (on ne sait pas) |
| Part des unités posées directement sur un battlefield | 0.25 ± 0.03 (40/160) | 0.23 ± 0.01 (188/805) | +0.02 ± 0.04 | +0.5 (on ne sait pas) |
| Part des unités jouées en showdown ou au tour adverse | 0.11 ± 0.02 (18/160) | 0.13 ± 0.01 (104/805) | -0.02 ± 0.03 | -0.6 (on ne sait pas) |
| Déplacements par tour | 0.82 ± 0.06 (122/149) | 0.96 ± 0.03 (642/672) | -0.14 ± 0.07 | -2.0 ** |
| Retours volontaires à la base par tour | 0.09 ± 0.02 (14/149) | 0.12 ± 0.01 (81/672) | -0.03 ± 0.03 | -1.0 (on ne sait pas) |
| Cartes cachées par tour | 0.05 ± 0.02 (7/149) | 0.04 ± 0.01 (28/672) | +0.01 ± 0.02 | +0.3 (on ne sait pas) |
| Capacités activées (légende comprise) par tour | 0.03 ± 0.02 (5/149) | 0.06 ± 0.02 (39/672) | -0.02 ± 0.03 | -1.0 (on ne sait pas) |
| Combats lancés dans son tour (attaquant) par tour | 0.27 ± 0.04 (40/149) | 0.41 ± 0.02 (277/672) | -0.14 ± 0.04 | -3.3 ** |
| Battlefields pris sans défenseur par tour | 0.45 ± 0.04 (67/149) | 0.34 ± 0.02 (228/672) | +0.11 ± 0.04 | +2.8 ** |
| Part de ces combats avec moins de Might que la défense au moment des dégâts | 0.44 ± 0.09 (17/39) | 0.19 ± 0.03 (51/266) | +0.24 ± 0.09 | +2.7 ** |
| Part de ces combats finis sans dégâts (un des deux camps s'est retiré) | 0.03 ± 0.03 (1/40) | 0.04 ± 0.01 (11/277) | -0.01 ± 0.03 | -0.5 (on ne sait pas) |
| Premier tour (le sien) avec une unité sur un battlefield | 2.25 ± 0.09 (54/24) | 2.41 ± 0.06 (231/96) | -0.16 ± 0.11 | -1.4 (on ne sait pas) |
| Part des points marqués par tenue | 0.28 ± 0.04 (33/116) | 0.37 ± 0.02 (233/636) | -0.08 ± 0.04 | -2.1 ** |
| Points par tour | 0.78 ± 0.04 (116/149) | 0.95 ± 0.02 (636/672) | -0.17 ± 0.05 | -3.5 ** |
