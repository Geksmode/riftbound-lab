---
titre: Auto-jeu : apprendre des simulations
resume: faire entrer dans le réseau ce que ses simulations trouvent (réglage etude=), méthode, commandes, mesures, ce qui reste à mesurer
maj: 2026-12-30
sources: rust/src/autojeu/etude.rs, rust/src/autojeu/ppo.rs, rust/tests/autojeu.rs
---
Suite de l'[auto-jeu](autojeu.md). Piste choisie par l'utilisateur. `etude.rs` : pendant l'auto-jeu, une part `etude=` des décisions est étudiée ; chaque option crédible est simulée dans les mêmes
mondes, et le réseau apprend `p * exp((note - moyenne) / chaleur)` au lieu du seul résultat de la partie. Réglages d'`autojeu apprend` : `etude=0.15 simu=m:8,k:5,t:2,s:0.01
chaleur=0.15 poids=1` ; `etude=0` (défaut) = l'auto-jeu d'avant. Le journal donne le gain par décision étudiée (cible d'une moitié des mondes, jugée sur l'autre).
- **Ce qu'il y a à apprendre** : version 5282 avec simulations contre elle-même sans : 70,5 % ± 2,8 (m=8) et 67,5 % ± 2,7 (m=32), 100 paires `defaut`, les mêmes graines
  730000000 : pas départagés entre eux.
- **Gain de force : pas encore mesuré.** Débit : environ 40 décisions étudiées par seconde sur 4 cœurs (m=8, machine partagée).
