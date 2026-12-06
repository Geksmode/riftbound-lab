---
titre: Plans de jeu par légende
resume: un plan sourcé pour chaque légende des decks par défaut, hypothèses non mesurées, codées dans engine/plans_legendes.py
maj: 2026-12-06
sources: riftbound.gg (guides de Den), mobalytics, cardsrealm ; voir chaque fiche
---
# Plans de jeu par légende (49 decks par défaut)

Fichier généré le 2026-10-11 par l'ancien moteur Python depuis la table `LEG` (aujourd'hui `rust/src/plans_legendes.rs`, le générateur n'est pas porté) ; les fiches des légendes méta sont refaites à la main, à l'identique du code.

**Légendes méta (2026-12-06)**, deux fiches chacune :
- « **Guide** » : tirée des guides lus en entier (riftbound.gg, shonentcg ; textes dans `riftbound/gameplans/guides_2026-12-06/`). C'est le plan à connaître pour jouer ou affronter le deck. **L'IA de la table ne l'utilise pas** : contre l'IA sans plan, 50,9 % ± 0,6 sur 1 600 paires (on ne sait pas).
- « **Listes** » : tirée de 1 177 listes de tournoi d'après ban. **C'est celle que l'IA de la table utilise** (gardée par deux tests séquentiels). Akali et LeBlanc : la table garde Gorica et Hook tempo.
Mesures : `docs/memoire/plans-par-legende.md`. Méta : `docs/vault/Méta après ban (décembre 2026).md`.

**Ce sont des hypothèses, pas des résultats.** Aucun plan n'est mesuré. Mesure proposée (en local) :
`python3 exp_search.py 80 <graines neuves> "sh@plan=leg" sh defaut` (A = plans par légende, B = IA sans plan),
puis confirmation sur d'autres graines neuves ; « on ne sait pas » sous 2 écarts-types.

