---
titre: Architecture du dépôt
resume: couches du code et leur règle (vérifiée par un test), refonte du 2026-12-18 (fait, mesuré, restant), où ranger un nouveau code
maj: 2026-12-30
sources: audit en 6 agents et refonte du 2026-12-18 (cœur, IA, cartes, front, dépôt, profil callgrind), rust/src/, riftbound/train/
---
## Couches (2026-12-18, complétées le 2026-12-30)
```mermaid
flowchart TB
  BASE[base : pyrandom, json, regex, lang, spec, nommap, md5] --> MOT
  MOT[moteur : value, game + game_board/costs/events/turn, actions, cards, cards_helpers/, cardsets/, observateurs] --> APP
  APP[appuis : agents boucle de partie, replay, probe, decks, match_] --> IA
  IA[IA de recherche, niveaux 1 à 8 : ai/, plans, vod] --> AJ[joueur appris, niveaux 9 et 10 : autojeu/ réseau, vue, chercheur]
  AJ --> JUGE[juge/ : note un tour pour la revue et le conseil, « jouer autour »]
  JUGE --> TABLE[table : train/, train_dbg, wasm.rs] --> WORKER[engine.worker.js] --> WEB[web/shared → train/src.html, puzzles.html]
  TABLE --> OUTILS[outils/ : mesures, ppo et imite apprentissage, commun/ ; replay_rec, trace] --> BINS[bin/*]
```
**Règle** : une couche n'appelle que celles au-dessus d'elle dans ce schéma. `rust/tests/couches.rs` le vérifie pour chaque module, sans exception ;
un module neuf doit y être rangé. La table, l'enregistreur et la sonde donnent leurs crochets au moteur (`observateurs::enregistrer_*`) avant de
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

## Fait le 2026-12-30 (mêmes coups, deux fois plus vite)
Départ : une décision du niveau 8 à 6,2 s (spec-8-30, tour 7), 605 suites notées dans 8 mondes. Le faisceau prend ≈ 80 % du temps, le
bloc `rep` ≈ 20 % (mesuré après coup). Aucune borne ajoutée. Preuve : 15 224 réponses de la table (50 parties entières du
niveau 8) identiques octet pour octet, empreintes identiques.
- **Nom d'un objet = sa fiche** (`cards::Nom`, `cards::fiche`) : Impl, Spec, aura et crochets (un bit par champ) sans recherche par nom.
  Jamais périmée : écrire `name` change la fiche ; un objet qui copie (`copy`, `copy_src`) repasse par `cname`.
- **Objets et items partagés entre une partie et ses copies** (`Vec<Arc<Obj>>`, `Vec<Arc<Item>>`) jusqu'à la première écriture
  (`o_mut`, `it_mut`). N'écrire que si la valeur change.
- **Réactions simulées** : combat déjà gagné, on passe avant de lister les cartes ; la liste s'arrête à `REACT_CANDS`.
- **Divers** : clés de `map!` statiques, `emit` ne recopie plus `info` pour chaque carte, un seul calcul de paiement par coût.

| 3 passes en alternance, temps CPU | Avant | Après |
|---|---|---|
| la décision de départ, en natif | 4,51 ± 0,60 s | 2,39 ± 0,22 s |
| la même, moteur WebAssembly dans node (pas dans un navigateur) | 5,92 ± 0,18 s | 2,53 ± 0,07 s |
| la plus lente de 50 parties (spec-8-32, pas 166) | 6,61 ± 0,95 s | 2,53 ± 0,55 s |
| 48 décisions de 8 parties, somme | 76,3 s | 31,2 s |

## Restant (non fait, avec la raison)
- **Allocations** : `Req` (`BTreeSet<String>`) en bits, `Rune.domain` sans `String` (≈ 3 %, touche 6 fichiers de cartes).
- **Front** : rendu des cartes commun à la table et au lecteur (HTML différent aujourd'hui), plateau rendu par
  différence au lieu de `innerHTML` complet, JS minifié.
- Helpers de cartes à effet de jeu (`sorted_by`, `gold`, `qt`, `trig`, `draw1`) : à fusionner un par un, avec preuve.

À ne pas faire : `panic=abort` (`outils/pool.rs` utilise `catch_unwind`) ; réutiliser l'état de `value` dans
`advance` de la recherche (compteurs d'uid partagés : les parties changeraient) ; renommer `riftbound/`.
