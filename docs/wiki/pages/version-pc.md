---
titre: Version PC de la table
resume: même table que GitHub Pages, servie sur le PC de l'utilisateur ; chaque partie et chaque deck est rangé dans un dossier, avec le temps de réflexion
maj: 2026-12-23
sources: riftbound/pc/serveur.py, riftbound/pc/installer.py, riftbound/pc/test_serveur.py, riftbound/train/src.html
---
**Demande (2026-12-21)** : « une version application où tu récupères comment je joue, et tu laisses la GitHub Pages comme ça ».
- **Installée** dans `Documents\Riftbound PC` : `table/` (copie de `train/build`), `parties/`, `decks/`, `corbeille/`. Icône
  « Riftbound PC » sur le bureau : lance `serveur.py` avec `pythonw` s'il ne tourne pas, puis ouvre Brave dans une fenêtre à part.
- **Principe** : le serveur (`127.0.0.1:8790`, ce PC seulement) ajoute à la page un script qui fournit la base que `src.html`
  utilise déjà sur claude.ai (`claude.use("db")`). Même page, même moteur ; `window.RB_PC` distingue la version PC.
- **Temps de réflexion** : champ `tm`, un nombre par coup de `moves`, en millisecondes depuis que la table a rendu la main.
  Une pause loin du PC est comptée : écarter les valeurs extrêmes avant de conclure.
- **Niveau** : 10 au premier lancement (2026-12-30) ; une installation d'avant passe de 8 à 10 une seule fois (`pc-niv10`), puis le choix est respecté.
- **Mettre à jour** : `bash riftbound/train/build.sh` puis `python riftbound/pc/installer.py`. Les parties et les decks ne
  sont jamais touchés. Si `serveur.py` a changé, arrêter l'ancien serveur (PID du port 8790).
- **Version installée (2026-12-23)** : moteur `009487737b` (niveau 8 de la [nuit du 23](nuit-2026-12-23.md)). Essayée d'abord sur une copie (`installer.py <dossier>`, serveur sur un autre
  `RB_PC_PORT`) : 18 parties sur 18 reprises dans la page, partie arrêtée au mulligan continuée jusqu'au bout. Avant : `1a3ec80447`, à reconstruire depuis le commit `12b6fb7`.
- **Analyser** : `train_games "<Documents>/Riftbound PC/parties" --frozen` depuis `riftbound/engine`, puis `bilan_parties` et
  `banc_humain` (erreurs marquées). Mettre `RB_ANALYSES` hors du dépôt tant que rien n'est à garder.
- **Mulligan de l'IA au journal (2026-12-22)** : ligne `["m", places rendues, "mulligan", taille de la main]` du champ `ai` (`tg_mulligan`,
  `ScriptAI::mulligan`). Avant, `mull2` rendait 17 des 18 parties de l'utilisateur impossibles à rejouer. Partie sans « m » : ancien mulligan
  (`mull2=0`), et indices inchangés ; 18 sur 18 fidèles. Limite : une partie jouée le 2026-12-22 sur GitHub Pages avec `mull2` mais sans « m » s'écarte.
- **Guide personnel** : `guide_akali.md` dans le dossier d'installation remplace le guide Akali de la table à chaque mise à jour. Le dépôt est
  public : la liste de tournoi de l'utilisateur et son plan de side restent sur son PC, jamais dans un commit.
- **Séparé de GitHub Pages** : parties et decks enregistrés là-bas ne s'y voient pas ; une partie importée est marquée
  « importée », hors bilan.
- **Parties de l'utilisateur** : servent à analyser son jeu et à corriger l'IA, pas à entraîner le mini-Maia.
- **Vérifié** : porte `tout` verte le 2026-12-21 (46 robots, sur la version GitHub de la page) ; `test_serveur.py` ; quatre BO3 joués par l'utilisateur,
  enregistrés et rejoués fidèlement. **Pas vérifié** : decks enregistrés depuis l'éditeur de la version PC.
