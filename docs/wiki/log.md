# Journal du wiki (le plus récent en bas)

Format : `## [AAAA-MM-JJ] type | titre` (types : ingest, decision, lint, restructure). Une à trois lignes par entrée.

## [2026-10-02] ingest | Premier retex et vault
Premier retex : chiffres surévalués corrigés (voir `docs/vault/Chiffres périmés.md`) ; notes du vault créées.

## [2026-10-06] ingest | Table d'entraînement et enregistrement des parties
Table d'entraînement v10 à v12, `train_games.py`, 17 parties de l'utilisateur ; énergie flottante (anciens chiffres périmés).

## [2026-10-07] restructure | Dépôt GitHub, CI et GitHub Pages
Dépôt `Geksmode/riftbound-lab` créé (PR 1) : `.github/workflows/ci.yml` (tests et build de la table en parallèle, publication sur Pages depuis `main`).

## [2026-10-07] decision | Équipe d'agents en sessions tmux, avec un chef
`scripts/equipe.sh`, rôles dans `.claude/` (PR 2), missions dans `docs/MISSIONS.md`. Détail : `pages/equipe.md`.

## [2026-10-07] restructure | Architecture en wiki
Ajout de `docs/wiki/` (index, conventions, journal, contrôle `scripts/wiki_lint.py`) ; `CLAUDE.md` réduit aux règles ; carte du dépôt et état déplacés en pages.

## [2026-10-07] decision | Ordre des chantiers de process
Porte d'intégration, chiffres versionnés, tests générés depuis le texte des cartes, boucle d'apprentissage des parties. Détail : `pages/etat.md`.

## [2026-10-08] ingest | Première itération des agents et retex
Intégration de `agent/cartes`, `agent/ia`, `agent/design` ; 1034 tests ; retex écrit. Voir `pages/etat.md` et `riftbound/retex/retex-equipe-iteration1.md`.

## [2026-10-08] decision | Gemdragon et Hwei : « ready up to 2 runes »
Le maximum possible jusqu'à 2, rien si toutes les runes sont prêtes (décision de l'utilisateur) ; tests des cas limites ajoutés.

## [2026-10-08] ingest | Problèmes connus corrigés
Repeat accordé (`tg2`), lien Replays, bulle de fin de partie à 360 px, boutons ± de l'éditeur ; robot `train/verif_mobile.mjs`.

## [2026-10-08] ingest | Porte d'intégration
`scripts/verifier.sh` (wiki, tests, fuzz, parties aléatoires, build, robot navigateur), branchée dans la CI. Page `pages/porte.md`.

## [2026-10-08] ingest | Chiffres versionnés
`engine/version.py` (même hachage que le manager), `engine/compare.py` (apparié / indépendant / refus), étiquetage des expériences. Page `pages/resultats.md`.

## [2026-10-08] ingest | Tests générés depuis le texte des cartes
`cardsets/test_texte_auto.py` : 233 sorts et 15 unités contrôlés automatiquement ; 8 faux positifs du classement expliqués ; Deathgrip à trancher.

## [2026-10-08] ingest | Indicateur d'énergie flottante
Badge dans la zone des runes de la table, puissance flottante exportée (`replay.snap` : `pp`) ; test Punch First.

## [2026-10-08] decision | Règles au plus près ; Deathgrip
Nouvelle règle permanente 6 de `CLAUDE.md` : en cas de doute, la lecture la plus fidèle aux Core Rules. Deathgrip : deux cibles alliées obligatoires (355.8).

## [2026-10-08] ingest | Assignation des dégâts de combat par le joueur
`game.assign_by_hand` : question « damage_pick » dans la table ; règles 465.2.c, 815, 826.

## [2026-10-08] ingest | Boucle des parties
Parties gardées dans le navigateur et téléchargeables, commit noté, rejeu par moteur exact (17/17 fidèles), `bilan_parties.py`, workflow « Apprentissage ». Page `pages/parties.md`.

## [2026-10-08] ingest | Match BO1 / BO3 et sideboard (moteur)
`match.py`, API `train.match_*`, sideboard validé (601.1.c). Écart signalé : en BO3 chaque joueur choisit son battlefield (486.5). Page `pages/match.md`.

## [2026-10-08] ingest | Interface du match BO1 / BO3 et du sideboard
Agent design : éditeur (sideboard), mode de match, robot `verif_match.mjs` ajouté à la porte ; chef : `obf` au rejeu.

## [2026-10-08] ingest | Deflect sur les répétitions
Les cibles d'une répétition (Repeat imprimé ou accordé) ne payaient pas le Deflect (809.1.c) : corrigé dans `actions.deflect_total` ; contrôle de tous les sorts `cardsets/test_deflect_auto.py` ; coût affiché dans le libellé du coup et le journal.

## [2026-10-08] decision | Duel entre amis : moteur fait, interface en attente
PeerJS, BO1 / BO3 ; `train.duel_new`, `match_duel_next`, test à deux processus ; spécification de l'interface dans `pages/duel.md`. Reprise à la session suivante.

## [2026-10-08] ingest | Interface du duel entre amis
Agent design : room PeerJS avec code, BO1 / BO3, reprise de l'invité ; robot `verif_duel.mjs` ajouté à la porte et à la CI (paquet `peer@1.0.2`).

## [2026-10-08] ingest | Duel : hôte bloqué « en attente »
Encodage JSON, renvoi du hello, statut côté hôte, journal de connexion copiable. Cause réelle non confirmée (non reproduite en local).

## [2026-10-08] ingest | Hidden : Back Off ne se cachait pas en la glissant
Table : lâcher une carte Hidden sur un battlefield lançait le ciblage pour la jouer quand elle était aussi jouable tout de suite (Back Off) ; les coups qui visent exactement la zone passent maintenant d'abord (`dropAt`). Moteur : Ember Monk, Ava Achiever et Pack of Wonders n'ont pas le mot-clé (images vérifiées) et ne se cachent plus ; Back Off cible « a unit » (amie ou déjà étourdie) pour un humain ; Switcheroo accepte deux unités de même Might pour un humain. Contrôle de toutes les cartes `cardsets/test_hidden_auto.py`, robot `verif_hidden.mjs` dans la porte. Les choix de l'IA ne changent pas, sauf qu'elle ne peut plus cacher ces trois cartes : petit changement de version du moteur.

## [2026-10-08] ingest | Main révélée (Scuttle Crab, Sabotage…)
Les effets « They reveal their hand » (Sabotage, Decree of Strength, Mindsplitter, Insightful Investigator, Bone Skewer, Ashe Focused, Scuttle Crab) passent par `Game.reveal_hand` : la table montre ces cartes pendant la résolution (même pendant la question posée), puis jusqu'au coup suivant joué chaîne vide (le focus est passé ; l'état « révélé » des règles finit à la résolution, 424.1.a.3 : le reste est un aide-mémoire de la table). Scuttle Crab montre aussi les cartes face cachée adverses ce tour. Tests `cardsets/test_main_revelee.py`, robot `verif_revele.mjs`. L'IA n'utilise pas encore la main révélée (sauf Scuttle Crab, déjà pris en compte) : à faire.

