# Puzzles Akali contre Master Yi

Depuis le 2026-12-18, les puzzles se jouent **sur le moteur de la table** (Rust compilé en WebAssembly) : chaque puzzle
est une position du bac à sable (`train::bac_new`) ouverte par un lien `train.html#pos=…` (exercice : la place
d'Akali est jugée sur son premier coup, Yi est joué par l'IA niveau 6). L'ancien mini-moteur JS (`engine.js`, recopié
du moteur Python, sans test) et ses pages (`ui.html`, `plateau-yi.html`, `table.html`, `build*.py`, `test.js`,
`trace*.js`) sont supprimés ; dernier état dans l'historique git (commit parent de la suppression).

- `puzzles.json` : les puzzles (énoncé, objectif, solution, leçon, écart avec l'ancien plateau), la position du bac à
  sable (`position`, même format que `bac_new`) et la place jugée (`z`). `verif` : lignes jouées par les deux camps
  (solution et pièges, `attendu`) ; `contre_ia` : la ligne d'Akali contre l'IA de la table.
- `puzzles.html` : la liste ; `riftbound/train/build.sh` y injecte `puzzles.json` et l'écrit dans `build/puzzles.html`
  (plus d'entrée dans le menu de la table depuis le 2026-12-28 : la page s'ouvre par son adresse).
- Vérification : `cd rust && cargo test --release --test puzzles` (chaque position se pose, chaque solution atteint
  l'objectif, chaque piège échoue, la ligne contre l'IA tient ; `RB_PZ_TRACE=1` imprime chaque décision). Robot :
  `riftbound/train/verif_puzzles.mjs` (porte, partie 2).

Ajouter un puzzle : une entrée dans `puzzles.json` (cartes modélisées seulement, unités posées prêtes, pas de carte
cachée ni d'état Empowered : limites du bac à sable), puis ses lignes `verif` ; le test doit passer.
