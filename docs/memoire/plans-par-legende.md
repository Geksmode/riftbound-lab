---
name: plans-par-legende
description: 2026-12-06 : plans des légendes méta, deux jeux de fiches (listes de tournoi = dans la table ; guides lus = codés, pas branchés), gain réel proche de 1 point (51,1 % ± 0,6 sur 1 600 paires) ; 2026-10-11 : un plan de jeu sourcé pour chacune des 49 légendes des decks par défaut (engine/plans_legendes.py, fiches gameplans/legendes.md), hypothèses non mesurées, activées seulement par « @plan=leg » dans exp_search
metadata:
  type: project
---
> Note 2026-11-24 : le moteur Python est supprimé (étiquette git `moteur-python-final`) ; les fichiers `.py` cités ci-dessous sont le moteur d'alors. Équivalents Rust : `rust/src/` (`ai.rs`, `plans*.rs`, `train.rs`, `replay.rs`...) et binaires `rust/target/release/<nom>` (`exp_search`, `sprt`, `banc`, `texel_gen`, `train_games`...), à lancer depuis `riftbound/engine`. Les chiffres datés restent ceux de la version Python.

Demande de l'utilisateur (2026-10-11) : « chercher chaque gameplan pour chaque légende par défaut ». Il fait les mesures
lui-même, en local (plus rapide).

**Fait :** recherche web le 2026-10-11. Seul riftbound.gg était lisible avec WebFetch (mobalytics, riftmana, tcgplayer,
cardsrealm, reddit, metafy, piltoverarchive : refusés par le proxy). 40 légendes ont un guide riftbound.gg (auteur Den) lu en
entier. Pour 3 légendes (Fiora, Garen, Sivir), le guide décrit un autre archétype que le deck par défaut : le plan est déduit
du deck. Pour 6 légendes (Ivern, Poppy, Renekton, Shen, Vi, Zed), on n'a que des résumés de recherche et des listes. Les guides
donnent surtout les cartes clés (en codes, traduits avec `cards_unique.csv`) et rarement le mulligan.

**Code :** `engine/plans_legendes.py`, table `LEG` (axe conquérant / tenant, style, `garde` pour le mulligan, `cles` valorisées
en jeu, source, date). `LegendPlan` agit sur le mulligan et `shape`. Les poids sont choisis sans mesure (`RB_LEG_*`). Akali et
LeBlanc gardent Gorica et Hook tempo. Rien n'est branché dans `train.rs` ni dans la table.
Mesure : `exp_search 80 <graines neuves> "sh@plan=leg" sh defaut`, puis une confirmation sur d'autres graines neuves.
Tests : `cargo test`. Les fiches `gameplans/legendes.md` sont générées par le moteur (`rust/src/plans_legendes.rs`).

