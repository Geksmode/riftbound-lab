---
name: ia-valeur
description: Valeur d'une position apprise sur les parties d'un joueur glouton (2026-12-23, `ai::valeur`, réglage `val`) ; comment la réapprendre après une ban list, une extension ou un changement de règle, et ce qui la limite
metadata:
  type: project
---
**Pourquoi** : le niveau 8 cherchait bien et jugeait mal (17 critères additionnés). Plus de calcul ne rapportait plus rien ; mieux juger, si.
Mesures et décisions : `docs/wiki/pages/nuit-2026-12-23.md`. Allumée au niveau 8 seulement (`level_opts`).

**Joueur glouton** (`ai::replique`, `outils::valeur::Glouton`) : à chaque coup, il essaie tous ses coups possibles, finit le tour, note la position au début du
tour suivant et garde le meilleur, dans un seul monde tiré. Environ 0,1 s par partie. Il sert à fabriquer des parties et à mesurer une idée en une minute.

**Modèle** (`rust/src/ai/valeur.rs`, poids `rust/src/ai/valeur_poids.txt`) : chance de gagner du joueur dont c'est le tour, au début de sa phase principale.
- 39 critères par joueur (score, battlefields tenus, unités et Might à la base et au front, runes, runes prêtes, réponses payables, main, cartes jouables…),
  8 croisés (battlefields prenables tout de suite, victoire visible, tenue gagnante adverse…), un poids par carte en jeu et en main (légendes et battlefields
  contrôlés compris), une couche cachée. Une carte jamais vue compte 0 : elle garde ses critères généraux (coût, Might).
- La note rendue est le logit divisé par `PENTE` : même échelle qu'`evaluate`, les autres bonus de l'IA gardent leur sens.

**Réapprendre** (après une ban list, une extension, un changement de règle ou de critères), depuis la racine :
1. `RB_VALEUR=<dossier des modèles> valeur gen <parties> <graine neuve> <k> <sortie.bin> 6` : parties du glouton avec le modèle `<k>.txt` (0 : ancienne note) ;
   30 000 parties en 12 min sur 6 fils, 250 Mo.
2. `python riftbound/engine/texel/fit_valeur.py <dossier>/<k+1>.txt 64 <données.bin> [autres.bin] lambda=0.7` : 3 à 6 min, rien d'autre ne doit tourner (sinon dix fois plus
   long). La perte de contrôle est celle de parties jamais vues. `lambda` : cible du tour suivant plutôt que seul gagnant final (bruit divisé par 5).
3. `valeur duel 1500 <graine neuve> <k+1> <k> meta 6` : 1 min 30, ± 0,7 point. Garder seulement si l'écart dépasse 2 écarts-types.
4. Mulligan : `python riftbound/engine/texel/fit_mulligan.py rust/src/ai/mulligan_poids.txt <données.bin> [autres.bin]` (10 s).
5. Copier le modèle dans `rust/src/ai/valeur_poids.txt`, recompiler, puis les tests séquentiels de la règle 9 au niveau 8.

**Ce qui a compté** (duels de gloutons ; causes non séparées) : +6 points avec les nouveaux critères et 26 000 parties au lieu de 16 000 ; +3 avec 56 000 parties et 48 neurones ;
+2 avec 92 000 et 64. Cible TD seule : +2,0 ± 0,7. Refaire un tour sur autant de parties sans rien changer d'autre n'a rien donné.

**Attention** : `Glouton::new` part des réglages de `level_opts(8)` ; les duels d'une autre version ne se comparent donc pas à ceux du 2026-12-23 (faits avec l'ancien niveau 8 comme
base). `valeur duel` n'écrit que dans la console : noter la commande et le résultat.

**Limites** : le glouton ne prévoit qu'un tour ; ses parties ne sont pas celles d'un humain. Le modèle ne lit ni la défausse, ni les capacités des cartes autrement que
par leur poids. Changer la liste des critères change le format : les anciens modèles et les anciennes données ne se relisent plus.

Related: [[ia-texel]], [[riftbound-search-ai]], [[ia-niveaux]], [[ia-sprt]].
