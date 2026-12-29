---
titre: Turnseer, une IA annoncée surhumaine à Riftbound
resume: ce que l'article de Subversion montre et ne montre pas, la méthode qu'on peut en déduire, l'écart avec notre IA, débit du moteur mesuré, plan chiffré avec critères d'arrêt
maj: 2026-12-29
sources: https://subversion.ai/blog/turnseer (texte et 4 images), docs/wiki/pages/ia-apprentissage.md, rust/src/agents.rs, rust/src/outils/valeur.rs
---
**Demande (2026-12-29)** : analyser comment Turnseer obtient un joueur surhumain de Riftbound. Puis, le même jour : « je veux l'implémenter ici » → [auto-jeu](autojeu.md).

## Ce que l'article dit
- Un modèle « généraliste » de jeux de cartes (Magic et Riftbound), jusqu'à **75 %** de victoires contre des joueurs du haut du classement « dans certains formats ». Il joue tout deck.
- **Aucune méthode, aucun coût, aucun nombre de matchs, aucun nom d'adversaire.** Rien n'est vérifiable de l'extérieur à ce jour.

## Ce que les images montrent (lecture de l'image = fait, → = déduction)
| Image | Fait | Déduction |
|---|---|---|
| Courbe | Départ au hasard ; environ 28 000 pas ; l'adversaire de référence est remplacé aux pas 3 350 et 9 300 (« bar → #3350 ») | → apprentissage de zéro contre soi-même, mesuré contre d'anciennes versions de lui-même |
| Courbe | Contre la version 9 300 : 57 à 58 % au repère « meilleur humain » (pas ≈ 14 600), 66 % à la fin, encore en hausse | → environ **59 %** contre ce niveau humain en une manche (64 % en BO3), si les forces se composent ; loin de 75 % |
| Partie de Magic | L'IA s'appelle « gen4 · greedy » | → 4e génération ; joue le coup préféré du réseau, sans doute **sans recherche** |
| Revue | 169 décisions pour 16 tours ; « Skip Accelerate » est une décision à part | → coups découpés en petites décisions, une réponse du réseau à chacune |
| Revue | Coup « Blunder », coût 55,6 points, position à 60 % ; la courbe ne perd que quelques points ensuite, puis monte | → ce coût n'est pas une chute de chances de gagner lisible sur la courbe : ne pas le copier tel quel |

Les repères humains (« débutant », « moyen », « meilleur expert ») sont posés par les auteurs, sans explication.

## Ailleurs, la même recette marche (résumés de recherche, articles non lus : arxiv.org bloqué ici)
- **Hearthstone** (ByteDance, arXiv 2303.05197) : appris de zéro contre soi-même, sans recherche, bat un joueur du top 10 chinois. Mais un agent de cette
  famille s'est révélé très exploitable à un autre jeu de cartes (arXiv 2404.16689).
- **Generals.io** (arXiv 2606.23348) : transformer, gradient de politique, seule récompense victoire ou défaite, 7 jours sur 4 GPU, premier du classement.
- **Stratego** (Ataraxos, arXiv 2511.07312) : 16 H100 pendant une semaine, 163 millions de parties selon un article de presse, recherche ajoutée au moment de jouer.
- **Comparaison de méthodes** (arXiv 2502.08938, 5 600 entraînements) : à information cachée, un gradient de politique simple (PPO) n'est pas battu par les méthodes plus savantes.

## Écart avec notre niveau 8
| | Turnseer (déduit) | Niveau 8 |
|---|---|---|
| Choix du coup | politique apprise | recherche du tour, règles à la main |
| Valeur | apprise en jouant contre soi | apprise sur 92 000 parties d'un joueur glouton, qui ne prévoit qu'un tour |
| Main adverse | implicite, apprise | tirée au hasard, sans rien déduire des coups adverses ; ne bluffe pas |
| Volume | non dit | 92 000 parties |

