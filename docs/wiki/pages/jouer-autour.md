---
titre: Jouer autour (« Analyser »)
resume: à quelles cartes adverses faire attention à chaque tour, avec quelle probabilité, et quel tour y résiste ; calcul, mesure, limites
maj: 2026-12-31
sources: rust/src/juge/parade.rs, rust/src/train/revue.rs, rust/src/outils/banc_revue.rs, rust/tests/revue.rs, riftbound/train/film.js, riftbound/train/verif_revue.mjs
---
Demande de l'utilisateur (2026-12-29) : « c'est pas des échecs, il faut dire pendant les tours à quelle carte on doit jouer autour, avec les runes disponibles, les cartes qui sont passées, le
nombre de cartes dans la main ; il faut trouver le play qui a le plus de chances de passer ». Bloc « Jouer autour » sous le plateau du [film](revue.md), à chacun de tes tours.

## Ce qu'on voit
- Sa main et ses runes prêtes au début de ton tour ; une phrase qui tranche entre ton tour et celui de l'IA, même face à la pire carte.
- Pour chaque tour : tes chances, ce qui reste s'il a la pire carte, et dans combien de cas le tour « passe » (aucune carte à 10 points ou plus). Un tour qui ne tente rien passe
  toujours : d'où les chances affichées à côté.
- « Le plus sûr » : une autre suite essayée qui passe au moins 5 points plus souvent que le meilleur des deux, sans coûter plus de 3 points de chances.
- Les cartes à craindre (4 points ou plus) : probabilité qu'il l'ait, copies pas encore vues, coût contre ton tour et contre celui de l'IA.

## Calcul (`juge::parade`, 6 mondes)
1. **Pendant ton tour** : la suite est jouée sans réaction adverse ; la tienne garde tes réactions et tes réponses de la partie (depuis le 2026-12-31, [détail](revue.md)). À chaque fenêtre adverse, le moteur donne les coups légaux et payables de chaque carte non vue ; chacun (10 au plus par carte)
   est joué, le tour fini, et le pire est gardé puis noté comme dans `juger`, réponse adverse comprise.
2. **À son prochain tour** : la carte est mise dans sa main, le réseau joue son tour ; comparé au même monde sans elle. Citée si elle est jouée et si la baisse dépasse 2 erreurs types.
3. **Probabilité** exacte : tirage sans remise de sa main (plus une pioche pour son tour) parmi les cartes que tu n'as pas vues ; sa liste de deck est connue. Main montrée ce tour-ci : 0 ou 1.

## Mesuré (2026-12-29, juge = réseau du niveau 10)
`cd riftbound/engine && ../../rust/target/release/banc_revue autour 28 481500000 4 <sortie.tsv>` : la carte est vraiment donnée puis retirée à l'adversaire, la partie finie par deux IA de niveau 10
(8 simulations par coup) qui décident de leurs réactions. 293 cartes, points de victoire perdus ± erreur type par grappes de parties. Aucun réglage choisi sur ce lot.

| Cartes | Annoncé | Réel |
|---|---|---|
| Pendant ton tour (43) | 30,2 | **11,0 ± 3,8** |
| À son prochain tour (119) | 11,3 | 7,1 ± 3,0 |
| 10 points et plus (84) | 25,2 | **17,0 ± 2,9** |
| 4 à 10 points (78) | 6,8 | − 1,3 ± 2,9 : rien de visible |
| Témoins, jamais citées (131) | 0 | − 0,2 ± 1,9 |

- **L'annonce exagère**, surtout pendant ton tour (près de trois fois) : elle suppose la carte jouée au pire moment. Une carte à 10 points ou plus coûte vraiment ; entre 4 et 10, on ne voit aucun coût.
  Seuil d'affichage (4 points) pas changé : à revoir sur un autre lot.
- Probabilité annoncée et réelle : 15 → 11 ± 6 %, 29 → 30 ± 8, 43 → 37 ± 7.
- Avec l'ancien juge (niveau 8, autre lot, autres IA pour finir) : 23,0 annoncés pendant ton tour, 15,3 ± 4,2 réels.
- « Le plus sûr » n'a pas été mesuré à part.

## Limites
- Une carte à la fois : deux réactions enchaînées ne sont pas vues. Ses capacités déjà en jeu et sa carte cachée sur le terrain ([Hidden]) ne sont pas essayées.
- Sa main est supposée tirée au hasard ; un joueur garde sans doute ses réactions plus longtemps que le hasard.
- Sehuy finit souvent son tour sans rune prête : il y a alors peu à craindre pendant le tien. Un humain en garde peut-être plus.
- Seulement dans l'analyse d'une partie finie, pas pendant la partie.
