# Changelog

Tous les changements notables de Riftbound LAB sont notés ici.

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Versions :
[Semantic Versioning](https://semver.org/lang/fr/). Marche à suivre : [docs/wiki/pages/release.md](docs/wiki/pages/release.md).

## [Non publié]

### Ajouté

- Niveau 9 « Expert » : une IA qui a appris en jouant contre elle-même et bat le niveau 8 entre IA
- Niveau 10 « Maître » : la même IA, entraînée plus longtemps, qui bat le niveau 9 entre IA
- `scripts/entrainer.sh` : continuer l'entraînement de cette IA sur son ordinateur

### Corrigé

- Combat : l'IA (niveaux 1 à 10) choisit qui reçoit ses dégâts et tue le groupe d'unités qui a le plus de valeur, Tank et Backline respectés ; avant, elle suivait l'ordre d'arrivée en jeu et pouvait tuer une unité à 3 en laissant une unité à 4. Les parties déjà enregistrées se rejouent comme avant
- Partie reprise après un rechargement : l'IA garde la suite de tour qu'elle avait prévue, même avec une carte à cible ; elle pouvait jouer autre chose que sans rechargement
- Ruin Runner (et toute unité « can't be chosen ») n'est plus proposé comme cible à l'adversaire par Mordekaiser, Dominating, Riven, Deserter, Encore, Dockside Lock-Up, Tornado Warrior, Ocean Drake, Salvage et la légende LeBlanc

### Modifié

- Table : une carte posée face cachée (Hidden) est au format d'une unité, du côté de son propriétaire, contour en tirets et œil barré ; avant, une vignette de 22 px à côté du nom du battlefield
- Revue de partie : les cartes face cachée sont sur les plateaux du film et de l'écran partagé. Un coup ou une réaction qui en retourne une le dit (« carte cachée à… »), la carte est entourée en doré et son dessin est montré à côté du texte. Une carte que Sehuy cache n'est plus nommée. Une analyse déjà faite est à relancer pour l'avoir
- Revue de partie : au début d'un tour où l'IA joue autrement, un écran partagé montre ton tour à gauche et celui de l'IA à droite, coup par coup, à la place des flèches des deux tours superposées. Les réactions des deux joueurs y sont écrites ; l'unité déplacée par Shuriken Flip est nommée. Une analyse déjà faite est à relancer pour l'avoir
- Revue de partie : sous le verdict d'un tour, ce qui change vraiment entre ton tour et celui de l'IA (battlefields tenus, unités parties, comptés sur 48 tirages) et le coup qui coûte le plus, marqué dans la liste, avec ce que l'IA joue à cet endroit. L'écart est donné avec sa marge, avec le nombre de tirages où ton tour fait mieux, et la page dit ce qu'elle ne sait pas
- « Analyser » : la revue est faite par l'IA la plus haute de la table (niveau 10) ; elle écrit ce qu'elle aurait joué à chacun de tes tours. Les anciennes analyses sont à relancer
- « Conseil », « Trouver mes erreurs » et exercices : calculés par la même IA de niveau 10

### Supprimé

- Ancien lecteur de replays (`replays.html`), que le menu n'ouvrait plus

## [0.1.0] - 2026-12-29

### Ajouté

- Moteur de règles 1 contre 1 en Rust, 1037 cartes modélisées, extension Radiance comprise
- IA adverse à 8 niveaux
- Table d'entraînement dans le navigateur (moteur en WebAssembly), en français et en anglais
- Éditeur de deck, page des cartes et arts alternatifs par exemplaire
- Matchs BO1 et BO3 avec sideboard, mode Tournoi
- Duel entre amis avec un code de room
- Revue de partie : récit par phases, film, « Et si ? », cartes à craindre à chaque tour
- Plans de jeu en images et créateur de plan pour chaque deck
- Tutoriel « Apprendre à jouer »
- Version PC : parties, decks et temps de réflexion rangés dans un dossier
- Image Docker de la table sur `ghcr.io/geksmode/riftbound-lab` #109
- Système de versions : ce changelog, `scripts/release.py`, tags `vX.Y.Z` et images Docker numérotées
- Numéro de version et commit affichés dans Réglages
- Mode Tournoi : bilan de fin, historique des tournois et temps de réflexion par ronde #112

### Modifié

- Image Docker allégée : sans l'ancien lecteur de replays, que le menu n'ouvre plus

### Sécurité

- Duel : la page et le moteur refusent les messages falsifiés de l'autre joueur #110
- Un tournoi lu dans une sauvegarde restaurée est contrôlé avant affichage #112

[non publié]: https://github.com/Geksmode/riftbound-lab/compare/v0.1.0...main
[0.1.0]: https://github.com/Geksmode/riftbound-lab/releases/tag/v0.1.0
