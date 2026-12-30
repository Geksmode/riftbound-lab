# Riftbound LAB

Labo personnel pour le jeu de cartes **Riftbound** (Riot Games) : un moteur de règles fidèle où les cartes du jeu sont
modélisées une par une, une IA, des simulations de matchups, et une **table d'entraînement** pour jouer contre l'IA
dans le navigateur avec n'importe quel deck.

> Agents (Claude ou autres) : commencez par [`CLAUDE.md`](CLAUDE.md), puis [`docs/REPRISE.md`](docs/REPRISE.md).

## Ce qu'il y a dedans
- **Moteur** (`rust/`) : règles complètes d'après les Core Rules, en Rust, sans dépendance. Données et guides de
  modélisation : `riftbound/engine/`.
- **Table d'entraînement** (`riftbound/train/`) : page web autonome (le moteur tourne dans le navigateur, compilé en
  WebAssembly). Éditeur de deck, partie contre l'IA, conseil, retour en arrière, journal, enregistrement des parties.
- **Simulations** : outils de `rust/src/bin/`, `riftbound/manager/` (sessions automatiques et leurs retex).
- **Connaissances** : `docs/vault/` (notes Obsidian en français), `docs/memoire/` (mémoire des agents),
  `riftbound/retex/`, `riftbound/gameplans/`, `riftbound/decks/`.

## Démarrage rapide
Il faut cargo et la cible `wasm32-unknown-unknown` (`rustup target add wasm32-unknown-unknown`).
```bash
(cd rust && cargo test --release)   # tests du moteur
cd riftbound/train
bash build.sh                       # construit build/train.html
python3 serve_csp.py                # http://localhost:8767/train.html (même politique de sécurité que claude.ai)
```

Mettre la table et les duels en ligne sur un serveur : `docker-compose.yml`, notice [docker/DEPLOIEMENT.md](docker/DEPLOIEMENT.md).

## Données
Cartes : bulk RiftHunt (snapshot du 2026-09-11), `riftbound/cards/build_cards.py` pour rafraîchir. Les images des
cartes (`riftbound/replays/img/`, `riftbound/train/atlas/`) appartiennent à Riot Games et ne servent qu'à l'usage
personnel ; `riftbound/train/get_thumbs.py` les retélécharge.
