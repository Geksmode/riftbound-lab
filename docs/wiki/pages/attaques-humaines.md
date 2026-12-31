---
titre: Attaques et placement des humains
resume: décisions d'attaque et de placement dans 69 replays humains (renforts, libre ou attaque, unités laissées à la base, cible), comparées à l'IA de niveau 8
maj: 2026-12-01
sources: riftbound/replays/riftatlas/attaques.js ; replays bruts dans riftbound/replays/riftatlas/raw/ (hors Git)
---
Suite de [jeu-humain.md](jeu-humain.md) et de [tenir-runes.md](tenir-runes.md). Demande de l'utilisateur (2026-12-01) :
trouver d'autres règles de jeu humain dans les replays pour affiner l'IA.

## Mesures
69 replays bruts humains (728 tours à partir du 2e, 249 attaques) contre 100 parties du niveau 8 (graines 920000-920099,
1181 tours, 465 attaques). Might = Might **imprimée** (ni bonus ni dégâts) ; connue pour 200 attaques humaines sur 249.
`node riftbound/replays/riftatlas/attaques.js riftbound/cards/cards_unique.csv humains <raw> ia <dossier>`.
Une quinzaine d'écarts ont été regardés d'un coup : ceux entre 2 et 3 σ sont fragiles.
- **Renforts** (arrivée sur un battlefield déjà tenu, sans adversaire) : 0,35 ± 0,03 par tour (humains) contre
  0,22 ± 0,02 (3,6 σ).
- **Un battlefield libre et un tenu par l'adversaire, unité à la base** : « attaque seule » 30 % ± 4 (humains, 138)
  contre 49 % ± 3 (IA, 277) : 3,8 σ ; « rien » 28 % ± 4 contre 13 % ± 2 (3,4 σ) ; « libre seul » 22 % ± 4 contre
  18 % ± 2 et « les deux » 20 % ± 3 contre 19 % ± 2 : pas d'écart.
- **À 6 ou 7 points, unité prête laissée à la base** : 20 % ± 5 (humains, 70) contre 41 % ± 4 (IA, 136) : 3,3 σ.
  En tête de 2 points ou plus : 26 % ± 5 contre 41 % ± 4 (2,3 σ, fragile).
