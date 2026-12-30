---
titre: Auto-jeu : apprendre des simulations
resume: faire entrer dans le réseau ce que ses simulations trouvent (réglage etude=), méthode, réserve fixe de décisions étudiées, verdict (aucun gain démontré, réseau plus gros compris ; piste fermée), commandes
maj: 2026-12-30
sources: rust/src/autojeu/etude.rs, rust/src/autojeu/lecons.rs, rust/src/autojeu/ppo.rs, rust/tests/autojeu.rs
---
Suite de l'[auto-jeu](autojeu.md). Piste choisie par l'utilisateur. `etude.rs` : pendant l'auto-jeu, une part `etude=` des décisions est étudiée ; chaque option crédible est simulée dans les mêmes
mondes, et le réseau apprend `p * exp((note - moyenne) / chaleur)` au lieu du seul résultat de la partie. Réglages d'`autojeu apprend` : `etude=0.15 simu=m:8,k:5,t:2,s:0.01
chaleur=0.15 poids=1` ; `etude=0` (défaut) = l'auto-jeu d'avant. Le journal donne le gain par décision étudiée (cible d'une moitié des mondes, jugée sur l'autre).
- **Ce qu'il y a à apprendre** : version 5282 avec simulations contre elle-même sans : 70,5 % ± 2,8 (m=8) et 67,5 % ± 2,7 (m=32), 100 paires `defaut`, les mêmes graines
  730000000 : pas départagés entre eux.

## Premier essai : 12 minutes par réglage (2026-12-30, moteur `51d837eb99-rust`, avant la répartition des dégâts)
Départ : version 10726. 4 cœurs, `pas=0.0003 entropie=0.007`, réseaux seuls contre la 10726, 1 500 paires `defaut`, les mêmes graines 731000000 pour les quatre.

| Réglage | Décisions étudiées | Score |
|---|---|---|
| `etude=0.15 simu=m:8 chaleur=0.15` | 40 958 | 49,7 % ± 0,6 |
| `etude=0.5 simu=m:2 chaleur=0.3` | 143 880 | 50,4 % ± 0,6 |
| comme le premier, `poids=5` | 36 464 | 50,6 % ± 0,6 |
| témoin, auto-jeu simple | 0 | 50,2 % ± 0,7 |

**Aucun ne se détache, ni de l'égalité ni du témoin** : trop peu de leçons, et un duel est trop peu précis pour choisir un réglage.

## Réserve fixe (`lecons.rs`)
Simuler coûte cher, apprendre presque rien : on simule une fois, puis on compare les réglages sur les mêmes leçons. Une partie sur dix n'est jamais apprise ;
le **gain sur le contrôle** dit si le réseau retrouve, sur des positions nouvelles, ce que les simulations trouvent (`somme (p_après - p_avant) * note`).
1. `autojeu etudie <réserve> <minutes> <graine> depart=<poids> etude=0.3 simu=m:2` : ajoute à la réserve (environ 3 Ko par décision étudiée, une graine neuve par appel) ;
2. `autojeu revise <réserve> <sortie.bin> <graine> depart=<poids> passes=3 pas=0.0002 chaleur=0.5` : apprend, affiche le gain après chaque passage.
Ce gain dit seulement que le réseau a appris ; la force se mesure ensuite en duel, **avec simulations**, sur des graines neuves.

### Première réserve : 665 116 décisions étudiées, 71 680 parties (55 min, 4 cœurs, graine 902, version 10726)
- **Il y a à gagner** : 0,0105 par décision en suivant ses simulations (échelle de -1 à 1, moitiés de mondes croisées, donc sans biais).
- **Le réseau n'en retient presque rien** : six réglages (`chaleur` 0,05 à 1, `pas` 0,00005 à 0,001, `paquet` 2048 ou 16384) donnent 0,0010 à 0,0035 sur l'appris,
  0,0001 sur le contrôle. Un quart de la réserve : 0,00006 ± 0,00005 : trop imprécis pour dire si plus de leçons aident.
- **En duel**, réseaux seuls contre la 10726, 2 000 paires `defaut` neuves chacun (734000000, 734010000, 734020000) : 50,3 % ± 0,3, 50,3 % ± 0,3, 50,0 % ± 0,2. **Pas de gain démontré.**
- **Piège : ce gain ne classe pas des joueurs.** La 5282, plus faible, y fait +0,00095 ± 0,00038 : les coups que le départ juge à moins de 1 % n'y comptent pas.
  Il compare des réglages partis des mêmes poids ; pour la force, le duel.

### Deux lots réunis : 1 793 475 décisions étudiées (graines 902 et 903, 3 h de calcul)
| Réglage | Gain sur le contrôle, premier lot appris | Les deux lots |
|---|---|---|
| `passes=3 pas=0.0002 chaleur=0.3` | 0,00011 ± 0,00002 | 0,00015 ± 0,00002 |
| `passes=2 pas=0.001 chaleur=0.3` | 0,00012 ± 0,00003 | 0,00015 ± 0,00002 |
| `passes=2 pas=0.0003 chaleur=0.3 paquet=16384` | 0,00010 ± 0,00001 | 0,00013 ± 0,00001 |
| `passes=2 pas=0.0002 chaleur=1` | 0,00005 ± 0,00001 | 0,00006 ± 0,00001 |

Mêmes 179 399 décisions de contrôle partout (0,0109 possible) : 2,7 fois plus de leçons n'ajoutent que 20 à 40 %. Duels contre la 10726, réseaux seuls, 4 000 paires neuves
chacun (735000000, 735010000, 735020000) : 50,0, 50,1 et 50,5 % ± 0,2 ; le dernier **rejoué sur 12 000 paires neuves (736000000) : 50,1 % ± 0,1**, donc du hasard.
**Verdict : avec ce réseau, apprendre des simulations n'apporte rien de démontré**, très loin des +2 points de la règle 9. Une nuit entière sur le Mac n'est pas conseillée.

### Réseau 2,3 fois plus gros (code : commit `a413d2f`, retiré ensuite)
Couches doublées, départ identique à la 10726 (même score sur 300 paires), même réserve, même contrôle. Seuil fixé avant l'essai : 0,0005 (4,6 % du gain possible).

| Réglage (2 passages) | Réseau actuel | Grand réseau | Duel du grand, 4 000 paires |
|---|---|---|---|
| `pas=0.0003 paquet=16384` | 0,00013 | 0,00015 ± 0,00001 | 50,4 % ± 0,2 (738000000) |
| `pas=0.0002` | 0,00015 | 0,00014 ± 0,00002 | 50,3 % ± 0,2 (738010000) |
| `pas=0.001` | 0,00015 | 0,00016 ± 0,00003 | 50,4 % ± 0,2 (738020000) |

Le premier, rejoué sur 12 000 paires neuves (739000000) : **50,1 % ± 0,1**. **Piste fermée** : ni plus de leçons (x 2,7), ni un réseau plus gros n'y changent rien de démontré.
**Limites** : nouveaux neurones partis du hasard et entraînés sur cette seule réserve ; une autre forme de réseau (cartes qui se regardent entre elles) n'est pas testée, ni le
joueur avec simulations. Moteur d'avant la version 0.2.0.

## Sur l'ordinateur de l'utilisateur
`scripts/entrainer.sh simulations 8`, puis `scripts/entrainer.sh simulations juge`. **Déconseillé en l'état** (verdict ci-dessus ; essayé sous Linux seulement).
