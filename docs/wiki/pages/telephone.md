---
titre: Téléphone (table et menu)
resume: règles pour jouer au doigt (rien ne couvre la base, carte puis cible, appui long), place des encarts, menu sans défilement, robots
maj: 2027-01-02
sources: riftbound/train/page/telephone.css, riftbound/train/page/toucher.js, riftbound/train/page/cibles.js, riftbound/train/verif_doigt.mjs, riftbound/train/verif_telephone.mjs
---
## Jouer au doigt (2027-01-02)
Retour de l'utilisateur sur son téléphone : « on peut pas envoyer plusieurs unités sur un même bf à cause de l'encart, la sélection est horrible, on
voit pas les énergies flottantes ». Cinq agents, une correction. Règles pour tout nouvel écran de la table au téléphone :
- **Rien ne couvre la base, les runes ni les battlefields pendant un choix.** Sélection, cibles et déplacement : une ligne à la place de la barre de
  commande (`#pop`, `#fbar.ligne`). Questions du moteur : un tiroir en bas (`#fbar.tiroir`), sur la main, repliable (« ▾ Plateau »).
- **Toucher la carte, puis la destination ou la cible** : pas de « Cibler » ni de « Valider » quand un toucher suffit (`complet`, `cibles.js`). « Reprendre »
  rattrape une erreur. Restent confirmés : un combat, et un déplacement que d'autres unités peuvent rejoindre (retoucher la zone le lance aussi).
- **Rune à recycler : jamais en texte** (décision de l'utilisateur, 2027-01-02, ordinateur compris) : les runes en images (`payHTML`, `bulles.js`), une par
  sorte, épuisée = couchée ; en toucher une, dans la bulle ou sur la table, paie sans « Valider ».
- **Appui long (420 ms) = lire.** Jamais un coup joué au relâchement.
- Battlefield à trois unités ou plus par camp : tuiles (`tuiles`, `plateau.js`), épuisée = assombrie.
- Un robot au téléphone touche avec de vrais événements tactiles, **à 329 × 685 d'abord** : à 393 px l'encart ne couvrait pas la base, et les robots
  étaient verts. Robot : `verif_doigt.mjs` (9 échecs sur l'ancienne table avec deux de ses cas).
Le reste de l'ordinateur ne change pas. Styles : fin de `page/telephone.css`.

## Menu au téléphone (2026-12-22)
Demande de l'utilisateur : aucun défilement dans le menu. Son téléphone affiche environ 329 × 685 px (affichage agrandi) : le menu y
dépassait de 17 px en largeur et de 37 px en hauteur (207 avec un deck choisi). Deux paliers dans `observatoire.css` : moins de
360 px de large, et moins de 800 px de haut (avec un deck, titre sur une ligne). Boutons toujours ≥ 44 px. Reste un défilement
vertical sur les écrans plus petits (320 × 640 en français) et en paysage.
