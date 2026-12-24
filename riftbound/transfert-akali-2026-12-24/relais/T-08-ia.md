---
task_id: T-08
from: ia
to: lead
status: ready
output: T-08-ia.md, T-08.diff (réglage h_surprise + test, base ag/final/lab 373890f288), T-08-sonde_pilotage.rs (outil de mesure, à placer en rust/src/bin/) ; copie ag/pilotage/lab, empreinte c3c5c3efaa ; données dans ag/pilotage/out. Rien écrit dans le dépôt.
evidence: rust/src/ai/recherche.rs:1057-1072 (suite suivie tant qu'elle est légale) ; `python3 conf.py` : « s3+s4 +2.6 ± 1.2 (n=150) » ; `python3 jeu.py` : « 128 paires : sans 52.3 %, avec 56.2 %, écart +3.9 ± 4.5 » ; `cargo test --release -j 2 --test surprise` : 1 passed ; golden, replique, selection_suite, sortie : verts
done_check: pass
open_questions: 1. Lancer le sprt de h_surprise (commande au § 4) ? Il touche tous les decks, pas seulement Akali. 2. Règle 9 ou 10 ? Je n'ai pas vérifié si des marques de l'utilisateur correspondent à cette erreur.
---
# T-08 : les erreurs récurrentes du niveau 8 avec Akali

**Une seule erreur récurrente ressort : après une surprise, l'IA continue le plan de tour devenu faux.** Coût estimé +2,6 ± 1,2 points par occasion, 1,6 occasion par partie. Le réglage `h_surprise` la corrige ; en parties entières, **on ne sait pas encore** (+3,9 ± 4,5). Les autres pistes demandées sont écartées ou non démontrées.

## 1. L'erreur
- L'IA choisit tout son tour d'un coup, puis suit la suite « tant que son prochain coup est légal » (`recherche.rs:1057-1072`). « Finir » est toujours légal : une carte adverse, une sortie par la légende ou une pioche ne change rien.
- `h_replan` existe (éteint), mais ne voit ni les cartes adverses jouées face cachée, ni mes propres réactions, et change aussi l'ordre des pioches. Mesuré le 22/12 : 50,2 ± 1,2 et 51,6 ± 1,3.

| Graine, tour, score | Ce que l'IA a fait | Recherche neuve | Chances de gagner |
|---|---|---|---|
| 351300039, T11, 5-6 | Shuriken Flip contré, puis Lonely Poro et Scuttle Crab envoyés comme prévu ; battue au tour suivant | Akali vers Targon's Peak | 0 -> 100 % |
| 351000002, T12, 4-7 | finit son tour, Shuriken Flip jouable, l'adversaire gagne en tenant | un autre coup d'abord | 0 -> 78 % |
| 351000005, T11, 4-6 | pose Jhin et finit, Kai'Sa prête à la base | Kai'Sa prend Sunken Temple | +24 à +29 points |
| 351200002, T15, 7-6 | finit son tour, Falling Star jouable | Falling Star sur deux Ravenbloom Student | +36 points |

(Cas choisis parmi les plus nets, pour illustrer ; les moyennes ci-dessous comptent toutes les occasions.)

**Classement par cause** (graines neuves, 96 parties ; une occasion peut avoir deux causes) :

| Surprise depuis le plan | Divergences par partie | Gain du coup neuf |
|---|---|---|
| 1. L'adversaire a joué une carte | 0,64 | +3,8 ± 2,1 (on ne sait pas) |
| 2. J'ai activé ma légende | 0,43 | **+3,1 ± 1,2** |
| 3. J'ai pioché | 0,59 | +2,2 ± 2,1 (on ne sait pas) |
| J'ai joué une réaction | 0,40 | +1,0 ± 1,9 (on ne sait pas) |
| **Toutes** | 1,56 | **+2,6 ± 1,2** |
| Aucune surprise (351200000 seulement) | 2,35 | +0,2 ± 1,1 : chercher à nouveau à chaque coup n'apporte rien |

- Découverte sur 351000000-023 (+6,3 ± 2,4 après surprise), confirmée sur 351200000-047 (+2,9 ± 1,6) et 351300000-047 (+2,3 ± 1,8). Seules les deux dernières comptent dans le tableau.
- Second évaluateur (joueur rapide sans valeur apprise) sur les 150 mêmes positions : +2,6 ± 1,4.
- Somme par partie : +4,0 ± 2,0. C'est un ordre de grandeur, les occasions d'une même partie ne s'additionnent pas vraiment.
- Les trois causes ont la même origine dans le code : un seul réglage, pas trois. Je n'ai pas trouvé de 2e ou 3e erreur distincte démontrée.

## 2. Pistes écartées ou non démontrées
Écart = alternative moins coup joué (négatif : l'IA a raison). 96 parties, graines 351000000-095, 60 mondes neufs par position.

| Piste | Par partie | Mesurées | Écart | Lecture |
|---|---|---|---|---|
| Sortie sur un battlefield sans adversaire (contre rester) | 0,53 | 48 | -3,1 ± 2,0 | pas une erreur démontrée ; seule sur place : -1,4 ± 2,0 (34) |
| Sortie en combat (contre rester) | 1,22 | 48 | **-11,6 ± 2,2** | bien jouée |
| Combat, légende non activée (contre l'activer) | 2,46 | 48 | **-8,2 ± 2,6** | bien jouée |
| Repli vers la base (contre finir) | 0,66 | 48 | **-14,1 ± 3,0** | bien joué |
| Sort ou équipement en combat pas encore gagné (contre passer) | 1,16 | 48 | **-10,6 ± 3,1** | bien joué |
| Le même, combat déjà gagné | 0,08 | 8 | -14,8 ± 8,5 | trop rare |
| Kai'Sa, Akali ou Jhin envoyées seules (contre ne pas les envoyer) | 2,64 | 40 | -3,5 ± 2,1 | pas une erreur démontrée |
| Finir avec une unité clé prenable et rappelable | 0,15 | 14 | -10,6 ± 7,1 | rare |
| Unité posée ici plutôt qu'ailleurs | 2,43 | 40 | **-4,6 ± 2,1** | bien jouée |
| Réaction possible, passée au tour adverse | 2,15 | 48 | -0,9 ± 0,8 | pas une erreur démontrée |
| Finir avec une carte ou capacité jouable | 1,56 | 48 | +2,2 ± 2,2 | on ne sait pas ; c'est là que j'ai vu le plan périmé |
| Premier coup du tour | 6,26 | 40 | +1,0 ± 1,0 | on ne sait pas |
| Réactions avec 12 mondes au lieu de 3 | 1,3 | 32 | +1,4 ± 1,4 | on ne sait pas |

Comptages sans mesure de coût (mêmes 96 parties) :
- **Unités clés** : mortes au tour adverse, Kai'Sa 64 (103 posées), Akali 51 (93), Jhin 29 (84). Mais les envoyer reste le bon choix en moyenne (ligne ci-dessus) : elles ont souvent déjà marqué.
- **Jhin** : 86 tours avec déplacement, 33 finis avec énergie ou rune flottante, dont 17 avec une carte jouable, soit 0,18 par partie.
- **Tours vides** : tour 1 dans 14 parties sur 88, toutes sans deux-drop en main ; presque aucun ensuite (4 sur 87 parties).
- **Runes** : environ 0,7 rune prête par fin de tour (87 parties).
- **Targon's Peak** : 65 tours avec 2 runes redressées, réaction jouable au tour adverse 38 fois, jouée 26 fois.

## 3. Réglage proposé (T-08.diff)
- Clé `h_surprise`, éteinte par défaut : avant de suivre la suite, chercher à nouveau si, depuis qu'elle est choisie, l'adversaire a joué une carte (main ou face cachée), si j'ai joué une carte ou une capacité en réaction, ou si j'ai pioché.
- Ne lit que ce que le joueur voit : nombre de cartes adverses, ma main, mes propres coups.
- **Éteint, rien ne change** : 8 parties de niveau 8 rejouées, journaux et décisions identiques.
- **Temps** : +6 % de calcul sur 128 parties (2 378 s contre 2 244 s, machine chargée). `turn_replan=1` chercherait à chaque coup, sans gain visible hors surprise.
- **Parties entières** (niveau 8, graines 351400000-127, mêmes graines, nombre fixé d'avance) : 52,3 % sans, 56,2 % avec, **+3,9 ± 4,5 : on ne sait pas**. 33 parties changent de vainqueur, 19 en bien, 14 en mal.
- Les joueurs rapides ne peuvent pas mesurer ce réglage en duel : ils choisissent coup par coup, sans suite prévue. D'où les positions et les 128 paires.

## 4. Mesure à lancer (session principale)
```text
cd riftbound/engine && ../../rust/target/release/sprt <graine neuve> "niv8@plan=leg1,h_sortie=1,h_surprise=1" "niv8@plan=leg1,h_sortie=1" defaut
```
Puis un second sprt sur d'autres graines s'il dit « garde ». Commande non essayée par moi.

## 5. Méthode
- 6 premières défaites lues en entier (351000000 à 351000005) avant de choisir quoi compter.
- Règles d'occasion écrites avant chaque mesure (`regle_audit.txt`, `occ.py`, `pos_types2.py`) ; échantillon : les premières positions selon (graine x 1000003 + n x 7919) mod 1009.
- Une position = le coup joué et l'alternative, mêmes mondes, main adverse tirée au hasard, fin de partie par `g:1:h_sortie=1` des deux côtés. Plusieurs alternatives : la meilleure est choisie sur des mondes différents de ceux qui la notent.
- Témoin : au premier coup du tour, où aucun plan n'est périmé, le coup neuf fait -3,2 ± 2,7.
- Audit large au hasard : arrêté à 120 positions sur 356 prévues pour passer aux mesures par type ; -1,4 ± 1,0, aucune erreur générale visible.

## 6. Limites
- Les fins de partie sont jouées par des joueurs rapides, plus faibles que le niveau 8, et le premier évaluateur partage sa note apprise. Une erreur que les deux partagent resterait invisible.
- Les écarts de quelques points ne sont pas exclus pour les pistes « pas une erreur démontrée ».
- Non étudiés : Empower (T-02), mulligan, choix de cible pendant la résolution, cible de la légende quand plusieurs unités sont possibles.
- Consigne « commandes d'une minute environ » : lots enchaînés en arrière-plan, STOP.flag contrôlé entre deux lots ; deux premiers lancements plus longs, arrêtés par leur PID. Plafond de 3 processus dépassé par moments : compilations et tests lancés pendant une mesure.
- Non lancés : porte complète, WebAssembly, table dans le navigateur, autres tests.

Graines utilisées : 351000000-351000095, 351200000-351200047, 351300000-351300047, 351400000-351400127.