**À ne pas oublier :** aucune partie de ce plan n'est mesurée. Le choix de battlefield (`Plan.battlefield`) n'est pas codé : en
mode defaut, le battlefield est tiré au hasard. 18 decks par défaut sur 49 ont encore une carte ou un battlefield banni depuis (Stacked Deck, Ekko, Recurrent, The Arena's Greatest,
Aspirant's Climb), signalés par `train._banned`. Les plans suivent ces listes telles quelles.
**Radiance (2026-11-06)** : les 9 légendes de Radiance ont maintenant un deck par défaut mais **pas de plan** (`SANS_PLAN`,
plan générique). Avec `@plan=leg` en mode defaut, ces decks jouent donc sans plan des deux côtés. Plans à chercher.
**Méta d'après ban (2026-12-06)** : demande de l'utilisateur (« trouve les decks méta des derniers tournois, leurs plans, que
l'IA les apprenne, pour me préparer au Showdown de Châteauroux », 16-17 janvier 2027 d'après la recherche web, non lu).
- Méta : 1 177 listes de 5 tournois d'après ban lues sur riftatlas.com (Budapest 545 joueurs, Manille 512) ; note
  `docs/vault/Méta après ban (décembre 2026).md`. `plans_legendes::META` = 16 légendes (13 à 2,5 % ou plus, Yi Bladesman,
  Ornn, Akali).
- Fiches refaites pour 14 légendes (`maj: "2026-12-06"`, `conf: "listes"`) : `garde` et `cles` tirés des cartes présentes
  dans la majorité des listes et du texte des cartes ; Evelynn, Mordekaiser, Orianna, Riven sortent de `SANS_PLAN`.
  Aucun guide lu ce jour-là (riftbound.gg bloqué, résumés de recherche seulement) : pas de mulligan ni de plan tour par
  tour sourcé. Akali et LeBlanc gardent Gorica et Hook tempo, écrits pour des listes d'avant ban (Baited Hook bannie).
- Mesure (règle 9), mode `meta` (deux decks tirés parmi les 16, `exp_search::meta_defaults`) :
  `sprt 12100000 "sh@plan=leg" sh meta` → garde, 52,9 % ± 1,1 (504 paires) ; confirmation sur graines neuves
  `sprt 12200000 ...` → garde, 53,0 % ± 1,1 (448 paires) ; 0 erreur. Les deux tests ne se regroupent pas en un chiffre
  plus serré sans `compare`.
- Branché : `train::plan_for` donne `LegendPlan` aux légendes de `META` (hors Akali et LeBlanc). **Ce que la mesure ne dit
  pas** : quel plan apporte le gain (les 16 sont testés ensemble, Gorica et Hook tempo compris), ni le gain aux niveaux
  de la table autres que la recherche `sh` par défaut, ni contre un humain. Le plan agit sur le mulligan et l'évaluation
  (conquérir ou tenir, cartes clés) : il ne joue pas des séquences apprises.
- À refaire quand de nouveaux tournois sortent (Mexico 2026-12-19) et avant Châteauroux : `riftbound/decks/README.md`.

**Guides (2026-12-06, seconde demande : « trouver des guides pour chaque deck méta et implémenter leur plan »)**
- Lus en entier avec `curl` (WebFetch les refusait) : 16 guides riftbound.gg de Den (13 mis à jour après le ban, Akali et
  LeBlanc compris ; Kai'Sa du 2026-11-09 ; Lillia de juillet ; Mordekaiser = théorie d'octobre autour de Baited Hook,
  inutilisable), 15 guides shonentcg (sections « how to pilot », plusieurs d'avant ban), rapport de méta riftbound.gg du
  2026-12-02. Textes : `riftbound/gameplans/guides_2026-12-06/`.
- Code : `LEG_TABLE` porte pour 15 légendes une fiche `conf: "guide"` (axe, style, `garde`, `cles`, note sourcée) et un
  mulligan des guides (main gardée si elle a une unité à 2 ou moins ou une carte `garde`, sinon les deux cartes les plus
  chères renvoyées ; `RB_LEG_MULL=0` le coupe). Akali et LeBlanc : fiche du guide pour une liste d'après ban, plan
  existant pour une liste avec Stellacorn Herder ou Baited Hook. `plan_for` = guides (« @plan=leg ») ; `plan_mesure` =
  fiches des listes + plans existants (« @plan=leg1 »), **ce que la table utilise**.
- Mesures, mode `meta`, graines neuves à chaque fois :

| Comparaison | Résultat |
|---|---|
| guides complets (mulligan + bonus runes pour Nasus + bonus cartes cachées) contre listes, sprt gain | rejette, 50,1 % ± 0,7 (944 paires, 12300000) |
| idem, sprt de non-infériorité (48,5 / 50) | **rejette, 47,1 % ± 1,0** (472 paires, 12400000) |
| coup d'œil 400 paires (12500000, mêmes graines, non regroupables) : fiches seules / + mulligan / + bonus | 49,4 % ± 1,0 / 52,1 % ± 1,2 / 49,4 % ± 1,0 |
| guides + mulligan (sans les bonus) contre listes, sprt gain | rejette, 50,4 % ± 0,6 (1 264 paires, 12600000) |
| guides + mulligan contre IA sans plan, sprt gain | on ne sait pas, 50,9 % ± 0,6 (1 600 paires, 12700000) |
| **listes (table) contre IA sans plan, taille fixe** | **51,1 % ± 0,6 (1 600 paires, 12900000), z = 1,84 : on ne sait pas** |

- Décisions : bonus « runes » et « cartes cachées » retirés du code (aucun effet visible, version rejetée une fois).
  Plans des guides non branchés (règle 9 non remplie). Table inchangée.
- **Retex** : les deux sprt « garde » (52,9 % et 53,0 %) surestimaient le gain des plans de la table ; un test séquentiel
  s'arrête sur un point haut. Le contrôle à taille fixe (51,1 % ± 0,6) est le chiffre à citer. Voir [[ia-sprt]].
- Limite de fond : un `Plan` de ce module n'agit que sur le mulligan et un bonus d'évaluation. Les consignes des guides
  qui sont des enchaînements (Riven : unités en base jusqu'à 7 runes puis Astral Heron ; Vex : cacher une carte chaque
  tour ; Kai'Sa : légende gardée prête au tour adverse ; Yi : Grove of the God-Willow en commençant, Vilemaw's Lair
  sinon) ne sont pas codées. Piste : `prior` et `battlefield` du trait `Plan`, une consigne à la fois, mesurée seule.

Related: [[riftbound-gameplans]], [[ia-tests-decks-varies]], [[riftbound-search-ai]].
