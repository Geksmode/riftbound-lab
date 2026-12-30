// Service worker de la table (hors ligne et installation). build.sh écrit build/sw.js en remplaçant les valeurs
// ci-dessous. Règles : page et fichiers sans version = réseau d'abord, repli sur le cache (jamais une vieille version
// quand le réseau répond, sauf erreur 5xx à l'ouverture d'une page) ; fichiers « ?v= » = cache d'abord ; images et sons = cache puis rafraîchis derrière ; les
// caches des constructions précédentes sont effacés à l'activation. Le moteur et les réseaux de l'IA (les gros fichiers) ont leur cache à eux, gardé d'une
// construction à l'autre tant que leur adresse, donc leur contenu, ne change pas ; les réseaux n'y entrent qu'à leur premier usage. Seules les requêtes GET de ce dossier, sur la même
// origine, sont touchées : les duels (PeerJS, WebRTC) et les comptes (api/) ne passent pas par ici.
const VERSION = "__VERSION__";     // empreinte des fichiers de la construction
const PAGE_VER = "__PAGE_VER__";   // le « ?v= » que la page ajoute à ses fichiers (commit-moteur)
// préfixe propre au projet : sur GitHub Pages, l'origine (donc les caches) est partagée avec les autres projets
const PREFIX = "riftbound-lab-", APP = PREFIX + "app-" + VERSION, MEDIA = PREFIX + "media", MOTEUR = PREFIX + "moteur";
const WASM = "riftbound.wasm?v=__ENGINE__", RESEAUX = "__RESEAUX__".split(" ").filter(Boolean);
const ROOT = new URL("./", self.location).pathname;
// indispensables pour jouer hors ligne contre l'IA
const ESSENTIAL = ["train.html", "engine.worker.js?v=" + PAGE_VER, "img/index.json", "atlas/index.json", "vendor/peerjs.min.js"];
const OPTIONAL = ["i18n.js", "alt/index.json", "puzzles.html", "preuve.html", "preuve.json", "sfx/cartes/liste.json", "manifest.webmanifest", "icone-192.png", "icone-180.png",
  ...["guide_akali_chateauroux", "gameplans", "legendes", "notes_akali_videos", "notes_leblanc_videos", "akali-leblanc", "akali-yi", "akali-liste"].map(f => "plans/" + f + ".md")];   // plans de jeu : lisibles sans réseau
const fresh = u => new Request(u, { cache: "no-cache" });

self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(APP);
  await c.addAll(ESSENTIAL.map(fresh));
  if (!(await held(MOTEUR, WASM))) {
    // adresse versionnée : la copie que la page vient de charger suffit. Demandé pendant que la page le télécharge encore, Chromium casse ce second
    // téléchargement (ERR_CACHE_WRITE_FAILURE) : la page n'inscrit donc ce fichier qu'une fois le moteur chargé, et sinon on passe par le serveur
    const m = await caches.open(MOTEUR);
    await m.add(WASM).catch(() => m.add(new Request(WASM, { cache: "reload" })));
  }
  await Promise.all(OPTIONAL.map(u => c.add(fresh(u)).catch(() => {})));
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== APP && k !== MEDIA && k !== MOTEUR) await caches.delete(k);
  const m = await caches.open(MOTEUR), garde = [WASM, ...RESEAUX].map(u => new URL(u, self.location).href);
  for (const r of await m.keys()) if (!garde.includes(r.url)) await m.delete(r);
  await self.clients.claim();
})()));

// lecture sans « open » : ouvrir un cache effacé le recréerait (ancien service worker encore au travail)
const held = (name, key) => caches.match(key, { cacheName: name });
const keep = async (name, key, res) => { if (res.ok && res.status === 200) { try { await (await caches.open(name)).put(key, res); } catch (e) {} } };

async function cacheFirst(e, name) {
  const hit = await held(name, e.request);
  if (hit && e.request.cache !== "reload") return hit;   // « reload » : la copie gardée était mauvaise (engine.worker.js), celle-ci la remplace
  const res = await fetch(e.request);
  e.waitUntil(keep(name, e.request, res.clone()));
  return res;
}

async function media(e) {
  const hit = await held(MEDIA, e.request);
  const net = fetch(e.request).then(async res => { await keep(MEDIA, e.request, res.clone()); return res; });
  if (!hit) return net;
  e.waitUntil(net.catch(() => {}));
  return hit;
}

async function networkFirst(e, url) {
  const bare = url.origin + url.pathname, name = url.pathname.slice(ROOT.length);
  // la table elle-même (« », index.html, train.html) : la copie de repli est celle de l'installation, cohérente avec
  // le moteur gardé ; on n'y range pas une page plus récente dont le moteur n'aurait pas encore été téléchargé
  const table = name === "" || name === "index.html" || name === "train.html";
  const fallback = () => held(APP, table ? new URL("train.html", self.location).href : bare);
  const net = fetch(e.request, { cache: "no-cache" }).then(async res => {
    if (!table) e.waitUntil(keep(APP, bare, res.clone()));
    // serveur en panne (5xx) à l'ouverture d'une page : la copie gardée, l'erreur seulement s'il n'y en a pas
    return (res.status >= 500 && e.request.mode === "navigate" && await fallback()) || res;
  });
  e.waitUntil(net.catch(() => {}));
  // réseau très lent (plus de 6 s pour une page) : la copie gardée, le réseau finit derrière
  let timer;
  const slow = e.request.mode === "navigate" ? new Promise(ok => { timer = setTimeout(async () => ok(await fallback()), 6000); }) : null;
  net.finally(() => clearTimeout(timer)).catch(() => {});
  try {
    const first = slow ? await Promise.race([net, slow]) : await net;
    return first || await net;
  } catch (err) {
    const hit = await fallback();
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(ROOT) || url.pathname.startsWith(ROOT + "api/") || req.headers.has("range")) return;
  if (url.searchParams.has("v")) e.respondWith(cacheFirst(e, /\/(riftbound\.wasm|reseaux\/[^/]+\.bin)$/.test(url.pathname) ? MOTEUR : APP));
  else if (/\/(atlas|img|hd|alt|sfx|decors)\/.*\.(jpg|jpeg|png|webp|mp3)$/.test(url.pathname)) e.respondWith(media(e));
  else e.respondWith(networkFirst(e, url));
});
