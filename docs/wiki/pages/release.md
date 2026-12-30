---
titre: Versions (changelog, tag, release)
resume: comment publier une version numérotée du labo, ce que le tag déclenche, et pourquoi la version n'est pas dans Cargo.toml
maj: 2026-12-29
sources: CHANGELOG.md, scripts/release.py, .github/workflows/docker.yml, .github/workflows/ci.yml, https://github.com/suiteterritoriale/messages/blob/main/bin/release.py
---
Demande de l'utilisateur (2026-12-29) : « suit le système de release comme ce repo https://github.com/suiteterritoriale/messages ».

**À chaque PR** qui change quelque chose de visible : une ligne sous « Non publié » dans `CHANGELOG.md` (Ajouté, Modifié,
Supprimé, Corrigé, Sécurité), avec le numéro de PR s'il est connu. Pas de ligne pour le wiki, les mesures ou un refactor.

**Publier une version**
1. `python3 scripts/release.py -k m -n` montre le numéro et les notes ; sans `-n`, crée la branche `release/X.Y.Z` depuis
   `origin/main`, date la section et committe `🔖(minor) version X.Y.Z`. Rien n'est poussé.
2. Le script affiche la suite : pousser la branche, PR (brouillon), puis après la fusion et la CI verte de main, tag
   `vX.Y.Z` et release GitHub avec les mêmes notes. Commit, push, PR, tag et release : accord de l'utilisateur à chaque fois.

`-k p` (patch) : corrections seulement. `-k m` (minor) : nouveautés. `-k mj` (major) : sur décision de l'utilisateur.

**Ce que le tag déclenche** : `docker.yml` publie les trois images (table, `relais-`, `comptes-`), `X.Y.Z` et `X.Y` ; `latest` reste le dernier build de main dont la CI est verte. La CI
complète ne repart pas (déjà jouée sur ce commit de main). GitHub Pages ne dépend pas des versions : il suit main.

**Version affichée** : page Réglages, ligne « Version » (`0.1.0 · <commit>`). `build.sh` lit le dernier titre daté de
`CHANGELOG.md` (`release.derniere`) et le pose dans `BUILD.version` ; entre deux versions, le commit fait la différence.

**Écarts avec le dépôt suivi**
- La version vit seulement dans `CHANGELOG.md`. `rust/Cargo.toml` entre dans l'empreinte du moteur
  (`riftbound/train/engine_id.sh`) : y monter la version ferait croire à un nouveau moteur (parties enregistrées signalées
  « moteur différent », résultats de simulation qui ne se comparent plus) sans que le jeu ait changé. Il reste à `0.1.0`.
- Le script part de `origin/main` et n'exige pas d'être sur `main` : le travail se fait dans des worktrees.
- Il ne pousse jamais et ne pose pas de question, pour qu'un agent puisse le lancer.
