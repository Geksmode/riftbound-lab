---
task_id: T-03
from: cartes
to: lead
status: ready
output: ~/.claude/handoffs/riftbound-lab/2026-12-24-akali-ia/T-03-cartes.md (aucun fichier du dépôt modifié)
evidence: rust/src/ai/politique.rs:284-289 (react ne garde que les "play") ; journaux nuit/j0, j1, j8 (comptage de "activates ... Retreat" 0, 0, 127) ; croisement python -I de riftbound/decks/decks.json avec la liste ci-dessous
done_check: pass
open_questions: ajouter "act" à react ne suffit pas pour la retraite d'Akali (critère d'écart de Might de react_best) ; quel critère veux-tu ?
---
# T-03 : capacités activées [Action] / [Reaction] et joueur simulé

## Réponse
- **Parmi les decks par défaut des 12 légendes demandées (Vex, Evelynn, Nasus, Kai'Sa, Lillia, Rengar, Diana, Irelia, LeBlanc, Mordekaiser, Riven, Orianna) : aucune carte concernée.** Ces adversaires ne sont pas amputés par ce trou. Seuls les [Add] de Kai'Sa et Diana (légendes) entrent dans le sujet, et ils sont joués.
- **Le camp amputé est Akali** : `Akali, Rogue Assassin` « Retreat » n'est jamais activée par le joueur rapide (0 sur 480 parties j0, 0 sur 480 j1 ; 127 sur 112 parties en j8).
- Sens du biais (**supposé, non mesuré**) : avec deux joueurs rapides, Akali est défavorisée (et paie parfois l'Empower, 3 énergie + 1 rune, sans jamais profiter du redressement ; 11 activations en j0, 44 en j1). Le taux de victoire des adversaires contre Akali serait donc surestimé. L'ampleur est inconnue.
- Seule réserve sur les 12 : une liste Mordekaiser non retenue par défaut contient 1 Divining Shells (mordekaiser_papagathangelou-michail).

## Cause
- `rust/src/ai/politique.rs:284-289` : sans liste de coups, `play_options` seul ; avec liste, filtre `kind == "play"`. Les `act` produits par `timed_options` (`rust/src/actions.rs:1416-1420`) sont jetés.
- `politique.rs:276-278` : hors showdown, `pass` (sauf cfg `h_contre`, qui ne regarde que des cartes) : les capacités [Reaction] sur la chaîne sont ignorées aussi.
- `Glouton` : hors « main » il appelle `decide_pol` (`rust/src/outils/valeur.rs`, `decide`), donc même trou.
- Règles : 806.1.b / 806.1.c.2 (Action : activable en showdown, au tour de n'importe qui), 813.1.c.2 (Reaction : activable en état fermé), 338.1.a.

## En phase « main », ces capacités ne sont pas toutes perdues
`main_options` les liste (`actions.rs:1404`). Le Glouton les essaie (`Replique::meilleur`) ; la politique ne les prend qu'en dernier recours (`politique.rs:181-183`), donc parfois trop tard (effet « this turn » après les combats : supposé, non observé).

## Liste complète (hors [Add])
| Carte | Type | Timing | Effet | Code | Joueur simulé hors « main » |
|---|---|---|---|---|---|
| Akali, Rogue Assassin | légende | action | en showdown à son tour, une unité amie rentre en base, redressée si Empowered | cardsets/pool.rs:203-213 (choix :171-186) | ignorée **totalement** (`can` exige un showdown) |
| Shadow | unité | action | [Stun] un attaquant ennemi ici | cardsets/calm.rs:3288 (pred :1295) | ignorée **totalement** (exige un attaquant) |
| Kennen, Heart of the Tempest | légende | action | [Assault 2] à une unité (désarme la légende) | cardsets/legends.rs:1545 | ignorée en showdown ; possible en main |
| Shen, Eye of Twilight | légende | action | [Tank] à une unité amie | cardsets/legends.rs:1680 | idem |
| Zed, Master of Shadows | légende | action | défausse 1, pioche 1 (désarme) | cardsets/legends.rs:1820 | idem (perte faible : filtrage possible en main) |
| Ezreal, Prodigal Explorer | légende | reaction | pioche 1 (2 ciblages ennemis ce tour) | cardsets/legends.rs:1461 | ignorée en showdown et réaction ; main en dernier recours |
| Azir, Ascendant | unité | action | échange de place avec une unité amie | cardsets/calm.rs:2979 | ignorée hors main |
| Ezreal, Dashing | unité | action | rentre en base | cardsets/mind.rs:3450 | ignorée hors main (esquive de combat perdue) |
| Ekko, Revolutionary | unité | action | se bannit et se rejoue en base | cardsets/radiance.rs:1475 | ignorée hors main |
| Zed, Without a Sound | unité | action | échange de place avec un Shadow Clone | cardsets/chaos.rs:3774 | ignorée hors main |
| Forgotten Signpost | équipement | action | déplace une unité vers une autre amie | cardsets/calm.rs:3531 | ignorée hors main |
| Divining Shells | équipement | action | se détruit : +2 might à une unité | cardsets/order.rs:912 | ignorée en showdown ; risque d'être brûlée en main |
| Heimerdinger, Inventor | unité | hérite | copie les capacités [E] alliées, leur timing compris | cardsets/mind.rs:3516 | même sort que la capacité copiée |

- Battlefields : aucun. Forge of the Fluft (battlefields.rs:1215-1226), Gardens of Becoming (:1227-1240), Black Market (radiance.rs:5442) et Heartening Soul (radiance.rs:1624) donnent des capacités sans timing (main seulement), ce qui suit le texte.
- Legends présentes en mode méta (`plans_legendes::META`) concernées : Akali et Kennen seulement. Shen, Zed, Ezreal : mode « defaut » et mesures dédiées.
- Unités et équipements ci-dessus dans des listes du corpus : Ekko Revolutionary (Ekko Boy, Jhin, Zed, Ziggs, Rek'sai en side), Zed Without a Sound (Zed, Kha'Zix), Divining Shells (Fiora, 1 liste Mordekaiser). Aucune liste avec Shadow, Azir Ascendant, Ezreal Dashing, Heimerdinger ou Signpost. Je n'ai pas vérifié quelles listes non-méta sont les listes par défaut.

## Capacités [Add] : PAS ignorées
Elles passent par `adders` au paiement (`rust/src/game_costs.rs:394-450`), sans décision de l'agent (429.3, 357.1.a) : Kai'Sa (legends.rs:1440), Diana Scorn (:1434), Darius (:1426), Ornn (:1451), Renekton (:1784), Mordekaiser (radiance.rs:4847), Lux Crownguard, Malzahar (mind.rs:3523, [Action] gérée game_costs.rs:438), les Seals, Energy Conduit, Hextech Anomaly, Ancient Henge, Dragonsoul Sage, Platewyrm Egg, Honeyfruit, Gold.

## Test qui doit échouer avant correctif (proposé, non écrit ni lancé)
Dans `rust/tests/reactions.rs` : showdown ouvert, légende Shen ou Kennen (Empowered), combat à égalité perdable ; `PolicyAgent::react` doit rendre un coup `act` (Kennen : +2 retourne l'écart). Aujourd'hui : `pass`.

## Correctif proposé (IA, pas une carte : aucun `r.card` à changer)
1. `react` : garder `play` et `act` ; sans liste, appeler `timed_options(g, pid, closed)`.
2. Sous un réglage cfg éteint par défaut : changer le comportement par défaut casserait probablement `golden.rs` (supposé).
3. `react_best` note l'écart de Might : il prendra Kennen et Shadow, mais **jamais** la retraite d'Akali (l'écart baisse) ni le Tank de Shen (écart inchangé). Il faut un critère « unité sauvée » pour ces deux-là. `REACT_CANDS` tronque la liste : mettre les `act` en tête ou les compter à part.
4. Après changement : `cargo test --release --test golden` d'abord ; les chiffres de simulation d'avant ne sont plus comparables.

## Non vérifié
- Rien compilé ni rejoué ; le biais n'est pas chiffré.
- Decks par défaut recalculés en Python (même tri que `train/editeur.rs:120`, sans rejouer `validate`) ; de toute façon aucune des listes des 11 adversaires, sauf la liste Mordekaiser citée, ne contient ces cartes.
- Niveau 8 : ses décisions réelles voient les `act` (127 retraites en j8) ; que ses simulations (politique) ne les prévoient pas découle de la lecture du code.