Confiance : 40 guides lus en entier, 3 plans déduits du deck (guide d'un autre archétype), 6 sans guide lisible (sites autres que riftbound.gg bloqués le 2026-10-11).
Principes communs : [guide du score](https://riftbound.gg/the-in-depth-guide-to-scoring-in-riftbound/) (conquérant / tenant, zone létale à 6 points).

Ce que l'IA en fait : `axe` C (conquérant : valorise la might sur les battlefields) ou T (tenant : valorise les battlefields tenus et les runes prêtes quand l'adversaire approche de la victoire) ; `garde` = jamais renvoyées au mulligan ; `cles` = valorisées en jeu ; contrôle et combo valorisent la main.

## Ahri, Nine-Tailed Fox
- Source : [riftbound.gg](https://riftbound.gg/ahri-nine-tailed-fox-guide/) (maj 2026-07-17) ; confiance : guide lu en entier.
- Deck par défaut : `ahri_kawaii-tsukiko_rq-sydney_127th` ; champion Ahri, Inquisitive ; courbe 1:7, 2:15, 3:3, 4:10, 5:2, 7+:2.
- Plan codé : axe T, style controle ; garde : Ravenbloom Student, Sprite Fountain ; clés : Ravenbloom Student, Thousand-Tailed Watcher, Ahri, Inquisitive.
- Résumé : Jeu de tenue : ancre tôt (Ravenbloom Student), garder une rune ouverte pour réagir aux conquêtes, Sprite pour tenir ; Thousand-Tailed Watcher conquiert en fin de partie. Le 8e point se prend plutôt en conquérant dans son tour qu'en tenant (une tenue rend souvent un tour à l'adversaire).

## Akali, Rogue Assassin
**Guide** (lu le 2026-12-06, guide du 2026-11-30) · axe conquérant · style tempo
- **Mulligan, à garder** : Scuttle Crab, Lonely Poro, Shuriken Flip, Falling Star, Kai'Sa, Survivor
- **Cartes clés** : Kai'Sa, Survivor, Akali, Deadly Weapon, Jhin, Murderous Artist, Ferrous Forerunner
- **Plan** : Guide de Den (après ban) : tempo. Tenir l'adversaire en respect tôt avec du removal et des sorts pas chers, pour avoir la place de poser ses unités clés : Kai'Sa, Survivor, Akali, Deadly Weapon, Jhin, Murderous Artist. Les poser quand le plateau adverse est vide (il doit alors choisir entre se développer et les tuer) : si l'unité vit, on marque et sa capacité paie ; sinon on en pose une autre. Scuttle Crab et Lonely Poro au tour 1 ; Ferrous Forerunner en haut de courbe. Shuriken Flip sert de removal et déplace une unité clé ; Falling Star ; Long Sword en réaction ; Defy, Discipline. Battlefields Threshold of the Gray et Targon's Peak. La meilleure liste d'après ban finit par tenir avec Vilemaw et Blitzcrank, Impassive. Favorable contre Diana et Vex (9-7) ; difficile contre LeBlanc et Mordekaiser. Utilisé pour les listes sans Stellacorn Herder ; avec elle, le plan « Gorica » reste.
- Source : https://riftbound.gg/akali-rogue-assassin-guide/

**Table** : plan existant (Gorica pour Akali, Hook tempo pour LeBlanc), écrit pour les listes d'avant ban.

## Ambessa, Matriarch of War
- Source : [riftbound.gg](https://riftbound.gg/ambessa-matriarch-of-war-guide/) (maj 2026-08-14) ; confiance : guide lu en entier.
- Deck par défaut : `ambessa_tss-riftboundtee_rq-la_201st` ; champion Ambessa, The Wolf ; courbe 1:4, 2:15, 3:11, 4:4, 5:5.
- Plan codé : axe C, style midrange ; garde : Legion Marauder, Irresistible Faefolk ; clés : Legion Marauder, Ambessa, The Wolf.
- Résumé : Plateau : prendre le plateau tôt et forcer l'adversaire à défendre ; la légende prépare une unité (Empower) pour marquer ; removal en base. Légende faible en partie longue : recycler les runes sans hésiter en fin de partie.

## Annie, Dark Child
- Source : [riftbound.gg](https://riftbound.gg/annie-dark-child-guide/) (maj 2026-07-03) ; confiance : guide lu en entier.
- Deck par défaut : `annie_prismaticism_rq-hartford_7th` ; champion Annie, Stubborn ; courbe 1:5, 2:16, 3:7, 4:8, 6:3.
- Plan codé : axe C, style aggro ; garde : Traveling Merchant, Inferna, Rengar, Pouncing ; clés : Traveling Merchant, Kai'Sa, Survivor.
- Résumé : Aggro : conquérir chaque tour jusqu'à 8. La légende prépare 2 runes en fin de tour : tout dépenser dans son tour et garder ces 2 runes pour réagir. Pioche indispensable (Traveling Merchant, Kai'Sa) ; les attaquants [Assault] tiennent mal ; Vex et Star-Crossed contre une grosse unité adverse.

## Azir, Emperor of the Sands
- Source : [riftbound.gg](https://riftbound.gg/azir-emperor-of-the-sands-guide/) (maj 2026-09-08) ; confiance : guide lu en entier.
- Deck par défaut : `azir_mice-squirtle_rq-la_3rd` ; champion Azir, Sovereign ; courbe 1:14, 2:13, 3:6, 4:3, 6:3.
- Plan codé : axe T, style controle ; garde : Doran's Shield, Soul Sword, Eye of the Herald ; clés : Azir, Sovereign.
- Résumé : Contrôle : 13 équipements bon marché pour créer des Sand Soldiers ; Arise! (sort signature) finit la partie. Contre un deck lent : poser chaque tour et marquer ; contre un deck rapide : valeur, removal.

## Darius, Hand of Noxus
- Source : [riftbound.gg](https://riftbound.gg/darius-hand-of-noxus-guide/) (maj 2026-07-06) ; confiance : guide lu en entier.
- Deck par défaut : `darius_mice-diamondhat_rq-utrecht_6th` ; champion Darius, Trifarian ; courbe 0:2, 2:16, 3:9, 4:6, 5:5, 6:1.
- Plan codé : axe C, style aggro ; garde : Baited Hook, Carrion Dredger, Noxus Hopeful, Honest Broker ; clés : Baited Hook.
- Résumé : Aggro / tempo pressé : développer au maximum tôt (Legion plus fort tôt), Baited Hook sacrifie une petite unité pour en poser une plus grosse en base ; removal Order. Peu de retour possible : ne pas prendre de retard.

## Diana, Scorn of the Moon
**Guide** (lu le 2026-12-06, guide du 2026-11-20) · axe conquérant · style tempo
- **Mulligan, à garder** : Ravenbloom Student, Tideturner, Stupefy, Gust
- **Cartes clés** : Ravenbloom Student, Hwei, Brooding Painter, Vex, Apathetic, Diana, Lunari
- **Plan** : Guide de Den (après ban) : contrôler le rythme en dominant les showdowns tôt, non par la force mais par des sorts pas chers (Gust, Stupefy) payés par la légende. Ravenbloom Student tôt puis Hwei, Brooding Painter au milieu sont les unités à garder en vie ; Fizz, Trickster, Tideturner ; Vex, Apathetic en unité de milieu de partie. Une fois devant : marquer en bougeant ses unités (Ride The Wind, qui marque aussi au tour adverse ; Flash protège tôt) ou renvoyer en main ce que l'adversaire tente (Star-Crossed, Moonfall). Très bon contre les decks rapides ; difficile contre Vex, Nasus, Rengar, Evelynn (rapport du 2026-12-02) ; Akali la battait avant le ban.
- Source : https://riftbound.gg/diana-scorn-of-the-moon-guide/ ; https://www.shonentcg.com/blog/riftbound-diana-deck-guide

**Listes** (utilisée par la table) · axe conquérant · style tempo
- **Mulligan, à garder** : Ravenbloom Student, Tideturner, Traveling Merchant, Diana, Lunari
- **Cartes clés** : Ravenbloom Student, Hwei, Brooding Painter, Vex, Apathetic, Diana, Lunari
- **Plan** : 50 listes (4,2 %, 52,4 %). Mind / Chaos : gagner les showdowns avec des sorts pas chers (Stupefy, Gust, Moonfall, Eclipse), Ravenbloom Student grossit à chaque sort ; Ride The Wind et Hwei pour bouger et marquer ; Star-Crossed et Hard Bargain en réponse.

## Draven, Glorious Executioner
- Source : [riftbound.gg](https://riftbound.gg/draven-glorious-executioner-guide/) (maj 2026-09-14) ; confiance : guide lu en entier.
- Deck par défaut : `draven_dynamic_rq-utrecht_51st` ; champion Draven, Showboat ; courbe 1:6, 2:19, 4:9, 5:3, 6:2.
- Plan codé : axe T, style midrange ; garde : Kai'Sa, Survivor, Vex, Apathetic ; clés : Vex, Apathetic, Kai'Sa, Survivor, Draven, Showboat.
- Résumé : Midrange réactif : Vex, Apathetic et Kai'Sa, Survivor gagnent la partie s'ils restent en vie, les protéger ; le champion est lent (4 points avant d'être une menace). Faible derrière et contre les decks rapides.

## Ezreal, Prodigal Explorer
- Source : [riftbound.gg](https://riftbound.gg/ezreal-prodigal-explorer-guide/) (maj 2026-09-14) ; confiance : guide lu en entier.
- Deck par défaut : `ezreal_bradykin_rq-hartford_3rd` ; champion Ezreal, Prodigy ; courbe 1:13, 2:7, 3:12, 4:5, 7+:2.
- Plan codé : axe T, style controle ; garde : Bewitching Spirit, Fizz, Trickster ; clés : Vex, Apathetic, Thousand-Tailed Watcher.
- Résumé : Contrôle / perturbation : plateau faible, removal en continu, gagner à l'usure quand l'adversaire n'a plus de cartes ; la légende évite de manquer de cartes ; Thousand-Tailed Watcher conclut.

## Fiora, Grand Duelist
- Source : [riftbound.gg](https://riftbound.gg/fiora-grand-duelist-guide/) (maj 2026-09-11) ; confiance : guide d'un autre archétype, plan déduit du deck par défaut.
- Deck par défaut : `fiora_fr0zen_rq-singapore_8th` ; champion Fiora, Worthy ; courbe 1:7, 2:12, 3:3, 5:6, 7+:11.
- Plan codé : axe T, style ramp ; garde : Mobilize, Dazzling Aurora ; clés : Dazzling Aurora, Elder Dragon.
- Résumé : Le deck par défaut est la version Aurora du guide : monter en runes (Mobilize, Catalyst of Aeons), poser Dazzling Aurora qui met en jeu des dragons ; Rengar et Rift Herald entre-temps.

## Garen, Might of Demacia
- Source : [riftbound.gg](https://riftbound.gg/garen-might-of-demacia-guide/) (maj 2026-03-19) ; confiance : guide d'un autre archétype, plan déduit du deck par défaut.
- Deck par défaut : `garen_duality_rq-sydney_288th` ; champion Garen, Commander ; courbe 1:5, 2:14, 4:3, 5:1, 7+:16.
- Plan codé : axe T, style ramp ; garde : Mobilize, Catalyst of Aeons, Dazzling Aurora ; clés : Dazzling Aurora, Elder Dragon, Vanguard Armory.
- Résumé : Le guide (ancien) parle de jetons ; les listes compétitives jouent Dazzling Aurora, comme le deck par défaut : monter en runes, Aurora, dragons, Vanguard Armory pour les jetons. Légende la plus faible selon le guide.

## Irelia, Blade Dancer
**Guide** (lu le 2026-12-06, guide du 2026-11-20) · axe conquérant · style midrange
- **Mulligan, à garder** : Scuttle Crab, Tideturner, Reckless Innovator, Lonely Poro
- **Cartes clés** : Irelia, Fervent, Reckless Innovator, Vex, Apathetic
- **Plan** : Guide de Den (après ban) : tout est dans le moment où l'on commence à utiliser la légende pour pousser les points : trop tôt, pas assez de runes pour se développer ; trop tard, l'adversaire a construit son plateau. Sans Stellacorn Herder ni Zhonya's Hourglass, le deck joue autour de Irelia, Fervent et de Reckless Innovator, à faire piocher et à soutenir : Scuttle Crab, Tideturner, Guardian Angel, Discipline, Defiant Dance, Defy, puis Ride The Wind et Boots of Swiftness pour les bouger. Légende et champion sont faits pour conquérir ; Vex, Apathetic ralentit et tient parfois. Shonentcg : garder une unité pas chère, renvoyer une main de cartes chères ; ne redresser avec la légende que si cela change le plateau. Bat Kai'Sa (12-3), Evelynn, Vex ; perd contre Rengar (1-8) et Azir.
- Source : https://riftbound.gg/irelia-blade-dancer-guide/ ; https://www.shonentcg.com/blog/riftbound-irelia-deck-guide

**Listes** (utilisée par la table) · axe tenant · style controle
- **Mulligan, à garder** : Scuttle Crab, Lonely Poro, Reckless Innovator, Tideturner, Boots of Swiftness
- **Cartes clés** : Irelia, Fervent, Vex, Apathetic, Guardian Angel, Boots of Swiftness
- **Plan** : 34 listes (2,9 %, 59,3 %), 3 des 8 premiers de Budapest. Calm / Chaos sans Stellacorn Herder ni Astral Heron : Irelia, Fervent (Deflect, +1 quand on la choisit ou la redresse) équipée de Guardian Angel et Boots of Swiftness ; la légende la redresse ; Defiant Dance, Discipline, Defy, Charm, Ride The Wind en réaction ; The Good Stuff pour la pioche.

## Ivern, Green Father
- Source : [mobalytics.gg](https://mobalytics.gg/riftbound/decks/ivern-green-father-barcelona-regional-qualifier-best-of-aserty) (maj 2026-08) ; confiance : résumés de recherche et listes, pas de guide lisible.
- Deck par défaut : `ivern_aserty_rq-barcelona_277th` ; champion Ivern, Nurturer ; courbe 1:6, 2:18, 3:7, 4:2, 5:1, 6:2, 7+:3.
- Plan codé : axe T, style midrange ; garde : Mutated Mouser, Stalwart Poro, Trusty Ramhound ; clés : Ivern, Nurturer.
- Résumé : Pas de guide trouvé. Listes Calm / Order : petites unités (Mutated Mouser, Stalwart Poro, Trusty Ramhound), Defy, Discipline, Friendship ; plan de tenue déduit de la liste.

## Jax, Grandmaster At Arms
- Source : [riftbound.gg](https://riftbound.gg/jax-grandmaster-at-arms-guide/) (maj 2026-02-11) ; confiance : guide lu en entier.
- Deck par défaut : `jax_t1win_rq-los-angeles_162nd` ; champion Jax, Unmatched ; courbe 1:5, 2:20, 3:9, 5:5.
- Plan codé : axe C, style midrange ; garde : Brutalizer, Doran's Blade, Guardian Angel ; clés : Jax, Unmatched.
- Résumé : Équipements : des unités dures à retirer qui provoquent des showdowns ; la légende demande un équipement attaché et deux unités ; protéger les cartes clés avec les sorts Calm.

## Jayce, Defender of Tomorrow
- Source : [riftbound.gg](https://riftbound.gg/jayce-defender-of-tomorrow-guide/) (maj 2026-09-14) ; confiance : guide lu en entier.
- Deck par défaut : `jayce_justmilkey_rq-singapore_35th` ; champion Jayce, Brilliant Inventor ; courbe 1:7, 2:9, 3:3, 4:6, 5:5, 7+:9.
- Plan codé : axe T, style ramp ; garde : Mobilize, Platewyrm Egg, Catalyst of Aeons, Dazzling Aurora ; clés : Elder Dragon, Dazzling Aurora.
- Résumé : Ramp / pioche : mettre une grande menace en jeu tôt pour tenir un battlefield (Dazzling Aurora, Promising Future) ; pas de combos d'équipement (le retrait d'équipement est partout).

## Jhin, Virtuoso
- Source : [riftbound.gg](https://riftbound.gg/jhin-virtuoso-guide/) (maj 2026-07-17) ; confiance : guide lu en entier.
- Deck par défaut : `jhin_ksdden_rq-hartford_29th` ; champion Jhin, Meticulous Killer ; courbe 0:3, 2:4, 3:4, 4:11, 5:8, 6:6, 7+:3.
- Plan codé : axe T, style combo ; garde : Seal of Insight, Energy Conduit, Promising Future, Time Warp ; clés : Energy Conduit.
- Résumé : Combo : tours 1 à 4, tenir, gagner des runes (les sorts de 4 et plus en donnent avec la légende), piocher, retirer des unités, sans surengager ; concentrer le removal sur un battlefield ; Time Warp au bon tour. Ignorer le score adverse tant qu'il n'approche pas 8.

## Jinx, Loose Cannon
- Source : [riftbound.gg](https://riftbound.gg/jinx-loose-cannon-guide/) (maj 2026-02-20) ; confiance : guide lu en entier.
- Deck par défaut : `jinx_htpiper151_rq-sydney_86th` ; champion Jinx, Demolitionist ; courbe 0:3, 1:7, 2:16, 3:10, 4:3.
- Plan codé : axe C, style aggro ; garde : Traveling Merchant, Chemtech Enforcer, Overzealous Fan ; clés : Traveling Merchant.
- Résumé : Aggro défausse : la légende pioche 2 quand la main a 1 carte ou moins, donc défausser sans retenue et vider sa main ; pression constante contre un deck lent ; contre un deck aussi rapide, dépenser moins de cartes.

## Kai'Sa, Daughter of the Void
**Guide** (lu le 2026-12-06, guide du 2026-11-09) · axe conquérant · style tempo
- **Mulligan, à garder** : Plundering Poro, Watchful Sentry, Lecturing Yordle, Bilgewater Tracker, Hextech Ray, Falling Star, Lost to the Sands
- **Cartes clés** : Kai'Sa, Survivor, Thousand-Tailed Watcher, Noxus Hopeful, Lecturing Yordle
- **Plan** : Guide de Den (Radiance, avant ban ; Brynhir Thundersong bannie depuis) : tempo. Les sorts de removal (Hextech Ray, Falling Star, Stupefy) vident le battlefield pour que des unités faibles à capacité conquièrent ; Lecturing Yordle et Watchful Sentry piochent ; Kai'Sa, Survivor et Thousand-Tailed Watcher accélérés conquièrent tout de suite ; Time Warp change une tenue en plusieurs points. Si l'adversaire empêche de marquer : jouer plus lentement, à la valeur. Shonentcg (2026-11-02) : garder une unité à 2 ou un removal ; laisser la légende prête pendant le tour adverse (Smoke Screen) ; tuer les unités sur les battlefields, pas en base ; viser 4 de might (Tracker puis Falling Star). Bat Evelynn (14-4), Rengar, Sett ; sous 40 % contre Azir, Vex, Irelia (rapport du 2026-12-02).
- Source : https://riftbound.gg/kaisa-daughter-of-the-void-guide/ ; https://www.shonentcg.com/blog/riftbound-kaisa-deck-guide

**Listes** (utilisée par la table) · axe conquérant · style midrange
- **Mulligan, à garder** : Plundering Poro, Lecturing Yordle, Noxus Hopeful, Bilgewater Tracker, Kai'Sa, Survivor
- **Cartes clés** : Kai'Sa, Survivor, Thousand-Tailed Watcher, The Empyrean
- **Plan** : 55 listes (4,7 %, 57,0 %). Fury / Mind : unités au plateau puis removal payé par la légende (Hextech Ray, Falling Star, Bellows Breath, Sky Splitter) pour vider le battlefield et conquérir ; Thousand-Tailed Watcher, The Empyrean et Time Warp (tour supplémentaire) finissent. Stupefy et Smoke Screen en réaction.

## Kennen, Heart of the Tempest
**Guide** (lu le 2026-12-06, guide du 2026-11-30) · axe conquérant · style tempo
- **Mulligan, à garder** : Trifarian Captain, Tornado Warrior, Seal of Discord, Lightning Rush, Traveling Merchant
- **Cartes clés** : Tail-Cloaked Matriarch, Tornado Warrior, Kharox, Kennen, Storm of Shuriken
- **Plan** : Guide de Den (après ban, version midrange) : sans Nocturne, Horrifying ni Rhasa the Sunderer, plus de tours explosifs : tempo et valeur. Renforcer la légende à chaque tour en jouant des cartes hors de la main (Flow, défausse, cartes cachées) pour donner Assault 2 à un attaquant et conquérir ; Tornado Warrior et Tail-Cloaked Matriarch forment le duo central ; Fizz, Trickster, Last Rites, Kharox ; Seal of Discord évite de brûler ses runes ; Trifarian Captain et les unités fragiles deviennent de bons attaquants. Aucune grosse unité (Kharox à 5). Switcheroo et Star-Crossed contre ce qu'on ne bat pas en showdown. Bon contre Vex, Nasus, Evelynn ; mauvais contre Diana (rapport du 2026-12-02).
- Source : https://riftbound.gg/kennen-heart-of-the-tempest-guide/

**Listes** (utilisée par la table) · axe conquérant · style tempo
- **Mulligan, à garder** : Trifarian Captain, Traveling Merchant, Lightning Rush, Reckless Innovator, Kennen, Storm of Shuriken
- **Cartes clés** : Kennen, Storm of Shuriken, Tail-Cloaked Matriarch, Tornado Warrior, Fizz, Trickster
- **Plan** : 32 listes (2,7 %, 57,3 %). Chaos / Order sans Rhasa the Sunderer (bannie) : cartes jouées hors de la main (Flow de Lightning Rush, cartes cachées, Fizz, Tail-Cloaked Matriarch) pour renforcer la légende, qui donne Assault 2 ; Gust, Star-Crossed, Switcheroo ; Kennen, Storm of Shuriken rejoue un sort de la défausse en conquérant.

## Kha'Zix, Voidreaver
- Source : [riftbound.gg](https://riftbound.gg/khazix-voidreaver-guide/) (maj 2026-07-05) ; confiance : guide lu en entier.
- Deck par défaut : `khazix_cuoemrei_rq-los-angeles_20th` ; champion Kha'Zix, Mutating Horror ; courbe 1:5, 2:14, 3:13, 4:4, 5:3.
- Plan codé : axe C, style midrange ; garde : Vex, Apathetic, Irresistible Faefolk, Kinkou Initiate ; clés : Vex, Apathetic, Kha'Zix, Mutating Horror.
- Résumé : Midrange Body / Chaos : Vex, Apathetic tôt sur un battlefield, menaces au milieu, [Ambush] pour soutenir les petites unités ; une fois devant, perturbation Chaos.

## LeBlanc, Deceiver
**Guide** (lu le 2026-12-06, guide du 2026-11-20) · axe tenant · style controle
- **Mulligan, à garder** : Watchful Sentry, Soaring Scout, Black Rose Dignitary, Honest Broker, LeBlanc, Fragmented
- **Cartes clés** : LeBlanc, Fragmented, Karthus, Eternal, Glasc Mixologist, Ruined Rex, Rift Herald, Thousand-Tailed Watcher
- **Plan** : Guide de Den (après ban) : Deathknell. Sans Baited Hook (bannie), LeBlanc ne fait plus boule de neige au milieu de partie : elle gagne à la valeur. LeBlanc, Fragmented (pioche) et Karthus, Eternal (à tuer avant tout Deathknell) sont l'ossature ; tôt Watchful Sentry, Soaring Scout, Black Rose Dignitary (cartes et runes) ; plus tard Glasc Mixologist, Ruined Rex, Rift Herald et Thousand-Tailed Watcher ancrent le plateau ; Mirror Image sur ses unités ou comme removal ; Sacrifice, Cull the Weak, Deathgrip. Shonentcg (avant ban) : garder une unité pas chère et une cible ; une copie temporaire ne tient pas un battlefield au tour suivant. Difficile contre Vex, Rengar (avant ban), Rek'Sai ; bat Rengar 16-8 depuis le ban. Utilisé pour les listes sans Baited Hook ; avec Baited Hook, le plan « Hook tempo » reste.
- Source : https://riftbound.gg/leblanc-deceiver-guide/ ; https://www.shonentcg.com/blog/riftbound-leblanc-deck-guide

**Table** : plan existant (Gorica pour Akali, Hook tempo pour LeBlanc), écrit pour les listes d'avant ban.

## Lee Sin, Blind Monk
- Source : [riftbound.gg](https://riftbound.gg/lee-sin-blind-monk-guide/) (maj 2026-03-19) ; confiance : guide lu en entier.
- Deck par défaut : `leesin_terrythecactus_rq-vancouver_153rd` ; champion Lee Sin, Centered ; courbe 1:11, 2:15, 3:5, 4:3, 5:5.
- Plan codé : axe T, style midrange ; garde : Lonely Poro, Scuttle Crab ; clés : Lee Sin, Centered, Wizened Elder, Irelia, Fervent.
- Résumé : Midrange unités + buffs : empiler les unités sur un seul lieu et les buffer ; la position avant les points tôt ; buffer la plus faible de deux unités pour qu'elles échangent.

## Leona, Radiant Dawn
- Source : [riftbound.gg](https://riftbound.gg/leona-radiant-dawn-guide/) (maj 2026-02-20) ; confiance : guide lu en entier.
- Deck par défaut : `leona_elle-xv_rq-sydney_140th` ; champion Leona, Zealot ; courbe 1:4, 2:14, 3:12, 4:4, 5:5.
- Plan codé : axe T, style midrange ; garde : Nami, Headstrong, Stalwart Poro ; clés : Leona, Zealot, Fiora, Victorious.
- Résumé : Showdowns : étourdir les unités adverses pour buffer les siennes (légende) ; se développer une fois un battlefield contrôlé ; protéger les unités clés. Faiblesse : les unités dans la base adverse.

## Lillia, Bashful Bloom
**Guide** (lu le 2026-12-06, guide du 2026-12-02) · axe conquérant · style midrange
- **Mulligan, à garder** : Ravenbloom Student, Sprite Fountain, Lillia, Fae Fawn, Mask of Foresight
- **Cartes clés** : Lillia, Fae Fawn, Mask of Foresight, Ravenbloom Student
- **Plan** : Guide de Den (2026-07-12, avant Vendetta) et shonentcg (2026-12-02, listes d'après ban) : valeur. Échanger les Sprites temporaires à 3 de might contre les vraies unités adverses ; s'ils font match nul, une vraie unité conquiert ; si l'adversaire évite ces showdowns, conquêtes gratuites. Sprite Fountain, Sprite Burst, Lillia, Fae Fawn (un Sprite quand elle quitte un lieu) et la légende les créent ; Mask of Foresight les fait grandir ; Smoke and Mirrors échange deux unités et pioche ; Dusk Rose Lab change un Sprite qui va mourir en carte ; Unchecked Power remet le plateau à zéro. Rapport du 2026-12-02 : domine le début de partie et marque régulièrement ; difficile contre Vex et Kennen.
- Source : https://riftbound.gg/lillia-bashful-bloom-guide/ ; https://www.shonentcg.com/blog/riftbound-lillia-deck-guide

**Listes** (utilisée par la table) · axe tenant · style controle
- **Mulligan, à garder** : Ravenbloom Student, Sprite Fountain, Lillia, Fae Fawn, Mask of Foresight
- **Cartes clés** : Lillia, Fae Fawn, Mask of Foresight, Ravenbloom Student
- **Plan** : 46 listes (3,9 %, 57,0 %). Calm / Mind : jetons Sprite temporaires (légende, Sprite Fountain, Sprite Burst, Lillia, Fae Fawn) qui attaquent ou défendent seuls avec Mask of Foresight et Brutalizer ; Smoke and Mirrors échange les places et pioche ; Defy, Discipline, Stupefy, Charm en réponse. Plus de Thousand-Tailed Watcher dans les listes.

## Lucian, Purifier
- Source : [riftbound.gg](https://riftbound.gg/lucian-purifier-guide/) (maj 2026-02-14) ; confiance : guide lu en entier.
- Deck par défaut : `lucian_banrate-demon_rq-barcelona_25th` ; champion Lucian, Merciless ; courbe 1:6, 2:15, 3:7, 4:8, 6:3.
- Plan codé : axe C, style midrange ; garde : Doran's Blade, Long Sword, Kai'Sa, Survivor ; clés : Lucian, Merciless, Kai'Sa, Survivor.
- Résumé : Conquérant à équipements : conquérir chaque tour en gardant ses unités en vie pour reconquérir ; Relentless Pursuit marque aussi au tour adverse.

## Lux, Lady of Luminosity
- Source : [riftbound.gg](https://riftbound.gg/lux-lady-of-luminosity-guide/) (maj 2026-07-13) ; confiance : guide lu en entier.
- Deck par défaut : `lux_ctcg-relivia_rq-hartford_6th` ; champion Lux, Crownguard ; courbe 0:3, 1:7, 2:17, 5:5, 6:3, 7+:4.
- Plan codé : axe T, style combo ; garde : Seal of Insight, Forge of the Future, Ekko, Recurrent, Time Warp ; clés : Ekko, Recurrent.
- Résumé : Combo contrôle : piocher, removal pour ralentir l'adversaire, puis la boucle d'énergie et Time Warp.

## Master Yi, Wuju Bladesman
**Guide** (lu le 2026-12-06, guide du 2026-11-28) · axe tenant · style tempo
- **Mulligan, à garder** : Master Yi, Tempered, Scuttle Crab, Lonely Poro, Pit Rookie, First Mate
- **Cartes clés** : Master Yi, Tempered, Rengar, Trophy Hunter, Ruin Runner
- **Plan** : Guide de Den (après ban) : prendre tôt une position forte ; l'unité qui défend seule a +2. L'adversaire laisse tenir (points), ou attaque avec une unité plus un sort (avantage de cartes), ou avec une grosse unité (grosse avance si le showdown est gagné). Master Yi, Tempered est la carte clé, toujours disponible au tour 2 ; à 6 runes, Rengar, Trophy Hunter et Ruin Runner prennent le relais et les sorts de protection deviennent faciles à garder. 22 à 25 cartes de soutien pour 15 à 18 unités ; le deck pioche peu : Discipline, Scuttle Crab, Lonely Poro sont précieuses. Battlefield : Grove of the God-Willow quand on commence, sinon un choix neutre comme Vilemaw's Lair. Rengar est l'obstacle principal ; bon contre Vex, Evelynn, Irelia.
- Source : https://riftbound.gg/master-yi-wuju-bladesman-guide/

**Listes** (utilisée par la table) · axe tenant · style tempo
- **Mulligan, à garder** : Lonely Poro, Scuttle Crab, Pit Rookie, First Mate, Master Yi, Tempered
- **Cartes clés** : Master Yi, Tempered, Rengar, Trophy Hunter, Ruin Runner
- **Plan** : 23 listes (2,0 %, 60,8 %), 3e à Budapest. Body / Calm : une seule unité tient un battlefield (la légende lui donne +2 en défense), Master Yi, Tempered gagne de l'XP en tenant ; Defy, Discipline, En Garde, Charm en réaction ; Punch First, Rengar (embuscade), Ruin Runner (non ciblable), Onslaught pour conquérir.

## Master Yi, Wuju Master
- Source : [riftbound.gg](https://riftbound.gg/master-yi-wuju-master-guide/) (maj 2026-07-17) ; confiance : guide lu en entier.
- Deck par défaut : `yi-master_xiaoshenxian_wuhan-open_bestof` ; champion Master Yi, Tempered ; courbe 1:7, 2:17, 3:3, 4:3, 5:6, 7+:3.
- Plan codé : axe C, style midrange ; garde : Wuju Apprentice, Gemhand Hunter, Herald of Spring ; clés : Master Yi, Unstoppable, Voracious Gromp.
- Résumé : Hunt / XP : pas passif tôt, gagner de l'XP vers 6 puis 11 (conquêtes et tenues), puis submerger. Contre l'aggro, retirer les unités même au prix d'XP.

## Mel, Soul's Reflection
- Source : [riftbound.gg](https://riftbound.gg/mel-souls-reflection-guide/) (maj 2026-08-08) ; confiance : guide lu en entier.
- Deck par défaut : `mel_ctg-alanzq_rq-barcelona_19th` ; champion Mel, Defiant Soul ; courbe 1:9, 2:11, 3:7, 4:5, 6:2, 7+:5.
- Plan codé : axe T, style midrange ; garde : Ravenbloom Student, Traveling Merchant ; clés : Applied Researchers, Mel, Defiant Soul.
- Résumé : Midrange valeur : removal par la might, garder quelques runes pour protéger une unité importante sur un battlefield.

## Miss Fortune, Bounty Hunter
- Source : [riftbound.gg](https://riftbound.gg/miss-fortune-bounty-hunter-guide/) (maj 2026-02-14) ; confiance : guide lu en entier.
- Deck par défaut : `miss-fortune_battle-cattle_rq-sydney_35th` ; champion Miss Fortune, Captain ; courbe 1:13, 2:9, 3:7, 4:3, 7+:7.
- Plan codé : axe T, style ramp ; garde : Mobilize, Catalyst of Aeons, Dazzling Aurora ; clés : Dazzling Aurora, Elder Dragon, Miss Fortune, Captain.
- Résumé : Ramp (Dazzling Aurora) : défendre tôt et limiter les points adverses, attaquer tard avec les grosses unités, conquérir les deux battlefields le même tour grâce à [Ganking] (légende).

## Nasus, Curator of the Sands
**Guide** (lu le 2026-12-06, guide du 2026-12-04) · axe tenant · style ramp
- **Mulligan, à garder** : Find Your Center, Ravenbloom Student, Scuttle Crab, Retreat, Steel Paws, Lonely Poro
- **Cartes clés** : The Empyrean, Thousand-Tailed Watcher, Nasus, Ascended
- **Plan** : Guide de Den (après ban) : n'a pas peur d'être derrière. But : 7 runes au tour 3 (en commençant : Find Your Center au tour 2 ; ou Retreat sur Scuttle Crab ou Steel Paws). Tôt : Ravenbloom Student (ou Lonely Poro) et sorts pas chers pour ralentir. À 7 runes : une grosse unité (The Empyrean pour la valeur, Thousand-Tailed Watcher pour le plateau) plus un sort pas cher avec les 2 runes redressées par la légende ; Temporal Breach protège ou rejoue ; Nasus, Ascended renforcé marque 2 points par conquête ; Time Warp accélère la fin. Rockfall Path empêche d'empiler les unités ; Sigil of the Storm est laissé à l'adversaire. Difficile contre Vex (13-21), Irelia, Kennen, Sett ; bon contre Kai'Sa, Diana, Lillia, LeBlanc.
- Source : https://riftbound.gg/nasus-curator-of-the-sands-guide/ ; https://www.shonentcg.com/blog/riftbound-nasus-deck-guide

**Listes** (utilisée par la table) · axe tenant · style ramp
- **Mulligan, à garder** : Ravenbloom Student, Scuttle Crab, Lonely Poro, Find Your Center
- **Cartes clés** : Thousand-Tailed Watcher, The Empyrean, Nasus, Ascended
- **Plan** : 58 listes (4,9 %, 54,6 %). Fin de partie : tenir tôt avec Ravenbloom Student, Scuttle Crab, Defy, Discipline, Stupefy ; Find Your Center pour les runes ; puis une unité à 7 ou plus (la légende prépare 2 runes) : Thousand-Tailed Watcher, The Empyrean, et Temporal Breach pour rejouer le Watcher sans payer.

## Ornn, Fire Below the Mountain
**Guide** (lu le 2026-12-06, guide du 2026-11-28) · axe conquérant · style tempo
- **Mulligan, à garder** : Pit Crew, Seal of Focus, Poro Snax, Patched Porobot, Scuttle Crab, Clockwork Keeper
- **Cartes clés** : Pit Crew, Ornn, Blacksmith, Sterak's Gage
- **Plan** : Guide de Den (après ban) : très rapide, tout pour soutenir Pit Crew avec des équipements. Utiliser la légende à chaque tour pour se développer en gardant ses runes : plusieurs cartes par tour au milieu de partie. Trois sortes d'équipement : Seal of Focus (puissance), Poro Snax (pioche), Sterak's Gage (might). Defy, Not So Fast, Twilight Shroud refusent le removal ; les Sprites aident à marquer les derniers points. Fragile si l'adversaire ferme le jeu tôt. Ornn's Forge et Veiled Temple servent à chaque tour. Shonentcg (avant ban) : garder un corps et un équipement ; ne jouer un équipement que si l'unité redressée a quelque chose à faire ; viser deux menaces plutôt qu'une grosse unité. Bon contre Kai'Sa, Irelia, Vex.
- Source : https://riftbound.gg/ornn-fire-below-the-mountain-guide/ ; https://www.shonentcg.com/blog/riftbound-ornn-deck-guide

**Listes** (utilisée par la table) · axe conquérant · style tempo
- **Mulligan, à garder** : Pit Crew, Seal of Focus, Clockwork Keeper, Patched Porobot, Scuttle Crab, Poro Snax
- **Cartes clés** : Ornn, Blacksmith, Pit Crew, Sterak's Gage, Brutalizer
- **Plan** : 18 listes (1,5 %, 55,7 %), vainqueur de Budapest (12-0-2). Calm / Mind, équipements : Pit Crew se redresse à chaque équipement, Patched Porobot et Poro Snax piochent, Brutalizer, Sterak's Gage et Guardian Angel sur l'unité qui attaque ; Ornn, Blacksmith cherche un équipement ; Sprite Fountain, Defy, Charm.

## Poppy, Keeper of the Hammer
- Source : [mobalytics.gg](https://mobalytics.gg/riftbound/decks/poppy-keeper-of-the-hammer-sydney-regional-qualifier-best-of-rowanno1) (maj date inconnue) ; confiance : résumés de recherche et listes, pas de guide lisible.
- Deck par défaut : `poppy_rowanno1_rq-sydney_21st` ; champion Poppy, Paragon ; courbe 1:7, 2:12, 4:5, 7+:15.
- Plan codé : axe T, style ramp ; garde : Mobilize, Catalyst of Aeons, Dazzling Aurora ; clés : Dazzling Aurora, Elder Dragon, Vanguard Armory.
- Résumé : Pas de guide trouvé. Listes Body / Order Aurora : monter en runes, Dazzling Aurora, dragons, Vanguard Armory.

## Pyke, Bloodharbor Ripper
- Source : [riftbound.gg](https://riftbound.gg/pyke-bloodharbor-ripper-guide/) (maj 2026-07-08) ; confiance : guide lu en entier.
- Deck par défaut : `pyke_royy_rebound-la_2nd` ; champion Pyke, Dockside Butcher ; courbe 1:4, 2:13, 3:14, 4:6, 6:2.
- Plan codé : axe C, style midrange ; garde : Traveling Merchant, Treasure Hunter ; clés : Vex, Apathetic, Ezreal, Prodigy.
- Résumé : Perturbation Chaos + removal Fury + [Ambush] : pousser l'avance tôt ; en partie lente, gagner la guerre de valeur (défausse adverse, renvoi des grosses unités).

## Rek'sai, Void Burrower
- Source : [riftbound.gg](https://riftbound.gg/reksai-void-burrower-guide/) (maj 2026-09-14) ; confiance : guide lu en entier.
- Deck par défaut : `reksai_sashkoenaislabiq_rq-singapore_14th` ; champion Rek'Sai, Breacher ; courbe 1:3, 2:21, 3:1, 4:6, 5:3, 6:5.
- Plan codé : axe C, style aggro ; garde : Carrion Dredger, Mischievous Marai, Noxus Hopeful, Inferna ; clés : Kai'Sa, Survivor, Undertitan.
- Résumé : Conquête : pression tôt avec au moins 9 unités à 2, garder l'adversaire en réaction, removal pour réduire les cibles et conquérir ; peu d'outils pour revenir de derrière.

## Renata Glasc, Chem-Baroness
- Source : [riftbound.gg](https://riftbound.gg/renata-glasc-chem-baroness-guide/) (maj 2026-03-19) ; confiance : guide lu en entier.
- Deck par défaut : `renata-glasc_purp_rq-singapore_311th` ; champion Renata Glasc, Mastermind ; courbe 1:3, 2:20, 3:5, 4:1, 5:5, 6:1, 7+:4.
- Plan codé : axe C, style midrange ; garde : Pit Crew, Plundering Poro, Sprite Fountain, Patched Porobot ; clés : Renata Glasc, Mastermind.
- Résumé : Départ proactif pour atteindre 5 points vite (débloque l'énergie de la légende) ; Hostile Takeover en removal au milieu ; ensuite tours explosifs ou ressources gardées pour réagir.

## Renekton, Butcher of the Sands
- Source : [riftbound.gg](https://riftbound.gg/vendette-pre-rift-decks-for-each-legend/) (maj 2026-07-25) ; confiance : résumés de recherche et listes, pas de guide lisible.
- Deck par défaut : `renekton_maskofmomentum_rq-singapore_384th` ; champion Renekton, Rage Fueled ; courbe 1:6, 2:9, 3:13, 4:6, 5:4, 6:1.
- Plan codé : axe C, style aggro ; garde : First Mate, Inferna, Pit Rookie ; clés : Renekton, Rage Fueled, Rengar, Trophy Hunter.
- Résumé : Pas de guide de tournoi lisible. Légende [Reaction] : énergie pour les unités ; « nourrir le moteur, inonder le plateau » ; une unité au tour 1 puis les grosses.

## Rengar, Pridestalker
**Guide** (lu le 2026-12-06, guide du 2026-11-20) · axe conquérant · style aggro
- **Mulligan, à garder** : Irresistible Faefolk, Inferna, Pit Rookie
- **Cartes clés** : Rengar, Trophy Hunter, Noxus Hopeful, Kai'Sa, Survivor, Kinkou Initiate, Nidalee, Cat Form
- **Plan** : Guide de Den (après ban) : très proactif, prendre l'avance vite et piloter depuis là. Gagner les premiers showdowns : Inferna vaut 3 en attaque, Irresistible Faefolk attire une unité vers un battlefield et reçoit l'aide d'une embuscade ou d'un sort (Punch First, Rampage, Thrill of the Hunt, Sabotage). Ensuite grossir les problèmes à chaque tour : Rengar, Trophy Hunter, Noxus Hopeful, Pyke, Dockside Butcher ; une fois l'adversaire sur le reculoir, Kai'Sa, Survivor, Kinkou Initiate et Nidalee piochent. Shonentcg (avant ban) : mulligan pour un départ rapide, jouer avec urgence, ne pas protéger Kai'Sa ou Nidalee. Bon contre Irelia (8-1) et Diana ; égal ou difficile contre Vex, Kai'Sa, Evelynn ; LeBlanc le bat (16-8).
- Source : https://riftbound.gg/rengar-pridestalker-guide/ ; https://www.shonentcg.com/blog/riftbound-rengar-deck-guide

**Listes** (utilisée par la table) · axe conquérant · style aggro
- **Mulligan, à garder** : Pit Rookie, Irresistible Faefolk, Inferna, Kinkou Initiate, Noxus Hopeful
- **Cartes clés** : Kai'Sa, Survivor, Rengar, Trophy Hunter, Nidalee, Cat Form
- **Plan** : 58 listes (4,9 %, 54,7 %). Aggro Body / Fury : une unité par tour (la légende donne +1 might), gagner les premiers showdowns avec Punch First, Rampage et les unités en embuscade (Inferna, Nidalee, Grim Apothecary, Rengar) ; Kai'Sa, Survivor pioche en conquérant ; Thrill of the Hunt rejoue une unité sur un autre battlefield.

## Rumble, Mechanized Menace
- Source : [riftbound.gg](https://riftbound.gg/rumble-mechanized-menace-guide/) (maj 2026-03-19) ; confiance : guide lu en entier.
- Deck par défaut : `rumble_catmeat_rq-sydney_250th` ; champion Rumble, Hotheaded ; courbe 1:7, 2:12, 3:5, 4:4, 5:3, 6:4, 7+:4.
- Plan codé : axe C, style tempo ; garde : Forecaster, Gem Jammer, Plundering Poro ; clés : Rumble, Hotheaded, Thousand-Tailed Watcher.
- Résumé : Mechs : prendre un battlefield au tour 2 avec un Mech (surtout en commençant), accumuler l'avance de plateau ; plan simple et limité.

## Sett, The Boss
- Source : [riftbound.gg](https://riftbound.gg/sett-the-boss-guide/) (maj 2026-07-07) ; confiance : guide lu en entier.
- Deck par défaut : `sett_ctcg-collin-k_rq-utrecht_3rd` ; champion Sett, Kingpin ; courbe 1:10, 2:11, 3:9, 4:5, 5:4.
- Plan codé : axe C, style aggro ; garde : Fiora, Victorious, Pit Rookie, First Mate, Irresistible Faefolk ; clés : Fiora, Victorious, Sett, Kingpin.
- Résumé : « Marquer à tout prix » : buffs, garder les unités en vie (la légende les sauve du removal), marquer chaque tour ; pas de guerre de valeur.

## Shen, Eye of Twilight
- Source : [riftbound.gg](https://riftbound.gg/vendette-pre-rift-decks-for-each-legend/) (maj 2026-07-25) ; confiance : résumés de recherche et listes, pas de guide lisible.
- Deck par défaut : `shen_sgf-sevya_rq-singapore_450th` ; champion Shen, Scourge of Shadows ; courbe 1:7, 2:18, 3:6, 4:4, 5:2, 7+:2.
- Plan codé : axe T, style midrange ; garde : Lonely Poro, Loyal Poro, Unsung Hero ; clés : Shen, Scourge of Shadows, Fiora, Victorious.
- Résumé : Pas de guide de tournoi lisible. Légende : donner [Tank] à une unité ; contrôle défensif, protéger la meilleure unité, tenir ses battlefields ; le début de partie compte.

## Sivir, Battle Mistress
- Source : [riftbound.gg](https://riftbound.gg/sivir-battle-mistress-guide/) (maj 2026-05-18) ; confiance : guide d'un autre archétype, plan déduit du deck par défaut.
- Deck par défaut : `sivir_randyyy_rq-los-angeles_146th` ; champion Sivir, Mercenary ; courbe 1:7, 2:11, 3:18, 4:3.
- Plan codé : axe C, style tempo ; garde : Traveling Merchant, Shadow Order Disciple, Fizz, Trickster ; clés : Sivir, Mercenary, Ezreal, Prodigy.
- Résumé : Le guide décrit une version Aurora ; le deck par défaut est un tempo Body / Chaos (cartes cachées, Tornado Warrior, Tail-Cloaked Matriarch) : plan de conquérant déduit de la liste.

## Teemo, Swift Scout
- Source : [riftbound.gg](https://riftbound.gg/teemo-swift-scout-guide/) (maj 2026-07-17) ; confiance : guide lu en entier.
- Deck par défaut : `teemo_lunasky_rq-vancouver_64th` ; champion Teemo, Strategist ; courbe 1:6, 2:17, 3:9, 4:6, 6:1.
- Plan codé : axe T, style controle ; garde : Ravenbloom Student, Sprite Fountain, Evelynn, Entrancing ; clés : Teemo, Strategist, Nocturne, Horrifying.
- Résumé : Contrôle à cartes cachées : tenir les battlefields, cacher une carte chaque tour une fois devant, marquer chaque tour et retirer les unités qui menacent un retour ; ne pas s'épuiser trop tôt.

## Vex, Gloomist
**Guide** (lu le 2026-12-06, guide du 2026-11-18) · axe tenant · style controle
- **Mulligan, à garder** : Vex, Apathetic, Steel Paws, Tideturner, Bedeviling Stranger, Tornado Warrior
- **Cartes clés** : Vex, Apathetic, Astral Heron, Tornado Warrior, Steel Paws
- **Plan** : Guide de Den (après ban) : contrôle de tenue. Il faut d'abord conquérir, puis tenir : chaque tenue fait piocher (légende). Défendre avec peu de runes : cartes cachées ou réponses à 2 ou 3 runes ; cacher une carte à chaque tour si possible (Bandle Scouts' Academy et Startipped Peak réduisent ce coût). Vex, Apathetic est l'unité à poser tôt et à garder en vie ; Steel Paws renforcé par Tornado Warrior tient face aux gros attaquants ; Astral Heron dès 7 runes, une carte cachée retournée compte comme première carte jouée. Shonentcg (avant ban) : garder un corps pas cher, renvoyer les cartes chères ; ne pas retourner les cartes cachées avant que l'adversaire ait engagé ses unités. Mauvais contre Rek'Sai ; Akali, Irelia et Kennen difficiles (rapport du 2026-12-02).
- Source : https://riftbound.gg/vex-gloomist-guide/ ; https://www.shonentcg.com/blog/riftbound-vex-deck-guide

**Listes** (utilisée par la table) · axe tenant · style controle
- **Mulligan, à garder** : Steel Paws, Bedeviling Stranger, Tornado Warrior, Vex, Apathetic
- **Cartes clés** : Vex, Apathetic, Astral Heron, Evelynn, Entrancing, Tornado Warrior
- **Plan** : 75 listes (6,4 %, 57,3 % de victoires). Tenue : poser tôt une ancre sur un battlefield (Steel Paws, Bedeviling Stranger, Vex, Apathetic qui étourdit chaque unité jouée en face), garder des runes pour les réponses cachées ou en réaction (Defy, Switcheroo, Back Off, Gust, Star-Crossed) ; Astral Heron et Baron Nashor en fin de partie. Guide riftbound.gg « Post-Ban Update » (résumé de recherche, page non lue) : défendre avec peu de runes ; mauvais contre Rek'Sai.

## Vi, Piltover Enforcer
- Source : [mobalytics.gg](https://mobalytics.gg/riftbound/decks/vi-piltover-enforcer-sydney-regional-qualifier-best-of-sirieous) (maj date inconnue) ; confiance : résumés de recherche et listes, pas de guide lisible.
- Deck par défaut : `vi_sirieous_rq-sydney_79th` ; champion Vi, Destructive ; courbe 2:17, 3:7, 4:15.
- Plan codé : axe C, style aggro ; garde : Honest Broker, Unsung Hero, Long Sword ; clés : Vi, Destructive.
- Résumé : Pas de guide lisible. Fury / Order agressif : conquérir vite ; la légende prépare une unité quand on tue une unité avec 3 dégâts de trop.

## Viktor, Herald of the Arcane
- Source : [riftbound.gg](https://riftbound.gg/viktor-herald-of-the-arcane-guide/) (maj 2026-07-04) ; confiance : guide lu en entier.
- Deck par défaut : `viktor_rednaxell_rq-utrecht_2nd` ; champion Viktor, Leader ; courbe 1:5, 2:18, 3:9, 5:5, 7+:2.
- Plan codé : axe C, style midrange ; garde : Carrion Dredger, Honest Broker, Xin Zhao, Vigilant ; clés : Viktor, Leader, Xin Zhao, Vigilant.
- Résumé : Hors tempo, jetons : le jeton de la légende conquiert les battlefields vides (pas de showdown), removal pour prendre l'avance, unités qui entrent prêtes pour finir.

## Volibear, Relentless Storm
- Source : [riftbound.gg](https://riftbound.gg/volibear-relentless-storm-guide/) (maj 2026-03-19) ; confiance : guide lu en entier.
- Deck par défaut : `volibear_ctcg-villionaire_rq-utrecht_14th` ; champion Volibear, Furious ; courbe 1:4, 2:8, 4:3, 5:3, 6:5, 7+:16.
- Plan codé : axe T, style ramp ; garde : Mobilize, Catalyst of Aeons, Dazzling Aurora ; clés : Elder Dragon, Kadregrin the Infernal, Gentle Gemdragon, Dazzling Aurora.
- Résumé : Ramp : unités de 5 might et plus (rune en plus avec la légende), garder le score adverse bas tôt, removal seulement si besoin, puis les grosses menaces.

## Yasuo, Unforgiven
- Source : [riftbound.gg](https://riftbound.gg/yasuo-unforgiven-guide/) (maj 2026-04-21) ; confiance : guide lu en entier.
- Deck par défaut : `yasuo_kiiro_rq-vancouver_148th` ; champion Yasuo, Remorseful ; courbe 1:10, 2:16, 3:6, 4:7.
- Plan codé : axe C, style tempo ; garde : Scuttle Crab, Stellacorn Herder, Treasure Hunter ; clés : Stellacorn Herder, Kha'Zix, Mutating Horror, Yasuo, Remorseful.
- Résumé : Déplacer des unités pour marquer chaque tour, protéger celles qui grandissent en bougeant ; la légende traite une unité comme prête (conquérir ou rentrer en base).

## Zed, Master of Shadows
- Source : [riftbound.cardsrealm.com](https://riftbound.cardsrealm.com/en-us/articles/riftbound-review-zeds-kit) (maj avant Vendetta) ; confiance : résumés de recherche et listes, pas de guide lisible.
- Deck par défaut : `zed_ghosterdriver_rq-barcelona_164th` ; champion Zed, Without a Sound ; courbe 0:2, 1:1, 2:13, 3:15, 4:5, 6:3.
- Plan codé : axe C, style tempo ; garde : Traveling Merchant, Death Mark, Noxus Hopeful ; clés : Zed, Without a Sound, Kharox.
- Résumé : Pas de guide de tournoi. Revue d'avant la sortie : jetons Shadow Clone (Death Mark) renforcés en bannissant des unités de la défausse ; Fury / Chaos.

## Evelynn, Agony's Embrace
**Guide** (lu le 2026-12-06, guide du 2026-12-04) · axe tenant · style midrange
- **Mulligan, à garder** : Vex, Apathetic, Gutter Guardian, Pyke, Returned, Evelynn, Entrancing, Bedeviling Stranger
- **Cartes clés** : Vex, Apathetic, Rengar, Trophy Hunter, Pyke, Returned, Gutter Guardian
- **Plan** : Guide de Den (après ban) : rythme rapide, conquérir un battlefield tôt et forcer l'adversaire à prendre de gros risques pour le reprendre (il faut un battlefield pour cacher des cartes). Vex, Apathetic est la carte la plus importante : la protéger avec les cartes cachées et la garder sur un battlefield. Rengar, Trophy Hunter reprend un battlefield même plateau vide. Deux cartes par tour : il faut piocher (légende quand une carte cachée est retournée, The Good Stuff, Ezreal, Prodigy) et garder ses runes (Gutter Guardian et Pyke, Returned rendent la rune de la carte cachée). Très mauvais contre Kai'Sa (4-14), difficile contre Vex, Rengar, Master Yi ; bon contre Diana, LeBlanc, Nasus.
- Source : https://riftbound.gg/evelynn-agonys-embrace-guide/

**Listes** (utilisée par la table) · axe tenant · style midrange
- **Mulligan, à garder** : Evelynn, Entrancing, Gutter Guardian, Pyke, Returned, Reckless Innovator
- **Cartes clés** : Vex, Apathetic, Pyke, Returned, Rengar, Trophy Hunter, K'Sante, Courageous
- **Plan** : 73 listes (6,2 %, 50,3 %), vainqueur de Manille. Body / Chaos : cartes cachées jouées face cachée puis retournées (la légende pioche à chaque fois), Vex, Apathetic ou K'Sante tenus sur un battlefield et protégés par Edge of Night, Switcheroo ; Rampage, Punch First, Hold 'Em et Rengar gagnent les showdowns. Guide riftbound.gg « Post-Ban Update » (résumé de recherche, page non lue).

## Mordekaiser, Iron Revenant
- **Axe** : conquérant · **style** : midrange · **confiance** : listes de tournoi (2026-12-06)
- **Mulligan, à garder** : Carrion Dredger, Trifarian Captain, Honest Broker, Long Sword
- **Cartes clés** : Kai'Sa, Survivor, Mordekaiser, Dominating, Mordekaiser, Twice Slain, Shen, Kinkou
- **Plan** : 43 listes (3,7 %, 48,3 %). Fury / Order : petites unités qui meurent et nourrissent la légende (bannir de la défausse = 1 rune pour une unité ou un équipement), Realm of Death et Falling Star comme removal, Kai'Sa, Survivor pour piocher ; Mordekaiser, Dominating (9) ou Twice Slain en fin de partie.
- Source : https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)

## Orianna, Lady of Clockwork
**Guide** (lu le 2026-12-06, guide du 2026-11-28) · axe conquérant · style midrange
- **Mulligan, à garder** : Orianna, Exquisite, Pit Crew, Patched Porobot, Cloth Armor, Brutalizer
- **Cartes clés** : Pit Crew, Orianna, Exquisite, Brutalizer, Blossoming Dreamroot
- **Plan** : Guide de Den (après ban) : comme Ornn, autour de Pit Crew et d'équipements pas chers, mais plus lentement (la légende ne protège pas les runes) : ne pas tout engager tôt. Pit Crew est la carte clé, à tuer vite sinon Orianna marque deux points par tour ; Orianna, Exquisite est le premier tour quand on joue second ; Patched Porobot pioche presque toujours. Brutalizer est l'équipement crucial (la légende crée de nouvelles unités) ; Sterak's Gage et Cloth Armor se jouent en réaction ; Sprite Fountain et Blossoming Dreamroot pour piocher et marquer ; Charm va bien avec Blossoming Dreamroot. Bonne contre les decks réactifs et lents ; 45 % de victoires depuis le ban.
- Source : https://riftbound.gg/orianna-lady-of-clockwork-guide/ ; https://www.shonentcg.com/blog/riftbound-orianna-deck-guide

**Listes** (utilisée par la table) · axe tenant · style controle
- **Mulligan, à garder** : Cloth Armor, Patched Porobot, Pit Crew, Orianna, Exquisite, Mask of Foresight
- **Cartes clés** : Orianna, Exquisite, Pit Crew, The Ball, Blossoming Dreamroot
- **Plan** : 43 listes (3,7 %, 44,6 % : sous la moyenne). Calm / Mind, équipements : la légende change un équipement en unité ; Orianna, Exquisite ne frappe qu'avec un équipement à côté ; Pit Crew se redresse à chaque équipement ; Mask of Foresight, Brutalizer, Sterak's Gage pour tenir seul ; Defy, Discipline, Charm.

## Riven, The Exile
**Guide** (lu le 2026-12-06, guide du 2026-11-30) · axe tenant · style tempo
- **Mulligan, à garder** : Reckless Innovator, Bedeviling Stranger, Tideturner, Scuttle Crab, Traveling Merchant
- **Cartes clés** : Vex, Apathetic, Astral Heron, Reckless Innovator, Blitzcrank, Impassive, Riven, Deserter
- **Plan** : Guide de Den (après ban) : jouer prudemment, garder ses unités en base (la légende ramène en base une unité jouée sur un battlefield ; Reckless Innovator est récompensé quand il bouge) et contrôler les premiers showdowns, jusqu'à 7 runes. Ensuite Astral Heron : passer à la tenue avec une carte cachée (Switcheroo, Tideturner, Bedeviling Stranger) et Blitzcrank, Impassive ; ou Blade of the Exile pour aller prendre l'autre battlefield. Vex, Apathetic au coût 4 : la ramener en base puis la reposer quand on a les runes pour la protéger. Shonentcg (avant ban) : garder une unité à 2, prendre un battlefield d'abord, garder Defy quand on est devant. Mal partie contre Evelynn, Rengar, Diana, Kai'Sa ; égale contre Vex.
- Source : https://riftbound.gg/riven-the-exile-guide/ ; https://www.shonentcg.com/blog/riftbound-riven-deck-guide

**Listes** (utilisée par la table) · axe tenant · style tempo
- **Mulligan, à garder** : Reckless Innovator, Bedeviling Stranger, Scuttle Crab, Traveling Merchant, Tideturner
- **Cartes clés** : Riven, Deserter, Vex, Apathetic, Astral Heron, Blade of the Exile
- **Plan** : 39 listes (3,3 %, 52,5 %). Calm / Chaos : tenir un battlefield puis y jouer des unités qui arrivent prêtes (légende) ; Blade of the Exile, Riven, Deserter (redresse une unité) ; Vex, Apathetic, Astral Heron et Baron Nashor en fin ; Defy, Gust, Switcheroo, Rebuke. A perdu Riven, Broken Blade (bannie).
