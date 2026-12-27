---
titre: Nouvelle liste Akali (En Garde, Irelia, Life from Stone)
resume: liste Akali confirmée au niveau 8 complet en parties simples et en BO3 contre 8 decks ; mesures par étape, points faibles Nasus et Kai'Sa
maj: 2026-12-27
sources: riftbound/decks/raw/akali_lovestorm_manila-showdown_6th.txt, rust/src/bin/banc_deck.rs, rust/src/bin/banc_bo3.rs
---
Suite de la [nuit du 24 décembre](nuit-2026-12-24.md). La nouvelle liste bat lovestorm avec Ruined Monastery dans deux mesures sur graines différentes. Pas encore jouée par un humain.

IA contre IA, `h_sortie` côté Akali, `RB_REFUS=1`, moteur `b2a2d94391-rust`, 8 mêmes adversaires à poids égal, règle écrite avant les parties, graines neuves à chaque étape. Base = lovestorm avec Ruined Monastery. Écarts appariés ± erreur type.

**Nouvelle liste** (39 cartes + champion Akali, Deadly Weapon) : 3 Defy, 3 Discipline, 3 En Garde, 3 Falling Star, 3 Ferrous Forerunner, 3 Irelia, Fervent, 3 Jhin, Murderous Artist, 3 Kai'Sa, Survivor, 3 Shuriken Flip, 2 Blitzcrank, Impassive, 2 Life from Stone, 2 Lonely Poro, 2 Vilemaw, 1 Long Sword, 1 Not So Fast, 1 Scuttle Crab, 1 Sterak's Gage. Champs : Ruined Monastery, Threshold of the Gray, Void Gate. Runes : 7 Fury, 5 Calm. Side : les 10 cartes de lovestorm.

| Étape | Mesure | Volume par liste | Contre base |
|---|---|---|---|
| C | En Garde + Irelia, niveau 8 complet | 1 600 parties | +1,4 ± 1,6 : on ne sait pas |
| C | Life from Stone + Noxus Hopeful, complet | 1 600 parties | +0,3 ± 1,5 : on ne sait pas |
| K | En Garde + Irelia, allégé | 1 200 parties | +5,1 ± 1,8 |
| K | Nouvelle liste, allégé (tri) | 1 200 parties | +8,3 ± 1,8 |
| D | En Garde + Irelia, BO3 complet, graines 344000000 | 800 matchs | +6,1 ± 2,3 (manche 1 : -0,5 ± 2,3) |
| D | Lovestorm d'origine (Targon's Peak), BO3 | 800 matchs | -6,8 ± 2,3 |
| **E** | **Nouvelle liste, complet, graines 343001600** | 2 400 parties | **+5,5 ± 1,3** (54,1 contre 48,6 %) |
| **F** | **Nouvelle liste, BO3 complet, graines 344000800** | 800 matchs | **+8,0 ± 2,2** (55,8 contre 47,8 %) |

- **Confirmée** par E et F. La nouvelle liste contre En Garde + Irelia seules : +3,2 ± 1,6, sous le seuil fixé (2,64 erreurs types).
- BO3 (F) par manche : +1,9 ± 2,3, +5,0 ± 2,3, +5,1 ± 3,7 (manche 1 seule : on ne sait pas).
- BO3 (F) par adversaire, nouvelle puis base, 100 matchs chacun (± 5) : Vex 49 / 47, Evelynn 76 / 61, Nasus 30 / 31, Kai'Sa 38 / 36, Lillia 69 / 55, Rengar 59 / 47, Diana 68 / 58, Irelia 57 / 47.
- Side en BO3 : +2 Decree of Focus contre Rengar et Kai'Sa dans les deux listes ; F ne mesure donc pas l'effet du side. Sides adverses surtout déduits.

**Nasus** (96 parties journalisées, observation, pas une preuve de cause) : 0 ou 1 point quand sa première grosse unité arrive, 13 % ± 5 de victoires ; 2 points ou plus, 47 % ± 7. 104 de ses 134 grosses unités tuées le sont en combat à notre tour. 41 % en commençant, 23 % en second (étape E, 300 parties).

**Runes** : l'IA finit son 5e tour avec 7,2 runes en jouant les légendes adverses, les humains 7,1 ; Akali plafonne à 5 ou 6. Environ 71 % de ses recyclages sont des coûts obligatoires. Pas mesuré : une Akali plus économe.
