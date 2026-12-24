# T-13 : règles écrites AVANT tout comptage détaillé et toute mesure (2026-12-24)
Référence = vrais coups de l'IA (niv8@plan=leg1,h_sortie=1). LS = Long Sword. Parties : g1 (371000000-047) et g2 (375000000-047), même liste b1.json.
« issue » = la position est copiée, plus personne ne joue de carte, showdown et chaîne se règlent : unités mortes de chaque côté, contrôle des battlefields, points.
- (a) trop tôt : l'IA joue LS depuis la main à son tour, choix « main », hors showdown, chaîne vide (premier du tour). Position = juste avant.
  A1 (principal) : mêmes coups ensuite, LS retenue en « main » ce tour, permise en réaction ou en showdown. A2 (secondaire) : meilleure suite cherchée sans LS en « main ».
- (b) non jouée : LS proposée hors « main » (focus ou priorité), l'IA passe, et l'issue avec LS est meilleure que l'issue en passant (moins de mes unités mortes, ou plus d'adverses mortes, ou un battlefield de plus pour moi / de moins pour lui, ou points), sans être moins bonne sur un autre de ces points. Dernière décision de ce genre dans le tour, LS pas jouée plus tard dans le tour. Alternative : jouer LS (cible choisie par l'IA).
- (c) pas rattachée : premier choix « main » d'un tour où une LS à moi est en jeu non attachée et équipable, et l'IA ne l'équipe pas de tout le tour. Alternative : l'équiper d'abord (meilleure cible cherchée), suite cherchée.
- (d) runes dépensées : à la fin de mon tour LS en main, aucune autre carte à [Reaction], [Quick-Draw] ou [Ambush] en main, une unité à moi sur un battlefield, et plus de quoi payer LS (2 énergies + 1 Fury), alors que je l'avais au premier choix du tour. Position = premier choix du tour. Alternative : meilleure suite dont chaque coup laisse 2 runes prêtes (ou énergie) et 1 Fury.
- Fin du tour en cours et tour adverse suivant par niv8 n=1,turn_w=3,rep=0 (réactions normales, 3 mondes) ; ensuite niveau 8 allégé. Mondes neufs, communs aux branches. 12 mondes, positions toutes prises, sauf plus de 40 : tirage par (partie*1000003 + décision*7919) mod 1009 croissant, 40 premières.
- Verdict : alternative > +2 erreurs types (par partie) = « mal jouée » (à confirmer sur mondes neufs) ; < -2 = « bien jouée » ; sinon « on ne sait pas ».

## Avenant, écrit après le comptage d'usage de g1 et AVANT toute mesure de fin de partie
Constat : le niveau 8 ne joue jamais LS en « main » (0 sur 38). La règle (a) est donc vide ; 23 des 38 LS sont jouées en réaction sans changer l'issue immédiate.
- (a) remplacée par (a') : LS jouée hors « main » alors que l'issue avec LS = l'issue en passant ou n'est pas meilleure (« - »). Alternative : passer à cette décision, LS permise ensuite. Position = cette décision.
- (m) ajoutée (usage humain : la poser avant d'attaquer) : premier choix « main » du tour, LS jouable, une unité à moi prête à la base. Alternative : jouer LS d'abord puis meilleure suite. Référence : vrais coups. 40 positions au plus.
- (d2) ajoutée, secondaire : comme (d) sans exiger que LS soit la seule réaction. 40 positions au plus.
- 6 questions testées : un écart isolé juste au-dessus de 2 erreurs types doit être confirmé sur mondes neufs avant d'être cru.
