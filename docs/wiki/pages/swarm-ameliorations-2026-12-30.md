---
titre: Swarm d'améliorations du 30 décembre 2026
resume: 7 audits puis 5 lots (moteur, outils, plantage et poids, revue et bilan, parcours et design), ce qui a changé, décisions, ce qui reste
maj: 2026-12-31
sources: CHANGELOG.md (Non publié), rust/tests/regles_a04.rs, riftbound/train/verif_{moteur,bilan,parcours}.mjs
---
Demande de l'utilisateur : « lance une swarm d'agents pour améliorer l'outil sur tous les points, architecture, design, jeu, QOL ». Sept audits en lecture seule
(architecture, vitesse, design, cartes, IA, parcours, tests), puis cinq lots de code relus et notés sur 100. Aucun réglage de force de l'IA n'a changé, donc aucune mesure.

## Fait
- **Moteur** : 17 écarts de cartes et de règles, un test chacun (`rust/tests/regles_a04.rs`), plus Cosmic Vista, Poppy et Safety Inspector. Une condition « When…, if… » se lit au déclenchement,
  plus à la résolution (383.2.a.1). 26 parties de référence sur 312 changent, chacune rattachée à une correction. **Chiffres de simulation d'avant non comparables.**
- **Libellés** : une question du moteur n'affiche plus de clé interne, et deux choix différents n'ont jamais le même texte (`rust/tests/libelles_questions.rs`).
- **Plantage du moteur** : le worker recrée un moteur neuf, la page propose « Reprendre la partie » sans le dernier choix. Avant, plus rien ne répondait jusqu'au rechargement.
- **Porté sur la 0.3.0** (2026-12-31) : `main` a avancé pendant le travail. Elle avait déjà les réseaux de l'IA hors du wasm, l'adresse du moteur par son empreinte, le refus d'un réglage d'IA
  inconnu et le découpage de `src.html` ([audit](audit-architecture-2026-12-30.md)) : sa version est gardée, la nôtre abandonnée.
- **Anciennes parties** : `REGLES` passe à 2 (`rust/src/train/anciennes.rs`). Une partie d'avant se rejoue à l'identique ou s'arrête en nommant la carte dont la règle a changé : 3 054 parties au hasard
  sur 3 200 vont au bout, 0 rejeu faux ; Akali contre LeBlanc 400 sur 400. Pas mesuré sur de vraies parties.
- **Revue et Bilan** : « Jouer autour » compare les deux tours sur la même carte ; « On ne sait pas » pour un tour indécis ; Bilan par niveau et version de Sehuy ; « Ce qui te coûte »
  (`rbt-cout`), coût moyen par adversaire et par tour, intervalle entre parties, rien sous 5 parties ; Conseil en points de chances.
- **Parcours** : Revanche après reprise, Espace et Entrée, double appui sur « Passer » (400 ms), sideboard gardé et modifiable, « Partir du guide », import « Mettre à jour », tournoi à
  l'accueil, vitesse de Sehuy (`rbt-vit`), écrans de téléphone.
- **Outils** : `verif_hd` ne dépend plus d'une attente fixe ; la porte ciblée voit `train/fx/` ; `verif_anglais` lit tous les modules de la page ; le test du serveur PC est dans la porte ; `etat.md` allégée, ancien contenu dans [historique](historique.md).

## Décisions de l'utilisateur (2026-12-30)
- **402.4 à la lettre**, comme Deathgrip (355.8) : sans cible obligatoire légale, une capacité déclenchée est retirée en entier (Janna, Elnuk Herd, Beast Below, Bomb).
- **Forgotten Monument** : pas d'effet de conquête tant qu'on ne peut pas y marquer (471.2.c).
- **Niveau 10 par défaut** en mode Tournoi (clé à part `rbt-nivt`) et sur la version PC (marqueur `pc-niv10`, une seule fois). BO1 et BO3 du site : 6.

## À décider par l'utilisateur
- Règles : effets de Hold à Forgotten Monument avant le 3e tour (471.2.b) ; Tianna Crownguard (471.2.c contre 383.4.c.2.c) ; Riven, Broken Blade sans ennemi à Stun ; Last Caress et 811.1.d.2.
- Restauration d'une sauvegarde qui mettrait à jour un deck plus ancien, au lieu de le garder en double.
- Prévision de combat repliable au téléphone (elle recouvre la base).
- Branche locale `claude/connexion-google`, non commitée : probablement dépassée par les comptes de la 0.3.0. La garder ou non.
- Niveau du tournoi et vitesse de Sehuy : les faire suivre par le compte ? Aujourd'hui ils restent sur l'appareil, comme les autres réglages.
- Retirer les réglages d'IA éteints ; mesurer `niv10@m=96`.

## Leçons
- Trois des neuf derniers défauts n'existaient qu'une fois les lots réunis : relire et tester la **fusion**, pas seulement chaque lot.
- `scrollWidth` arrondit : pour dire qu'un texte tient, mesurer avec un `Range`.
- `main` peut avancer pendant un long travail d'équipe : `git fetch` avant chaque lot, pas seulement au départ.
- `commande | tail` cache le code de sortie : une construction ratée a d'abord été prise pour une réussite.

## Pas vérifié
Vrai téléphone, GitHub Pages, image Docker, vraie panique d'une carte (toutes provoquées par les robots). Force du niveau 10 contre un humain : on ne sait pas.
