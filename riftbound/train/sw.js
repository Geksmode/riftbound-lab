// Service worker de la table (hors ligne et installation). build.sh écrit build/sw.js en remplaçant les valeurs
// ci-dessous. Règles : page et fichiers sans version = réseau d'abord, repli sur le cache (jamais une vieille version
// quand le réseau répond, sauf erreur 5xx à l'ouverture d'une page) ; fichiers « ?v= » = cache d'abord ; images et sons = cache puis rafraîchis derrière ; les
// caches des constructions précédentes sont effacés à l'activation. Le moteur et les réseaux de l'IA (les gros fichiers) ont leur cache à eux, gardé d'une
// construction à l'autre tant que leur adresse, donc leur contenu, ne change pas ; les réseaux n'y entrent qu'à leur premier usage. Seules les requêtes GET de ce dossier, sur la même
// origine, sont touchées : les duels (WebSocket) et les comptes (api/) ne passent pas par ici.
// Site entier derrière le login d'un serveur : sa session finie, ce login répond à la place de n'importe quel fichier. Jamais rangé dans un cache ; la
// copie gardée sert à sa place, sauf quand le joueur demande à se reconnecter (« ?connexion », bandeau de compte.js).
const VERSION = "__VERSION__";     // empreinte des fichiers de la construction
const PAGE_VER = "__PAGE_VER__";   // le « ?v= » que la page ajoute à ses fichiers (commit-moteur)
// préfixe propre au projet : sur GitHub Pages, l'origine (donc les caches) est partagée avec les autres projets
const PREFIX = "riftbound-lab-", APP = PREFIX + "app-" + VERSION, MEDIA = PREFIX + "media", MOTEUR = PREFIX + "moteur";
const WASM = "riftbound.wasm?v=__ENGINE__", RESEAUX = "__RESEAUX__".split(" ").filter(Boolean);
const ROOT = new URL("./", self.location).pathname;
// indispensables pour jouer hors ligne contre l'IA
const ESSENTIAL = ["train.html", "engine.worker.js?v=" + PAGE_VER, "img/index.json", "atlas/index.json"];
const OPTIONAL = ["i18n.js", "alt/index.json", "puzzles.html", "preuve.html", "preuve.json", "sfx/cartes/liste.json", "manifest.webmanifest", "icone-192.png", "icone-180.png",
  ...["guide_akali_chateauroux", "gameplans", "legendes", "notes_akali_videos", "notes_leblanc_videos", "akali-leblanc", "akali-yi", "akali-liste"].map(f => "plans/" + f + ".md")];   // plans de jeu : lisibles sans réseau
const fresh = u => new Request(u, { cache: "no-cache" });

// Le login du serveur à la place du fichier demandé ? Une redirection (à l'ouverture d'une page, ou vers un autre site), un refus 401 ou 403, ou du HTML là
// où il n'y en a pas ; nos pages à nous portent la marque <meta name="rb-page"> dans leurs premières lignes. Une erreur (404, 5xx) n'en est pas un.
const html = res => /^text\/html/i.test(res.headers.get("content-type") || "");
async function intrus(req, res) {
  if (res.type === "opaqueredirect" || res.type === "opaque" || res.status === 401 || res.status === 403) return true;
  if (!html(res) || !res.ok) return false;
  if (!/(\/|\.html)$/.test(new URL(req.url).pathname)) return true;
  const lit = res.clone().body.getReader(), dec = new TextDecoder(); let t = "";
  while (t.length < 2000) { const { done, value } = await lit.read(); if (done) break; t += dec.decode(value, { stream: true }); }
  lit.cancel().catch(() => {});
  return !t.includes('<meta name="rb-page"');
}
// comme fetch, mais le login du serveur compte comme une absence de réseau : chacun se rabat alors sur sa copie
async function demande(req, opts) { const res = await fetch(req, opts); if (await intrus(req, res)) throw Object.assign(new TypeError("login du serveur : " + req.url), { res }); return res; }
async function ajoute(c, req) { const res = await demande(req); if (!res.ok) throw new TypeError(res.status + " : " + req.url); await c.put(req, res); }

