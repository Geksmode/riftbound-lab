# Changelog

Tous les changements notables de Riftbound LAB sont notés ici.

Format : [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/). Versions :
[Semantic Versioning](https://semver.org/lang/fr/). Marche à suivre : [docs/wiki/pages/release.md](docs/wiki/pages/release.md).

## [Non publié]

### Ajouté

- Téléphone : l'énergie et la puissance flottantes s'affichent à côté de tes runes (elles étaient masquées)
- Téléphone : appui long sur une carte pour la lire sans la jouer ; « Toutes » envoie toutes les unités prêtes ensemble ; « ▾ Plateau » replie une question pour regarder la table

### Modifié

- Téléphone : toucher une carte allume ses zones et ses cibles, toucher l'une d'elles joue le coup (un sort à une cible passe de 4 touchers à 2). Les choix tiennent en bas de l'écran, sans couvrir la base, les runes ni les battlefields
- Téléphone : à partir de trois unités d'un camp, un battlefield les montre toutes entières, sur deux rangées ; une unité épuisée y est assombrie au lieu d'être couchée
- Rune à recycler : les runes se choisissent en images, sans texte, et en toucher une (dans la bulle ou sur la table) paie tout de suite, sur ordinateur aussi
- Téléphone : une question oui / non montre le texte de la carte. Payer une rune ne dessine plus de flèches
- Texte des cartes : à gauche de l'image et plus dessous (survol, fiche, page Cartes, téléphone), une capacité par ligne, avec des icônes pour l'énergie, les runes, la Might, Action, Reaction et les autres mots-clés ; seuls les mots-clés de la carte sont expliqués

- Téléphone : une carte épuisée est droite, voilée, avec une flèche tournante, partout (avant : couchée, avec ses chiffres de côté) ; étourdie, temporaire, Empowered et copie en icônes, écrites en toutes lettres dans l'agrandi ; total de Might dans la bande du battlefield
- Téléphone : plus de boutons « Jouer → … » en double, toucher la zone allumée suffit ; la barre du haut dit « Réaction », « Showdown » et le score du BO3
- Téléphone couché : tout le plateau tient à l'écran, sans défiler

### Corrigé

- Téléphone : dès trois unités sur un battlefield, presque toutes les cartes montraient des morceaux d'autres cartes (Vilemaw et 1 047 autres)
- Téléphone : les exercices sont de nouveau jouables et le replay ne cache plus ta main ; le coach du tutoriel ne couvre plus ce qu'il montre
- Téléphone : choix hors de l'écran (Accelerate, Meditation, Predict), retour à la base avec une base pleine, agrandi d'une unité équipée coupé en bas
- Téléphone : cartes de la main, compteurs, chaîne et noms de battlefields rognés ; main de départ lisible ; cartes qui volent ou qu'on glisse écrasées
- Téléphone, decks : noms entiers dans la liste, battlefields de l'éditeur qui montraient une planche entière, agrandi sans texte avant une partie, croix des fenêtres toujours à l'écran
- Téléphone : impossible d'envoyer plusieurs unités sur un même battlefield, l'encart couvrait la base
- Téléphone : glisser une carte ne laisse plus d'image fantôme avec un deuxième doigt, ne se coupe plus en chemin, et un toucher qui tremble compte comme un toucher ; « retour » annule la sélection au lieu d'ouvrir le menu
- Téléphone : « Garder ma main » et « Terminer le tour » tiennent à l'écran, deck et défausse adverses ne sont plus coupés

## [0.5.2] - 2026-12-31

### Corrigé

- Ouverture d'une partie : les deux légendes sont de nouveau en grand, face à face, avant la main de départ (elles étaient minuscules et cachées derrière)

## [0.5.1] - 2026-12-31

### Ajouté

- Site derrière le login d'un serveur : quand ce login expire, un bandeau le dit et propose « Se reconnecter », et tu continues à jouer sur la copie de l'appareil
- Comptes : `--sauvegarde`, une copie complète de la base sans arrêter le serveur, et la marche à suivre pour la restaurer

### Corrigé

- « Analyser » : « Ton tour » est maintenant celui que tu as joué, avec tes réactions, tes cibles et les vraies réponses de Sehuy ; tes chances en tiennent compte. Les analyses déjà faites sont à relancer
- « Analyser » : après « Reprendre » sur plusieurs tours, les tours abandonnés n'apparaissent plus dans la courbe, et leurs points ne sont plus comptés
- Table installée : la page de login d'un serveur n'est plus jamais gardée à la place des fichiers du jeu, et une mise à jour coupée par ce login ne s'installe plus à moitié
- Duel : si le login du serveur a expiré, la page le dit au lieu de demander de vérifier la connexion
- La page de la table a maintenant un doctype et sa langue (mode standard du navigateur)

## [0.5.0] - 2026-12-31

### Ajouté

- Niveau 11 « Grand maître » : l'IA entraînée deux nuits de plus, qui réfléchit plus loin et bat le niveau 10 entre IA (58 parties sur 100). Elle met plus de temps à jouer. Conseil, revue de partie et exercices sont maintenant faits par elle
- Outils `autojeu etudie`, `revise`, `examine` et réglage `etude=` : l'IA apprend des notes de ses simulations (à l'essai, sans gain démontré, rien ne change sur la table)
- Outil `autojeu` : réglage `moy=` des simulations, qui juge la position à chaque tour simulé et fait la moyenne (utilisé par le niveau 11)
- Outil `autojeu apprend` : réglage `groupe=` et `scripts/entrainer.sh varie`, l'IA s'entraîne aussi contre d'autres adversaires qu'elle-même (à l'essai, rien ne change sur la table)

## [0.4.0] - 2026-12-31

### Ajouté

- Si le moteur plante, la table le redémarre et propose de reprendre la partie juste avant ton dernier coup
- Bilan : « Ce qui te coûte », les points de chances perdus par adversaire et par tour sur toutes tes parties analysées, et un bouton pour analyser celles pas encore vues
- Conseil : tes chances de gagner, et les écarts en points de chances
- Sideboard : « Partir du guide » remplit le plan contre les 18 légendes du guide d'Akali, marqué [déduit] ; les échanges se modifient avant la manche
- Import et lien : « Mettre à jour » un deck existant. Accueil : tournoi en cours. Réglages : vitesse de Sehuy. Entrée valide « OK », la main de départ et l'écran de fin

### Modifié

- Mode Tournoi et version PC : Sehuy est au niveau 10 par défaut ; le mode Tournoi garde son propre niveau

### Corrigé

- Compte ouvert sur deux appareils en même temps : une note, un plan ou un résultat ajouté sur l'un n'efface plus ce que l'autre avait gardé, et ce que tu effaces ne revient pas. Mettre aussi à jour l'image du serveur de comptes
- « Revanche » garde les bons decks après une partie reprise ; un double appui sur « Passer » ne termine plus le tour ; Espace ferme d'abord les cartes révélées ; les échanges de sideboard ne se perdent plus si la fenêtre se ferme
- « Jouer autour » : la conclusion compare les deux tours sur la même carte ; un tour indécis dit « On ne sait pas » ; le Bilan ne mêle plus niveaux et versions de Sehuy dans un verdict
- Téléphone : tour et score entiers, ligne « En cours », titre de la main de départ, croix et curseurs plus grands ; les deux Master Yi se distinguent
- Cartes : une condition « When..., if... » ne se relit plus à la résolution (Kha'Zix, Mutating Horror, Patched Porobot, Affectionate Poro, les deux Shen, Poro Herder, Dropboarder, The Grand Plaza, Evelynn, In Control, Renekton, Eclipse Dragon, Protective Sands, Cosmic Vista) ; Decree of Insight ignore [Deflect] ; Bedeviling Stranger peut choisir le Baron Pit ; LeBlanc, Fragmented pioche 2 pendant les effets de Hold ; Akali, Deadly Weapon relit [Empowered] ; Promising Future fait payer les coûts additionnels et propose [Accelerate] et [Repeat] ; Arise! demande quels jetons redresser ; Heedless Resurrection choisit sa carte avant de tuer l'unité ; Reckoner's Arena active les effets des équipements ; Sandswept Tomb et Irelia, Graceful comptent l'unité déplacée par Shuriken Flip ; Soul Sword, Hand Hammer et Shurelya's Requiem suivent le contrôleur de l'unité ; Last Caress vaut pour une unité face cachée
- Règles : [Accelerate] possible depuis la face cachée (Rek'Sai, Breacher) ; un tour supplémentaire gagné pendant le tour adverse ne mange plus le tour normal (737) ; Akshan, Mask Mother, Vanguard Helm et Red Brambleback choisissent leur cible à la mise sur la chaîne (402.2)
- Sans cible obligatoire légale, toute la capacité est retirée (402.4) : Janna, Savior, Elnuk Herd, Beast Below, Bomb. Conquérir Forgotten Monument sans pouvoir y marquer ne déclenche plus d'effet de conquête (471.2.c)

## [0.3.0] - 2026-12-30

### Ajouté

- Compte : un login et un mot de passe, sans email, pour retrouver decks, parties, notes, plans et arts sur un autre appareil (Réglages, « Compte »). Mot de passe oublié : le login et le code de secours donné à l'inscription. Sans réseau on joue pareil, tout part au retour. Seulement sur un site où le serveur de comptes est monté ; ailleurs, rien ne change
- `docker-compose.yml` et sa notice (`docker/DEPLOIEMENT.md`) : la table, les duels en ligne et les comptes sur un serveur

### Modifié

- Table plus légère à ouvrir : le moteur passe de 9,8 à 2,3 Mo à télécharger. L'IA des niveaux 9 et 10 (aussi celle du conseil, de la revue et des exercices) se télécharge à son premier usage, 4 Mo, une seule fois. Une mise à jour qui ne touche pas le moteur ne le fait plus retélécharger. Hors ligne, ces niveaux demandent d'avoir déjà servi une fois
- Duel entre amis : les parties passent par le serveur de la table au lieu d'une liaison directe entre les deux appareils (PeerJS retiré). Même code à 6 caractères, même lien ; deux réseaux mobiles qui se bloquaient peuvent jouer ensemble
- Duel : après une coupure (téléphone verrouillé, changement de réseau), le duel reprend seul, sans rejouer toute la partie ni perdre un coup ; l'hôte peut quitter la page des yeux pour envoyer le code

### Corrigé

- Première ouverture sur une connexion lente : le mode hors ligne s'installe quand même
- Simulations : la version du moteur change aussi quand une carte, un deck par défaut ou un réseau de l'IA change ; `compare` ne regroupe plus deux jeux différents. Les résultats d'avant ne se regroupent plus avec les nouveaux
- Simulations : un réglage d'IA mal écrit est refusé, au lieu d'être ignoré sans rien dire
- Images Docker : publiées seulement si tous les tests sont verts sur le même commit

## [0.2.0] - 2026-12-30

### Ajouté

- Niveau 9 « Expert » : une IA qui a appris en jouant contre elle-même et bat le niveau 8 entre IA
- Niveau 10 « Maître » : la même IA, entraînée plus longtemps, qui bat le niveau 9 entre IA
- `scripts/entrainer.sh` : continuer l'entraînement de cette IA sur son ordinateur

### Corrigé

- Coups confondus : la page jouait un choix à ta place quand deux coups avaient le même texte. Meditation (unité épuisée), Undying Loyalty, Morbid Return, Void Assault, Disposal Order, Ivern, Curtain Call, Chronobreak, Encore, Scorched Earth… demandent maintenant ton choix, et l'ordre où tu touches les cibles compte (Deathgrip, Defiant Dance, Convergent Mutation)
- Échap pendant une question (mulligan, paiement) ne la fait plus disparaître ; la partie restait bloquée
- Temporal Breach, Bone Skewer et Promising Future sur Rockfall Path : l'unité ne peut pas y être jouée (bannie par Temporal Breach, elle ne revient pas)
- Règles : après une unité ou un équipement posé en réaction, l'autre joueur peut de nouveau répondre (339.1, 340.4) ; un showdown qui devient un combat garde son Focus (464.2.c.1.b) ; déclencheurs de l'attaquant d'abord à l'ouverture d'un combat (464.2.e.1) ; showdowns avant combats (323.12) ; tu choisis l'ordre de tes déclencheurs simultanés (383.3.d), quel battlefield se joue d'abord (461.1) et comment traiter une unité à la fois Tank et Backline (465.2.c.8) ; Kayn, Unleashed protégé est ignoré à la répartition des dégâts (465.2.c.10) ; Lotus Trap compte double dès la répartition (465.2.c.4.a)
- Cibles du mauvais type : Tomb-Raider Barbara, Tideturner, Elnuk Herd, Evelynn, Jarvan IV, Akali, Deadly Weapon, Ahri, Inquisitive, Ezreal, Dashing et 14 autres cartes ne proposent plus un équipement à la place d'une unité, ni l'inverse
- Cartes : Viktor, Herald of the Arcane et Lillia, Bashful Bloom laissent choisir où va le jeton ; ta base et la base adverse ne sont plus un même lieu (Kennen, Bellows Breath, Heroic Charge, Graves, Dune Drake, Leona, Zealot) ; Twilight Shroud ne vise que tes unités ; Salvage peut détruire ton équipement ; Emperor's Divide déplace n'importe quel groupe ; Acceleration Gate se choisit objet par objet ; Realm of Death inflige des dégâts d'unités ; Public Execution et Angle Shot ne proposent que des cibles valides ; Call to Glory : tu choisis le buff dépensé
- L'IA ne donne plus ses bonus aux unités du joueur, ne tire plus sur les siennes et ne gâche plus les légendes Miss Fortune, Kennen et Shen
- Deux onglets ouverts : enregistrer un deck dans l'un n'efface plus ceux de l'autre
- Duel : lancer une autre partie demande d'abord confirmation et ne laisse plus de table morte ; un départ n'est plus annoncé comme une déconnexion ; aucun coup perdu pendant une coupure ; le lien de room n'impose plus sa langue ; « Déconnecté · toucher pour revenir » visible au téléphone
- Concéder pendant le tour de Sehuy prend effet après son coup en cours, et « Revoir » dit quand il faut attendre
- Bouton « Précédent » : il ferme la fenêtre ouverte ou revient à l'écran parent, au lieu de quitter la page
- Journal et récapitulatif : plus de codes internes ni de lignes restées en anglais, combats et dégâts montrés dans les deux langues ; « Conseil » dit Accelerate et Repeat
- Tutoriel au téléphone : les battlefields dont parle l'étape 1 se voient ; en-têtes entiers ; « Jouer ce deck » grisé quand il est inactif
- Bac à sable avec deux IA : la partie avance seule
- Serveur en panne : la copie gardée sur l'appareil s'ouvre au lieu de la page d'erreur
- Combat : l'IA (niveaux 1 à 10) choisit qui reçoit ses dégâts et tue le groupe d'unités qui a le plus de valeur, Tank et Backline respectés ; avant, elle suivait l'ordre d'arrivée en jeu et pouvait tuer une unité à 3 en laissant une unité à 4. Les parties déjà enregistrées se rejouent comme avant
- Partie reprise après un rechargement : l'IA garde la suite de tour qu'elle avait prévue, même avec une carte à cible ; elle pouvait jouer autre chose que sans rechargement
- Ruin Runner (et toute unité « can't be chosen ») n'est plus proposé comme cible à l'adversaire par Mordekaiser, Dominating, Riven, Deserter, Encore, Dockside Lock-Up, Tornado Warrior, Ocean Drake, Salvage et la légende LeBlanc

### Modifié

- Table : une carte posée face cachée (Hidden) est au format d'une unité, du côté de son propriétaire, contour en tirets et œil barré ; avant, une vignette de 22 px à côté du nom du battlefield
- Revue de partie : les cartes face cachée sont sur les plateaux du film et de l'écran partagé. Un coup ou une réaction qui en retourne une le dit (« carte cachée à… »), la carte est entourée en doré et son dessin est montré à côté du texte. Une carte que Sehuy cache n'est plus nommée. Une analyse déjà faite est à relancer pour l'avoir
- Capacité à cible (Retreat d'Akali, Rogue Assassin…) : le menu de la carte n'a plus qu'un bouton « Utiliser » ; toucher la cible la lance aussitôt, sans « Valider ». En anglais, chaque cible avait sa propre ligne
- Revue de partie : au début d'un tour où l'IA joue autrement, un écran partagé montre ton tour à gauche et celui de l'IA à droite, coup par coup, à la place des flèches des deux tours superposées. Les réactions des deux joueurs y sont écrites ; l'unité déplacée par Shuriken Flip est nommée. Une analyse déjà faite est à relancer pour l'avoir
- Revue de partie : sous le verdict d'un tour, ce qui change vraiment entre ton tour et celui de l'IA (battlefields tenus, unités parties, comptés sur 48 tirages) et le coup qui coûte le plus, marqué dans la liste, avec ce que l'IA joue à cet endroit. L'écart est donné avec sa marge, avec le nombre de tirages où ton tour fait mieux, et la page dit ce qu'elle ne sait pas
- « Analyser » : la revue est faite par l'IA la plus haute de la table (niveau 10) ; elle écrit ce qu'elle aurait joué à chacun de tes tours. Les anciennes analyses sont à relancer
- « Conseil », « Trouver mes erreurs » et exercices : calculés par la même IA de niveau 10
- L'IA réfléchit environ deux fois plus vite, avec exactement les mêmes coups : au niveau 8, la décision lente signalée le 30 décembre passe d'environ 6 à 2,5 s

### Supprimé

- Ancien lecteur de replays (`replays.html`), que le menu n'ouvrait plus

## [0.1.0] - 2026-12-29

### Ajouté

- Moteur de règles 1 contre 1 en Rust, 1037 cartes modélisées, extension Radiance comprise
- IA adverse à 8 niveaux
- Table d'entraînement dans le navigateur (moteur en WebAssembly), en français et en anglais
- Éditeur de deck, page des cartes et arts alternatifs par exemplaire
- Matchs BO1 et BO3 avec sideboard, mode Tournoi
- Duel entre amis avec un code de room
- Revue de partie : récit par phases, film, « Et si ? », cartes à craindre à chaque tour
- Plans de jeu en images et créateur de plan pour chaque deck
- Tutoriel « Apprendre à jouer »
- Version PC : parties, decks et temps de réflexion rangés dans un dossier
- Image Docker de la table sur `ghcr.io/geksmode/riftbound-lab` #109
- Système de versions : ce changelog, `scripts/release.py`, tags `vX.Y.Z` et images Docker numérotées
- Numéro de version et commit affichés dans Réglages
- Mode Tournoi : bilan de fin, historique des tournois et temps de réflexion par ronde #112

### Modifié

- Image Docker allégée : sans l'ancien lecteur de replays, que le menu n'ouvre plus

### Sécurité

- Duel : la page et le moteur refusent les messages falsifiés de l'autre joueur #110
- Un tournoi lu dans une sauvegarde restaurée est contrôlé avant affichage #112

[non publié]: https://github.com/Geksmode/riftbound-lab/compare/v0.5.2...main
[0.5.2]: https://github.com/Geksmode/riftbound-lab/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/Geksmode/riftbound-lab/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/Geksmode/riftbound-lab/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Geksmode/riftbound-lab/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Geksmode/riftbound-lab/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Geksmode/riftbound-lab/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Geksmode/riftbound-lab/releases/tag/v0.1.0