## [2026-10-08] decision | Direction artistique « Riftbound Lab — DA » appliquée à la table
Maquette Claude Design (artefact https://claude.ai/artifact/3AHpJfntDdJdWSwxKH4rJ1 : fondations, composants, accueil, table). Couche `train/da.css` injectée après le style existant (`/*DA_CSS*/`, `build.sh`) : papier clair, encre #15172B, néon #CFF26E, couleurs de domaine franches et douces, contours 1,5 px + ombre pleine, polices Bricolage Grotesque / Instrument Sans / Geist Mono. Apparence seulement : gestes, moteur et robots inchangés (porte verte). Le lecteur de replays garde l'ancien look sombre. Les écrans de la maquette qui n'existent pas encore (puzzle du jour, progression, coach, branches « Et si… ») ne sont pas faits.

## [2026-10-08] decision | DA « observatoire » (maquette mise à jour)
L'utilisateur a changé la maquette : nuit étoilée #0E1230, clair de lune #EDEBFA, or d'étoile #F3D58A, domaines en lueurs, pilules sans ombre dure, Instrument Serif / Figtree / Geist Mono ; toi = menthe #72E2BC, l'adversaire = corail #FF8F7E (flèches comprises), sélection = halo bleu #93B9FF. `train/da.css` réécrit, apparence seulement.

## [2026-10-08] ingest | Confort du plateau sur ordinateur
Plateau en pleine largeur sur écran large (`fitBoard` élargit la grille, la hauteur fixe l'échelle), ta main en grand (100 x 140 avant échelle), main adverse en petits dos, bouton « Terminer le tour » compact, barre du haut sur une ligne, aide du bas retirée (Menu > Aide). Vérifié en 1900x905, 1366x768, 1024x700 et 390x844 (pas de défilement horizontal, 0 erreur JS) ; porte « table » verte.

## [2026-10-08] ingest | Fuite : l'annonce d'un cache de l'IA nommait la carte
La bulle du coup adverse (IA ou ami en duel) utilisait `describe`, qui nomme la carte cachée (« cache Hidden Blade à Void Gate ») : `train._opp_describe` dit « cache une carte à … » et la flèche ne porte plus l'identifiant de la carte. Test `test_hidden_auto.the_table_never_names_the_card_the_opponent_hides` (parties réelles, échoue sans le correctif).

## [2026-10-08] ingest | Plateau à taille fixe pendant la partie
Le plateau rapetissait en cours de partie : la chaîne (cartes de 218 px de haut), les unités et les runes qui passaient à la ligne agrandissaient la grille et `fitBoard` réduisait l'échelle. Sur ordinateur : hauteurs fixes par rangée, colonnes de droite et des points hors calcul de hauteur (`contain: size`), ce qui déborde défile dans sa zone. Unités 74 x 104, main 84 x 118, zone légende 200 px, colonne de la chaîne 232 px, chaîne en haut de carte seulement (carte entière au toucher). Mesuré sur deux parties entières (1900x905, 1366x768, chaînes de 2 et 3) : une seule échelle par partie.
Puis (demandes de l'utilisateur) : chaque moitié en grille sur ordinateur, runes à gauche sur toute la hauteur en vraies cartes de rune (illustrations des planches, épuisées tournées et assombries), base au centre, légende + champion choisi agrandis à droite le long de la main, nom / score / deck / défausse dessous ; la main ne fixe plus la hauteur des zones. Plateau 922 px, une seule échelle par partie (mesuré sur deux parties entières).

## [2026-10-08] ingest | Téléphone : plateau plein écran, sans défilement, taille fixe
Sur le modèle d'une table en ligne (capture de l'utilisateur) : barre du haut réduite (logo, Menu, Journal), plateau plein écran (largeur de maquette 360 à 520 px mise à l'échelle de l'écran, hauteur qui remplit l'écran ; `fitBoard`), en haut la main adverse, ses zones et ses runes, au milieu les deux champs de bataille, en bas tes runes, tes zones et ta main ; barre de commande fixe sortie du plateau, chaîne affichée en haut sans rien pousser. Mesuré sur deux parties entières (390x844, 360x740) : pas de défilement, une seule échelle. Piège corrigé : la règle `.main` attrapait aussi les boutons de classe « main » (barre du sideboard de 779 px) ; elle vise maintenant `.shell > .main`.

## [2026-10-08] ingest | Téléphone robuste à la charge
Main, base, unités des champs de bataille et runes ne défilent plus jamais : les cartes se chevauchent selon leur nombre (`--n`, `--nx` pour les cartes épuisées tournées) et la largeur disponible (unités de conteneur) ; unités des champs de bataille à la taille de leur zone (jusqu'à 74 x 104) ; main à plat ; chaîne en une ligne compacte. Robot `verif_charge.mjs` (17 cartes en main, 6 unités de chaque côté par champ, 7 en base, 12 runes ; 393x851, 360x740, 412x915) dans la porte. Limite : au-delà d'environ 8 cartes en main, la partie visible de chaque carte passe sous 44 px (toucher moins sûr).
Puis : main agrandie sur téléphone. Quand la main est serrée (moins de 44 px visibles par carte, en pratique plus de 8 cartes), le premier toucher l'ouvre en grand (cartes 88 x 123, défilement horizontal au doigt) ; toucher une carte montre ses actions, un geste vers le plateau la glisse, un geste horizontal fait défiler sans glisser ; elle se referme après le coup, au ciblage ou en touchant ailleurs. Contrôlé par `verif_charge.mjs` (6 contrôles de gestes).

## [2026-10-08] ingest | Téléphone : ciblage par liste
Sur téléphone, les cibles sont petites ou cachées sous la bulle (ta base : impossible de choisir l'allié à déplacer pour Shuriken Flip). La bulle de ciblage et les questions pendant un effet listent maintenant les choix de l'étape en cours en grandes cartes (nom, camp, emplacement), les zones en boutons ; toucher la liste = toucher le plateau (`targetTap`). Robot `verif_cibles.mjs` (Shuriken Flip joué entièrement par la liste, allié pris en base) dans la porte.

## [2026-10-09] ingest | Retour : Evelynn « pas activée » depuis la face cachée
Reproduit par le chemin de la table : Evelynn jouée depuis la face cachée pendant ton tour déplace bien l'ennemi (Astral Heron en même temps compris). Deux cas sans effet, conformes au texte mais muets : pendant le tour adverse (« on your turn ») et sans unité ennemie ailleurs. Changements : `flush_triggers` ne pose plus la question « utiliser l'effet ? » quand une capacité à cible n'a aucune cible légale (402.4, `trig_target.options`), et le journal explique les deux cas. Petit changement de version du moteur (une question de moins pour l'IA dans ces cas). Cause confirmée par l'utilisateur : Evelynn jouée pendant le tour adverse, donc pas d'effet (fausse alerte, règle appliquée).

## [2026-10-09] retex | Session du 7 au 9 octobre (PR #1 à #15)
Revue autocritique : `riftbound/retex/retex-session-2026-10-07-09.md`. Leçons validées par l'utilisateur et écrites dans `CLAUDE.md` (PID, PR fusionnée, règle 7 robot / vrai téléphone), `docs/memoire/riftbound-training-table.md` et `docs/memoire/riftbound-engine.md`.

## [2026-10-09] ingest | Confirmations de l'utilisateur
Duel entre amis : fonctionne en réseau réel (page `duel.md`). Ciblage par liste sur téléphone : essayé sur son téléphone, fonctionne. Retex mis à jour.

## [2026-10-09] ingest | Flow jouable depuis la défausse dans la table
Le moteur appliquait Flow (829) : les 15 sorts se jouent depuis la défausse au coût de Flow imprimé puis sont bannis (`cardsets/test_flow_auto.py`, 3 tests : coût exact lu sur le texte, pas sans les ressources, pas sans Flow). Mais la table ne montrait aucune carte de la défausse portant ce coup : impossible de jouer Flow à la main. Maintenant un sort jouable avec Flow s'affiche au bout de ta main (marqué FLOW, bord pointillé or) et se joue comme une carte de la main (`train` exporte `trashu`). Robot `verif_flow.mjs` (ordinateur et téléphone) dans la porte.

## [2026-10-09] ingest | Écran de sélection contre l'IA à la Smash Bros, deck par défaut par légende
Demande : un deck par défaut par légende pour l'IA (meilleures listes du web, avec sideboard, même deck en BO1 et BO3) et un menu de sélection comme Smash Bros. Fait : `train.default_decks()` (liste jouable avec sideboard d'abord, puis meilleur classement), `catalog()` exporte les 49 légendes et les infos des listes (joueur, événement, place), écran « Contre l'IA » (grille, panneaux Toi / IA, « ? », niveau, BO1/BO3, options repliées). `decks/check_raw.py` valide un fichier de deck brut. Robot `verif_vs.mjs` (18 contrôles) dans la porte. Limites : seules Akali et LeBlanc ont une liste jouable (les sites de decks sont bloqués depuis le conteneur, la collecte par recherche web a été arrêtée par l'utilisateur) ; l'IA ne sideboarde pas.

## [2026-10-09] ingest | 28 decks par défaut (un par légende) pour l'écran « Contre l'IA »
Collecte par 5 agents (recherche web, transcriptions validées par `decks/check_raw.py`) : 28 légendes sur 49 ont une liste jouable, 25 avec sideboard. 21 restent grisées : listes publiées d'avant les bans (Stacked Deck, The Arena's Greatest, Aspirant's Climb, Ekko) et quota de recherches épuisé. Une carte de sideboard non confirmée (Yi Bladesman) retirée plutôt que devinée. Contrôle : 56 parties (chaque deck des deux côtés), 0 erreur, 0 partie sans fin. Doutes de transcription listés dans `riftbound/decks/README.md`.

## [2026-10-09] ingest | Les 49 légendes ont un deck par défaut ; menu par légende
Demande : pour les légendes manquantes, prendre les Best-Of d'Unleashed ; le menu déroulant ne montre que les variantes de la légende. Fait : 18 Best-Of d'Unleashed (Sydney, Vancouver, Utrecht, Hartford) et 3 Best-Of de Vendetta (Mel, Zed, Renekton, absents d'Unleashed). Les cartes bannies depuis sont jouables et marquées ⚠ ; une liste sans carte bannie passe toujours avant (`train.default_decks`, `_banned`). Lignes ambiguës retirées plutôt que devinées (Renekton, Yi Bladesman). 106 parties de contrôle, 0 erreur. Détail et doutes : `riftbound/decks/README.md`.

## [2026-10-09] ingest | Unités épuisées trop basses sur les battlefields (ordinateur) ; point marqué au tour adverse
Retour de l'utilisateur (capture) : les unités qui arrivent sur un battlefield s'affichent trop bas. Cause : une carte épuisée (tournée) restait calée en haut de son emplacement avant rotation, donc décalée de ~15 px vers le bas ; côté adverse elle passait sous la barre du battlefield. Correctif dans `base.css` (carte centrée puis tournée, survol compris). `verif_charge.mjs` contrôle désormais aussi 1875x902 et 1400x900 (cartes du battlefield dans leur moitié, en hauteur) : il échoue sans le correctif. Constat au passage, non traité : sur ordinateur, 17 cartes en main débordent.
Autre retour : « les points peuvent être gagnés pendant le tour adverse » (Charm sur mon unité). Le moteur le faisait déjà (469.1, aucune condition de tour) ; c'était Forgotten Monument dans la partie de l'utilisateur. Test ajouté : `charm_on_the_opponents_turn_gives_me_the_conquer` (showdown et combat).

## [2026-10-09] ingest | Deflect payé par les capacités déclenchées ; coût optionnel impayable non proposé ; 0 Might
Retours de l'utilisateur :
- **Deflect** : l'effet d'Akali, Deadly Weapon ciblait Master Yi, Tempered (Deflect au niveau 6) sans payer. Cause : `cards.trig_target` ne faisait payer Deflect que si la carte le demandait (`deflect=False` par défaut, héritage des premières cartes). Le défaut est maintenant `True` : toute capacité déclenchée qui choisit une unité ennemie paie Deflect (809.1.c), ce qui touche plusieurs dizaines de cartes. Test `deadly_weapon_pays_deflect_of_master_yi_tempered_at_level_6` (échoue sans le correctif).
- **Valley of Idols** : « oui », mais ni énergie payée ni buff. Le coût optionnel ne pouvait pas être payé, la question était posée quand même et l'effet abandonné en silence. Maintenant `Game.cost_payable` : pas de question si le coût est impayable (`may_pay.can`, sinon essai sur une copie de la partie pour un joueur humain), et le journal dit « pas de quoi payer ». Tests Valley of Idols et Monastery of Hirana (échouent sans le correctif).
- **0 Might** : le moteur appliquait déjà 142.4.b (1 dégât minimum). Test ajouté : 4 dégâts contre Akali, Silent + Scuttle Crab, le Crab survit et le défenseur garde le battlefield.

## [2026-10-09] ingest | Équipement attaché : plus de rééquipement ; flèches de la chaîne
- **Équipement** (retour utilisateur) : un équipement attaché ne peut plus changer d'unité par Equip. 434.1.e : une carte attachée a son texte de règles inactif tant qu'elle reste attachée ; `actions.abilities_of` ne propose plus les capacités imprimées d'un gear attaché (celles données par un autre effet restent). Il redevient équipable quand son unité meurt. Test `attached_equipment_stays_on_its_unit_until_it_leaves` ; le test Svellsongur, qui rééquipait l'équipement d'une unité à l'autre, suit maintenant la règle.
- **Flèches** (capture) : les flèches des sorts de la chaîne partaient du centre de la carte entière, alors que la chaîne n'en montre que le haut, donc du vide sous la carte. Elles partent maintenant de la partie visible. Les flèches du dernier coup de l'IA ne s'affichent plus quand la chaîne a des sorts : elles partaient du premier sort de l'IA même quand elles appartenaient à un autre. Robot `train/verif_fleches.mjs` dans la porte : une partie au hasard en 1893x899, chaque flèche contrôlée à chaque coup ; il trouve 6 flèches mal placées sans le correctif, 0 avec.

## [2026-10-09] ingest | Star Spring « another unit » ; Predict / Vision visibles ; fermetures et copie profonde
- **Star Spring** (retour utilisateur) : l'unité qu'on vient de jouer était proposée. Cause : `u is not played` dans une fermeture ; pour un choix humain, la table rejoue la partie depuis une copie profonde, et les fonctions ne sont pas copiées : l'objet capturé est celui de l'ancienne partie. Comparaison par uid. Test par `train` qui échoue sans le correctif.
- **Audit** de ce piège (agent cartes) sur toutes les fermetures de déclenchements et d'effets : 4 cartes de plus corrigées (Ashe, Focused, qui ne rendait jamais la carte bannie ; Fizz, Trickster, qui ne recyclait pas le sort rejoué ; Evelynn, Entrancing et Tideturner, qui lisaient la position sur un objet périmé). Tests `cardsets/test_table_copie.py` (échouent sans le correctif). Le conseil (`train.hint`) calcule maintenant sur une copie au lieu de remplacer la partie. Les recherches de l'IA sur `g.clone()` voyaient aussi ces cartes mal : quelques choix de l'IA peuvent changer.
- **Predict / Vision** (436, 817) : la question montre les cartes vues en grand (la carte en cours surlignée), avec « la garder sur le dessus » / « la recycler (sous le deck) ». Le moteur retient les cartes de ton deck que tu as vues (`Player.seen`) ; tant qu'elles restent dessus, ton deck porte « 👁 N » et le toucher ouvre le dessus connu. Tests `cardsets/test_predict_vue.py`, robot `train/verif_predict.mjs` dans la porte (ordinateur et téléphone, toucher simulé).

## [2026-10-09] ingest | Mode replay dans la table (« Mes parties » → « Revoir ») ; plus de lien Replays dans le menu
Demande : retirer l'entrée « Replays » du menu (elle ouvrait le lecteur des simulations) et revoir ses propres parties depuis « Mes parties », avec les analyses, dans le même design. Fait : `train.replay_load / replay_frame / replay_hint / replay_exit` (le moteur rejoue la partie enregistrée, une image par étape, l'état gardé à chacune de tes décisions) ; dans la table, même plateau en lecture seule, barre de lecture dans la colonne de droite (⏮ ⇤ ◀ ▶ ⇥ ⏭, curseur, lecture auto), « Analyser ce coup » = conseil de l'IA à ta place avec l'écart et « ton coup » repéré ; sur téléphone, panneau au-dessus de la barre de commande, réductible. La partie en cours revient telle quelle en quittant. Avertissement si le moteur a changé depuis la partie (rejeu qui s'écarte). Duels : pas encore de replay. Tests `cardsets/test_replay_table.py`, robot `train/verif_replay.mjs` (ordinateur et téléphone, toucher simulé). Le lecteur des simulations (`replays.html`) reste publié, hors du menu.

## [2026-10-09] ingest | IA générale : recherche à tirages communs et élimination en passes, mesurée et gardée
Demande : « améliore l'IA de base pour tous les decks ». Mesures appariées sur les decks par défaut (49 légendes, IA générique, `engine/exp_search.py` mode `defaut`, graines neuves à chaque ligne) : « sh » contre l'ancienne recherche à budget de simulations égal **55,8 % ± 1,9** (200 paires) ; tirages communs seuls à budget égal **58,4 % ± 2,3** (160) ; « sh » contre l'ancienne au niveau Normal **65,3 % ± 2,3** (160) ; « sh » contre tirages communs seuls 58,8 % ± 2,8 (120) ; Akali G2 contre LeBlanc IQ#5 avec leurs plans **62,5 % ± 2,9** (120). Défaut `RB_SEARCH=sh` gardé. Essais non retenus (horizon 1 ou 3 tours, poids de l'évaluation, sorts [Reaction] gardés) : rien au-delà de 2 écarts-types sur graines neuves. Temps par décision sur les mêmes positions, Pyodide sous node : 417 → 503 ms en moyenne, p95 2,4 s inchangé. Page [recherche de l'IA](../memoire/riftbound-search-ai.md). Lecteur de replays : noms des joueurs pris dans la partie (decks autres qu'Akali / LeBlanc), 5 parties ajoutées. Auteur : agent IA.

## [2026-10-09] change | Favicon Riftbound LAB
- Icône SVG (losange doré sur fond bleu nuit) en `<link rel="icon">` data-URI dans `riftbound/train/src.html` (table) et `riftbound/replays/viewer.html` (replays). Autorisée par la CSP (`img-src data:`). Non vérifiée dans un navigateur.

## [2026-10-09] fix | Chaîne : capacités activées (légende, Empower, Equip) sans illustration
- Cause : le moteur nomme une capacité activée « Carte: capacité » (« Akali, Rogue Assassin: Empower », « Long Sword: Equip », « Baited Hook: Hook ») ; `cardFor` ne la rattachait à aucune carte, d'où une carte sans image avec le texte brut. `cardFor` (table et replays) retire maintenant le suffixe « : capacité ».
- Vérifié : noms relevés sur 40 parties aléatoires (5 formes, toutes corrigées) et logique de `cardFor` rejouée sous node. **Pas** vérifié dans un navigateur (cache Pyodide absent) : à confirmer sur la table.

## [2026-10-09] fix | Table : « T.replay_load n'est pas une fonction » après publication
- Cause : la page neuve chargeait les fichiers du moteur (`py/*.py`, `data/*`) depuis le cache du navigateur (GitHub Pages : 10 min), donc l'ancien `train.py` sans `replay_load`.
- Correction : `src.html` ajoute `?v=<commit>-<empreinte du moteur>` (constante `BUILD` posée par `build.sh`) à chaque fichier chargé dans Pyodide. Pas essayé sur un vrai téléphone.

## [2026-10-09] fix | Irelia, Blade Dancer : plus de question inutile à chaque « choose »
- Retour utilisateur : la question « utiliser l'effet ? » d'Irelia revenait à chaque choix d'unité alliée, même légende inclinée.
- Correction (`cardsets/legends.py`) : le coût porte `can` ; pas de question si la légende est déjà inclinée, si aucune rune ne peut être payée, ou si l'unité choisie est déjà prête (« ready it » ne ferait rien). Tests `irelia_no_question_when_useless_or_unpayable` et `irelia_second_choice_not_asked_once_legend_exhausted` (échouent sans la correction).

## [2026-10-09] change | Chaîne : flèches d'un seul élément, survol / toucher pour les autres
- Demande : la chaîne affichait les flèches de ciblage de tous ses éléments à la fois, trop brouillon. Maintenant (`riftbound/train/src.html`, `drawArrows`) seules les flèches du haut de la chaîne (dernier ajouté) sont tracées ; survoler (souris) ou toucher (téléphone) un autre élément montre les siennes à la place (contour blanc sur l'élément montré, `base.css` `.sitem.foc`) ; en quittant la chaîne ou quand elle change, retour au haut. Les flèches du dernier coup de l'IA (chaîne vide) ne changent pas.
- Téléphone : les éléments anciens de la chaîne étaient masqués (`display: none`) ; ils sont maintenant visibles dans la bande de la chaîne (qui défile), sinon on ne pouvait pas les toucher. Le toucher ouvre toujours la carte en grand, comme avant.
- Vérifié par robot (`verif_fleches.mjs`) : chaîne de 2 éléments ciblants posée dans l'état affiché, en ordinateur 1893x899 (survol) et en téléphone 360x740 (toucher simulé) : une seule série de flèches par défaut, celles de l'autre élément au survol / toucher, retour au haut ensuite. Pas essayé sur un vrai téléphone.

## [2026-10-09] fix | Flèches de la chaîne : toucher sur téléphone (échec du robot en CI)
- CI (PR #26) : « toucher de l'élément du dessous » restait sur les flèches du haut. Cause : le `mouseover` de compatibilité qui suit un toucher pouvait tomber hors de la chaîne (carte en grand) et ramenait au haut, selon le moment.
- Correction : survol compté seulement pour une vraie souris (`pointerover`, `pointerType === "mouse"`) ; toucher via `pointerdown`. Robot : il touche un point de la carte qui n'est pas recouvert (le haut d'un élément de la chaîne passe sous la main adverse en 360x740), et ferme la carte en grand avant de toucher le haut. 3 passages verts de suite en local ; pas essayé sur un vrai téléphone.

## [2026-10-09] feat | Table : les choix de runes se font en touchant les runes du plateau
- Avant : « Recycler / Prépare quelle rune ? » ouvrait une bulle avec les noms (« rune Fury »…). Maintenant les runes proposées s'allument sur ta rangée de runes (en bas à gauche), on en touche une puis « Valider ». `train.py` : `_ask_uid` reconnaît tes runes, l'état expose `p.runeu` (uid des runes, même ordre que `p.runes`) ; `src.html` : `data-uid` sur les runes de l'ask, halo `.rune.drop-ok / .picked`.
- Vérifié par robot (ordinateur 1400x900, ask posée dans l'état affiché, pas une vraie partie jusqu'à une carte qui recycle) : 2 runes allumées, un clic en choisit une, Valider actif, aucun bouton de nom. Pas essayé sur téléphone ni sur un vrai ask moteur de bout en bout. Tests moteur : 1117/1117.

## [2026-10-10] decision | Tests de l'IA sur des decks variés
- Règle de l'utilisateur : les prochains tests de l'IA se font sur des decks variés (`exp_search.py ... defaut`, environ 80 paires), plus sur Akali contre LeBlanc par défaut. Mémoire `ia-tests-decks-varies.md`, règle 8 de `CLAUDE.md`, agents `ia` et `simulation`.
- En cours : essai `pts_ramp` (points pondérés, idée de l'utilisateur : premiers points moins chers, derniers plus chers) ; réglage désactivé par défaut, criblage r=2, r=4 et courbe 4→10 (`pts_ramp=1.5,pts_hi=0`) en mode defaut, graines 710000+, 711000+, 713000+.

## [2026-10-10] decision | Fin de la règle « replays après chaque simulation »
- Décision de l'utilisateur : on enlève la règle 3 de `CLAUDE.md` (replays systématiques). `add_replays.py` et le lecteur restent, utilisés seulement sur demande. Mémoire `replays-after-every-sim.md` supprimée, mentions retirées des agents, de l'index et de MISSIONS.

## [2026-10-10] ingest | Bandle Tree : les deux cartes cachées affichées
- Signalé par l'utilisateur : la 2e carte cachée sur Bandle Tree était invisible (seule la 1re était transmise à la table et au lecteur de replays). `replay.snap` ajoute `fds` (toutes les cartes cachées, `fd` gardé pour les anciens replays), `train.py` masque celles de l'IA et ajoute `fdus` ; table et lecteur affichent une carte par entrée. Test `table_shows_every_facedown_card_bandle_tree`, robot `verif_hidden.mjs` (bureau ; téléphone 360 px vérifié à part).

## [2026-10-10] ingest | Table : étiquette « COPIE » réservée aux vraies copies
La table affichait « COPIE » sur tout jeton sauf Reflection et Mech (les Recruit de Viktor, Bird, Sprite…). L'instantané (`replay.snap`) porte désormais `cp` quand l'unité copie une autre unité (Reflection, Shady Spectacles) ; les autres jetons sont étiquetés « JETON ». Test `snap_marks_only_real_copies`.

## [2026-10-10] ingest | Table : unités homonymes numérotées
- Demande de l'utilisateur : avec plusieurs fois la même unité en jeu, on ne savait pas laquelle on ciblait. `Game.dup_no` / `Game.label` numérotent (par uid, les deux joueurs ensemble) les objets en jeu qui partagent un nom : badge doré « #2 » en bas à gauche de la carte (`snap` : `dn`), même numéro dans les libellés (cibles, déplacements, questions, bande de choix sur téléphone). Les cibles de tes coups disent « adverse », celles des coups de l'IA « (à toi) ». Seule en jeu, une unité n'a pas de numéro. Test `duplicate_units_are_numbered_in_labels_and_snap`.

## [2026-10-10] ingest | Table : équipement attaché décalé à gauche
- Signalé par l'utilisateur (capture) : une unité équipée sur un battlefield avait sa might coupée, car l'équipement dépassait vers le haut et poussait l'unité vers le bas. L'équipement dépasse maintenant vers la gauche (16 px par équipement), sur la même ligne que l'unité (`base.css`, `.slot.geared`). Vérifié par robot à 1899, 1400, 393 et 360 px (1 et 2 équipements, unité prête ou épuisée) : might visible, équipement à gauche, pas de défilement horizontal.

## [2026-10-10] feat | Table : mode tutoriel « Apprendre à jouer »
- Demande de l'utilisateur : un tutoriel court et ludique pour néophytes ; deck de base Maître Yi (sa demande). Menu → 4 écrans d'intro, puis une vraie partie (moteur complet) Yi Bladesman contre Darius, donne 202, IA débutante (`train.Gentle`), 6 défis à étoiles et un coach. Page [tutoriel](pages/tutoriel.md).
- Moteur : `TGame.emit` note `combat_won` (exposé `cw` dans l'état) ; test `tutorial_game_is_fixed_and_playable`. Vérifié par robot `verif_tuto.mjs` (1400x900 et 393x851, toucher simulé), ajouté à `scripts/verifier.sh`. Pas essayé sur un vrai téléphone.

## [2026-10-10] decision | La table s'appelle « Riftbound Observatory »
- Choix de l'utilisateur après un brainstorm : l'ancien nom « Riftbound Entraînement » ne collait pas à la DA « observatoire ». Titre de l'onglet et du menu changés (`train/src.html`), même lien d'artefact.

## [2026-10-10] decision | Menu de la table en tableau de bord
L'utilisateur a choisi le tableau de bord parmi 5 dispositions : deck d'entraînement (aucun par défaut, choisi par le joueur) et dernière partie en haut, les autres entrées en rangée compacte. Détail : `memoire/riftbound-training-table.md` ; robot `train/verif_dash.mjs` dans la porte.

## [2026-10-10] decision | Barre d'espace : terminer le tour ou passer
Demande de l'utilisateur : dans la table, Espace = gros bouton (« Terminer le tour », « Passer » en réaction et en showdown). Ignorée dans un champ, sur un élément atteint par Tab, sur le menu et les fenêtres. Robot `train/verif_espace.mjs` dans la porte (vérifié par robot, pas encore essayé à la main).

## [2026-10-10] decision | Échap = « Reprendre » ; « Reprendre » permis en duel tant qu'on garde le focus
Demande de l'utilisateur : Échap annule le dernier coup (après avoir lâché une carte choisie). En duel, on peut reprendre son dernier coup tant qu'on n'a pas passé le focus (l'adversaire n'a rien joué, ni « Passer » ni « Terminer le tour » repris). Règle de table, pas une règle des Core Rules. Détail : `pages/duel.md`. Vérifié par robot (deux navigateurs), pas encore à la main.

## [2026-10-10] decision | Retour arrière = « Reprendre » (pas Échap) ; Espace = « Oui » aux questions oui / non
Correction de l'utilisateur : le raccourci « Reprendre » est Retour arrière ; Échap reprend son rôle d'avant (fermer, lâcher une carte). Espace répond aussi « Oui » à toute question oui / non du moteur (options True / False : « Utiliser cet effet ? », Zilean, Rebuttal…). Robot `verif_espace.mjs`, vérifié par robot.

## [2026-10-10] decision | IA : sorts de combat gardés, runes ouvertes, suites complètes
- Signalé par l'utilisateur : Maître Yi jouait Punch First dans son tour sans combat derrière. Causes : une carte en main valait ≈ 1,45 quelle qu'elle soit, le bruit d'un tirage unique, et la recherche du tour entier qui retenait une suite incomplète notée comme si l'attaque suivait.
- Changements (`engine/ai.py`) : valeur des 31 sorts de combat gardés en main (`trick` = 2), politique de simulation qui les garde pour les showdowns, bonus des runes laissées prêtes pour les sorts [Action]/[Reaction] en fin de tour (`open` = 1), seules les suites complètes retenues. Décision de l'utilisateur : garder ce réglage quel que soit le résultat (« ça simule le comportement humain ») ; valeurs choisies sans mesure. Retour arrière : `RB_TRICK=0`, `RB_TURN_FULL=0`. Détail et chiffres : `memoire/riftbound-search-ai.md`.

## [2026-10-11] fix | Errata Vendetta : Astral Heron « this turn »
- Signalé par l'utilisateur (capture) : Defy, Not So Fast et Discipline jouables pendant le tour de LeBlanc sans rune prête. Cause : la réduction d'Astral Heron non utilisée dans son tour attendait la carte suivante, même au tour adverse (texte imprimé sans « this turn »). L'errata du 2026-08-03 (riftbound.gg, FAQ Vendetta du 2026-08-14 ; signalé par l'utilisateur) dit « the next card you play this turn » : la réduction finit avec le tour.
- Même errata : Gangplank, Naval (+3 « this turn », avant permanent), et 6 reformulations sans effet sur le moteur (Resonating Strike, déjà [Reaction] ; Stalking Wolf, déjà [Ambush] ; Draven Vanquisher, Emperor's Dais, Fizz Trickster, Diana Lunari). Textes de la base corrigés par `cards/errata.py` (la source rifthunt ne les avait pas). Tests `heron_discount_ends_with_the_turn` et `gangplank_naval_turns_choosing_effects_into_might`.

## [2026-10-11] table | Mes parties : télécharger une partie seule
- Demande de l'utilisateur : en plus de « Tout télécharger », un bouton ⤓ sur chaque partie télécharge cette partie seule (même format : liste JSON d'une partie, lue telle quelle par `bilan_parties.py`, dédoublonnée par id).
- Vérifié par robot (`verif_replay.mjs`, ordinateur et toucher simulé 393 px) : le fichier ⤓ contient la seule partie visée avec ses coups, « Tout télécharger » les contient toutes. Pas encore essayé sur un vrai téléphone.

## [2026-10-11] analyse | Combats perdus par l'IA dans les parties de l'utilisateur
- 21 parties de la table (IA à recherche du tour entier, rejeux fidèles avec le moteur de leur commit). Dans son tour, l'IA attaque 29 fois et perd 21 combats (72 %, Wilson 95 % : 54-85 %). 20 autres « combats de l'IA » ont lieu dans le tour de l'utilisateur : unité adverse amenée par Blitzcrank ou Shuriken Flip (attaquant = celui qui a rendu le battlefield Contested, 190.3.a, 464.2.c.1).
- 10 sur 21 étaient favorables au début du showdown et ont été retournés par une réaction (Discipline, Defy, Back Off…) : l'IA voit 3 mains adverses et la politique de simulation du défenseur joue `plays[0]`. 11 sur 21 étaient perdus d'avance : 2 avec toutes les options notées perdues (écart 0,3), 2 dans une suite notée gagnante (+6400), 7 non expliqués.
- Constat sur le seul deck Akali de l'utilisateur, combats d'une même partie non indépendants. Script : `engine/combats_parties.py`. Corrections proposées, pas faites.

## [2026-10-11] ingest | Table : sons des interactions
Vrais sons MP3 (banque `uisfx`, CC0) sur les gestes et les événements de partie, menu « ♪ » (coupé / six ambiances) ; la synthèse « 8 bits » du premier essai est abandonnée. Robot `train/verif_son.mjs`. Détail : `docs/memoire/riftbound-training-table.md`.

## [2026-10-11] ingest | Table : vrais bruits de cartes
Ambiance « Cartes » par défaut : enregistrements Kenney « Casino Audio » (CC0), 24 MP3 (232 Ko) avec variantes, barre de volume. Détail : `docs/memoire/riftbound-training-table.md`.

## [2026-10-11] fix | Table : moteur dans un Web Worker, la page ne gèle plus
Signalé par l'utilisateur : « la page ne répond pas » quand l'IA réfléchit. Pyodide et `train` passent dans `train/engine.worker.js` ; la page appelle le moteur de façon asynchrone. Mesure (`train/verif_reactif.mjs`, IA forte) : une réflexion de 20,9 s, page bloquée 44 ms au plus. Porte `verifier.sh table` verte (188 + 79 + 41 contrôles). Détail : `docs/memoire/riftbound-training-table.md`.

## [2026-10-17] ingest | Table : version anglaise
Demande de l'utilisateur. Bouton English / Français (menu) ou `?lang=en` ; page traduite par `train/i18n.js`, moteur par `engine/lang.py` (la langue ne change pas la partie : `test_lang.py`). Robot `train/verif_anglais.mjs` dans la porte. Détail : `pages/anglais.md`.

## [2026-10-17] ingest | Lire les cartes du mulligan
Bouton « Lire » sous chaque carte de la bulle du mulligan (et survol à la souris) ; robot `train/verif_mulligan.mjs` ajouté à la porte.

## [2026-10-17] ingest | Tutoriel pas à pas pour débutants complets, lexique des mots-clés
Demande de l'utilisateur : un tutoriel plus progressif, des tooltips pour les mots-clés, accompagner pas à pas. Sept écrans d'intro, 16 étapes (10 leçons qui surlignent la zone dont elles parlent, 6 défis), mots à toucher dans le coach, 8 astuces de situation, lexique (25 mots du jeu, 31 mots-clés) ; l'agrandi de toute carte explique ses mots-clés. Robots `verif_tuto.mjs` et `verif_anglais.mjs` étendus. Pas essayé sur un vrai téléphone. Détail : `pages/tutoriel.md`.

## [2026-10-17] ingest | Tutoriel : focus, priorité, passer, Action et Reaction
Demande de l'utilisateur. Deux écrans d'intro (Action / Reaction avec les vraies cartes, « chacun son tour de parole »), deux leçons au premier showdown (focus et pourquoi passer ; Action et Reaction), astuce « Tu as la priorité » (carte sur la chaîne), lexique : priorité, focus, passer (Core Rules 312-313, 338-339, 345-347). Détail : `pages/tutoriel.md`.

## [2026-10-17] perf | Table : chargement du moteur ~2 fois plus rapide
Demande de l'utilisateur. Python précompilé au build (`train/precompile.mjs` : stdlib chargée en `.pyc`, moteur en `py/bytecode.json` checked-hash), téléchargements en parallèle dans le worker. Menu actif en local : 3,5 ± 0,6 s → 1,6 ± 0,1 s (cache froid), 3,0 ± 0,5 → 1,2 ± 0,2 s (cache chaud). Sur réseau lent à froid, pas de différence mesurable (le wasm domine). Détail : `docs/memoire/riftbound-training-table.md` (« Chargement »), `pages/publication.md`.

## [2026-10-19] ingest | Extension Radiance : 166 cartes sur 167 modélisées
Demande de l'utilisateur. Set RAD ajouté à la base (108 cartes corrigées d'après les images : domaines et tags faux dans la source), Core Rules du 2026-10-09 enregistrées, moteur : Deploy, Disarm, Show Off, jeton Bomb, évènement « devient épuisé », unit gear ; module `cardsets/radiance.py` + 180 tests, planches d'images a16-a18. Neeko, Blending In bloquée (plusieurs légendes). Détail : `pages/radiance.md`.

## [2026-10-19] ingest | Fiche de carte agrandie alignée sur mobile
Sur téléphone, le titre, le type et le texte de la fiche (`#zoom`, table et replays) forment un seul bloc `.zhd` à droite de l'image ; avant, l'image s'étendait sur trois lignes de grille et le texte partait sous elle.

## [2026-10-19] decision | Paiement : choisir entre un Gold et le recyclage d'une rune
Demande de l'utilisateur (« il faut faire le choix », pas de priorité automatique). Quand un Gold prêt (non épuisé) peut payer une puissance à la place d'une rune recyclée, `Game.pay` pose la question `pay_gold` (règle 429.3) : « recycler 1 rune(s) (Fury) » ou « utiliser 1 Gold » (avec 2 Gold et 2 puissances, aussi 2 Gold). L'IA répond la première option, le paiement d'avant. Tests `gold_or_rune_is_the_players_choice` et `cardsets/test_paiement_gold.py` (par la table).

## [2026-10-19] decision | Baron Nashor, Baron Pit et point final à 3 battlefields
Demande de l'utilisateur. `g.bfs` devient une liste de taille variable (`is_bf(loc)`, `g.bf_locs`, `g.locs()`, `Game.add_battlefield` ; test-garde contre `loc in (0, 1)`), Nashor ajoute le Baron Pit et y entre (369.3) ; point final par conquête = tous les battlefields marqués ce tour, 3 avec le Baron Pit (471.1.b.1), sinon pioche. Parties sans Nashor identiques coup pour coup (25 graines). Table : `train/verif_nashor.mjs`.

## [2026-10-19] ingest | Équipements [Deploy] affichés sur leur battlefield
`replay.snap` : gear sur un battlefield dans `bfs[i].g` (plus dans la base) ; table et lecteur de replays les dessinent là ; test `deploy_gear_is_shown_on_its_battlefield`, robot `train/verif_deploy.mjs` dans la porte. Détail : `pages/radiance.md`.

## [2026-10-20] result | Réglage Texel des poids de l'évaluation : rien de gardé
Demande de l'utilisateur. Outils `engine/texel/` (critères linéaires égaux à `ai.evaluate`, générateur, ajustement logistique par partie). 2 004 parties sh (3100000+) : prédiction du gagnant nettement meilleure (log-loss 0,604 → 0,548), mais en partie 50,6 % ± 2,9 sur 80 paires neuves (3300000+) : on ne sait pas, `ai.EV` inchangé. Détail : `docs/memoire/ia-texel.md`.

## [2026-10-20] decision | Garder un réglage de l'IA : +2 points démontré par test séquentiel
Proposition acceptée par l'utilisateur. `engine/mesure/sprt.py` (H0 50 %, H1 52 %, 5 % / 5 %, plafond 1 600 paires), règle 9 de `CLAUDE.md`, confirmation sur graines neuves. Réglage sans effet : ≈ 1 h 30 en médiane sur ce PC. Vérifié de bout en bout (A = B rejeté après 40 paires). `results_search.json` réparé (entrée écrite en cp1252 par `exp_search.py` sous Windows). Détail : `docs/memoire/ia-sprt.md`.

## [2026-10-20] result | Poids Texel gardés par deux tests séquentiels
Demande de l'utilisateur. Poids Texel contre poids actuels, decks variés (`mesure/sprt.py`, moteur 599127a907) : gardé après 624 paires (3500000+, 53,1 % ± 1,2), confirmé après 408 paires neuves (3600000+, 54,0 % ± 1,4) ; regroupé 53,5 % ± 0,9 (légèrement surestimé par l'arrêt séquentiel). Détail : `docs/memoire/ia-texel.md`.

## [2026-10-20] decision | Poids Texel par défaut dans ai.EV
Demande de l'utilisateur. `ai.EV` = poids Texel, anciens dans `ai.EV_OLD` (`RB_EV=old`). Temps par décision : identique sur les mêmes positions (CPython ≈ 136 ms, Pyodide ≈ 295 ms), ≈ 20 % de plus en partie (positions plus chargées). Deux tests qui écrivaient les anciens poids en dur ajustés. Détail : `docs/memoire/ia-texel.md`.

## [2026-10-20] ingest | Table : base serrée ouverte en grand au toucher (téléphone)
Demande de l'utilisateur : base trop remplie, cartes dures à toucher. Une base serrée (sienne ou adverse) s'ouvre au premier toucher en rangée de grandes cartes qui défile, bandeau « Ta base · n · Fermer » ; robot `train/verif_base.mjs` (vérifié par robot, pas essayé sur un vrai téléphone). Détail : `docs/memoire/riftbound-training-table.md`.

## [2026-10-21] ingest | Runeblade Anvil : pile des bannies et jeu depuis l'exil sur la table
Demande de l'utilisateur. Moteur déjà fidèle (5 tests ajoutés : coût payé, fin à ta Ending Phase, enclume tuée au tour adverse, deux enclumes, deck vide). Table : pile « Bann. » des deux joueurs (zone publique 108.6.e, `snap` champ `ban`), carte jouable marquée BANNIE au bout de la main, version anglaise, compteur dans le lecteur de replays ; robot `train/verif_banish.mjs` dans la porte (vérifié par robot, pas essayé sur un vrai téléphone).

## [2026-10-22] ingest | Table : coûts supplémentaires optionnels proposés (Shimmering Swimmer…)
Signalé par l'utilisateur : la table ne demandait pas s'il voulait détruire une unité ou un gear allié pour Shimmering Swimmer. Moteur juste (les variantes existaient), mais `replay.describe` leur donnait le même libellé et la table (src.html `uniq`) n'en gardait qu'une, sans coût. Touchait aussi Sea Monkey, Akshan, Frostcoat Cub, Masa, Gust Monk, Entrenched Boar, Ekko, Ingenious, Legion Quartermaster, Cruel Patron, Commander Ledros, Kraken Hunter… (pour certaines, coût forcé ou mauvaise cible du coût). Correctif : `cards.play_cost_parts` dans le libellé (« en détruisant Recruit », « avec le coût supplémentaire ») et champ `xc` pour les boutons ; test `additional_cost_variants_have_distinct_labels`, robot `train/verif_cout.mjs` dans la porte (vérifié par robot, pas essayé sur un vrai téléphone).

## [2026-10-27] decision | Revue de performance : moteur et table
Moteur : `Game.clone` (recherche de l'IA) passe par `game._fastcopy` (`__deepcopy__` des classes de `game.py`), `units` / `gear` sans construire `spec`, demande de domaines de `_plan_payment` calculée seulement si besoin : mêmes décisions (empreinte identique sur 6 parties « defaut » et 20 positions « turn »), −17 à −23 % de temps. Table : journal ajouté ligne à ligne (plus reconstruit à chaque coup), glisser limité à une mise à jour par image, agrandi au survol pas redessiné sur la même carte, secondes affichées quand l'IA réfléchit plus de 2 s.

## [2026-10-27] ingest | Gain mesuré dans Pyodide et garde-fou « empreinte » dans la porte
`exp_temps.mjs 777003,777011` (144 positions, Pyodide 32 bits, avant `c860ee8` / après `df24f6a`, une mesure, deux processus en parallèle sur une machine partagée) : Normal (`turn`) 1892 → 1604 ms en moyenne (p95 8,5 → 7,6 s, max 18,6 → 14,9 s) ; Fort (`turn@n=3`) 3604 → 3144 ms (p95 12,3 → 11,3 s, max 35,6 → 31,8 s) ; durée totale 14 min 01 → 12 min 07 (−14 %). Nouvelle étape `empreinte` (`engine/empreinte.py`, `empreinte.json`) : voir `pages/porte.md`. Les 5 parties de l'empreinte sont identiques dans Pyodide (Python 3.12.1, 32 bits), en Python 3.12 et 3.13.

## [2026-10-27] decision | Mémoire des calculs pendant la génération des coups
`Game._memo` (providers, aura_sources, can_pay) pendant la liste des coups : empreinte identique, parties « old » −16 %, recherche « turn » −14 % (mesures en série, deux fois chacune). Contrôle `RB_MEMO_CHECK=1` (recalcul de chaque réponse mémorisée) : attrape une mémoire faussée exprès ; passé sur le fuzz de chaque paquet, 30 parties `t_rand` et l'empreinte. Détails : `docs/memoire/riftbound-engine.md`.
Pyodide (`exp_temps.mjs 777003,777011`, 144 positions, avant `42257ea` / après `8960880`, une mesure, deux processus en parallèle) : Normal 1676 → 1503 ms (p95 7,7 → 7,3 s), Fort 3389 → 3017 ms (p95 11,5 → 11,0 s, max 35,7 → 25,8 s). Le même « avant » mesuré plus tôt donnait 1604 ms : l'écart d'une mesure à l'autre est de l'ordre de 5 %, le gain d'environ 10 % reste au-dessus.

## [2026-10-27] decision | CI plus rapide : parallélisme et robots sur 4 machines
Demande de l'utilisateur (CI de plus en plus longue : 15 à 26 min, dont 14 à 17 min de robots navigateur en série et jusqu'à 8 min 30 d'installation de Chromium). Mêmes contrôles : partie moteur en parallèle (≈ 11 min → 3 min 30 ici), robots répartis sur 4 machines (`RB_PART`), Chromium en cache, une seule CI par commit. Détails : `pages/porte.md`.

## [2026-10-27] decision | Recherche de l'IA : coups générés à la demande dans les simulations
La politique de simulation ne génère plus toute la liste des coups à chaque décision (`Game.advance(lazy=True)`, `ai.PolicyAgent._play_lazy`, réactions sans unité au battlefield passées sans rien générer) : mêmes décisions (empreinte identique ; 144 positions `exp_temps` 777003,777011 identiques coup par coup, suite gardée, hasard et compteurs compris, en `turn` et `turn@n=6` ; contrôle `RB_LAZY_CHECK=1` sur 76 positions 777101). Temps (CPython 3.12, moteurs mesurés en alternance position par position, machine partagée très chargée) : Normal `turn` 3713 → 2412 ms en moyenne (rapport 0,65 ± 0,02), p95 18,1 → 12,2 s ; `turn@n=6` 6850 → 4247 ms (0,62 ± 0,02), p95 28,7 → 17,0 s. Pyodide (deux passes en série, charge très variable) : même sens, chiffre peu fiable. Détails : `docs/memoire/riftbound-engine.md`.

## [2026-10-27] decision | Table : niveau « Très fort » de l'IA
Demande de l'utilisateur (piste « plus de budget » choisie). Niveau 6 : recherche du tour entier avec 6 mondes et un faisceau de 6, 3 mondes pour les autres décisions (`train.LEVEL_CFG`, `cfg["react_n"]`). Coups d'œil 80 paires : Fort contre Normal 52,5 % ± 3,3 (on ne sait pas) ; 6 mondes et faisceau 6 contre Fort 55,6 % ± 2,8. SPRT 1 (4400000+) : gardé, 55,2 % ± 1,7 sur 296 paires ; SPRT 2 de confirmation (4500000+) en cours. Partie de bout en bout dans la table (navigateur intégré). Détail : `docs/memoire/riftbound-search-ai.md`. `texel/gen.py` accepte le mode `turn` (≈ 6 min par partie sous charge) ; `exp_temps.py` sépare « main » et autres décisions.

## [2026-10-27] ingest | Table : boutons de niveau de l'IA sur téléphone
« Très fort » débordait du panneau de l'IA (écrans de 360 px ou moins, ou police agrandie du téléphone) : la rangée passe à la ligne, « Niv. » au-dessus. Contrôle ajouté à `verif_vs.mjs` (vérifié par robot, pas encore essayé sur un vrai téléphone).

## [2026-10-28] result | Banc d'erreurs de cible et de timing de l'IA
Demande de l'utilisateur (« l'IA joue au mauvais timing ou sur la mauvaise cible » ; « oui, le banc »). Outil `engine/banc/banc.py` (gen, rejuge, rejoue, bilan) et `banc/test_banc.py` : juge qui rejoue chaque autre option sur une copie, deux jeux de poids (Texel et anciens) qui doivent être d'accord. 96 parties `turn` (IA Normal), decks variés, 4100000+, moteur a832cbbc81 : 3,4 % ± 0,4 de choix nettement mauvais, 11,1 % ± 1,0 de sorts sans effet visible ; erreurs de résolution systématiques (Faefolk, Promising Future), cibles et timing surtout bruit (42 % de coups différents au rejeu). Détail : `docs/memoire/ia-banc-erreurs.md`.

## [2026-10-28] result | Choix de résolution par simulation (ask_sim) : rejeté par la règle 9
Demande de l'utilisateur (« oui, la résolution »). Point de reprise dans `Game.apply` (drapeau `checkpoint`, jamais copié) et `ai.ask_sim` (chaque option rejouée dans un monde tiré, sans voir la main adverse). Banc : erreurs de résolution 40 -> 8 sur les mêmes positions. SPRT `sh@ask_sim=1` contre `sh`, decks variés, graines 5100000-5100647 : rejeté, 49,3 % ± 1,1 sur 648 paires. Défaut inchangé (coupé, `RB_ASK_SIM=1`). Détail : `docs/memoire/ia-banc-erreurs.md`.

## [2026-10-28] result | Pré-sélection des cibles de sorts (spell_pre) : on ne sait pas
Demande de l'utilisateur (« cibles des sorts »). `ai.spell_prefilter` (variantes d'un sort résolues sur une copie, la meilleure gardée ; sort sans effet retiré en showdown). Banc : erreurs de cible 19 -> 0. SPRT `sh@spell_pre=1` contre `sh`, graines 5200000-5201599 : on ne sait pas, 50,8 % ± 0,7 sur 1 600 paires. Défaut inchangé (coupé, `RB_SPELL_PRE=1`).

## [2026-10-28] result | Coût d'une erreur du banc en victoires : on ne sait pas
Demande de l'utilisateur. `banc/cout.py` : 71 erreurs jouées jusqu'au bout, 16 paires appariées chacune (choix de l'IA contre meilleure option du juge), suite `sh`. Coût moyen −0,8 ± 2,4 points de victoire ; quelques erreurs coûteuses (Punch First +69, Wages of Pain +38), mais 7 « erreurs » font mieux que la « bonne » option (Irresistible Faefolk). La note immédiate juge mal ce qui fait gagner. Détail : `docs/memoire/ia-banc-erreurs.md`.

## [2026-10-28] ingest | Table : bouton « Erreur de l'IA » et coups de l'IA enregistrés
Demande de l'utilisateur (« oui, le bouton » ; « autre erreur » doit être précisée). La partie garde les coups de l'IA (champ `ai`, rejeu fidèle même après un changement de l'IA : `train.ScriptAI`) et les erreurs marquées (raison, précision). Banc humain `engine/banc/humain.py`. Tests `cardsets/test_drapeau.py` (4) ; vérifié dans le navigateur intégré ; robot `train/verif_drapeau.mjs` dans la porte, pas encore lancé ici. `build.sh` : chemin lisible par Python sous Git Bash (Windows). Détail : `docs/wiki/pages/parties.md`.

## [2026-10-28] ingest | Table republiée en artefact claude.ai (GitHub Pages gardé)
Demande de l'utilisateur (« télécharger puis déposer c'est contraignant » ; « une version artefact et garder la version GitHub Page »). https://claude.ai/artifact/5FfNwvwKnVbFY4dbQbxjwR, capacité `db` : parties, coups de l'IA et erreurs marquées enregistrés seuls (collection `games`), lus par Claude avec ArtifactData. Deux passes de publication (142 + 126 fichiers). Chargement dans l'artefact non vérifié par Claude (pas de session claude.ai dans le navigateur intégré). Détail : `pages/publication.md`.

## [2026-10-28] result | Premières erreurs marquées par l'utilisateur (7 parties, 14 marques)
Demande de l'utilisateur (« apprend de mes games »). Bugs corrigés : script de l'IA écrasé entre manches de BO3, coups repris par « Reprendre » perdus (journal `W["ailog"]`). Banc humain : `spell_pre` change 9/14 coups marqués contre 6/24 témoins (IA actuelle : 6/14 contre 9/24) ; restent les unités [Ambush] jouées trop tôt et les placements. Détail : `docs/memoire/ia-banc-erreurs.md`.

## [2026-10-28] decision | Table : unités Ambush gardées et réaction sans préférence (non-infériorité)
Demande de l'utilisateur (« corriger les Ambush », test de non-infériorité). `ai` : `ambush` (politique et feuille) et `tie_react` ; `mesure/sprt.py` accepte `RB_SPRT_H0/H1`. Non-infériorité gardée deux fois (688 paires, 50,6 % ± 0,8 ; 1 448 paires neuves, 49,9 % ± 0,6). Allumé pour la table (`train.TABLE_CFG`), artefact republié. Positions marquées : Rengar gardé en base 3/3, Rengar + Punch First au combat 3/3, Vi inchangé. Détail : `docs/memoire/ia-banc-erreurs.md`.

## [2026-10-29] decision | Règle 10 : réalisme de l'IA
Demande de l'utilisateur (« oui, l'ajouter »). Un réglage qui corrige des erreurs marquées par l'utilisateur est gardé s'il ne fait pas perdre : deux tests séquentiels de non-infériorité (H0 48,5 %, H1 50 %) sur graines neuves. `CLAUDE.md` règle 10, `docs/memoire/ia-realisme.md`.

## [2026-10-30] harness | Garde-fous automatiques (hooks, worktrees)
Demande de l'utilisateur (état des lieux « harness engineering » puis mise en œuvre). `.claude/settings.json` : hooks Node de démarrage, de push (porte verte exigée sur le code poussé) et de fin de session, `pkill -f` interdit ; `scripts/porte_etat.mjs` appelé par `verifier.sh` ; `.worktreeinclude`, `.claude/worktrees/` ignoré ; contrat de tâche et escalade dans `CLAUDE.md`. Détail : [harness](pages/harness.md).

## [2026-10-30] ingest | Table : choix du [Show Off]
Demande de l'utilisateur (« les cartes Show Off ne s'appliquent pas, proposer de montrer ou non »). Les variantes du moteur étaient fusionnées par la page (même libellé) ; la table propose maintenant chaque carte montrable et « Sans Show Off ». Tests `test_show_off_table.py`, robot `verif_showoff.mjs`. Détail : [Radiance](pages/radiance.md).

