---
task_id: T-02
from: ia
to: lead
status: ready
output: ce fichier ; sonde et essai `turn_emp` dans SCRATCH/ag/empower/lab (rust/src/bin/sonde_empower.rs, rust/src/probe.rs, rust/src/ai/recherche.rs:734-752) ; données et scripts dans SCRATCH/ag/empower/out. Rien d'écrit dans le dépôt.
evidence: moteur réel e38436497e-rust (après `touch build.rs`, h_sortie corrigé de ag/final/lab) ; 45 occasions sur 48 parties, 43 rejouées ; `python3 -I out/fins.py out/finsN_300_*.txt` donne « emp1 contre libre, toutes: 43 positions, 1032 paires, ecart -4.9 pts ± 2.6 » et « emp2 [...] 516 paires, ecart -15.5 pts ± 2.9 » ; rust/src/plans.rs:202 (a priori -8), rust/src/ai/valeur.rs:58 et :82 (traits empowered), rust/src/ai/recherche.rs:734-753 (coupe du faisceau)
done_check: pass
open_questions: l'Empower de la légende n'a été jugé que sur les tours où la championne avait aussi une occasion (43 sur 286 tours payables)
---

# Réponse
**Ce n'est pas démontré comme une erreur ; en moyenne, l'IA a plutôt raison de refuser.**
- **Championne** : forcer l'Empower fait -4,9 ± 2,6 points de victoire (1,9 écart-type : on ne sait pas s'il perd, mais aucun signe qu'il gagne).
- **Légende** : le forcer fait **-15,5 ± 2,9** (5 écarts-types) : c'est un mauvais coup sur ces tours.
- Il existe des tours où l'Empower de la championne est bon ; le plus net (partie 2) a été joué par l'IA.
- Le faisceau rate bien des suites avec Empower mieux notées (9 cas sur 45), mais les jouer ne gagne pas : -8,3 ± 4,7.

# Occasions et usages
48 parties (graines 323000000 à 323000047, soit 6 par adversaire), 313 tours d'Akali. Les 8 premiers journaux sont identiques octet pour octet à `nuit/j8`.

| | Occasions | Empower joué |
|---|---|---|
| Championne, payable au début du tour | 86 | 12 |
| + prête à la base, un ennemi sur un battlefield | 51 | 5 |
| + un ennemi à 2, 3 ou 4 de Might restante (**occasion stricte**) | 45 | 5 |
| Légende, payable | 286 | 2 |
| + une unité prête à la base, un ennemi sur un battlefield | 143 | 2 |

Au total : 13 Empower de championne et 2 de légende (même fréquence que les 26 et 6 sur 112 parties).

# Méthode
- **Positions : toutes les occasions strictes (45), sans tri.** 43 rejouées ; 2 retirées car déjà gagnées dans tous les mondes (parties 3 et 14, note environ 9 700).
- Trois branches par position, dans les mêmes mondes : meilleure suite sans Empower (« libre »), meilleure suite commençant par l'Empower de la championne, puis de la légende. Suites cherchées par le niveau 8 avec `h_sortie=1` ; réactions du tour par le niveau 8 actuel.
- Fin de partie par le joueur rapide (`g:1:h_sortie=1`), 24 mondes (12 pour la légende). Erreur type calculée entre positions.

| Mesure | Championne | Légende |
|---|---|---|
| Code corrigé, mondes 300+ | **-4,9 ± 2,6** | **-15,5 ± 2,9** |
| Ancien h_sortie, mondes 100+ | -5,2 ± 2,6 | -14,1 ± 3,2 |
| Code corrigé, fin par un niveau 8 allégé, 24 positions, 8 mondes 400+ | -4,7 ± 6,4 | -14,6 ± 6,2 |

Mêmes positions sur les trois lignes : elles ne sont pas indépendantes et ne s'additionnent pas. Un premier essai de fin par niveau 8 allégé (7 positions, ancien code) donnait +16,7 ± 11,5 pour la légende ; il n'a pas tenu sur 24 positions.

# Exemples (choisis après coup pour montrer les deux sens ; code corrigé, mondes 300+)
« Partie, décision » : fichier `out/s8/<partie>.script` et numéro de décision ; graine = 323000000 + partie.

