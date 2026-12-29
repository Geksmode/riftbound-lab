# Changelog

Tous les changements notables de Riftbound LAB sont notés ici.

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Versions :
[Semantic Versioning](https://semver.org/lang/fr/). Marche à suivre : [docs/wiki/pages/release.md](docs/wiki/pages/release.md).

## [Non publié]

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

### Sécurité

- Duel : la page et le moteur refusent les messages falsifiés de l'autre joueur #110

[non publié]: https://github.com/Geksmode/riftbound-lab/compare/v0.1.0...main
[0.1.0]: https://github.com/Geksmode/riftbound-lab/releases/tag/v0.1.0