## [2026-10-30] lint | CI : robot du duel instable
`verif_duel.mjs` tire ses coups avec une graine qui change à chaque lancement et ne comptait « Passer » / « Terminer le tour » que pendant les 6 premières reprises : 0/0 possible, échec au hasard (CI de la PR 77). Il observe maintenant jusqu'à en voir au moins un.

## [2026-11-04] ingest | Table : Fizz, Trickster en images et cibles sur le plateau
Bug signalé par l'utilisateur (capture : « Quel sort lancer ? » = liste de textes de toutes les paires de cibles de Switcheroo, deux fois). La question envoie maintenant `pc` (carte et cibles de chaque option) ; la bulle montre les sorts en images, puis le ciblage habituel sur le plateau répond à la question. Test `test_fizz_table.py`, robot `verif_fizz.mjs` (dans la porte, partie 2).

## [2026-11-04] decision | [Repeat] : table et moteur
Retour utilisateur : la table ne proposait pas de répéter le sort (Repeat accordé et Repeat codé autrement fusionnés, cible de la répétition invisible) ; le moteur ne proposait pas plusieurs Repeat ensemble (820.3). Corrigé, robot `train/verif_repeat.mjs` ajouté à la porte. Voir `pages/etat.md`.

## [2026-11-05] decision | CI : runners fixés sur ubuntu-24.04
`ubuntu-latest` est passé à Ubuntu 26.04, où Playwright 1.56.1 refuse Chromium : tous les jobs table échouaient (main compris, PR #78). `ci.yml` fixe `runs-on: ubuntu-24.04`.

## [2026-11-05] decision | CI : retour à ubuntu-latest, Playwright 1.63.0
Playwright 1.63.0 est la première version qui connaît `ubuntu26.04-x64` (Chromium Chrome for Testing) ; c'est aussi celle du conteneur des agents, donc celle que la porte locale exerce déjà. `ci.yml` : `playwright@1.63.0`, clé de cache mise à jour, `install --with-deps chromium` (nouvelle image, bibliothèques système plus supposées), `runs-on: ubuntu-latest` partout.

## [2026-11-06] correctif | Table : cartes regardées ou révélées depuis un deck montrées
Retour utilisateur : Baited Hook ne montrait pas les 5 cartes. Correctif général (`train.py`, `TGame.emit`) : chaque `look` du joueur et chaque `reveal` (toi ou l'IA, 424) est noté ; la question qui suit montre toutes les cartes en images (prenables à toucher, autres grisées), et sans question (aucune cible, choix unique) elles restent affichées avec « OK » jusqu'au prochain coup. Ce que l'IA regarde en secret reste caché. Les 53 cartes modélisées qui regardent/révèlent le dessus d'un deck passent toutes par `look`, `reveal` ou `predict` (audit du 2026-11-06). Test `table_shows_cards_looked_at_or_revealed`, robot `verif_regard.mjs`.

## [2026-11-06] ingest | Duel : « Rejoindre » ne fait rien
Journal de l'hôte : connexions entrantes sans canal ouvert (liaison WebRTC directe impossible). État ICE journalisé, message clair côté invité après 20 s ; relais TURN à décider (`pages/duel.md`).

## [2026-11-06] fix | Table : payer la puissance en cliquant le Gold ou la rune
Les options de `pay_gold` (0 ou 1 Gold) passaient pour les battlefields 0 et 1 dans `zs` : on cliquait un battlefield pour choisir. Retours de l'utilisateur : toutes les runes doivent pouvoir être choisies, pas une seule, et la question se pose aussi sans Gold. Pour le joueur humain seulement (`every_choice`), `game.pay_choices` pose une question par rune recyclée (`pay_gold` si un Gold peut payer, sinon `pay_rune`), options `("r", uid)` et nombre de Gold (`_plan_payment(prefer=)`) ; l'IA garde `gold_choices` (inchangé). `train._pay_gold_uids` relie chaque option à sa rune ou au Gold, `NOT_LOC` retire `zs` pour les questions à options entières (pay_gold, bullet_time_x, burn_player, choose_player, ava_play). Halo `.rune.img.drop-ok` corrigé. Robot `verif_gold.mjs` dans la porte (partie 4).

## [2026-11-06] ingest | Decks par défaut des 9 légendes de Radiance
Demande de l'utilisateur : des decks par défaut pour les légendes qui n'en avaient pas (Ekko, Evelynn, Jarvan IV, K'Sante,
Mordekaiser, Orianna, Riven, Seraphine, Ziggs). 9 listes `decks/raw/` des Showdowns Sacramento (2026-10-24) et Orlando
(2026-11-01), reconstituées par WebSearch (sites bloqués), `check_raw.py` OK, 54 parties de contrôle sans erreur. Sideboards
souvent incomplets ou absents ; K'Sante vient d'un petit tournoi (52e / 64). `plans_legendes.SANS_PLAN` : pas de plan pour elles.
Le pool du mode `defaut` passe de 49 à 58 decks.

## [2026-11-07] fix | Table : cibles « jusqu'à 2 unités » touchées, battlefields des planches à l'endroit
Captures de l'utilisateur : Bilgewater Tracker proposait toutes les paires d'unités en texte ; dans le choix de la manche 2, Minefield et Ruined Monastery étaient de côté. `train._ask_multi` (`ask.tg`) + `multiMode` côté page (ciblage habituel). Les cases de planche des battlefields demandent +90°, pas -90° (le plateau les montrait la tête en bas) ; vignettes du choix tournées aussi (`bfThumb`). Test `test_cibles_multiples.py`, robot `verif_multi.mjs` (partie 2 de la porte).

## [2026-11-12] ingest | Éditeur de deck : vue « Images »
Demande de l'utilisateur (capture d'une decklist en images) : bouton « Liste / Images », un exemplaire = une image, menu par carte, catalogue masquable (`dkVisual`, `dkPop` dans `train/src.html`). Robot `verif_deckimg.mjs` (porte, partie 3).

## [2026-11-24] decision | Table sur le moteur Rust (WebAssembly)
Pyodide remplacé par `riftbound.wasm` dans le worker de la table ; robots sans Python (`rust/src/train_dbg.rs`) ; différentiel `rust/diff/table.py`. Voir `pages/etat.md`.

## [2026-11-24] restructure | Bascule du moteur en Rust, moteur Python supprimé
Tout tourne en Rust (`rust/` : moteur, 1037 cartes, IA, outils, table en WebAssembly) ; dernier état Python = étiquette `moteur-python-final`. Test différentiel : 2000/2000 parties aléatoires et 200/200 parties IA identiques au Python, référence figée dans `rust/tests/golden.rs`. Documentation mise à jour (`depot`, `porte`, `resultats`, `engine/README.md`...) ; version du moteur suffixée `-rust`.

## [2026-11-24] fix | Patched Porobot est une « Gear Unit » (unité et équipement)
Signalé par l'utilisateur. La base ne donne que « Unit » ; le texte de la carte (« other gear », « (I enter exhausted.) ») confirme, ligne de type non relue sur l'image (réseau bloqué). `spec::UNIT_GEAR` + `Spec::is_gear()` : il se joue comme une unité, entre épuisé (359.2.c/d), et compte comme équipement partout (178.2, 178.3) : Pit Crew se redresse, Ornn's Forge et la légende Ornn s'appliquent, Ornn Blacksmith peut le piocher, « kill a gear » le vise, etc. Les ~45 tests de type « Gear » du moteur relus ; même correction pour l'unit gear d'Orianna là où le test regardait le type seul. Test `rust/tests/unit_gear.rs`. Référence `golden.txt` refigée pour 11 parties (Ornn, Renata), les 301 autres identiques. Les chiffres Ornn et Renata d'avant ne sont plus comparables (nouvelle version du moteur).

## [2026-11-24] decision | Table : 10 niveaux de l'IA
Demande de l'utilisateur (« 10 niveaux comme sur Smash, 1 le plus faible, 10 vraiment très dur »). `ai::LEVEL_TABLE` / `level_opts` : niveaux 1 à 5 = niveau 6 avec 70 / 50 / 35 / 20 / 8 % de coups au hasard ; 6, 7, 8 = anciens Normal, Fort, Très fort ; 9 = 12 mondes, faisceau 8 ; 10 = 24 mondes, faisceau 12. Marches (80 paires, decks variés, 11001000+) : 61,3 ± 3,2 ; 61,3 ± 3,7 ; 64,4 ± 2,7 ; 56,9 ± 3,2 ; 57,5 ± 3,0 ; 58,1 ± 3,1 ; 8 contre 7 : 51,9 ± 2,7 (on ne sait pas) ; 10 contre 9 : 52,5 ± 2,9 (on ne sait pas). 9 contre 8 : test séquentiel gardé, 55,6 % ± 1,8 sur 224 paires (10000000+) ; confirmation (12000000+) en cours à la fusion. Table : dix boutons, « − » / « + » sur téléphone ; anciennes parties (1 / 3 / 6) lues comme 6 / 7 / 8. Porte verte. Détail : `docs/memoire/ia-niveaux.md`.

## [2026-11-24] ingest | Interface inspirée de RiftAtlas
Éditeur de deck : miniatures dans la liste et vue « Stats » (courbe d'énergie par type, puissance et runes, Might) ; sideboard en deux colonnes avec aperçu. Robot `train/verif_stats.mjs` dans la porte. Détail : `pages/etat.md`.

## [2026-11-24] decision | Cartes plus grandes sur la table (ordinateur)
Unités +27 % à l'écran (86×120 à 1893×909), main entière visible, chevauchement quand une rangée est pleine ; `verif_charge.mjs` contrôle la taille. Détail : `pages/etat.md`.

## [2026-11-24] decision | Runes en rangée de cartes (ordinateur)
Runes à côté de la base, taille de carte, épuisées couchées (comme RiftAtlas) ; survol du sideboard sans redessin. `verif_charge.mjs` contrôle leur taille.

## [2026-11-24] decision | BO3 : battlefield puis qui commence, en deux étapes
Comme RiftAtlas et les Core Rules (113, 486.5 avant 115). Détail : `pages/match.md`.

## [2026-11-24] decision | Porte d'intégration accélérée (≈ 32 min → 8 min 55 à froid)
Mesure d'abord : la compilation coûtait ≈ 16 min (LTO refait pour chacun des 28 outils), les contrôles du moteur ≈ 40 s, les robots en série 15 min 19. `lto = false` (parties 3 à 4 % plus lentes), WebAssembly compilé une fois, robots en parallèle (`RB_ROBOTS`). Mêmes contrôles, mêmes empreintes. Voir `pages/porte.md`.

## [2026-11-24] decision | Confort de la table d'après Rift Atlas et TCG Arena
Choisi par l'utilisateur parmi quatre propositions (les quatre) : raccourcis clavier et « ? », recherche de carte Ctrl+K / ⌕, clic droit = fiche, éditeur (filtre de coût, tris, groupes, deck non enregistré). Robot `verif_qol.mjs`. Environnement cloud « riftbound-lab » créé pour autoriser tcg-arena.fr et riftatlas.com. Détail : `pages/etat.md`.

## [2026-11-24] decision | Table : bilan par matchup, testeur de main, exercices tirés des parties
Choisis par l'utilisateur (propositions 1 et 2, puis « des puzzles »). Menu « Bilan » (intervalle de Wilson, « on ne sait pas »), éditeur « Tester la main » (règles 116, 117, 485.7 ; chances exactes), menu « Exercices » (décisions à 3 ou plus du conseil, rejouées sur le plateau). Constat : un conseil isolé de l'IA varie de plusieurs points d'un calcul à l'autre ; les exercices moyennent 8 calculs. Robot `verif_entrain.mjs`. Détail : `pages/etat.md`, `docs/memoire/riftbound-training-table.md`.

## [2026-11-24] fix | Conseil de l'IA moyenné sur 8 calculs
Demande de l'utilisateur après le constat du bruit : « Conseil » (en partie) et « Analyser ce coup » (replay) donnent la moyenne de 8 simulations ± erreur type (`hintEval`) ; « sous 2 c'est du bruit » retiré des textes.

## [2026-11-24] ingest | Ban list du 2026-11-23, decks par défaut refaits à partir de riftatlas.com
10 cartes bannies de plus dans la base ; 58 decks par défaut légaux (37 tournois Radiance, 16 Vendetta, 5 communautaires), en-tête `# defaut:` lu par `train::default_decks`. riftatlas.com est lisible directement : scripts dans `riftbound/decks/riftatlas/`. Aucun tournoi d'après le ban publié ; Akali Heron illégal ; plans par légende à refaire. Détail : `riftbound/decks/README.md`.

## [2026-11-25] decision | Table : quatre lots d'après le simulateur Rift Atlas
Choisis par l'utilisateur (les quatre proposés) : total de Might par battlefield, journal condensé, taille des cartes ; sauts du replay par tour et par point, partie rouverte depuis un fichier ; versions d'un deck, colonne des stats cliquable ; « À toi » dans l'onglet, vibration, écran allumé. Robot `verif_atlas2.mjs`. Hôtes `play.riftatlas.com` et `assets.riftatlas-workers.com` ajoutés à l'environnement cloud ; une partie du simulateur demande un compte (non ouvert). Détail : `pages/etat.md`.

## [2026-11-29] decision | Table : Charm, la destination se choisit toujours
Bug signalé par l'utilisateur : Charm (et tout sort « cible + destination ») glissé sur une zone prenait cette zone pour destination sans rien demander, et l'unité adverse de cette zone n'était plus ciblable. Cause : `info()` (`rust/src/train.rs`) range la destination de la cible dans `loc`, que `dropAt` (`train/src.html`) lisait comme « zone où la carte se joue ». Correctif : drapeau `dst` ; la zone du lâcher ne filtre plus ces coups, la bulle demande « où va la cible ? ». Robot `train/verif_charm.mjs` (ordinateur et format téléphone, toucher simulé ; pas essayé sur un vrai téléphone).

## [2026-11-29] decision | Table : Resonating Strike, le battlefield se choisit d'abord
Bug signalé par l'utilisateur : le choix du battlefield n'apparaissait jamais (clé `bf` du coup ni montrée ni libellée : deux coups au même libellé, la table prenait le premier). Le moteur était juste (battlefield contrôlé, unité à un autre endroit). Correctif : `info()` expose `bf` dans `loc` avec le drapeau `bfc`, `describe` le nomme ; « Cibler » demande d'abord le battlefield (mode `bf` de `train/src.html`), glisser sur un battlefield le choisit. Vaut pour les autres coups « cible + `bf` ». Robot `train/verif_resonating.mjs` (toucher simulé ; pas essayé sur un vrai téléphone).

## [2026-11-29] ingest | Jeu humain d'après 50 replays publics de Rift Atlas
Mesures tour par tour (avancées, énergie gardée, réactions, tours vides) : `docs/wiki/pages/jeu-humain.md`, script `riftbound/replays/riftatlas/extract.js`. IA pas encore mesurée, rien de changé dans l'IA. (Claude, session locale)

## [2026-11-29] decision | Anti-boucle de l'IA
Graine 920045 : 658 attaques identiques dans un tour (combo d'énergie Jhin, Murderous Artist + Fiora, Worthy). `SearchAgent::no_repeat` retire un coup répété depuis le même état quand la main ne peut plus dépenser l'énergie flottante. Test `rust/tests/boucle.rs`. (Claude, session locale)

## [2026-11-29] decision | Sideboard : l'ancien Chosen Champion va au sideboard
`match_::sideboard_swap` et fenêtre de sideboard : l'ancien champion va au sideboard ; un champion pris dans le Main Deck exige une carte entrante de plus (403.4.c). Tests unitaires `match_::tests`.

## [2026-11-29] ingest | Tenir ses runes pour réagir
62 replays bruts de Rift Atlas (main, runes, plateau) : les humains gardent plus avec une réaction en main et quand l'adversaire peut attaquer ; un battlefield attaqué est moins souvent perdu avec une réaction payable. `open=12` rejeté par sprt, réglage `react_utile` en test. Page `docs/wiki/pages/tenir-runes.md`. (Claude, session locale)

## [2026-11-29] decision | Sideboard : l'ancien Chosen Champion va au sideboard
`match_::sideboard_swap` et fenêtre de sideboard : l'ancien champion va au sideboard ; un champion pris dans le Main Deck exige une carte entrante de plus (403.4.c). Tests unitaires `match_::tests`.

## [2026-11-30] decision | Anti-boucle étendu aux états strictement répétés
Graine 970085 : `sprt` bloqué 2 h 30 par une partie sans fin (deux unités déplacées à tour de rôle). `no_repeat` retire désormais un coup déjà joué ce tour depuis le même état exact ; test `rust/tests/boucle.rs`. Voir `pages/tenir-runes.md`.

## [2026-11-30] ingest | Table : base qui rognait des unités, carte injouable muette, barre du haut
Ordinateur : la base ne défile plus, ses unités se chevauchent (une 4e unité sortait du cadre) ; colonnes runes / base en 2/5 - 3/5.
Glisser une carte injouable de ta main dit pourquoi (timing sûr, règle 310.1.a ; sinon « coût, cible ou condition ») au lieu de ne rien faire (« mon deuxième Jhin n'apparaît pas » : Jhin n'était pas jouable pendant le tour d'Ekko).
Barre du haut sur une ligne : score du match et résultat ne rétrécissent plus ; sous 1240 px, titre réduit au logo, donne et sauvegarde masquées.

## [2026-11-30] decision | Table : zones délimitées par leurs seuls coins
Demandes de l'utilisateur : « au lieu de mettre des gros carrés, mets des délimitations comme sur RiftAtlas », puis « mets que les coins des cadres ». Zones et battlefields sans fond ni cadre ; quatre équerres par `::after` (`da.css`, couleur `--k`) ; battlefield contrôlé : équerres et lueur à la couleur du joueur, showdown en or ; joueur actif : trait doré au bord de sa moitié.

## [2026-11-30] decision | Table : les runes ne bougent plus
Demande : « je préfère que les cartes se chevauchent plutôt que le plateau bouge ». Mesure : la zone des runes a déjà une taille fixe (0 à 12 runes) ; ce qui bougeait, ce sont les runes (centrées, et une rune épuisée prenait plus de place). Runes alignées à gauche, même place pour une rune prête ou épuisée (largeur d'une rune couchée), chevauchement quand la zone est pleine (ordinateur). Puis, à la demande, zone des runes agrandie : runes et base à parts égales.

## [2026-12-01] ingest | Décisions d'attaque des humains (69 replays)
`attaques.js` : renforts, choix libre / attaque, unités laissées à la base à 6-7 points, replis, cible la plus faible, comparés au niveau 8. Voir `pages/jeu-humain.md`. Deuxième boucle de l'IA (graine 980078) non corrigée : test de victoires toujours sans verdict.

## [2026-12-01] decision | Simulations de l'IA : même déplacement borné à 3 par tour simulé
Graine 980078 : le combo Jhin + Fiora occupait les 600 coups de chaque simulation (`rollout_policy`), une décision durait des minutes. Borne ajoutée, test `rust/tests/boucle.rs`. Voir `pages/tenir-runes.md`.

## [2026-12-01] ingest | 8 replays Rift Atlas neufs : contrôle des écarts humains / IA
77 replays bruts au total (8 nouveaux, hors Git). Sur les 8 neufs : renforts plus fréquents chez les humains confirmés (2,9 σ), « attaque plutôt que battlefield libre » même sens ; « unité laissée à la base à 6-7 points » non confirmé ; « les gagnants gardent plus souvent une réaction payable » inversé, 1,2 σ sur les 77 : abandonné. Voir `pages/attaques-humaines.md` et `pages/tenir-runes.md`. (Claude, session locale)

## [2026-12-01] decision | IA : réglage `renfort` (désactivé par défaut) et mesure « attaque seule » corrigée
`renfort=x` (`ai.rs`, `extra_defenders`) : bonus de fin de tour par unité en plus de la première sur un battlefield tenu seul ; `renfort=4` amène les renforts au niveau humain (0,37 par tour). Test de victoires en cours. « Attaque seule » était faussée (défenseur tué par un sort puis battlefield repris) : `attaques.js` mesure aussi l'issue en fin de tour ; l'IA prend le battlefield adverse plus souvent que les humains (≈ 38 % contre 23 % ± 3), cause inconnue. Voir `pages/attaques-humaines.md`. (Claude, session locale)

## [2026-12-01] decision | Plan : IA par apprentissage
Constat : plus de calcul ne rapporte presque plus (niv10 contre niv9 52,5 % ± 2,9) ; seule la connaissance apprise (Texel) a rapporté. Plan en 4 étapes (diagnostic, réseau de valeur, politique apprise, boucle), chacune gardée seulement par `sprt`. Rien de commencé. Voir `pages/ia-apprentissage.md`. (Claude, session locale)

## [2026-12-01] resultat | IA par apprentissage : étape 0, critère non atteint
8 000 parties `turn`, 107 501 positions, contrôle par partie. Un modèle sur l'état complet prédit mieux le gagnant (log-loss -0,056 ± 0,006), mais -0,047 vient des seules légendes en présence, inutiles pour choisir un coup ; gain utile -0,009 ± 0,003 (seuil 0,02). Réseau de valeur non lancé. Voir `pages/ia-apprentissage.md`. (Claude, session locale)

## [2026-12-01] resultat | IA : test « voit tout » (information cachée)
Réglage diagnostic `voit=1` (`ai.rs`, désactivé par défaut) et `niv8@réglage` accepté par `exp_search`. 80 paires niv8 qui voit la main adverse et l'ordre des decks contre niv8 : 52,5 % ± 3,4, on ne sait pas ; gain au plus ≈ +9 points. Voir `pages/ia-apprentissage.md`. (Claude, session locale)

## [2026-12-02] resultat | IA : test « sans simulation » (horizon 0)
`niv8@h=0` (`exp_search` accepte `h` sur un niveau) contre niv8 : 58,1 % ± 3,4 puis 53,8 % ± 3,3 sur graines neuves (on ne sait pas), 2,8 fois plus rapide. Les simulations de 2 tours n'apportent rien de mesurable. Voir `pages/ia-apprentissage.md`. (Claude, session locale)

## [2026-12-02] resultat | IA : sans simulation, niv8 est plus fort (sprt gardé deux fois)
`niv8@h=0` contre niv8 : non-infériorité gardée (136 paires, graines 4600000, 62,9 % ± 2,5), puis test de gain H0 50 % / H1 52 % gardé sur graines neuves (360 paires, 4700000, 54,4 % ± 1,5), 2,8 fois plus rapide. Pas encore appliqué aux niveaux de la table. Voir `pages/ia-apprentissage.md`. (Claude, session locale)

## [2026-12-03] decision | Table : niveaux 9 et 10 sans simulation
Tous les niveaux sans simulation : niv9 ne bat plus niv8 (48,1 % ± 2,4, 80 paires, graines 4800000). Décision de l'utilisateur : seuls les niveaux 9 et 10 passent à horizon 0 (`level_opts`), 1 à 8 inchangés. Ordre niv9 > niv8 avec ce réglage non encore mesuré. (Claude, session locale)

## [2026-12-03] resultat | Table : niv9 sans simulation contre niv8
80 paires, graines 5000000 : 51,9 % ± 3,1, on ne sait pas si le niveau 9 reste plus fort que le 8 ; niv9 décide désormais un peu plus vite que niv8. Voir `docs/memoire/ia-niveaux.md`. (Claude, session locale)

## [2026-12-04] ingest | Neeko, Blending In modélisée
Plusieurs légendes par joueur (107.4.d.1-2), 3 légendes choisies à la construction (103.1), éditeur et table ; Power Neutral payable avec n'importe quelle rune (bug). Détail : `pages/radiance.md`.

## [2026-12-06] resultat | Méta d'après ban, decks par défaut et plans des légendes méta
1 177 listes de 5 tournois d'après ban (riftatlas.com : Budapest, Manille) : `docs/vault/Méta après ban (décembre 2026).md`. 42 decks par défaut remplacés. 14 plans par légende refaits d'après les listes, mode `meta`, sprt gardé deux fois (52,9 % ± 1,1, 504 paires, graines 12100000 ; 53,0 % ± 1,1, 448 paires, graines 12200000), branchés dans la table pour les 16 légendes méta. Voir `docs/memoire/plans-par-legende.md`, `pages/etat.md`.

## [2026-12-06] resultat | Plans des guides : codés, non branchés ; gain des plans de la table revu à la baisse
Guides riftbound.gg et shonentcg lus en entier (`riftbound/gameplans/guides_2026-12-06/`). Plans des guides (« @plan=leg ») : 50,9 % ± 0,6 contre l'IA sans plan (1 600 paires, graines 12700000), 50,4 % ± 0,6 contre les plans des listes (1 264 paires, 12600000) : non branchés. Plans de la table à taille fixe : 51,1 % ± 0,6 (1 600 paires, 12900000), loin des 53 % des deux sprt. Voir `docs/memoire/plans-par-legende.md`, `docs/memoire/ia-sprt.md`.

## [2026-12-10] resultat | Règles tirées des VOD humaines : gardées à la table
5 règles de `rust/src/vod.rs` (`vod_dk`, `vod_nu`, `vod_moteur`, `vod_sc`, `vod_lache`) : sprt de non-infériorité au niveau 8, garde (192 paires, graines 9300000 ; 616 paires, graines 9400000, 50,1 % ± 0,6). Allumées dans `ai::level_opts`. `vod_sab` trop rare, éteinte. Voir `pages/vod-humains.md`. (Claude, session locale)

## [2026-12-10] decision | Table : niveaux 9 et 10 supprimés
Demande de l'utilisateur, sans nouveau test (niv9 contre niv8 51,9 % ± 3,1 sur 80 paires, niv10 non mesuré). `LEVELS` = 8, huit boutons. Voir `docs/memoire/ia-niveaux.md`. (Claude, session locale)

## [2026-12-10] ingest | Table : indications et animations d'après Rift Duels
Pastilles de type et de timing, rôles du combat, chaîne en liste, animations (réglage `rbt-anim`) ; robot `train/verif_riftduels.mjs`. Détail : `pages/etat.md`, mémoire de la table.

## [2026-12-11] ingest | Table : cinq outils d'après UltraRift et Rift Duels
Jouer en un clic, liens de partage, page « preuve », bac à sable (`train::bac_new`, tests `rust/tests/bac.rs`), robots `verif_unclic`, `verif_liens`, `verif_preuve`, `verif_bac`. Porte : 312 parties de référence (300 + 12), pas 300. Détail : `pages/etat.md`, mémoire de la table. (Claude, session locale)

## [2026-12-18] ingest | Audit d'architecture, recherches par nom indexées
Audit en 6 agents, page `pages/architecture.md` (carte actuelle, cible, plan en 12 étapes). `rust/src/nommap.rs` : `exp_search` −28 %, `empreinte` −36 %, `t_rand` −32 % (n = 3), sorties identiques. `train/inter.js` et liste `PY` retirés. (Claude, session cloud)
## [2026-12-18] ingest | Front : modules partagés, i18n chargé à la demande, CSS minifié
`riftbound/web/shared/` (`dom.js`, `cards.js`) inliné par `build.sh` dans la table (marqueurs `/*SHARED_DOM_JS*/`, `/*SHARED_CARDS_JS*/`) et dans `replays.html` ; `i18n.js` (116 Ko) chargé seulement en anglais (amorce `i18n-boot.js`) ; CSS de `base.css`/`da.css` minifié. `build/train.html` : 639 861 → 518 992 octets.
## [2026-12-18] restructure | Puzzles Akali – Yi sur le vrai moteur
Le second moteur JS des puzzles (`riftbound/puzzles/engine.js`, sans test) est supprimé : les 6 puzzles sont des positions du bac à sable (`puzzles.json`), page `puzzles.html`, test `rust/tests/puzzles.rs`, robot `verif_puzzles`. Les 6 solutions tiennent. Détail : `pages/etat.md`. (Claude, agent)

## [2026-12-18] decision | Refonte de l'architecture (« fait tout »)
Observateurs (le moteur ne dépend plus de la table ni de l'IA), `ai/` et `train/` découpés, `outils/commun`, `cardsets/common.rs`, `cards_helpers/`, puzzles sur le moteur wasm, replays sur l'IA réelle, réglages `ask_sim` et `spell_pre` retirés, `sim/` et `rust/diff/` supprimés, CI et porte plus rapides, garde-fou `tests/empreinte_niveaux.rs`. `exp_search` −37 % (70,1 ± 0,9 → 44,0 ± 0,8 s, n = 3), sorties identiques. Voir `pages/architecture.md`. (Claude, session cloud)

## [2026-12-21] decision | Plan de préparation au tournoi (Akali)
L'IA est le seul adversaire de l'utilisateur ; plan en 6 étapes validé, mini-Maia (préférences apprises des replays) compris. Étape 1 lancée : plans d'après ban d'Akali et de LeBlanc, niveau 8 sans simulation à remesurer. Voir `pages/plan-tournoi.md`. (Claude, session locale)

## [2026-12-21] ingest | Version PC de la table
`riftbound/pc/` : serveur local, installateur, icône du bureau ; parties, decks et temps de réflexion (`tm`) rangés sur le PC de l'utilisateur. GitHub Pages inchangée. Voir `pages/version-pc.md`. (Claude, session locale)

## [2026-12-21] ingest | Confort d'usage : quatre lots en parallèle
Cinq éclaireurs puis six agents (données, reprise, partie, tournoi, analyse, téléphone) ; choix de l'utilisateur : « tous les lots ». Six robots ajoutés à la porte, `rust/tests/reprise.rs`, `rust/src/train/prevision.rs`, `train/sw.js`. Détail : `pages/etat.md`, mémoire de la table. (Claude, session cloud)

## [2026-12-21] ingest | Akali : la légende s'active aussi au tour adverse (choisir sans déplacer)
Signalé par l'utilisateur. « If it's your turn » ne conditionne que les instructions, à la résolution (135.2.b.5.b, qui cite la carte, Core Rules du 2026-10-09) ; la cible est choisie à la mise en chaîne (355.8), donc Irelia, Fervent gagne +1 (383.4.b). Le moteur refusait l'activation. L'humain a toutes les cibles ; l'IA seulement si « choisir » déclenche quelque chose (Irelia, Fervent ; Spirit Wheel ou légende Irelia prêtes). Libellé « choisit sans déplacer ». Test : `rust/tests/akali_choisir.rs` ; 2 parties de référence refigées sur 312 (premier écart : la nouvelle option).

## [2026-12-21] decision | Refonte visuelle de la table (« Observatory »)
Menu en estampe, battlefields remplis par leur illustration (76 décors), boutons en blocs d'encre, grand score, chaîne masquée quand elle est vide. Décisions de l'utilisateur sur maquette ; moteur inchangé. Robot `verif_accueil`. Voir `pages/design.md`. (Claude)

## [2026-12-21] decision | Niveau 8 sans simulation ; réglage `lutte` à l'essai
56,2 % ± 1,4 contre l'ancien niveau 8 (400 paires `meta`), adopté par l'utilisateur. `lutte` départage les coups quand toutes les suites perdent (l'IA passait ses tours) : éteint, mesures en cours. Voir `pages/plan-tournoi.md`, `pages/entrainement-tournoi.md`. (Claude, session locale)

## [2026-12-21] decision | Audit « rendu IA » de la table
Demande de l'utilisateur (« repère tout ce qui ressemble à de l'IA et corrige »). Visuel et textes FR/EN de la table, pages « preuve » et puzzles. Corrigé au passage : choix BO1/BO3 du duel et ambiance sonore retenus, invisibles depuis la refonte. Règles à garder dans `pages/design.md`. (Claude)

## [2026-12-21] ingest | Bac à sable : noms de cartes à virgule acceptés
Le formulaire coupait « Irelia, Fervent » à la virgule (« carte inconnue »), y compris pour un lien `#pos=` ouvert puis lancé. `bacList` prend maintenant le nom connu le plus long. Deux contrôles dans `verif_bac.mjs`. (Claude)

## [2026-12-22] resultat | Règles des matchs de pros dans le niveau 8 ; mini-Maia écarté
38 vidéos d'après ban relevées, 6 idées codées, mesurées une par une ; retenues : tour adverse simulé et borné, fin de tour prudente, attaquer avant le sort, garder son contre (deux tests de non-infériorité gardés). Préférences humaines (`h_humain`) : 46,5 % ± 1,3, éteintes. L'IA sideboarde ; 10 decks adverses renouvelés. Voir `pages/nuit-2026-12-22.md`, `pages/mini-maia.md`. (Claude, session locale)

## [2026-12-22] decision | Porte ciblée sur le PC, porte complète dans la CI
`verifier.sh cible` avant un push de branche ; main exige la CI verte sur le commit exact ou `tout` ici. Une seule porte à la fois par PC, port occupé évité. Détail : `pages/porte.md`.

## [2026-12-22] decision | Menu sans défilement au téléphone
Le menu débordait sur le téléphone de l'utilisateur (329 px de large). Corrigé dans `observatoire.css`, contrôlé par `verif_accueil.mjs`. Voir `pages/design.md`.

## [2026-12-22] resultat | Swarm sur le niveau 8 : deux bugs, mulligan gardé une première fois
`h_menace` jamais lu avec `h_mix`, coups sur jetons jamais prévus ; corrections et réglages éteints. `mull2=2` : premier sprt « garde » (872 paires), confirmation en cours. Voir `pages/swarm-ia-2026-12-22.md`. (Claude, session cloud)

## [2026-12-22] decision | Nouveau mulligan au niveau 8
`mull2=2` gardé par deux tests séquentiels (872 et 544 paires), allumé dans `level_opts(8)` ; remplace aussi le mulligan des plans de légende. Voir `pages/swarm-ia-2026-12-22.md`. (Claude, session cloud)

## [2026-12-22] ingest | Mode Tournoi de la table et guide Akali branché
3 à 9 BO3 à la suite sans aides, adversaires tirés selon la méta ; guide d'après ban dans « Plans » : `pages/match.md`.

## [2026-12-22] ingest | Rejeu : le mulligan de l'IA est enregistré
Un changement du mulligan de l'IA ne rend plus les parties impossibles à rejouer ; les anciennes gardent l'ancien mulligan : `pages/version-pc.md`.

## [2026-12-22] decision | Réactions du niveau 8
`react_plan=1,react_mix=0.35` gardé par deux tests séquentiels (584 et 280 paires, par-dessus `mull2=2`), allumé dans `level_opts(8)`. Voir `pages/swarm-ia-2026-12-22.md`. (Claude, session cloud)

## [2026-12-22] decision | Deux bugs de la recherche corrigés au niveau 8
`h_men_mix=1,jetons=1` : deux tests de non-infériorité gardés (144 et 80 paires), allumés dans `level_opts(8)`. Voir `pages/swarm-ia-2026-12-22.md`. (Claude, session cloud)

## [2026-12-23] resultat | Poids selon le trait (`ev_fin`) rejetés
46,2 % ± 1,8 après 240 paires (sprt, graines 83000000), malgré une meilleure prédiction du gagnant. Voir `pages/swarm-ia-2026-12-22.md`. (Claude, session cloud)

## [2026-12-23] resultat | Gain total du swarm IA au niveau 8
58,2 % ± 1,5 contre le niveau 8 d'avant (400 paires à taille fixe, graines neuves 84000000, decks `meta`, plans de la table). Voir `pages/swarm-ia-2026-12-22.md`. (Claude, session cloud)

## [2026-12-23] decision | Équipe de dev en sous-agents
La session principale code ; `cartes`, `ia`, `simulation`, `design`, `retex` cherchent, mesurent et relisent sans modifier. Rôles réécrits pour le moteur Rust, lanceur tmux et rôle du chef supprimés, missions d'octobre archivées. Voir `pages/equipe.md`. (Claude)

## [2026-12-23] decision | Niveau 8 : valeur apprise, réponse adverse cherchée, mulligan appris
Nuit demandée par l'utilisateur. Gardé par deux tests séquentiels contre le niveau 8 du 22 décembre : 120 paires sur les 58 légendes (62,5 % ± 2,7 affichés) et 96 paires `meta` (65,6 % ± 3,1). Trois défauts trouvés par la relecture de `retex` et une IA qui ne concluait plus, corrigés avant ces tests. Voir `pages/nuit-2026-12-23.md` et `memoire/ia-valeur.md`. (Claude)

## [2026-12-23] ingest | Comportements de joueurs, 14 vidéos et 32 articles
Synthèse `riftbound/gameplans/pros_2026-12-23/comportements.md`, 14 fiches de plus dans `tournois_2026-12/fiches/` (546 décisions). (Claude, deux agents)

## [2026-12-23] ingest | Version PC : nouveau niveau 8 installé
À la demande de l'utilisateur. Essai sur une copie, puis installation ; parties, decks et guide personnel inchangés. L'attente à l'écran vient surtout des pauses d'affichage, pas de la réflexion. Voir `pages/version-pc.md`. (Claude)

## [2026-12-23] decision | Cartes jouées face cachée : choix limités à leur battlefield
Signalé sur la table (Bedeviling Stranger) ; corrigé aussi pour Elnuk Herd, Here to Help, et pour le joueur humain Blastcone Fae et Kennen, Keeper of Balance (811.1.d.1 à .3), tests `rust/tests/caches.rs`, 3 parties de référence refigées.

## [2026-12-23] decision | Audit de l'outil, lot 1 : failles, cartes, coach, Bilan
Demandé par l'utilisateur après un audit à 5 agents. Tests `rust/tests/ici.rs`, `cibles_texte.rs`, `coach.rs` et cas piégés dans `verif_donnees.mjs` ; 1 partie de référence refigée (9011, Vi, Peacekeeper). Conseil plus lent : moyenne provisoire affichée (`verif_entrain.mjs`). `scripts/verifier.sh` et `build.sh` tournent sous macOS (bash 3.2, sans `timeout` ni `stat -c`). Détail : `pages/etat.md`. (Claude)

## [2026-12-24] decision | Effets et scènes de match
Demandés par l'utilisateur, puis refaits « pas slopesques » : on anime les vraies cartes, sans symbole inventé. Socle `fx.js`, modules `fx/`, scènes de tournoi, BO3 et duel, sons Kenney. Cause du manque d'animations trouvée : `show()` les coupait (94 sur 113). Robots `verif_effets.mjs`, `verif_scenes.mjs`. Détail : `pages/effets.md`. (Claude)

## [2026-12-24] decision | Pose d'une carte corrigée
Signalé par l'utilisateur : le vol part du lâcher et non de la main, sans rotation en route ni image vide (`fx.js`, `fx/cartes.js`). Contrôle au glisser dans `verif_effets.mjs`. (Claude)

## [2026-12-24] decision | Sehuy, l'adversaire
L'utilisateur veut une mascotte contre qui on joue, et la nomme Sehuy. Un ours fait de ciel étoilé, une étoile par niveau. Page seulement, robot `verif_sehuy.mjs`. Détail : `pages/sehuy.md`. (Claude)

## [2026-12-24] decision | Sehuy dans le paysage
« On dirait qu'il flotte » : l'ours est maintenant sur la neige de l'estampe (ombre, traces, pattes enfoncées), ou dans le bouton « Jouer » sur petit écran. Contrôle sur neuf tailles d'écran dans `verif_sehuy.mjs`. (Claude)

## [2026-12-25] ingest | Images HD des cartes
Signalé par l'utilisateur : flou pendant les animations (vignettes de 200 px agrandies). Images officielles en 520 et 744 px (`hd/`, `hd.py`), contrôle `verif_hd.mjs`. Environnement cloud « riftbound-lab » créé avec l'accès à `cmsassets.rgpub.io`. (Claude)

## [2026-12-25] decision | Matière d'aquarelle, façon GRIS, dans la nuit marine et or
Demandes de l'utilisateur ; une version claire sur papier a été essayée puis écartée (« plus subtil, un mélange »). Peinte par `riftbound/train/aquarelle.py` ([design](pages/design.md)).

## [2026-12-25] ingest | Musique d'ambiance pendant la partie
Boucle de 80 s calculée dans la page (aucun fichier), case et volume au menu « ♪ », robot `verif_son.mjs` complété. Écoutée et validée par l'utilisateur. Détail : `docs/memoire/riftbound-training-table.md`.

## [2026-12-26] decision | Client : navigation commune, page Cartes, S'entraîner, Réglages
Demande de l'utilisateur d'après la capture d'un autre simulateur, DA gardée. Remplace les quatre rubriques de l'accueil ([client](pages/client.md)).

## [2026-12-26] ingest | Robot verif_effets : carte glissée mesurée seule
Le contrôle comptait les images affichées pendant le vol et échouait quand la machine était chargée (CI de `efbaf30` et `baf4fdf` ; même échec avant et après le client, 6 essais sur 6 chacun). Il tourne maintenant seul, avec une nouvelle mesure si les images manquent ; un mauvais trajet échoue toujours.

## [2026-12-26] decision | Table inclinée à 6° sur ordinateur
Choix de l'utilisateur ; réglage pour revenir à plat ([client](pages/client.md)). Robots `verif_scenes` (trois touchers) et `verif_effets` (survie) : une mesure arrivée trop tard sur une machine chargée est refaite, au lieu d'échouer et de bloquer la mise en ligne.

## [2026-12-26] ingest | Arts alternatifs et images des jetons
Demande de l'utilisateur. 386 variantes au choix, carte par carte ; les six jetons sans image en ont une. Page seulement, moteur inchangé, robot `verif_arts.mjs`. Environnement cloud ouvert à `wiki.leagueoflegends.com`, `api.rifthunt.com`, `rifthunt.com` et `tcgplayer-cdn.tcgplayer.com` ([arts](pages/arts.md)). (Claude)

## [2026-12-27] decision | Shuriken Flip choisit l'unité qu'il déplace
Signalé par l'utilisateur : Irelia, Fervent ne gagnait pas +1. L'unité déplacée est une cible (355.10, 383.4.b) ; seule la cible des dégâts était comptée comme choisie. Test `rust/tests/flip_choisit.rs` (depuis la main et avec Flow) ; corrigé aussi pour Repeat et les choix refaits, sans test. (Claude)

## [2026-12-27] resultat | Akali lovestorm contre la méta, et nouvelle liste jugée
Nuit du 24 demandée par l'utilisateur : Ruined Monastery au lieu de Targon's Peak et plan Decree of Focus contre Rengar et Kai'Sa démontrés au niveau 8 ; changements de cartes non démontrés. Le 27, nouvelle liste (échange déduit) : -4,8 ± 1,1 points, deux lots de graines neuves, niveau 8 allégé. Outil `banc_deck` ajouté. Voir `pages/nuit-2026-12-24.md`. (Claude)

## [2026-12-28] decision | Menus épurés
Demande de l'utilisateur (« trop d'encarts, ça fait IA slop »), captures de Nexus Table à l'appui : un seul bouton peint par écran, actions rares sous « ⋯ », decks et parties en images, face-à-face avant la partie, main de départ en scène. Voir [design](pages/design.md) et [client](pages/client.md). (Claude)

## [2026-12-28] decision | Mes parties, façon op.gg
Demande de l'utilisateur (capture d'op.gg) : une ligne par match qui s'ouvre sur ses statistiques, comptées dans le journal du moteur. Robot `verif_parties.mjs`. Voir [client](pages/client.md). (Claude)

## [2026-12-28] decision | Choix du battlefield sans cadres
Demande de l'utilisateur, capture à l'appui : trois grandes illustrations posées sur le plateau, qu'on voit derrière. Voir [design](pages/design.md). (Claude)

## [2026-12-28] decision | Revue de partie graphique et explicative
Demande de l'utilisateur : « Analyser » (courbe des chances, moments clés, flèches, pourquoi). Juge séparé de la recherche, sur des graines neuves ; il remplace l'ancien panneau d'« Analyser ce coup ». Outil `valeur calib`. Voir [revue](pages/revue.md). (Claude)

## [2026-12-28] decision | Un art par exemplaire, jamais chez l'adversaire
Retour de l'utilisateur : « pas pour toutes les cartes mais pour LA carte, là le skin change pour tout le monde ». L'art choisi dans l'éditeur ou en partie ne vaut que pour cet exemplaire ; la page Cartes règle toutes les siennes. Voir [arts](pages/arts.md). (Claude)

## [2026-12-28] decision | Affiches des légendes recadrées
Demande de l'utilisateur, capture à l'appui (« mal calibrée ») : les visages au centre, sans runes ni cadre, sur les 162 dessins de légende. Voir [design](pages/design.md). (Claude)

## [2026-12-28] ingest | Plans de jeu en images et créateur de plan par deck
Demandé par l'utilisateur. Fiches rendues en cartes, plans du joueur dans `rbt-plans`, relus au mulligan. Voir `docs/memoire/riftbound-training-table.md`. (Claude)

## [2026-12-28] decision | Exercices et Puzzles retirés de S'entraîner
Demande de l'utilisateur (« pas pour tout le monde », pour l'instant). Entrées de menu seulement : page des puzzles et exercices d'une partie gardés. Voir [client](pages/client.md). (Claude)

## [2026-12-28] decision | Plusieurs portes d'intégration en même temps
Demande de l'utilisateur : une porte bloquait toutes les branches du PC. Une porte par worktree, 3 à la fois sur le Mac, ports séparés, cœurs partagés. Voir [porte](pages/porte.md). (Claude)

## [2026-12-28] decision | Hook de fin de session retiré
Demande de l'utilisateur : il réclamait à une session la porte pour le code d'une autre. Le contrôle avant push reste. Voir [harness](pages/harness.md). (Claude)

## [2026-12-28] ingest | Équipements attachés ciblables et visibles au survol
Demandé par l'utilisateur (Brittle Steel). Robot `verif_cibles.mjs` complété. Voir `docs/memoire/riftbound-training-table.md`. (Claude)

## [2026-12-28] ingest | Deux mesures du 27 décembre versées au wiki
Restées dans un dossier local : [Akali contre les grosses unités](pages/akali-gros-monstres-2026-12-27.md) et [nouvelle liste lovestorm](pages/lovestorm-2026-12-27.md). (Claude)

## [2026-12-28] decision | Audit de sécurité : messages du duel et entrées forgées
Un coup de l'ami hors de son tour est refusé ; `first`, l'état de match et le JSON tronqué rendent une erreur au lieu de paniquer ; `?peer=` limité à localhost ; repli `/tmp` de `verifier.sh` retiré. Voir [duel](pages/duel.md). (Claude)
## [2026-12-28] decision | Image Docker distroless de la table, Renovate
Demandé par l'utilisateur : `Dockerfile`, CI `docker.yml` (Trivy, publication ghcr.io depuis main), `renovate.json`. Voir `pages/depot.md`. (Claude)
## [2026-12-28] lint | Robots verif_parties et verif_scenes sensibles à la charge
CI de main rouge puis verte à la relance (`6e535c3`), sans lien avec le code poussé : même échec reproduit sur le main d'avant. `verif_parties` lisait une sauvegarde automatique au lieu de la partie finie ; `verif_scenes` avait des attentes fixes (4 réussites sur 8 sous charge, 12 sur 12 après). (Claude)

## [2026-12-28] decision | La revue raconte des enchaînements, pas des instants
Demande de l'utilisateur. Tour entier contre tour entier, suivi trois tours plus loin (`replay_turn`) ; phases, battlefields tenus, habitudes (`histoire.js`). Remplace la liste de coups isolés. Voir [revue](pages/revue.md). (Claude)

## [2026-12-28] decision | La revue se regarde : film, « Et si ? », bilan en images
Demande de l'utilisateur (« plus approfondie, visuel, mais quand même intuitif »). Mini-plateaux pilotés par la courbe, deux futurs côte à côte dans un tirage qui ne contredit jamais la moyenne, origine des écarts, rapport de force, cartes qui attendent. Voir [revue](pages/revue.md). (Claude)

## [2026-12-29] mesure | La revue de partie dit vrai en moyenne
Question de l'utilisateur (« les analyses sont fiables ? »). `banc_revue`, deux lots de 48 parties finies par des IA de niveau 8 : tours signalés annoncés 18,0, réels 18,7 ± 2,3 points sur les graines neuves. Correction des chances essayée et rejetée. Trois pannes de rejeu ou d'analyse trouvées et corrigées. Voir [revue](pages/revue.md). (Claude)

## [2026-12-29] decision | « Et si ? » se joue avec tes vraies pioches
Demande de l'utilisateur (« j'ai même pas pioché Tryndamere »). Les tours d'après suivent l'ordre réel de son deck, des deux côtés ; les cartes de Sehuy restent tirées au hasard. Analyses gardées à relancer, `banc_revue` pas remesuré. Voir [revue](pages/revue.md). (Claude)

## [2026-12-29] ingest | Turnseer analysé, auto-jeu lancé
Demandes de l'utilisateur (« je veux l'implémenter ici », « continue jusqu'à battre le niveau 8 »). `rust/src/autojeu/`, outil `autojeu`. Réseau seul : 56,0 % ± 1,2 contre le glouton ; avec simulations, niveau 8 pas encore départagé. Voir [auto-jeu](pages/autojeu.md) et [Turnseer](pages/turnseer.md). (Claude)

## [2026-12-29] mesure | L'auto-jeu bat le niveau 8
Version 1200 avec simulations : deux `sprt` gardés (256 paires `defaut`, 160 paires `meta`), 58,0 % ± 3,3 à taille fixe. Le niveau 8 joue mal LeBlanc (43,9 % contre 61,0 % pour le réseau, mêmes listes). Voir [auto-jeu](pages/autojeu.md). (Claude)

## [2026-12-29] decision | Niveau 9 de la table : le joueur appris par auto-jeu
Décision de l'utilisateur (« la version 1200 est le niveau 9 »). Bouton 9 « Expert », Sehuy avec la Polaire, script `scripts/entrainer.sh` pour continuer sur son Mac. Panne trouvée avant livraison : la table perdait ses simulations. Voir [auto-jeu](pages/autojeu.md). (Claude)

## [2026-12-29] decision | L'analyse dit à quelles cartes jouer autour
Demande de l'utilisateur (« c'est pas des échecs »). Réactions essayées au pire moment, probabilité exacte, tour le plus sûr. Mesuré sur 28 parties : pendant ton tour, 15,3 ± 4,2 points réels pour 23,0 annoncés ; à son prochain tour, pas confirmé. Voir [jouer autour](pages/jouer-autour.md). (Claude)

## [2026-12-29] decision | Images de cartes en WebP qualité 80
Demande de l'utilisateur, après comparaison sur page. 520 px de large, légendes 744, battlefields 726 (ajoutés à `hd/`, affichés à l'endroit dans l'agrandi). 80 Mo pour `hd/` et `alt/`, contre 50 en AVIF. Voir [effets](pages/effets.md). (Claude)

## [2026-12-29] decision | Versions numérotées, comme suiteterritoriale/messages
Demande de l'utilisateur. `CHANGELOG.md`, `scripts/release.py`, tags `vX.Y.Z`, image Docker `X.Y.Z` ; la version reste hors de `rust/Cargo.toml` (empreinte du moteur). v0.1.0 publiée le jour même. Voir [release](pages/release.md). (Claude)

## [2026-12-29] decision | Image Docker allégée sans toucher au jeu
Demande de l'utilisateur : une image plus petite, sans altérer la qualité pendant la partie. Le `Dockerfile` retire du build l'ancien lecteur de replays (`games/`, `replays.html`) ; les images HD (`hd/`) et les illustrations alternatives (`alt/`) restent. GitHub Pages inchangé. Voir [dépôt](pages/depot.md). (Claude)
## [2026-12-29] ingest | Mode Tournoi : bilan, historique, temps de réflexion
Demandé par l'utilisateur. Clés `rbt-tours` et `rbt-tourms`, relecture par `retex` (9 défauts corrigés, dont une injection par sauvegarde restaurée). Voir `pages/match.md`. (Claude)

## [2026-12-29] ingest | Nettoyage du dépôt
Demandé par l'utilisateur (accord T-01). Supprimés : captures d'octobre (`train/captures-menu`, `train/captures-match`), copies en double des Core Rules (`core_rules.txt`, `core_rules_flat.txt`, `riftjudge_core.html`), lecteur de replays (`replays/viewer.html`, `replays/games/`) avec son étape de build et son contrôle dans `verif_telephone`. README réécrit pour le moteur Rust. Dernier état avant : commit `5c0ff2c`. (Claude)

## [2026-12-29] fix | Robot verif_multi : ne répond plus à la question qu'il attend
CI de la v0.1.0 rouge une fois sur deux. Le robot cherchait la question des cibles, puis attendait le moteur, puis répondait 0 à toute question : au-delà de 250 ms de calcul, il répondait lui-même. Il attend d'abord le moteur. Moteur retardé de 300 à 600 ms : 4 échecs sur 4 avant, 0 sur 4 après. (Claude)

## [2026-12-29] fix | Ruin Runner adverse proposé comme cible
Signalé par l'utilisateur. Le contrôle existait, mais 7 cartes et la légende LeBlanc l'oubliaient (Mordekaiser, Dominating ; Riven, Deserter ; Encore ; Dockside Lock-Up ; Tornado Warrior ; Ocean Drake ; Salvage) ; il est maintenant commun (`sans_inciblables`, `trig_target`). Ocean Drake choisit sa cible à la finalisation et paie Deflect (355.10). Test `rust/tests/inciblable.rs` : chaque carte du registre jouée au hasard contre Ruin Runner. (Claude)

## [2026-12-29] mesure | L'auto-jeu bat le niveau 9
Version 5282 (4 082 itérations de plus sur le Mac de l'utilisateur) avec simulations : deux `sprt` gardés contre `niv9` (104 paires `defaut`, graines 720000000 ; 112 paires `meta`, 721000000), 60,5 % ± 1,9 à taille fixe (200 paires, 722000000). Poids dans `v5282.bin`. IA contre IA seulement. Voir [auto-jeu](pages/autojeu.md). (Claude)

## [2026-12-29] decision | Niveau 10 de la table : la version 5282
Décision de l'utilisateur (« Brancher le niveau 10 »). Bouton 10 « Maître », Sehuy avec Kochab, « niv10 » dans les outils. Le niveau 9 ne change pas ; le moteur de la page pèse 4 Mo de plus. Voir [auto-jeu](pages/autojeu.md). (Claude)

## [2026-12-29] decision | La revue et « Conseil » sont faits par l'IA la plus haute
Demandes de l'utilisateur (« le reviewer doit tout le temps être l'IA la plus haute », « mets conseil niveau 10 »). `ai::Juge` remplace la recherche du niveau 8 ; la revue écrit ce que le niveau 10 aurait joué à chacun de tes tours. Voir [revue](pages/revue.md). (Claude)

## [2026-12-30] decision | Revue : écran partagé à la place des flèches superposées
Demande de l'utilisateur (« on comprend rien avec les flèches, il faudrait un split screen »). `duo.js` : ton tour et celui de l'IA côte à côte, coup par coup, positions et réactions relevées par le moteur dans le tirage montré. Aucun chiffre du jugement ne change. Voir [revue](pages/revue.md). (Claude)

## [2026-12-30] decision | Revue : ce que ça change, le coup qui coûte, des chiffres plus honnêtes
Suite de l'écran partagé. Faits comptés par tirage, coup désigné puis confirmé sur des mondes neufs, limites dites sous le verdict. Corrigé : les chances affichées comptent ta vraie pioche suivante. Mesures et contrôle : [revue](pages/revue.md). (Claude)

## [2026-12-30] decision | Auto-jeu : apprendre des simulations
Piste choisie par l'utilisateur. `etude.rs` et réglage `etude=` d'`autojeu apprend`, éteint par défaut ; gain de force pas encore mesuré. Voir [apprendre des simulations](pages/apprendre-simulations.md). (Claude)

## [2026-12-30] ingest | Auto-jeu : la version 10726, essai avec un apprentissage plus petit
Bat le niveau 10 réseaux seuls (55,5 % ± 1,1, 600 paires), pas démontré avec simulations (51,7 % ± 1,1, 600 paires) : pas de `sprt`, la table garde la 5282. Poids gardés dans le dépôt, à la demande de
l'utilisateur. Détail : `pages/autojeu.md`.

## [2026-12-30] decision | CI : pas de second passage sur main après une fusion
Mêmes fichiers déjà verts sur la branche : main reconstruit la table et publie, sans rejouer tests ni robots. Détail : `pages/porte.md`.

## [2026-12-30] decision | L'IA choisit qui reçoit ses dégâts de combat
Erreur vue par l'utilisateur : elle tuait dans l'ordre d'arrivée en jeu. Réglage `degats`, niveaux 1 à 10. Poussé sur main avant la fin des tests de force, à sa demande. Détail : `docs/memoire/ia-repartition-degats.md`. (Claude)

## [2026-12-30] mesure | Apprendre des simulations : premier essai sans gain visible
Trois réglages et un témoin, 12 minutes chacun depuis la 10726 : 49,7 à 50,6 % ± 0,6 réseaux seuls, aucun ne se détache. Outil `lecons.rs` pour comparer les réglages sur une réserve fixe. Voir [apprendre des simulations](pages/apprendre-simulations.md). (Claude)

## [2026-12-30] mesure | Réserve de 665 000 décisions simulées : le réseau n'en retient presque rien
Environ 1 % du gain possible sur des parties jamais apprises, quel que soit le réglage ; duels à 50,0 et 50,3 % ± 0,3 (2 000 paires neuves). Le gain sur la réserve ne classe pas des joueurs. Voir [apprendre des simulations](pages/apprendre-simulations.md). (Claude)

## [2026-12-30] decision | Répartition des dégâts gardée à tous les niveaux
« On garde tout » (utilisateur). Niveau 10 : deux tests de non-infériorité disent « garde » ; niveau 8 : un seul, « garde » aussi, sans confirmation. Détail : `docs/memoire/ia-repartition-degats.md`. (Claude)

## [2026-12-30] mesure | Apprendre des simulations : aucun gain démontré avec le réseau actuel
1,8 million de décisions simulées : 50,1 % ± 0,1 contre la 10726 (12 000 paires neuves, réseaux seuls) ; 2,7 fois plus de leçons n'ajoutent que 20 à 40 % d'un gain minuscule. Voir [apprendre des simulations](pages/apprendre-simulations.md). (Claude)

## [2026-12-30] decision | Cartes face cachée bien visibles, dans la revue et sur la table
Demandes de l'utilisateur : « on voit pas bien les moves avec les hidden cartes », puis « trop petit ». Détail : `pages/revue.md` (écran partagé), `pages/design.md` (plateau). (Claude)

## [2026-12-30] ingest | Bouton « Utiliser » et chasse aux bugs
Capacité à cible : un seul bouton « Utiliser », la cible touchée la lance (robot `verif_utiliser.mjs`). Essaim de 9 agents : 54 défauts reproduits, puis corrigés le même jour par la session et 5 agents : `pages/chasse-bugs-2026-12-30.md`.

## [2026-12-30] ingest | Décisions du niveau 8 deux fois plus rapides
Fiches de cartes portées par les objets, copies de partie partagées : mêmes coups, 4,5 → 2,4 s sur la décision signalée. `pages/architecture.md`.

## [2026-12-30] decision | Tester seulement ce qui est touché
« On a pas besoin de tout le temps tout tester, c'est trop long » (utilisateur) : l'IA n'est mesurée que si l'IA change ; `verifier.sh cible` ne lance plus la table ni les robots pour une carte, une règle ou l'IA. Règle 12 de `CLAUDE.md`, `pages/porte.md`. (Claude)

## [2026-12-30] ingest | Version 0.2.0 publiée
Tag `v0.2.0`, release GitHub, site et images Docker. Robot « deux onglets » fiabilisé (PR 121) ; `verif_hd` reste fragile en CI. `pages/etat.md`. (Claude)

## [2026-12-30] decision | Duels par un serveur WebSocket, PeerJS retiré
« on peut faire un serveur websocket pour host les parties en lignes », même code de room (utilisateur). `riftbound/relais/`, `docker-compose.yml`, `docker/DEPLOIEMENT.md` pour l'agent qui installe. Voir [duel](pages/duel.md). (Claude)

## [2026-12-30] ingest | Audit d'architecture
Depuis la refonte du 18 décembre : six défauts, aucun corrigé, ordre proposé. `pages/audit-architecture-2026-12-30.md`. (Claude)

## [2026-12-30] decision | Trois défauts de l'audit corrigés
Accord de l'utilisateur : la version du moteur compte cartes, decks et réseaux (`rust/donnees.txt`), un réglage d'IA inconnu est refusé (`ai::REGLAGES`), l'image Docker attend une CI verte. `pages/audit-architecture-2026-12-30.md`. (Claude)

## [2026-12-30] ingest | Moteur de la table quatre fois plus léger
Demande de l'utilisateur (défaut 3 de l'audit) : 9,8 → 2,3 Mo compressés, réseaux de l'IA téléchargés au premier usage et gardés. `pages/audit-architecture-2026-12-30.md`. (Claude)

