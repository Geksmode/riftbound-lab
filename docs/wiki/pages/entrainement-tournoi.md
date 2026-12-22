---
titre: Entraînement pour le tournoi : parties de l'utilisateur
resume: BO3 joués par l'utilisateur (Akali lovestorm) contre l'IA niveau 8 sur la version PC, ce qu'on en tire pour lui et pour l'IA
maj: 2026-12-21
sources: Documents/Riftbound PC/parties (hors dépôt), rust/tests/lutte.rs
---
## Contre l'ancien niveau 8 (avec simulation, celle qui abandonne : ne se regroupent pas avec les versions suivantes)
| Date | Adversaire | Match | Manches |
|---|---|---|---|
| 2026-12-21 | Jayce | 2-0 | 8-2, 9-1 |
| 2026-12-21 | Volibear | 2-1 | 7-8, 9-1, 8-0 |
| 2026-12-21 | LeBlanc | 2-0 | 9-3, 8-3 |
| 2026-12-21 | Seraphine | 2-0 | 8-2, 9-4 |

Quatre BO3, huit manches sur neuf : trop peu pour un pourcentage par deck.

## Contre le niveau 8 sans simulation (depuis le 2026-12-21 au soir)
| Date | Adversaire | Match | Manches |
|---|---|---|---|
| 2026-12-21 | Vex | 2-1 | 8-4, 3-8, 8-7 |

- **Manche perdue** : 0-3 au tour 5, 1-5 au tour 7. Au tour 10 (3-6), trois autres lignes rejouées (garder Startipped Peak avec Vilemaw, avec Ferrous
  Forerunner + Not So Fast, avec Kai'Sa + Not So Fast) perdent aussi : la manche s'est jouée avant.
- **5 marques** (`banc_humain`, mêmes positions) : le niveau 8 actuel n'en change qu'une. Il garde Charm + Back Off sur Akali (Charm donne 1 point à
  l'utilisateur), Back Off trop tôt sur Ferrous Forerunner, et finit son tour à 7-6 sans voir la double conquête qui le bat. **Avec simulation et `lutte`
  (`niv8@h=2,lutte=0.04`) : 3 sur 5 changées**, dont cette dernière (Steel Paws va défendre Targon's Peak). Sans simulation, l'IA ne regarde pas ton tour.
- Suite : `h=2,lutte=0.04` écarté (48,4 % ± 1,5) ; [règles de la nuit](nuit-2026-12-22.md) retenues, 7 des 9 marques (Vex et Seraphine) changent.

## Ce qu'on voit de son jeu
- 75 points : 45 en tenant, 30 en conquérant. Jhin posé à son 2e tour dans 7 manches sur 9, puis Jhin + Retreat de la légende pour l'énergie.
- 24 minutes de réflexion pour neuf manches ; 22 « Reprendre », dont 7 dans la manche perdue.
- **Défaite contre Volibear** : Elder Dragon (tout dégât tue) posé au tour 11, encore en jeu au tour 19 ; Bilgewater Tracker (1 dégât à deux unités) tue alors
  Jhin et Ferrous Forerunner et libère Void Gate à 7-7. Rejoué avec Not So Fast sur le Tracker : l'IA en a un second et gagne quand même. L'attaque groupée
  Lonely Poro + Mech au tour 14 ne changeait rien non plus (rejouée).
- Manche 3 : Not So Fast sur Elder Dragon, la bonne réponse.

## Ce qu'on voit de l'IA
- **Tours vides** : 11 sur 63, dont 5 aux tours 1 ou 3. Les 6 autres : Seraphine 14 (tour gagné par Time Warp) ; Jayce 13 ; 11 et 13 ; Volibear 12 ; et Volibear manche 3 tour 7, à 0-2 seulement, avec
  9 coups possibles (**cause pas encore cherchée**, ce n'est pas l'abandon de fin de partie).
- **4 erreurs marquées, toutes « coup inutile »** (Seraphine) : Stupefy sur Lonely Poro hors combat, Time Warp deux fois, Deadly Flourish à 3 dégâts sur
  Kai'Sa (4 de Might). `banc_humain`, mêmes positions : l'ancien niveau 8 refait trois coups à l'identique et rejoue Time Warp ; le nouveau (sans
  simulation) corrige les trois premiers (Plundering Poro, puis Deadly Flourish qui tue Lonely Poro) et garde Time Warp à 4-7 ; `lutte=0.04` le remplace
  par Imperial Decree. Quatre positions seulement.
