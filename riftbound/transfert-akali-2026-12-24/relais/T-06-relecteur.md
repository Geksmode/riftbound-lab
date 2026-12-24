---
task_id: T-06
from: relecteur
to: lead
status: ready
output: T-06-relecteur.md (ce fichier) ; aucun fichier du dépôt ni de la copie modifié
evidence: cargo test --release --test sortie --test golden : 2 + 2 passed ; tests/sortie.rs lié à l'ancienne bibliothèque du dépôt : 0 passed, 2 FAILED
  sans le réglage, dépôt contre copie : 480 parties glouton (graines 341000000) et 8 parties niv8 (graines 342000000), CSV et journaux identiques
  empreinte : MD5 des sources livrées = 373890f288 (build.rs et recalcul Python), le relais annonce 3ab895f873
done_check: fail: 65/100, contrôle obligatoire « sources » raté (empreinte du moteur fausse dans le relais ; le code, lui, passe)
open_questions:
  1. Garder h_sortie au niveau 8 ? Aucun test sprt ; surcoût mesuré ici 54 s -> 93 s pour 8 parties (machine chargée), contre 57 -> 76 s dans le relais.
  2. Joueur rapide : accepter les sorties qui abandonnent un battlefield sans adversaire, sans point ensuite ?
  3. T-04 porte la même empreinte 3ab895f873, qui est celle de l'essai d'avant T-01 : ne pas regrouper ses chiffres avec ceux de T-01.
---
# T-06 : relecture de T-01 (`h_sortie`)

**Verdict : À CORRIGER, 65/100.** Le code remplit la tâche et je n'y ai trouvé aucun défaut bloquant. Le refus vient d'une affirmation fausse du relais, sur un contrôle obligatoire noté 0 ou 35. Correction courte, sans toucher à la logique.

## Notes
| Contrôle | Note | Fichier:ligne | Ligne citée |
|---|---|---|---|
| sources (obligatoire) | 0/35 | T-01-developpeur.md, dernière ligne | « Le moteur change d'empreinte (`f86dd9f4fd` -> `3ab895f873`) » |
| done_check | 30/30 | tests/sortie.rs:81-84, :92-96 | - |
| conventions | 20/20 | - | - |
| safety (obligatoire) | 15/15 | - | - |

### Pourquoi « sources » est à 0
- Les sources livrées ont l'empreinte `373890f288` (compilation neuve, et recalcul indépendant avec la recette de `build.rs`).
- `3ab895f873` est l'empreinte exacte de l'**essai précédent** (`scratchpad/sortie/lab/rust/src`, et `ag/bo3/lab/rust/src`, utilisé par T-04).
- Le binaire de la copie (`target/release/banc_deck`, 09:06:12) porte cette vieille empreinte, donc aussi les CSV de mesure faits avec lui.
- Cas concret d'échec : deux moteurs différents (essai et T-01) portent la même étiquette. `compare` se fie à elle et accepterait de regrouper leurs chiffres, ce que la règle 2 interdit.
- Les chiffres restent bons : avec une compilation neuve, je retrouve ligne pour ligne `new_g`, `on_g` (320 parties) et `f1` (640 parties). Seul l'en-tête diffère.
- Cause de l'étiquette périmée : non trouvée. Hypothèse : script de compilation non relancé par cargo dans un `target` recopié.

## Corrections
Obligatoires :
1. Recompiler la copie dans un `target` neuf, vérifier que l'en-tête du CSV donne `373890f288`, puis corriger l'empreinte dans le relais.
2. Refaire ou réétiqueter les CSV de `ag/vitesse/mes` marqués `3ab895f873` avant tout regroupement.

