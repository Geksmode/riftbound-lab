---
titre: Tenir ses runes pour réagir
resume: quand les humains gardent des runes pour une réaction et si cela paie (62 replays bruts de Rift Atlas), et ce que l'IA en fait
maj: 2026-12-01
sources: riftbound/replays/riftatlas/tenir.js, reactions.js, reactions_detail.js ; replays bruts dans riftbound/replays/riftatlas/raw/ (hors Git)
---
Suite de [jeu-humain.md](jeu-humain.md). Demande de l'utilisateur (2026-11-29) : garder `open=12` (l'IA garde ses runes
comme les humains) mais « changer l'importance des réactions et le timing », puis chercher dans plus de replays ce qui
rend ce choix favorable.

## Données
Rift Atlas ne liste que 69 replays publics (onglets « Trending » et « New », 50 chacun, sans filtre ni recherche).
Les 69 fichiers bruts sont lus : 866 tours de joueur, 47 parties avec un gagnant lisible. « Réaction » = sort de la
main avec le mot-clé Reaction ou Action. État lu à la fin du tour du joueur.
`node tenir.js raw ../../cards/cards_unique.csv`. Moyenne ± erreur type (n). Une première lecture sur 62 fichiers
donnait des écarts un peu plus grands (3,2 σ, 2,6 σ, 2,7 σ, 2,6 σ) : ils ont baissé avec les 7 fichiers manquants.

## Ce que font les humains
- **Ils gardent plus avec une réaction en main** : 1,79 ± 0,15 rune sans réaction (274), 2,24 ± 0,21 avec une (157),
  2,37 ± 0,15 avec deux ou plus (289) ; écart 0,58 ± 0,21 (2,7 σ). Sans réaction, 38 % ± 3 gardent quand même 2 runes
  ou plus : une partie des runes gardées n'a rien à voir avec les réactions.
- **Ils gardent plus quand l'adversaire peut attaquer** : réaction payable gardée dans 61 % ± 4 des tours si l'adversaire
  a 2 unités ou plus pour attaquer (191), 50 % ± 3 sinon (255) : 2,2 σ. Tient un battlefield : 58 % ± 3 contre 48 % ± 4
  (2,0 σ, limite). En tête de 2 points ou plus : 64 % ± 4 contre 50 % ± 3 à score serré (2,8 σ).
- **Cela paie quand le battlefield tenu est attaqué** : perdu dans 74 % ± 5 des cas avec une réaction payable gardée
  (77), 88 % ± 3 sans (142) : 2,4 σ. L'adversaire n'attaque pas moins pour autant (53 % ± 4 contre 49 % ± 3).
- **Gagnants et perdants** (tours 2 à 6) : autant de runes gardées (1,75 ± 0,13 contre 1,78 ± 0,15), mais les gagnants
  gardent plus souvent une réaction **payable** (38 % ± 3 contre 28 % ± 3 : 2,4 σ). Corrélation, pas preuve de cause.
- **Contrôle sur 8 replays neufs (2026-12-01, 98 tours)** : « garde plus avec une réaction en main » et « battlefield
  attaqué moins souvent perdu avec une réaction payable » (4 sur 8 contre 7 sur 8) vont dans le même sens. **Gagnants
  et perdants : inversé** (réaction payable gardée 24 % ± 9 chez les gagnants, 67 % ± 10 chez les perdants). Sur les
  77 parties : 37 % ± 3 contre 32 % ± 3 (1,2 σ) : **on ne sait pas**, ce résultat ne tient plus.
## Limites
Replays choisis par leurs auteurs, niveau inconnu, simulateur manuel. « Perdu » = un battlefield tenu n'a plus d'unité
du joueur à la fin du tour adverse, quelle qu'en soit la cause. La Might n'est pas utilisée ici.

## Côté IA (graines d'essai 920000-920099, niveau 8)
- `open=12` : runes gardées et réactions du défenseur au niveau humain (1,62 ± 0,15 par partie, humains 1,64 ± 0,22),
  mais **rejeté** par `sprt` (44,8 % ± 1,4, 320 paires). Avec `react_n=6` et `spell_pre=1` : 46,8 % sur 520 paires,
  arrêté avant verdict.
