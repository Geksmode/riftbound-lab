---
task_id: T-04
from: general-purpose
to: lead
status: ready
output: banc_bo3.rs (nouveau), commun/mod.rs (nouveau, à placer en rust/src/bin/commun/mod.rs), banc_deck.rs (modifié : utilise commun), T-04-journal-exemple.txt, T-04-plans-exemple.json ; tous dans ce dossier. Rien écrit dans le dépôt, aucun commit.
evidence: commandes et sorties réelles dans le rapport ci-dessous (`cargo test --release --bin banc_bo3` : 2 passed ; 260 + 200 + 60 + 40 + 40 matchs rapides et 8 au niveau 8, 0 erreur ; `cmp r1.csv r2.csv` : identiques)
done_check: pass
open_questions: la table après une nulle (match_::pick_bfs laisse rechoisir le battlefield, contre la règle de tournoi 406.1.b) : à corriger ou non ; non touché ici
---
# banc_bo3 : une liste mesurée en BO3 complet

`banc_bo3 <decks.json> <plans.json> <matchs> <graine0> <joueur> <légendes;...> <sortie.csv> [processus]`

## Règles et code
- Réutilise `rust/src/match_.rs` : `new`, `allowed_bfs`, `pick_bfs`, `chooser`, `forced_first`, `can_sideboard`, `sideboard_swap`, `record`. Légalité du deck après échanges : `train::deck_arg`.
- Battlefields choisis à chaque manche, retirés après une manche gagnée (Core Rules 486.5). `battlefields` du plan = ordre de préférence, le premier encore permis est joué ; sans plan, tirage au hasard (des deux côtés).
- « 403 » est la section des **règles de tournoi** (riftjudge_tournament.html) ; dans les Core Rules, 403 parle des coûts.
- Sideboard : interdit en manche 1 (403.5) et juste après une nulle (403.10) ; gardé jusqu'à la fin du match.
- Premier joueur : manche 1, une fois sur deux chacun (remplace le tirage au sort) ; ensuite le perdant choisit (407.4) et commence toujours, convention de l'IA de la table.
- Nulle (tour 80, limite du moteur) : même premier joueur (407.4) et mêmes battlefields (tournoi 406.1.b).
- Le code partagé est sous `src/bin/commun/` : `build.rs` ignore `bin/`, donc la version du moteur ne change pas.

## Sortie
`deck,adversaire,graine,manche,commence,score,tours,battlefield,battlefield adverse`, puis une ligne par match avec `match` à la place du numéro de manche (score 1 ou 0, tours = total). Les échanges retenus et la liste adverse sont affichés au lancement.
Une partie arrêtée sans vainqueur compte comme erreur (banc_deck la compte 0,5).

