---
titre: Sehuy, l'adversaire
resume: l'ours de l'observatoire qui incarne l'IA adverse ; dessins, niveaux, humeurs, où il apparaît, ce qui garde le mot « IA »
maj: 2026-12-24
sources: riftbound/train/sehuy/dessin.py, riftbound/train/src.html, riftbound/train/verif_sehuy.mjs
---
**Décidé par l'utilisateur (2026-12-24)** : l'IA a une mascotte, et c'est **contre elle qu'on joue**. Il l'a nommée Sehuy (« il »). Ours choisi sur croquis.

## Qui il est
Un ours découpé dans la nuit : son corps est le ciel de l'estampe du menu. **Une étoile allumée par niveau** : les 7 de la casserole, puis Alcor au
niveau 8. Trois âges : ourson (1-2), ours (3-5), grand ours (6-8). Il est muet. Dessins tracés à la main (`sehuy/dessin.py`, qui refait
`decors/sehuy-*.webp`, 32 images, 121 Ko) ; pas d'image générée, sauf la matière du ciel, prise dans `menu.webp` (Gemini).

## Où il apparaît
| Endroit | Ce qu'on voit |
|---|---|
| Menu | son ombre et sa constellation dans le ciel (`sehuyCiel`, étoiles = dernier niveau choisi) |
| « Affronter Sehuy » | son portrait change avec le niveau |
| Partie | portrait et « Sehuy, joue LeBlanc » ; journal, messages, chaîne, battlefields, « Main de Sehuy » |
| Pièce, fin de partie | sa tête sur la face adverse ; son estampe quand il gagne |

Humeurs (`humeur`) : calme, **pense** quand l'IA joue, **clos** quand il a perdu. Seulement ce qui se voit déjà : jamais un indice sur sa main.

## Règles
- **L'adversaire est Sehuy, l'analyste reste « l'IA »** : « Conseil », analyse des replays, exercices. Sinon il te conseillerait contre lui-même.
- Pas de Sehuy en duel, au tutoriel (Darius) ni au bac à sable : `rival()`. Nom à afficher : `foe()`, jamais `PN[OPP()]` en dur.
- `PN` et les parties enregistrées gardent la **légende** (Bilan, filtres). Le journal du moteur la cite aussi : `dire()` ne remplace que les
  formules où `rust/src/replay.rs` écrit un joueur. Une nouvelle formule y est à ajouter. La carte « Vi » reste « Vi ».
- Le moteur n'a pas été touché, exprès : le changer aurait changé sa version et séparé les chiffres de simulation ([resultats](resultats.md)).

**Vérifié** par `verif_sehuy.mjs` (ordinateur, téléphone simulé). **Pas vérifié** : vrai téléphone.