## [2026-12-30] restructure | IA et auto-jeu ne dépendent plus l'un de l'autre
Demande de l'utilisateur (défaut 5 de l'audit) : module `juge/`, apprentissage dans `outils/`, couches vérifiées par `rust/tests/couches.rs`. `pages/architecture.md`. (Claude)

## [2026-12-30] restructure | `src.html` découpé, règles notées dans les parties
Demande de l'utilisateur (défaut 6 de l'audit) : 52 morceaux dans `riftbound/train/page/`, page construite identique ; numéro de règles dans chaque partie neuve, exceptions des vieilles parties dans `rust/src/train/anciennes.rs`. `pages/client.md`, `pages/audit-architecture-2026-12-30.md`. (Claude)

## [2026-12-30] ingest | Comptes : login et mot de passe
Demande de l'utilisateur, sans email. Serveur Docker à part (`serveur/`), code de secours pour le mot de passe oublié (sa décision). `pages/comptes.md`. (Claude)

## [2026-12-30] decision | Piste « apprendre des simulations » fermée
Un réseau 2,3 fois plus gros ne retient pas plus que l'actuel (1,3 à 1,5 % du gain possible, seuil fixé d'avance 4,6 %) ; 50,1 % ± 0,1 contre la 10726 (12 000 paires neuves). Voir [apprendre des simulations](pages/apprendre-simulations.md). (Claude)

