# Contrat : cinq outils repris d'UltraRift et Rift Duels (2026-12-10)

Décisions de l'utilisateur (grilling, Q1 à Q12, « oui à tout »).

## Livrables
1. **Bac à sable** (menu « Bac à sable »)
   - Les deux camps sur un écran, les deux mains visibles, Reprendre, Conseil.
   - Chaque camp : Humain ou IA (niveau 1 à 8).
   - Préparation : mains de départ et ordre du dessus du deck.
   - Éditeur de plateau, par camp : main, dessus du deck, base, unités sur chaque battlefield, runes prêtes / épuisées,
     défausse, points, joueur actif (la partie démarre en phase principale de ce joueur). N'importe quelle carte
     modélisée du catalogue ; jamais une carte bloquée (règle 4). Équipements attachés : seulement si simple, sinon
     hors périmètre. Dégâts marqués et bonus temporaires : hors périmètre.
   - Nouvelle fonction moteur (Rust) de mise en place, testée.
   - « Partager cette position » (lien) et « en faire un puzzle » (camp qui doit jouer, verdict par l'IA).
2. **Liens de partage** : deck (`#deck=`) et replay (`#replay=`), contenu compressé dans l'adresse ; au-delà
   d'environ 8 000 caractères, proposer le fichier. Lien de deck : aperçu dans l'éditeur, « Enregistrer dans mes
   decks », rien écrasé sans question, cartes bloquées signalées. Lien de replay d'un autre moteur : avertir, rejouer,
   s'arrêter au dernier coup fidèle s'il décroche.
3. **Page « preuve »** (`preuve.html`, FR / EN, lien depuis le menu) : chiffres générés par un binaire Rust au build
   (cartes modélisées / total, cartes bloquées nommées, tests, parties de référence, fuzz, version du moteur et commit),
   chaque chiffre avec sa commande. Pas de tests de mutation.
4. **Puzzles partageables** : bouton « Partager » sur chaque exercice ; le lien contient la partie jusqu'à la décision ;
   verdict 8 calculs ± erreur, Voir la suite, Réessayer. Pas de puzzle du jour.
5. **Jouer en un clic** : une carte avec une seule façon d'être jouée et sans question de paiement se joue au premier
   clic ; sinon menu inchangé (choix de la rune gardé). Option « Affichage » pour revenir au menu ; activé par défaut.
   Appui long au doigt : fiche, comme avant.

## Contraintes
- `CLAUDE.md` du dépôt : règle 4 (cartes bloquées), règle 6 (règles au plus près, citées), règle 7 (« testé » seulement
  de bout en bout ; robot ≠ vrai téléphone), même graine = même partie, pas d'ordre de HashMap.
- Moteur : la partie normale ne change pas (`golden.rs` identique, empreinte inchangée).
- Français et anglais pour tout texte affiché.

## Hors périmètre
- Serveur, comptes, classement, puzzle du jour, tests de mutation, dégâts marqués et bonus temporaires dans l'éditeur.
- Mise en ligne (fusion sur `main`) sans l'accord de l'utilisateur. PR en brouillon seulement.

## Critère de fin
- `scripts/verifier.sh tout` vert sur le code final.
- Un robot navigateur par fonction (1400×900 souris et 393×851 toucher simulé, plus l'anglais), cas difficiles compris :
  deck avec carte bloquée, replay d'un autre moteur, puzzle ouvert sans la partie dans le navigateur, carte à deux
  façons d'être jouée, carte avec choix de rune, bac à sable joué jusqu'à un point marqué.
- Tests Rust de la mise en place du bac à sable (état invalide refusé, même mise en place = même partie).
- Wiki : page état, index, log, mémoire de la table à jour ; `python3 scripts/wiki_lint.py` vert.
