# Serveur de comptes

Login et mot de passe, sans email. Decks, parties, notes, plans et arts suivent le joueur d'un appareil à l'autre. Sans ce serveur, la table marche
comme avant et n'affiche rien au sujet des comptes.

## Monter
Service `comptes` de `docker-compose.yml` (racine du dépôt), notice : `docker/DEPLOIEMENT.md`. Image `ghcr.io/geksmode/riftbound-lab:comptes`, port 8081, volume `/donnees` à garder (écrit
par l'utilisateur 65532), une seule instance. Même adresse que la table, sous `/api/`, en HTTPS (sinon le navigateur refuse le cookie de session, sauf sur
`localhost`) ; la dernière adresse de `X-Forwarded-For` doit être celle du joueur.

Variables : `RB_PORT` (8081), `RB_DONNEES` (`/donnees`), `RB_MAX_COMPTES` (2000), `RB_PROXY=0` si aucun mandataire n'est devant (sinon un joueur pourrait
mentir sur son adresse et contourner la limite d'essais).

## Au quotidien
- **Joueur qui a perdu mot de passe et code** : `docker compose exec comptes /nodejs/bin/node /app/comptes.mjs --secours <login>` donne un nouveau code. À remettre à la bonne
  personne : ce code ouvre le compte.
- **Sauvegarder**, serveur en marche : `node comptes.mjs --sauvegarde <fichier>` (« - » : sortie standard). La copie contient les empreintes des mots de passe : droits 600,
  à garder à l'abri. Avec Docker, et pour **restaurer** : `docker/DEPLOIEMENT.md`. Sans Docker : arrêter le serveur, retirer `comptes.sqlite-wal` et `comptes.sqlite-shm`
  du dossier des données, y mettre la copie sous le nom `comptes.sqlite`, relancer.
- **Mettre à jour** : même numéro de version que la table.

## Ce qui est gardé
Login, mot de passe et code de secours hachés (scrypt), sessions (90 jours sans visite), et les données envoyées par la page. Pas d'email, pas d'adresse IP sur le disque.
Un joueur efface tout lui-même : Réglages, Compte, Supprimer mon compte.
