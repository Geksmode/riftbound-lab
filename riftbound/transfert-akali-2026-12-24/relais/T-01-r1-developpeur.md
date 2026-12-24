---
task_id: T-01-r1
from: developpeur
to: relecteur
status: ready
output: T-01-r1-developpeur.md ; SCRATCH/ag/vitesse/mes : 7 CSV réétiquetés (f0, f1, f1b, n_new, n_on, new_g, on_g) et compte_sorties.py ; aucune source modifiée, T-01.diff inchangé
evidence: binaire neuf (--target-dir neuf), puis target de la copie après touch : en-tête « # 373890f288-rust » ; recalcul Python : 373890f288
  python3 compte_sorties.py ../r1/ja : 600 activations, 410 en combat, 190 sans combat, dont 78 sans point (fenêtre de 12 lignes) et 77 (tour entier)
  parties rejouées avec le binaire neuf : lignes de résultats identiques à celles des 7 CSV
done_check: pass
open_questions:
  1. Garder h_sortie au niveau 8 ? Aucun test sprt lancé par moi (règle 9 ou 10).
  2. Joueur rapide : accepter les sorties qui abandonnent un battlefield sans adversaire (77 sur 600) ?
  3. ag/empower/lab (T-02) porte une empreinte fausse : 3ab895f873 au lieu de 846150826c. À recompiler avant de citer ou de regrouper ses chiffres ; je n'y ai pas touché.
---
# T-01-r1 : empreinte, étiquettes et comptages

**Objectif** : corriger l'empreinte annoncée et citer les commandes manquantes, sans changer la logique. Ce relais remplace la dernière ligne et le comptage « 78 » de `T-01-developpeur.md`.

## 1. Empreinte : 373890f288
- J'avais annoncé `3ab895f873` : faux. C'est l'empreinte de l'essai d'avant T-01 (`sortie/lab`).
- **Cause trouvée**, un peu différente de l'hypothèse : `build.rs` a bien tourné dans ma copie (sortie datée de 09:04:38), mais son exécutable venait du `target` recopié. `env!("CARGO_MANIFEST_DIR")` y grave le chemin à la compilation, donc il calculait l'empreinte de `sortie/lab/rust/src`.
- Conséquence : modifier `src/` ne suffit jamais à corriger l'étiquette d'une copie. Il faut `touch build.rs` ou un `target` neuf.

| Copie | Chemin gravé dans le script | Étiquette | Sources réelles |
|---|---|---|---|
| sortie/lab | sortie/lab | 3ab895f873 | 3ab895f873 |
| ag/bo3/lab | sortie/lab | 3ab895f873 | 3ab895f873 (juste par chance) |
| **ag/empower/lab** | sortie/lab | 3ab895f873 | **846150826c** |
| ag/final/lab | ag/final/lab | 373890f288 | 373890f288 |
| ag/vitesse/lab (T-01) | ag/vitesse/lab, après `touch` | 373890f288 | 373890f288 |

Les mesures en cours (`nuit/Q0`, `Q1`, `H_g0`, `H_g1`) portent bien `373890f288`.

```text
$ cargo build --release -j 2 --target-dir ../../cible-r1 --bin banc_deck
$ banc_deck ... ; head -1 new_g.csv
# 373890f288-rust · g:1 · graines 331000000-331000319
$ touch build.rs src/lib.rs ; cargo build --release -j 2 --bin banc_deck ; head -1 x.csv
# 373890f288-rust · g:1 · graines 331000000-331000000
$ recalcul Python (recette de build.rs)
373890f288
$ diff -r src (avant / après la reprise)
src inchangé
```

## 2. CSV réétiquetés
- Avant de changer une étiquette, j'ai rejoué les parties avec le binaire neuf : new_g, on_g, f0, f1, n_new, n_on ont les mêmes lignes de résultats. f1b est la répétition de f1 : comparé au même rejeu, pas rejoué une seconde fois.
- Nouvel en-tête en ligne 1, ancien en commentaire en ligne 2 (« # ancien en-tête, empreinte périmée : ... »). Le calcul d'écarts saute toutes les lignes « # » : relu après coup, +4,4 ± 3,0 et +3,9 ± 2,1, inchangés.
- Un script qui saute une seule ligne d'en-tête doit maintenant en sauter deux.
- Non touchés : ref_g et n_ref (`f86dd9f4fd`, binaire du dépôt) ; d.csv (`3ba89f80ef`, une partie d'une copie de débogage supprimée, à ne pas utiliser).

## 3. Commandes des comptages
Depuis `ag/vitesse/mes`, `N` = binaire neuf, 8 adversaires = `Vex;Evelynn;Nasus;Kai'Sa;Lillia;Rengar;Diana;Irelia` :
```text
$ RB_JOURNAL=../r1/ja RB_JOUEUR_A=g:1:h_sortie=1 $N b1.json 40 331000000 g:1 "<8 adversaires>" ../r1/on_g.csv 2
320 parties, 0 erreurs
$ diff -rq ja ../r1/ja
(aucune différence, 320 journaux)
$ python3 compte_sorties.py jn          (sans le réglage)
0 activations : 0 en combat, 0 sans combat
$ python3 compte_sorties.py ../r1/ja    (avec)
600 activations : 410 en combat, 190 sans combat
sans combat, sans point ensuite : 78 (fenêtre de 12 lignes), 77 (jusqu'à la fin du tour)
exemples : ../r1/ja/base_Diana_331000038.txt:56 ../r1/ja/base_Diana_331000070.txt:55 ../r1/ja/base_Diana_331000142.txt:25
```
- **Correction** : le premier relais disait « sans point ensuite dans le tour » pour 78, mais mon script ne lisait que 12 lignes de journal. Sur le tour entier, c'est **77**.
- « Sans combat » : la dernière ligne de showdown avant l'activation est « showdown at », pas « COMBAT at ».

## Limites connues, non corrigées (demande du Lead)
- `src/ai/replique.rs:101` : dans un miroir Akali, l'adversaire simulé décide d'activer sa légende sur une position qui contient ma vraie main. Adversaire simulé trop fort, pas une fuite vers l'IA. Effet non mesuré.
- `src/ai/politique.rs:333` : avec `val=0`, la note de la légende ignore les poids `ev`, `ev_fin` et `ambush` de `SearchAgent`. Sans effet au niveau 8 actuel (`val=1`).

## Choix
- `target` de la copie recompilé aussi, pour ne pas laisser un binaire mal étiqueté.
- `target` neuf et copie de contrôle des sources supprimés après usage (créés par moi) ; `ag/vitesse/r1` gardé (rejeux et journaux).

## Non vérifié
- Tests cargo non relancés : sources identiques à celles que le relecteur a testées.
- Porte complète (`scripts/verifier.sh`), WebAssembly, table dans le navigateur, force au niveau 8.
