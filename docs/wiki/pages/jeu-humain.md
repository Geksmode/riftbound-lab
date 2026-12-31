---
titre: Jeu humain (replays Rift Atlas)
resume: ce que font les joueurs dans 50 replays publics de Rift Atlas, mesuré tour par tour, et les écarts avec l'IA de la table (niveau 8)
maj: 2026-12-01
sources: play.riftatlas.com/replays/public/<ID> (liste en bas), riftbound/replays/riftatlas/extract.js
---
**Demande (2026-11-29)** : sortir des replays comment jouent les humains, puis le mettre dans l'IA générale.
## Données
- 50 replays publics (onglet « Public replays » du simulateur, les 50 premiers affichés), 32 légendes, parties du
  2026-10-27 au 2026-11-29. Lus par le bouton officiel « Download replay JSON », extraits par `extract.js`.
- 646 tours de joueur. Chiffres : moyenne ± erreur type (n). Sous 2 erreurs types : « on ne sait pas ».
- Parties de l'utilisateur **non** lisibles : « Replay expired » (2026-11-23) ou pas de replay (septembre).
- `riftbound/replays/riftatlas/humains_50.json` : la sortie d'`extract.js` pour les 50 parties (journal lisible et
  mesures par tour, joueurs nommés A et B). Fichiers bruts (≈ 600 Ko par partie) : un seul gardé, hors Git
  (`raw/DVPPW78KYGET.json`). Pour en relire : replay ouvert, compte connecté, bouton de téléchargement, puis `extract.js`.

## Limites (à lire avant de citer un chiffre)
- Niveau des joueurs inconnu ; replays choisis par leurs auteurs (les plus vus en tête), pas un tirage au hasard.
- Simulateur manuel (retours en arrière, score corrigé à la main, oublis) ; la Might n'est pas dans les données.
- « Runes gardées » = runes non épuisées à la fin de son tour ; un joueur qui oublie d'épuiser ses runes gonfle ce chiffre.
- Un champion posé n'est pas compté comme carte jouée. Les decks ne sont pas les mêmes des deux côtés (decks des joueurs contre decks par défaut du dépôt).

## Ce que font les joueurs
1. **Début de partie** : au 1er tour d'un joueur, 3 % avancent sur un battlefield ; au 2e, 69 % (0,88 ± 0,07 unité).
   Première avancée de la partie au tour 3,4 ± 0,1 (tours des deux joueurs comptés ensemble, 50 parties).
2. **Battlefield vide d'abord** : 407 avancées sur un battlefield sans unité adverse, 260 contestées (39 %).
3. **Énergie gardée** : runes non épuisées en fin de tour 0,5 ± 0,1 (1er tour), 1,6 ± 0,2 (3e), 2,5 ± 0,3 (5e),
   3,8 ± 0,5 (7e) ; tout est dépensé dans 69 % des 1ers tours, 22 à 28 % à partir du 4e.
4. **Garder sert à réagir** : après avoir gardé 2 runes ou plus, le joueur joue une carte pendant le tour adverse dans
   28 % ± 3 des cas (210) ; après en avoir gardé moins, 9 % ± 2 (255).
5. **Réactions** : le défenseur joue une carte dans 13 % ± 2 des showdowns (453), l'attaquant dans 10 % ± 1. Sur un tour
   avec une avancée contestée, l'adversaire joue au moins une carte dans 35 % ± 4 des cas (159) ; sinon 6 % ± 1 (487).
6. **Peu de tours vides** : tour sans carte jouée ni avancée = 5 à 12 % des 2e à 6e tours (21 % des 1ers tours).
   Mené de 2 points ou plus : 10 % ± 3 (115) ; en tête de 2 ou plus : 17 % ± 5 (66) ; écart : on ne sait pas.
7. **En tête, on garde plus** (à partir du 3e tour) : runes gardées 4,0 ± 0,4 en tête contre 2,2 ± 0,2 mené ; unités
   prêtes laissées à la base 0,68 ± 0,19 contre 0,17 ± 0,04. Avancées contestées 0,39 ± 0,18 contre 0,69 ± 0,09 : on ne sait pas.
8. **Tenir** : à la fin des 3e à 6e tours, 62 à 76 % des joueurs ont une unité sur un battlefield. Points : 359 par
   conquête, 154 en tenant au début du tour (30 %).
9. **Ordre dans le tour** : avancer avant de jouer sa première carte, 49 % ± 3 des tours où les deux arrivent (320).
10. **Mulligan** (100) : 39 gardent tout, 22 changent 1 carte, 39 en changent 2.
11. **Divers** : 1,16 carte cachée par partie ; 12,9 ± 0,5 tours par partie ; fins : 19 à 8 points, 18 abandons, 13 sans
    vainqueur lisible ; le premier joueur gagne 22 parties sur 38 (58 % ± 8 : on ne sait pas).

