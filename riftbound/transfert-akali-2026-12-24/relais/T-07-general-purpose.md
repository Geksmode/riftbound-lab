---
task_id: T-07
from: general-purpose
to: lead
status: ready
output: ~/.claude/handoffs/riftbound-lab/2026-12-24-akali-ia/T-07-general-purpose.md (seul fichier livré ; script de comptage SCRATCH/t07_count.py ; rien écrit dans le dépôt)
evidence: sources fichier:ligne et URL dans le rapport ; `python3 SCRATCH/t07_count.py` sur 112 journaux j8 donne games 112, jhin_moves 166, jhin_moves_no_later_spend 17, Akali_attacks 135, Akali_returned_same_turn 23, akali_move_no_target 19
done_check: pass
open_questions: Cleave et En Garde sans avis de joueur d'Akali trouvé ; aucun match filmé avec la liste lovestorm exacte ; les critères sur les runes et la main demandent d'ajouter ces données au journal
---

# Comment les joueurs pilotent Akali, Rogue Assassin (après ban du 23/11/2026)

## À savoir avant de coder
- Aucune source ne montre la liste lovestorm exacte (AKALI.md:4). Matchs filmés avec Akali : Vex, Rengar, Seraphine, Diana, une série chacun. « n » = exemples vus, pas une preuve que ça fait gagner.
- Légende : à ton tour seulement, unité en showdown vers la base, redressée si la légende est empowered. Sans Empower elle reste inclinée (cards_unique.csv ; AKALI.md:6).
- Les journaux montrent plays, moves, activates, dégâts, morts, points, révélations. Ils ne montrent pas les runes ni la main (sauf révélation) : les critères marqués [J+] demandent de les ajouter.
- Chemins courts : G = riftbound/gameplans ; F = G/tournois_2026-12/fiches.
- Aucune consigne adressée à un agent repérée dans les fichiers et pages lus.

Format : **règle** | source | statut, n | exception | **compter**

## 1. Tours 1 à 3
- R1. Tour 1 : poser un deux-drop (Lonely Poro, Scuttle Crab). | F/AKALI.md:14,17 | vu en match, 2 vidéos | en second sans deux-drop : passer, Akali au tour 2 (AKALI.md:12, youtubeur) | part des parties où Akali joue une unité de coût 2 à son 1er tour.
- R2. Tour 2 : Jhin ou Kai'Sa. | AKALI.md:18-19 ; G/guide_akali_chateauroux.md:14 | vu en match (Jhin, 1) + youtubeurs | Kai'Sa posée puis runes gardées (AKALI.md:19) | Jhin ou Kai'Sa posé au 2e tour d'Akali.
- R3. Mulligan : garder un corps à 2 et un tour 2 ; rendre Vilemaw et Forerunner. | guide_akali_chateauroux.md:12 ; https://www.shonentcg.com/blog/riftbound-akali-deck-guide ; https://riftcombos.com/champion/akali/ | dit dans des guides | ne pas jeter une main jouable pour chercher Kai'Sa (shonentcg) | [J+] cartes rendues au mulligan.

## 2. Ordre des actions
- R4. Bouger Jhin d'abord, puis dépenser l'énergie et la rune le même tour. | F/Om8aqVenv44.md:14 ; F/P5pMva9QssU.md:11 ; AKALI.md:26 | vu en match, 3+ (erreur relevée klBD, AKALI.md:72) | déplacement fait seulement pour conquérir ou se sauver | déplacements de Jhin sans aucun plays/activates d'Akali ensuite dans le tour. IA j8 : 17 sur 166 (borne basse : un plays ne prouve pas que la ressource a servi).
- R5. Falling Star, Shuriken Flip et Twilight Shroud se jouent avant le showdown. | guide_akali_chateauroux.md:19 | déduit du texte | aucune | le moteur l'impose ; compter Falling Star jouée le tour d'une attaque, avant le move.
- R6. Si un double conquer passe de justesse : équipements d'abord, compter les runes des deux déplacements, puis attaquer. | F/klBDX5vrmpU.md:12 ; AKALI.md:70 | vu en match, 1 (erreur) | Long Sword Quick-Draw peut attendre la réaction | tours perdus à 1 Might près avec Long Sword restée en main [J+].
- R7. Envoyer Scuttle Crab d'abord quand une carte cachée gêne. | AKALI.md:48 ; F/BRa09eIW3H4.md:14 | vu en match 1 + youtubeur 1 | rien à tester : ne pas le sacrifier | attaques sur un battlefield avec carte cachée précédées d'une attaque de Scuttle.
- R8. N'envoyer que ce qui suffit, ne pas tout engager sur une carte cachée. | AKALI.md:75 ; F/-pCeeYs9eqc.md (fiche json 12:20) ; G/pros_2026-12-23/comportements.md:25 | vu en match, 1 Akali (4 matchs toutes légendes) | un seul battlefield à tenir pour survivre : empiler | unités attaquantes en trop (Might retirable sans changer le résultat).

