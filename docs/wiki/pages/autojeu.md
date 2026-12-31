---
titre: Auto-jeu : politique apprise contre elle-même
resume: le réseau qui apprend à jouer contre lui-même (départ par imitation, PPO en Rust), le joueur « politique + simulations », les commandes, les mesures et les pièges
maj: 2026-12-30
sources: rust/src/autojeu/, rust/src/bin/autojeu.rs, rust/tests/autojeu.rs
---
**Demande (2026-12-29)** : « l'IA de Turnseer est super performante, cherche comment et pourquoi, et surtout je veux l'implémenter ici », puis « continue jusqu'à battre
le niveau 8 ». Pourquoi cette méthode : [Turnseer](turnseer.md). Les niveaux 1 à 8 ne sont pas touchés.

**Résultat (2026-12-29) : niveau 8 battu**, deux tests séquentiels gardés (règle 9), en réfléchissant moins : 88 ms par décision contre 206 (10 paires). IA contre IA seulement :
rien n'est mesuré contre un humain. **C'est le niveau 9 « Expert » de la table** (décision de l'utilisateur, même jour) ; la version 5282, qui le bat, est le niveau 10 « Maître » ; le Conseil, les exercices et la [revue](revue.md) sont faits par lui.

## Pièces (`rust/src/autojeu/`)
- `vue.rs` : ce que le joueur voit, en nombres. **Jamais la main adverse, une carte cachée adverse, ni l'ordre d'un deck.** Un jeton par carte visible, des sacs (deck restant, défausses,
  bannies), 120 critères généraux, et chaque option décrite par des traits et par les cartes qu'elle cite. Général : aucune carte n'a de code à elle.
- `reseau.rs` : environ 1 million de poids ; une note par option, une valeur de -1 à 1. Calcul et gradient à la main, sans dépendance.
- `agent.rs` : la politique seule. `chercheur.rs` : les options préférées départagées en jouant la suite, politique des deux côtés, dans des mondes tirés au hasard.
- Sur la table : `train::appris`, poids inclus dans les outils, téléchargés au premier usage sur la table (`reseau::LIVRES`, 4 Mo chacun, depuis le 2026-12-30). Dans les outils : « niv9 », « niv10 ».
- `rust/src/outils/imite.rs` : départ appris sur les coups d'une autre IA. `rust/src/outils/ppo.rs` : l'auto-jeu ; seule récompense, gagner. `rust/src/outils/etude.rs` : [apprendre des simulations](apprendre-simulations.md).

## Commandes
Compiler à part avec les instructions du processeur (gain non mesuré) : `RUSTFLAGS="-C target-cpu=native" CARGO_TARGET_DIR=<dossier> cargo build --release --bin autojeu`.
1. `autojeu imite <dossier> glouton 8 600 <graine> passes=3 paquet=1024 pas=0.001` ;
2. `autojeu apprend <dossier> <minutes> <graine> depart=<poids> parties=512 paquet=1024 pas=0.0004 entropie=0.01 garde=20` (relancer la même commande reprend) ;
3. `autojeu duel <paires> <graine0> <A> <B>` ; joueurs : `x.bin`, `x.bin@m=16,k=5,t=2` (avec simulations), `glouton`, `hasard`, `niv8`. Graines sous 1 000 000 000.

**Continuer l'entraînement sur son ordinateur** : `scripts/entrainer.sh 8` (heures) part de la version 1200, prend tous les cœurs sauf un, reprend si on le relance ;
`scripts/entrainer.sh juge` compare au niveau 9. **`scripts/entrainer.sh nuit 8`** continue depuis la 10726 (réglages de la nuit du 29 au 30), `nuit juge` la compare au niveau 10. Un coup d'œil, pas un `sprt` : garder la meilleure de plusieurs versions jugées surestime. Essayé sous Linux et sur le Mac (M5 Pro) ; mode `nuit` compris (nuit du 30 au 31 décembre : [résultats](reglage-simulations.md)).

## Mesures du 2026-12-29 (decks `defaut`, paires appariées, graines neuves à chaque ligne sauf mention)
Imitation du glouton, environ 1 million de décisions, puis auto-jeu : 519 itérations de 512 parties, puis des itérations de 1 024 parties (≈ 12 000 décisions/s, 4 cœurs).

| Joueur A | Contre | Paires, graines | Score de A |
|---|---|---|---|
| imitation seule | glouton | 200, 700400000 | 27,3 % ± 1,8 |
| imitation + simulations (m=16) | glouton | 40, 700500000 | 56,2 % ± 5,4 |
| version 100 / 200 / 300 / 400 / 500 / 600 / 700 | glouton | 150, 700600000 (les mêmes) | 41,0 / 47,0 / 52,0 / 49,7 / 53,0 / 56,0 / 56,0 % ± 2,2 à 2,7 |
| **version 779, sans recherche** | glouton | 600, 701000000 | **56,0 % ± 1,2** : critère de l'étape 1 atteint |
| version 779 | version 500 | 300, 701100000 | 57,8 % ± 1,6 |
| version 1200 | glouton / version 779 | 150, 700600000 / 300, 701300000 | 62,7 % ± 2,5 / 55,0 % ± 1,6 |
| version 100 + simulations (m=16) / version 500 + simulations (m=32) | `niv8` | 30, 700700000 / 60, 700900000 | 41,7 % ± 6,8 / 50,8 % ± 3,5 : on ne sait pas |
| version 779 + simulations (m=32) | `niv8@plan=leg1` (celui de la table) | 60, 701200000 | 52,5 % ± 3,8 : on ne sait pas |
| version 1200 + simulations (m=32) | `niv8@plan=leg1` | 100, 701400000 (taille fixe) | **58,0 % ± 3,3** |
| **la même**, `sprt` n° 1, 58 légendes | `niv8@plan=leg1` | 256, 702000000 | **gardé** (56,2 % ± 1,8 affichés) |
| **la même**, `sprt` n° 2, decks `meta` | `niv8@plan=leg1` | 160, 703000000 | **gardé** (60,9 % ± 2,5 affichés) |
| version 5282, sans recherche | version 1200 | 400, 714082000 | 63,9 % ± 1,4 |
| version 5282 + simulations (m=32) | `niv9` | 200, 714082500 (coup d'œil) | 62,3 % ± 1,8 |
| **la même**, `sprt` n° 1, 58 légendes | `niv9` | 104, 720000000 | **gardé** (62,5 % ± 2,7 affichés) |
| **la même**, `sprt` n° 2, decks `meta` | `niv9` | 112, 721000000 | **gardé** (65,6 % ± 3,1 affichés) |
| **la même**, taille fixe : le chiffre à citer | `niv9` | 200, 722000000 | **60,5 % ± 1,9** |
| version 10726, sans recherche | version 5282 | 600, 727000000 | 55,5 % ± 1,1 |
| version 10726 + simulations (m=32) | `niv10` | 200, 728000000 puis 600, 733000000 (jugées à part) | 52,8 % ± 1,9 puis **51,7 % ± 1,1 : on ne sait pas** |

Réglages des simulations essayés avec la version 500 (50 paires, m=8, coup d'œil) : t=1, 3 ou 4 tours, k=8 options, a=0.1 : aucun ne fait mieux que t=2, k=5, a=0.02.

**Suite sur le Mac de l'utilisateur (même jour)** : `scripts/entrainer.sh`, 14 cœurs, 4 082 itérations de 2 048 parties en 4 h environ ; version = 1200 + itération locale. **La version 5282 bat
le niveau 9** (lignes « version 5282 » et « la même » contre `niv9`, poids figés avant les tests officiels). Contre le glouton (150 paires, 700600000) : 68,7 à 74,0 % de la version 2800 à la 5200, sans hausse nette sur la fin. Niveau 10 « Maître » de la table depuis le même jour (accord de l'utilisateur). **Essai du 2026-12-30** : un seul réglage changé, `pas=0.0002` (0.0005 avant), 5 444 itérations de plus depuis la 5282. La version 10726 la bat réseaux seuls, **pas de façon démontrée avec simulations** : pas de `sprt`, pas un niveau de la table. Contre le glouton, plus de hausse nette (75,7 % en moyenne des versions 6600 à 8600, 75,6 % de 8800 à 10600). Idée suivante, pas commencée : apprendre les coups choisis par les simulations.

Un `sprt` arrêté tôt surestime un peu : pour citer un gain, prendre la ligne à taille fixe. Outils : `sprt` et `exp_search` acceptent un joueur « x.bin@m=32 ».

**LeBlanc** : la version 1200 seule des deux côtés, contre les 57 autres légendes (228 parties, graines 996000000) lui donne 61,0 % ± 3,2, contre 43,9 % ± 4,6 avec le niveau 8, mêmes
listes ; Turnseer annonce 63,1 %. Akali : 55,7 % ± 3,3 contre 57,0 % ± 4,6. **Le niveau 8 joue mal LeBlanc : les chiffres Akali contre LeBlanc mesurés avec lui flattent sans doute
Akali, à remesurer.**

## Pièges trouvés
- **Copie de la partie sur la table** : la première version du niveau 9 perdait ses simulations dès la première copie (réseau seul, sans erreur visible). Vu parce qu'il répondait trop
  vite. Tests `niveau_9_cherche_sur_la_table` et `reprise` ; les `sprt` n'étaient pas touchés, ils ne passent pas par la table.
- **Parties d'avant le 2026-12-10 marquées 9 ou 10** : rejouées et comptées avec le niveau 8 (`saved_level`, `lvlOf` pour les 9 et les 10).
- **Options confondues** : la première vue écrivait les numéros de cartes comme des quantités bornées à 40. « Quelle unité sacrifier », « quel sort contrer » étaient identiques pour le
  réseau. Le test `options_distinctes` le contrôle (0,7 % restants avant la dernière correction, surtout des runes interchangeables).
- **Listes d'options** : le réseau joue avec les listes du niveau 8 (`tous = false`). Avec celles de l'humain, un tiers des options restent confondues (groupes de cibles) et le jeu est plus lent.
- **Copies de partie** : mélanger aussi le deck de runes, donner des compteurs neufs, ne jamais laisser remonter une fin de partie de la copie.
- **« Valeur expliquée » (≈ 0,77)** : surestimée, la cible contient l'avis du réseau. Ne pas la citer comme une qualité de jugement.
- Le glouton et le niveau 8 simulent les réactions avec une copie du vrai adversaire, donc avec sa vraie main : léger avantage pour eux.

## Reste
- Poids livrés : `riftbound/engine/autojeu/v1200.bin` (3,7 Mo, 1 200 itérations, 83 millions de décisions). Rangés par nom de carte : une extension ne les perd pas, une carte
  nouvelle part de ses attributs (test `poids_suivent_les_noms`). De nouveaux poids = un nouveau nom de fichier dans `reseau.rs` (`LIVRES`) et `rust/donnees.txt`.
- `riftbound/engine/autojeu/v5282.bin` : poids de la version 5282 (niveau 10). `v10726.bin` : ceux de l'essai du 2026-12-30, gardés pour un prochain départ (`depart=`). Suite possible : continuer l'entraînement (`entrainer.sh juge` compare encore au niveau 9), remesurer Akali contre LeBlanc.
- Temps dans Chromium (une partie, coups au hasard, graine 7) : au pire 0,44 s par coup, contre 1,8 s pour le niveau 8 ; niveau 10 pas chronométré (même taille de réseau, mêmes simulations). Pas mesuré sur un téléphone.
