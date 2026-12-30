// Service worker de la table (hors ligne et installation). build.sh écrit build/sw.js en remplaçant les deux valeurs
// ci-dessous. Règles : page et fichiers sans version = réseau d'abord, repli sur le cache (jamais une vieille version
// quand le réseau répond, sauf erreur 5xx à l'ouverture d'une page) ; fichiers « ?v= » = cache d'abord ; images et sons = cache puis rafraîchis derrière ; les
// caches des constructions précédentes sont effacés à l'activation. Seules les requêtes GET de ce dossier, sur la même
// origine, sont touchées : les duels (PeerJS, WebRTC) ne passent pas par ici.
const VERSION = "__VERSION__";     // empreinte des fichiers de la construction
const PAGE_VER = "__PAGE_VER__";   // le « ?v= » que la page ajoute à ses fichiers (commit-moteur)
// préfixe propre au projet : sur GitHub Pages, l'origine (donc les caches) est partagée avec les autres projets
const PREFIX = "riftbound-lab-", APP = PREFIX + "app-" + VERSION, MEDIA = PREFIX + "media";
const ROOT = new URL("./", self.location).pathname;
// indispensables pour jouer hors ligne contre l'IA
const ESSENTIAL = ["train.html", "engine.worker.js?v=" + PAGE_VER, "riftbound.wasm?v=" + PAGE_VER, "img/index.json", "atlas/index.json", "vendor/peerjs.min.js"];
const OPTIONAL = ["i18n.js", "alt/index.json", "puzzles.html", "preuve.html", "preuve.json", "sfx/cartes/liste.json", "manifest.webmanifest", "icone-192.png", "icone-180.png",
  ...["guide_akali_chateauroux", "gameplans", "legendes", "notes_akali_videos", "notes_leblanc_videos", "akali-leblanc", "akali-yi", "akali-liste"].map(f => "plans/" + f + ".md")];   // plans de jeu : lisibles sans réseau
const fresh = u => new Request(u, { cache: "no-cache" });

self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(APP);
  await c.addAll(ESSENTIAL.map(fresh));
  await Promise.all(OPTIONAL.map(u => c.add(fresh(u)).catch(() => {})));
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== APP && k !== MEDIA) await caches.delete(k);
  await self.clients.claim();
})()));

// lecture sans « open » : ouvrir un cache effacé le recréerait (ancien service worker encore au travail)
const held = (name, key) => caches.match(key, { cacheName: name });
const keep = async (name, key, res) => { if (res.ok && res.status === 200) { try { await (await caches.open(name)).put(key, res); } catch (e) {} } };

async function cacheFirst(e) {
  const hit = await held(APP, e.request);
  if (hit) return hit;
  const res = await fetch(e.request);
  e.waitUntil(keep(APP, e.request, res.clone()));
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
  if (req.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith(ROOT) || req.headers.has("range")) return;
  if (url.searchParams.has("v")) e.respondWith(cacheFirst(e));
  else if (/\/(atlas|img|hd|alt|sfx|decors)\/.*\.(jpg|jpeg|png|webp|mp3)$/.test(url.pathname)) e.respondWith(media(e));
  else e.respondWith(networkFirst(e, url));
});
