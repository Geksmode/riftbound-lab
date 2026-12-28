---
titre: Nouvelle liste lovestorm d'Akali (27 décembre)
resume: la liste lovestorm fournie le 27 décembre comparée à celle de Manille ; aucun gain, recul probable contre Rengar et Kai'Sa
maj: 2026-12-27
sources: rust/src/bin/banc_deck.rs, riftbound/decks/raw/akali_lovestorm_manila-showdown_6th.txt, liste donnée par l'utilisateur le 2026-12-27
---
**Réponse : aucun gain mesuré, et sans doute un léger recul (-2,4 ± 1,1), surtout contre Rengar et Kai'Sa.** Suite de la [nuit du 24](nuit-2026-12-24.md).

- **Liste principale** : -2 Vilemaw, -1 Guardian Angel, -1 Not So Fast ; +2 Tasty Faefolk, +1 Back Off, +1 Twilight Shroud. Mêmes runes, mêmes battlefields.
- **Sideboard** : -1 Decree of Focus (il en reste 1), -1 Tryndamere, -1 Brittle Steel, -1 Decree of Rage, -1 Twilight Shroud ; +1 Irelia, Fervent, +1 Vilemaw, +1 Whiteflame Protector, +1 Not So Fast, +1 Tomb-Raider Barbara (2 en tout). Non simulé.

## Mesure
IA contre IA, niveau 8 allégé (`niv8@plan=leg1,n=1,turn_w=3,rep=0,react_n=1,react_mix=0`), moteur `b45da223da-rust`, BO1, Akali commence une fois sur deux, 8 adversaires de la nuit du 24, 1 600 parties par liste et par lot, écarts appariés ± erreur type.
Règle écrite avant : annoncer un écart seulement s'il dépasse 2 erreurs types et se confirme sur le second lot.

| Écart | Graines 330000000 | Graines 331000000 | Ensemble |
|---|---|---|---|
| Nouvelle contre ancienne | -2,8 ± 1,6 | -1,9 ± 1,6 | -2,4 ± 1,1 |
| Ancienne avec 2 Faefolk au lieu de 2 Vilemaw, contre ancienne | -1,8 ± 1,5 | -1,1 ± 1,5 | -1,4 ± 1,1 |
| Nouvelle contre ancienne, Rengar seul | -10,5 ± 4,3 | -8,0 ± 4,2 | -9,2 ± 3,0 |
| Nouvelle contre ancienne, Kai'Sa seule | -10,0 ± 4,3 | -3,5 ± 4,2 | -6,8 ± 3,0 |
| Nouvelle contre ancienne, six autres | | | -0,5 ± 1,3 |

- Aucun lot ne dépasse 2 erreurs types pour l'écart global : **recul probable, pas démontré**. Un vrai gain est peu plausible.
- Rengar et Kai'Sa sont repérés après coup parmi 8 adversaires ; Rengar revient dans le second lot, juste sous le seuil (1,9).

- **Autre mesure du même échange**, d'une autre session : -4,8 ± 1,1 ([nuit du 24](nuit-2026-12-24.md), autres graines, autre réglage allégé). Même sens ; ne pas additionner les deux.

## Non vérifié
Niveau 8 complet, BO3 et sideboard, sortie de la légende d'Akali anticipée par l'IA (`h_sortie`). L'IA joue mal les réactions : Back Off (cachée) et Twilight Shroud sont peut-être sous-évaluées.
