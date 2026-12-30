# Serveur de comptes

Login et mot de passe, sans email. Decks, parties, notes, plans et arts suivent le joueur d'un appareil à l'autre. Sans ce serveur, la table marche
comme avant et n'affiche rien au sujet des comptes.

## Monter

| | Table | Comptes |
|---|---|---|
| Image | `ghcr.io/geksmode/riftbound-lab` | `ghcr.io/geksmode/riftbound-lab-comptes` |
| Port | 8080 | 8081 |
| Volume | aucun | **`/donnees`, à garder et à sauvegarder** (écrit par l'utilisateur 65532) |
| Copies | autant qu'on veut | **une seule** (SQLite) |

**Règle du serveur mandataire, obligatoire** : même adresse pour les deux, `/api/` vers le port 8081, tout le reste vers le port 8080. Il garde l'en-tête `Host`,
ajoute l'adresse du joueur à la fin de `X-Forwarded-For`, et sert en HTTPS (sinon le cookie de session est refusé, sauf sur `localhost`).
- Tout prêt avec Caddy : `docker compose -f serveur/compose.yml up -d` (en ligne : `RB_ADRESSE=mon.site RB_HTTP=80 RB_HTTPS=443`).
- Traefik, sur le conteneur des comptes : ``traefik.http.routers.comptes.rule=Host(`mon.site`) && PathPrefix(`/api/`)`` et
  `traefik.http.services.comptes.loadbalancer.server.port=8081`.
- nginx : `location /api/ { proxy_pass http://comptes:8081; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; client_max_body_size 4m; }`

Vérifier : `https://mon.site/api/moi` répond `{"comptes":1,"login":null}`, et « Compte » apparaît dans Réglages. Réponse `{"comptes":0}` : la règle
`/api/` manque, c'est la table qui répond.

Variables : `RB_PORT` (8081), `RB_DONNEES` (`/donnees`), `RB_MAX_COMPTES` (2000), `RB_PROXY=0` si aucun mandataire n'est devant (sinon un joueur pourrait
mentir sur son adresse et contourner la limite d'essais).

## Au quotidien
- **Joueur qui a perdu mot de passe et code** : `docker compose -f serveur/compose.yml exec comptes /nodejs/bin/node /app/comptes.mjs --secours <login>` donne un nouveau code. À remettre à la bonne
  personne : ce code ouvre le compte.
- **Sauvegarder** : arrêter le conteneur, copier le volume, relancer. À chaud, copier ensemble `comptes.sqlite`, `-wal` et `-shm` peut donner une copie abîmée.
- **Mettre à jour** : même numéro de version pour les deux images.

## Ce qui est gardé
Login, mot de passe et code de secours hachés (scrypt), sessions (90 jours sans visite), et les données envoyées par la page. Pas d'email, pas d'adresse IP sur le disque.
Un joueur efface tout lui-même : Réglages, Compte, Supprimer mon compte.
