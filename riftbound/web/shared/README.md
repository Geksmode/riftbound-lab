# Modules partagés du front

`dom.js` (`$`, `esc`, `store`) et `cards.js` (`DOMC`, `RUNE`, `GLYPH`). Inlinés par `riftbound/train/build.sh` :
dans `train/src.html` aux marqueurs `/*SHARED_DOM_JS*/` et `/*SHARED_CARDS_JS*/`, dans `replays/viewer.html` à la place des
balises `<script src="../web/shared/….js"></script>` (qui font aussi marcher le lecteur ouvert depuis les sources).
