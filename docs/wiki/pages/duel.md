---
titre: Duel entre amis (room avec code, relais WebSocket)
resume: comment deux joueurs se retrouvent par un code, le relais du serveur, ce qui se passe après une coupure, ce qui est testé et ce qui ne l'est pas
maj: 2026-12-31
sources: riftbound/relais/serveur.mjs, riftbound/train/src.html (« duel entre amis »), rust/src/train.rs (duel_new, match_duel_next), docker-compose.yml
---
**Décidé avec l'utilisateur (2026-12-30)** : le jeu en ligne passe par un serveur WebSocket sur https://rift-observatory.public.bruhie.re/,
« on garde le même système avec le code généré », à la place du pair-à-pair (PeerJS, retiré). Livré avec un `docker-compose.yml` et une
notice pour l'agent qui l'installe : [`docker/DEPLOIEMENT.md`](../../../docker/DEPLOIEMENT.md).

**Relais** (`riftbound/relais/serveur.mjs`, Node, paquet `ws`)
- Il relie deux pages par le code et transmet leurs messages sans les lire ; règles et cartes restent dans les navigateurs. Donc la main
  adverse reste lisible dans la console, comme avant. Rien n'est écrit sur disque. Protocole : en-tête du fichier.
- Adresse : `/ws` sur le site de la page. GitHub Pages et la version PC n'ont pas de relais : elles prennent celui du serveur
  (`relaisURL`). `?relais=` n'accepte que `localhost` / `127.0.0.1` (robots).
- Une room appartient à une clé secrète de l'hôte, la place de l'invité à la sienne. L'hôte coupé garde sa room 10 min.
- Garde-fous : sites autorisés (`ORIGINES`), 1 Mo par message, débit par joueur, nombre de rooms. Pas de limite par adresse IP.

**Après une coupure** : `relaisLien` rouvre le lien seul (il sonde aussi au retour sur la page). L'invité renvoie `hello`, l'hôte répond
`resume` avec tous ses coups, et l'invité compare (`duelRattrape`) : coups de l'hôte manqués joués, coups à lui perdus renvoyés, choix de
préparation renvoyés ; il ne refait toute la partie que si les deux ne se suivent pas (rechargement). `DU.conn` n'existe chez l'invité
qu'une fois à jour : avant, ses coups sont refusés.

**Login du serveur expiré** : le relais ne répond plus ; la page demande `/api/moi`, et si c'est ce login qui répond, le duel le dit et le bandeau s'affiche ([comptes](comptes.md)).

**Vérifié (2026-12-30)** : `riftbound/relais/test.mjs` ; `verif_duel.mjs` avec le relais local, puis à travers la pile Docker (Caddy, page,
relais, CSP réelle, relais redémarré) : mauvais code, hôte absent quand l'invité rejoint, manche 1 entière, sideboard pendant une coupure,
rechargement de l'invité, coup perdu, coups manqués, coupure de l'hôte. **Pas vérifié** : le vrai serveur derrière son proxy TLS (bloqué
depuis le conteneur), deux vrais téléphones, la compilation de l'image `table` (dépôt Debian bloqué ici : la CI la fait), fin d'un BO3
complet, duel BO1. Si l'**hôte** recharge sa page, la room est toujours perdue.

**À l'installation** : tant que le relais ne tourne pas sur le serveur, les duels ne marchent plus nulle part, GitHub Pages compris.

---
# Avant le 2026-12-30 (PeerJS ; le moteur et l'interface décrits ici n'ont pas changé)
**Décidé avec l'utilisateur (2026-10-08)** : room créée par l'hôte avec un code, modes BO1 et BO3 avec les règles de match habituelles ([match.md](match.md)), pas de spectateurs.
Limite acceptée : chaque navigateur fait tourner toute la partie (la main adverse est lisible dans la console).

**Messages de l'ami : ce qui est contrôlé (audit de sécurité du 2026-12-28)**
- Un coup `{t:"in"}` n'est appliqué que si la vue locale attend l'ami (`V.wait === "adversaire"`), avec `n` entier et `op` `act` / `ans` :
  le moteur applique un coup à la décision en cours quel que soit son joueur, donc une page modifiée aurait pu jouer nos coups.
  Robot : `verif_duel.mjs` envoie un faux coup au début de la manche 1.
