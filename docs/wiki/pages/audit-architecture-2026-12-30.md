---
titre: Audit d'architecture du 30 décembre
resume: ce qui a changé depuis la refonte du 18 décembre (25841c3 → 0b13f41), six défauts d'architecture prouvés ou lus dans le code, tous corrigés depuis, et ce qui reste
maj: 2026-12-30
sources: git diff 25841c3 0b13f41, rust/build.rs, rust/src/ai/, rust/src/autojeu/, riftbound/train/build.sh, .github/workflows/, essais du jour (copie jetable du dépôt)
---
Demande de l'utilisateur : « fais un audit review technique de l'architecture, dig ce qui a changé ». L'audit n'a
modifié aucun code ; **les six ont été corrigés ensuite, à sa demande** (en bas de page). Porte `moteur` verte sur `0b13f41` (195 tests, fuzz, hasard) ; robots non relancés ici (CI verte sur ce commit).

## Ce qui a changé (134 commits hors fusions)
| Zone (lignes) | 18 déc. | 30 déc. |
|---|---|---|
| `rust/src/cardsets/` | 35 403 | 35 600 |
| `rust/src/ai/` | 2 284 | 4 380 |
| `rust/src/autojeu/` | 0 | 2 028 |
| `rust/src/train/` | 3 562 | 5 335 |
| `rust/tests/` | 1 071 | 6 693 |
| `riftbound/train/src.html` | 5 533 | 8 274 |
| robots `verif_*.mjs` | 45 | 67 |
| `riftbound.wasm` (compressé `gzip -9`) | 12,2 Mo (2,1) | 21,3 Mo (9,8) |

## Ce qui tient
- Le moteur (`game*.rs`, `actions.rs`, cartes) n'importe toujours ni `ai`, ni `autojeu`, ni `train`.
- Aucun nom global défini deux fois parmi les 992 de la page et de ses modules.
- Niveau 8 : à la lecture, toute simulation part d'un monde tiré au hasard (`determinize`). `react_margin` sur la vraie partie ne
  sert qu'avec `react_utile`, éteint. La ligne d'`autojeu.md` sur la « vraie main » vaut pour le glouton, pas pour lui.

## Défauts, du plus grave au moins grave
1. **La version du moteur ignore les cartes, les decks et les réseaux (prouvé).** `build.rs` et `engine_id.sh` ne lisent que `rust/src`.
   Essai : +1 énergie à 550 unités de `cards_unique.csv` et `v5282.bin` remplacé : version identique (`4200f95c75-rust`), parties
   différentes, et `compare --pool` regroupe les deux (code 0). La règle 2 n'est donc pas garantie. Même angle mort pour la porte de
   push (`CODE` dans `porte_etat.mjs` : ni ces fichiers, ni `rust/build.rs`). Aucun chiffre faussé trouvé dans l'historique.
2. **Un réglage d'IA mal écrit est accepté (prouvé).** `niv6@h_mnace=50` joue sans erreur : 50,0 % ± 0,000, l'IA contre elle-même.
   `Cfg` est une liste de textes, 56 clés, dont 15 allumées par aucun niveau de la table.
3. **Le téléchargement du moteur a été multiplié par 4,7.** Deux réseaux de 4 Mo sont dans le WebAssembly, même pour jouer au
   niveau 1. Son adresse contient le commit : chaque publication le fait retélécharger, alors que 63 des 108 mises à jour de main ne
   touchent pas le moteur. 1,5 Mo de noms de fonctions (section `name`) y restent.
4. **L'image Docker part sans attendre les tests.** `docker.yml` ne dépend pas de `ci.yml`. Vu : `ba0f531` publié alors que sa CI a
   été annulée. Pages, lui, attend les tests.
5. **`ai` et `autojeu` dépendent l'un de l'autre.** `ai/juge.rs` et `ai/parade.rs` (revue) importent `autojeu`, qui importe `ai` et
   `outils`. Le schéma d'[architecture](architecture.md) n'a pas `autojeu`, et sa règle n'est qu'un `grep` à lancer à la main.
