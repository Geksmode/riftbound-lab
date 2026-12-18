---
titre: Architecture du dépôt (actuelle et cible)
resume: couches du code, couplages à casser, points chauds mesurés et plan de refonte par étapes sûres
maj: 2026-12-18
sources: audit en 6 agents du 2026-12-18 (cœur, IA, cartes, front, dépôt, profil callgrind), rust/src/, riftbound/train/
---
## Carte actuelle (2026-12-18)
```mermaid
flowchart TB
  subgraph Donnees[Données]
    CSV[cards/cards_unique.csv] --> SPEC[spec.rs]
    DK[decks/*.json]
  end
  subgraph Moteur[Moteur rust/src]
    SPEC --> GAME[game.rs + game_board/costs/events/turn]
    CARDS[cards.rs registre + cards_helpers] --> GAME
    SETS[cardsets/* 37k lignes] --> CARDS
    GAME <--> ACT[actions.rs]
  end
  GAME -. crochets tg/rec/probe .-> TRAIN[train.rs 3,5k lignes]
  GAME -. AskLog, compteurs .-> AI[ai.rs + plans + vod]
  AI --> GAME
  TRAIN --> WASM[wasm.rs] --> WORKER[engine.worker.js] --> PAGE[train/src.html 5,5k lignes]
  AI --> OUT[outils/* + bin/* : exp_search, sprt, banc...]
  PUZ[puzzles/engine.js : 2e moteur JS] -.->|non relié| PAGE
```
Défauts vérifiés : le cœur (`game.rs:564-577`, `game_events.rs:184`, `game_costs.rs:78`) appelle la table, l'enregistreur de
replays et l'IA (cycles `game ↔ train`, `game ↔ ai`). `train.rs` mêle 9 rôles. La page de la table est un seul fichier
(CSS + 4 400 lignes de JS global). `puzzles/engine.js` est un second moteur que `golden.rs` ne couvre pas.

## Architecture cible
```mermaid
flowchart TB
  BASE[base : pyrandom, json, value, regex, lang, spec, nommap, pyfmt] --> MOT
  MOT[moteur : state, board, costs, events, turn, actions, cards, cardsets] -->|trait Observateur| OBS[observateurs : table, enregistreur, sonde]
  MOT --> IA[ia/ : reglages, eval, heur, politique, recherche, niveaux]
  IA --> OUTILS[outils/commun : cli, stats, partie, sortie] --> BINS[bin/*]
  MOT --> TABLE[table/ : api wasm, agents, decks, vue, replay, bac]
  TABLE --> WEB[web/shared : dom, cartes, client moteur] --> APPS[table, replays, puzzles sur le wasm]
```
Règle : une couche n'appelle que celles au-dessus d'elle (le moteur ne connaît ni la table ni l'IA).

## Fait le 2026-12-18 (sorties identiques, tests verts)
- `nommap.rs` : index FNV pour `spec()`, `impl_of()`, `ugear_spec()` et `NomSet` pour les ensembles du registre (aura,
  adders, hooks). Aucune itération exposée, donc l'ordre de hachage ne peut pas changer une partie.
- `aura_sources` : une recherche par objet au lieu de deux, sans `Vec` de légendes (`providers` aussi). Mesure (4 cœurs, n = 3, moyenne ± écart-type) :

| Charge | Avant | Après | Gain |
|---|---|---|---|
| `exp_search 30 1000 old sh defaut 1` | 70,1 ± 0,9 s | 50,5 ± 1,5 s | −28 % |
| `empreinte` | 5,70 ± 0,09 s | 3,65 ± 0,02 s | −36 % |
| `t_rand 40` | 10,5 ± 0,3 s | 7,1 ± 0,1 s | −32 % |
| instructions (callgrind, 1 paire) | 21,0 G | 13,4 G (1re étape) | −36 % |

  Sorties `exp_search`/`empreinte` identiques, tests (`RB_GOLDEN_IA=1`) verts ; `engine_md5` change : `compare` refuse de regrouper avec avant.
- Table : `train/inter.js` (copie périmée, jamais chargée) et la liste Pyodide `PY` de `src.html` retirés.

## Plan, par étapes (chacune : golden + empreinte identiques, puis `scripts/verifier.sh`)
| # | Étape | Gain | Risque |
|---|---|---|---|
| 1 | `CardId` entier sur `Obj` (résolu une fois, invalidé par `copy`) : supprime les recherches restantes (≈ 15 % du profil) | vitesse | moyen |
| 2 | Allocations : `aura_sources`/`providers` en itérateur, `effects.clone()` (14 sites) filtré par `kind`, `Map::gr` sans copie | vitesse (≈ 25 % malloc/free) | faible |
| 3 | `clone_game` champ par champ, sans copier `lines`/`tg`/`rec` (`game_turn.rs:907`) | table, replays | nul |
| 4 | Trait `Observateur` à la place de `tg`/`rec`/`probe` dans `Game` ; `AskLog` et compteurs déplacés dans le moteur | casse les cycles | faible |
| 5 | `train.rs` → `table/*`, `ai.rs` → `ia/*` (déplacements purs), `cards_helpers.rs` → `costs/targets/tokens/keywords` | lisibilité | très faible |
| 6 | `outils/commun` : 8 boucles de partie, 6 `mean_se`, 2 Wilson, 2 `rdeck`, 7 conventions de fils | maintenance | nul (sorties comparées) |
| 7 | `cardsets/common.rs` : `combinations` ×8, `kw/kwm` ×5, `preds` ×3, `reg/imp` ×5, champ `module` unifié | maintenance | faible si ordre gardé |
| 8 | Garde-fou « empreinte niveau 8 » (vod, react_utile, turn_w=6 ne sont couverts par rien) **avant** de toucher l'IA | sûreté | nul |
| 9 | Front : `web/shared` (`$`, `esc`, rendu des cartes ×3), CSS externe, `i18n.js` à la demande (−116 Ko), minification | chargement | faible à moyen |
| 10 | Puzzles sur le wasm (fin du second moteur JS) ; `RecAgent` aligné sur `decide_search` | justesse | moyen |
| 11 | CI : cache cargo et wasm compilé une fois pour les 4 jobs robots ; `empreinte`/`fuzz`/`t_rand` en parallèle | minutes de CI | faible |
| 12 | Profil `lto=fat, codegen-units=1` réservé aux longues simulations : −6 % ± 2 sur `exp_search`, compilation ×3 | vitesse | nul |

À ne pas faire : `panic=abort` (`outils/pool.rs:49` utilise `catch_unwind`) ; réutiliser l'état de `value` dans
`advance` (`ai.rs:1701-1719`, les compteurs d'uid partagés changent les parties) ; renommer `riftbound/` (chemins cités partout).

## À décider par l'utilisateur
Supprimer `riftbound/sim/` (périmé, sans dépendance), les scripts ponctuels `train/dnd*.py`, `dk1.py`, `askt.py`, `tr.py`,
`rust/tests/gen_*.py` et `rust/diff/*.py` (moteur Python supprimé), et les réglages d'IA rejetés (`ask_sim`, `spell_pre`).
Les quatre `core_rules*.txt` ne sont pas des doublons (contenus différents) : à garder.
