---
titre: Carte du dépôt et commandes
resume: où se trouve quoi dans le dépôt, et les commandes de test, de simulation et de construction
maj: 2026-12-29
sources: CLAUDE.md (ancienne version), riftbound/engine/README.md
---
| Dossier | Contenu |
|---|---|
| `riftbound/cards/` | base de cartes (938 cartes uniques, 1231 impressions avec `image_url`), script de reconstruction |
| `riftbound/rules/` | Core Rules du 2026-07-16 (`source/`), résumés FR, règles de tournoi, ban list |
| `riftbound/decks/` | decklists de tournoi parsées (`decks.json`), analyses de matchup |
| `rust/` | **moteur de règles fidèle 1v1, 1037 cartes, IA, outils et table en WebAssembly** (crate Rust ; couches et modules : [architecture](architecture.md) ; `src/bin/` = un binaire par outil, `src/outils/commun/` = briques des outils, `src/cardsets/` = cartes par paquet, `tests/`) ; binaires dans `rust/target/release/` |
| `riftbound/engine/` | données du moteur (`results*.json`, `empreinte.json`, `pool.txt`, `banc/`, `texel/`) et guides de modélisation `cardsets/GUIDE.md` ; lire `engine/README.md` (le moteur Python est supprimé, dernier état : étiquette git `moteur-python-final`) |
| `riftbound/gameplans/` | plans de jeu (Akali Gorica, LeBlanc Hook tempo) et notes de vidéos |
| `riftbound/manager/` | agent manager : sessions de simulation toutes les 6 h (`PROTOCOLE.md`, `learnings.md`, `sessions/`) |
| `riftbound/replays/` | images de la table (`img/`) et mesures de replays humains (`riftatlas/`) ; lecteur et parties supprimés le 2026-12-29 |
| `riftbound/web/shared/` | modules JS de la table (inlinés par `train/build.sh`) |
| `riftbound/train/` | table d'entraînement (navigateur, moteur Rust en WebAssembly), éditeur de deck, parties de l'utilisateur, analyses |
| `riftbound/relais/` | relais WebSocket des duels (Node, paquet `ws`), ses tests et son image Docker |
| `riftbound/puzzles/` | puzzles Akali vs Yi : `puzzles.json` (positions du bac à sable, solutions et pièges rejoués par `rust/tests/puzzles.rs`), page `puzzles.html` (sans entrée de menu depuis le 2026-12-28) |
| `riftbound/retex/` | retex écrits |
| `docs/` | `wiki/` (ce wiki), `memoire/`, `vault/`, `REPRISE.md`, `MISSIONS.md` |
| `.claude/`, `scripts/`, `.github/` | rôles des agents, outils de contrôle, CI |

Commandes (le moteur est en Rust : `cd rust && cargo build --release` ; seuls `scripts/wiki_lint.py`, `riftbound/decks/*.py`, `riftbound/cards/*.py`, `riftbound/tools/` et les scripts Playwright de `riftbound/train/` restent en Python). Les outils lisent et écrivent leurs fichiers (`results*.json`, `empreinte.json`) à côté : les lancer depuis `riftbound/engine` :
```bash
cd rust && cargo test --release          # toute la suite, dont 300 parties identiques à la référence Python (tests/golden.rs)
cd ../riftbound/engine
../../rust/target/release/empreinte      # décisions de l'IA à graines fixes = empreinte.json (--maj si le jeu change exprès)
../../rust/target/release/fuzz_cards 200 --module fury  # parties aléatoires avec un paquet (0 exception attendu)
../../rust/target/release/t_rand 40      # 40 parties avec des decks légaux au hasard
python3 ../decks/check_raw.py ../decks/raw/<fichier>.txt   # valide un deck brut avec le moteur (outil check_decks) ; collecte riftatlas : ../decks/riftatlas/README.md
../../rust/target/release/sprt <graine0> <A> <B>   # test séquentiel (en-tête de rust/src/bin/*.rs pour les options)
cd ../train && bash build.sh   # table dans train/build/ (moteur Rust en WebAssembly : cargo + cible wasm32-unknown-unknown)
```
Image Docker de la table (2026-12-28) : `Dockerfile` à la racine (WebAssembly et page construits par `build.sh`, servis par
static-web-server sur `gcr.io/distroless/static-debian13`, utilisateur 65532, port 8080, en-têtes dans `docker/sws.toml`).
La CI `.github/workflows/docker.yml` la construit à chaque push, l'analyse avec Trivy (CRITICAL et HIGH corrigeables : échec)
et la publie sur `ghcr.io/geksmode/riftbound-lab` depuis `main` (`latest`, `sha-<commit>`) et depuis un tag de version (`X.Y.Z`, `X.Y` ; [release](release.md)), seulement si `ci.yml` est verte sur ce commit (`docker/ci_verte.sh`, qui l'attend). Le relais des duels et le serveur de [comptes](comptes.md) ont leur image, dans le même paquet
(`relais`, `relais-X.Y.Z`, `comptes`, `comptes-X.Y.Z`) ; `docker-compose.yml` lance les trois ([notice](../../../docker/DEPLOIEMENT.md)). Dépendances suivies par
Renovate (`renovate.json`, validé par `.github/workflows/renovate.yml`).
`hd/` et `alt/` restent dans l'image (qualité en jeu, demande de l'utilisateur, 2026-12-29).
```bash
docker build --build-arg RB_COMMIT=$(git rev-parse --short=12 HEAD) -t riftbound-table .
docker run --rm -p 8090:8080 riftbound-table   # http://localhost:8090/
```
Binaires disponibles : `rust/src/bin/` (`exp`, `exp_search`, `sprt`, `compare`, `banc`, `banc_cout`, `banc_deck`, `banc_humain`, `texel_gen`, `texel_fit`, `run_session`, `train_games`, `add_replays`...) ; options en tête de chaque `rust/src/bin/*.rs` et `rust/src/outils/*.rs`.

Après une modification du moteur : `cargo test --release`, `fuzz_cards` sur les paquets touchés, 30 parties `t_rand`, puis la
table dans un navigateur (robot Playwright `train/dk2.py`) avant de publier. Jamais d'ordre de `set`/`HashMap` qui compte
(trier) : même graine = même partie. Chemins relatifs à `riftbound/`.
