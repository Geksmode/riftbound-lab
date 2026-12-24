---
task_id: T-09
from: developpeur
to: relecteur
status: ready
output: T-09-developpeur.md ; T-09.diff ; modèle SCRATCH/ag/valeur/mod/2.txt ; mulligan SCRATCH/ag/valeur/mod/mull_2.txt (seules les lignes d'Akali changent) ; notes de cartes SCRATCH/ag/valeur/mes/cartes_akali.csv ; mesures SCRATCH/ag/valeur/mes/e*.csv ; journaux SCRATCH/ag/valeur/gen.log, suite.log, tests.log
evidence: suite.log (`eval.sh`, moteur 78ef1774ab-rust, erreur type après ±)
  valeur seule, lovestorm, graines 361000000 : écart +0.68 ± 0.62 (z +1.1) : on ne sait pas
  valeur seule, 31 listes de tournoi, graines 362000000 : écart +0.60 ± 0.65 (z +0.9) : on ne sait pas
  valeur seule, 20 listes variées neuves, graines 363000000 : écart -0.49 ± 0.61 (z -0.8) : on ne sait pas
  mulligan seul, lovestorm, graines 364000000 : écart -2.21 ± 0.59 (z -3.7) : moins fort
  mulligan seul, 20 listes variées neuves, graines 367000000 : écart +3.18 ± 0.67 (z +4.7) : plus fort
  valeur et mulligan, lovestorm, graines 368000000 : écart -1.19 ± 0.67 (z -1.8) : on ne sait pas
  glouton 2 contre glouton 1 · meta : 49.9 % ± 0.5 (3000 paires, graines 365000000-365002999, 0 erreurs, 145 s)
  glouton 2 contre glouton 1 · defaut : 49.6 % ± 0.5 (3000 paires, graines 366000000-366002999, 0 erreurs, 119 s)
  cargo test (valeur, mulligan, sortie, replique, golden, empreinte_niveaux, decks) : 17 ok, 0 échec
done_check: pass
open_questions:
  1. Garder l'ancien modèle et l'ancien mulligan ? C'est ce que disent les mesures pour lovestorm ; je n'ai rien changé dans rust/src/ai/*.txt.
  2. Pour comparer des listes loin de lovestorm, utiliser RB_MULLIGAN=mull_2.txt ? L'ancienne table ne connaît que 16 cartes d'Akali sur 293. Effet sur un classement de listes non mesuré.
  3. Garder l'outillage (T-09.diff) alors que le modèle n'est pas retenu ?
---
# T-09 : réapprendre la valeur et le mulligan d'Akali

**Objectif** : réapprendre le modèle sur des parties où Akali utilise sa légende et joue des listes variées, puis le comparer à l'ancien.

**Réponse : aucun gain démontré pour la valeur apprise. Le nouveau mulligan fait perdre lovestorm (-2,2 ± 0,6 point) et fait gagner les listes très modifiées (+3,2 ± 0,7).** Je conseille de ne rien remplacer.

## Mesures
Joueurs rapides (gloutons), Akali avec `h_sortie=1`, adversaire `g:1`, 12 decks, 7 200 parties par bras (7 440 pour les tournois), 0 erreur. Mêmes graines pour les deux bras, unité = graine. Plan de mesure écrit avant l'apprentissage, une seule version apprise, aucun réglage ensuite.

| Ce qui change | Listes | Graines | Ancien | Nouveau | Écart | Verdict |
|---|---|---|---|---|---|---|
| Valeur | lovestorm | 361000000 | 63,5 | 64,2 | +0,7 ± 0,6 | on ne sait pas |
| Valeur | 31 de tournoi | 362000000 | 53,1 | 53,7 | +0,6 ± 0,7 | on ne sait pas |
| Valeur | 20 variées, neuves | 363000000 | 47,1 | 46,7 | -0,5 ± 0,6 | on ne sait pas |
| Mulligan (avec la nouvelle valeur) | lovestorm | 364000000 | 64,1 | 61,9 | **-2,2 ± 0,6** | moins fort |
| Mulligan (avec la nouvelle valeur) | 20 variées, neuves | 367000000 | 48,2 | 51,4 | **+3,2 ± 0,7** | plus fort |
| Valeur et mulligan | lovestorm | 368000000 | 64,5 | 63,3 | -1,2 ± 0,7 | on ne sait pas |

Toutes les légendes, valeur seule, `valeur duel` : `meta` 49,9 % ± 0,5 (365000000), `defaut` 49,6 % ± 0,5 (366000000), 3 000 paires chacun. Pas de perte démontrée ; une perte de 1 point ou moins reste possible.

- En prenant la liste comme unité (calcul fait après coup) : +0,6 ± 0,6 (tournoi), -0,5 ± 0,6 (variées), +3,2 ± 0,6 (mulligan, 18 listes sur 20 en gain).
- Lovestorm est aussi dans les bases d'où viennent les listes d'apprentissage. Les 20 listes « neuves » viennent des mêmes bases, avec d'autres remplacements.
- Pourquoi le mulligan baisse sur lovestorm : cause non démontrée. Constat : la nouvelle table renvoie Discipline, Jhin et En Garde, et ne renvoie plus Falling Star, Scuttle Crab ni Blitzcrank.

## Données et apprentissage
- Données d'origine : absentes (`riftbound/engine/texel/data` ne contient que `.gitignore`, dans le dépôt comme dans la copie). J'ai donc refait les parties générales.
- 48 000 parties d'Akali (graines 356000000 à 356047999) sur 2 000 listes légales ; 102 000 parties générales (350000000 à 350101999), 0 erreur.
- 9 476 parties générales avec Akali retirées (elle y joue sans sa légende) : 92 524 gardées, 140 524 au total.
- Listes : 31 decks de tournoi différents (33 entrées), 3 à 9 cartes remplacées, battlefields au hasard une fois sur deux. Chaque candidate figure dans 23 listes au moins. `check_decks` : 0 refus. Neeko écartée (il faut lui choisir 3 légendes), 9 battlefields refusés (bannis ou jetons).
- Perte de contrôle 0,45672 (parties jamais vues). Non comparée à celle de l'ancien modèle.

## Changements
| Fichier:ligne | Changement | Constat d'origine |
|---|---|---|
| `rust/src/outils/valeur.rs:106`, `:123`, `:183` (`setup_liste`, `lignes`, `gen`) | arguments facultatifs `[listes.json] [modèle des listes]` | demande a |
| `rust/src/ai/heur.rs:70` (`mulligan_appris`) | `RB_MULLIGAN=<fichier>` : essayer une table sans recompiler, comme `RB_VALEUR` | demande d |
| `rust/tests/valeur.rs:76` | test : liste du fichier contre un deck méta, places, premier joueur, même graine | demande a |
| `riftbound/engine/texel/listes_variees.py:1` | nouveau, fabrique les listes | demande b |
| `docs/memoire/ia-valeur.md:22` | procédure complétée | demande c |

## Cartes Fury, Calm ou sans domaine, pour Akali
**Corrélation, pas une preuve** : gagner quand la carte est en main ne dit pas que la carte fait gagner.
- Classées par la **note en main de départ**, la seule propre à Akali (points de chance de gagner par exemplaire). Le poids général vient du modèle de valeur, commun à toutes les légendes (en logit).
- Parties vues : côté Akali, au début d'un tour, sur les 80 % de parties qui servent à apprendre. « - » : un sort n'est jamais noté en jeu.
- Sans marque : 3 000 parties ou plus. `*` : 400 à 3 000. `**` : moins de 400.
- **Fiabilité**, en apprenant sur chaque moitié des parties : corrélation des notes +0,86 sans marque, +0,58 avec `*`, **+0,30 avec `**`** (221 cartes sur 292). Le rang d'une carte `**` est surtout du bruit : à tester avec `banc_deck` avant d'y croire.
- Shuriken Flip (Signature, hors candidates) : +4,6. Dancing Grenade est surestimée : l'IA adverse la rejoue toujours (note de la nuit du 24).

### Les 25 mieux notées
| # | Carte | Note en main de départ | Parties vues (main / en jeu) | Poids général (en main / en jeu) |
|---|---|---|---|---|
| 1 | Ferrous Forerunner | +8.5 | 10695 / 9542 | +0.16 / +0.35 |
| 2 | Vilemaw | +7.9 | 4883 / 3711 | +0.30 / +0.29 |
| 3 | Kai'Sa, Survivor | +7.8 | 24381 / 22275 | +0.13 / +0.11 |
| 4 | Scorched Earth ** | +6.9 | 222 / - | +0.24 / - |
| 5 | Lonely Poro | +6.0 | 17330 / 15398 | +0.07 / +0.03 |
| 6 | Sterak's Gage | +5.5 | 6919 / 5305 | +0.26 / +0.08 |
| 7 | Frisky Hunter ** | +5.4 | 252 / 237 | +0.14 / +0.03 |
| 8 | Scuttle Crab | +5.3 | 15115 / 13446 | +0.04 / -0.09 |
| 9 | Rell, Magnetic * | +5.2 | 1675 / 1449 | +0.03 / +0.07 |
| 10 | Frostcoat Mother ** | +5.2 | 243 / 228 | +0.16 / -0.02 |
| 11 | Mutated Mouser ** | +5.0 | 242 / 232 | +0.01 / +0.10 |
| 12 | Blitzcrank, Impassive | +4.9 | 12328 / 7188 | +0.15 / -0.15 |
| 13 | Angle Shot ** | +4.7 | 234 / - | +0.13 / - |
| 14 | Dancing Grenade ** | +4.7 | 204 / - | +0.30 / - |
| 15 | Falling Star | +4.6 | 19481 / - | +0.27 / - |
| 16 | Sunlit Guardian ** | +4.5 | 261 / 221 | -0.00 / -0.00 |
| 17 | Pouty Poro * | +4.5 | 655 / 603 | +0.03 / -0.01 |
| 18 | Astral Heron | +4.5 | 8097 / 6912 | +0.11 / +0.29 |
| 19 | Against the Odds * | +4.5 | 682 / - | +0.10 / - |
| 20 | Dunebreaker ** | +4.5 | 243 / 148 | +0.04 / -0.06 |
| 21 | Zephyr Sage ** | +4.5 | 219 / 146 | -0.04 / +0.02 |
| 22 | Discipline | +4.4 | 25395 / - | +0.12 / - |
| 23 | Navori Scout ** | +4.3 | 257 / 231 | +0.08 / +0.03 |
| 24 | Incinerate ** | +4.3 | 254 / - | +0.16 / - |
| 25 | Captain Farron ** | +4.3 | 208 / 161 | +0.01 / +0.10 |

### Les 25 moins bien notées (la pire d'abord)
| # | Carte | Note en main de départ | Parties vues (main / en jeu) | Poids général (en main / en jeu) |
|---|---|---|---|---|
| 1 | Resonating Strike * | -8.4 | 587 / - | -0.27 / - |
| 2 | Iron Ballista ** | -8.4 | 241 / 204 | -0.28 / -0.08 |
| 3 | Ivern, Nurturer ** | -7.9 | 216 / 144 | -0.25 / -0.21 |
| 4 | Emperor's Divide * | -7.3 | 2418 / - | -0.19 / - |
| 5 | Blossoming Dreamroot * | -7.3 | 747 / 513 | -0.22 / -0.16 |
| 6 | Reinforce ** | -6.9 | 204 / - | -0.10 / - |
| 7 | Needlessly Large Yordle ** | -6.5 | 229 / 45 | -0.14 / +0.00 |
| 8 | Pendulum Blade * | -6.0 | 2727 / 844 | -0.18 / +0.04 |
| 9 | Soul Sword ** | -5.8 | 242 / 213 | -0.23 / -0.28 |
| 10 | Firestorm ** | -5.8 | 211 / - | -0.25 / - |
| 11 | Command: Attack ** | -5.8 | 241 / - | -0.16 / - |
| 12 | Sanction ** | -5.7 | 254 / - | -0.19 / - |
| 13 | Alpha Wildclaw ** | -5.7 | 257 / 183 | -0.08 / -0.07 |
| 14 | Ephemeral Ward ** | -5.6 | 283 / 150 | -0.19 / -0.11 |
| 15 | Katarina, Reckless ** | -5.5 | 231 / 203 | -0.11 / -0.00 |
| 16 | Spirit's Refuge ** | -5.4 | 240 / 123 | -0.20 / -0.18 |
| 17 | Endless Riches ** | -5.4 | 209 / 9 | -0.17 / +0.00 |
| 18 | Blind Fury ** | -5.4 | 234 / - | -0.26 / - |
| 19 | Bushwhack ** | -5.2 | 215 / - | -0.11 / - |
| 20 | Azir, Ascendant ** | -5.2 | 271 / 184 | -0.21 / -0.04 |
| 21 | Resplendent Rostrum * | -5.2 | 914 / 26 | -0.11 / +0.00 |
| 22 | Rune Prison ** | -5.1 | 242 / - | -0.10 / - |
| 23 | Blighted Battleaxe * | -5.0 | 663 / 51 | -0.08 / -0.19 |
| 24 | Upstage Comedy ** | -4.9 | 238 / - | -0.11 / - |
| 25 | Leona, Zealot ** | -4.8 | 209 / 177 | -0.15 / +0.18 |

## Preuves
```text
$ cargo test --release -j 2 --test valeur        (avant le code)
error[E0432] : no `setup_liste` in `outils::valeur`
$ cargo test --release -j 2 --test valeur ...    (après)
test une_liste_du_fichier_contre_un_deck_meta ... ok      (17 tests ok, 0 échec, tests.log)
$ valeur gen 120 70000000 1 <a.bin|b.bin> 4      (binaire d'avant, puis nouveau, sans l'option)
e28aa3d943ed2d5a21a825961f9d61b3fb94a3af  a.bin
e28aa3d943ed2d5a21a825961f9d61b3fb94a3af  b.bin
$ valeur gen 60 71000000 1 <d.bin|e.bin> 4 0.08 listes_app.json <1 | 1:h_sortie=1>
814 positions | 842 positions : le réglage agit bien
$ python3 scripts/wiki_lint.py
wiki : 28 pages, 0 problème(s)
$ patch -p1 < T-09.diff sur les sources d'origine de la copie
diff appliqué : identique
```
Commandes complètes : `SCRATCH/ag/valeur/gen.sh`, `suite.sh`, `eval.sh` ; scripts d'analyse dans `outils/`.

## Choix
- Akali contre elle-même exclue des parties à listes ; Akali retirée des parties générales.
- 64 neurones et `lambda=0.7`, comme le modèle livré. Un seul apprentissage, sans essayer d'autres réglages.
- Python : environnement uv déjà présent (`~/.cache/uv/archive-v0/VdeSmc7zufAmNs0O`, numpy 2.5.5, scipy 1.18.1). Rien d'installé.
- Un `find /` trop large lancé par moi au début a tourné environ deux minutes, en lecture seule.

## Non vérifié
- Niveau 8 : tout est mesuré entre joueurs rapides. Aucun test `sprt` (règle 9).
- Porte complète (`scripts/verifier.sh`), WebAssembly, table dans le navigateur.
- Le diff part d'une copie qui contient `h_sortie` : il ne s'applique pas forcément au dépôt actuel.
- Modèle, données et mesures sont dans le dossier temporaire de la session : à copier si on veut les garder.
