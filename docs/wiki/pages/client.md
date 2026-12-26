---
titre: Client (navigation, Cartes, S'entraîner, Réglages)
resume: la coque commune à tous les écrans hors partie, où est le code, comment ajouter un écran, ce qui n'existe pas encore
maj: 2026-12-26
sources: riftbound/train/client.js, riftbound/train/client.css, riftbound/train/verif_client.mjs, riftbound/train/src.html
---
Demande de l'utilisateur (2026-12-26, capture d'un simulateur Riftbound nommé Spaawn vu sur X) : « garde la DA mais maintenant je veux
faire un simulateur comme celui-ci ». Lu ainsi : garder la nuit marine et or à l'aquarelle ([design](design.md)), prendre la structure
d'un client de jeu. Seule la capture (page des cartes) a été vue, pas le simulateur.

## Ce qui a changé
- **Navigation** : Jouer, S'entraîner, Decks, Cartes, Parties, Réglages, puis Contre un ami ; la coupole ramène à l'accueil. À gauche sur
  ordinateur (étroite sous 1 280 px et dans l'éditeur) et au téléphone couché ; en bas au téléphone debout. Absente pendant une partie.
  Elle remplace les quatre rubriques de l'accueil ; Exercices, Puzzles, Bac à sable, Tutoriel, Plans et Aide sont dans S'entraîner.
- **Cartes** : tout le catalogue sur une feuille inclinée, la carte choisie en grand à droite (texte, mots-clés expliqués, ban).
  Recherche, domaines, type, coût, extension, tri ; flèches du clavier. Au téléphone, grille à plat, toucher une carte ouvre sa fiche.
- **Réglages** : les mêmes que le menu « ♪ » de la table (`setParts`, une seule source), plus langue, sauvegarde, raccourcis, preuve.
- **« Affronter Sehuy »** : un écran du client sur ordinateur (`#modal[data-page]`), plus une fenêtre sur une table vide.

- **Table inclinée** (2026-12-26, choix de l'utilisateur sur trois captures : 6°, pas 13°) : camp adverse, battlefields, ta base, tes runes et
  ta légende ; ta main, les scores et les boutons restent droits. Ordinateur seulement, réglage « Table inclinée » (`rbt-incl`).

## Code
- `incline()` (src.html, après `fitBoard`) : la même perspective autour d'un même point pour chaque zone (`.incl`), donc un seul plan. Une
  position se lit avec `getBoundingClientRect` ; une taille tirée d'`offsetWidth` se corrige avec `inclEch`. Robot `verif_incline.mjs`.
- `client.js` et `client.css`, inlinés par `build.sh` (marqueurs `CLIENT_JS`, `CLIENT_CSS`). `#rail` est hors de `#menu`.
- Ajouter un écran : une branche dans `menuRender` (src.html), son entrée allumée dans `SECT`, son écran parent dans `PARENT` (bouton de
  retour, Échap et « Précédent »), une entrée dans `RAIL` seulement si c'est une destination principale, les textes dans `i18n.js`.
- `menuGo(m)` ouvre une destination ; `railGo(m)` ferme d'abord l'éditeur (le brouillon est gardé, point or sur Decks) ou la sélection.
- `catFilter(F, tri)` : filtre du catalogue commun à l'éditeur et à la page Cartes.
- `--rail` et `--barre` : place prise à gauche et en bas ; tout nouvel écran plein doit en tenir compte.

## Vérifié, et pas
Robot `verif_client.mjs` : cinq tailles d'écran, français et anglais, chaque entrée cliquée ; filtres comparés au catalogue ; clic sur la
feuille inclinée ; réglages gardés après rechargement. **Pas essayé sur un vrai téléphone.**

## N'existe pas
Comptes, liste d'amis en ligne et recherche d'adversaire : il faut un serveur. Aujourd'hui : room avec code ([duel](duel.md)).
