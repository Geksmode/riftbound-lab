# Règles de décision tirées des matchs de pros, pour l'IA de recherche (2026-12-22)
Source : 935 fiches de `fiches/` (215 hautes, 532 moyennes, 188 basses ; sous-titres automatiques). **Rien n'est mesuré dans le moteur** : le classement
par gain est un jugement tiré du code, les bonus sont des ordres de grandeur à passer au `sprt` (règles 9 et 10).
**Comptage** : un match = une rencontre. `52ZJ` double `g0gm` (quart) et `L2zN` (finale) : comptés une fois. Exclus du compte : vidéos de youtubeurs
(`P5pM`, `foPx`, `rdof`, `xmTQ`), listes et diaporamas (`CIJy`, `NxIl`), entraînement (`FYiW`), `HIiL` (floue). `Okcu` et `nDbz` ont déjà servi à `vod-humains.md`.
Comptes = minimums : fiches cherchées par mots-clés et par type, pas toutes lues une à une.
Identifiants = 4 premiers caractères de la vidéo ; `Om8a` contient 4 matchs (AD Akali-Diana, YN Yi-Nasus, YO Yi-Ornn, IO Irelia-Ornn). h = certitude haute, b = basse.
**Échelle de la note** (`ai/mod.rs:153-170`) : 1 point = 6,9 ; 1 rune recyclée = 6,6 ; 1 Might = 3,1 ; carte réactive en main = 1,04 ; unité sur un battlefield = -4,6.
Les lignes de `vod.rs` et `recherche.rs` bougent (fichiers en cours de modification) : se fier au nom de la fonction.

## 1. Rechercher à nouveau quand l'information change (piocher, voir, puis décider)
- **Pros, 9 matchs.** Piocher avant d'engager : g0gm 23:14 h (erreur relevée), VE8G 49:16 h, 06UX 38:07, k6a5 16:16, L2zN 37:09. Voir la main ou la réaction, puis continuer :
  -pCe 9:12 h, M8uN 33:22 h, 7IVy 34:07, WeXP 27:57. Contre-exemple : uPN5 4:52 h (Stupefy avant Discipline, puni par Gust).
- **IA** : elle suit la suite prévue tant que le coup suivant est légal, « end » compris (`recherche.rs:784-791`, `turn_replan` éteint, aucune mesure trouvée dans `docs/`).
  Une carte piochée en cours de tour n'est donc pas envisagée. Dans la recherche, seuls les coups communs aux 6 mondes sont gardés (`:620-624`) : la pioche vaut « une carte », pas « des choix en plus ».
  « Piocher puis X » et « X puis piocher » ont donc la même note.
- **Trouvée seule : non.** Deux pièces, à coder ensemble. (a) **+0,5** à une carte qui pioche tant qu'il reste d'autres coups dans la suite, hors sorts de combat (`vod::sort_de_combat`, à cause
  du contre-exemple) : sans cela, la pioche peut sortir en dernier et il n'y a plus rien à replanifier. (b) Après un de mes coups, `tplan` est vidé si ma main contient une carte absente au moment du plan, si l'adversaire a joué une carte, ou si sa main vient d'être révélée.
- **Où** : (a) `turn_search`, `pri` (`recherche.rs:593`) ; (b) `decide_search`, avant `tplan` (empreinte prise dans `pick_turn_inner`). Coût : une recherche de plus par pioche ou réaction. `turn_replan=1` donne un coup d'œil sur (b) seul.

## 2. Gros sort hors combat : compter le contre possible, frapper quand l'adversaire est à sec
- **Pros, 12 matchs.** À sec, on lance : WRcR 16:11 h, -pCe 4:29 h, Xok2 18:12 h, cJXe 7:34 h, Om8a-YN 7:00:03 h, k6a5 8:23, VE8G 27:33 b. Contre possible, on attend ou on appâte :
  WRcR 10:29 h, AZXz 22:48, WeXP 27:57, ZVue 29:31, M8uN 23:44, k6a5 43:03 ; punis : cJXe 14:15 (Time Warp), fJUF 39:09. Limite : WeXP 10:41, trop de respect coûte aussi.
  Sort joué hors combat, le cas que l'IA ne voit pas : 7 de ces matchs (WRcR, AZXz, WeXP, M8uN, cJXe, fJUF, VE8G) ; les autres sont des attaques.
- **IA** : l'adversaire simulé passe toujours hors showdown (`politique.rs:275-278`) ; en showdown il ne répond que s'il perd le combat (`:308-318`). Time Warp, Bellows Breath, Falling Star ou Charm en phase
  principale ne sont donc **jamais** contrés dans la recherche : 0 ou 4 runes adverses prêtes donnent la même note. En combat, les runes sont déjà comptées.
