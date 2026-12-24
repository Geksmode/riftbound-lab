---
task_id: T-11
from: relecteur
to: lead
status: ready
output: T-11-relecteur.md (ce fichier) ; aucun fichier du dépôt ni du code relu modifié
evidence: cargo test --release -j 2 --test surprise --test golden --test replique --test selection_suite --test sortie --test reprise --test empreinte_niveaux --test boucle : 22 passed, 0 failed
  banc_deck, graines 351400000-351400007 : éteint = ancien moteur, allumé rejoué deux fois = identique (journaux et CSV)
  carte adverse non vue : rust/src/ai/recherche.rs:120-123 et :1081 ; pilotage/out/s3/351200012.txt tour 4 (Stupefy, réserve 6 -> 6)
  état non rendu à la reprise : rust/src/train/agents.rs:267-269
done_check: fail: 25/100, « sources » (obligatoire) et « done_check » ratés ; cartes adverses qui piochent non détectées, tadv/tvu non rendus à la reprise, test qui ne couvre pas le câblage
open_questions:
  1. (Huy) Lancer le sprt T-12 avant ou après la correction 1 ? Je conseille après : elle change les parties jouées, le test serait à refaire.
  2. (Lead) `h_replan`, déjà dans le dépôt, a les deux mêmes défauts (stock de cartes, reprise). Les corriger aussi, ou les laisser signalés ?
---
# T-11 : relecture de T-08 (`h_surprise`)

**Verdict : À CORRIGER, 25/100.** Éteint, le réglage ne change rien. Allumé, il est déterministe et ne triche pas. Mais il rate les cartes adverses qui font piocher, alors que le relais et le commentaire disent qu'il les voit, et une partie reprise ne joue plus comme l'originale.

## Notes
| Contrôle | Note | Fichier:ligne | Ligne citée |
|---|---|---|---|
| sources (obligatoire) | 0/35 | T-08-ia.md § 3 ; recherche.rs:1076-1078 | « chercher à nouveau si [...] l'adversaire a joué une carte (main ou face cachée) » |
| done_check | 0/30 | recherche.rs:1081 ; agents.rs:268 ; tests/surprise.rs:30 | `reserve_adverse(g, me) < self.tadv.0` ; `s.tplan = Some(((g.turn_no, d.player), suite));` ; `ia.tadv = (g.p[1].hand.len() + adverse, reaction);` |
| conventions | 10/20 | recherche.rs:1079 | `&& opts.len() > 1` : toujours vrai ici |
| safety (obligatoire) | 15/15 | - | - |

La note de « sources » tient à cette seule affirmation : les chiffres du relais que j'ai recalculés sont justes (voir Preuves).

## Corrections
Obligatoires :
1. **recherche.rs:120-123, 572, 1081** : détecter la carte jouée, pas la baisse du stock. Stupefy et Discipline font piocher 1 carte : main -1 +1, rien n'est vu.
   - Cas concret : graine 351200012, tour 4. Akali part vers Ravenbloom Conservatory, l'adversaire joue Stupefy sur Kai'Sa, sa réserve reste à 6. Aucun des trois signaux ne se déclenche.
   - Ampleur, 96 parties (s3 + s4), 178 tours d'Akali avec une carte adverse : le compteur baisse de moins que le nombre de cartes jouées dans 81 tours ; dans 11 tours, aucun des trois signaux ne se déclenche. Les autres signaux rattrapent donc une bonne part.
   - Piste à vérifier : `g.played[adversaire]` (game.rs:541), cartes jouées, information publique.
2. **agents.rs:267-269** (`souvenir`) : la suite prévue est rendue à la reprise d'une partie, mais ni `tvu` ni `tadv`.
   - Cas concret : page rechargée au milieu du tour de l'IA. `tvu` est vide, donc toute carte en main compte comme piochée : l'IA cherche à nouveau, tire d'autres nombres et peut jouer un autre coup que la partie d'origine. Main vide : `tadv` = (0, false), une vraie surprise est ratée.
   - Contredit le commentaire du fichier : « continue ainsi exactement comme si elle n'avait pas été interrompue ». Sans effet sur `banc_deck` et `sprt`, qui ne reprennent pas de partie.
