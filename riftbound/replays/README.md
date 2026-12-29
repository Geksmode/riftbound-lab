# Replays

- `img/` : images de cartes chargées par la table (`img/index.json`, copié par `../train/build.sh`). Ne pas supprimer.
- `riftatlas/` : mesures sur des replays humains (voir `docs/wiki/pages/jeu-humain.md`).

L'ancien lecteur (`viewer.html`) et ses parties (`games/`) ont été supprimés le 2026-12-29 ; dernier état : commit
`5c0ff2c`. Les outils `add_replays`, `batch_replays` et `curate_replays` (`rust/src/outils/replays.rs`) restent et
recréent `games/` au besoin.
