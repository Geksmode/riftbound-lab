---
titre: Garde-fous automatiques (harness)
resume: ce que les hooks de .claude/ font respecter mécaniquement, contrat de tâche, escalade, worktrees
maj: 2026-12-28
sources: .claude/settings.json, scripts/hooks/, scripts/porte_etat.mjs, .worktreeinclude, https://github.com/walkinglabs/learn-harness-engineering, https://code.claude.com/docs/en/worktrees
---
Principe (« double encodage ») : une règle importante est écrite dans `CLAUDE.md` **et** tenue par un contrôle
mécanique, parce qu'un agent chargé oublie une règle écrite. Ce qui existait déjà : `compare` (Rust ; refuse d'agréger deux
versions du moteur, dont Rust contre Python), l'éditeur qui bloque les cartes non modélisées, `empreinte`, la porte `scripts/verifier.sh`, la CI.

## Hooks de `.claude/settings.json` (Node, donc aussi sous Windows)
| Hook | Fichier | Effet |
|---|---|---|
| SessionStart | `scripts/hooks/demarrage.mjs` | 4 à 6 lignes d'état réel : branche, commits non poussés, porte, worktrees perdus, `etat.md` périmée (> 7 j) |
| PreToolUse (Bash) | `scripts/hooks/porte_push.mjs` | `git push` refusé si du code a changé depuis la branche suivie (ou `origin/main`) et que la porte n'est pas verte **sur ce code**. Branche : `cible` suffit. Vers main : porte complète ici, ou CI verte sur ce commit exact (`gh run list`) ; destination illisible (variable, `--all`) = main |
| permissions.deny | `Bash(pkill -f:*)` | interdit `pkill -f` (il tue le shell de l'agent) |

- « Code » = `riftbound/**/*.{py,mjs,js,html,css,sh}`, `scripts/`, `serveur/*.mjs`, `rust/{src,tests,diff}/`, `rust/{Cargo.toml,Cargo.lock,.cargo/config.toml,build.rs,donnees.txt}` et les données listées dans `rust/donnees.txt` (cartes, decks, réseaux du moteur) ; autres données, résultats, journaux et docs n'exigent rien.
- Code de `riftbound/train|puzzles|replays/` : il faut `verifier.sh table` ou `tout`, entier (sans `RB_PART`, sans `RB_NAV=0`) ;
  le reste : `moteur` ou `tout`. Pour une branche, `cible` remplace les trois ([porte.md](porte.md)). Une porte allégée (`RB_FUZZ` < 200, `RB_RAND` < 30) ne compte pas.
- État : `verifier.sh` appelle `node scripts/porte_etat.mjs ecrire …` à la fin ; il note dans `.claude/state/porte.json`
  (non versionné) l'empreinte du **contenu** des fichiers de code (committer sans rien changer ne la casse pas).
  Lire : `node scripts/porte_etat.mjs etat`.
- Seul l'agent est arrêté : l'utilisateur pousse ce qu'il veut depuis son terminal.
- Relance de fin de session (hook Stop, `arret.mjs`) **retirée le 2026-12-28** à la demande de l'utilisateur : quand deux
  sessions partagent un dossier, elle réclamait à l'une la porte pour le code de l'autre.
- Vérifié le 2026-10-30 (clone Linux) : push bloqué sans porte (code 2), autorisé après porte verte, autorisé après un
  commit du code vérifié, bloqué après modification ; relance de fin unique ; données seules ignorées ; porte allégée refusée.
  **Non essayé sous Windows** (Claude Code y lance les hooks via Git Bash : à confirmer à la première session).

## Contrat de tâche (pour déléguer à un agent et pour toute tâche non triviale)
Avant de coder, écrire : **livrable** (fichiers), **contraintes** (règles de `CLAUDE.md` concernées), **hors périmètre**
(ce qu'on ne touche pas), **critère de fin** mesurable (commande et résultat attendu). Fin = critère vérifié, pas code écrit.

## Escalade
Même erreur deux fois de suite après correction : arrêter d'éditer, montrer la sortie exacte, proposer la cause et le
correctif, attendre l'utilisateur. Pas de troisième essai à l'aveugle.

## Worktrees
- Session isolée ponctuelle : `claude -w <nom>` → `.claude/worktrees/<nom>/`, branche `worktree-<nom>`, nettoyée en sortie
  si rien n'a changé ; `claude -w <nom> --resume` pour reprendre. Préférer ça aux copies faites à la main.
- Un nouveau worktree n'a rien à recopier (`.worktreeinclude` retiré avec PeerJS le 2026-12-30) ; pour le robot du duel : `npm ci` dans `riftbound/relais`.
- `.claude/worktrees/` est ignoré par git. Lister / ranger : `git worktree list`, `git worktree remove <dossier>`, `git worktree prune`.
- Sous-agent isolé : `isolation: worktree` dans l'en-tête d'un rôle de `.claude/agents/` (pas mis par défaut : les
  agents de l'[équipe](equipe.md) ne modifient rien).