3. **tests/surprise.rs:29-30** : le test écrit `tadv` à la main. Il passerait encore sans les lignes 572 et 1215-1217 de recherche.rs. Ajouter : une vraie réaction jouée par `decide`, une carte adverse qui pioche, une carte face cachée, une pioche à moi, et une reprise avec le réglage allumé.
4. **T-08-ia.md § 1 et § 3** : corriger l'affirmation. `cause.py` compte les cartes adverses de la même façon : « 0,64 par partie » est sous-estimé et la ligne « Aucune surprise » peut en contenir.

Mineures :
5. recherche.rs:1079 : retirer `opts.len() > 1` (un seul coup possible : `decide_search` est déjà sorti au début).

## Points demandés par le Lead
- **Information cachée** : rien de lu. Seulement des nombres visibles (main et cartes face cachée adverses) et ma propre main. Dans les mondes simulés, ce sont des `PolicyAgent` qui jouent : `tadv` n'y sert pas.
- **Nouveau tour, autre joueur** : pas de valeur périmée, la clé (tour, joueur) de `tplan` est testée avant. Copie de l'agent : `tplan`, `tvu` et `tadv` sont copiés ensemble. Reprise : défaut, correction 2.
- **Recherche sans fin** : non. Chaque recherche remet `tvu` et `tadv` à jour (571-572) ; il faut une nouvelle surprise pour recommencer.
- **Recherche en trop, sans gravité** : un sort retenu par `h_ordre` puis joué comme prévu, ou une carte face cachée adverse retirée par ma conquête, compte comme une surprise.
- **Éteint / allumé** : conformes, voir Preuves.

## Preuves
- Tests : commande de l'en-tête, dans `ag/pilotage/lab/rust` : surprise 1, golden 2, replique 6, selection_suite 2, sortie 2, reprise 5, empreinte_niveaux 1, boucle 3 ; tous verts. `reprise` tourne avec le réglage éteint et ne joue pas le niveau 8 dans ses cas de base.
- Parties : 8 par réglage (351400000-007, 2 processus), sorties dans `SCRATCH/relect-T11.k1Yh`. Éteint contre l'ancien moteur (`373890f288`) : 8 journaux identiques. Allumé, deux fois : 8 journaux identiques, 7 différents du réglage éteint. Résultats égaux aux CSV du relais.
- T-08.diff est identique à l'écart réel entre les deux copies, hors `sonde_pilotage.rs`, annoncé à part.
- Recalculés depuis les données brutes et justes : +2,6 ± 1,2 (150), causes du § 1, +4,0 ± 2,0 par partie, second évaluateur +2,6 ± 1,4, 128 paires +3,9 ± 4,5 (19 en bien, 14 en mal), temps 2 378 s contre 2 244 s, écarts du § 2 tirés des fichiers `typ_*`, les 4 exemples, 8 parties s1 / s1v2 identiques.
- Nuance : le second évaluateur donne +0,2 ± 2,0 sur 351200000 et +4,6 ± 2,0 sur 351300000. Le gain ne ressort que sur un des deux lots.

## Non vérifié
- Correction 2 : établie par lecture du code, pas jouée (il aurait fallu modifier le code relu).
- Correction 3 : lignes supprimables établies par lecture, sans les retirer.
- Les 11 tours non détectés viennent de parties jouées réglage éteint ; je n'ai pas mesuré ce qu'ils coûtent.
- § 2 : lignes « seule sur place » (34) et comptages sans coût (Jhin, runes, tours vides, Targon's Peak).
- Porte complète, WebAssembly, table dans le navigateur, sprt : non lancés.