## [2026-12-30] ingest | Réglage des simulations : niveau 10 battu
Onze mesures sur un réseau figé (10726). La combinaison k=8, s=0.005, t=4, a=0.005 : 55,5 % ± 0,8 contre les réglages de la table (800 paires neuves), deux `sprt` gardés contre le niveau 10, environ 3 fois plus lente. Voir [réglage](pages/reglage-simulations.md).

## [2026-12-30] decision | Niveau 11 : 65 % contre le niveau 10
L'utilisateur veut une marche nette : la combinaison (58,6 % ± 1,3) ne devient pas un niveau ; la recherche continue. Voir [réglage](pages/reglage-simulations.md).

## [2026-12-30] ingest | Second tri des simulations : aucun gain
Six variantes de la combinaison contre elle-même (300 paires chacune, m=16) : aucune ne fait mieux, simuler 8 tours fait nettement moins bien. Voir [réglage](pages/reglage-simulations.md).

## [2026-12-30] ingest | Ce que la dernière nuit d'entraînement a apporté
10726 contre 5282 avec les mêmes nouveaux réglages : 53,2 % ± 1,4 (300 paires). Mode `nuit` ajouté à `scripts/entrainer.sh` pour continuer depuis la 10726. Voir [réglage](pages/reglage-simulations.md).

