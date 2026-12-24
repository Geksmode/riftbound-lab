---
task_id: T-08-r1
from: developpeur
to: relecteur
status: ready
output: T-08-r1.diff (base ag/final/lab, 5 fichiers) ; copie ag/pilotage/lab : src/ai/recherche.rs, src/train/agents.rs, src/train_dbg.rs, tests/surprise.rs, tests/reprise.rs ; binaires sprt et banc_deck recompilés, étiquette f223e652bc-rust. Rien écrit dans le dépôt, aucun commit.
evidence: cargo test --release -j 2 --test surprise --test reprise --test golden --test replique --test selection_suite --test sortie --test empreinte_niveaux --test boucle : 29 passed, 0 failed
  mêmes tests sur le code de T-08 : 4 en échec (2 dans surprise, 2 dans reprise)
  7 essais en retirant ou en défaisant une correction : chacun fait échouer au moins un test
  banc_deck, graines 355000200-355000207 : éteint = base 373890f288 (8 journaux) ; allumé deux fois = identique
  sprt 355000300, 2 paires : démarre, 0 erreur
done_check: pass
open_questions:
  1. (Huy) Le journal des parties enregistrées gagne deux ajouts (suite qui joue une carte, sorts retenus) : d'accord ? Les anciennes parties restent lisibles.
  2. (Huy) Réglage éteint, une partie de niveau 8 reprise après rechargement joue maintenant comme l'originale, ce qui n'était pas toujours le cas. À garder dans ce lot, ou à livrer à part ?
  3. (Lead) `h_replan` a toujours les mêmes défauts : le corriger ou le laisser signalé ?
---
# T-08-r1 : correction de `h_surprise`

**Objectif** : que `h_surprise` voie toute carte jouée par l'adversaire et qu'une partie reprise joue comme l'originale.

## Changements
| Fichier:ligne | Changement | Constat d'origine (T-11) |
|---|---|---|
| `src/ai/recherche.rs:121`, `:585`, `:1092` | La surprise adverse vient du nombre de cartes qu'il a finalisées ce tour (`g.finalized`). `reserve_adverse` est supprimé | Correction 1 |
| `src/ai/recherche.rs:1092` | `opts.len() > 1` retiré : `decide_search` est déjà sorti avec un seul coup, et rien ne filtre les coups « main » avant cette ligne | Mineure 5 |
| `src/ai/recherche.rs:240`, `:249` | `suivre` remet à jour ce qu'on savait en choisissant la suite, et si l'IA a réagi depuis. Rien de plus à enregistrer : si le nombre de tirages a augmenté sur un coup « main », une suite vient d'être choisie | Correction 2 |
| `src/train/agents.rs:223`, `:240` | Une suite prévue qui joue une carte est maintenant enregistrée et relue | Correction 2, cause trouvée en testant |
| `src/train/agents.rs:197`, `:283` | Les sorts retenus par `h_ordre` (allumé au niveau 8) sont enregistrés et relus | Correction 2, cause trouvée en testant |
| `src/train_dbg.rs:231` | Opération `ai_set` : allume un réglage de l'IA de la table, pour le test de reprise | Correction 3 |
| `tests/surprise.rs` | Réécrit : 6 tests, vrai déroulé du tour, aucun champ écrit à la main | Correction 3 |
| `tests/reprise.rs:181`, `:218` | 2 tests de reprise au niveau 8, réglage allumé | Correction 3 |

**La piste `g.played` ne suffisait pas.** Ce compteur est rempli à la résolution : une carte contrée n'y entre jamais. `g.finalized` (`src/actions.rs:1648`) compte la carte dès qu'elle est jouée, de la main ou face cachée, contrée ou non, sans les jetons. C'est la lecture de la règle 419.4.b. L'information est publique : seul le nombre est lu. Cacher une carte n'est pas la jouer (811.1.c.1) et ne compte pas.

## Texte corrigé de T-08-ia.md (correction 4)
- **§ 3** : la version de T-08 ne voyait **pas** toutes les cartes adverses. Elle regardait la baisse de sa réserve, donc ratait celles qui font piocher (Stupefy, Discipline, Consult the Past). C'est vrai seulement depuis T-08-r1.
- **§ 1** : recompté en rejouant les scripts des 96 mêmes parties. L'ancien comptage redonne bien 0,64.

| Divergences par partie | T-08 | Corrigé | Gain du coup neuf, corrigé |
|---|---|---|---|
| L'adversaire a joué une carte | 0,64 | **0,83** | +4,3 ± 1,8 (77 mesurées sur 80) |
| Toutes surprises | 1,56 | 1,59 | +2,7 ± 1,2 (150 mesurées sur 153) |
| Aucune surprise (351200000 seulement) | 2,35 | 2,35 | +0,0 ± 1,1 (113) |

