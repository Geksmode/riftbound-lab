---
titre: Design de la table (« Observatory », aquarelle)
resume: décisions visuelles de l'utilisateur, fichiers de style, règles des boutons, décors des battlefields, ce qui est vérifié
maj: 2026-12-30
sources: riftbound/train/observatoire.css, riftbound/train/aquarelle.py, riftbound/train/decors.py, riftbound/train/verif_accueil.mjs, riftbound/train/src.html
---
## Direction artistique : nuit marine et or, matière d'aquarelle (2026-12-25)
Trois demandes de l'utilisateur le même jour : « que ça ressemble plus à Gris le jeu » ; « adapté à Riftbound, donc peut-être changer les couleurs » ;
puis, devant une version claire sur papier : « plus subtil, un mélange [de] cette DA et de l'ancienne ». **Le mélange retenu** :
- **De l'ancienne** : nuit marine, or, texte clair, polices, mise en page, rôles des boutons. Ne pas repasser en thème clair.
- **De GRIS, par petites touches** : lavis à la place des aplats, bord un peu irrégulier, trait fin, carte du ciel au trait clair, astre fendu
  par une faille, aqueduc dans la brume, bord des battlefields dilué dans la nuit.
- **De Riftbound** : les six domaines, petites planètes autour de l'astre ; sur le plateau, un lavis discret (30 %) par joueur aux couleurs des
  domaines de sa légende (`lavisDomaines`, `--moi-*`, `--lui-*`, masque `lavis-coin.webp`).
- Tout est peint par `riftbound/train/aquarelle.py` (calculé ; aucune image générée ni reprise du jeu GRIS), puis relancer `sehuy/dessin.py`.
- Bleu posé sur jaune fait du vert : lever le pigment d'abord (`Toile.lever`).

## Épure des menus (2026-12-28)
Demande de l'utilisateur, avec trois captures d'un simulateur (« Nexus Table ») : « peaufine le design et les enchaînements dans les menus,
il y a trop d'encarts et c'est pas beau, ça fait IA slop ». Remplace le point 5 ci-dessous (« des bandes de lavis, les mêmes partout »). La DA reste.
- **Un seul bouton peint par écran**, l'action principale (ocre). Les autres : aplat discret, sans texture ni cadre. Jamais du simple texte pour une action.
- **L'image ou la ligne entière se clique** (deck, partie, façon de s'entraîner) ; les actions rares sont sous « ⋯ » (`plus`, `client.js`).
- Pas de filet entre les lignes, pas de cadre autour d'un champ, d'une étiquette ou d'un filtre : l'espace sépare.
- **Affronter Sehuy** : face-à-face, les deux légendes en grand ; la grille s'ouvre en touchant un camp, se ferme au choix.
  Affiche : l'illustration sans runes ni cadre, centrée sur le visage (`VISAGES` dans `src.html`, une ligne par dessin, réclamée par `verif_vs.mjs`).
- **Main de départ** : une scène plein écran (qui commence, le matchup, les battlefields, quatre grandes cartes), le plateau éteint derrière.

