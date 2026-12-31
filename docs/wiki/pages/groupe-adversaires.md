---
titre: Auto-jeu : groupe d'adversaires
resume: s'entraîner contre des adversaires variés (niveau 10, versions passées, glouton) au lieu de surtout soi-même ; réglage groupe=, mode varie du script, protocole de l'essai
maj: 2026-12-31
sources: rust/src/outils/ppo.rs, scripts/entrainer.sh, rust/tests/autojeu.rs
---
Suite de l'[auto-jeu](autojeu.md), demande de l'utilisateur (2026-12-31).

**Pourquoi.** L'IA bat sa version d'avant sans mieux battre le niveau 10 ([mesures](reglage-simulations.md)). Pendant la nuit du 30 au 31 décembre, 80 % des parties étaient contre elle-même et 20 % contre ses
versions gardées de la même nuit : **jamais contre le réseau du niveau 10** (5282). Que ce soit la cause est une hypothèse.

**Réglage** : `autojeu apprend ... anciens=0.1 groupe=<poids.bin>:0.2,glouton:0.1`. Parts des parties ; le reste se joue contre soi-même. Les adversaires du groupe n'apprennent pas et jouent sans simulations
(avec, trop peu de parties par nuit). Sans `groupe`, l'entraînement est exactement celui d'avant (trois itérations comparées). Le journal donne le score contre chacun.

| Adversaire | Part |
|---|---|
| soi-même | 50 % |
| 5282, le réseau du niveau 10 | 20 % |
| versions gardées pendant l'entraînement / 1200 / 10726 | 10 % / 5 % / 5 % |
| glouton (à règles, sans réseau) | 10 % |

**Sur le Mac** : `scripts/entrainer.sh varie 8` (départ : la 16961, le niveau 11), puis `scripts/entrainer.sh varie juge` : 4 000 paires contre le réseau du niveau 10, puis 800 contre `niv10` avec simulations,
et le niveau 11 actuel sur les mêmes 800 comme repère. Pas encore lancé sur un Mac.

**Essai court, protocole fixé avant de lancer** (4 cœurs, départ 10726, 35 min chacun, même graine 304) : le groupe contre un témoin (`anciens=0.2`, sans groupe). Critère : chacun, réseau seul, contre la 5282,
8 000 paires, mêmes graines neuves (757000000) ; la 10726 sur les mêmes sert de repère. Aussi contre le glouton. Un essai si court peut ne rien montrer : il sert d'abord à vérifier que tout marche.

**Repères, réseaux seuls** (757000000, mêmes graines) : contre la 5282 (8 000 paires), 10726 **57,4 % ± 0,3**, 16961 **59,0 % ± 0,3** ; contre le glouton (2 000 paires), 78,0 % ± 0,6 et 80,1 % ± 0,6. La nuit du
30 au 31 décembre a donc fait un peu progresser le réseau, d'environ 1,6 point contre celui du niveau 10. Avec simulations, un écart de cette taille ne se voit pas à ± 1,3.

**Avec simulations, ce progrès disparaît** : la 5282 avec les nouveaux réglages (m=32, k=8, s=0.005, t=4, a=0.005, `moy=1`) fait 56,3 % ± 0,9 contre `niv10`, la 10726 56,4 % ± 0,9 (800 paires, mêmes graines
754000000). Le gain contre le niveau 10 vient donc des réglages, pas des nuits. Un réseau meilleur seul ne suffit pas : **juger aussi le groupe avec simulations**.

**Résultat de l'essai court (2026-12-31, règles 0.4.0) : le mode marche, aucun gain visible.** Réseaux seuls, 8 000 paires, mêmes graines (757000000) :

| Version | Itérations | Contre la 5282 | Contre le glouton |
|---|---|---|---|
| 10726, le départ | | 57,4 % ± 0,3 | 78,2 % ± 0,3 |
| témoin, contre elle-même | 235 | 56,9 % ± 0,3 | 77,9 % ± 0,3 |
| groupe d'adversaires | 265 | 57,2 % ± 0,3 | 77,8 % ± 0,3 |

Groupe et témoin : +0,3 ± 0,4, on ne sait pas ; ni l'un ni l'autre ne dépasse le départ en 35 min (une nuit du Mac fait plus de 6 000 itérations). Mesure avec simulations pas faite : à ± 1,3, elle ne
pouvait pas voir un écart si petit.

**Pas fait** : jouer plus souvent contre ceux qui battent l'IA ; un « chasseur » entraîné seulement à la battre ; un entraîneur qui voit les deux mains (l'IA qui joue, elle, ne les verrait pas).
