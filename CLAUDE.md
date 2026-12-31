# Riftbound LAB : instructions pour les agents

Labo Riftbound TCG de **thanh huy** (GitHub Geksmode) : cartes et règles, moteur de règles fidèle avec toutes les cartes
modélisées, IA, simulations, table d'entraînement jouable dans le navigateur, replays, retex. Créé pour que n'importe quel
agent reprenne le travail sans rien redemander.

**Contexte minimal : commence par `docs/wiki/index.md`** (table « par tâche »), puis ouvre seulement les pages utiles.
Ne lis pas des dossiers entiers. Conventions du wiki : `docs/wiki/WIKI.md`. Après un résultat, une décision ou un changement
durable : mets à jour la page concernée, l'index et `docs/wiki/log.md`, puis `python3 scripts/wiki_lint.py`.

## L'utilisateur
- Écris-lui **en français**, simplement, en commençant par la réponse.
- Il joue **Akali** (liste « Akali Heron » de Gorica, variante G2) contre **LeBlanc** (IQ#5) et Master Yi. Objectif :
  optimiser ses decks et ses plans de jeu à partir de données empiriques, et s'entraîner contre l'IA.
- Il veut des réponses **factuelles et justes** : pas de simplification du moteur (« il faut savoir modéliser toutes
  les cartes »), pas de chiffre sans intervalle.

## Règles permanentes (décidées par l'utilisateur, ne pas les re-discuter)
1. **Retex** = revue autocritique factuelle (ce qui tient, ce qui était surévalué, les biais, ce qu'on change), pas une
   collecte de comptes rendus de tournoi. Voir `docs/memoire/retex-method.md`.
2. **Simulations** : toujours rejouer une option retenue sur des graines **neuves** avant de l'annoncer ; ne jamais
   regrouper des configurations jouées sur les mêmes graines comme si elles étaient indépendantes ; donner l'intervalle
   (± écart-type) et dire « on ne sait pas » sous 2 écarts-types. Ne jamais agréger des chiffres de deux versions du moteur :
   comparer et regrouper avec `rust/target/release/compare`, qui refuse ces cas (le moteur Rust, suffixe de version `-rust`, n'est jamais agrégé avec le moteur Python) (`docs/wiki/pages/resultats.md`).
3. *(supprimée le 2026-10-10 : plus de replays systématiques après chaque simulation ; `add_replays` reste disponible sur demande.)*
4. **Cartes non modélisées** : une carte absente du registre (`rust/src/cards.rs`, `registry().impls`) est bloquée dans l'éditeur de deck. Ne jamais
   enregistrer une carte avec un effet partiel ou approximé ; une carte bloquée vaut mieux qu'une carte fausse.
5. **Vault** : le vault du projet est `docs/vault/` (notes Obsidian en français, liens `[[...]]`). Le vrai vault de
   l'utilisateur est sur son PC (Obsidian « Cerveau », dossier `20 Projets\Riftbound\`) : n'y écrire que s'il le
   demande lui-même. Chiffres remplacés → `docs/vault/Chiffres périmés.md`.
6. **Règles au plus près** : en cas de doute sur une carte, appliquer la lecture la plus fidèle aux Core Rules
   (`riftbound/rules/source/core_rules_2026-07-16.txt`) et la citer. Ex. Deathgrip : deux cibles obligatoires (355.8).
7. **Ne dis « testé »** que pour un chemin joué de bout en bout dans une vraie partie (navigateur compris pour la table).
   Pour la table, distingue « vérifié par robot (toucher simulé) » et « essayé sur un vrai téléphone » (retex 2026-10-09).
8. **Tests de l'IA sur des decks variés** (2026-10-10) : `exp_search ... defaut`, environ 80 paires ; plus d'Akali contre
   LeBlanc par défaut, seulement sur demande ou pour un plan propre à ces decks (`docs/memoire/ia-tests-decks-varies.md`).
9. **Garder un réglage de l'IA** (2026-10-20) : seulement s'il apporte **+2 points ou plus, démontré** par le test séquentiel
   `rust/target/release/sprt` (H0 50 %, H1 52 %, 5 % / 5 %), puis confirmé par un second test sur des graines neuves.
   80 paires d'`exp_search` = simple coup d'œil. Durées et détails : `docs/memoire/ia-sprt.md`.
10. **Réalisme de l'IA** (2026-10-29) : un réglage qui corrige des erreurs **marquées par l'utilisateur** sur la table
   (bouton « Erreur de l'IA », vérifié sur ces positions avec `rust/target/release/banc_humain`) est gardé, même sans
   gain de victoires, s'il **ne fait pas perdre** : test séquentiel de non-infériorité (`RB_SPRT_H0=0.485 RB_SPRT_H1=0.50
   sprt`, « garde ») puis confirmé sur des graines neuves. Les erreurs jugées par la note automatique du banc
   ne comptent pas (elle se trompe sur ce qui fait gagner). Détails : `docs/memoire/ia-realisme.md`.
11. **Sous-agents** (2026-11-24) : choisir le modèle selon la tâche pour économiser les tokens : un modèle léger
   (Sonnet, Haiku) pour le travail mécanique ou de recherche, le plus fort seulement pour ce qui exige un jugement fin
   (architecture, débogage difficile, fidélité aux règles).
12. **Tester seulement ce qui est touché** (2026-12-30) : page ou design → la page et ses robots ; carte ou règle → les tests
   de cartes et du moteur ; textes ou docs → `wiki_lint`. Mesurer l'IA (`sprt`, `exp_search`, `banc_humain`) **seulement si le
   changement touche l'IA**, et au seul niveau concerné : jamais les niveaux 8 et 10 par réflexe. Pendant le travail, lancer le
   test ou le robot visé ; `scripts/verifier.sh cible` une fois, à la fin. La CI joue le reste.

## Conventions
- Moteur : **Rust** (`rust/`, depuis le 2026-11-24 ; le moteur Python est supprimé, dernier état : étiquette git
  `moteur-python-final`), aucune dépendance, compilé en natif (outils, simulations) et en WebAssembly (table). Même
  graine = même partie : jamais d'ordre de `HashMap` ou de `HashSet` qui compte. Une carte = une entrée
  `r.card(Impl { ... })` dans `rust/src/cardsets/` ; les numéros de règle sont cités en commentaire. Non-régression :
  `rust/tests/golden.rs` (312 journaux figés ; une partie refigée après une correction de règle est comparée ligne à ligne avant). Les petits scripts qui ne jouent pas de
  parties (wiki, listes de paquets, base de cartes) restent en Python. Contrat et conventions : `docs/memoire/portage-rust.md`.
- Changement visible (table, IA, cartes, outils) : une ligne sous « Non publié » dans `CHANGELOG.md`. Publier une version :
  `docs/wiki/pages/release.md`.
- Avant de pousser une **branche** : `scripts/verifier.sh cible` vert (seulement ce que touchent les fichiers modifiés). Avant
  **main** : tout doit être vert, par la CI GitHub sur ce commit exact ou par `scripts/verifier.sh` ici (tests, fuzz de chaque paquet, parties aléatoires,
  build et partie jouée dans un navigateur ; `docs/wiki/pages/porte.md`). Commandes et carte du dépôt : `docs/wiki/pages/depot.md`.
- Les résultats de simulation d'avant le 2026-10-06 sont périmés (énergie flottante) : les remesurer avant de les citer.
- Processus de fond (serveur http, relais des duels) : les arrêter par leur PID enregistré, jamais `pkill -f` (il tue ton propre shell).
- Avant de committer sur la branche de travail : vérifier si la PR précédente est fusionnée (`git log origin/main`) ; si oui,
  repartir de `origin/main` (une PR fusionnée ne reçoit plus rien).
- Travail en équipe (session principale qui code + sous-agents qui cherchent, mesurent, relisent) : `docs/wiki/pages/equipe.md`, missions : `docs/MISSIONS.md`.

- Partie ou test `sprt` qui n'avance plus : rejouer les graines une par une avec une limite de temps pour isoler la
  fautive, puis chronométrer chaque décision avant de corriger (coup répété sans fin, ou une seule décision très lente :
  les deux ont existé, `rust/tests/boucle.rs`). Ajouter la graine à ce test (retex 2026-12-01).

## Garde-fous (hooks de `.claude/`, détail : `docs/wiki/pages/harness.md`)
- Un `git push` de code est refusé tant que la porte n'est pas verte sur ce code (`cible` pour une branche ; vers main, porte
  complète ou CI verte).
- Fin de session avec du code non vérifié (plus de hook depuis le 2026-12-28) : lance la porte, ou dis clairement ce qui n'est pas vérifié.
- Tâche non triviale : écris d'abord le contrat (livrable, contraintes, hors périmètre, critère de fin mesurable).
- Même erreur deux fois de suite : arrête d'éditer, montre la sortie exacte, propose la cause, attends l'utilisateur.
- Fin de travail : mets à jour `docs/wiki/pages/etat.md` (date `maj`) si l'état du projet a changé.
