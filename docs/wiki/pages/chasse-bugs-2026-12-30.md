---
titre: Chasse aux bugs du 30 décembre 2026
resume: 54 défauts trouvés par un essaim de 7 chercheurs et 2 vérificateurs, tous corrigés le même jour ; tests, choix faits et ce qui reste
maj: 2026-12-30
sources: riftbound/train/src.html, rust/src/, core_rules_2026-07-16.txt
---
Demande de l'utilisateur : « trouver tous les bugs et tous les trucs bizarres », puis « corrige TOUT ». Tout ce qui suit est **corrigé**, chaque numéro avec un contrôle qui échoue sans le correctif : `rust/tests/{regles,cartes,textes}_2026_12_30.rs`, `variantes.rs`, `ia_cibles.rs`, robots `verif_bugs_table`, `verif_bugs_etat`, `verif_variantes`, `verif_utiliser` ; 56 : même jeu, deux fois plus vite ([architecture](architecture.md)). Les fichiers cités sont ceux de la cause d'origine. Robots et moteur seulement, rien sur un vrai téléphone.
## Graves
- **7** Échap fait disparaître une question (mulligan, paiement…) et la partie reste bloquée (`riftbound/train/src.html:4515`, bloquant)
- **29** 14 cartes jouent un choix au hasard : la page fusionne des coups différents qui ont le même libellé (Meditation épuise une unité sans demander, Undying Loyalty choisit seule l'unité de la défausse) (`rust/src/train/libelles.rs:293`, grave)
- **19** Tomb-Raider Barbara peut tuer n'importe quelle unité adverse au lieu d'un équipement (même cause : Tideturner, Elnuk Herd, Evelynn, légende Jarvan IV) (`rust/src/cardsets/pool.rs:1216`, grave)
- **20** Légendes Viktor, Herald of the Arcane et Lillia, Bashful Bloom : le jeton va toujours à la base, sans laisser choisir un battlefield contrôlé (`rust/src/cardsets/legends.rs:969`, grave)
- **30** Unité ou équipement posé en réaction : l'adversaire ne récupère pas la priorité et ne peut plus répondre (`rust/src/actions.rs:1660-1730`, grave)
- **31** Une unité posée par l'adversaire transforme un showdown en combat : il garde le focus et joue deux fois de suite (`rust/src/game_turn.rs:259-261`, grave)
- **39** Deux onglets ouverts : enregistrer un deck dans l'un efface les decks enregistrés dans l'autre (`riftbound/train/src.html:4883`, grave)
- **41** Lancer une partie contre l'IA en plein duel quitte le duel sans prévenir, et peut laisser une table morte (`riftbound/train/src.html:2097`, grave)
- **49** Niveau 6 (niveau par défaut) : l'IA donne Call to Glory et Battle Preparations aux unités du joueur (`rust/src/cardsets/order.rs:717`, grave)
## Moteur et cartes
- **21** Ta base et la base adverse sont traitées comme un même lieu (Kennen, Bellows Breath, Heroic Charge, Graves) (`rust/src/cardsets/pool.rs:2340`, moyen)
- **22** Twilight Shroud propose les unités adverses comme cible : le sort est dépensé sans effet (`rust/src/cardsets/calm.rs:3881`, moyen)
- **23** Salvage : impossible de détruire son propre équipement (`rust/src/cardsets/pool.rs:2458`, moyen)
- **24** Emperor's Divide : on ne peut déplacer que toutes ses unités ou une seule (`rust/src/cardsets/calm.rs:1938`, moyen)
- **25** Curtain Call et Acceleration Gate : le moteur choisit les cibles à la place du joueur (`rust/src/cardsets/fury.rs:526`, moyen)
- **26** Realm of Death : dégâts comptés comme dégâts de sort au lieu de dégâts des unités (`rust/src/cardsets/radiance.rs:4899`, moyen)
- **32** Kayn, Unleashed qui ne prend pas de dégâts absorbe quand même les dégâts de combat et protège ses alliés (`rust/src/game_turn.rs:449-460`, moyen)
- **33** Lotus Trap : l'unité dont les dégâts sont doublés demande toujours ses dégâts mortels entiers au combat (`rust/src/game_turn.rs:459`, moyen)
- **34** Déclencheurs d'attaque et de défense empilés à l'envers quand l'attaquant n'est pas le joueur du tour (`rust/src/game_events.rs:134`, moyen)
- **35** Le joueur ne choisit jamais l'ordre de ses propres déclencheurs simultanés (`rust/src/game_events.rs:134-141`, moyen)
- **36** Plusieurs combats ou showdowns en attente : le moteur choisit à la place du joueur du tour, et ouvre le combat avant le showdown (`rust/src/game_turn.rs:142-151`, moyen)
- **27** Public Execution accepte une unité adverse plus forte que la tienne, puis ne fait rien (`rust/src/cardsets/body.rs:2743`, mineur)
- **28** Questions trompeuses ou choix fait d'office : Grim Apothecary, Aspiring Engineer, The List, Call to Glory (`rust/src/cards_helpers/core_cards.rs:17`, mineur)
- **37** Unité avec Tank et Backline à la fois : l'attaquant est forcé de la frapper d'abord (`rust/src/game_turn.rs:484-488`, mineur)
## Table, écrans et duel
- **42** Concéder pendant le tour de Sehuy : rien ne se passe pendant environ 10 secondes (`riftbound/train/src.html:3990`, moyen)
- **12** Le Précédent du téléphone quitte la table depuis les écrans du menu (Réglages, Aide, fiche carte…) (`riftbound/train/src.html:3190`, moyen)
- **13** Précédent pendant « Analyse de la partie » ne ferme pas l'analyse : il quitte le replay dessous (`riftbound/train/src.html:3197`, moyen)
- **15** Tutoriel au téléphone : l'étape 1 parle de battlefields « surlignés » cachés par la main de départ (`riftbound/train/src.html:7340`, moyen)
- **40** Lien de room : toucher « English » sur l'accueil fait quitter la table (`riftbound/train/src.html:3194`, moyen)
- **44** Duel : quand l'ami quitte, le message dit qu'il s'est déconnecté et qu'il peut revenir (`riftbound/train/src.html:6383`, moyen)
- **50** Bac à sable avec deux IA : la partie ne démarre jamais, la page dit « À toi » (`rust/src/train/partie.rs:87`, moyen)
- **8** Lâcher une carte sur une zone interdite laisse les zones allumées (`riftbound/train/src.html:4425`, mineur)
- **9** Reposer une unité dans sa base prépare un « déplacement vers la base » avec un message faux (`riftbound/train/src.html:4414`, mineur)
- **11** Paiement avec un Gold : le bouton dit « Valider la rune touchée » (`riftbound/train/src.html:3894`, mineur)
- **14** Fiche carte ouverte : après Précédent elle reste affichée et la page dessous passe à l'accueil (`riftbound/train/src.html:3194`, mineur)
- **16** « Jouer ce deck » désactivé a exactement l'air d'un bouton actif (bouton mort) (`riftbound/train/observatoire.css:196`, mineur)
- **17** En-tête au téléphone en français : « Partie finie » est coupé (« Par… ») (`riftbound/train/src.html:990`, mineur)
- **18** Fermer Plans de jeu, Bac à sable ou Tutoriel ramène à l'accueil et non à S'entraîner (`riftbound/train/src.html:1666`, mineur)
- **43** « Revoir » ne répond pas tant que Sehuy joue (`riftbound/train/src.html:6673`, mineur)
- **45** Duel : un coup joué pendant une coupure est annulé au retour sans le dire (`riftbound/train/src.html:6553`, mineur)
- **46** Le lien de room impose la langue de l'hôte à l'ami, et la garde (`riftbound/train/src.html:6150`, mineur)
- **47** Serveur en panne : la page d'erreur s'affiche alors qu'une copie jouable est sur l'appareil (`riftbound/train/sw.js:49`, mineur)
## Textes, journal, anglais
- **0** Journal en français : des lignes du moteur sortent brutes, en anglais, avec « P0 » / « P1 » à la place du joueur (`rust/src/replay.rs:197`, moyen)
- **1** Journal : des clés internes du moteur sont affichées (« calm_paid=True », « rep=True », « bf=1 ») (`rust/src/replay.rs:276`, moyen)
- **2** Conseil de l'IA : avec et sans Accelerate (ou Repeat), les coups ont le même texte (`rust/src/replay.rs:342`, moyen)
- **3** Récapitulatif « Depuis ton dernier coup » : les combats manquent, et il diffère entre français et anglais (`riftbound/train/src.html:2543`, moyen)
- **4** Anglais : l'histoire de la partie compte un jeton comme une carte nommée « a Sprite token at base ready » (`riftbound/train/histoire.js:32`, mineur)
- **5** Anglais : le bouton pour ne rien jouer pendant un effet affiche « None » au lieu de « Play nothing » (`riftbound/train/src.html:3888`, mineur)
- **6** Anglais : paiement en rune écrit « recycle the Chaos rune ready » (`rust/src/train/libelles.rs:113`, mineur)
## IA
- **52** Niveau 8, Kennen : [Assault 2] donné à l'attaquant adverse, ou dépensé sur une unité inclinée (`rust/src/cardsets/legends.rs:583`, moyen)
- **53** Niveau 10, Shen : [Tank] utilisé dans son propre tour sans combat, la légende n'est plus prête pour défendre (`rust/src/cardsets/legends.rs:942`, moyen)
- **54** Niveau 10 : Hextech Ray tiré sur sa propre unité quand aucune unité adverse n'est sur un battlefield (`rust/src/autojeu/chercheur.rs:131`, moyen)
- **51** Niveau 10, Miss Fortune : la légende donne [Ganking] aux unités du joueur presque à chaque tour (`rust/src/autojeu/chercheur.rs:147`, mineur)
- **55** Niveau 6 : Gust renvoie sa propre unité en main (`rust/src/cardsets/chaos.rs:1670`, mineur)
- **56** Niveau 8 : une seule décision prend 7,5 s dans le navigateur au tour 7 (`rust/src/ai/recherche.rs:740`, mineur)
## Trouvé et corrigé en route
- Ordre des cibles ignoré par la page (Deathgrip, Defiant Dance, Convergent Mutation) : la première touchée est la première citée par la carte.
- Rockfall Path (vu par l'utilisateur) : Temporal Breach, Bone Skewer et Promising Future y jouaient quand même une unité. Une carte qui « joue » une unité passe par `play_unit_free`.
- 11 autres cartes proposaient un équipement comme unité (balayage `aucune_question_ne_melange_unites_et_equipements`) ; Leona, Zealot voyait l'autre base.
## Choix faits
- Questions nouvelles pour le joueur : ordre de ses déclencheurs (`trigger_order`), battlefield joué d'abord (`combat_pick`), Tank ou Backline. L'IA garde l'ordre d'avant.
- Parties enregistrées avant : `Game::larges` redonne à l'IA son ancienne liste de coups, et `QUESTIONS_NEUVES` (`train/revoir.rs`) répond le choix d'avant.
- Listes de cibles réduites pour l'IA : ne font pas perdre (`sprt`, H0 48,5 %, H1 50 %, decks variés, nouvelle liste contre l'ancienne)  : niveau 6 gardé deux fois (264 et 672 paires), niveau 8 deux fois (352 et 368), niveau 10 une seule fois (72 paires ; la confirmation, 40 paires toutes à égalité, ne prouve rien, mesure plus large arrêtée par l'utilisateur).
- Choix ouverts (`demande`, `completer_choix`) : Acceleration Gate, Shadows of the Past et Disposal Order se choisissent objet par objet, répétitions et « nouveaux choix » compris.
- Focus d'un showdown qui devient combat : 464.2.c.1.b (il reste où il est) contre 464.2.d (« the Attacker gains Focus ») ; la première est suivie.
- Lotus Trap avec Ki Barrier : la prévention passe d'abord, sans demander l'ordre (465.2.c.5). Acceleration Gate : le joueur ne redresse que ses propres objets.
- 10 (journal ouvert par-dessus les boutons) : choix documenté, laissé tel quel.
## Pas couvert par la recherche
Environ 600 cartes peu jouées lues seulement par balayage, sideboard, changement de contrôle, tours supplémentaires, Baron Pit, paysage, vrai téléphone.