## Décisions de l'utilisateur (2026-12-21, ne pas les re-discuter ; seule l'estampe est remplacée, voir ci-dessus)
1. Identité « Observatory » gardée (nom, nuit marine, or). Conçu pour l'ordinateur d'abord, téléphone ensuite.
2. **Plateau** : l'illustration officielle du battlefield remplit sa zone, le reste est épuré. Une carte face cachée (Hidden) y est au format d'une unité, du côté de son propriétaire, contour en tirets et œil barré (2026-12-30 : « c'est trop petit », avant 22 × 31 px à côté du nom).
3. **Menu** : un gros « Jouer », ton deck et ta dernière partie ; le reste est dans la navigation depuis le 2026-12-26 ([client](client.md)).
4. **Pas d'image qui « fait IA »** : un observatoire steampunk doré a été refusé (« trop slopesque »). Le fond, une
   estampe de nuit, est repeint à l'aquarelle ; la coupole sur la neige reste. Pas de lueur, pas d'icône filigranée, pas de carte encadrée.
5. **Boutons** : jamais du simple texte ; des bandes de lavis, les mêmes partout.
6. **Chaîne** : visible seulement si elle contient quelque chose, sans déplacer le plateau.
7. **Animations** : décor fixe, mode sobre (`prefers-reduced-motion`) respecté. Depuis le 2026-12-24, vrais effets de match à sa demande,
   mais « pas slopesques » : règle dans [effets](effets.md).
Choix de Claude acceptés sur la maquette : grand chiffre et crans à la place des ronds 0 à 8, totaux de Might au centre de la
bande du battlefield (ordinateur), bouton principal en bas à droite. Toujours valable : zones délimitées par leurs coins (2026-11-30).
**Choix du battlefield (2026-12-28)** : ni fenêtre ni cadres, trois grandes illustrations (`decors/`), nom et effet en texte ; derrière, sous un voile, le plateau
de la partie d'avant ou, à la manche 1, un plateau vide avec légendes et champions (`platVide`). Styles `.bfpick`, robot `verif_match`. Duel : ancien écran.

## Code des couleurs des boutons
| Matière (`observatoire.css`) | Rôle |
|---|---|
| `--ocre` (seul lavis peint) | l'action principale, une seule à la fois : Jouer, Terminer le tour, Garder ma main, Commencer, Enregistrer |
| `--clair` (papier, aplat) | l'action conseillée ou « Passer » ; aussi l'état survolé et le choix retenu |
| `--bloc` (blanc bleuté à 13 %, aplat) | tout le reste |
Images `lavis-*.webp` étirées à la taille du bouton : leur bord est peu ondulé, sinon un bouton large ressemble à du papier déchiré. Un bouton qui **contient** une carte
(mulligan) est exclu (`:has(.card)`), sinon le coût est rogné. Au clavier : liseré intérieur, un contour serait coupé.

## Fichiers
- `riftbound/train/observatoire.css` : posé **en dernier** par `build.sh` (marqueur `/*OBS_CSS*/`), après `base.css`, le style de
  `src.html` et `da.css`. Menu : `.menu.accueil` / `.accin` ; ses boutons gardent la classe `mitem` (les robots s'en servent).
- `riftbound/train/decors/` : 76 illustrations (780 × 343, ≈ 2,2 Mo en tout) et les matières peintes par `aquarelle.py` (`menu.webp`, papier, lavis, bords).
  Nouvelle extension : `python3 riftbound/train/decors.py` ajoute les manquantes ; `--verifier` dit ce qui manque.
- Artefact claude.ai : 77 fichiers de plus à publier (`decors/`), voir [publication](publication.md).

## Menu au téléphone (2026-12-22)
Demande de l'utilisateur : aucun défilement dans le menu. Son téléphone affiche environ 329 × 685 px (affichage agrandi) : le menu y
dépassait de 17 px en largeur et de 37 px en hauteur (207 avec un deck choisi). Deux paliers dans `observatoire.css` : moins de
360 px de large, et moins de 800 px de haut (avec un deck, titre sur une ligne). Boutons toujours ≥ 44 px. Reste un défilement
vertical sur les écrans plus petits (320 × 640 en français) et en paysage.

## Vérifié, et pas
Robot `verif_accueil.mjs` : menu en français et en anglais sur huit tailles d'écran (329 × 685 et 320 × 640 compris), avec et sans deck, chaque lien ; les 76 décors ;
trois battlefields ; conquête et point animés, rien en mode sobre. Chaîne de 8 éléments : vue à l'écran, elle défile.
**Pas essayé sur un vrai téléphone.**

## Audit « rendu IA » (2026-12-21)
Demande de l'utilisateur : repérer tout ce qui ressemble à de l'IA dans la table et le corriger. Règles à garder pour tout nouvel écran :
- **Jamais** : lueur (`box-shadow` ou `text-shadow` flou et coloré), verre dépoli, bouton en pilule ou en dégradé, étoile « ✦ » ou émoji
  en guise d'icône, surtitre en capitales espacées, bord gauche coloré, pile de cartes encadrées, trio de gros chiffres.
- **À la place** : contour net de 2 ou 3 px (carte jouable, cible, contrôle), bandes de lavis, filets entre les rubriques, vraies cartes
  dans le tutoriel, crans pour toute progression (comme le score), choix retenu en papier. Marque et dos des cartes : la coupole.
- **Textes** : pas de « ce n'est pas X, c'est Y », de félicitation, de slogan, ni de consigne de développement (Claude, dépôt, nom de
  fichier). « Moteur », « modélisée », les ± et les numéros de règle restent : ce sont les mots et les règles de l'utilisateur.
- Écrans du lot « confort d'usage » (reprise, notes de replay, plans, prévision, fiche, sauvegarde) audités aussi. Icône de l'appli et de
  l'onglet (`pwa/`, SVG dans `src.html`) : la coupole sur la neige, à la place du croissant étoilé.
- Les pages `preuve.html` et `puzzles.html` ont les polices, les couleurs et les blocs de la table.