## 3. Jhin
- R9. Avant un gros sort ou une grosse unité : entrer avec Jhin, le sortir par la légende, pour 2 gains (3 avec légende empowered). | F/BRa09eIW3H4.md:10 ; F/Om8aqVenv44.md:13 | vu en match 1 + youtubeur 2 | légende à garder pour sauver Akali | tours avec 2 moves de Jhin suivis d'une carte à 5+ énergie.
- R10. Faire ganker Jhin sur une unité adverse isolée ; ne pas l'exposer face à un balayage. | AKALI.md:24-25 | vu en match (ganker 1 ; balayage = lecture des commentateurs) | aucune citée | moves Jhin battlefield vers battlefield ; unités d'Akali posées sur le même battlefield que Jhin contre Singularity.

## 4. Akali, Deadly Weapon
- R11. Contre de petites unités : Empower, entrer, tirer 2, sortir par la légende, tirer encore. | F/Om8aqVenv44.md:11 ; F/-pCeeYs9eqc.md:13 ; AKALI.md:22 | vu en match, 2 ; guides 2 | battlefield à +1 Might en défense (War Camp) : le tir seul ne suffit pas (klBD:14) ; inutile de payer si le létal est assuré (BRa:13) | % des Empower suivis le même tour d'au moins un tir qui tue ; % des attaques d'Akali suivies d'un retour (IA j8 : 23 sur 135).
- R12. Si elle a tiré et qu'une grosse unité reste : rentrer et céder le point. | F/-pCeeYs9eqc.md:14 ; AKALI.md:23 | vu en match, 1 | la conquête fait piocher ou gagne (AKALI.md:31, klBD) | Akali morte en attaquant alors que la légende était prête (IA j8 : 21 morts le même tour sur 135, sans filtre sur la légende).
- R13. Ne pas la laisser sur un battlefield pendant le tour adverse quand il peut la tuer : la légende ne la sauve pas. | guide_akali_chateauroux.md:62 ; G/tournois_2026-12/regles_ia.md:40-41 | vu en match 1 Akali (12 matchs toutes légendes) | rester fait gagner à la prochaine tenue ; réaction payable en main | morts d'Akali au tour adverse (IA j8 : 65 sur 112 parties ; même mesure Kai'Sa 77, Jhin 40).

## 5. Légende
- R14. Priorité : sortir une unité qui mourrait pour rien, ou libérer le move qui fait piocher Kai'Sa ou marquer. | AKALI.md:29,73 ; F/foPxQjTfd6Q.md:11 ; https://riftboundfrance.fr/en/legendes/akali-rogue-assassin | vu en match 1, youtubeurs 2, guide 1 | ne pas rentrer si la conquête rapporte ou gagne (AKALI.md:31) ; Vilemaw's Lair adverse (AKALI.md:32) | tours d'Akali avec showdown, unité détruite et légende non utilisée.
- R15. La garder tant que la réponse adverse n'est pas vue. | F/BRa09eIW3H4.md:11 | youtubeur, 1 | aucune citée | Retreat activé après les réactions adverses, pas avant.
- R16. Empower la légende seulement si une unité redressée attaque ou tient un second battlefield ce tour. | https://www.shonentcg.com/blog/riftbound-akali-deck-guide ; riftcombos (« tour calme ») ; G/notes_akali_videos.md:30 | guides ; les deux avis diffèrent | ancienne liste : « presque jamais » (notes, Heron) | Empower légende suivi d'un second move de l'unité rentrée (IA j8 : 6 Empower de légende).

## 6. Kai'Sa et unités fragiles
- R17. Kai'Sa accélérée pour conquérir et repiocher quand on est en retard. | AKALI.md:27 ; F/foPxQjTfd6Q.md:12 | vu en match 1 (-pCe 15:05), youtubeur 1 | en tête : la garder à la base (déduit) | pioches Kai'Sa par partie ; Kai'Sa jouée avec acc=True quand le score est inférieur.
- R18. La protéger avant d'attaquer (Guardian Angel, Defy, Discipline) ; ne pas l'exposer sur Void Gate face à des dégâts. | shonentcg ; guide_akali_chateauroux.md:80 | guide ; Void Gate vu dans un match d'un autre deck | aucune | attaques de Kai'Sa sans équipement et mortes ; morts au tour adverse sur Void Gate.
- R19. Lonely Poro seul : il repioche en mourant. | AKALI.md:17 ; texte | vu en match, 1 | aucune | morts de Poro accompagné.