- 193 coups suivent une carte adverse, et non 149. Pour 19 coups, T-08 ne voyait aucune surprise ; pour 5, il en voyait une à tort.
- Ces gains reclassent les mêmes mesures : ce n'est pas une nouvelle preuve. Les 3 divergences manquantes n'ont jamais été mesurées.
- Le « +3,9 ± 4,5 » en parties entières et le « +6 % de calcul » viennent de l'ancienne version : ils ne valent plus pour celle-ci.

## Preuves
**Avant** : tests définitifs sur le code de T-08 (seul `chercheur` rendu visible pour compiler).
```text
test carte_adverse_qui_se_remplace_en_main ... FAILED
test carte_adverse_jouee_face_cachee ... FAILED
test sans_surprise_la_suite_est_suivie, ma_reaction, carte_adverse_contree, ma_pioche ... ok
test reprise_au_milieu_du_tour_avec_h_surprise ... FAILED   10 reprises sur 38 s'écartent
test page_fermee_apres_une_reaction_ou_un_sort_retenu ... FAILED   2 réactions, 0 sorts retenus : le test ne prouve rien
```
**Après** : `cargo test --release -j 2 --test ...` (commande de l'en-tête)
```text
boucle              test result: ok. 3 passed; 0 failed
empreinte_niveaux   test result: ok. 1 passed; 0 failed
golden              test result: ok. 2 passed; 0 failed
replique            test result: ok. 6 passed; 0 failed
reprise             test result: ok. 7 passed; 0 failed
selection_suite     test result: ok. 2 passed; 0 failed
sortie              test result: ok. 2 passed; 0 failed
surprise            test result: ok. 6 passed; 0 failed
```
**Une correction défaite à la fois** (surprise pour les 3 premières, les 2 nouveaux tests de reprise pour les autres)

| Correction défaite | Tests en échec |
|---|---|
| Mise à jour au choix de la suite | les 6 de `surprise` |
| Mise à jour après ma réaction | `ma_reaction` |
| `played` au lieu de `finalized` | `carte_adverse_contree` |
| Reprise : ce qu'on savait | les 2 (10 reprises sur 38) |
| Reprise : ma réaction | `reprise_au_milieu...` (3 sur 38) |
| Reprise : suite qui joue une carte | les 2 (5 sur 38) |
| Reprise : sorts retenus | `page_fermee...` |

**Parties** : 8 de niveau 8, `banc_deck b1.json 1 355000200 niv8@plan=leg1 <8 adversaires>`, joueur A `niv8@plan=leg1,h_sortie=1`
```text
éteint contre base : 8 journaux et résultats identiques
allumé, deux fois : identiques
allumé contre éteint, journaux différents : 7
```
**sprt** (dernier argument : 2 paires au plus ; `RB_OUT_DIR` vers mon dossier temporaire)
```text
$ sprt 355000300 "niv8@plan=leg1,h_sortie=1,h_surprise=1" "niv8@plan=leg1,h_sortie=1" defaut 2 2
ON NE SAIT PAS après 2 paires (graines 355000300-355000301), A 75.0% ± 0.250, LLR 0.154, erreurs 0, 35 s
```
C'est un essai de démarrage, pas une mesure. Le binaire a ensuite été recompilé sur le code final et relancé sur 1 paire (355000302, 0 erreur, étiquette f223e652bc-rust).

## Choix
- **Deux causes d'écart à la reprise en plus de celle du relecteur.** Réglage éteint, avec le code d'avant ces deux corrections, 10 reprises sur 63 s'écartaient déjà. Sans elles, « mêmes décisions que l'originale » restait faux.
- **Format du journal** : ajouts seulement. Une partie ancienne n'a pas ces éléments et se reprend comme avant ; le test le vérifie en les retirant du journal.
- **Mémoire séparée de celle de `h_replan`** (`tvu`), pour ne rien changer à ce réglage.
- **Test de reprise dans `tests/reprise.rs`**, pas dans `surprise.rs` : la table simulée y est déjà. Sans « Reprendre » (undo), car les états gardés au rejeu n'ont pas le réglage allumé par `ai_set`.
- Dans `surprise.rs`, le premier coup est limité à une seule unité, pour qu'il reste un choix après le showdown. La recherche, elle, est la vraie.

## Signalé, non touché
- `h_replan` : compte les cartes en main adverses (rate Stupefy et Discipline) et ne retrouve pas sa mémoire à la reprise.
- Une capacité adverse activée (sa légende, par exemple) n'est pas une surprise pour `h_surprise`, qui ne regarde que les cartes. Déjà vrai dans T-08 ; coût non mesuré.

## Non vérifié
- Force du réglage corrigé : aucune mesure, le vrai sprt reste à lancer.
- Temps de calcul du réglage corrigé.
- Reprise réglage éteint : écart mesuré avant, pas remesuré au niveau 8 après.
- Relecture par le nouveau code d'une vraie partie enregistrée par l'ancien : simulée en retirant les ajouts, pas essayée sur un vrai fichier.
- Porte complète, WebAssembly, table dans le navigateur, autres tests.

Graines utilisées : 355000000-355000059 (tests et recherche de cas), 355000200-207, 355000300-302.
