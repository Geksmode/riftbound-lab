## Toi contre l'IA à ta place (mêmes decks, même niveau adverse, même premier joueur)

| Mesure | Toi (24 parties) | IA à ta place (96 parties) | Écart | z |
|---|---|---|---|---|
| Cartes jouées par tour (dans son tour) | 1.46 ± 0.06 (231/158) | 1.77 ± 0.04 (1169/659) | -0.31 ± 0.07 | -4.4 ** |
| … tours 1 à 3 | 1.15 ± 0.06 (82/71) | 1.37 ± 0.03 (394/288) | -0.21 ± 0.07 | -3.2 ** |
| … tours 4 à 6 | 1.90 ± 0.11 (110/58) | 2.21 ± 0.07 (615/278) | -0.32 ± 0.13 | -2.4 ** |
| … tours 7 et après | 1.34 ± 0.26 (39/29) | 1.72 ± 0.16 (160/93) | -0.38 ± 0.30 | -1.2 (on ne sait pas) |
| Unités jouées par tour | 1.02 ± 0.07 (161/158) | 1.09 ± 0.03 (720/659) | -0.07 ± 0.07 | -1.0 (on ne sait pas) |
| Sorts joués par tour | 0.41 ± 0.06 (64/158) | 0.59 ± 0.03 (391/659) | -0.19 ± 0.07 | -2.8 ** |
| Tours sans rien faire (ni carte, ni déplacement, ni capacité) | 0.11 ± 0.02 (17/158) | 0.06 ± 0.01 (41/659) | +0.05 ± 0.03 | +1.7 (on ne sait pas) |
| Part des sorts joués pendant un showdown ou un combat | 0.30 ± 0.09 (19/64) | 0.28 ± 0.03 (111/391) | +0.01 ± 0.09 | +0.1 (on ne sait pas) |
| Part des sorts joués dans son tour hors showdown | 0.62 ± 0.08 (40/64) | 0.69 ± 0.02 (268/391) | -0.06 ± 0.08 | -0.7 (on ne sait pas) |
| Sorts joués pendant le tour adverse, par tour adverse | 0.06 ± 0.02 (9/149) | 0.07 ± 0.01 (43/661) | -0.00 ± 0.02 | -0.2 (on ne sait pas) |
| Part des unités posées directement sur un battlefield | 0.37 ± 0.04 (59/161) | 0.21 ± 0.02 (150/720) | +0.16 ± 0.04 | +3.7 ** |
| Part des unités jouées en showdown ou au tour adverse | 0.17 ± 0.04 (28/161) | 0.07 ± 0.01 (48/720) | +0.11 ± 0.04 | +2.8 ** |
| Déplacements par tour | 0.95 ± 0.07 (150/158) | 0.89 ± 0.03 (584/659) | +0.06 ± 0.07 | +0.9 (on ne sait pas) |
| Retours volontaires à la base par tour | 0.06 ± 0.02 (10/158) | 0.12 ± 0.01 (77/659) | -0.05 ± 0.02 | -2.4 ** |
| Cartes cachées par tour | 0.13 ± 0.03 (21/158) | 0.10 ± 0.01 (64/659) | +0.04 ± 0.03 | +1.3 (on ne sait pas) |
| Capacités activées (légende comprise) par tour | 0.43 ± 0.05 (68/158) | 0.26 ± 0.02 (172/659) | +0.17 ± 0.05 | +3.2 ** |
| Combats lancés dans son tour (attaquant) par tour | 0.44 ± 0.05 (70/158) | 0.45 ± 0.03 (298/659) | -0.01 ± 0.05 | -0.2 (on ne sait pas) |
| Battlefields pris sans défenseur par tour | 0.32 ± 0.05 (51/158) | 0.41 ± 0.02 (269/659) | -0.09 ± 0.05 | -1.7 (on ne sait pas) |
| Part de ces combats avec moins de Might que la défense au moment des dégâts | 0.10 ± 0.05 (4/39) | 0.30 ± 0.03 (79/263) | -0.20 ± 0.06 | -3.3 ** |
| Part de ces combats finis sans dégâts (un des deux camps s'est retiré) | 0.44 ± 0.06 (31/70) | 0.12 ± 0.02 (35/298) | +0.33 ± 0.06 | +5.4 ** |
| Premier tour (le sien) avec une unité sur un battlefield | 2.74 ± 0.11 (63/23) | 2.27 ± 0.05 (218/96) | +0.47 ± 0.12 | +3.8 ** |
| Part des points marqués par tenue | 0.53 ± 0.04 (78/147) | 0.39 ± 0.02 (242/620) | +0.14 ± 0.05 | +3.0 ** |
| Points par tour | 0.93 ± 0.07 (147/158) | 0.94 ± 0.03 (620/659) | -0.01 ± 0.07 | -0.1 (on ne sait pas) |

Parties de l'IA : graines 7200000 et suivantes, 4 par partie modèle, moteur bc70d451e4-rust ; l'IA à ta place gagne 50/96.

## L'IA adverse, face à toi et face à l'IA (contrôle : ce qui change quand l'adversaire est humain)

| Mesure | IA adverse contre toi (24 parties) | IA adverse contre IA (96 parties) | Écart | z |
|---|---|---|---|---|
| Cartes jouées par tour (dans son tour) | 1.44 ± 0.07 (214/149) | 1.46 ± 0.04 (966/661) | -0.03 ± 0.08 | -0.3 (on ne sait pas) |
| … tours 1 à 3 | 1.21 ± 0.08 (86/71) | 1.21 ± 0.03 (348/288) | +0.00 ± 0.08 | +0.0 (on ne sait pas) |
| … tours 4 à 6 | 1.82 ± 0.13 (104/57) | 1.78 ± 0.08 (501/281) | +0.04 ± 0.15 | +0.3 (on ne sait pas) |
| … tours 7 et après | 1.14 ± 0.23 (24/21) | 1.27 ± 0.16 (117/92) | -0.13 ± 0.28 | -0.5 (on ne sait pas) |
| Unités jouées par tour | 1.07 ± 0.07 (160/149) | 1.13 ± 0.04 (750/661) | -0.06 ± 0.08 | -0.7 (on ne sait pas) |
| Sorts joués par tour | 0.46 ± 0.08 (68/149) | 0.45 ± 0.04 (298/661) | +0.01 ± 0.09 | +0.1 (on ne sait pas) |
| Tours sans rien faire (ni carte, ni déplacement, ni capacité) | 0.09 ± 0.02 (13/149) | 0.09 ± 0.01 (62/661) | -0.01 ± 0.02 | -0.3 (on ne sait pas) |
| Part des sorts joués pendant un showdown ou un combat | 0.19 ± 0.05 (13/68) | 0.30 ± 0.03 (88/298) | -0.10 ± 0.06 | -1.7 (on ne sait pas) |
| Part des sorts joués dans son tour hors showdown | 0.76 ± 0.06 (52/68) | 0.59 ± 0.03 (177/298) | +0.17 ± 0.06 | +2.6 ** |
| Sorts joués pendant le tour adverse, par tour adverse | 0.05 ± 0.02 (8/158) | 0.10 ± 0.01 (64/659) | -0.05 ± 0.02 | -2.3 ** |
| Part des unités posées directement sur un battlefield | 0.25 ± 0.03 (40/160) | 0.23 ± 0.01 (174/750) | +0.02 ± 0.04 | +0.5 (on ne sait pas) |
| Part des unités jouées en showdown ou au tour adverse | 0.11 ± 0.02 (18/160) | 0.14 ± 0.02 (102/750) | -0.02 ± 0.03 | -0.9 (on ne sait pas) |
| Déplacements par tour | 0.82 ± 0.06 (122/149) | 0.95 ± 0.04 (628/661) | -0.13 ± 0.07 | -1.9 (on ne sait pas) |
| Retours volontaires à la base par tour | 0.09 ± 0.02 (14/149) | 0.09 ± 0.01 (57/661) | +0.01 ± 0.03 | +0.3 (on ne sait pas) |
| Cartes cachées par tour | 0.05 ± 0.02 (7/149) | 0.03 ± 0.01 (19/661) | +0.02 ± 0.02 | +1.0 (on ne sait pas) |
| Capacités activées (légende comprise) par tour | 0.03 ± 0.02 (5/149) | 0.09 ± 0.02 (59/661) | -0.06 ± 0.03 | -2.1 ** |
| Combats lancés dans son tour (attaquant) par tour | 0.27 ± 0.04 (40/149) | 0.43 ± 0.02 (284/661) | -0.16 ± 0.05 | -3.6 ** |
| Battlefields pris sans défenseur par tour | 0.45 ± 0.04 (67/149) | 0.33 ± 0.02 (220/661) | +0.12 ± 0.04 | +3.0 ** |
| Part de ces combats avec moins de Might que la défense au moment des dégâts | 0.44 ± 0.09 (17/39) | 0.24 ± 0.03 (66/270) | +0.19 ± 0.09 | +2.1 ** |
| Part de ces combats finis sans dégâts (un des deux camps s'est retiré) | 0.03 ± 0.03 (1/40) | 0.05 ± 0.01 (14/284) | -0.02 ± 0.03 | -0.8 (on ne sait pas) |
| Premier tour (le sien) avec une unité sur un battlefield | 2.25 ± 0.09 (54/24) | 2.42 ± 0.07 (232/96) | -0.17 ± 0.11 | -1.5 (on ne sait pas) |
| Part des points marqués par tenue | 0.28 ± 0.04 (33/116) | 0.38 ± 0.02 (230/613) | -0.09 ± 0.04 | -2.3 ** |
| Points par tour | 0.78 ± 0.04 (116/149) | 0.93 ± 0.03 (613/661) | -0.15 ± 0.05 | -3.0 ** |