- **Trouvée seule : non** hors showdown. Condition : le haut de la chaîne est un sort adverse de coût e+p ≥ 4, ou qui vise une unité à soi de coût ≥ 4, et `pid` peut payer un contre légal de sa main.
- **Où** : `PolicyAgent::react`, à la place du « pass » de `:277`, derrière un réglage `h_contre` : jouer le contre le moins cher. À ne pas activer dans `tie_break`, qui choisit un vrai coup.
  Pas de bonus : les 6 mondes tirés (`determinize`) donnent la probabilité. Repère : 3 Defy parmi 30 cartes non vues, 4 en main = 36 %.
- Version sans simulation, dans `vod::prior` : malus = probabilité × 6, nul si aucun contre légal n'est payable. Attention : l'énergie seule demande des runes prêtes, le power
  recycle aussi une rune épuisée (`game_costs.rs:920-932`) ; Defy se paie donc avec **1** rune prête, Not So Fast avec 2 (« à sec » = 0). Utiliser `can_pay`. Cartes : Defy chez 9 des 16 légendes du méta, Not So Fast 5
  (Hush : 7, en réserve seulement) ; compté sur les listes d'après ban de `decks.json` (1 ou 2 par légende).

## 3. Fin de tour : ne pas laisser une victoire visible à l'adversaire
- **Pros, 7 matchs** : cJXe 12:49, ryrr 21:16 h, 2nGQ 11:31 (erreur), VE8G 34:40 (erreur), AZXz 12:18, Om8a-YN 6:45:33, Okcu 26:54 (à 7 sans double conquête possible, ne pas paniquer).
- **IA** : le niveau 8 s'arrête avant le tour adverse (`niveaux.rs:46`) ; `danger` (`eval.rs`) ne regarde que le score. Erreur marquée par l'utilisateur : tour fini à 7-6 sans voir la double conquête.
- **Trouvée seule : non.** Condition **déjà codée** : `vod::menace`, réglage `h_menace` (`recherche.rs:566`), absent de `level_opts`. Ordre de grandeur : 15 à 40 (2 à 6 points), sous une victoire.
- Manque : `menace` ignore les cartes en main et Time Warp (vu dans au moins 2 matchs, mais 2 légendes du méta seulement : ne pas coder).

## 4. Ne pas finir le tour avec l'unité clé sur un battlefield prenable
- **Pros, 12 matchs** : 06UX 2:05 h, L2zN 41:15 h, k6a5 27:37 h, Om8a-IO 10:11:06 h, AzWT 3:28 h, -pCe 2:24, VE8G 6:31, uPN5 31:10, Om8a-AD 4:42:23, g0gm 6:56, Okcu 25:07, 7qiD 0:42.
- **IA** : `on_bf` = -4,6 (`eval.rs:167`) est le même pour un jeton et pour l'unité clé, menacés ou non. `vod_nu` (`vod.rs:127`) ne juge que la pose depuis la main, pas le déplacement ni la fin de tour.
- **Trouvée seule : en partie.** Condition, sur « end » : une unité de `cles_table` est au battlefield b, la Might des unités adverses capables de venir (base et autre battlefield), +2 si l'adversaire a
  2 runes et une carte en main, dépasse ma Might à b, et je n'ai pas de réaction payable (`open_count` = 0 ; il compte e+p en runes prêtes, donc trop sévère : préférer `can_pay`). Aucun malus si rester me fait gagner à ma prochaine tenue.
- **Où** : `turn_search`, fermeture `value`, à côté de `w_renfort` (`recherche.rs:553`). Malus 4 à 5 par unité clé : moins qu'un point, donc une conquête utile reste jouée.
- Indice indépendant : les préférences apprises sur 698 tours de replays (`humain.rs`, `POIDS`) sont négatives pour `expose` (-0,20) et `menace` (-1,07) ; poids donnés sans intervalle.

## 5. Garder le dernier contre pour le sort qui compte ; contrer tout de suite s'il ne peut pas être rejoué
- **Pros, 13 matchs.** Garder : 7qiD 16:47 h et 29:47, AZXz 20:37 h, VE8G 8:20 h, L2zN 10:51 h, 7IVy 10:36 h, Om8a-AD 4:49:44 h, h5VK 23:58 h, -pCe 19:12, klBD 6:13, WRcR 32:27, fJUF 24:48, _-VP 25:35, k6a5 4:11.
  Contrer aussitôt, adversaire à court : klBD 41:31 h, AZXz 6:12 h, -pCe 21:19. Contre-exemples : AzWT 36:38 h (Defy sur Gust pour un point), cJXe 27:30 b (contre gardé à tort).
- **IA** : 3 mondes par réaction (`niveaux.rs:22`). Un Defy coûte 1,04 + 6,6 (rune recyclée), soit un seuil d'environ 7,6 : elle ignore déjà les petits sorts et préfère Defy à Hush. Elle ne voit ni le prochain sort, ni si celui-ci peut être rejoué.
- **Trouvée seule : en partie.** Condition : le coup est un contre (`a[3]["item"]` = sort adverse), c'est le seul contre payable de ma main. Le sort « compte » s'il vise une unité clé ou deux unités
  à moi, si e+p ≥ 5, ou s'il décide d'un point ce tour. Sinon malus **-3** ; s'il compte et que l'adversaire a moins de runes prêtes que l'énergie de ce sort (il ne peut pas le rejouer), bonus **+1,5**.