## Contrôles
Mêmes graines, 2 processus puis 1 :
```
banc_bo3 decks.json p2.json 130 991000000 g:1 "Rengar;Vex" r1.csv 2   -> 260 matchs, 0 erreurs (25,8 s)
banc_bo3 decks.json p2.json 130 991000000 g:1 "Rengar;Vex" r2.csv 1   -> 260 matchs, 0 erreurs
cmp r1.csv r2.csv -> IDENTIQUES (MD5 1b57a0cf2b7cf44858e8715498d19df7)
banc_bo3 decks.json p2.json 100 992000000 g:0:mull3=0 "Rengar;Diana" r3.csv 2 -> 200 matchs, 0 erreurs
```
Contrôle indépendant (script Python sur les CSV : le perdant commence, aucun battlefield rejoué après une manche gagnée, ordre de préférence suivi, match arrêté à 2 manches gagnées) :
```
r1.csv {'matchs': 260, 'manches': 677, 'matchs en 3 manches': 157, 'commence M1': 130} OK
r3.csv {'matchs': 200, 'manches': 502, 'matchs en 3 manches': 102, 'commence M1': 100} OK
n8.csv {'matchs': 8, 'manches': 22, 'matchs en 3 manches': 6, 'commence M1': 4} OK
```
Journal (T-04-journal-exemple.txt, lignes d'en-tête) :
```
===== Manche 1 : joueur 0 commence
  joueur 0 : sideboard interdit ; battlefield Void Gate (permis : Targon's Peak, Threshold of the Gray, Void Gate)
  joueur 1 : sideboard interdit ; battlefield Seat of Power (permis : Sandswept Tomb, Seat of Power, Sunken Temple)
  gagnant : 1
===== Manche 2 : joueur 0 commence
  joueur 0 : sideboard -[Long Sword | Long Sword | Not So Fast] +[Decree of Focus | Decree of Focus | Hush] ; battlefield Threshold of the Gray (permis : Targon's Peak, Threshold of the Gray)
  joueur 1 : sideboard -[Rampage | Rampage | Thrill of the Hunt | Thrill of the Hunt] +[Decree of Strength | Ruin Runner | Ruin Runner | Onslaught] ; battlefield Sunken Temple (permis : Sandswept Tomb, Sunken Temple)
  gagnant : 0
===== Manche 3 : joueur 1 commence
  joueur 0 : [mêmes échanges] ; battlefield Targon's Peak (permis : Targon's Peak)
  joueur 1 : [mêmes échanges] ; battlefield Sandswept Tomb (permis : Sandswept Tomb)
  gagnant : 1
```
Les échanges agissent vraiment en partie (60 journaux contre Rengar, manches où la carte apparaît, M1 sur 60 / M2+ sur 97) : Decree of Focus 0 / 48, Hush 0 / 25, Ruin Runner 0 / 60, Not So Fast 7 / 0, Rampage 25 / 0, Thrill of the Hunt 28 / 0.

Plans illégaux, refusés avant toute partie (code 2, aucun CSV écrit) :
```
refusé : plan « akali », base, match contre Rengar : Long Sword : 4 demandé(s), 3 dans le Main Deck
refusé : ... ValueError: échange 1 pour 1 : autant de cartes sortent que de cartes entrent, ... (règles 403.4, 403.4.c)
refusé : ... Hush : 3 demandé(s), 1 dans le sideboard
refusé : ... battlefield « Seat of Power » absent de la liste ou cité deux fois (...)
refusé : ... akali : légende inconnue « Rengra »
```
Niveau 8, 2 processus, machine chargée (charge 19) :
```
banc_bo3 decks.json p2.json 4 993000000 niv8@plan=leg1 "Rengar;Vex" n8.csv 2 -> 8 matchs, 0 erreurs ; 203,76 s user, 1:59,73 total
```
Soit environ 25 s de calcul par match (22 manches, environ 9 s par manche). Deux de ces matchs rejoués : lignes identiques.

`cargo test --release --bin banc_bo3` : 2 passed (nulle ; manche gagnée).
`banc_deck` avant / après le partage : sorties de même MD5 pour `g:1` et `g:0:mull3=0` (40 parties chacun) et `niv8@plan=leg1` (2 parties).

Fichier de T-05 (`sideboards.json`) lu tel quel : 12 adversaires, tous les échanges acceptés, 48 matchs `g:1` sur les graines 995000000, 0 erreur.

## À savoir
- `banc_deck` : `RB_JOUEUR_A` était ignoré quand le joueur est `g:...` ; il est maintenant suivi. La copie de travail avait déjà `RB_JOUEUR_A`, le dépôt principal pas encore.
- Le plan « akali » vaut pour toutes les listes de `decks.json`. Listes avec des sideboards différents : un lancement par plan, mêmes graines.
- Un champ mal orthographié dans un plan (« mois ») n'est pas refusé : regarder les échanges affichés au lancement.
- Version de cette copie : `3ab895f873-rust`, différente de `f86dd9f4fd-rust` (mesures de la nuit) : ne pas regrouper.

## Pas couvert
- Aucune nulle n'est arrivée en partie : ce cas n'est vérifié que par le test unitaire.
- Pas de limite de temps de ronde (408), pas de changement de Chosen Champion dans les plans.
- Les échanges de T-04-plans-exemple.json sont inventés pour tester l'outil, ce ne sont pas des conseils. Aucun résultat de force n'est à tirer de ces matchs.
- `scripts/verifier.sh` et la suite complète de tests n'ont pas été lancés ; wiki non mis à jour.
