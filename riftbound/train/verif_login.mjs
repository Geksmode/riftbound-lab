import { existsSync, readFileSync, writeFileSync, cpSync, rmSync, mkdtempSync } from "node:fs";
import { createServer, request } from "node:http";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
// Playwright : celui de l'environnement cloud Claude, sinon le paquet npm « playwright » (CI).
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const { application, ouvreBase } = await import(new URL("../../serveur/comptes.mjs", import.meta.url));
// Robot du login du serveur (2026-12-31) : tout le site est derrière le login d'un serveur maison, et sa session finit pendant que la table est installée.
// Le login répond alors à la place de tout (page, fichiers, /api, /ws), de trois façons jouées côte à côte :
//   direct    la page de login en 200, à l'adresse demandée
//   renvoi    302 vers /login, même adresse (suivie par fetch : du HTML en 200)
//   ailleurs  302 vers le login d'une autre origine, et 401 en HTML pour /api (Authelia et semblables)
// Contrôlé : la table s'ouvre sur sa copie, on y joue, aucun login dans les caches, le bandeau le dit, le duel aussi, la reconnexion rend tout.
// Usage : node verif_login.mjs <dossier des captures>      RB_BUILD : autre dossier construit (essai sur une version d'avant)
const OUT = process.argv[2] || ".", BUILD = process.env.RB_BUILD || "build";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let failed = 0; const errs = [];
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", json: "application/json", wasm: "application/wasm", png: "image/png", jpg: "image/jpeg", webp: "image/webp", mp3: "audio/mpeg", webmanifest: "application/manifest+json" };
const MENU = "(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return !!b&&!b.disabled&&!!CAT})()";
const LOGIN = suite => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Riftbound Observatory : connexion</title></head><body><h1 id="loginServeur">Connexion au serveur</h1><form method="post" action="/login?suite=${encodeURIComponent(suite)}"><input name="mdp"><button>Entrer</button></form></body></html>`;

async function scene(mode, mob) {
  const ok = (n, v) => { if (!v) failed++; console.log(`${v ? "OK   " : "ÉCHEC"} [${mode}] ${n}`); };
  const dir = mkdtempSync(join(tmpdir(), "rb-login-")); cpSync(BUILD, dir, { recursive: true });
  const db = ouvreBase(":memory:"), api = application(db, { proxy: true }); await new Promise(r => api.listen(0, "127.0.0.1", r));
  let ferme = false, laisse = null;   // ferme : session du serveur finie ; laisse : fichiers servis quand même (la session finit pendant une installation)
  const srv = createServer((q, a) => {
    const u = new URL(q.url, "http://x"), page = (suite, code = 200) => { a.writeHead(code, { "Content-Type": "text/html; charset=utf-8" }); a.end(LOGIN(suite)); };
    if (u.pathname === "/login" && q.method === "POST") {
      let c = ""; q.on("data", d => { c += d; }); return q.on("end", () => { const bon = /mdp=bon/.test(c); if (bon) ferme = false;
        // mot de passe faux : renvoyé à la racine du site, où le login s'affiche encore
        a.writeHead(303, { Location: bon ? u.searchParams.get("suite") : `http://localhost:${port}/?refus=1` }); a.end(); });
    }
    if (u.pathname === "/login") return page(u.searchParams.get("suite") || "/");
    if (ferme && !(laisse && laisse.test(q.url))) {
      if (mode === "direct") return page(q.url);
      if (mode === "ailleurs" && q.url.startsWith("/api/")) return page("/", 401);
      if (mode === "ailleurs" && u.pathname === "/atlas/index.json") { a.writeHead(401, { "Content-Type": "text/plain" }); return a.end("Unauthorized"); }   // refus sans HTML
      a.writeHead(302, { Location: mode === "renvoi" ? `/login?suite=${encodeURIComponent(q.url)}` : `http://127.0.0.1:${port}/login?suite=${encodeURIComponent(`http://localhost:${port}${q.url}`)}` }); return a.end();
    }
    if (q.url.startsWith("/api/")) {
      const p = request({ host: "127.0.0.1", port: api.address().port, path: q.url, method: q.method, headers: { ...q.headers, "x-forwarded-for": "10.0.0.1" } }, r => { a.writeHead(r.statusCode, r.headers); r.pipe(a); });
      p.on("error", () => a.destroy()); return q.pipe(p);
    }
    let p = normalize(decodeURIComponent(u.pathname)); if (p.endsWith("/")) p += "train.html";
    let c; try { c = readFileSync(join(dir, p)); } catch (e) { a.writeHead(404, { "Content-Type": "text/html" }); return a.end("<h1>404</h1>"); }
    a.writeHead(200, { "Content-Type": TYPES[p.split(".").pop()] || "application/octet-stream", "Cache-Control": "no-cache" }); a.end(c);
  });
  srv.on("upgrade", (q, s) => s.end("HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nConnection: close\r\n\r\n" + LOGIN("/")));   // /ws : pas de relais ici, seulement le login
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const ctx = await b.newContext(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(`[${mode}] ${e}`)); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s), clic = s => mob ? pg.tap(s) : pg.click(s);
  const vrai = async (s, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return true; } catch (e) {} await pg.waitForTimeout(80); } return false; };
  const attend = async (s, ms = 30000) => { if (!(await vrai(s, ms))) throw new Error("attente : " + s); };
  const intrus = () => ev(`(async()=>{ const l = []; for (const n of await caches.keys()) { const c = await caches.open(n); for (const r of await c.keys()) { const x = await c.match(r); if (/text\\/html/.test(x.headers.get("content-type") || "") && /loginServeur/.test(await x.text())) l.push(new URL(r.url).pathname); } } return l; })()`);
  const BANDEAU = "!!document.getElementById('porte')", PRET = "!!(V && !working && document.getElementById('modal').hidden)";
  try {
    // ---------- 1. session ouverte : table installée, compte ouvert, un deck
    await pg.goto(`http://localhost:${port}/train.html?lang=fr`); await attend(MENU); await attend("!!navigator.serviceWorker.controller", 60000);
    ok("page en mode standard, en français", await ev("document.compatMode === 'CSS1Compat' && document.documentElement.lang === 'fr'"));
    await ev("showMenu('reglages')"); await clic("#menu [data-m=compte]"); await clic("[data-cpt=inscription]"); await pg.fill("#cptLogin", "thanh"); await pg.fill("#cptNeuf", "motdepasse1"); await clic("#cptForm [type=submit]");
    await attend("!!document.getElementById('cptCode')"); await ev("window.AVANT = 1"); await clic("#cptNote"); await attend("!window.AVANT"); await attend(MENU); await attend("!!CPT && CPT.ok && cptSuit.fait");
    ok("session ouverte : pas de bandeau", !(await ev(BANDEAU)));

    // ---------- 2. la session finit pendant que la table est ouverte
    ferme = true;
    await ev(`Promise.all(["img/index.json", "atlas/index.json", "sfx/cartes/liste.json", "decors/jamais.webp", "reseaux/jamais.bin?v=1", "engine.worker.js?v=autre", "puzzles.html"].map(u => fetch(u).catch(() => 0))).then(() => new Promise(r => setTimeout(r, 300)))`);
    ok("fichiers demandés : aucun login rangé dans les caches" + (l => l.length ? " : " + l.join(", ") : "")(await intrus()), !(await intrus()).length);
    ok("les listes d'images restent lisibles (copie gardée)", await ev("Promise.all(['img/index.json', 'atlas/index.json'].map(u => fetch(u).then(r => r.json()))).then(() => true, () => false)"));
    // une nouvelle version sort, et la session finit au milieu de son installation : l'ancienne reste
    const sw = readFileSync(join(dir, "sw.js"), "utf8"); writeFileSync(join(dir, "sw.js"), sw.replace(/const VERSION = "[^"]*"/, 'const VERSION = "robot2"')); laisse = /sw\.js|engine\.worker/;
    const finie = await ev("navigator.serviceWorker.getRegistration().then(r => r.update()).then(r => { const w = r.installing; return !w ? 'rien' : new Promise(ok => { w.onstatechange = () => { if (/redundant|activated/.test(w.state)) ok(w.state); }; setTimeout(() => ok(w.state), 20000); }); }).catch(String)");
    ok(`nouvelle version à moitié reçue : pas installée (${finie})`, finie === "redundant" && !(await intrus()).length);
    writeFileSync(join(dir, "sw.js"), sw); laisse = null;

    // ---------- 3. la table rouverte joue sur sa copie, et le dit
    await pg.goto(`http://localhost:${port}/train.html?lang=fr`).catch(() => {});
    const ouverte = await vrai(MENU); ok("table rouverte : elle s'ouvre sur sa copie", ouverte);
    if (!ouverte) throw new Error("la table ne s'ouvre pas : suite impossible");
    ok("le bandeau dit que le login du serveur a expiré", await vrai(BANDEAU) && /login du serveur a expiré/.test(await ev("document.getElementById('porte').textContent")));
    ok("bandeau entier à l'écran, boutons touchables", await ev("(()=>{const r=document.getElementById('porte').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&[...document.querySelectorAll('#porte button')].every(x=>{const q=x.getBoundingClientRect();return q.height>=40&&x.scrollWidth<=x.clientWidth&&x.contains(document.elementFromPoint(q.left+q.width/2,q.top+q.height/2))})})()"));
    await pg.screenshot({ path: `${OUT}/login-${mode}-bandeau.png` });
    await ev("(async()=>{ const p = CAT.presets.find(x => x.deck.legend.startsWith('Jinx')), d = fromEngine(p.deck, 'Deck du soir'); d.updated = new Date().toISOString(); DK = d; MYDECKS[d.id] = d; persist(d.id); await (await dbh()).collection('decks').doc(d.id).set(d); })()");
    await ev("hideMenu(), setupForm()"); await attend("!!document.getElementById('bStart')"); await ev("document.querySelector('[data-lvl=\"1\"]').click(), document.getElementById('sSeed').value = '7'"); await clic("#bStart");
    for (let i = 0; i < 3; i++) { await attend(PRET); await ev("V.ask ? answer(V.ask.kind === 'mulligan' ? [] : 0) : choose(V.dec.options.findIndex(o => o.k === 'end' || o.k === 'pass'))"); }
    await attend(PRET); await ev("recSave(true)"); await pg.waitForTimeout(500);
    ok("partie jouée et deck créé : en attente, rien de perdu", await ev("Object.keys(cptLis('file')).length") === 2 && await ev("REC.moves.length") >= 3);
    await ev("showMenu('reglages')"); ok("Réglages : le compte dit que cela partira après la reconnexion", await ev("/Login du serveur expiré/.test(document.getElementById('menu').textContent)"));

    await pg.goto(`http://localhost:${port}/train.html?lang=en`); ok("en anglais : le dictionnaire vient de la copie, le bandeau est traduit", await vrai(MENU) && await vrai("/server login has expired/.test(document.getElementById('porte').textContent)"));
    await pg.goto(`http://localhost:${port}/train.html?lang=fr`); await attend(MENU); await attend(BANDEAU);

    // ---------- 4. duel : le vrai motif, pas « vérifie ta connexion »
    await ev("showMenu('friend')"); await clic("#bCreate"); await attend("/err/.test(document.getElementById('duelStat').className)", 20000);
    ok(`duel : « ${await ev("document.getElementById('duelStat').textContent")} »`, await ev("/login du serveur a expiré/.test(document.getElementById('duelStat').textContent)"));

    // ---------- 5. des caches déjà abîmés par une version d'avant : relus seulement si ce n'est pas du HTML
    const image = "atlas/" + await ev("fetch('atlas/index.json').then(r => r.text()).then(t => /[\\w-]+\\.(?:webp|jpg|png)/.exec(t)[0])").catch(() => "a0.jpg");
    await ev(`caches.open('riftbound-lab-media').then(c => c.put('${image}', new Response('<h1 id="loginServeur">', { headers: { 'Content-Type': 'text/html' } })))`);

    // ---------- 6. « Se reconnecter » : login du serveur, mot de passe faux, puis bon
    const surLogin = () => vrai("!!document.getElementById('loginServeur')");
    await clic("#porteGo"); ok("« Se reconnecter » ouvre le login du serveur", await surLogin());
    ok("un morceau de la page de login passe", await ev("fetch('/login?morceau=1').then(r => r.text()).then(t => /loginServeur/.test(t), () => false)"));
    await pg.goto(`http://localhost:${port}/train.html?lang=fr`); ok("renoncer : l'appli rouverte revient sur sa copie", await vrai(MENU) && await vrai(BANDEAU));
    // stockage plein : la demande ne peut pas être notée, le login s'ouvre quand même
    await (ctx.serviceWorkers()[0]).evaluate("self.PUT0 = Cache.prototype.put; Cache.prototype.put = () => Promise.reject(new Error('plein'))"); await clic("#porteGo"); ok("stockage plein : le login s'ouvre quand même", await surLogin());
    await (ctx.serviceWorkers()[0]).evaluate("delete Cache.prototype.put, Object.defineProperty(Cache.prototype, 'put', { value: PUT0, configurable: true, writable: true }), 0"); await pg.goto(`http://localhost:${port}/train.html?lang=fr`); await attend(BANDEAU); await clic("#porteGo"); await surLogin();
    await pg.fill("[name=mdp]", "faux"); await clic("form button"); await pg.waitForTimeout(500); ok("mot de passe faux : le login reste affiché", await surLogin());
    await pg.fill("[name=mdp]", "bon"); await clic("form button"); await attend(MENU);
    ok("reconnecté : plus de bandeau, adresse propre", await vrai("!!CPT && CPT.ok") && !(await ev(BANDEAU)) && !/connexion=/.test(await ev("location.href")));
    ok("ce qui attendait est parti au compte", await vrai("!Object.keys(cptLis('file')).length") && ["games", "decks"].every(c => db.prepare("SELECT count(*) n FROM documents WHERE col = ?").get(c).n === 1));
    ok(`image abîmée par une version d'avant : la bonne tout de suite (${image})`, await ev(`fetch('${image}').then(r => /^image\\//.test(r.headers.get('content-type')))`));
    ok("à la fin, aucun login dans les caches", !(await intrus()).length);

    // ---------- 7. la session finit encore, reconnexion dans un autre onglet : le bandeau part seul ; et une vraie panne de réseau n'en montre pas
    ferme = true; await ev("store.set('rbt-pseudo', 'Huy'), cptVeille()"); ok("session finie pendant la visite : bandeau", await vrai(BANDEAU));
    ferme = false; await ev("document.dispatchEvent(new Event('visibilitychange'))"); ok("reconnecté ailleurs : le bandeau part au retour sur la page", await vrai("!document.getElementById('porte')"));
    await ctx.setOffline(true); await pg.reload(); await attend(MENU); await pg.waitForTimeout(500); ok("sans réseau : la table s'ouvre, sans parler de login", !(await ev(BANDEAU)));
  } catch (e) { ok("jusqu'au bout : " + String(e.message || e).split("\n")[0], false); await pg.screenshot({ path: `${OUT}/login-${mode}-echec.png` }).catch(() => {}); }
  await ctx.close(); srv.closeAllConnections(); srv.close(); api.closeAllConnections(); api.close(); db.close(); rmSync(dir, { recursive: true, force: true });
}
await Promise.all([scene("direct", true), scene("renvoi", false), scene("ailleurs", true)]);
console.log((errs.length ? "ÉCHEC" : "OK   ") + " aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 3).join(" / ") : "")); if (errs.length) failed++;
await b.close();
process.exit(failed ? 1 : 0);