Conseillées, non bloquantes :
3. `src/ai/replique.rs:101` avec `h_sortie` : au niveau 8, `rep.tour` fait chercher la réponse adverse sans voir ma main (`rep_voit` éteint), mais `regler(&mut cur)` appelle `capacite_legende` sur `cur`, qui contient ma vraie main. L'adversaire simulé devine donc mes réactions quand il décide d'activer sa légende (miroir Akali). Ce n'est pas une fuite vers l'IA ; c'est un adversaire simulé trop fort. Trouvé à la lecture, effet non mesuré.
4. `src/ai/politique.rs:333` : la note repart de `conf().ev` et ignore les poids propres à `SearchAgent` (`ev`, `ev_fin`, `ambush`). Sans effet avec `val` non nul (niveau 8 actuel) ; écart avec « niv8@val=0,h_sortie=1 ».
5. Le réglage n'est décrit nulle part dans `docs/wiki` : à ajouter lors de l'intégration.

## Points demandés
- **Fuite, Glouton** : aucune trouvée. La décision « focus » passe par une copie `determinize` (valeur.rs:75-78). La copie garde l'état du RNG de la vraie partie, comme le faisait déjà la décision « main » : défaut ancien, pas ajouté ici.
- **Fuite, niveau 8** : aucune trouvée. Les simulations partent de mondes tirés (`one`, `racine`), et `tie_break`, seul appel direct sur la vraie partie, utilise `react_cartes` (recherche.rs:396).
- **Compteurs et RNG** : compteurs rendus après les essais, erreur comprise ; essais sur des copies. Le test compare état et compteurs à chaque décision.
- **`val` posé par `Glouton::new`** : sans effet sur les anciens réglages. `val` n'est lu que par `SearchAgent::new` (recherche.rs:161) et `capacite_legende`. Confirmé en parties avec g:0, le seul cas où la valeur change (1 -> 0) et que le relais n'avait pas testé.
- **Carte ou légende** : la légende est comparée au coup de `react_cartes` ; à égalité, ce coup. La question est reposée à la fenêtre suivante.
- **Unité choisie** : elle est dans le coup lui-même. Avec `RB_LAZY_CHECK=1`, 40 parties sans écart entre liste complète et liste à la demande. La prévision peut différer de la vraie partie, car un autre monde est tiré à chaque décision.
- **Texte et règles** : [Action], à son tour, showdown ouvert, cible au battlefield du showdown (pool.rs:145-221, non modifié). Dans les journaux : 600 activations, 0 au tour adverse.
- **Limite** : les essais finissent le tour aussitôt ; une seconde attaque avec l'unité redressée (légende [Empowered]) n'est pas vue. Documenté pour l'essentiel dans le code.

## Preuves
Compilations dans `scratchpad/ag/relecture-target`, 2 processus au plus. Aucune copie `mktemp` créée. Mesures dans `scratchpad/ag/relecture-mes`.
```text
cargo test --release -j 2 --test sortie --test golden        2 passed ; 2 passed
tests/sortie.rs lié à la bibliothèque du dépôt (ancien code)  0 passed ; 2 failed (sortie.rs:83 et :96)
12 parties « ia » de golden.txt rejouées par `trace --ia`     12 empreintes identiques
10 autres cibles citées par le relais                         toutes vertes
banc_deck, 20 x 8, graines 341000000, dépôt puis copie :
  g:0 | g:1 | g:1:choix=1,mull3=0                             160 parties chacun, CSV et journaux identiques
banc_deck, 8 parties niv8@plan=leg1, graines 342000000        CSV et journaux identiques
RB_JOUEUR_A=g:1:h_sortie=1, 320 parties, graines 331000000    600 activations par P0 (0 sans le réglage)
écarts recalculés depuis les CSV                              +4,4 ± 3,0 et +3,9 ± 2,1 : conformes au relais
```
« CSV identiques » s'entend hors première ligne, qui porte l'empreinte du moteur.

## Non vérifié
- Répartition 410 / 190 / 112 et « 78 sorties qui abandonnent un battlefield » : aucune commande citée dans le relais, non recalculés.
- Comportement avec d'autres légendes : 32 parties glouton des deux côtés sans erreur, journaux non relus.
- Force au niveau 8, porte complète (`scripts/verifier.sh`), WebAssembly, table dans le navigateur.
- Temps : machine chargée (charge 15 à 20), chiffres indicatifs.
