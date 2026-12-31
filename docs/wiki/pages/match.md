---
titre: Match BO1 / BO3 et sideboard
resume: déroulé d'un match fidèle aux règles (tirage, premier joueur, battlefields, sideboard) et où c'est codé
maj: 2026-12-29
sources: rust/src/match_.rs, rust/src/train.rs (match_*), Core Rules 485-486, règles de tournoi 403, 407, 601.1.c
---
**Règles appliquées** (texte officiel du dépôt, `riftbound/rules/source/`)
- BO1 (Core Rules 485) : chaque joueur tire **au hasard** un de ses 3 battlefields (485.5) ; une manche.
- BO3 (486) : à chaque manche, chaque joueur **choisit** un de ses battlefields, en même temps que l'autre (486.5) ;
  après une manche gagnée, les deux battlefields joués sont retirés pour le match ; après une nulle, ils peuvent resservir (486.5.a) ;
  2 manches gagnées (486.6).
- Premier joueur (tournoi 407) : manche 1, le gagnant d'un tirage au sort choisit de jouer en premier ou en second (407.1-407.2) ;
  ensuite le **perdant** de la manche précédente choisit (407.4) ; après une nulle, même premier joueur.
- Sideboard (403, 601.1.c) : 10 cartes au plus, cartes valides pour le Main Deck, limite de 3 exemplaires sur deck + sideboard ;
  interdit en manche 1 (403.5) et après une nulle (403.10) ; échange 1 pour 1 (403.4) ; le Chosen Champion peut changer (601.1.c.4) : l'ancien va au sideboard ; pris dans le Main Deck, il faut une carte entrante de plus (403.4.c, décision du 2026-11-29 ; impossible sans sideboard) ;
  runes, légende et battlefields fixes (403.4.b) ; retour au deck enregistré au match suivant (403.8).
- Écart avec la description de l'utilisateur (2026-10-08) : il pensait que le perdant choisit le battlefield ; d'après 486.5
  chaque joueur choisit le sien, le perdant ne choisit que le premier joueur. Règle appliquée : le texte officiel (règle 6 de `CLAUDE.md`).