- Réactions lues une par une (`reactions_detail.js`) : sur 78 réactions de plus qu'au niveau 8, 31 sauvent le
  battlefield, 31 ne suffisent pas, 18 tombent hors showdown.
- Réglage `react_utile` (`rust/src/ai/`, `useful_reactions`, désactivé par défaut) : pas de sort de combat hors showdown (sauf
  s'il fait piocher et qu'on n'a « pas de play », règle de l'utilisateur), ni si le combat reste perdu en Might, ni
  sans unité à soi sur le battlefield. Avec lui : 104 réactions sauvent, 55 ne suffisent pas. Victoires : test en cours.

- Règle 4 de `react_utile` (demande de l'utilisateur : plus de « sorts jetés dans le vent ») : showdown à un battlefield
  où l'IA n'a aucune unité, chaîne vide : un sort n'est gardé que s'il empêche la conquête (`denies_conquest`). Mesure
  **partielle**, 54 parties, arrêtée par l'extinction du PC : réactions sans unité à défendre 20 % ± 4 (40 % ± 4 avant),
  61 % ± 5 sauvent, 29 % ± 5 ne suffisent pas, runes gardées 1,39 ± 0,17 (3e tour) et 2,15 ± 0,22 (4e).
- `open_ctx=2` (bonus seulement si l'IA tient un battlefield et que l'adversaire a 2 unités ou plus ailleurs) : coupe
  trop, runes gardées 0,91 ± 0,11 au 3e tour, réactions 1,17 ± 0,12 par partie. Pas retenu tel quel.
- **Victoires : aucun verdict.** `open=12` + règles 1 à 3 contre niv8 : 48,3 % sur 120 paires (graines 960000 et
  suivantes), test arrêté de l'extérieur. À refaire avec les quatre règles : `sprt <graine neuve>
  "turn@n=6,turn_w=6,react_n=3,ambush=0.5,tie_react=1,open=12,react_utile=1" niv8 defaut` avec `RB_SPRT_H0=0.485
  RB_SPRT_H1=0.50`, puis un second sur graines neuves. Décision de l'utilisateur : ne brancher dans la table que si
  le réglage ne fait plus perdre.

- **Boucle (2026-11-30)** : le test des quatre règles (graines 970000 et suivantes) s'est bloqué à 80 paires (44,4 %,
  LLR -0,94, sans verdict) : graine 970085, tour 11, l'IA `open=12` déplaçait deux unités à tour de rôle vers le même
  battlefield, sans fin. Corrigé dans `no_repeat` (`rust/src/ai/`) : un coup déjà joué ce tour depuis un état strictement
  identique est retiré, quelle que soit l'énergie. Test `rust/tests/boucle.rs`. La mesure « 54 parties » de la règle 4
  s'était peut-être bloquée de la même façon. Test relancé sur les graines 980000 et suivantes : en cours.
  Pourquoi le moteur permet ce va-et-vient n'est pas élucidé.

- **Deuxième boucle (2026-11-30 au soir)** : relancé sur les graines 980000, le test s'est de nouveau bloqué après
  40 paires (48,8 %, LLR -0,07) : graine 980078. Cause (2026-12-01) : combo Jhin, Murderous Artist + Fiora, Worthy (le même que la graine 920045)
  rejoué dans chaque simulation interne jusqu'à sa limite de 600 coups ; une décision du niveau 8 durait des minutes.
  Corrigé dans `rollout_policy` (`rust/src/ai/`) : même déplacement borné à 3 par tour simulé. Test `rust/tests/boucle.rs`.
  Test de victoires relancé sur les graines 990000 et suivantes : en cours.

## Piste
L'IA donne son bonus `open` dès qu'un sort est payable. Les humains gardent surtout quand ils tiennent un battlefield
et que l'adversaire a de quoi l'attaquer. À essayer : ne donner le bonus que dans ce cas.