- `first` (message `first`, arguments de `duel_new` et `new`) doit valoir 0 ou 1 (`jplace`, `rust/src/train/etat.rs`) ; l'état de match reçu
  est vérifié par `match_::check` ; le lecteur JSON rend une erreur sur un texte tronqué. Avant : panique, et en WebAssembly le module restait
  inutilisable jusqu'au rechargement. Test : `rust/tests/entrees_forgees.rs`.
- Pas encore contrôlé : le deck de sideboard de l'invité (message `deck`) n'est pas repassé à `check` par l'hôte.

**Fait et testé (moteur)**
- `train.duel_new(seed, bf0, bf1, first, deck0, deck1, me, names)` : deux places humaines (0 = hôte, 1 = invité) ; les deux navigateurs
  l'appellent avec les mêmes arguments sauf `me`, puis appliquent la même suite d'entrées `act(i)` / `answer(x)` dans le même ordre.
  Vue : champ `me`, `wait: "adversaire"` quand l'autre a la main, coups adverses dans `ai` / `aii`.
  « Reprendre » en duel (règle de table demandée par l'utilisateur le 2026-10-10) : permis tant que le joueur n'a pas passé le focus, c'est-à-dire tant que l'adversaire n'a rien joué depuis et que la décision est encore la sienne ; jamais un « Passer » ni un « Terminer le tour ». La page envoie `{t: "undo", g, n}` (`duelUndoIdx`), les deux moteurs font `undo()` (historique gardé aussi en duel) et coupent les entrées à `n`. Test `cardsets/test_duel.py`, robot `verif_duel.mjs`.
- Correctif nécessaire au duel : `_expand` construit les options pour le joueur qui décide (avant : toujours `ME`), sinon désynchronisation.
- `train.match_duel_next(state)` : préparation d'une manche sans choix d'IA (chooser, first imposé, battlefields permis par place, `bo1_bfs`,
  sideboard, graine). Tests : `cargo test` (deux parties synchronisées jusqu'à la fin, main adverse cachée ; tests de match).

**Interface faite (2026-10-08, agent design, commit `43ddbc7`)** : menu « Jouer avec un ami » (pseudo, deck, « Créer une room » BO1 / BO3 avec
code de 6 caractères sans I L O 0 1, identifiant PeerJS `rbl-<code>`, lien `#room=CODE`, « Rejoindre ») ; poignée de main (commit, moteur, deck
validé) ; préparation des manches avec `match_duel_next` (tirage, premier/second, battlefields simultanés, sideboard commun avec le mode IA) ;
entrées `{t:"in", g, n, op, v}` appliquées dans l'ordre, resynchronisation `sync` ; plateau retourné pour l'invité ; « En attente de <pseudo> » ;
pastille réseau ; reprise de l'invité qui recharge (`resume`, jeton de session) ; REC par manche (`kind:"duel"`, `args`, `inputs` des deux places).
**Vérifié** par `train/verif_duel.mjs` (dans la porte, étape `duel`) : deux Chromium (hôte 1400×900 souris, invité 360×740 toucher), serveur PeerJS
local (`peerjs --host 127.0.0.1 --path /myapp`) : room BO3 par clics, manche 1 jouée jusqu'au bout avec vérification continue (score, tour, plateau,
mains, défausses, runes, une seule main à la fois, « En attente » chez l'autre), manche 2 avec sideboard et battlefield retiré, rechargement de l'invité
et reprise ; 39 contrôles, 2 graines par l'agent et 1 relance par le chef, tous OK.
Pas testé alors : manche nulle, refus de version ou de deck, changement de champion au sideboard.
Les parties de duel ne sont pas rejouées par `train_games` (pas de clé `moves`) : à faire si utile.
**Bugs réels de l'époque PeerJS** : invité bloqué sur « l'hôte prépare le match » (2026-10-08, encodage binaire) ; deux téléphones Android
qui trouvaient la room sans jamais se relier (2026-11-06, réseaux mobiles qui bloquent le pair-à-pair, pas de relais TURN sûr sans
compte). Le relais supprime ces deux causes. Le journal de connexion et « Copier le diagnostic » restent.