## 7. Shuriken Flip et Flow
- R20. Le jouer d'abord pour le déplacement (Akali ou Jhin), les 2 dégâts en prime. | shonentcg ; G/notes_akali_videos.md:35 | guides ; notes = ancienne liste | tir seul si l'unité adverse meurt | Flip suivis d'un effet de move (tir d'Akali, ressource Jhin, conquête).
- R21. Sur Void Gate : tirer 3 puis rentrer Akali. | F/foPxQjTfd6Q.md:10 ; AKALI.md:30 | youtubeurs, 2 (certitude basse) | conquête utile | Flip sur unité à Void Gate.
- R22. Garder le Flow pour la double conquête de fin (à 6 points). | F/BRa09eIW3H4.md:12 ; F/HBudlluClb0.md:13 | vu en match 1, youtubeur 1 | aucune | victoires dont le dernier tour contient un Flip depuis la défausse.

## 8. Sorts de combat et contres
- R23. Defy pour le sort qui décide le combat ou protège Akali, pas le premier venu. | AKALI.md:34 ; F/Om8aqVenv44.md:12 ; F/-pCeeYs9eqc.md:12 | vu en match, 4 (le mieux établi) | adversaire sans runes pour rejouer : contrer tout de suite (klBD:11) | [J+] coût du sort contré ; Defy joués sur sort à 1 énergie hors combat.
- R24. Long Sword en réaction, ou Quick-Draw avant qu'une carte cachée frappe. | F/P5pMva9QssU.md:14 ; riftboundfrance ; contre : AKALI.md:43 (la poser avant d'attaquer, elle se rattache ensuite, klBD 19:42) | guide + vu en match ; les deux usages existent | létal serré : avant | Long Sword jouée en showdown vs hors showdown, et combat gagné ou non.
- R25. Discipline pour combat + pioche ; ne pas la jouer sur une unité qui meurt avant le combat. | AKALI.md:74 ; F/HBudlluClb0.md:13 | vu en match, 2 | aucune | Discipline dont la cible meurt avant « combat damage » ou perd quand même.
- R26. Not So Fast pour le sort ou la capacité qui choisit l'unité clé. | AKALI.md:39 ; guide_akali_chateauroux.md:22 | avis 1 + partie de l'utilisateur 1 | aucune | [J+] cible du sort contré.
- En Garde : aucune source sur son pilotage (règle de texte : +2 si seule). Cleave : absente de lovestorm, aucun avis d'un joueur d'Akali.

