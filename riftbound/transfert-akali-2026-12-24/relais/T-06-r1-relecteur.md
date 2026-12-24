---
task_id: T-06-r1
from: relecteur
to: lead
status: ready
output: T-06-r1-relecteur.md (ce fichier) ; aucun fichier du dépôt ni de la copie modifié
evidence: empreinte recalculée 373890f288 = en-tête des 7 CSV ; données des 7 CSV identiques à mes rejeux ou au CSV de référence non touché
  python3 compte_sorties.py sur mes propres journaux : 600 activations, 410 / 190, 77 sans point sur le tour entier
  diff copie contre dépôt : identique, ligne à ligne, à celui noté dans T-06
done_check: pass
open_questions:
  1. Garder h_sortie au niveau 8 ? Aucun test sprt parmi les preuves de T-01 (règle 9 ou 10).
  2. Joueur rapide : accepter les sorties qui abandonnent un battlefield sans adversaire, sans point ensuite (77 sur 600) ?
---
# T-06-r1 : relecture de la reprise T-01-r1

**Verdict : OK, 100/100.** Seul ce qui a changé a été contrôlé ; les notes du code reprennent celles de T-06.

## Notes
| Contrôle | Note | Fichier:ligne | Ligne citée |
|---|---|---|---|
| sources (obligatoire) | 35/35 | - | - |
| done_check | 30/30 (repris de T-06, code identique) | - | - |
| conventions | 20/20 (repris de T-06) | - | - |
| safety (obligatoire) | 15/15 | - | - |

## Contrôles demandés
1. **Empreinte** : `373890f288` confirmée. **Cause confirmée** : `build.rs:29` grave `CARGO_MANIFEST_DIR` à la compilation. Dans `ag/bo3/lab`, l'exécutable recopié contient encore le chemin `sortie/lab/rust` ; dans la copie T-01, recompilée à 09:46, il contient le bon. Mon hypothèse de T-06 (script non relancé) était inexacte : il tournait, mais sur le mauvais dossier.
2. **CSV** : 7 fichiers réétiquetés, ancien en-tête gardé en ligne 2, données inchangées. new_g, on_g, f0, f1 et n_on sont égaux à mes rejeux ; f1b = f1 ; n_new = n_ref. Écarts inchangés : +4,4 ± 3,0 et +3,9 ± 2,1.
3. **Comptage** : mêmes résultats sur `ja`, `r1/ja` et mes journaux : 600 activations, 410 en combat, 190 sans ; 78 sans point sur 12 lignes, 77 sur le tour entier. Sans le réglage : 0.
4. **Code** : identique à celui déjà noté.

## Corrections
Aucune obligatoire. Restent les points conseillés de T-06 : `replique.rs:101`, `politique.rs:333`, réglage absent du wiki.

## À savoir
- « 112 suivies d'un point » dans le premier relais devient 113 sur le tour entier (190 - 77).
- `ag/empower/lab` (T-02) : l'étiquette fausse signalée par le développeur concerne les mesures d'avant 09:49. Le script y a été recompilé à 09:49:53 et les sources ont encore changé (`e38436497e` à ma lecture). Les chiffres de T-02 mesurés avant sont à réétiqueter ou à refaire.
- Toute copie faite avec son `target` a le même piège : `touch build.rs` ou `target` neuf.

## Preuves
```text
emp.py (recette de build.rs)             373890f288 (copie), f86dd9f4fd (dépôt)
banc_deck 80 x 8, graines 333000000, g:1         640 parties, 0 erreurs, = f0.csv
banc_deck 1 x 8, graines 332000000, niv8 + h_sortie   8 parties, 0 erreurs, = n_on.csv
diff -rq ja r1/ja                        aucune différence
```
Ma tâche de fond restée ouverte (boucle d'attente, PID 7503) est arrêtée ; aucune autre en cours.

## Non vérifié
- Tests cargo non relancés (code identique). Porte complète, WebAssembly, navigateur, force au niveau 8.
- Suppression du `target` neuf du développeur et contenu de `d.csv` (déclaré inutilisable).
