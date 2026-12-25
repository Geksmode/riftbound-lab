---
tags: [riftbound, deck, akali, simulation]
maj: 2026-12-25
---
# Akali équipement améliorée (2026-12-25)

Demande : améliorer une liste Akali « équipement » (3 Apprentice Smith, 3 Legion Quartermaster, 3 Runeblade Anvil, 2 Pendulum Blade,
2 Akali, Brash, 2 Jax, 3 Irelia…). Liste obtenue : `riftbound/decks/propositions/akali_amelioree_2026-12-25.txt` (valide pour le moteur,
sans carte bannie). Voir aussi [[Akali, Rogue Assassin]], [[Méta après ban (décembre 2026)]], [[Ban list]].

## Changements (18 cartes sur 40)
- **Sortent** : 3 Apprentice Smith, 3 Legion Quartermaster, 3 Runeblade Anvil, 2 Pendulum Blade, 2 Akali, Brash, 2 Guardian Angel,
  2 Jax, Unmatched, 1 Jhin, Murderous Artist.
- **Entrent** : 3 Kai'Sa, Survivor, 3 Ferrous Forerunner, 3 Vilemaw, 3 Lonely Poro, 3 En Garde, 2 Blitzcrank, Impassive, 1 Akali, Deadly
  Weapon (2e exemplaire).
- Runes 7 Fury / 5 Calm ; Targon's Peak remplace Ornn's Forge.

## Mesures finales (graines neuves, deux camps avec la même IA)
Moteur `f86dd9f4fd-rust`, outil `exp_decks`, adversaires tirés selon les parts de la méta d'après ban (44 légendes, deck par défaut), BO1 sans sideboard,
IA sans plan de légende. Pourcentages d'IA contre IA : seuls les écarts comptent.

| IA | parties par liste | graines | améliorée | lovestorm (6e à Manille) | liste de départ |
|---|---|---|---|---|---|
| glouton | 4 000 | 480000000 | 68,5 % ± 0,7 | 62,8 % ± 0,8 | 36,4 % ± 0,8 |
| niveau 6 | 450 | 490000000 | 50,9 % ± 2,4 | 50,2 % ± 2,4 | 38,4 % ± 2,3 |
| niveau 8 | 130 | 500000000 | 53,8 % ± 4,4 | 53,8 % ± 4,4 | 30,0 % ± 4,0 |

- **Démontré** : la liste améliorée bat la liste de départ avec les trois IA.
- **On ne sait pas** si elle est meilleure que lovestorm : + 5,7 ± 0,9 au glouton, mais + 0,7 ± 3,0 au niveau 6 et 0,0 ± 5,4 au niveau 8.

## D'où viennent les choix
- Plan factoriel : 40 000 listes au hasard, une partie chacune, 71 cartes (graines 440000000). Points par exemplaire contre la carte
  moyenne (± 0,3) : Vilemaw +2,3, Ferrous Forerunner +1,5, Kai'Sa +1,2, En Garde +1,1 ; Akali, Brash −0,8, Runeblade Anvil −1,1, Legion
  Quartermaster −1,1, Pendulum Blade −1,5.
- Étapes sur 1 000 mêmes graines (glouton) : départ 34,6 % ; Pendulum et 1 Quartermaster contre 3 Kai'Sa 42,9 % ; Quartermaster et Anvil
  contre Ferrous et Blitzcrank 51,4 % ; Smith contre Poro 54,8 % ; Brash contre Vilemaw 61,0 %.
- Recoupement indépendant : Kai'Sa est dans 27 des 28 listes Akali d'après ban ; aucune carte du bloc équipement n'est dans la moitié d'entre elles.

## Limites
- L'IA pilote mal Runeblade Anvil : le glouton ne joue que 27 % des cartes bannies. Avec une règle qui en fait jouer 61 % (« glouton+ »), la
  liste ne gagne pas plus (36,0 % contre 37,0 %, ± 3,4, 200 parties). Akali, Brash et Jax n'ont pas eu ce contrôle.
- La note apprise du glouton et du niveau 8 l'a été sur des parties qui comprenaient la liste lovestorm ; le niveau 6 ne s'en sert pas.
- Battlefields et 7/5 contre 6/6 : écarts trop petits pour conclure (sous ou autour de 2 écarts-types, plusieurs essais).
- Dancing Grenade ressort bien, mais écartée : l'adversaire peut la rejouer et l'IA exploite sans doute mal ce choix (non vérifié).
- Sideboard : fréquences des 28 listes de tournoi, **pas simulé**. Liste jamais jouée par un humain.
