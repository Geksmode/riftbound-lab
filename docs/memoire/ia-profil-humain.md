---
name: ia-profil-humain
description: 2026-11-29, profil de jeu humain contre IA (outil riftbound/tools/profil_jeu.py, RB_TABLE_ME=ia) : sur le même deck, l'utilisateur joue moins de cartes par tour, attaque rarement en infériorité (10 % contre 30 %), attaque puis se retire (44 % contre 12 %), marque plus par tenue ; 7 pistes pour l'IA, aucune source publique de parties humaines
metadata:
  type: project
---
**Demande** (2026-11-29) : « améliore l'outil, trouve des pistes pour améliorer l'IA en regardant comment les vrais humains jouent ».

**Ce qui existe comme données humaines.** Seulement les 24 parties de l'utilisateur (`riftbound/train/games/games/`,
17 d'octobre contre l'IA d'alors, 7 du 2026-10-28 avec 14 erreurs marquées). Aucune source publique de parties coup par
coup : riftatlas.com a des replays et un export JSON (changelog du 2026-10-24 et semaine 43), mais derrière un compte
(« anyone signed in »), et `robots.txt` interdit `/api/` ; tcg-arena.fr n'a qu'un mode spectateur en direct. Les guides
de joueurs (Tacter, Mobalytics, riftbound.gg, Ultimate Guard) sont bloqués par le proxy : seuls des extraits de moteur
de recherche ont été vus, ils ne servent pas de preuve. Les 24 parties ne se rejouent plus avec le moteur actuel
(1 fidèle sur 24) : l'analyse part donc de leur **journal** enregistré, pas d'un rejeu.

**Outil.** `riftbound/tools/profil_jeu.py` (Python : il lit des journaux, il ne joue pas) :
- `profil <parties>` : 24 mesures de comportement par camp, lues dans le journal de la table ;
- `gen <dossier> <graine0> --par 4 <parties>` : pour chaque partie humaine, 4 parties aux mêmes decks, même niveau de
  l'IA adverse, même premier joueur, graines neuves, où **l'IA de la table tient la place du joueur** (variable
  `RB_TABLE_ME=ia` du binaire `table`, natif seulement, jamais dans la page ; `rust/src/train.rs`, `me_ai`) ;
- `compare <lot[,lot2]> <parties>` : écart, erreur type entre parties (quotient linéarisé), z ; refuse de regrouper deux
  lots de moteurs différents ou aux graines communes. Second tableau de contrôle : l'IA adverse face à l'humain et face à l'IA.
Résultats versionnés : `riftbound/train/profil/` (`COMPARAISON.md`, `comparaison.json`, `meta.json` par lot ; les
journaux des parties de l'IA ne sont pas versionnés, ils se rejouent par leurs graines).

**Mesure** (moteur bc70d451e4-rust ; humain 24 parties, 158 tours ; IA 192 parties, graines 7100000-7100095 puis
7200000-7200095 ; chaque écart ci-dessous dépasse 3 erreurs types **dans chacun des deux lots**, sauf mention) :

| Mesure | Utilisateur | IA à sa place |
|---|---|---|
| Cartes jouées par tour | 1,46 ± 0,06 | 1,74 ± 0,02 |
| … tours 1 à 3 (z −2,9 puis −3,2) | 1,15 ± 0,06 | 1,36 ± 0,02 |
| Premier tour avec une unité sur un battlefield | 2,74 ± 0,11 | 2,23 ± 0,03 |
| Combats lancés avec moins de Might que la défense aux dégâts | 10 % ± 5 (4/39) | 30 % ± 2 (153/510) |
| Combats lancés finis sans dégâts (attaque puis retraite) | 44 % ± 6 (31/70) | 12 % ± 1 (70/580) |
| Capacités activées par tour (Retreat de la légende surtout) | 0,43 ± 0,05 | 0,27 ± 0,02 |
| Unités posées directement sur un battlefield | 37 % ± 4 | 20 % ± 1 |
| Points marqués par tenue | 53 % ± 4 | 38 % ± 1 |

Sous 2 erreurs types (on ne sait pas) : moment des sorts (pendant un showdown 30 % ± 9 contre 32 % ± 2), sorts au tour
adverse, déplacements, cartes cachées, combats lancés par tour, points par tour. Détail par carte : Stellacorn Herder
lance un combat 18 fois en 24 parties (0,75 par partie) contre 50 en 192 pour l'IA (0,26) ; Blitzcrank et Astral Heron
posés sur un battlefield 0,92 fois par partie chacun (22/24) contre 0,30 (58/192) et 0,40 (76/192).
Contrôle : face à l'utilisateur, l'IA adverse marque 0,78 ± 0,04 point par tour contre 0,94 ± 0,02 face à l'IA, lance moins
de combats (0,27 contre 0,42) et 44 % ± 9 d'entre eux en infériorité (22 % ± 2 face à l'IA).

