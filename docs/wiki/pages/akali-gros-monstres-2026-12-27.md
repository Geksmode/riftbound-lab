---
titre: Akali contre les grosses unités (Kai'Sa et Nasus, 27 décembre)
resume: liste Akali conseillée contre Thousand-Tailed Watcher et The Empyrean ; Irelia, Fervent et plan Focus démontrés contre Kai'Sa, rien de démontré contre Nasus sauf un battlefield à la limite
maj: 2026-12-27
sources: rust/src/bin/banc_deck.rs, riftbound/decks/raw/akali_lovestorm_manila-showdown_6th.txt, riftbound/decks/raw/kaisa_nbc-prohell_convergence-v_4th.txt, riftbound/decks/raw/nasus_2am-alygu-25_convergence-v_3rd.txt
---
**Réponse : 3 Irelia, Fervent à la place de 2 Guardian Angel et 1 Sterak's Gage, et le plan Decree of Focus contre Kai'Sa. Nasus reste mauvais : aucune carte ne l'améliore.** Suite de [lovestorm](lovestorm-2026-12-27.md) et de la [nuit du 24](nuit-2026-12-24.md).

## Liste conseillée
```
[legend] 1 Akali, Rogue Assassin   [champion] 1 Akali, Deadly Weapon
[main] 3 Irelia, Fervent ; 3 Kai'Sa, Survivor ; 3 Jhin, Murderous Artist ; 3 Ferrous Forerunner ; 3 Scuttle Crab ; 3 Lonely Poro
       2 Blitzcrank, Impassive ; 2 Vilemaw ; 3 Falling Star ; 3 Shuriken Flip ; 3 Defy ; 3 Discipline ; 3 Long Sword ; 1 En Garde ; 1 Not So Fast
[runes] 7 Fury Rune ; 5 Calm Rune
[battlefields] Targon's Peak ; Packed Amphitheater ; Threshold of the Gray
[sideboard] 3 Decree of Focus ; 1 Vilemaw ; 1 Hush ; 1 Akali, Silent ; 1 Tomb-Raider Barbara ; 1 Twilight Shroud ; 1 Brittle Steel ; 1 Decree of Rage
```
- Contre Kai'Sa : +3 Decree of Focus, +1 Vilemaw, -3 Long Sword, -1 Not So Fast.
- Sideboard : Tryndamere et Against the Odds sortent pour le 3e Focus et le 3e Vilemaw. Choix de Claude, **non mesuré**.

## Mesure
IA contre IA, niveau 8 allégé (`niv8@plan=leg1,n=1,turn_w=3,rep=0,react_n=1,react_mix=0`), moteur `b45da223da-rust`, BO1, écarts appariés ± erreur type.

| Écart d'Irelia, lots neufs (hors tri) | Résultat |
|---|---|
| Kai'Sa (1 100 parties par version) | **+6,4 ± 1,8** |
| Nasus (1 100) | +0,1 ± 1,8 |
| Vex, Evelynn, Rengar, Lillia, Diana, LeBlanc (300 chacun) | +2,6 ± 1,5 |
| Moyenne des 8 | **+2,8 ± 1,1** |

- Graines : tri 341000000 ; lots neufs 344000000, 345000000, 346000000, 351000000, 352000000. Regroupement décidé après coup ; le lot 345000000 seul donne +0,5 ± 2,1.
- **Plan Focus contre Kai'Sa** (graines 347000000) : **+12,0 ± 3,7** (39,3 → 51,3 %) ; +8,5 ± 3,5 la nuit du 24.
- **Packed Amphitheater contre Void Gate**, Kai'Sa et Nasus réunis (351000000) : +8,1 ± 3,9, à la limite ; contre les 6 autres -2,8 ± 4,0. Sur le deck entier : +0,1 ± 2,0.
- **Ruined Monastery** est parmi les pires contre ces deux decks (27,8 % ± 4,0 et 32,8 % ± 4,2, graines 349000000).

## Ce qui ne marche pas
- Tri, 3 exemplaires (± 3) : Charm +0,2, Back Off +0,8, Ki Burst -0,2, Sky Splitter +1,5, Get Excited! -2,5, Shakedown -4,2.
- Contre Nasus, à la place de Long Sword : Charm -10,8 ± 3,7, Back Off -6,0 ± 3,8, Astral Heron -3,6 ± 3,8. À la place de Falling Star : Astral Heron +4,5 ± 4,6, on ne sait pas.
- 120 parties lues (343000000) : première grosse unité vers leur 4e tour. Contre Nasus, 0 victoire sur 17 quand Akali n'est pas devant à ce moment (lien, pas cause).

## Non vérifié
BO3 joué de bout en bout, adversaire qui sideboarde, niveau 8 complet, partie contre un humain. L'IA joue mal les réactions : Back Off et Ki Burst sont peut-être sous-évalués.