## 9. Runes au tour adverse
- R27. Tenir un battlefield avec au moins une réaction payable (4 runes = Sterak's, ou Discipline + Long Sword). | AKALI.md:41 ; comportements.md:16 | dit (8 auteurs toutes légendes) + 7 matchs toutes légendes | ne pas garder des runes qu'on ne peut pas dépenser (regles_ia.md:57) ; IA : bonus `open` déjà rejeté une fois (regles_ia.md:61), ne pas relancer sans accord | [J+] runes prêtes à la fin du tour quand Akali tient.
- R28. Poser l'unité clé quand on peut aussi payer sa protection, ou quand le plateau adverse est vide. | comportements.md:18 ; https://riftbound.gg/akali-rogue-assassin-guide/ | guide | aucune | [J+] runes prêtes après la pose ; unités adverses à ce moment.
- R29. Adversaire avec runes ouvertes et aucun point urgent : développer à la base. | F/Om8aqVenv44.md:15 | vu en match, 2 (Akali Diana G2, Ornn) | double conquête adverse en vue | [J+].

## 10. Tenir ou abandonner
- R30. Contre un deck qui s'installe (Vex) : contester tout de suite. | F/-pCeeYs9eqc.md (plan) | vu en match, 1 série | Ornn/Diana : voir guide | tours où l'adversaire tient un battlefield avec carte cachée sans attaque.
- R31. Si l'adversaire peut tenir les deux et prendre un tour libre : dépenser removal + Akali maintenant. | F/HBudlluClb0.md:12 | vu en match, 1 | aucune | tours terminés avec 0 battlefield tenu et l'adversaire 2.
- R32. S'il doit vous prendre les deux : empiler, garder une réaction qui pioche, garder Flip pour reprendre. | F/HBudlluClb0.md:13 | vu en match, 1 | balayage adverse | répartition des unités au dernier tour adverse.
- R33. Si tenir coûte une unité clé et l'adversaire n'est pas à portée de gagner : rappeler. | comportements.md:11 ; F/-pCeeYs9eqc.md:14 | articles 3 + vu en match 1 | désaccord à 6-7 points (G/pros_2026-12-23/articles.md:120) | unités clés mortes en tenant avec score adverse <= 5.

## 11. Fin de partie
- R34. À 7 : tenir, ou conquérir les deux le même tour ; une conquête seule fait piocher. | règle 471.1.b ; guide_akali_chateauroux.md:25 | règle | aucune | « draws instead of the final point » par partie (IA j8 : 13 en tout).
- R35. Avant de finir, compter ce que l'adversaire peut marquer. | comportements.md:12 | 3 auteurs, 7 matchs | aucune | défaites au tour adverse alors qu'une unité restée à la base pouvait défendre.
- R36. Avant de conclure qu'il n'y a pas de létale : compter les ressources de Jhin et les bonus de battlefield. | F/-pCeeYs9eqc.md:18 ; F/HBudlluClb0.md:14 | vu en match, 2 | aucune | à tester par recherche de létale.
- R37. Si attendre donne à l'adversaire ses gros corps : finir maintenant. | F/rdofYvksSno.md:13 ; comportements.md:13 | youtubeur + 3 matchs | aucune | tours à létale disponible non jouée.

## Cartes Fury ou Calm après le ban
| Carte | Avis | Source | Force de la source |
|---|---|---|---|
| Falling Star | très forte (dans 95 % des listes) | riftboundfrance ; AKALI.md:45 | statistique de listes + vu |
| Defy, Discipline | dans 31/31 autres listes | G/tournois_2026-12/meta.md:96-97 | listes |
| Guardian Angel | forte : deux ont rendu le board imprenable | AKALI.md:44 | vu en match, 1 |
| Ferrous Forerunner | très fort sans rebond adverse ; mauvais contre Star-Crossed, Rebuke, Kennen violet | F/rdofYvksSno.md:12 ; F/BRa09eIW3H4.md:16 | youtubeurs, 2 |
| Irelia, Fervent (hors lovestorm) | cœur jugé le plus stable avec Blitzcrank | F/xmTQ1e1FJGE.md:5 ; meta.md:108 (5/6 des mieux classées) | avis 1 + listes |
| Charm (hors lovestorm) | utile contre carte cachée ou Faefolk | F/foPxQjTfd6Q.md:13 ; F/HBudlluClb0.md:10 | vu 1 + avis 1 |
| Against the Odds (side) | fort contre les piles | AKALI.md:46 | vu en match, 2 |
| Decree of Focus (side) | +4 contre Fury ; mort sans cible Fury | F/HBudlluClb0.md:11 | vu en match |
| Hush (side) | mieux que Defy contre les sorts à 2 power ou plus | F/xmTQ1e1FJGE.md:9 | avis |
| Defy (matchup) | à sortir contre Rengar | AKALI.md:37 | commentateurs |
| Vilemaw | aucun jugement net trouvé (envisagé contre Kennen, BRa) ; 2/6 des mieux classées | meta.md:121 | listes |
| Akali, Brash (hors lovestorm) | l'aggro Brash « ne tient pas » | F/xmTQ1e1FJGE.md:5 | avis, non éprouvé |

## Vaut seulement pour l'ancienne liste (Stellacorn Herder et Zhonya's Hourglass bannies, docs/vault/Ban list.md:26-27)
- Boucle Herder + légende pour 2 pioches ; Zhonya caché au tour 1 ; mulligan « Herder ET Heron » ; « les points du début ne comptent pas » (notes_akali_videos.md:9-30 ; gameplans.md:9-17). Ne pas coder.
- « Ne pas empower la légende » vient de cette liste : à revérifier (R16).
- Astral Heron reste légal mais n'est pas dans lovestorm ; aucune des 6 mieux classées ne le joue (meta.md:117).

## Questions sans source
Critères précis de mulligan par adversaire ; Targon's Peak ; pilotage d'En Garde ; Cleave ; quand garder la légende pour le tour même face à deux showdowns ; matchups sûrs (aucun bilan ne dépasse 2 écarts-types, G/pros_2026-12-23/articles.md:88).

## Limite des chiffres j8
Comptages sur 112 journaux d'IA contre IA (8 adversaires, 14 chacun), sans intervalle : repères pour voir si un réglage change le comportement, pas des preuves d'erreur.
