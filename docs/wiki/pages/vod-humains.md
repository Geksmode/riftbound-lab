---
titre: Jeu humain dans les VOD (pilote)
resume: tirer des vidéos YouTube commentées comment les humains jouent selon la situation, pour rendre l'IA plus dure ; contrat, méthode, verdict du pilote
maj: 2026-12-10
sources: vidéos YouTube (liste plus bas), transcriptions automatiques lues avec yt-dlp ; plugin watch@claude-video pour les images
---
**Demande (2026-12-09)** : « analyser comment un humain joue selon la situation donnée, s'inspirer de ces plays de toutes
les parties en VOD pour améliorer l'IA ; il faut que les plans soient assez bien faits pour que ça fasse des games plus
dures et plus complexes quand je m'entraîne ». Les decks de l'utilisateur (Akali) ne sont pas le sujet : ce sont les
decks adverses du méta d'après ban.

## Contrat (décidé avec l'utilisateur le 2026-12-09)
- **Livrable du pilote** : fiches « situation → coup → raison » tirées de 10 vidéos d'un seul match, parties d'après le
  ban du 2026-11-23 entre decks du méta ; liste des comportements qui reviennent dans **au moins 3 parties différentes**
  et qui ne sont pas déjà dans les fiches ou les guides (`rust/src/plans_legendes.rs`, `riftbound/gameplans/guides_2026-12-06/`).
- **Critère de fin du pilote** : moins de 5 comportements récurrents nouveaux = on s'arrête et on le dit ; sinon,
  l'utilisateur choisit la suite (casts de Showdown découpés par match, puis codage).
- **Codage (après le pilote)** : une règle à la fois dans le plan de la légende (`prior`, `battlefield`), gardée si elle
  ne fait pas perdre (règle 10, deux tests sur graines neuves) ; l'IA n'est dite « plus dure » que si le paquet de
  règles gardées passe la règle 9 (+2 points, confirmé sur graines neuves).
- **Hors périmètre** : lire l'état complet du plateau dans les images (cartes illisibles : caméra au-dessus d'une
  vraie table en 720p) ; imiter coup par coup ; une scène isolée ne devient pas une règle.

## Ce qu'une VOD de table donne (essai Kai'Sa contre Vex, 401 Games)
- Lisibles : score, battlefields, légendes, coups et raisons des commentateurs (noms de cartes déformés). Cartes posées
  illisibles. Nouveau : battlefield selon le matchup, premier joueur, sideboard.

