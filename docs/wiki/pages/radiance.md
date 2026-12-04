---
titre: Extension Radiance (RAD)
resume: les 167 cartes de Radiance dans la base et le moteur, les nouveaux mots-clés, les corrections de la source, ce qui manque
maj: 2026-10-30
sources: rust/src/cardsets/radiance.rs, riftbound/cards/corrections_rad.py, riftbound/rules/source/core_rules_2026-10-09.txt, riftbound/engine/cardsets/NEEDS_radiance.md
---
**Ajoutée le 2026-10-19** (demande de l'utilisateur : « toutes les cartes de Radiance et leur effet »). Sortie de
l'extension : 2026-10-23.

**Base de cartes**
- Source : `api.rifthunt.com/bulk/cards` (riftcodex, relevé du 2026-10-15), set `RAD` ajouté à `cards/build_cards.py`.
  167 cartes uniques : 84 unités, 38 sorts, 26 équipements, 10 champs de bataille, 9 légendes (+ runes, déjà là).
- La source est fausse pour beaucoup de cartes (pré-sortie) : **108 cartes corrigées** d'après les images officielles
  (couleur du cadre, bandeau des tags) dans `cards/corrections_rad.py` : domaines (ex. Amateur Demolitionist est
  Fury, pas Chaos ; Supernova est Mind), tags de région, tag interne « Device » retiré (imprimé nulle part), Ziggs,
  Explosive est un champion, nom « Neeko, Blending In » (« Bleeding In » dans la source), coût de Runeblade Anvil
  ([2][Fury], pas Chaos), Nazuman Ntofo et Protector's Shield sont des Equipment. Coûts et Might : conformes.
- Bonus de Might et texte d'effet des Equipment lus sur les images : Nazuman Ntofo +0 et [Shield 2], Protector's
  Shield +1 et [Tank], Blade of the Exile +3 et [Ganking].
- Images de la table : planches `train/atlas/a16.jpg` à `a18.jpg` (167 vignettes, `atlas/index.json`).

**Règles** : Core Rules du 2026-10-09 enregistrées (`rules/source/core_rules_2026-10-09.txt`). Le moteur reste écrit
d'après celles du 2026-07-16 ; seules les règles nouvelles utiles à Radiance sont branchées :
- [Deploy] (830) : équipement joué seulement sur un champ de bataille (n'importe lequel), pas rappelé au cleanup,
  détruit quand un adversaire y tient ; peut être déplacé.
  Affichage (2026-10-19) : l'instantané `replay.snap` met ces équipements dans `bfs[i].g` (`u`, `n`, `c`, `x`) au
  lieu de la base ; la table (`train/src.html`, `bfHTML`) et le lecteur de replays les dessinent sur leur battlefield,
  du côté de leur contrôleur, après les unités (touchables comme cibles). Avant, ils apparaissaient dans la base.
- [Disarm X] (831) : déclencheur d'attaque, -X sur une unité ennemie ici ; valeurs additionnées.
- [Show Off] (832) : montrer une carte de la main ou un objet allié en jouant ; l'information est prise au moment
  où on la montre (832.1.d.1).
  Table (corrigé le 2026-10-30, demande de l'utilisateur « les cartes à effet Show Off ne s'appliquent pas ») : le
  moteur proposait bien une option par objet montrable et « sans Show Off », mais elles avaient le même libellé et la
  page (`src.html`, `uniq`) n'en gardait qu'une : le joueur ne choisissait jamais. Maintenant `train._info` envoie
  `show` / `showN` / `showW`, le libellé dit « Show Off : X » (`replay.describe`, aussi dans le journal). La table
  ouvre une bulle (`src.html`, `showHTML`) avec l'**image** de chaque carte montrable (« main » ou « en jeu » dessous)
  et un bouton « Sans Show Off » : par « Jouer → zone : Show Off… » dans le menu de la carte, par le glisser, ou après
  la cible pour un sort ciblé (demande du même jour : des images plutôt que du texte). `train._expand` garde toutes les cibles pour chaque objet montré.
  Tests `cardsets/test_show_off_table.py` (0/4 avant, 4/4 après) ; vérifié par robot (toucher simulé, 393 px) :
  `train/verif_showoff.mjs` (Incorrigible Construct avec et sans Show Off, Primordial Roar). Pas essayé sur un vrai
  téléphone.
- Jeton Bomb (187.12) ; « devient épuisé » (évènement `exhausted`, une action = un évènement) ; « unit gear »
  (Orianna, Lady of Clockwork) ; jouer une carte depuis l'exil jusqu'à la prochaine Ending Phase.
- Les autres changements des règles 2026-10-09 (cleanup, Contested, « once each turn »…) ne sont **pas** audités
  dans le moteur.

**Modélisation** : 166 cartes sur 167 dans `cards::IMPL` (`rust/src/cardsets/radiance.rs`). Choix de lecture :
- Forbidden Technique : « Banish this » est une instruction du sort, il est banni à chaque résolution.
- « The next unit you play » (Ekko, Boy Who Shattered Time ; Last Caress ; Firelights' Hideout) : les jetons ne
  comptent pas (ce ne sont pas des cartes jouées de la main).
- Seraphine, Inspiring : « trois unités épuisées en même temps » = par la même action (un déplacement, un coût).
- Mechanical Bandit : à égalité de coût le plus bas, on pioche.
- Runeblade Anvil (et Akali, Brash) : la carte bannie se joue en payant son coût jusqu'à **ta** prochaine Ending
  Phase, même si l'enclume quitte le plateau au tour adverse ; deux enclumes = deux permissions séparées (427.3.a) ;
  deck vide = rien de banni. Sur la table : pile « Bann. » (Banishment publique, 108.6.e) et carte BANNIE au bout de
  la main (2026-10-21, robot `train/verif_banish.mjs`).

**Neeko, Blending In** (modélisée le 2026-12-04 ; Core Rules du 2026-10-09) :
- Deck : avec Neeko dans le deck (ou le sideboard), 3 légendes en plus de la légende de départ, toutes de noms
  différents (103.1), enregistrées avec la liste (`extra_legends`, section « Légendes de Neeko » à l'export). Éditeur :
  3 listes à choisir sous la légende ; sans les 3, le deck est refusé. Neeko est Neutral (« Colorless ») : elle va dans
  n'importe quel deck (103.2.b.5) et son Power se paie avec n'importe quelle rune (bug corrigé : le moteur exigeait une
  rune « Colorless », introuvable, et Neeko n'était presque jamais jouable).
- Jouée : elle choisit une des 3 légendes du deck de son **propriétaire** qui n'est pas déjà dans la Legend Zone de son
  contrôleur, et l'ajoute à la Legend Zone de ce **contrôleur**, prête, non Champion (107.4.d.1). Quand cette Neeko
  quitte le plateau, la légende va en Banishment (107.4.d.2) ; une nouvelle Neeko peut la ré-ajouter (nouvel objet).
- Chaque légende ajoutée a toutes ses capacités : « [E] » incline **cette** légende, ses déclenchements partent, elle
  est redressée à l'Awaken. « your legend » (non ciblé) : avec plusieurs légendes, on choisit à la résolution (355.10.g) ;
  « a friendly legend » (ciblé, Royal Entourage...) : toutes sont des cibles.
- Code : `Player.extra_legends`, `Game.cur_leg` (« me » d'une légende = celle qui agit), `pick_your_legend`.

**Vérifié** (2026-12-04, Neeko) : `rust/tests/neeko.rs` (400 parties aléatoires, Neeko dans les deux decks : 2149 ajouts, 1040 retraits, 716 activations, 991 déclenchements ; invariants ci-dessus, même graine = même partie) ; fuzz 300 parties : 0 exception ; golden inchangé. Robot `train/verif_neeko.mjs` (souris et toucher simulé, 1400 et 393 px ; pas essayé sur un vrai téléphone) : éditeur, export/import, Neeko jouée contre l'IA, légende NEEKO affichée, son [E] touchable, partie finie. Retrait de la légende vu dans le moteur seulement, pas sur la table. L'IA n'a pas de plan pour choisir la légende.

**Vérifié** (2026-10-19) : `cardsets/test_radiance.py` 181/181 sur le moteur Python (tests de scénario supprimés à la bascule du 2026-11-24, **non portés en Rust** ; le moteur Rust est vérifié par le différentiel et `rust/tests/golden.rs`) (au moins un test par carte, plus les mots-clés) ;
`fuzz_cards 300 --module radiance` : 0 exception (144 cartes jouées au moins une fois). Robot `train/verif_deploy.mjs` (vérifié par robot, glisser à la souris et toucher simulé ;
pas essayé sur un vrai téléphone) : Pillaged Armory glissé sur un battlefield, affiché là, partie jouée jusqu'au bout.
Pas de partie jouée à la main avec les autres cartes ; l'IA n'a pas de plan pour les nouvelles légendes.
