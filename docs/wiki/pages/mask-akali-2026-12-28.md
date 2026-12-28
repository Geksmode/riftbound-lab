---
titre: Mask Akali, le guide de Neonisme (28 décembre)
resume: liste Akali sans Astral Heron autour de Mask of Foresight (guide Metafy) ; environ 10 points de moins que Manille et que la liste conseillée, IA contre IA ; ce que le guide apporte et ce qui lui manque
maj: 2026-12-28
sources: metafy.gg (« A comprehensive guide to Mask Akali », Neonisme, 2026-12-27, lu en entier), rust/src/bin/banc_deck.rs, riftbound/decks/raw/akali_lovestorm_manila-showdown_6th.txt
---
**Réponse : ne pas remplacer la liste actuelle. Mask fait -9,8 ± 1,8 points contre Manille et -11,2 ± 1,8 contre la [liste conseillée](akali-gros-monstres-2026-12-27.md), IA contre IA.**

## Liste (V7, relevée sur l'image du guide)
```
[legend] 1 Akali, Rogue Assassin   [champion] 1 Akali, Deadly Weapon
[main] 3 Mask of Foresight ; 3 Mournful Witness ; 3 Noxus Hopeful ; 3 Scuttle Crab ; 3 Kai'Sa, Survivor ; 3 Falling Star
       3 Shuriken Flip ; 3 Defy ; 3 Discipline ; 2 Akali, Silent ; 2 Bilgewater Tracker ; 2 Lonely Poro ; 2 Charm
       1 Vi, Destructive ; 1 Blitzcrank, Impassive ; 1 Tomb-Raider Barbara ; 1 Twilight Shroud
[runes] 7 Fury Rune ; 5 Calm Rune
[battlefields] Void Gate ; Rockfall Path ; Heisho, Shell of the World
[sideboard] 1 de chaque : Decree of Focus, Twilight Shroud, Hush, Brittle Steel, Not So Fast, Bilgewater Tracker,
            Noxus Saboteur, Tomb-Raider Barbara, Tricksy Tentacles, Ferrous Forerunner
```

## Mesure
IA contre IA, niveau 8 allégé (`niv8@plan=leg1,n=1,turn_w=3,rep=0,react_n=1,react_mix=0`), moteur `d74fce892e-rust`, BO1, battlefields au hasard, Akali commence une fois sur deux, 10 adversaires, 600 parties par liste et par lot, écarts appariés ± erreur type.
Règle écrite avant : annoncer un écart seulement s'il dépasse 2 erreurs types sur l'ensemble et va dans le même sens dans les deux lots.

| | Graines 361000000 | Graines 362000000 | Ensemble |
|---|---|---|---|
| Mask | 40,3 % ± 1,9 | 34,0 % ± 1,9 | 37,2 % ± 1,3 |
| Manille | 50,2 % ± 1,9 | 43,7 % ± 2,0 | 46,9 % ± 1,4 |
| Conseillée | 50,7 % ± 2,0 | 46,2 % ± 2,0 | 48,4 % ± 1,4 |
| **Mask contre Manille** | -9,8 ± 2,5 | -9,7 ± 2,5 | **-9,8 ± 1,8** |
| **Mask contre conseillée** | -10,3 ± 2,6 | -12,2 ± 2,6 | **-11,2 ± 1,8** |

| Adversaire (120 graines) | contre Manille | contre conseillée |
|---|---|---|
| Kai'Sa | -18,3 ± 5,5 | -20,0 ± 5,2 |
| Nasus | -12,5 ± 5,2 | -18,3 ± 5,5 |
| Rengar | -11,7 ± 5,0 | -16,7 ± 5,1 |
| Evelynn | -17,5 ± 6,0 | -13,3 ± 6,1 |
| Lillia | -16,7 ± 6,1 | -10,0 ± 6,5 |
| Diana | -9,2 ± 5,6 | -15,0 ± 5,6 |
| LeBlanc | -5,8 ± 5,7 | -8,3 ± 6,3 |
| Master Yi, Wuju Bladesman | -5,8 ± 4,5 | -6,7 ± 5,0 |
| Irelia | 0,0 ± 6,5 | -4,2 ± 6,7 |
| Vex | 0,0 ± 6,1 | 0,0 ± 5,9 |

LeBlanc, Yi, Irelia, Vex : on ne sait pas. Dix adversaires lus un par un : ne pas trop s'appuyer sur une ligne seule.

## Limites
- L'IA ne connaît pas le plan du guide (sacrifier, accumuler à la base, finir d'un coup à 6 points) et joue mal les réactions : l'écart est sans doute surestimé, on ne sait pas de combien.
- La liste conseillée a été choisie avec cette même IA : la comparaison avec Manille est la plus juste.
- BO1 sans sideboard, niveau 8 allégé, aucune partie humaine. Cause (Mask, absence de Jhin et de Ferrous Forerunner, battlefields) non isolée.

## Le guide
- **À reprendre** : fins de partie à 6 points. Akali, Silent et deux Shuriken Flip pour une double conquête ; Vi, Destructive et deux Shuriken Flip (6 énergies, 3 puissances) ; Akali, Silent en champion choisi quand on commence contre un deck plein de removal.
- **Preuves** : aucun résultat de tournoi avec cette liste ; le 5-2-1 de l'auteur à Los Angeles était avec Heron ; « 500 parties » pour les deux versions, sans taux. Ses 50 % (199 matchs, 43 à 57) portent sur toutes les Akali.
- **Absents** : LeBlanc, Evelynn, Diana, Riven, Mordekaiser. Ses tableaux : Akali contre LeBlanc 22 % avant ban (45 matchs, 11 à 37), 31 % après (13 matchs, 9 à 61).
- **À corriger** : un seul Decree of Focus, pas rentré contre Kai'Sa ; plans qui sortent 3 Bilgewater Tracker alors que la V7 en joue 2.