self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(APP);
  await Promise.all(ESSENTIAL.map(u => ajoute(c, fresh(u))));
  const la = await held(MOTEUR, WASM);
  if (!la || html(la)) {
    // adresse versionnée : la copie que la page vient de charger suffit. Demandé pendant que la page le télécharge encore, Chromium casse ce second
    // téléchargement (ERR_CACHE_WRITE_FAILURE) : la page n'inscrit donc ce fichier qu'une fois le moteur chargé, et sinon on passe par le serveur
    const m = await caches.open(MOTEUR);
    await ajoute(m, new Request(WASM)).catch(() => ajoute(m, new Request(WASM, { cache: "reload" })));
  }
  await Promise.all(OPTIONAL.map(u => ajoute(c, fresh(u)).catch(() => {})));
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
  if (hit && !html(hit) && e.request.cache !== "reload") return hit;   // HTML : login rangé par une version d'avant ; « reload » : la copie gardée était mauvaise (engine.worker.js), celle-ci la remplace
  const res = await demande(e.request);
  e.waitUntil(keep(name, e.request, res.clone()));
  return res;
}

async function media(e) {
  const hit = await held(MEDIA, e.request);
  const net = demande(e.request).then(async res => { await keep(MEDIA, e.request, res.clone()); return res; });
  if (!hit || html(hit)) return net;
  e.waitUntil(net.catch(() => {}));
  return hit;
}

// Reconnexion demandée il y a moins de 5 min : un login qui repasse par la racine du site (mot de passe faux) s'affiche encore. train.html, l'adresse de
// l'appli installée, rend la copie : on peut renoncer à se reconnecter
const DEMANDE = ROOT + "connexion-demandee";
const reconnexion = async () => { const r = await held(APP, DEMANDE); return !!r && Date.now() - await r.text() < 300000; };

async function networkFirst(e, url) {
  const bare = url.origin + url.pathname, name = url.pathname.slice(ROOT.length);
  // la table elle-même (« », index.html, train.html) : la copie de repli est celle de l'installation, cohérente avec
  // le moteur gardé ; on n'y range pas une page plus récente dont le moteur n'aurait pas encore été téléchargé
  const table = name === "" || name === "index.html" || name === "train.html";
  const ouvre = e.request.mode === "navigate";
  const connexion = ouvre && table && url.searchParams.has("connexion");
  if (connexion) try { await (await caches.open(APP)).put(DEMANDE, new Response(String(Date.now()))); } catch (e) {}   // stockage plein
  const login = connexion || ouvre && name === "" && await reconnexion();
  const fallback = () => held(APP, table ? new URL("train.html", self.location).href : bare);
  const net = (ouvre ? fetch : demande)(e.request, { cache: "no-cache" }).then(async res => {
    if (ouvre && await intrus(e.request, res)) return (!login && await fallback()) || res;
    if (login && table && res.ok) e.waitUntil(caches.open(APP).then(c => c.delete(DEMANDE)));
    if (!table) e.waitUntil(keep(APP, bare, res.clone()));
    // serveur en panne (5xx) à l'ouverture d'une page : la copie gardée, l'erreur seulement s'il n'y en a pas
    return (res.status >= 500 && ouvre && await fallback()) || res;
  });
  e.waitUntil(net.catch(() => {}));
  // réseau très lent (plus de 6 s pour une page) : la copie gardée, le réseau finit derrière
  let timer;
  const slow = ouvre && !login ? new Promise(ok => { timer = setTimeout(async () => ok(await fallback()), 6000); }) : null;
  net.finally(() => clearTimeout(timer)).catch(() => {});
  try {
    const first = slow ? await Promise.race([net, slow]) : await net;
    return first || await net;
  } catch (err) {
    const hit = await fallback();
    if (hit) return hit;
    if (err.res && err.res.type !== "opaque") return err.res;   // pas de copie : peut-être un morceau de la page de login elle-même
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