## Humains contre IA (2026-11-29, même script pour les deux)
IA : niveau 8 de la table des deux côtés, decks par défaut tirés au hasard (`mesures 100 920000 niv8`), 99 parties
(une écartée, voir « Boucle »), 969 tours à partir du 3e. Écart en erreurs types (σ) entre parenthèses.
- **Runes gardées en fin de tour, trop peu chez l'IA** : 2e tour 0,43 ± 0,06 contre 0,83 ± 0,11 (3,2 σ) ; 3e 0,70 ± 0,08
  contre 1,63 ± 0,16 (5,2 σ) ; 4e 0,94 ± 0,11 contre 2,10 ± 0,19 (5,2 σ) ; 5e 1,81 ± 0,17 contre 2,48 ± 0,28 (2,0 σ) ;
  6e : pas d'écart. L'IA dépense tout dans 41 % ± 2 des tours 3+, les humains 25 % ± 2 (6,4 σ).
- **Moins d'avancées sans adversaire en face** : 0,43 ± 0,02 unité par tour contre 0,74 ± 0,04 (6,2 σ) ; part des
  avancées contestées 54 % ± 1 contre 39 % ± 2. « Sans adversaire » mêle battlefield vide et renfort d'un battlefield
  déjà tenu : les deux ne sont pas séparés.
- **L'IA tient plus** : points de tenue 0,47 ± 0,02 par tour contre 0,35 ± 0,02 (4,2 σ).
- **Réactions** : pendant un tour avec avancée contestée, l'adversaire joue une carte dans 24 % ± 2 des cas (IA) contre
  35 % ± 4 (2,6 σ) ; mais après avoir gardé 2 runes ou plus, IA et humains réagissent autant (28 % ± 2 et 28 % ± 3).
  L'IA réagit donc moins parce qu'elle garde moins, pas parce qu'elle réagit mal.
- **En tête de 2 points ou plus, tour vide** : 31 % ± 4 (IA) contre 17 % ± 5 (2,3 σ).
- **Pas d'écart au-delà de 2 σ** : 1er tour, part des joueurs qui avancent au 2e tour (69 % des deux côtés), tours
  vides en général, unités prêtes laissées à la base, longueur des parties, avantage du premier joueur. **Non comparé** : mulligan (l'outil ne l'enregistre pas pour cette IA), cartes cachées (dépend des decks).

**Essai du poids `open`** (bonus de fin de tour par sort [Action] / [Reaction] payable avec les runes prêtes ; 1 par
défaut), mêmes graines 920000-920099, donc simple coup d'œil : runes gardées au 3e tour 0,70 (défaut), 0,82 (`open=3`),
1,09 ± 0,11 (`open=6`) ; au 4e 0,94, 0,86, 1,30 ± 0,13. `open=12` : 2e tour 1,08 ± 0,10, 3e 1,40 ± 0,13, 4e 1,87 ± 0,16, 5e
2,15 ± 0,18, tous à moins de 2 σ des humains ; mais tours vides 16 % ± 1 (humains 11 % ± 1, 2,7 σ) ; réactions du
défenseur en showdown 1,62 ± 0,15 par partie (niv8 1,06 ± 0,11, humains 1,64 ± 0,22 ; `reactions.js`). **Rejeté** par le test séquentiel « ne fait pas perdre » (`sprt`, H0 48,5 %,
H1 50 %) : 44,8 % ± 1,4 contre niv8 sur 320 paires (graines 930000-930319). Garder autant de runes que les humains fait perdre l'IA.

**Boucle** : graine 920045 (Vi contre Ziggs, niv8), tour 9 : l'IA envoie 658 fois Jhin, Murderous Artist de la base sur
Packed Amphitheater. Combo légal d'énergie (Jhin ajoute 1 énergie et 1 rune en se déplaçant, Fiora, Worthy le redresse
pour cette rune) : l'IA accumulait l'énergie flottante sans la dépenser. **Corrigé** (`rust/src/ai/`, `no_repeat`) : un coup
déjà joué ce tour depuis le même état, à l'énergie flottante près, est retiré quand la main ne peut plus la dépenser.
Même graine après correction : 9 attaques, deux cartes de plus jouées ; empreinte de l'IA inchangée ; test `tests/boucle.rs`.

## Suite
Décisions d'attaque et de placement (2026-12-01) : [attaques-humaines.md](attaques-humaines.md). Rien n'est changé dans l'IA. Décision de l'utilisateur attendue : quel écart corriger, et si un réglage tiré de replays
humains (et non d'erreurs marquées sur la table) peut être gardé par la règle 10 de `CLAUDE.md`.
Refaire la mesure : `cd riftbound/engine && ../../rust/target/release/mesures <n> <graine0> <version> <dossier>`, puis
`node riftbound/replays/riftatlas/mesures.js compare riftbound/replays/riftatlas/humains_50.json <dossier>`.
## Replays lus
Les 50 identifiants sont dans `humains_50.json` (champ `id`) ; adresse : `play.riftatlas.com/replays/public/<id>`.