## [2026-12-31] ingest | Juger la position à chaque tour simulé : gain confirmé
`moy=1` : 52,8 % ± 1,0 contre la nouvelle IA (500 paires neuves), 61,0 % ± 1,3 contre le niveau 10 (400 paires), temps presque inchangé. Encore sous les 65 % demandés pour un niveau 11. Voir [réglage](pages/reglage-simulations.md).

## [2026-12-31] ingest | Comparer 12 coups : gain contre soi-même, pas contre le niveau 10
k=12, s=0.002 : 53,2 % ± 0,9 en duel direct (500 paires neuves), mais 58,8 % ± 1,4 contre le niveau 10 (400 paires). Mesure plus grosse en cours. Voir [réglage](pages/reglage-simulations.md).

## [2026-12-31] retex | Le 61 % contre le niveau 10 était un lot chanceux
800 paires neuves de plus : 56,4 % ± 0,9, soit 57,9 % ± 0,7 sur 1 200. Comparer 12 coups : 58,4 % ± 0,8. Les gains contre soi-même ne se retrouvent pas contre le niveau 10. Voir [réglage](pages/reglage-simulations.md).

## [2026-12-31] ingest | Deuxième nuit d'entraînement : pas de progrès contre le niveau 10
6 235 itérations de plus sur le Mac : 54,0 % ± 1,4 contre la 10726 (réseaux seuls), mais 56,1 % ± 1,3 contre le niveau 10 avec simulations, comme avant la nuit. Voir [réglage](pages/reglage-simulations.md).

