## Toi contre l'IA à ta place (mêmes decks, même niveau adverse, même premier joueur)

| Mesure | Toi (24 parties) | IA à ta place (192 parties) | Écart | z |
|---|---|---|---|---|
| Cartes jouées par tour (dans son tour) | 1.46 ± 0.06 (231/158) | 1.74 ± 0.02 (2323/1332) | -0.28 ± 0.07 | -4.3 ** |
| … tours 1 à 3 | 1.15 ± 0.06 (82/71) | 1.36 ± 0.02 (783/576) | -0.20 ± 0.06 | -3.2 ** |
| … tours 4 à 6 | 1.90 ± 0.11 (110/58) | 2.14 ± 0.04 (1198/559) | -0.25 ± 0.12 | -2.1 ** |
| … tours 7 et après | 1.34 ± 0.26 (39/29) | 1.74 ± 0.10 (342/197) | -0.39 ± 0.28 | -1.4 (on ne sait pas) |
| Unités jouées par tour | 1.02 ± 0.07 (161/158) | 1.09 ± 0.02 (1453/1332) | -0.07 ± 0.07 | -1.0 (on ne sait pas) |
| Sorts joués par tour | 0.41 ± 0.06 (64/158) | 0.56 ± 0.02 (749/1332) | -0.16 ± 0.06 | -2.5 ** |
| Tours sans rien faire (ni carte, ni déplacement, ni capacité) | 0.11 ± 0.02 (17/158) | 0.06 ± 0.01 (78/1332) | +0.05 ± 0.03 | +1.9 (on ne sait pas) |
| Part des sorts joués pendant un showdown ou un combat | 0.30 ± 0.09 (19/64) | 0.32 ± 0.02 (238/749) | -0.02 ± 0.09 | -0.2 (on ne sait pas) |
| Part des sorts joués dans son tour hors showdown | 0.62 ± 0.08 (40/64) | 0.64 ± 0.02 (482/749) | -0.02 ± 0.08 | -0.2 (on ne sait pas) |
| Sorts joués pendant le tour adverse, par tour adverse | 0.06 ± 0.02 (9/149) | 0.07 ± 0.01 (88/1333) | -0.01 ± 0.02 | -0.3 (on ne sait pas) |
| Part des unités posées directement sur un battlefield | 0.37 ± 0.04 (59/161) | 0.20 ± 0.01 (292/1453) | +0.17 ± 0.04 | +4.1 ** |
| Part des unités jouées en showdown ou au tour adverse | 0.17 ± 0.04 (28/161) | 0.07 ± 0.01 (106/1453) | +0.10 ± 0.04 | +2.7 ** |
| Déplacements par tour | 0.95 ± 0.07 (150/158) | 0.89 ± 0.02 (1185/1332) | +0.06 ± 0.07 | +0.9 (on ne sait pas) |
| Retours volontaires à la base par tour | 0.06 ± 0.02 (10/158) | 0.11 ± 0.01 (147/1332) | -0.05 ± 0.02 | -2.4 ** |
| Cartes cachées par tour | 0.13 ± 0.03 (21/158) | 0.09 ± 0.01 (126/1332) | +0.04 ± 0.03 | +1.4 (on ne sait pas) |
| Capacités activées (légende comprise) par tour | 0.43 ± 0.05 (68/158) | 0.27 ± 0.02 (355/1332) | +0.16 ± 0.05 | +3.2 ** |
| Combats lancés dans son tour (attaquant) par tour | 0.44 ± 0.05 (70/158) | 0.44 ± 0.02 (580/1332) | +0.01 ± 0.05 | +0.2 (on ne sait pas) |
| Battlefields pris sans défenseur par tour | 0.32 ± 0.05 (51/158) | 0.42 ± 0.01 (566/1332) | -0.10 ± 0.05 | -2.1 ** |
| Part de ces combats avec moins de Might que la défense au moment des dégâts | 0.10 ± 0.05 (4/39) | 0.30 ± 0.02 (153/510) | -0.20 ± 0.06 | -3.4 ** |
| Part de ces combats finis sans dégâts (un des deux camps s'est retiré) | 0.44 ± 0.06 (31/70) | 0.12 ± 0.01 (70/580) | +0.32 ± 0.06 | +5.5 ** |
| Premier tour (le sien) avec une unité sur un battlefield | 2.74 ± 0.11 (63/23) | 2.23 ± 0.03 (428/192) | +0.51 ± 0.12 | +4.3 ** |
| Part des points marqués par tenue | 0.53 ± 0.04 (78/147) | 0.38 ± 0.01 (465/1234) | +0.15 ± 0.04 | +3.5 ** |
| Points par tour | 0.93 ± 0.07 (147/158) | 0.93 ± 0.02 (1234/1332) | +0.00 ± 0.07 | +0.1 (on ne sait pas) |

Parties de l'IA : graines 7100000 et 7200000 et suivantes, 4 par partie modèle, moteur bc70d451e4-rust ; l'IA à ta place gagne 103/192.

## L'IA adverse, face à toi et face à l'IA (contrôle : ce qui change quand l'adversaire est humain)

| Mesure | IA adverse contre toi (24 parties) | IA adverse contre IA (192 parties) | Écart | z |
|---|---|---|---|---|
| Cartes jouées par tour (dans son tour) | 1.44 ± 0.07 (214/149) | 1.48 ± 0.03 (1967/1333) | -0.04 ± 0.07 | -0.6 (on ne sait pas) |
| … tours 1 à 3 | 1.21 ± 0.08 (86/71) | 1.22 ± 0.02 (700/576) | -0.00 ± 0.08 | -0.1 (on ne sait pas) |
| … tours 4 à 6 | 1.82 ± 0.13 (104/57) | 1.82 ± 0.05 (1023/561) | +0.00 ± 0.14 | +0.0 (on ne sait pas) |
| … tours 7 et après | 1.14 ± 0.23 (24/21) | 1.24 ± 0.10 (244/196) | -0.10 ± 0.25 | -0.4 (on ne sait pas) |
| Unités jouées par tour | 1.07 ± 0.07 (160/149) | 1.17 ± 0.03 (1555/1333) | -0.09 ± 0.08 | -1.2 (on ne sait pas) |
| Sorts joués par tour | 0.46 ± 0.08 (68/149) | 0.43 ± 0.03 (574/1333) | +0.03 ± 0.08 | +0.3 (on ne sait pas) |
| Tours sans rien faire (ni carte, ni déplacement, ni capacité) | 0.09 ± 0.02 (13/149) | 0.09 ± 0.01 (122/1333) | -0.00 ± 0.02 | -0.2 (on ne sait pas) |
| Part des sorts joués pendant un showdown ou un combat | 0.19 ± 0.05 (13/68) | 0.30 ± 0.02 (175/574) | -0.11 ± 0.06 | -2.0 (on ne sait pas) |
| Part des sorts joués dans son tour hors showdown | 0.76 ± 0.06 (52/68) | 0.60 ± 0.02 (347/574) | +0.16 ± 0.06 | +2.6 ** |
| Sorts joués pendant le tour adverse, par tour adverse | 0.05 ± 0.02 (8/158) | 0.09 ± 0.01 (115/1332) | -0.04 ± 0.02 | -2.0 ** |
| Part des unités posées directement sur un battlefield | 0.25 ± 0.03 (40/160) | 0.23 ± 0.01 (362/1555) | +0.02 ± 0.04 | +0.5 (on ne sait pas) |
| Part des unités jouées en showdown ou au tour adverse | 0.11 ± 0.02 (18/160) | 0.13 ± 0.01 (206/1555) | -0.02 ± 0.02 | -0.8 (on ne sait pas) |
| Déplacements par tour | 0.82 ± 0.06 (122/149) | 0.95 ± 0.02 (1270/1333) | -0.13 ± 0.06 | -2.1 ** |
| Retours volontaires à la base par tour | 0.09 ± 0.02 (14/149) | 0.10 ± 0.01 (138/1333) | -0.01 ± 0.02 | -0.4 (on ne sait pas) |
| Cartes cachées par tour | 0.05 ± 0.02 (7/149) | 0.04 ± 0.00 (47/1333) | +0.01 ± 0.02 | +0.7 (on ne sait pas) |
| Capacités activées (légende comprise) par tour | 0.03 ± 0.02 (5/149) | 0.07 ± 0.01 (98/1333) | -0.04 ± 0.02 | -1.8 (on ne sait pas) |
| Combats lancés dans son tour (attaquant) par tour | 0.27 ± 0.04 (40/149) | 0.42 ± 0.01 (561/1333) | -0.15 ± 0.04 | -3.6 ** |
| Battlefields pris sans défenseur par tour | 0.45 ± 0.04 (67/149) | 0.34 ± 0.01 (448/1333) | +0.11 ± 0.04 | +3.0 ** |
| Part de ces combats avec moins de Might que la défense au moment des dégâts | 0.44 ± 0.09 (17/39) | 0.22 ± 0.02 (117/536) | +0.22 ± 0.09 | +2.5 ** |
| Part de ces combats finis sans dégâts (un des deux camps s'est retiré) | 0.03 ± 0.03 (1/40) | 0.04 ± 0.01 (25/561) | -0.02 ± 0.03 | -0.7 (on ne sait pas) |
| Premier tour (le sien) avec une unité sur un battlefield | 2.25 ± 0.09 (54/24) | 2.41 ± 0.05 (463/192) | -0.16 ± 0.10 | -1.6 (on ne sait pas) |
| Part des points marqués par tenue | 0.28 ± 0.04 (33/116) | 0.37 ± 0.01 (463/1249) | -0.09 ± 0.04 | -2.3 ** |
| Points par tour | 0.78 ± 0.04 (116/149) | 0.94 ± 0.02 (1249/1333) | -0.16 ± 0.04 | -3.5 ** |