**Code** : `rust/src/match_.rs` (fonctions pures sur un état JSON), API `train::match_new / match_next / match_record / match_swap`,
`train::new(..., obf=)` pour le battlefield de l'IA ; validation du sideboard dans `train::validate`. Tests de match (`cargo test`).
**Choix de l'IA** : jouer en premier quand elle choisit ; battlefield par son plan, sinon au hasard, sans connaître le tien ; pas de sideboard.
**Interface** (2026-10-08) : section « Sideboard N/10 » de l'éditeur (interrupteur « Ajouter au : Deck / Sideboard », ⇄ entre deck et sideboard,
import / export) ; « Nouvelle partie » : mode BO1 / BO3, tirage au sort, premier ou second, battlefield parmi ceux permis, écran de sideboard
entre les manches (1 pour 1, champion), score « Manche N · toi X – Y IA ». Chaque manche enregistre `obf` et `match {id, mode, game, seed}` ;
`train_games` passe `obf` au rejeu (test discriminant `match_game_replays_faithfully_with_ai_battlefield`).
**Vérifié** par `train/verif_match.mjs` (79 contrôles, vrais clics, 360×740 et 1400×900, dans la porte) : éditeur et sideboard, manche 1 d'un BO3
jouée jusqu'au bout (coups injectés), sideboard, battlefield joué retiré, manche 2 lancée. **Pas testé** : manche 1 gagnée par le joueur,
manche nulle, fin de match, changement de champion au sideboard, « Reprendre » après une fin de manche, base claude.ai réelle.
**Écran « Contre l'IA »** (2026-10-09, à la Smash Bros) : grille des 58 légendes + « ? » (hasard) ; panneaux « Toi » (menthe) et
« IA » (corail), on touche un panneau puis une légende. Chaque légende prend son **deck par défaut** (`train.default_decks` : parmi les
listes de `decks.json` jouables par le moteur, celles avec sideboard d'abord, puis le meilleur classement), le même en BO1 et en BO3.
Chaque panneau a un menu qui ne montre que les variantes de sa légende (tes decks, puis les listes, le défaut en tête avec ★). Une légende sans liste jouable est grisée (« bientôt »). Au 2026-10-09, les 49 légendes en ont une (28 listes récentes, 18 Best-Of d'Unleashed avec cartes bannies depuis, marquées ⚠, 3 Best-Of de Vendetta) ; depuis le 2026-11-06, les 9 de Radiance aussi (Showdowns Sacramento et Orlando), aucune n'est grisée (liste, doutes de transcription
et légendes manquantes : `riftbound/decks/README.md`). Entre deux manches, **l'IA sideboarde** (2026-12-22, `match_::sideboard_ia`) : elle connaît la légende adverse et sa liste habituelle, pas la liste exacte ; test `rust/tests/sideboard_ia.rs` (échanges légaux). L'effet sur les victoires n'est pas mesuré. Robot `train/verif_vs.mjs`
(18 contrôles, 1400×900 et 393×851, vrais clics / toucher simulé) dans la porte ; test `default_deck_per_legend_for_the_vs_screen`.
**Changement** : en BO1 la graine d'une manche vaut donne × 10 + 1 : une « Donne N » ne redonne plus la partie d'avant ce changement.

## Préparation d'une manche de BO3 en deux étapes (2026-11-24)
Demande de l'utilisateur (comme RiftAtlas) : d'abord le battlefield, puis le tirage au sort / qui commence, au lieu des deux
dans la même fenêtre. Conforme aux Core Rules : battlefields mis de côté et choisis selon le mode (113, 486.5) avant l'ordre des
tours (115). Étape 1 : les battlefields permis en grandes cartes, « Au hasard », « Continuer » (`#pNext`). Étape 2 : rappel du
battlefield (« Changer » ramène à l'étape 1), tirage ou perdant de la manche précédente (407), « Lancer la manche ». Une seule
étape si un seul battlefield reste permis. `prepRender` / `MATCH.pick.step` dans `src.html` ; robots `verif_match.mjs`,
`verif_anglais.mjs`. Le BO1 tire les battlefields au hasard (485.5) et n'a pas cet écran ; le duel entre amis garde sa préparation.

## Mode Tournoi (2026-12-22)
Demande de l'utilisateur, pour s'entraîner dans les conditions de Châteauroux. Ses choix : bouton « Tournoi » à côté de BO1 et BO3, 3 à 9 rondes
(5 par défaut), adversaires tirés selon **la méta seule** (avec remise, Akali comprise), guide consultable avant la manche 1 et entre les manches.
- **Code** (`src.html`) : `tourStart`, `tourPlay`, `tourOpen`, `tourSync` ; clé `rbt-tour`, un seul tournoi ; niveau à part `rbt-nivt`, 10 au départ. L'adversaire et la donne sont écrits dès le
  tirage : fermer la page ne les change pas. Liste figée au départ. Le moteur ne voit qu'un BO3 normal ; `match.tour` marque la partie.
- **« Reprendre »** (demande de l'utilisateur) : le dernier coup seulement, comme contre un humain (`tourUndo`). Règle du duel : ni « Passer », ni
  « Terminer le tour », ni après une décision de l'IA ; pas deux reprises de suite, ni après un rechargement.
- **Aides coupées** (`strict()`) : « Conseil », « Plan contre », « Plans » pendant la manche, annulation d'une concession ; « Trouver mes
  erreurs » et « Revoir » seulement après le match. « Erreur de l'IA » reste (règle 10). La prévision de combat reste aussi.
- **Méta** : `riftbound/decks/meta_parts.json` (45 légendes, 1 177 listes), seul fichier à remplacer quand la méta est refaite ; `build.sh` refuse un nom inconnu.
- **Guide** : `riftbound/gameplans/guide_akali_chateauroux.md`, fiche « Akali : guide d'après ban » de « Plans ». Le robot vérifie que chaque échange de
  sideboard est possible avec la liste lovestorm et 1 pour 1 ; aucun échange n'est testé en parties.
- **Temps de réflexion (2026-12-29)** : `tourTick`, chaque seconde quand c'est au joueur, page et table visibles, sans fenêtre ouverte ; `REC.think`, copié
  dans `rbt-tourms` (manche relancée ou page rechargée : le temps reste). Repère de 30 min : la moitié des 60 min recommandées (604.1). Il avertit, il ne coupe
  rien ; la préparation et le sideboard ne sont pas comptés ; sur téléphone, le compteur est caché, l'avertissement reste. La fin du temps (408) n'est pas jouée :
  il faudrait le moteur, choix de l'utilisateur du 2026-12-29.
- **Bilan et historique (2026-12-29)** : chaque ronde garde ses manches (`r.g` : partie, premier joueur, gagnant, points, moteur, temps). Un tournoi fini ou
  abandonné va dans `rbt-tours` (`tourArchive`, `tourFile`) avant d'être remplacé ; si l'écriture échoue, rien n'est effacé. « Mes tournois » : écran de départ,
  fin de tournoi et Bilan. Cumul par légende adverse, en rondes, séparé par légende jouée, niveau et version de l'IA ; versions inconnues ou mélangées : des
  comptes sans taux. Une ronde arrêtée en cours ne compte pas : abandonner en perdant embellit le cumul (écrit sur la page).
- **Forme vérifiée** (`tourOK`) à chaque lecture : une sauvegarde restaurée n'est pas sûre, et `bkClean` ne neutralise que « < », pas les guillemets.
- **Vérifié** par `verif_rondes.mjs` (1400×900, 393×851 et 375×667 au toucher simulé, anglais) : reprise après rechargement, manches perdues par
  « Concéder », rondes gagnées par résultat injecté. **Pas testé** : un tournoi joué en entier à la main, une ronde nulle, le stockage plein.
