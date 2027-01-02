# Index du wiki Riftbound LAB

Point d'entrée de toute session. Conventions : [WIKI.md](WIKI.md). Journal : [log.md](log.md). Règles permanentes : `CLAUDE.md`.

## Par tâche : lis seulement ces pages
| Je dois… | Lire |
|---|---|
| savoir où en est le projet | [pages/etat.md](pages/etat.md) |
| trouver un fichier, lancer tests ou build | [pages/depot.md](pages/depot.md) |
| comprendre les couches du code, refondre, optimiser | [pages/architecture.md](pages/architecture.md) |
| intégrer une branche, vérifier avant de pousser | [pages/porte.md](pages/porte.md) |
| installer ou mettre à jour le serveur (Docker, duels en ligne) | `docker/DEPLOIEMENT.md`, [pages/duel.md](pages/duel.md) |
| publier une version, tenir le changelog | [pages/release.md](pages/release.md) |
| modéliser une carte ou déboguer une interaction | `riftbound/engine/README.md` (moteur en Rust : `rust/src/cardsets/`), [conventions Rust](../memoire/portage-rust.md), `riftbound/engine/cardsets/GUIDE.md` (écrit pour l'ancien moteur Python), [moteur](../memoire/riftbound-engine.md), [Radiance](pages/radiance.md) |
| travailler sur l'IA ou les plans | [recherche de l'IA générale](../memoire/riftbound-search-ai.md), [plans](../memoire/riftbound-gameplans.md), [IA tempo](../memoire/riftbound-tempo-ai.md), [valeur apprise](../memoire/ia-valeur.md), [auto-jeu](pages/autojeu.md), [réglage Texel des poids](../memoire/ia-texel.md), [banc d'erreurs de cible et de timing](../memoire/ia-banc-erreurs.md), [répartition des dégâts de combat](../memoire/ia-repartition-degats.md), [10 niveaux de la table](../memoire/ia-niveaux.md), [plans par légende](../memoire/plans-par-legende.md) (fiches `riftbound/gameplans/legendes.md`), [LeBlanc réel](../memoire/leblanc-real-play.md), [parties](../memoire/riftbound-train-games.md) |
| analyser les parties de l'utilisateur | [pages/parties.md](pages/parties.md), [revue graphique](pages/revue.md) |
| comparer ou regrouper des résultats, garder un réglage de l'IA | [pages/resultats.md](pages/resultats.md), [test séquentiel](../memoire/ia-sprt.md), [réalisme](../memoire/ia-realisme.md) |
| lancer une simulation ou un retex | [méthode retex](../memoire/retex-method.md), [manager](../memoire/riftbound-manager.md) |
| toucher la table, le menu, l'éditeur de deck | [table](../memoire/riftbound-training-table.md), [éditeur](../memoire/riftbound-deckbuilder.md), [client](pages/client.md), [design](pages/design.md), [téléphone](pages/telephone.md), [effets et scènes](pages/effets.md), [Sehuy](pages/sehuy.md), [publication](pages/publication.md), [tutoriel](pages/tutoriel.md), [version anglaise](pages/anglais.md) |
| coordonner des agents | [pages/equipe.md](pages/equipe.md), `docs/MISSIONS.md` |
| comprendre un hook qui bloque, contrat de tâche, worktrees | [pages/harness.md](pages/harness.md) |
| connaître le jeu, les règles, la méta | `docs/vault/Riftbound - Accueil.md` (index du vault), `riftbound/rules/` |
| reprendre le compte, la routine, les artefacts | `docs/REPRISE.md` (§2 artefacts, §3 publication, §4 routine) |

## Pages du wiki
- [État du travail](pages/etat.md) : fait, en cours, à faire (2027-01-02)
- [Historique](pages/historique.md) : ce qui a été fait avant le 2026-12-20, texte d'époque
- [Carte du dépôt et commandes](pages/depot.md) : dossiers, tests, build
- [Architecture](pages/architecture.md) : couches du code et leur règle, refonte du 2026-12-18 et accélération du 2026-12-30 (fait, mesuré, restant), où ranger un nouveau code
- [Audit d'architecture du 30 décembre](pages/audit-architecture-2026-12-30.md) : ce qui a changé depuis le 18 décembre, six défauts, tous corrigés (version du moteur, réglages mal écrits, image Docker sans tests, moteur trop lourd, couches, `src.html` et vieilles parties)
- [Équipe d'agents](pages/equipe.md) : qui fait quoi, protocole commun, délégation
- [Garde-fous automatiques](pages/harness.md) : hooks (push, démarrage), contrat de tâche, escalade, worktrees
- [Design de la table](pages/design.md) : décisions visuelles de l'utilisateur, boutons, décors des battlefields, robot de l'accueil
- [Téléphone](pages/telephone.md) : jouer au doigt (carte puis cible, appui long, rien ne couvre la base), place des encarts, menu sans défilement, robots
- [Client](pages/client.md) : navigation commune, page Cartes, S'entraîner, Réglages, comment ajouter un écran, ce qui n'existe pas (amis en ligne)
- [Effets et scènes de match](pages/effets.md) : animations du plateau, scènes de tournoi, BO3 et duel, sons, règle « pas slopesque »
- [Sehuy, l'adversaire](pages/sehuy.md) : l'ours qui incarne l'IA adverse, ses dessins, ses niveaux, où le mot « IA » reste
- [Arts alternatifs et jetons](pages/arts.md) : choisir l'illustration d'une carte (OVN, alt, signées, K/DA), images des jetons, ajouter une extension
- [Versions](pages/release.md) : `CHANGELOG.md`, `scripts/release.py`, tag `vX.Y.Z`, image Docker numérotée
- [Publication de la table](pages/publication.md) : Pages, artefact, pièges
- [Chiffres versionnés](pages/resultats.md) : version du moteur dans chaque résultat, `compare`
- [Comptes](pages/comptes.md) : login et mot de passe sans email, serveur Docker à part, ce qui suit d'un appareil à l'autre, sécurité
- [Duel entre amis](pages/duel.md) : room avec code, relais WebSocket sur le serveur, coupures, BO1 / BO3, ce qui est testé et ce qui ne l'est pas
- [Match BO1 / BO3 et sideboard](pages/match.md) : règles du match, code, choix de l'IA, mode Tournoi (bilan, historique, temps de réflexion)
- [Tutoriel « Apprendre à jouer »](pages/tutoriel.md) : partie guidée pas à pas pour débutants complets (12 leçons, 6 défis, zones surlignées, focus et priorité), lexique et mots-clés expliqués, Yi contre Darius
- [Boucle des parties](pages/parties.md) : garder, déposer, rejouer fidèlement, analyser tes parties
- [Jouer autour](pages/jouer-autour.md) : cartes adverses à craindre à chaque tour, probabilité qu'il les ait, tour le plus sûr ; mesure et limites
- [Revue de partie](pages/revue.md) : « Analyser », l'histoire d'une partie par phases, tes tours entiers contre ceux de l'IA, où chacun mène ; comment un tour est jugé
- [Entraînement pour le tournoi](pages/entrainement-tournoi.md) : BO3 de l'utilisateur contre l'IA, leçons pour lui et pour l'IA
- [Version PC de la table](pages/version-pc.md) : serveur local, icône du bureau, parties et temps de réflexion rangés dans un dossier
- [Version anglaise de la table](pages/anglais.md) : bouton English / Français, `i18n.js` (page), `lang.rs` (moteur), robot `verif_anglais.mjs`
- [Swarm d'améliorations du 30 décembre](pages/swarm-ameliorations-2026-12-30.md) : 7 audits, 5 lots (règles, plantage, poids, revue, parcours, téléphone), décisions prises et à prendre
- [Chasse aux bugs du 30 décembre](pages/chasse-bugs-2026-12-30.md) : 54 défauts trouvés par un essaim d'agents et corrigés (table, moteur, cartes, IA, anglais), choix faits, ce qui n'est pas couvert
- [Porte d'intégration](pages/porte.md) : `scripts/verifier.sh`, ce qu'il vérifie, CI
- [Jeu humain (replays Rift Atlas)](pages/jeu-humain.md) : 50 replays publics mesurés tour par tour (avancées, énergie gardée, réactions), écarts avec l'IA de niveau 8, outil `mesures`
- [Tenir ses runes pour réagir](pages/tenir-runes.md) : quand les humains gardent des runes pour une réaction et si cela paie (62 replays bruts), réglages `open` et `react_utile` de l'IA
- [Attaques et placement des humains](pages/attaques-humaines.md) : 69 replays, renforts, libre ou attaque, unités laissées à la base, cible la plus faible, comparés au niveau 8 (`attaques.js`)
- [Jeu humain dans les VOD](pages/vod-humains.md) : fiches tirées de VOD de tournois sur simulateur (1 072 fiches, 48 parties), 6 règles codées dans `vod.rs` (interrupteurs `vod_*`), comptage et tests
- [Plan : IA d'entraînement pour le tournoi](pages/plan-tournoi.md) : Akali à Châteauroux, IA seul adversaire ; décisions, étapes, mini-Maia, calendrier
- [Akali contre les grosses unités](pages/akali-gros-monstres-2026-12-27.md) : liste conseillée contre Kai'Sa et Nasus ; Irelia, Fervent et plan Focus démontrés contre Kai'Sa, rien contre Nasus
- [Nouvelle liste lovestorm](pages/lovestorm-2026-12-27.md) : la liste du 27 décembre contre celle de Manille : aucun gain, recul probable contre Rengar et Kai'Sa
- [Nuit du 24 décembre](pages/nuit-2026-12-24.md) : Akali lovestorm contre la méta : Ruined Monastery démontré au niveau 8, plan de sideboard contre Rengar et Kai'Sa, pièges de mesure ; nouvelle liste jugée le 27 (moins bonne)
- [Nuit du 23 décembre](pages/nuit-2026-12-23.md) : valeur d'une position apprise sur les parties d'un joueur glouton, réplique cherchée, corrections de l'équipe, mesures et décisions ; [comment la réapprendre](../memoire/ia-valeur.md)
- [Swarm du 22 décembre](pages/swarm-ia-2026-12-22.md) : bugs `h_menace` et jetons, réglages mulligan, réactions, évaluation (éteints), tests de force
- [Nuit du 22 décembre](pages/nuit-2026-12-22.md) : règles tirées des matchs de pros d'après ban, mesures une par une, version retenue du niveau 8
- [Mini-Maia](pages/mini-maia.md) : préférences des humains apprises de 134 replays posés dans le moteur, réglage `h_humain`, accord IA / humains
- [Auto-jeu](pages/autojeu.md) : réseau qui apprend en jouant contre lui-même (imitation puis PPO, en Rust), **bat le niveau 8** (deux `sprt`), niveaux 9, 10 et 11 de la table, entraînement sur son ordinateur, commandes, mesures, pièges
- [Apprendre des simulations](pages/apprendre-simulations.md) : le réseau apprend les notes de ses propres simulations (`etude=`), 1,8 million de décisions simulées, aucun gain démontré, même avec un réseau plus gros, piste fermée
- [Réglage des simulations](pages/reglage-simulations.md) : 8 options, 4 tours, moins d'avis du réseau : la version 10726 bat le niveau 10 (deux `sprt` gardés), environ 3 fois plus lente ; environ 58 % contre lui, les réglages plafonnent ; niveau 11 de la table avec la version 16961
- [Groupe d'adversaires](pages/groupe-adversaires.md) : s'entraîner contre le niveau 10, des versions passées et le glouton, plus seulement contre soi-même (à l'essai)
- [Turnseer](pages/turnseer.md) : ce que montre l'IA annoncée surhumaine de Subversion, méthode déduite, écart avec la nôtre, plan
- [Plan : IA par apprentissage](pages/ia-apprentissage.md) : garder la recherche, apprendre l'évaluation puis la politique ; étapes, critères d'arrêt, coûts (étape 0 faite : critère non atteint)
- [Extension Radiance](pages/radiance.md) : 167/167 cartes modélisées (Neeko et ses légendes ajoutées depuis le 2026-12-04), Deploy (gear affiché sur son battlefield) / Disarm / Show Off, corrections de la source

## Mémoire des agents (`docs/memoire/`, index [MEMORY.md](../memoire/MEMORY.md))
Un fait par fichier : sources, objectif, Akali vs LeBlanc et Yi, moteur, decklists, plans, retex, manager, replays, table, éditeur de deck.

## Vault du projet (`docs/vault/`, index `Riftbound - Accueil.md`)
Règles du jeu, mots-clés, méta, fiches de légendes, matchups, méthode statistique, retex, chiffres périmés, questions ouvertes.

## Sources à consulter (pas à résumer)
Règles : `riftbound/rules/source/core_rules_2026-07-16.txt` · cartes : `riftbound/cards/cards_unique.csv` · decks : `riftbound/decks/decks.json` ·
parties de l'utilisateur : `riftbound/train/games/` · résultats de simulation : `riftbound/**/results*.json`, `riftbound/manager/sessions/`.
