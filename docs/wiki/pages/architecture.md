---
titre: Architecture du dépôt
resume: couches du code et leur règle, refonte du 2026-12-18 (fait, mesuré, restant), où ranger un nouveau code
maj: 2026-12-18
sources: audit en 6 agents et refonte du 2026-12-18 (cœur, IA, cartes, front, dépôt, profil callgrind), rust/src/, riftbound/train/
---
## Couches (2026-12-18)
```mermaid
flowchart TB
  BASE[base : pyrandom, json, value, regex, lang, spec, nommap] --> MOT
  MOT[moteur : game + game_board/costs/events/turn, actions, cards, cards_helpers/, cardsets/] -->|crochets enregistrés| OBS[observateurs.rs]
  OBS -.-> TABLE & REC[replay_rec] & SONDE[probe]
  MOT --> IA[ai/ : mod réglages, eval, heur, recherche, niveaux, politique, juge ; plans, vod]
  IA --> OUTILS[outils/commun : partie, stats, decks, resultats, args] --> BINS[outils/*, bin/*]
  MOT --> TABLE[train/ : agents, paquets, etat, modes, editeur, partie, revoir, revue, libelles, cibles, bac] --> WASM[wasm.rs]
  WASM --> WORKER[engine.worker.js] --> WEB[web/shared → train/src.html, replays/viewer.html, puzzles.html]
```
**Règle** : une couche n'appelle que celles au-dessus d'elle. Le moteur n'importe ni `train`, ni `ai`, ni `replay_rec`,
ni `probe` (contrôle : `grep -n "crate::\(train\|ai\|replay_rec\|probe\)" rust/src/game*.rs rust/src/actions.rs` ne
renvoie rien). La table, l'enregistreur et la sonde lui donnent leurs crochets (`observateurs::enregistrer_*`) avant de
poser `g.tg`, `g.rec` ou d'allumer la sonde : mêmes appels, même ordre. `ai/` et `train/` gardent leurs chemins
`crate::ai::X` et `crate::train::X` (`pub use` dans `mod.rs`). Où ranger : une carte → `cardsets/` (utilitaires purs dans
`cardsets/common.rs`) ; une brique d'outil (boucle de partie, statistiques) → `outils/commun/` ; du JS commun aux pages →
`riftbound/web/shared/` (inliné par `train/build.sh`).

## Fait le 2026-12-18 (même graine = même partie)
- **Vitesse** : `nommap.rs` (index FNV sans itération exposée pour `spec()`, `impl_of()` et les ensembles du registre),
  une recherche par objet dans `aura_sources`, `providers` sans liste de légendes, effets filtrés par type
  (`Game::effects_kind`, 11 boucles), `clone_game` champ par champ (journal, table, enregistreur non copiés).
- **Couches** : `observateurs.rs`, `ai.rs` et `train.rs` découpés (déplacement pur), `cards_helpers/` en 7 fichiers,
  `cardsets/common.rs` (`combinations` ×8, `ctrl`, `turn`, `kw`…), `outils/commun/` (boucle de partie ×7, statistiques).
- **Ménage** : `riftbound/sim/`, `rust/diff/`, générateurs Python du moteur supprimé, scripts d'essai `train/dnd*.py`…,
  `train/inter.js`, réglages d'IA rejetés `ask_sim` et `spell_pre` (et le point de reprise `ck` du moteur), champ mort
  `history`. `puzzles/engine.js` (second moteur JS) remplacé : les 6 puzzles sont des positions du bac à sable jouées
  par le vrai moteur (`rust/tests/puzzles.rs`, robot `verif_puzzles`).
- **Justesse** : les replays enregistrés passent par le vrai `SearchAgent::decide` (anti-boucle, règles VOD, suite du
  tour) au lieu d'une copie ancienne ; une décision sans recherche n'y a plus de scores.
- **Garde-fou** : `rust/tests/empreinte_niveaux.rs`, décisions des niveaux 1, 6, 7, 8 de la table (réglages réels,
  plans), 6 parties figées avant la refonte et identiques après.
- **Front et CI** : `web/shared/` (`$`, `esc`, `store`, constantes des cartes), `i18n.js` chargé seulement en anglais,
  CSS minifié (`train.html` 640 → 519 Ko) ; CI : table construite une fois pour les 4 jobs robots, cache cargo ;
  porte : empreinte, fuzz et hasard en parallèle, robots rééquilibrés ([porte](porte.md)).

| Charge (4 cœurs, n = 3, moyenne ± écart-type) | Avant | Après | Gain |
|---|---|---|---|
| `exp_search 30 1000 old sh defaut 1` | 70,1 ± 0,9 s | 44,0 ± 0,8 s | −37 % |
| `empreinte` | 5,70 ± 0,09 s | 3,39 ± 0,20 s | −41 % |
| `t_rand 40` (sortie dans un ordre variable) | 10,5 ± 0,3 s | 7,8 ± 1,1 s | −26 % |

Sorties d'`exp_search` et d'`empreinte` identiques octet pour octet au départ ; `cargo test --release`
(`RB_GOLDEN_IA=1`) vert. `engine_md5` change : `compare` refuse de regrouper avec les chiffres d'avant.
Profil `simu` (`cargo build --profile simu --bin exp_search`, LTO complet, binaires dans `rust/target/simu/`) pour les
longues simulations : 42,0 ± 0,5 s au lieu de 44,0 ± 0,8 (−4 %, n = 3), mêmes sorties ; compilation ≈ 4 min par binaire.

## Restant (non fait, avec la raison)
- **Identifiant entier des cartes sur `Obj`** : le nom effectif dépend des copies (`copy_name`, `copy`), écrites dans
  ≈ 37 000 lignes de cartes ; un cache sur l'objet pourrait garder un nom périmé. Gain estimé ≈ 10 %. À faire avec un
  champ mis à jour par un seul accesseur d'écriture des copies, puis golden + empreintes.
- **Allocations** (≈ 20 % du profil) : `aura_sources`/`providers` en itérateur (l'appelant a besoin de `&mut Game`),
  `Map::gr` sans copie, clés de `Map` statiques.
- **Front** : rendu des cartes commun à la table et au lecteur (HTML différent aujourd'hui), plateau rendu par
  différence au lieu de `innerHTML` complet, JS minifié.
- Helpers de cartes à effet de jeu (`sorted_by`, `gold`, `qt`, `trig`, `draw1`) : à fusionner un par un, avec preuve.

À ne pas faire : `panic=abort` (`outils/pool.rs` utilise `catch_unwind`) ; réutiliser l'état de `value` dans
`advance` de la recherche (compteurs d'uid partagés : les parties changeraient) ; renommer `riftbound/`.
