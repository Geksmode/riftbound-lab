---
titre: Auto-jeu : groupe d'adversaires
resume: s'entraîner contre des adversaires variés (niveau 10, versions passées, glouton) au lieu de surtout soi-même ; réglage groupe=, mode varie du script, protocole de l'essai
maj: 2026-12-31
sources: rust/src/autojeu/ppo.rs, scripts/entrainer.sh, rust/tests/autojeu.rs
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

**Sur le Mac** : `scripts/entrainer.sh varie 8`, puis `scripts/entrainer.sh varie juge` (4 000 paires contre le réseau du niveau 10, puis 200 contre `niv10` avec simulations).

**Essai court, protocole fixé avant de lancer** (4 cœurs, départ 10726, 35 min chacun, même graine 304) : le groupe contre un témoin (`anciens=0.2`, sans groupe). Critère : chacun, réseau seul, contre la 5282,
8 000 paires, mêmes graines neuves (757000000) ; la 10726 sur les mêmes sert de repère. Aussi contre le glouton. Un essai si court peut ne rien montrer : il sert d'abord à vérifier que tout marche.

**Repères, réseaux seuls** (757000000, mêmes graines) : contre la 5282 (8 000 paires), 10726 **57,4 % ± 0,3**, 16961 **59,0 % ± 0,3** ; contre le glouton (2 000 paires), 78,0 % ± 0,6 et 80,1 % ± 0,6. La nuit du
30 au 31 décembre a donc fait un peu progresser le réseau, d'environ 1,6 point contre celui du niveau 10. Avec simulations, un écart de cette taille ne se voit pas à ± 1,3.

**Avec simulations, ce progrès disparaît** : la 5282 avec les nouveaux réglages (m=32, k=8, s=0.005, t=4, a=0.005, `moy=1`) fait 56,3 % ± 0,9 contre `niv10`, la 10726 56,4 % ± 0,9 (800 paires, mêmes graines
754000000). Le gain contre le niveau 10 vient donc des réglages, pas des nuits. Un réseau meilleur seul ne suffit pas : **juger aussi le groupe avec simulations**.

**Pas fait** : jouer plus souvent contre ceux qui battent l'IA ; un « chasseur » entraîné seulement à la battre ; un entraîneur qui voit les deux mains (l'IA qui joue, elle, ne les verrait pas).
