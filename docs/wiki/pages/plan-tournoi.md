---
titre: Plan : IA d'entraînement pour le tournoi (Akali)
resume: rendre l'IA de la table assez humaine pour servir de seul adversaire avant le Showdown de Châteauroux ; décisions, étapes, critères d'arrêt, calendrier
maj: 2026-12-21
sources: pages/jeu-humain.md, pages/vod-humains.md, pages/match.md, docs/vault/Méta après ban (décembre 2026).md, riftbound/replays/riftatlas/raw (hors Git)
---
**Demande (2026-12-21)** : l'utilisateur ne peut faire ni Nexus Night, ni Skirmish, ni parties sur Rift Atlas : l'IA est son seul adversaire, et vise « best of Akali ». Confirmé par l'utilisateur :
être le mieux classé des joueurs Akali au Showdown de Châteauroux, les 16-17 janvier 2027 (date issue d'une recherche web). **Statut : plan validé le 2026-12-21 (mini-Maia compris), étape 1 en
cours.**
## Décisions de l'utilisateur
- Deck : liste **lovestorm** (6e sur 512 à Manille, 9-2-1), `riftbound/decks/raw/akali_lovestorm_manila-showdown_6th.txt`.
- Rythme : 10 BO3 ou plus par semaine contre l'IA.
- Sources pour corriger l'IA : **replays publics** d'autres joueurs et **erreurs marquées** par l'utilisateur (`banc_humain`, règle 10). Pas de nouvelles vidéos.
- Adversaires : Vex, Evelynn, Nasus, Rengar, Kai'Sa, LeBlanc, Diana, Mordekaiser.
- Réussite : accord avec les humains, et erreurs marquées par partie. Le taux de victoire IA contre IA vérifie seulement que l'IA ne régresse pas.
- Test « garder ses runes » (`open=12` + `react_utile`) abandonné ; test `renfort=4` à finir.
## Point de départ
- 77 replays et 48 parties en vidéo déjà exploités : aucun gain de force démontré (voir les pages en source).
- La force de l'IA contre un humain n'a jamais été mesurée. L'IA ne sideboarde pas.
- 60 replays sur 76 montrent les deux mains, les decks et les runes ; les 16 autres cachent les deux mains au moins une partie du temps. En tout, **951 débuts de tour**.
- **Compatibilité avec le bac à sable** (compté le 2026-12-21 par script, **pas encore chargé dans le moteur**) : 97 positions (10 %) n'ont aucun des obstacles contrôlés (unité épuisée, carte cachée,
  équipement attaché, jeton, marqueur, carte inconnue). En ajoutant ces éléments au bac à sable : 755 au plus (79 %). Non contrôlés : cartes modélisées ou non, zone du champion, état de la légende,
  défausse, numéro du tour.