## [2026-12-31] ingest | Groupe d'adversaires pour l'entraînement
Réglage `groupe=` d'`autojeu apprend` et mode `varie` du script : l'IA ne s'entraînait jamais contre le réseau du niveau 10. Essai court à venir. Voir [groupe d'adversaires](pages/groupe-adversaires.md).

## [2026-12-31] ingest | Poids de la version 16961 versés, petit progrès du réseau seul
10726 + 6 235 itérations. Réseau seul contre celui du niveau 10 : 59,0 % ± 0,3, contre 57,4 % ± 0,3 avant la nuit (8 000 paires, mêmes graines). Voir [groupe d'adversaires](pages/groupe-adversaires.md).

## [2026-12-31] decision | Niveau 11 « Grand maître »
Demande de l'utilisateur : la version 16961 devient le niveau 11 sans attendre les 65 %. 56,1 % ± 1,3 contre le niveau 10 (400 paires). Voir [niveaux](../memoire/ia-niveaux.md).

## [2026-12-31] ingest | Swarm d'améliorations
Sept audits, cinq lots relus et notés, trois décisions de l'utilisateur (402.4, Forgotten Monument, niveau 10 par défaut). `pages/swarm-ameliorations-2026-12-30.md` ; `etat.md` allégée, `historique.md` créée. (Claude)

## [2026-12-31] ingest | Comptes : deux appareils ouverts
Perte de données de la 0.3.0 corrigée : réunion à trois (commun, compte, appareil) et écriture refusée par-dessus une version pas lue. `pages/comptes.md`. (Claude)

## [2026-12-31] ingest | « Analyser » rejoue ton vrai tour
Réactions, cibles et réponses de Sehuy reprises de la partie, au lieu de choix de l'IA dans un tirage au hasard ; combinaisons de cibles refusées par le juge corrigées. `pages/revue.md`. (Claude)

## [2026-12-31] ingest | Retours de l'installation chez l'utilisateur
Login du serveur expiré (caches abîmés, message, reconnexion), sauvegarde à chaud des comptes, doctype, cookie `rb_session` réservé. `pages/comptes.md`, `duel.md`, `publication.md`, `docker/DEPLOIEMENT.md`. (Claude)

## [2026-12-31] ingest | Versions 0.5.0 et 0.5.1 ; robot `verif_hd` fiabilisé
Tags `v0.5.0` et `v0.5.1`, releases, site et images Docker. `verif_hd` mesurait les cartes de l'ouverture et de la fin après une attente fixe, parfois une fois retirées (CI de main rouge) : il les fige dès leur entrée dans la page. (Claude)

## [2027-01-02] ingest | Jouer au doigt
Retour de l'utilisateur : envoi de plusieurs unités, sélection et énergie flottante au téléphone. Cinq agents, corrections, robot `verif_doigt`. `pages/telephone.md`. (Claude)

## [2027-01-02] decision | Texte des cartes à gauche, runes en images
Décisions de l'utilisateur : texte d'une carte à gauche de son image avec des icônes (`texte-carte.js`) ; rune à recycler choisie en images, jamais en texte. `pages/design.md`, `pages/telephone.md`. (Claude)

## [2027-01-02] decision | Main adverse révélée par mon effet : la partie attend « Continuer »
Demande de l'utilisateur (Scuttle Crab). Le moteur recache la main au coup suivant et Sehuy jouait environ 0,2 s après. L'attente est dans la page (`voirMain`, appelée par `pump`), pas une question du moteur : rien n'est enregistré, les anciennes parties se rejouent. Même affichage pour les 7 cartes qui passent par `reveal_hand` ; aucune attente si une question porte déjà sur cette main, ni quand c'est ma main qui est révélée. Une carte nouvelle qui pose une telle question : ajouter son `kind` à `CHOIX_MAIN` (`page/bulles.js`). Un robot qui joue des parties entières ferme la bulle avec `passeMain` (`robot_plus.mjs`).
