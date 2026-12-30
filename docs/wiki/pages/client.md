---
titre: Client (navigation, Cartes, S'entraîner, Réglages)
resume: la coque commune à tous les écrans hors partie, où est le code, comment ajouter un écran, ce qui n'existe pas encore
maj: 2026-12-28
sources: riftbound/train/client.js, riftbound/train/client.css, riftbound/train/parties.js, riftbound/train/parties.css, riftbound/train/verif_parties.mjs, riftbound/train/verif_client.mjs, riftbound/train/src.html
---
Demande de l'utilisateur (2026-12-26, capture d'un simulateur Riftbound nommé Spaawn vu sur X) : « garde la DA mais maintenant je veux
faire un simulateur comme celui-ci ». Lu ainsi : garder la nuit marine et or à l'aquarelle ([design](design.md)), prendre la structure
d'un client de jeu. Seule la capture (page des cartes) a été vue, pas le simulateur.

## Ce qui a changé
- **Navigation** : Jouer, S'entraîner, Decks, Cartes, Parties, Réglages, puis Contre un ami ; la coupole ramène à l'accueil. À gauche sur
  ordinateur (étroite sous 1 280 px et dans l'éditeur) et au téléphone couché ; en bas au téléphone debout. Absente pendant une partie.
  Elle remplace les quatre rubriques de l'accueil ; Tutoriel, Bac à sable, Plans et Aide sont dans S'entraîner. Exercices et Puzzles
  Akali – Yi en sont retirés (2026-12-28, demande de l'utilisateur : « pas pour tout le monde », pour l'instant) : les exercices s'ouvrent
  depuis une partie, `puzzles.html` par son adresse. Les remettre : deux lignes de `TRAIN` (`client.js`).
- **Cartes** : tout le catalogue sur une feuille inclinée, la carte choisie en grand à droite (texte, mots-clés expliqués, ban).
  Recherche, domaines, type, coût, extension, tri ; flèches du clavier. Au téléphone, grille à plat, toucher une carte ouvre sa fiche.
- **Réglages** : les mêmes que le menu « ♪ » de la table (`setParts`, une seule source), plus langue, sauvegarde, raccourcis, preuve.
- **« Affronter Sehuy »** : un écran du client sur ordinateur (`#modal[data-page]`), plus une fenêtre sur une table vide.

- **Table inclinée** (2026-12-26, choix de l'utilisateur sur trois captures : 6°, pas 13°) : camp adverse, battlefields, ta base, tes runes et
  ta légende ; ta main, les scores et les boutons restent droits. Ordinateur seulement, réglage « Table inclinée » (`rbt-incl`).

- **Enchaînements** (2026-12-28, règles : [design](design.md)) : « Jouer » de l'accueil part avec ton deck, affiché au-dessus ; choisir un deck le
  met aussi dans « Affronter Sehuy » ; l'éditeur revient à Mes decks ; un écran arrive en 180 ms quand il change (`entree`), rien en mode sobre.

- **Mes parties, façon op.gg** (2026-12-28, demande de l'utilisateur, capture d'op.gg) : une ligne par match (résultat, format, date, légendes,
  score, chiffres clés, cartes jouées), qui s'ouvre sur les points tour par tour, la comparaison des deux camps et les cartes jouées par chacun.

## Statistiques d'une partie (`parties.js`)
- Tout est **compté dans le journal du moteur**, rien n'est estimé : points par conquête ou tenue, combats lancés, cartes jouées et piochées. Somme des
  points comparée au score sur 15 parties de l'utilisateur : égale à chaque fois.
- Unités tuées : le camp vient du plateau juste avant et juste après la mort (`mortsCote`), car les reflets de LeBlanc portent le nom de
  l'original. Sans le plateau et avec le même nom des deux côtés : « on ne sait pas », jamais un chiffre.
- Résumé gardé avec la partie (`st`, environ 1 Ko), car le journal n'est pas gardé hors claude.ai et version PC. Partie d'avant : « Les calculer » la rejoue ;
  si la fin diffère (moteur changé depuis, cas de toutes celles d'octobre), « indisponibles ». Attente de plus de 10 minutes non comptée dans le temps de jeu.

## Code
- `plus(html)` : menu « ⋯ ». Dans un robot, `ouvrePlus` (`robot_plus.mjs`) l'ouvre par un vrai clic avant de toucher une action rangée dedans.
- `incline()` (`page/plateau.js`, après `fitBoard`) : la même perspective autour d'un même point pour chaque zone (`.incl`), donc un seul plan. Une
  position se lit avec `getBoundingClientRect` ; une taille tirée d'`offsetWidth` se corrige avec `inclEch`. Robot `verif_incline.mjs`.
- **Où est quoi** (2026-12-30) : `src.html` ne garde que le squelette et l'ordre des morceaux ; un sujet = un fichier de `riftbound/train/page/` (`editeur.js`,
  `duel.js`, `tournoi.js`, `plateau.js`…), repère `/*PAGE:nom*/`. Un seul script au final : l'ordre compte. `python3 page.py` contrôle. Dans les pages du wiki plus
  anciennes, « `src.html` » veut dire l'un de ces morceaux.
- `client.js` et `client.css`, inlinés par `build.sh` (marqueurs `CLIENT_JS`, `CLIENT_CSS`). `#rail` est hors de `#menu`.
- Ajouter un écran : une branche dans `menuRender` (`page/accueil.js`), son entrée allumée dans `SECT`, son écran parent dans `PARENT` (bouton de
  retour, Échap et « Précédent »), une entrée dans `RAIL` seulement si c'est une destination principale, les textes dans `i18n.js`.
- `menuGo(m)` ouvre une destination ; `railGo(m)` ferme d'abord l'éditeur (le brouillon est gardé, point or sur Decks) ou la sélection.
- `catFilter(F, tri)` : filtre du catalogue commun à l'éditeur et à la page Cartes.
- `--rail` et `--barre` : place prise à gauche et en bas ; tout nouvel écran plein doit en tenir compte.

## Vérifié, et pas
Robot `verif_client.mjs` : cinq tailles d'écran, français et anglais, chaque entrée cliquée ; filtres comparés au catalogue ; clic sur la
feuille inclinée ; réglages gardés après rechargement. **Pas essayé sur un vrai téléphone.**

## N'existe pas
Liste d'amis en ligne et recherche d'adversaire. Les [comptes](comptes.md) existent depuis le 2026-12-30, là où leur serveur est monté. Aujourd'hui : room avec code ([duel](duel.md)).