- **Où** : `vod::prior` (lu par `pick_crn`, `recherche.rs:394`), nouvelle branche avant `targets`, qui ne lit que `tg`. Malus déjà annulé à portée de défaite (`prior_of`).

## 6. En tête ou à 6-7 points avec un battlefield tenu : garder une réaction payable
- **Pros, 7 matchs** : M8uN 44:07 h, uPN5 43:12 h, AZXz 22:26 h, h5VK 54:31, fJUF 22:25, AzWT 39:04, k6a5 4:11. Limite : WRcR 30:05 h, garder 4 runes sans pouvoir toutes les dépenser est une erreur.
  Replays (`tenir-runes.md`) : réaction payable gardée 64 % ± 4 en tête de 2 points ou plus, 50 % ± 3 à score serré.
- **IA** : bonus `open` = 1 par sort payable, quel que soit le score (`recherche.rs:547`) ; les plans n'ajoutent que 0,5 par rune, et seulement si c'est l'adversaire qui est à 6+ (`plans_legendes.rs:276-280`).
- **Trouvée seule : non.** Condition : je tiens un battlefield, et j'ai ≥ `victory`-2 points ou ≥ 2 points d'avance. Bonus **+4 pour la première** réaction payable, rien pour les suivantes. **Où** : même ligne `:547`.
- **Piste déjà fermée une fois** : `open=12` rejeté (44,8 % ± 1,4) ; `open_ctx=2` (tenir un battlefield menacé) coupait trop, non retenu ; test `open=12` + `react_utile` abandonné par décision de l'utilisateur
  (`plan-tournoi.md`). Différences ici : condition de score, une seule réaction comptée, bonus 3 fois plus petit. **Ne pas relancer sans son accord.** `open_count` : même réserve qu'en 4.

## 7. Renvoyer en main une unité au moment où l'adversaire vient d'investir dessus
- **Pros, 4 matchs** : 06UX 24:09 h (Elder Dragon), Okcu 23:04 h (Jarvan), JzfZ 11:25 (The Empyrean) pour une grosse unité tout juste payée ; uPN5 6:54 h pour une petite unité pompée.
  Autre usage, arrêter une attaque ou une conquête : M8uN 36:08 h, JzfZ 53:28 h, ryrr 21:16 h. Star-Crossed et Gust : 5 légendes du méta chacun.
- **IA** : le gain de plateau est déjà vu (`unit_eval`, `eval.rs:150` : unité de 6 Might à 6, environ 27 sur le plateau, 6 en main), et la pompe perdue aussi si elle décide un combat du tour.
  Le tempo ne l'est pas : rien ne distingue une unité rejouable ce tour d'une unité qui coûte un tour entier.
- **Trouvée seule : presque toujours.** Condition : renvoi (`is_bounce`) d'une unité adverse non jeton, e ≥ 5, runes prêtes adverses < e. Bonus **+1,5**. **Où** : `vod::prior`, à côté de `bounce` (`vod.rs:112-121`).
- Sous le seuil de 3 matchs, à ne pas coder : jetons (7qiD 20:44 h, Xok2 15:05 h ; la note les voit déjà disparaître) ; Deathknell (Xok2 seul ici, `vod_dk` existe déjà) ; ne pas renvoyer une unité qui repioche (uPN5 21:06 b, ZVue 7:53).

## 8. Laisser mourir plutôt que surpayer un sauvetage
- **Pros, 8 matchs** : M8uN 12:05 h, 7qiD 29:47, JzfZ 4:48, AzWT 2:25, h5VK 8:18, _-VP 28:39 (équipement), Om8a-YO 8:38:30, WeXP 41:31.
- **IA** : `vod_lache` (allumée) ne couvre que les unités de coût ≤ 2, et seulement en réponse à une carte. **Trouvée seule : en partie** (fin du tour en cours simulée, pas les runes qui manqueront ensuite).
- Condition à ajouter : unité non clé, sort de coût ≥ à celui de l'unité, et le battlefield reste perdu après le sort (`react_margin` < 0). **Où** : `vod::filtre_reactions`, étendu aux showdowns. Filtre, pas de bonus.

## Écarté
- **Poser ou équiper avant d'attaquer** (klBD 19:42, k6a5 24:13 h, -pCe 2:03) : trouvé par la recherche du tour (5 coups de profondeur, `turn_d`). Sort de combat après l'attaque : `h_ordre`, déjà codé.
- Retirer la pièce moteur : `vod_moteur`, déjà allumé. Étaler contre un balayage, bluff, sideboard, mulligan : preuves insuffisantes, contradictoires ou non exprimables ici.
- **Ordre d'essai conseillé** : `h_menace` et `turn_replan=1` (rien à coder), puis 1 complète, 2, 4, 5. Une règle à la fois, sur graines neuves.