## Mesures du 2026-12-29 (moteur `3197b22577-rust`, machine cloud, 4 fils)
- **Débit** (58 decks, joueurs au hasard, 400 parties, graines 990000000) : **541 parties/s, 42 000 décisions/s**. Glouton contre glouton (200 parties) : 40 parties/s.
- **Une partie** entre gloutons : 87 vraies décisions pour les deux joueurs, 8,7 options en moyenne, 66 au plus.
- Donc 1 milliard de décisions (11 millions de parties) = **environ 7 h de moteur** sur 4 fils, réseau non compris. « Trop de parties » ([plan](ia-apprentissage.md)) ne tient plus.
- **Classement des légendes** (gloutons, 180 parties par légende, graines 993000000) : la moitié haute de Turnseer fait 56,2 % ± 2,7 chez nous, l'autre 42,6 % ± 2,7
  (3,6 σ) : accord d'ensemble. À l'intérieur de sa moitié haute, l'accord n'est pas démontré : corrélation 0,24, intervalle à 95 % de -0,04 à 0,51.
- **LeBlanc et Akali contre toutes les autres légendes** (graines 995000000) : au niveau 8, LeBlanc 43,9 % ± 4,6 et Akali 57,0 % ± 4,6 (114 parties chacune) ; gloutons,
  51,2 % ± 2,7 et 65,2 % ± 2,6 (342 parties). Turnseer donne 63,1 % à LeBlanc et ne cite pas Akali dans sa moitié haute (seuil 49,7 %). Notre IA joue donc peut-être mal LeBlanc,
  et nos chiffres Akali contre LeBlanc flatteraient Akali. Les listes de Turnseer sont inconnues, mais l'[auto-jeu](autojeu.md) confirme avec
  **nos** listes : 61,0 % ± 3,2 pour LeBlanc.

## Plan (étape 1 lancée le 2026-12-29 : [auto-jeu](autojeu.md))
Garder le moteur ; apprendre la **politique et la valeur ensemble**, de zéro, contre soi-même. Chaque étape a un critère d'arrêt.
1. **Preuve à petite échelle, sans GPU** : un petit réseau note chaque option légale (critères de `valeur.rs`, cartes, option) ; PPO, récompense ±1, 20 % de parties contre
   d'anciennes versions. Le réseau ne voit que ce que le joueur voit. **Critère** : bat le glouton de plus de 2 σ, sans recherche, en 24 h de calcul. Sinon on s'arrête.
2. **Passage à l'échelle** : GPU loué, réseau à attention (un jeton par carte), les 58 decks et des variantes. **Critère** : bat le niveau 8, `sprt` deux fois (règle 9).
3. **Politique + recherche** : la politique propose les coups et joue l'adversaire dans la recherche du niveau 8. **Critère** : `sprt` contre l'étape 2.
4. **Humains** : seul test qui autorise « surhumain ». Une série de BO3 fixée d'avance contre de bons joueurs, avec intervalle. Prévoir aussi un agent entraîné à le battre.

**Obstacles connus** : (a) `Agent::choose` est appelé au milieu du moteur : grouper les calculs du réseau demande un fil par partie ou un moteur qui rend la main ;
(b) l'IA ne voit pas toutes les cibles légales (`every_choice` est réservé à l'humain) : gardé ainsi, à égalité avec le niveau 8 ; (c) une carte mal modélisée est exploitée à fond par
l'auto-jeu ; (d) à grande échelle, un entraînement sur GPU (PyTorch) serait hors moteur ; l'étape 1 est tout en Rust, sans dépendance.

**Avancement** : étape 1 atteinte (56,0 % ± 1,2 contre le glouton, sans recherche) et étape 3 aussi, sans GPU : politique + simulations bat le niveau 8 (deux `sprt`).

## Ce qu'on ne sait pas
Coût réel de l'étape 2 (débit du réseau non mesuré), taille du modèle de Turnseer, ses decks, son niveau face à un humain hors de ses propres tests, le nôtre face à un bon joueur.
