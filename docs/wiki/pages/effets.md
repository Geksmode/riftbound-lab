---
titre: Effets et scènes de match
resume: animations du plateau, scènes de tournoi, BO3 et duel, sons des scènes ; règle « pas slopesque », socle FX, comment en ajouter un, ce qui est vérifié
maj: 2026-12-31
sources: riftbound/train/fx.js, riftbound/train/fx/, riftbound/train/sfx/scene/, riftbound/train/verif_effets.mjs, riftbound/train/verif_scenes.mjs
---
Demandes de l'utilisateur (2026-12-24) : des effets et des animations pendant les matchs ; des scènes pour le tournoi (« Légende A vs
Légende B », lancer de pièce), aussi dans le duel entre amis, avec des sons. Page seulement, moteur inchangé.

## Règle de style : « il ne faut pas que ça soit slopesque »
Une première version (lames dessinées, étoile de choc, étendard, spirale, rubans, confettis) a été refaite. À garder pour tout nouvel effet :
- **Ce qui bouge est l'objet réel** : la carte, son illustration, le chiffre, le liseré. Aucun symbole inventé, ruban, voile de couleur ni éclat.
- **Une seule idée par évènement.** « Un humain exigeant l'enlèverait-il ? » Si oui, on l'enlève.
- **Le poids vient du temps** : départ vif, arrêt net, 60 à 90 ms immobile à l'impact, retour calme. Seule la pièce rebondit.
- Fréquent = presque invisible (tour adverse, runes, déclenchements) ; rare = ample (mort, victoire, début de match).

## Socle (`fx.js`, global `FX`)
- `show()` reconstruit le plateau à chaque étape et une fois de plus en fin de `pump` : une animation posée sur une carte était coupée.
  Mesuré sur une partie (graine 4, ordinateur) : 94 sur 113 sans la reprise, 11 avec, dont 10 sur un petit score masqué. `FX.anim` et
  `FX.cls` prennent une **fonction** qui retrouve l'élément ; `FX.rebind` reprend l'animation à son avancement.
- `FX.before` (places avant le rendu) puis `FX.run` (différence des deux états) émettent : turn, showdown, sdend, cast, resolve, play, attach,
  death, leave, move, damage, heal, might, buff, stun, empower, exhaust, ready, draw, discard, runes, xp, conquer, point, over ; `start` pour
  l'ouverture d'une partie simple. Rien à une reprise de coup. En replay, seules les petites animations de `fxRun` jouent.
- **Carte glissée** (retour de l'utilisateur, 2026-12-24 : « bizarre ») : elle repartait de la main après le lâcher, tournait en vol et disparaissait un
  instant. Elle reste maintenant où on la lâche, gagne sa place droit, puis se couche si elle entre épuisée. **Leçon** : regarder un vrai film du geste
  (glisser compris), pas seulement des images figées d'évènements forcés.
- Cartes en vol : couche `#fxLayer`, jamais cliquable. Une exception dans un effet est rattrapée (`fxSur`) : jamais une « erreur du moteur ».

| Module (`fx/`) | Ce qu'on voit |
|---|---|
| `cartes` | vols main → place, base ↔ battlefield, deck → main, défausse, bannies ; dos pour l'adversaire |
| `combat` | les camps chargent et s'arrêtent au contact ; liseré de conquête ; score en compteur ; « Point de match » |
| `impacts` | entaille selon les dégâts, carte tranchée à la mort, étourdie mise de travers |
| `sorts` | carte en grand, un trait vers la cible (allure et couleur du domaine), carte contrée grisée |
| `moments` | ouverture d'une partie simple (1,5 s, tout l'écran, devant la main de départ, qui ne prend aucun toucher pendant ce temps ; minuscule et cachée derrière du 28 au 31 décembre), « À toi », fin de partie, runes |
| `gestes` | inclinaison au survol, carte tenue qui penche, mire de cible, boutons |
| `tournoi-a`, `tournoi-b` | scènes `vs`, `piece` ; `manche`, `champs`, `ronde`, `bilan` |

## Scènes (`FX.scene`)
Plein écran, l'une après l'autre, passées d'un toucher ou d'une touche. Elles **montrent un résultat déjà connu** : la pièce affiche `nx.roll`
du moteur (407.1, le gagnant choisit ensuite s'il commence). Ce sont les seuls effets qui font attendre : `launchGame` et `duelStartGame`
attendent la fin de `champs` (2 s au plus) ; en duel les coups de l'ami attendent aussi, rien ne passe par le réseau. Un voile de 350 ms après la
scène avale un toucher de trop. Tournoi et BO3 : toutes (fiche et bilan en tournoi seulement) ; duel : `vs`, `piece`, `champs`, puis en BO3 `manche` et la
fiche de fin. Jamais à une reprise.
**Sons** : `racine.son(nom, ms)`, vrais enregistrements Kenney (`sfx/scene/`, 16 fichiers, CC0) ; le pic du son tombe à l'instant `ms`. Niveaux réglés à la
mesure, **pas à l'oreille**.

## Images nettes (2026-12-25, « les images sont pas en HD […] ils sont flou »)
Tout ce qui s'affiche en grand passe par `artHD(nom)` : `hd/<nom>.webp` (1 111 cartes et jetons, 55 Mo ; WebP qualité 80, choix de
l'utilisateur du 2026-12-29 à la place de l'AVIF, pourtant plus léger ; 520 px de large, 744 pour les légendes, 726 x 520 pour les battlefields), posée par-dessus la vignette de `atlas/` tant qu'elle n'est pas arrivée ou hors ligne. Les cartes de la partie (~60, environ 3 Mo) sont demandées
d'avance (`hdPrecharge`). Nouvelle extension : `python3 riftbound/train/hd.py` (réseau vers `cmsassets.rgpub.io`), `--verifier` dit ce qui manque.
Un battlefield agrandi (`agrandi`, `lieuHD`) s'affiche à l'endroit, en paysage ; avant, c'était la vignette de 200 px couchée sur le côté. En 520 px
partout, `verif_hd` échouait (légendes ×2,06 et battlefields ×1,78 au téléphone).
Reste agrandi 1,4 fois : la scène `vs` au téléphone (densité 2,6), l'image officielle n'est pas plus grande. Contrôle : `verif_hd.mjs`.

## Réglages
Menu ♪ : « Animations des cartes » (`rbt-anim`, coupe tout) et « Effets de match » (`rbt-fx`). Mode sobre du système : rien.

## Vérifié, et pas
Robots `verif_effets.mjs` (évènements, survie, couche vide, clics, mise en page, secret, réglages) et `verif_scenes.mjs` (préparation d'un tournoi par clics,
ordre, pièce = tirage du moteur, touchers de trop, erreurs) ; `verif_duel.mjs` contrôle les scènes des deux côtés. **Pas vérifié** : vrai téléphone,
son à l'oreille, fluidité, un tournoi joué en entier, un vrai sort contré.