**Limites (à redire avec chaque chiffre).** Un seul humain, un deck (Akali Heron, illégal depuis la ban list du
2026-11-23), 24 parties dont 7 non finies (6 arrêtées en étant mené) ; ses parties ont été jouées contre l'IA et le
moteur de leur date, celles de l'IA avec le moteur d'aujourd'hui ; 24 mesures regardées, donc ≈ 1 fausse alerte attendue
à 2 erreurs types (d'où le seuil de 3 sur deux lots) ; « pendant un showdown » est lu dans le texte (même analyseur
pour les deux groupes : l'écart est comparable, la valeur seule est approchée). **Un écart de comportement n'est pas un
gain** : dans les 192 parties de l'IA, gagnantes et perdantes jouent autant de cartes par tour (1,75 contre 1,73) ; les
gagnantes marquent plus par tenue (44 % contre 24 %) mais c'est aussi l'effet d'être devant.

**Pistes (aucune codée, aucun réglage de l'IA changé).** Chacune se mesure d'abord avec `profil_jeu.py compare` (l'IA se
rapproche-t-elle ?), puis par la règle 9 (force) ou 10 (réalisme) :
1. **Attaques en infériorité** (30 % contre 10 %) : classer les 153 cas (`combats_parties`) : dégâts utiles, Deathknell
   voulu, ou unité donnée ; recoupe la marque « suicide du Rengar » et la question du 2026-10-11.
2. **Attaque puis retraite** : la suite « déplacer, déclencher, Retreat » existe dans les options ; vérifier sur les
   positions de l'utilisateur si la recherche du tour la voit (faisceau `turn_w`) ou si la politique de simulation la coupe.
3. **Garder des cartes** (1,46 contre 1,74 par tour) : valeur d'une carte en main (`card0`, `trick`, `open`) ; piste de
   réalisme seulement, aucun lien avec la victoire vu ici.
4. **S'installer plus tard, tenir plus** : poids de la tenue (`hold_win`, `bf`, `on_bf`) ; `bf=5` déjà essayé sans gain
   ([[riftbound-search-ai]]), à reprendre avec la mesure de tenue comme cible.
5. **Renforts posés sur le battlefield tenu** plutôt qu'à la base (37 % contre 20 %).
6. **IA adverse face à une pile défendue** : même cause que 1, vue de l'autre côté.
7. **Données** : (a) l'utilisateur exporte le JSON de ses replays riftatlas (format à lire, importeur à écrire) ;
   (b) la table enregistre la position à chaque décision, pour que les parties restent analysables après un changement
   du moteur ; (c) un profil par légende adverse dès qu'il y a assez de parties (5 contre Master Yi aujourd'hui).

**À décider par l'utilisateur** : un écart de profil compte-t-il comme preuve pour la règle 10, au même titre qu'une
erreur marquée ? Aujourd'hui non : la règle 10 ne reconnaît que les marques.

Related: [[ia-realisme]], [[ia-banc-erreurs]], [[riftbound-train-games]], [[riftbound-search-ai]].
