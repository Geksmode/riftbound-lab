---
name: ia-repartition-degats
description: 2026-12-30 : en combat, l'IA (niveaux 1 à 10) choisit qui reçoit ses dégâts (réglage `degats`) au lieu de suivre l'ordre d'arrivée en jeu ; anciennes parties rejouées comme avant ; niveau 10 gardé par deux tests de non-infériorité, niveau 8 par un seul, sans confirmation (décision de l'utilisateur)
metadata:
  type: project
---
**Demande** (2026-12-30) : « pourquoi quand on est à égalité, l'IA tue la cible la plus faible might alors qu'il peut se débarrasser de
l'unité avec la plus grosse might ? », puis « oui, corrige ».

**Cause :** `Game::assign_damage` ne posait la question `damage_pick` qu'au joueur humain. Pour l'IA, les dégâts suivaient l'ordre
d'arrivée en jeu des unités (Tank d'abord, Backline à la fin) : 4 dégâts contre une 3 et une 4 tuaient la 3 si elle était arrivée d'abord.

**Correction :**
- `Agent::assigns` : l'IA reçoit la même question que l'humain (465.2.c). Allumé par le réglage `degats` à tous les niveaux
  (`ai::level_opts`), et par `Joueur::degats` pour les niveaux 9 et 10, dont le réseau n'a pas appris cette question.
- Réponse (`heur.rs`, `meilleure_repartition`) : le groupe d'unités de plus grande valeur (`cards_helpers::value`) que les dégâts
  tuent en entier ; une unité sous Counter Strike ne compte pas. Les simulations répartissent de la même façon.
- Sans : « niv8@degats=0 », « niv10@degats=0 ». Tutoriel (niveau 0) et IA sans réglages (`old`, `turn`) : inchangés.
- Parties d'avant : leur journal n'a pas de `damage_pick`, `ScriptAI` garde l'ancienne répartition. Sans cette protection, 15 parties
  sur 40 enregistrées avec l'ancien moteur ne se rejouaient plus ; avec, 40 sur 40.
- Limite : la valeur est une note simple (Might et coût) ; elle ignore les effets de mort et les unités temporaires.

**Trouvé au passage :** la suite de tour prévue par l'IA n'était pas enregistrée quand un coup avait une cible (`Value::Map` absent de
`coup_json`). Après un rechargement, 29 reprises sur 480 divergeaient (niveau 6) ; 0 sur 480 maintenant.

**Force** (règle 10, [[ia-realisme]] : deux tests de non-infériorité par niveau, decks `defaut`) :
- Niveau 10 : **garde** deux fois (120 paires, graines 832000000 ; 104 paires, graines 834000000). Ne fait pas perdre ; gain non démontré.
- Niveau 8 : **garde** une fois (456 paires, graines 831000000) ; second test, sur graines neuves, pas fait.
- **Décision de l'utilisateur** (2026-12-30, « on garde tout ») : `degats` reste allumé à tous les niveaux, sans attendre le second test du niveau 8.

Tests : `rust/tests/repartition.rs`, `rejeu_question.rs` (`partie_d_avant_la_repartition_des_degats`), `reprise.rs`.

Related: [[ia-realisme]], [[ia-sprt]], [[ia-banc-erreurs]].
