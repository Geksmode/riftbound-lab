# Déployer la table, les duels en ligne et les comptes

Notice pour la personne ou l'agent qui installe Riftbound Observatory sur un serveur. Tout est dans
[`docker-compose.yml`](../docker-compose.yml), à la racine du dépôt.

## Ce qui tourne

| Service | Rôle | Port interne |
|---|---|---|
| `entree` | Caddy : une seule adresse pour la page et le WebSocket (`/ws` → `relais`, `/api/` → `comptes`, le reste → `table`) | 8080 (publié) |
| `table` | page statique, moteur en WebAssembly, images ; la partie tourne dans les navigateurs | 8080 |
| `relais` | WebSocket des duels (`riftbound/relais/serveur.mjs`, Node) : relie deux navigateurs par un code | 8081 |
| `comptes` | login et mot de passe sans email, decks et parties des joueurs (`serveur/comptes.mjs`, Node et SQLite) ; volume `comptes` | 8081 |

**Comment marche un duel** : l'hôte ouvre `wss://<site>/ws` et réserve un code de 6 caractères tiré au hasard ; son ami tape ce code
(ou ouvre le lien `#room=CODE`) et rejoint par la même adresse. Le relais transmet ensuite les coups de l'un à l'autre, sans les
lire. Il n'a ni base, ni volume, ni secret, ni compte.

## Installer

`docker-compose.yml` suffit, le dépôt n'est pas nécessaire. Il faut Docker Compose 2.23.1 ou plus récent.

```bash
RB_PORT=127.0.0.1:8080 docker compose pull
```
```bash
RB_PORT=127.0.0.1:8080 docker compose up -d
```

Pour construire les images depuis le dépôt au lieu de les télécharger :

```bash
RB_COMMIT=$(git rev-parse --short=12 HEAD) docker compose up -d --build
```

Les réglages peuvent aller dans un fichier `.env` à côté de `docker-compose.yml` :

| Variable | Défaut | Sert à |
|---|---|---|
| `RB_PORT` | `8080` | port publié par `entree` (`127.0.0.1:8080` si le proxy TLS est sur la même machine) |
| `RB_ORIGINES` | le site, GitHub Pages, la version PC | sites dont la page peut utiliser ce relais ; à changer si l'adresse du site change |
| `RB_TABLE`, `RB_RELAIS`, `RB_COMPTES` | `latest`, `relais`, `comptes` | étiquettes des images ; versions figées : `X.Y.Z`, `relais-X.Y.Z` et `comptes-X.Y.Z`, le même numéro pour les trois |

## Le proxy TLS devant

Le HTTPS est fait par le proxy déjà en place ; il doit envoyer tout le site vers `entree`. Quatre exigences :

1. **HTTPS obligatoire** : une page en `https` ne peut ouvrir qu'un WebSocket en `wss`.
2. **Laisser passer le WebSocket** sur `/ws`. Traefik et Caddy le font seuls. Avec nginx :
   ```nginx
   location /ws {
       proxy_pass http://127.0.0.1:8080;
       proxy_http_version 1.1;
       proxy_set_header Upgrade $http_upgrade;
       proxy_set_header Connection "upgrade";
       proxy_set_header Host $host;
   }
   ```
3. **Délai d'inactivité d'au moins 60 s** : le relais envoie un battement toutes les 25 s.
4. **Pour les comptes** : garder l'en-tête `Host`, et donner l'adresse du joueur dans `X-Forwarded-For` (Traefik et Caddy le font seuls ; nginx :
   `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` et `client_max_body_size 4m;`). Sans elle, tous les joueurs partagent la même limite
   d'essais de mot de passe. Le proxy doit joindre `entree` par une adresse privée (même machine ou réseau interne).

**La table tourne déjà seule sur le serveur ?** Deux façons de faire :
- remplacer ce conteneur par ce compose, et diriger le proxy vers `entree` ;
- ou garder la table telle quelle, ajouter `relais` et `comptes`, et router `/ws` vers `relais:8081` et `/api/` vers `comptes:8081` dans le proxy (sans `entree`).
  La table doit alors être à jour : une page plus ancienne passe encore par PeerJS.

**Kubernetes ou plusieurs machines** : `relais` doit rester à **une seule instance** (`replicas: 1`, stratégie `Recreate`), car les
rooms sont en mémoire. `comptes` aussi (une base SQLite dans son volume). Deux joueurs reliés à deux instances ne se verraient pas. `table` peut être multipliée. Sonde de
`relais` : `GET /sante` sur le port 8081.

## Vérifier

```bash
docker compose ps
```
`relais` doit être `healthy`. Puis, depuis l'extérieur :

```bash
curl -si --http1.1 -m 5 https://rift-observatory.public.bruhie.re/ws -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==' | head -1
```

| Réponse | Sens |
|---|---|
| `101 Switching Protocols` | tout marche |
| `200` ou `404` | `/ws` arrive sur la table au lieu du relais : le routage manque |
| `426` | le proxy retire l'en-tête `Upgrade` |
| `403` | l'origine est refusée : compléter `RB_ORIGINES` |
| `502` | `relais` est arrêté (`docker compose logs relais`) |

Comptes : `curl -s https://rift-observatory.public.bruhie.re/api/moi` répond `{"comptes":1,"login":null,"si":1}` (sans `si` : image 0.3.0, à mettre à jour), et « Compte » apparaît dans Réglages.
`{"comptes":0}` : `/api/` arrive sur la table, le routage manque.

Vérification complète, un vrai duel joué par deux navigateurs (depuis le dépôt, avec Playwright ; environ 5 minutes) :

```bash
cd riftbound/relais && npm ci
```
```bash
cd riftbound/train && RB_URL=https://rift-observatory.public.bruhie.re/ node verif_duel.mjs /tmp/duel
```

## Sauvegarder les comptes

Le volume `comptes` est la seule chose à garder. `docker compose stop comptes`, copier le volume (`docker volume inspect riftbound_comptes`), puis
`docker compose start comptes`. Une copie faite pendant que le service tourne peut être abîmée. `docker compose down -v` **efface tous les comptes**.

## Mettre à jour

```bash
docker compose pull && docker compose up -d
```

Un duel en cours survit au redémarrage du relais : les deux pages se reconnectent seules et reprennent. Les deux joueurs doivent
avoir la même version de la table ; sinon la page leur demande de recharger.

## Limites connues

- Si l'hôte **recharge ou ferme** sa page, la room est perdue. Si son téléphone se verrouille ou change de réseau, elle l'attend 10 min.
- Chaque navigateur connaît toute la partie : un joueur curieux peut lire la main adverse dans la console. Le relais n'y change rien.
- Pas de limite par adresse IP, seulement un nombre total de rooms et un débit par joueur : une limite par IP se règle dans le proxy.