- **Replis** (unité revenue d'un battlefield à la base pendant son tour) : tour avec repli 18 % ± 1 contre 13 % ± 1
  (3,5 σ). Côté humain, un repli peut être un rangement manuel du simulateur.
- **Fin de tour avec un battlefield vide** : 60 % ± 2 contre 53 % ± 1 (3,1 σ). Tour avec attaque : 30 % ± 2 contre
  36 % ± 1 (2,7 σ).
- **Adversaire sur les deux battlefields, une seule attaque** : cible à la Might la plus faible 77 % ± 8 (humains, 30)
  contre 51 % ± 6 (IA, 71) : 2,6 σ, petit effectif.
- **Attaque à une seule unité** : 76 % ± 3 contre 67 % ± 2 (2,5 σ).
- **Pas d'écart au-delà de 2 σ** : part des attaques avec moins de Might que le défenseur (32 % ± 3 contre 27 % ± 2),
  écart moyen de Might (0,36 ± 0,31 contre 0,79 ± 0,14), battlefield libre pris (42 % ± 2 contre 46 % ± 2), issue des
  attaques (pris 71 % ± 3 contre 76 % ± 2).
- `open=12` (mêmes graines) : mêmes écarts que le niveau 8 sauf « attaque seule » 40 % ± 3 (2,0 σ des humains).
- Limites en plus de celles du haut de page : decks différents des deux côtés ; Might imprimée seulement.
Aucune de ces mesures ne dit si jouer ainsi fait gagner : à tester règle par règle (`sprt`).

## Contrôle sur 8 replays neufs (2026-12-01)
8 replays publics parus après la première lecture (30/11 et 1/12 surtout ; 3 autres téléchargés étaient des doublons),
82 tours, 19 attaques. Données neuves : elles n'ont pas servi à trouver les écarts ci-dessus. Contre le même niveau 8.
- **Renforts confirmés** : 0,49 ± 0,09 par tour contre 0,22 ± 0,02 (2,9 σ). Sur les 77 : 0,37 ± 0,03.
- **« Attaque seule » quand un battlefield est libre, même sens** : 0 sur 12 (IA 49 % ± 3), « rien » 42 % ± 15, « libre
  seul » 50 % ± 15. Effectif minuscule. Sur les 77 : attaque seule 28 % ± 4, rien 29 % ± 4, libre seul 24 % ± 3.
- **À 6 ou 7 points, unité laissée à la base : non confirmé** (4 sur 6 côté humains, sens inverse ; effectif trop petit
  pour conclure). Sur les 77 : 24 % ± 5 contre 41 % ± 4 (2,7 σ, était 3,3 σ).
- Cible la plus faible : 4 cas, rien à en tirer. Tour avec attaque : 20 % ± 4 contre 36 % ± 1, même sens qu'avant.


## Réglage `renfort` (2026-12-01, demande de l'utilisateur)
Cause probable de l'écart : poids Texel `on_bf` = -4,6 par unité sur un battlefield ; une seconde unité sur un
battlefield déjà tenu ne rapporte rien à l'évaluation. `renfort=x` (`rust/src/ai/`, `extra_defenders`, désactivé par défaut) :
bonus de fin de tour (recherche du tour entier, comme `open`) de x par unité en plus de la première sur un battlefield
où l'IA a des unités et l'adversaire aucune.
- `renfort=4`, mêmes graines que le niveau 8 (920000-920099, coup d'œil) : renforts 0,37 ± 0,02 par tour (humains
  0,37 ± 0,03, niv8 0,22 ± 0,02) ; à 6-7 points, unité prête laissée à la base 26 % ± 3 (humains 24 % ± 5, niv8 41 % ± 4) ;
  tour avec attaque 32 % ± 1 (humains 29 % ± 2, niv8 36 % ± 1) ; « attaque seule » inchangé 48 % ± 3 (humains 28 % ± 4).
- Victoires : test « ne fait pas perdre » (`RB_SPRT_H0=0.485 RB_SPRT_H1=0.50 sprt 1010000
  "turn@n=6,turn_w=6,react_n=3,ambush=0.5,tie_react=1,renfort=4" niv8 defaut`) : **arrêté sans verdict** à 80 paires,
  50,6 % (LLR +0,59), à la demande de l'utilisateur pour passer au plan d'apprentissage (`ia-apprentissage.md`). Un
  premier lancement avait été tué à 40 paires par un arrêt extérieur.

## « Attaque seule » : d'où vient l'écart (2026-12-01)
Situation « un battlefield libre + un tenu par l'adversaire, unité à la base » découpée (77 replays humains contre niv8,
graines 920000-920099 ; script de travail hors dépôt, dérivé d'`attaques.js`). Taux « attaque seule » :
- Défenseur avec **2 runes prêtes ou plus** au début du tour : humains 25 % ± 6 (61), IA 33 % ± 6 (58) : pas d'écart.
- Défenseur avec **0 ou 1 rune prête** : humains 30 % ± 5 (89), IA 53 % ± 3 (219) : 4 σ. L'IA respecte déjà les runes
  ouvertes ; l'écart est là où le défenseur ne peut pas réagir. Les humains attaquent autant dans les deux cas.
- Autres coupes (humains / IA) : 1 seule unité à la base 33 % ± 5 / 57 % ± 4 ; tours 2 à 4 29 % ± 5 / 56 % ± 4 ; Might
  à la base au plus égale à la défense 21 % ± 5 / 40 % ± 4 ; adversaire à 5 points ou plus 23 % ± 8 / 23 % ± 7.
- Le défenseur a 2 runes prêtes ou plus dans 41 % des cas chez les humains, 21 % chez l'IA.
- Hypothèse écartée : « l'IA simule un adversaire trop peu réactif ». `renfort=4` ne change pas ces taux.
- **Correction de mesure (lecture de 12 cas humains)** : « attaque seule » ne compte pas une prise faite en tuant le
  défenseur par un sort puis en entrant sur le battlefield vidé (Hextech Ray, Falling Star, Star-Crossed : au moins 4
  cas sur 12 classés « rien » ou « libre seul ») ; le simulateur manuel ajoute des artefacts (retours en arrière, unité
  renvoyée en main). `attaques.js` donne maintenant aussi l'**issue en fin de tour** (qui tient quoi, quelle que soit la
  façon). Humains / niv8 : adverse pris seul 23 % ± 3 / 42 % ± 3 ; libre pris seul 29 % ± 4 / 21 % ± 2 ; les deux
  15 % ± 3 / 17 % ± 2 ; aucun 33 % ± 4 / 21 % ± 2. Défenseur à 0-1 rune : adverse pris seul 31 % ± 5 / 45 % ± 3 (2,4 σ) ;
  défenseur à 2+ runes : 11 % ± 4 / 28 % ± 6 (2,4 σ), aucun 44 % ± 6 / 24 % ± 6. En pondérant l'IA par la part humaine de
  défenseurs à 2+ runes (41 %), elle prend le battlefield adverse seul dans ≈ 38 % des cas : l'écart avec les humains
  (23 % ± 3) reste d'environ 4 σ, mais il n'est plus concentré sur les défenseurs sans runes. Cause : inconnue.
