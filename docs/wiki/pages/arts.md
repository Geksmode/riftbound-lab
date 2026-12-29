---
titre: Arts alternatifs et images des jetons
resume: choisir l'illustration d'une carte (alternative, overnumbered, signée, K/DA, promo), images des jetons, d'où elles viennent et comment en ajouter
maj: 2026-12-29
sources: riftbound/train/arts.py, riftbound/train/hd.py, riftbound/cards/variantes.json, riftbound/cards/jetons.json, riftbound/train/verif_arts.mjs
---
Demande de l'utilisateur (2026-12-26) : « trouver les tokens sur internet pour les mettre dans le jeu », et « les arts alternatives, les OVN et les alts ».

**Dans la table** : 386 variantes de 220 cartes (144 alternatives, 107 overnumbered, 60 signées, promos, K/DA, Ultimate). Rangée « Illustration » dans
la page Cartes et la fiche d'une carte (clic droit en partie sur ordinateur), « Changer l'illustration » dans l'éditeur (vue Images).
- **Un exemplaire à la fois** (demande du 2026-12-28 : « pas pour toutes les cartes mais pour LA carte ») : éditeur, vue Images, ou clic droit
  sur ta carte en partie. L'art suit l'exemplaire (sideboard, renommage du deck, reprise, replay). Clé `rbt-arts-ex`, par deck.
- **Toutes tes cartes de ce nom** : page Cartes (`rbt-arts`) ; efface les choix faits exemplaire par exemplaire. Légendes, battlefields et jetons
  n'ont que ce niveau.
- Les cartes de l'**adversaire** gardent toujours leur dessin d'origine (IA et duel), et leur fiche ne propose rien.
- Le moteur n'en sait rien : même nom, même texte. Un battlefield change aussi le décor de sa zone (`alt/<id>-d.webp`).
- Sur téléphone, l'art d'un jeton ne se change pas : la fiche d'un jeton ne s'ouvre qu'au clic droit.

**Code** (`src.html`) : `ALT` (alt/index.json), `ARTS` (toutes tes cartes), `artsEx` (exemplaires), `artsHTML`, `artChoisir`. Toute image de carte
passe par `art(n, artEx(n, ex))` / `artHD` / `decor` : ne jamais lire `IMG[n]` pour une adresse d'image.
- Le repère `ex` (attribut `data-ex`) dit quelle carte c'est : `"x"` adversaire, `"place|id du deck"` un exemplaire, absent toutes tes cartes. Sans
  lui, une carte adverse prendrait ton art : `exU(uid, nom, contrôleur)` le calcule en partie, `exDk` dans l'éditeur.
- `artsPartie` déduit l'exemplaire de l'uid, d'après l'ordre de création des objets (`Game::new_player`) : le changer casse les arts, `verif_arts` le voit.
- Limites : au mulligan et pour les cartes regardées, le moteur ne donne que le nom, donc des exemplaires aux arts différents y ont l'art commun
  (`exSans`). Un équipement attaché est suivi à l'écran (`exAttaches`) ; après un rechargement, un autre exemplaire du même nom peut être montré.

**Jetons** : Recruit, Mech, Sand Soldier, Tentacle, Shadow Clone et Bomb n'avaient pas d'image (absents de `cards_unique.csv` sous ce nom).
`cards/jetons.json`, planche `atlas/a19.jpg`, HD dans `hd/`. Le robot échoue si `rust/src/spec.rs` déclare un jeton sans image.

**Format** : `alt/<id>.webp`, WebP qualité 80, mêmes tailles que `hd/` (`TAILLES` dans `hd.py`), 25 Mo.

**Ajouter une extension** : `curl -o bulk.json https://api.rifthunt.com/bulk/cards`, `arts.py --liste bulk.json`, `arts.py`, puis `arts.py --verifier`.
- Les promos (OPP, PR…) au même dessin que la carte de base (tampon Top 8, métal) sont écartées ; la liste `PROMOS` a été triée à l'œil.
- Piège : hors extensions, le numéro court est ambigu (`opp-183` désigne deux cartes) ; toujours l'identifiant complet.
- Le wiki LoL (jetons) refuse par moments les téléchargements répétés : `RB_IMAGES=<dossier>` lit des fichiers déjà téléchargés.
- Quelques promos, K/DA comprises, viennent de photos de 330 à 500 px : moins nettes en grand.
