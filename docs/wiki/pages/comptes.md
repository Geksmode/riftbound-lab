---
titre: Comptes (login et mot de passe)
resume: le petit serveur qui garde les comptes, comment la page s'en sert, ce qui suit d'un appareil à l'autre, choix de sécurité, ce qui n'est pas vérifié
maj: 2026-12-30
sources: serveur/comptes.mjs, serveur/README.md, docker-compose.yml, docker/DEPLOIEMENT.md, riftbound/train/page/compte.js, riftbound/train/verif_comptes.mjs, .github/workflows/docker.yml
---
**Demande (2026-12-30)** : « un système de login mdp simple sans email, juste avec login et mdp ». Décisions de l'utilisateur, le même jour : un petit serveur
Docker à côté du site ; mot de passe oublié = **login + code de secours** donné à l'inscription (le login seul laisserait n'importe qui prendre le compte).

## Le serveur (`serveur/`)
- Un fichier Node sans dépendance, une base SQLite dans un volume. Image `ghcr.io/geksmode/riftbound-lab:comptes` (même paquet que la table et
  le relais : un second paquet serait privé). Montage : `docker/DEPLOIEMENT.md` ; joueur bloqué : `serveur/README.md`. Une seule instance.
- **Même adresse que la table**, sous `/api/` : le cookie de session (`__Host-rb`, HttpOnly, Secure, SameSite=Strict) ne va nulle part ailleurs.
- Mots de passe et codes : scrypt. Sessions : 90 jours sans visite. 10 essais ratés par login et par quart d'heure (30 par adresse). Quelqu'un peut donc
  bloquer un login 15 minutes en se trompant exprès : accepté.
- Limites par compte : 3 000 parties, 300 decks, 60 Mo.

## La page (`page/compte.js`)
- **Sans serveur, rien ne change et rien ne s'affiche** : GitHub Pages, version PC, claude.ai. Elle demande `/api/moi` une fois à l'ouverture ; sans serveur, un
  fichier de la page construite répond « comptes : 0 » (une erreur 404 dans la console faisait échouer le robot du duel).
- Connecté, le compte devient la « base » de la page (`dbh`, comme sur claude.ai et la version PC) pour les decks et les parties.
- **Suivent aussi** (`CPT_CLES`) : versions de decks, bilan, exercices, notes, arts, plans, plans de side, historique des tournois, deck choisi, pseudo. **Restent sur
  l'appareil** (`CPT_ICI`) : match, tournoi et brouillon en cours, analyses. Les réglages d'affichage et de son ne bougent jamais.
- **Coupure** : le navigateur garde une copie, on joue pareil, et ce qui attend (`compte:file`) part au retour.
- **Deux appareils** : la partie la plus avancée gagne, contrôlé par le serveur (un vieil onglet écrasait la suite jouée ailleurs, trouvé par le robot).
  Deck : la dernière écriture gagne. Autres clés changées des deux côtés : réunies.
- **Données de l'appareil** : à la connexion, une case demande si elles entrent dans le compte. Sinon elles sont mises de côté et reviennent à la déconnexion, qui
  retire la copie du compte.

## Vérifié, et pas
`serveur/comptes.test.mjs` (10 tests, à chaque porte) ; robot `verif_comptes` (deux appareils, coupure, oubli, deux joueurs sur un navigateur, anglais) ; `docker-compose.yml` monté pour de
vrai une fois (Caddy, conteneur recréé, politique de sécurité de la page), avec une image de la table refaite pour l'essai. **Pas vérifié** : le montage chez
l'hébergeur, un vrai téléphone, un audit de sécurité par quelqu'un d'autre, beaucoup de joueurs à la fois.