6. **Dette qui monte.** `src.html` : 440 fonctions et 61 variables modifiables dans un seul espace global ; les modules sortis (`revue`,
   `histoire`, `film`, `duo`) s'appellent en cercle. Vieilles parties : exceptions par date dans `game.rs`, `calm.rs`, `targets.rs`,
   `revoir.rs`, `agents.rs`. `golden.rs` annonce « 312 parties identiques à Python » : 164 ont été refigées avec le moteur Rust.

## Corrigé les 30 et 31 décembre
- **Version du moteur** : `rust/donnees.txt` liste les données compilées dans le moteur (cartes, decks, deux réseaux) ; `build.rs`,
  `engine_id.sh` et la porte de push (`CODE`) la lisent. `tests/version_moteur.rs` échoue si un fichier inclus y manque. Les chiffres
  d'avant ne se regroupent plus avec ceux d'après, alors que le jeu n'a pas changé.
- **Réglages** : `ai::REGLAGES` liste les 56 clés ; `Cfg::set` refuse les autres, et `exp_search`, `sprt` et `autojeu duel` vérifient les
  deux joueurs avant la première partie. `tests/reglages.rs` compare la liste aux clés lues par le code. Des réglages supprimés
  (`ask_sim`, `spell_pre`, `pol`) étaient eux aussi acceptés sans effet.
- **Docker** : `docker/ci_verte.sh` attend une CI verte sur le même commit avant de publier. Essayé sur de vrais commits (`0b13f41`
  accepté, `ba0f531` refusé) ; pas encore vu dans une vraie publication depuis main.

- **Poids du moteur** : `riftbound.wasm` passe de 21,3 à 11,9 Mo, **de 9,8 à 2,3 Mo compressés** (2,1 le 18 décembre). Les réseaux sont des
  fichiers à part (`build/reseaux/`, 4 Mo chacun), téléchargés au premier usage : niveau 9, niveau 10, conseil, revue et exercices. Le moteur
  annonce ce qui lui manque avant de commencer un appel (`train::besoin`, `tests/reseaux.rs`), le worker le télécharge. Moteur et réseaux
  restent dans le navigateur tant que leur contenu ne change pas (`sw.js`, cache `moteur`). Fonctions sans leurs noms (`rust/.cargo/config.toml`).
  Robot `verif_reseaux`, qui a trouvé en CI un défaut des connexions lentes : `sw.js` demandait le moteur pendant que la page le téléchargeait, et son
  installation échouait (20 fois sur 20) ; la page ne l'inscrit plus qu'une fois le moteur chargé. **Contrepartie** : hors ligne, les niveaux 9 et 10 et le conseil ne marchent que s'ils ont déjà servi une fois.

- **Couches** : déplacements purs, l'IA joue pareil. `juge` et `parade` ont leur module `juge/`, au-dessus de `ai` et `autojeu` ; l'apprentissage
  (`ppo`, `imite`) est un outil ; `md5` est à la base ; la boucle de partie est dans `agents.rs`. Trois autres dépendances à l'envers sont parties au
  passage (`ai`, `autojeu` et `train` vers `outils`). `tests/couches.rs` remplace le `grep` : il trouve 7 fautes dans la version d'avant, aucune ici.

- **Dette** : `src.html` passe de 8 282 à 129 lignes. Le reste est dans 52 morceaux, `riftbound/train/page/` (450 lignes au plus chacun), et la page
  construite est identique octet pour octet. `page.py` refuse un morceau oublié, trop long, ou un nom défini deux fois. Vieilles parties : chaque partie
  neuve porte le numéro des règles, et les exceptions (`rust/src/train/anciennes.rs`) ne servent plus qu'à celles d'avant. La porte dit « parties de
  référence » et non « Python ». **Reste** : un seul espace de noms pour tous les morceaux (les robots s'en servent) ; pas de modules JavaScript.

## Pas vérifié
Temps de chargement réel sur un téléphone, compression faite par GitHub Pages, vitesses du 30 décembre (reprises d'`architecture.md`).
