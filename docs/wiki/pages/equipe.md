---
titre: Équipe d'agents (session principale + sous-agents)
resume: qui fait quoi, protocole commun des agents, comment déléguer et intégrer leur travail
maj: 2026-12-28
sources: .claude/agents/, décisions de l'utilisateur du 2026-12-23
---
**Principe** (décidé le 2026-12-23) : la session principale parle à l'utilisateur, découpe, **écrit le code** et lance la porte.
Les agents cherchent, mesurent et relisent ; ils rendent un rapport et ne modifient rien. Ce sont des sous-agents de
Claude Code (`.claude/agents/<nom>.md`), chargés au démarrage d'une session. Missions en cours : `docs/MISSIONS.md`.

| Agent | L'appeler pour | Modèle |
|---|---|---|
| `cartes` | carte à modéliser, bug d'interaction, fidélité aux règles | Opus |
| `ia` | erreur de l'IA, idée de réglage, plans par légende | Opus |
| `simulation` | mesurer : `sprt`, `exp_search`, `compare` | Sonnet |
| `design` | interface, téléphone, textes, robots du navigateur | Sonnet |
| `retex` | relire un travail ou un chiffre avant de l'annoncer | Opus |

## Déléguer (session principale)
- Donner un contrat : question ou livrable, fichiers de départ, hors périmètre, critère de fin mesurable.
- Une recherche simple ou un seul fichier à lire : le faire soi-même.
- Recherches indépendantes : en parallèle. **Travail lourd** (`sprt`, `exp_search`, `cargo build`, `cargo test`, robots) :
  un seul à la fois sur ce PC, toutes sessions et tous worktrees compris. La **porte** fait exception : elle se partage le PC toute
  seule, une par worktree ([porte](porte.md)) ; ne pas en lancer pendant une mesure.
- Mesure de plus de 10 minutes : la session principale la lance en arrière-plan. Pendant une mesure, ne pas toucher à `rust/`
  ni compiler : les agents partagent ce worktree.
- Avant `design` : construire la table et installer Playwright dans ce worktree ([porte](porte.md)).
- Résultats à garder : la session principale les ajoute aux `results*.json`.
- Enchaînement type : `cartes` ou `ia` trouve la cause → la session principale corrige → `simulation` ou `design` mesure → `retex` relit.
- Vérifier soi-même un rapport qui contredit un fait établi. Seule la session principale committe, pousse et met à jour le wiki.

## Protocole commun (chaque agent)
1. Les règles de `CLAUDE.md` s'appliquent. Lis seulement les pages utiles à ta tâche.
2. Ne modifie, ne committe et ne pousse rien. Le shell sert à lire, compiler, mesurer et tester. Fichiers temporaires et
   résultats de mesure (`RB_OUT_DIR`) : hors du dépôt.
3. Avant un travail lourd, vérifie qu'aucun autre ne tourne : liste les processus et leur ligne de commande, cherche `verifier`,
   `cargo`, `sprt`, `exp_search`, `verif_`. Sinon arrête-toi et dis-le.
4. Arrête tes processus par leur PID. Même erreur deux fois : arrête-toi et montre la sortie exacte.
5. Tâche ambiguë : rends la question au lieu de deviner.
6. Rapport en français, réponse d'abord : ce qui est établi (avec `fichier:ligne`, règle ou commande et sa sortie), ce qui est
   supposé, ce qui n'a **pas** été vérifié.

## Limite
« Ne modifie rien » est garanti par l'absence des outils Edit et Write, pas pour le shell, qui reste une consigne : regarder
`git status` après chaque agent.

## Historique
Du 2026-10-07 au 2026-12-23 : sessions tmux pilotées par un chef qui ne codait pas (`scripts/equipe.sh`, `.claude/chef.md`, supprimés,
dans l'historique git). Bilan : `riftbound/retex/retex-equipe-iteration1.md`.
