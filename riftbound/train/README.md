# Table d'entraînement « Riftbound Observatory »

La table jouable dans le navigateur : parties contre l'IA, duels entre amis, tournoi, tutoriel, replays, éditeur de deck.
Le vrai moteur (Rust) tourne dans la page, compilé en WebAssembly. Artefact claude.ai actuel :
https://claude.ai/artifact/5FfNwvwKnVbFY4dbQbxjwR (voir `../../docs/wiki/pages/publication.md`).

## Où est le code
- Page : `src.html` (squelette) et ses morceaux `page/*.js` et `page/*.css`, contrôlés par `page.py` ; plus les CSS et JS que `build.sh` y insère (`client.js`, `parties.js`, `revue.js`, `histoire.js`,
  `film.js`, `duo.js`, effets `fx.js` et `fx/`, parties communes `../web/shared/`). Anglais : `i18n.js`.
- Moteur dans la page : `engine.worker.js` charge `riftbound.wasm`, puis les réseaux de l'IA (`build/reseaux/*.bin`) à leur premier usage. Fonctions appelées par la page : `call` dans
  `../../rust/src/train/mod.rs` ; entrée WebAssembly : `../../rust/src/wasm.rs`.
- Robots navigateur (Playwright) : `verif_*.mjs`.

## Construire et essayer (depuis ce dossier)
Prérequis : cargo avec la cible `wasm32-unknown-unknown`, Python 3, npm.

    bash build.sh                                               # -> build/train.html et ses fichiers
    python3 ../../scripts/serveur_statique.py 8771 build        # puis http://localhost:8771/train.html
    npm install --no-save playwright@1.63.0                     # une fois, pour les robots
    (cd ../relais && npm ci)                                    # une fois, pour verif_duel
    node verif_mobile.mjs /tmp/captures 8771                    # un robot, serveur lancé

Avant de pousser une branche : `../../scripts/verifier.sh cible` (détail : `../../docs/wiki/pages/porte.md`).

## CI et GitHub Pages
`.github/workflows/ci.yml` : tests du moteur (`verifier.sh moteur`), construction de la table, puis robots sur 4 machines.
Sur `main`, si tout passe, `build/` est publié sur GitHub Pages (réglage une fois : Settings > Pages > Source =
« GitHub Actions »). Hors claude.ai la page n'a pas de base : les parties sont gardées dans le navigateur.