| Partie, décision | Note libre / Empower championne | Victoires libre / Empower | Lecture |
|---|---|---|---|
| 2, 92 (tour 9) | 66 / 75 | 42 % / 79 % | Empower bon (+37,5 ± 11,8, déjà +37,5 au premier lot) ; joué par l'IA |
| 40, 17 (tour 6) | 22 / 10 | 38 % / 58 % | Empower peut-être bon et refusé (+20,8 ± 13,4 ; +25 au premier lot) |
| 0, 83 (tour 9) | -12 / -21 | 42 % / 0 % | Refus juste (-41,7 ± 10,3) |
| 15, 18 (tour 4) | 67 / 38 | 92 % / 46 % | Refus juste (-45,8 ± 10,4) : Kai'Sa posée à la place |
| 13, 16 (tour 4) | -4 / 9 | 58 % / 38 % | L'IA note Empower au-dessus, les fins de partie non (-20,8 ± 14,7) |
| 32, 44 (tour 7) | 146 / 138 | 83 % / 96 % | Incertain (+12,5 ± 6,9) |

Les 43 lignes : `python3 -I out/fins.py out/finsN_300_*.txt`. Les 4 positions les plus favorables du premier lot (+29,2) tombent à +12,5 ± 10,8 sur mondes neufs : ne pas juger une position seule.

# Pistes départagées
| Piste | Verdict | Preuve |
|---|---|---|
| Runes insuffisantes | Non pour payer | Payable dans 86 des 86 tours où la championne est en jeu sans être empowered |
| Priorité à poser des unités | **Oui, cause principale probable** | 0,49 unité posée par tour en libre, 0,30 avec Empower championne, 0,14 avec Empower légende. Écart de note médian : -9,6 et -32,4 |
| Faisceau | Réel mais sans gain visible | Empower seul hors des 8 premiers dans 19 cas sur 45 ; 9 suites forcées mieux notées que la choisie ; fins de partie sur ces 9 : -8,3 ± 4,7 |
| Coupe à 40 coups (`max_cands`) | Non | 0 coupe sur 45 positions |
| `rep_k` | Pas testé séparément | Une suite avec Empower est finaliste dans 14 cas sur 45 |
| Valeur apprise | L'état y est, légende prête absente | Unité empowered : trait 29 ; légende empowered : trait 26 (valeur.rs). Poids directs, hors couche cachée : 4,3 et 4,8 points après mon tour. Présents dans moins de 3 % des positions d'apprentissage. Aucun trait « légende prête » |
| A priori du plan | Oui pour la légende, mais secondaire | plans.rs:202 : -8 avant le 6e tour du joueur, -1 ensuite. Plan « Gorica », écrit pour la liste d'avant ban. Sans lui, la légende passerait devant dans 5 cas sur 45 ; 3 ont été rejoués : -22,2 ± 2,8. Championne : 0 |

# Un seul réglage à tester (non annoncé comme bon)
- `turn_emp=1` : au premier coup seulement, garder l'Empower d'unité le mieux noté même hors des 8 du faisceau.
- Effet constaté : 3 suites changées sur 45 ; Empower choisi 10 fois au lieu de 8. Sur ces 3 positions, forcer l'Empower donne -13,9 ± 6,9.
- Temps par coup : 73,9 s au lieu de 72,0 s de calcul sur ces 45 tours (+3 %, une seule passe, machine chargée).
- **Mon avis : ne pas dépenser un `sprt` dessus.** Environ 3 tours changés pour 48 parties : même à +20 points par tour, le gain serait d'environ 1 point, sous les +2 de la règle 9.
- Commande si tu le veux quand même, depuis la copie `lab` : `RB_OUT_DIR=<dossier hors dépôt> rust/target/release/sprt 350000000 "niv8@plan=leg1,turn_emp=1" "niv8@plan=leg1" vs:Akali 2`. Compiler `sprt` avant. Commande lue dans le code, pas lancée. Règle 8 : `vs:Akali` déroge aux decks variés ; `defaut` diluerait encore l'effet.

# Limites
- Les fins de partie viennent de joueurs simulés, pas d'un humain : un joueur qui exploite mieux une championne empowered sur plusieurs tours pourrait y gagner plus.
- L'occasion est regardée au début du tour ; 18 tours payables avec la championne sur un battlefield ou épuisée n'ont pas été jugés.
- Les notes du tableau « Pistes » viennent du niveau 8 actuel (`h_sortie` éteint). Elles ont été calculées avant la recompilation, avec une étiquette de version fausse ; une fois recompilé, le jeu par défaut redonne 4 parties sur 4 identiques.
- L'avis du youtubeur (Empower de légende rarement rentable, notes_akali_videos.md:30) va dans le même sens ; il n'a pas servi de preuve.
