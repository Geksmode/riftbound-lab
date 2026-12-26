---
titre: Arts alternatifs et images des jetons
resume: choisir l'illustration d'une carte (alternative, overnumbered, signée, K/DA, promo), images des jetons, d'où elles viennent et comment en ajouter
maj: 2026-12-26
sources: riftbound/train/arts.py, riftbound/train/hd.py, riftbound/cards/variantes.json, riftbound/cards/jetons.json, riftbound/train/verif_arts.mjs
---
Demande de l'utilisateur (2026-12-26) : « trouver les tokens sur internet pour les mettre dans le jeu », et « les arts alternatives, les OVN et les alts ».

**Dans la table** : 386 variantes de 220 cartes (144 alternatives, 107 overnumbered, 60 signées, promos, K/DA, Ultimate). Rangée « Illustration » dans
la page Cartes et la fiche d'une carte (clic droit en partie sur ordinateur), « Changer l'illustration » dans l'éditeur (vue Images).
- Un choix par **carte**, gardé dans le navigateur (`rbt-arts`, compris dans la sauvegarde), pas par deck ni par exemplaire. Il se voit
  partout, y compris sur la carte de l'adversaire ; en duel, chacun voit ses propres choix.
- Le moteur n'en sait rien : même nom, même texte. Un battlefield change aussi le décor de sa zone (`alt/<id>-d.webp`).
- Sur téléphone, l'art d'un jeton ne se change pas : la fiche d'un jeton ne s'ouvre qu'au clic droit.

**Code** (`src.html`) : `ALT` (alt/index.json), `ARTS` (choix), `altDe`, `imgDe`, `artsHTML`, `artChoisir`. Toute image de carte passe par
`art` / `artHD` / `decor` : ne jamais lire `IMG[n]` pour une adresse d'image, le choix du joueur serait ignoré.

**Jetons** : Recruit, Mech, Sand Soldier, Tentacle, Shadow Clone et Bomb n'avaient pas d'image (absents de `cards_unique.csv` sous ce nom).
`cards/jetons.json`, planche `atlas/a19.jpg`, HD dans `hd/`. Le robot échoue si `rust/src/spec.rs` déclare un jeton sans image.

**Ajouter une extension** : `curl -o bulk.json https://api.rifthunt.com/bulk/cards`, `arts.py --liste bulk.json`, `arts.py`, puis `arts.py --verifier`.
- Les promos (OPP, PR…) au même dessin que la carte de base (tampon Top 8, métal) sont écartées ; la liste `PROMOS` a été triée à l'œil.
- Piège : hors extensions, le numéro court est ambigu (`opp-183` désigne deux cartes) ; toujours l'identifiant complet.
- Le wiki LoL (jetons) refuse par moments les téléchargements répétés : `RB_IMAGES=<dossier>` lit des fichiers déjà téléchargés.
- Quelques promos, K/DA comprises, viennent de photos de 330 à 500 px : moins nettes en grand.
