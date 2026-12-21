---
titre: Version PC de la table
resume: même table que GitHub Pages, servie sur le PC de l'utilisateur ; chaque partie et chaque deck est rangé dans un dossier, avec le temps de réflexion
maj: 2026-12-21
sources: riftbound/pc/serveur.py, riftbound/pc/installer.py, riftbound/pc/test_serveur.py, riftbound/train/src.html
---
**Demande (2026-12-21)** : « une version application où tu récupères comment je joue, et tu laisses la GitHub Pages comme ça ».
- **Installée** dans `Documents\Riftbound PC` : `table/` (copie de `train/build`), `parties/`, `decks/`, `corbeille/`. Icône
  « Riftbound PC » sur le bureau : lance `serveur.py` avec `pythonw` s'il ne tourne pas, puis ouvre Brave dans une fenêtre à part.
- **Principe** : le serveur (`127.0.0.1:8790`, ce PC seulement) ajoute à la page un script qui fournit la base que `src.html`
  utilise déjà sur claude.ai (`claude.use("db")`). Même page, même moteur ; `window.RB_PC` distingue la version PC.
- **Temps de réflexion** : champ `tm`, un nombre par coup de `moves`, en millisecondes depuis que la table a rendu la main.
  Une pause loin du PC est comptée : écarter les valeurs extrêmes avant de conclure.
- **Mettre à jour** : `bash riftbound/train/build.sh` puis `python riftbound/pc/installer.py`. Les parties et les decks ne
  sont jamais touchés. Si `serveur.py` a changé, arrêter l'ancien serveur (PID du port 8790).
- **Analyser** : `train_games "<Documents>/Riftbound PC/parties" --frozen` depuis `riftbound/engine`, puis `bilan_parties` et
  `banc_humain` (erreurs marquées). Mettre `RB_ANALYSES` hors du dépôt tant que rien n'est à garder.
- **Séparé de GitHub Pages** : parties et decks enregistrés là-bas ne s'y voient pas ; une partie importée est marquée
  « importée », hors bilan.
- **Parties de l'utilisateur** : servent à analyser son jeu et à corriger l'IA, pas à entraîner le mini-Maia.
- **Vérifié par script** (coups injectés, dans le navigateur intégré) : `test_serveur.py` ; un BO3 de deux manches jusqu'au bout,
  erreur marquée, page rechargée, trois parties rejouées fidèlement par `train_games` ; robots `drapeau`, `atlas2` et `liens`
  verts sur la version GitHub. **Pas vérifié** : `verifier.sh table` en entier, sideboard modifié, decks enregistrés depuis
  l'éditeur, partie jouée par l'utilisateur.
