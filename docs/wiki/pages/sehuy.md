---
titre: Sehuy, l'adversaire
resume: l'ours de l'observatoire qui incarne l'IA adverse ; dessins, niveaux, humeurs, où il apparaît, ce qui garde le mot « IA »
maj: 2026-12-29
sources: riftbound/train/sehuy/dessin.py, riftbound/train/src.html, riftbound/train/verif_sehuy.mjs
---
**Décidé par l'utilisateur (2026-12-24)** : l'IA a une mascotte, et c'est **contre elle qu'on joue**. Il l'a nommée Sehuy (« il »). Ours choisi sur croquis.

## Qui il est
Un ours peint d'un lavis de nuit (`decors/encre-ours.webp`, depuis l'aquarelle du 2026-12-25), au trait fin. **Une étoile allumée par niveau** : les 7 de la casserole, puis Alcor au
niveau 8, puis la Polaire au niveau 9 « Expert » (dans le prolongement de Merak-Dubhe, distance raccourcie pour tenir dans le cadre ; sur
l'estampe, placée dans le ciel sans pointillé), puis Kochab, reliée à la Polaire, au niveau 10 « Maître ». Trois âges : ourson (1-2), ours (3-5), grand ours (6-10). Il est muet. Dessins tracés à la main (`sehuy/dessin.py`, qui refait
`decors/sehuy-*.webp`, 70 images, 1,3 Mo, une seule du menu chargée à la fois) ; aucune image générée ; relancer `sehuy/dessin.py` après `aquarelle.py` (`sehuy/dessin.py 9` : un seul niveau).

## Toujours dans le paysage (retour de l'utilisateur, 2026-12-24 : « on dirait qu'il flotte dans le ciel »)
La première version le posait en plein ciel et son portrait sur un carré de papier : refusés. Règle : **il est quelque part**. Pattes enfoncées dans
la neige (masque irrégulier : la neige devant lui est celle du décor), ombre au sol, traces depuis la coupole, un peu de neige sur le dos, sombre
contre l'horizon clair. Portraits, estampe et vignette sont des cadrages du même paysage.

## Où il apparaît
| Endroit | Ce qu'on voit |
|---|---|
| Menu, écran large (≥ 1200 px, 3:2 ou plus) | il marche sur la crête devant la coupole (calque `-menu`, même cadrage que `menu.webp`), à l'âge du dernier niveau choisi |
| Menu, téléphone et écran étroit | sa tête est imprimée dans « Jouer » : le paysage y est couvert par les textes |
| « Affronter Sehuy » | la scène change avec le niveau : ourson loin, grand ours tout près |
| Partie | portrait et « Sehuy, joue LeBlanc » ; journal, messages, chaîne, battlefields, « Main de Sehuy » |
| Pièce, fin de partie | sa tête sur la face adverse ; son estampe quand il gagne |

Humeurs (`humeur`) : calme, **pense** quand l'IA joue, **clos** quand il a perdu. Seulement ce qui se voit déjà : jamais un indice sur sa main.

## Règles
- **L'adversaire est Sehuy, l'analyste reste « l'IA »** : « Conseil », analyse des replays, exercices. Sinon il te conseillerait contre lui-même (même si c'est le niveau 10 qui calcule).
- Pas de Sehuy en duel, au tutoriel (Darius) ni au bac à sable : `rival()`. Nom à afficher : `foe()`, jamais `PN[OPP()]` en dur.
- `PN` et les parties enregistrées gardent la **légende** (Bilan, filtres). Le journal du moteur la cite aussi : `dire()` ne remplace que les
  formules où `rust/src/replay.rs` écrit un joueur. Une nouvelle formule y est à ajouter. La carte « Vi » reste « Vi ».
- Le moteur n'a pas été touché, exprès : le changer aurait changé sa version et séparé les chiffres de simulation ([resultats](resultats.md)).

**Vérifié** par `verif_sehuy.mjs` (ordinateur, téléphone simulé). **Pas vérifié** : vrai téléphone.