## Étapes
### 1. Deck et plan Akali
- Lovestorm est déjà le deck Akali par défaut, mais la table lui applique encore le plan « Gorica », et « Hook tempo » à LeBlanc : deux plans d'avant ban, quelle que soit la liste
  (`plans_legendes::plan_mesure`). « Conseil » n'est plus concerné : le niveau 10 (2026-12-29) n'utilise aucun plan. Brancher pour ces deux légendes la fiche des guides d'après ban, avec le test de
  liste déjà écrit dans `plans_legendes::plan_for` (pas `LEG_LISTES`, qui date d'avant ban).
- **Gain déjà démontré mais absent de la table** : sans simulation (`niv8@h=0`), le niveau 8 bat l'actuel, 54,4 % ± 1,5 (sprt sur graines neuves, qui surestime un peu), et joue 2,8 fois plus vite. Il
  n'avait été mis que sur les niveaux 9 et 10, supprimés depuis. Le remesurer sur le moteur actuel à taille fixe, puis décision de l'utilisateur.
- Fini quand : un BO3 Akali lovestorm contre LeBlanc est joué de bout en bout dans le navigateur, conseil compris.
**Avancement (2026-12-21)**, branche `claude/prepa-tournoi` :
- Codé, **pas encore branché dans la table** : `plans_legendes::plan_table` (« @plan=leg2 »), réglage `vod_cles` (unités clés d'après ban pour les règles VOD), mode `vs:<légende>` d'`exp_search` et de
  `sprt`.
- **Niveau 8 sans simulation remesuré** : `niv8@plan=leg1,h=0` contre `niv8@plan=leg1`, 400 paires `meta` à taille fixe, graines neuves 21000000 : **56,2 % ± 1,4**, 2,6 fois plus rapide. Dans la
  table depuis le 2026-12-21 (décision de l'utilisateur).
- **Abandon de l'IA** (premier BO3 de l'utilisateur, 2-0 contre Jayce) : 3 tours vides, car toutes les suites perdantes avaient la même note. Réglage `lutte` (`SearchAgent::value`, test
  `rust/tests/lutte.rs`), éteint par défaut ; sur ces 3 tours, l'IA joue maintenant des cartes.
- **Fait la nuit du 2026-12-22** : simulation complète + `lutte` écartée, niveau 8 contre 7 mesuré, règles des pros et `lutte` adoptées :
  [nuit du 22 décembre](nuit-2026-12-22.md).
### 2. Sideboard de l'IA
- Pour les 8 decks : échanges à faire contre Akali, tirés des guides et des listes déjà dans le dépôt. L'IA n'utilise que ce qu'elle a vu en manche 1.
- Fini quand : les 8 decks sideboardent légalement en manches 2 et 3 (robot), et que l'IA avec sideboard ne perd pas plus que sans contre Akali. Le mode `vs:` existe, il reste à lui donner des listes
  sideboardées.
### 3. Mesurer l'accord avec les humains
- Étendre le bac à sable aux éléments manquants, puis poser l'IA (niveau 8) au début de chaque tour humain.
- Comparer les **choix du joueur actif**, pas l'ordre des clics : cartes jouées, destination des unités, runes gardées. Points et battlefields tenus sont donnés à part : ils dépendent aussi des
  réactions de l'adversaire.
- Référence : l'accord de l'IA avec elle-même sur les mêmes positions (elle change de coup dans 42 % des cas au banc).
- **Arrêt** : essai sur 3 replays aux mains visibles ; si moins de 60 % des débuts de tour se chargent, on arrête les étapes 3 et 4 et l'effort passe à l'étape 5.
### 4. Mini-Maia : apprendre les préférences des humains
Demande de l'utilisateur (« que l'IA imite directement les humains, réseau de type Maia peut-être »), version validée :
- À chaque tour humain, le moteur liste les tours possibles et on repère celui que l'humain a choisi. On apprend 20 à 30 préférences générales (attaquer ou renforcer, garder ses runes, poser l'unité
  clé, choix de la cible), valables pour toutes les légendes. Pas de réseau : 755 débuts de tour au plus, il les apprendrait par cœur.
- L'IA garde sa recherche ; les préférences ajoutent un penchant, réglé par un curseur (« plus humain » / « plus fort »).
- Les 76 replays servent à apprendre ; des replays **neufs**, ouverts une fois le modèle figé, servent à juger. Collecte des nouveaux replays publics plusieurs fois par semaine (compte connecté par
  l'utilisateur).
- Gardé si : il prédit mieux le choix humain que l'IA actuelle, de plus de 2 erreurs types, sur les replays neufs **et** deux tests « ne fait pas perdre » (règle 10). Sinon : une à trois corrections à
  la main, `renfort=4` d'abord.
- Vrai réseau de type Maia : après le tournoi, si Rift Atlas fournit un export de parties.
### 5. Entraînement (dès l'étape 1, en parallèle)
- BO3 contre l'IA, niveau 10 par défaut depuis le 2026-12-30 (décision de l'utilisateur ; niveau 8 avant) : [mode Tournoi](match.md) depuis le 2026-12-22 (adversaires tirés selon la méta seule, choix de l'utilisateur), ou en alternant les 8 decks. À partir de janvier, ajouter Lillia, Orianna, Riven et Irelia (les suivants de la méta) si le rythme tient : environ 37 BO3 au total, soit 3 par
  deck.
- Pendant la partie : bouton « Erreur de l'IA » à chaque coup qu'un humain ne ferait pas. Parties et marques arrivent seules avec la [version PC](version-pc.md).
- Chaque semaine : bilan par deck avec intervalle, erreurs marquées par partie, matchups à retravailler.
### 6. Dernière ligne droite
- 7-10 janvier : refaire la méta avec les tournois joués depuis, ajuster les adversaires et 2 ou 3 cartes du deck.
- 11 janvier : deck et sideboard figés. 13 janvier : plus aucun changement de l'IA.
## Calendrier et coût
| Dates | Travail |
|---|---|
| 21-23 décembre | étape 1, version PC (faite le 21), début des BO3 |
| 24-28 décembre | étape 2, puis essai sur 3 replays (étape 3) |
| 29 décembre - 6 janvier | étapes 3 et 4 |
| 7-15 janvier | étape 6, BO3 |

Tests longs : un seul à la fois, la nuit, pour laisser le PC libre pendant les BO3. Chronométré sur 4 paires le 2026-12-21 (6 fils) : 80 s contre Akali, 40 s sans simulation en `meta`. Un test de 600
paires prendrait donc jusqu'à 3 h ; à préciser avec la première vraie mesure.
## Hors périmètre
- Réseau de type Maia avant le tournoi ; nouvelles vidéos ; niveaux 1 à 7 ; toute promesse de « niveau tournoi » : rien ne permet de le mesurer.