## Pilote (2026-12-09) : 10 vidéos, transcription seule
- Vidéos (parties d'après ban) : Vanguards Vault 5K (`1vGXVQhd45g`, `G_pYeH54Z-M`, `24nNMlb5o1U`, `vMtEc7lIyL4`),
  Anniversary $9K de Runes & Rift (`tYbMV58uyvM`, `biGuLJ9QOk8`, `tvqDVGYZxDk`, `DpKqOf_-BiU`), Qingdao
  (`BhPume-AcGg`, `OkcuV2FIo0s`). 28 parties, **396 fiches** (46 % certitude haute, 40 % moyenne, 13 % basse), extraites
  par des sous-agents Sonnet. Contrôle sur les images : 4 fiches sur 4 cohérentes (2 confirmées directement).
- Regroupement (au moins 3 parties, dont 2 en certitude haute ou moyenne) : **22 comportements** au seuil, dont 16 déjà
  connus ou tactiques (la recherche les trouve), 2 nouveaux non exprimables (appât, sideboard : l'IA ne sideboarde pas),
  **4 nouveaux codables** : ne pas poser une unité clé sans protection (général, 5 parties) ; removal sur la pièce qui
  produit de la valeur chaque tour (général, 5 parties, cible choisie aujourd'hui par une heuristique de `rust/src/ai/`) ;
  Sett pose Pillaged Armory tôt (4) ; Sett conquiert Monastery of Hirana pour piocher (3). Les deux de Sett viennent de
  deux matchs du même joueur, et Sett n'est pas dans `META`.
- **Verdict selon le contrat : 4 < 5, critère non atteint** sur la transcription seule. Cast français (Katchouze,
  heures 2 à 4) essayé : 6 fiches hautes sur 30, attribution des coups trop floue, mais 19 conseils de matchup.
- **Découverte** : les tournois en ligne de Runes & Rift (Anniversary $9K, [Post-Bans] Tournament 26) sont joués sur
  simulateur : cartes, runes, score et carte jouée lisibles sur l'image. Piste suivante demandée par l'utilisateur.

## Essai simulateur (2026-12-09) : `7ymAtqnpGwE`, Diana contre Kai'Sa
- Une image / 20 s (1024 px) + sous-titres : 67 fiches, 60 % haute ; score, runes, Might, carte jouée lisibles.

## 8 vidéos méta sur simulateur (2026-12-09)
- Vidéos : `tYbMV58uyvM`, `7rICsznP2mU`, `6PxO8WgAleo`, `DpKqOf_-BiU`, `CkWb_skU5ik`, `tvqDVGYZxDk`, `06UXeHm_EUs`,
  `nDbzjC7fVRM` (Anniversary $9K, [Post-Bans] Tournament 26), une image / 20 s + sous-titres anglais, 16 sous-agents
  Sonnet (≈ 4,2 M jetons). **808 fiches avec état, 48 % haute**, 36 parties (matchs bonus compris : Rengar, Kennen,
  Azir, Volibear…). Les images de 1024 px laissent les noms d'unités en jeu illisibles : beaucoup de noms viennent du
  commentaire.
- Regroupement avec le pilote (sans doublons) : 48 parties, 1 072 fiches. **7 comportements nouveaux ou partiels au
  seuil, 6 codables** (rien n'est encore mesuré dans le moteur) :
  1. Sabotage / Decree of Strength : recycler la carte qui peut viser ou contrer l'unité qu'on va jouer (Sett, Rengar ;
     3 parties explicites, 6 révélations). L'IA prend toujours la plus chère (`heur_choose`).
  2. Deathknell : ne pas tuer Glasc Mixologist / Rift Herald (surtout avec Karthus), les renvoyer en main (contre
     LeBlanc ; 4 parties, 2 joueurs). À vérifier d'abord : l'IA tombe-t-elle dans le piège ?
  3. Ne pas poser l'unité clé sans protection quand l'adversaire peut payer un removal (6 parties).
  4. Removal sur la pièce moteur adverse, pas sur la plus grosse (6 parties ; seul Karthus a un bonus dans `value`).
  5. Star-Crossed sur son propre allié menacé ou qui rapporte à nouveau (5 parties).
  6. Laisser mourir une petite unité plutôt que payer un sort pour la sauver (3 parties, toutes moyennes).
- Les attaques ne dépendent pas des runes adverses (81 à 0-1 rune, 79 à 2+). Détail : `recurrents_sim.md` (scratchpad).

## Contrat : codage des 6 règles (2026-12-09, demande « fait les 6 »)
- **Livrable** : `rust/src/vod.rs`, une règle par interrupteur de cfg (`vod_sab`, `vod_dk`, `vod_nu`, `vod_moteur`,
  `vod_sc`, `vod_lache`), éteints par défaut ; `golden.rs` inchangé ; comptage `RB_VOD_LOG=1`
  (`rust/examples/vod_compte.rs`).
- **Contraintes** : règles ne lisant que l'information publique ; bonus de la taille des plans (1,5) ; règle 10 de
  `CLAUDE.md` pour garder une règle à la table (deux `sprt` de non-infériorité 48,5/50 sur graines neuves) ; « plus dur »
  seulement après la règle 9 sur l'ensemble.
- **Hors périmètre** : sideboard, appât, règles sous le seuil de 3 parties.
- **Critère de fin** : pour chaque règle, nombre de situations sur 120 parties méta, verdict des tests (garde / rejette /
  pas testée car trop rare), réglages gardés allumés dans `table_cfg`, porte verte.
- **Comptage** (120 parties méta, `niv8@plan=leg1`, graines 9100000-9100119) : `vod_nu` 61 coups contraires / 137
  situations ; `vod_lache` 15 / 160 ; `vod_dk` 11 / 85 ; `vod_sc` 8 Star-Crossed à plus de 2 alliés ; `vod_moteur` dans
  1 397 décisions ; `vod_sab` 3 situations, 1 choix changé : trop rare (Sabotage seulement chez Rengar), laissée éteinte.
- **Résultat (2026-12-10)** : paquet des 5 autres, `niv8@plan=leg1`, mode `defaut` : **garde** deux fois (192 paires, graines
  9300000, 51,3 % ± 1,0 ; 616 paires, graines 9400000, 50,1 % ± 0,6). Ne fait pas perdre, gain non démontré : l'IA n'est
  pas dite « plus dure ». Allumées à tous les niveaux dans `ai::level_opts` (seul le niveau 8 est mesuré).
