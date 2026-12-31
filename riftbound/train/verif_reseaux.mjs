import { existsSync, readFileSync, writeFileSync, cpSync, rmSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
// Playwright : celui de l'environnement cloud Claude, sinon le paquet npm « playwright » (CI).
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
// Robot du poids de la table (2026-12-30) : les réseaux de l'IA (4 Mo chacun) ne se téléchargent qu'à leur premier usage, une seule fois ; le
// moteur n'est pas retéléchargé quand une publication ne le change pas ; une panne pendant le téléchargement se dit et se rattrape.
// Sert une copie de build/ avec son propre serveur, qui compte les demandes, ralentit ou coupe les réseaux, et change de version.
// Usage : node verif_reseaux.mjs <dossier des captures>
const OUT = process.argv[2] || ".";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let failed = 0; const errs = [];
const ok = (n, v) => { if (!v) failed++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const dir = mkdtempSync(join(tmpdir(), "rb-res-"));
cpSync("build", dir, { recursive: true });
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", json: "application/json", wasm: "application/wasm", png: "image/png", jpg: "image/jpeg", webp: "image/webp", mp3: "audio/mpeg", webmanifest: "application/manifest+json" };
let vus = [], lent = 0, panne = false, goutte = 0;   // fichiers lourds servis ; délai et panne des réseaux ; moteur envoyé au compte-gouttes (ms par quart de Mo)
const srv = createServer(async (q, a) => {
  const u = new URL(q.url, "http://x"); let p = normalize(decodeURIComponent(u.pathname)); if (p.endsWith("/")) p += "train.html";
  const net = p.startsWith("/reseaux/");
  if (net && lent) await new Promise(r => setTimeout(r, lent));
  if (net && panne) return q.socket.destroy();
  let body; try { body = readFileSync(join(dir, p)); } catch (e) { a.writeHead(404); return a.end(); }
  if (net || p.endsWith(".wasm")) vus.push(p.split("/").pop());
  a.writeHead(200, { "Content-Type": TYPES[p.split(".").pop()] || "application/octet-stream", "Cache-Control": "max-age=600" });
  if (goutte && p.endsWith(".wasm")) for (let i = 0; i < body.length; i += 1 << 18) { a.write(body.subarray(i, i + (1 << 18))); await new Promise(r => setTimeout(r, goutte)); }
  a.end(goutte && p.endsWith(".wasm") ? undefined : body);
});
await new Promise(r => srv.listen(0, "127.0.0.1", r));
const URL0 = `http://localhost:${srv.address().port}/train.html`;
const combien = n => vus.filter(x => x === n).length;

async function open(sw = "allow", mob = false, url = URL0) {
  const ctx = await b.newContext({ ...(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } }), serviceWorkers: sw });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(60); } throw new Error("attente : " + s); };
  await pg.goto(url);
  await waitFor(MENU);
  return { ctx, pg, ev, waitFor };
}
const MENU = "(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return !!b&&!b.disabled})()";
const TOAST = "(()=>{const t=document.getElementById('aiLine');return !t.hidden&&/Téléchargement de l'IA|Downloading the AI/.test(t.textContent)})()";
async function partie(T, lvl) {   // jusqu'au bouton « Commencer », par le formulaire du menu
  if (!(await T.ev("!document.getElementById('menu').hidden"))) await T.ev("showMenu('main')");
  await T.waitFor(MENU); await T.pg.click("#menu [data-m=new]"); await T.waitFor("!!document.getElementById('bStart')");
  await T.ev(`document.getElementById('sSeed').value='7'`);
  await T.ev(`document.querySelector('[data-lvl="${lvl}"]').click()`);   // au téléphone, le niveau se règle avec « − » et « + »
  await T.pg.click("#bStart");
}
const PRET = "!!(V && !working && META && document.getElementById('modal').hidden)";
async function joue(T, n) {   // n décisions à moi : garde la main, puis passe
  for (let i = 0; i < n; i++) {
    await T.waitFor("!!(V && !working)");
    if (await T.ev("V.winner !== null && V.winner !== undefined")) return;
    if (await T.ev("!!V.ask")) await T.ev("(async()=>{ await answer(V.ask.kind === 'mulligan' ? [] : 0) })()");
    else await T.ev("(async()=>{ await choose(V.dec.options.findIndex(o => o.k === 'end' || o.k === 'pass')) })()");
  }
  await T.waitFor("!!(V && !working)");
}

// ---------- 0. première ouverture sur une connexion lente : le hors ligne s'installe quand même (échec systématique avant le 2026-12-30 au soir :
// sw.js demandait le moteur pendant que la page le téléchargeait, et Chromium cassait la seconde demande)
{
  goutte = 60;
  const L = await open();
  await L.waitFor("!!navigator.serviceWorker.controller", 60000).catch(() => {});
  ok("connexion lente : service worker installé, moteur gardé", await L.ev("!!navigator.serviceWorker.controller && caches.open('riftbound-lab-moteur').then(c => c.keys()).then(k => k.length === 1)"));
  goutte = 0; vus = []; await L.ctx.close();
}

// ---------- 1. premier chargement et niveau 8 : le moteur seul
const T = await open();
await T.waitFor("!!navigator.serviceWorker.controller", 60000);
const mo = readFileSync(join(dir, "riftbound.wasm")).length / 1e6;
ok(`au chargement : aucun réseau de l'IA demandé (${vus.join(", ")})`, !vus.some(x => x.endsWith(".bin")) && combien("riftbound.wasm") >= 1);
ok(`moteur sans les réseaux (${mo.toFixed(1)} Mo, 21,3 avant)`, mo < 14);
await partie(T, 8); await T.waitFor(PRET); await joue(T, 4);
ok("niveau 8 : plusieurs tours joués, toujours aucun réseau", !vus.some(x => x.endsWith(".bin")) && await T.ev("V.st.t >= 2"));

// ---------- 2. conseil pendant une partie de niveau 8 : le réseau du niveau 11, une seule fois
const n1 = await T.ev("J(T.hint(99)).then(l => l.length)");
ok(`conseil : le réseau du niveau 11 arrive (${n1} coups notés)`, n1 >= 1 && combien("v16961.bin") === 1 && !combien("v1200.bin"));
await T.ev("J(T.hint(99))");
ok("second conseil : rien à télécharger", combien("v16961.bin") === 1);

// ---------- 3. niveau 9 sur une connexion lente : le message, puis la partie ; les appels restent dans l'ordre
lent = 2500;
await partie(T, 9);
await T.waitFor(TOAST, 2400).catch(() => {});
ok("connexion lente : « Téléchargement de l'IA » affiché", await T.ev(TOAST));
await T.pg.screenshot({ path: OUT + "/reseaux-telechargement.png" });
await T.waitFor(PRET);
ok("niveau 9 : la partie commence, le message est parti", !(await T.ev(TOAST)) && combien("v1200.bin") === 1);
await joue(T, 4);
ok("niveau 9 : plusieurs tours joués", await T.ev("V.st.t >= 2 && REC.level == 9"));
lent = 0;

// ---------- 4. nouvelle publication sans changement du moteur, puis hors ligne
const w0 = combien("riftbound.wasm");
const cache = () => T.ev("caches.open('riftbound-lab-moteur').then(c => c.keys()).then(k => k.map(r => r.url.split('/').pop()).sort())");
ok(`gardés dans le navigateur : ${(await cache()).join(", ")}`, (await cache()).length === 3);
const page = readFileSync(join(dir, "train.html"), "utf8"), sw = readFileSync(join(dir, "sw.js"), "utf8");
const [, vieux] = sw.match(/PAGE_VER = "([^"]*)"/), moteur = sw.match(/riftbound\.wasm\?v=([^"]*)"/)[1], neuf = "robotrobot12-" + moteur;
const commit = page.match(/"commit": "([^"]*)"/)[1];
const publie = (e, v) => {   // la même table, publiée depuis un autre commit, avec le moteur `e`
  writeFileSync(join(dir, "train.html"), page.replace(`"commit": "${commit}"`, `"commit": "robotrobot12"`).replace(`"engine": "${moteur}"`, `"engine": "${e}"`) + `\n<script>window.VERSION_DU_ROBOT = ${v}</script>`);
  writeFileSync(join(dir, "sw.js"), sw.replace(/const VERSION = "[^"]*"/, `const VERSION = "robot${v}"`).replaceAll(vieux, "robotrobot12-" + e).replace("riftbound.wasm?v=" + moteur, "riftbound.wasm?v=" + e));
};
async function maj(v) {
  await T.ev("navigator.serviceWorker.getRegistration().then(r => r.update())");
  await T.waitFor(`caches.keys().then(k => k.includes("riftbound-lab-app-robot${v}") && k.filter(x => x.startsWith("riftbound-lab-app-")).length === 1)`, 60000);
  await T.pg.reload(); await T.waitFor(`window.VERSION_DU_ROBOT === ${v}`); await T.waitFor(MENU);
}
publie(moteur, 2); await maj(2);
ok("publication sans changement du moteur : ni moteur ni réseau retéléchargés", combien("riftbound.wasm") === w0 && combien("v16961.bin") === 1 && combien("v1200.bin") === 1);
panne = true; await T.ctx.setOffline(true); await T.pg.reload(); await T.waitFor(MENU, 60000);
await partie(T, 11); await T.waitFor(PRET); await joue(T, 3);
ok("hors ligne : niveau 11 joué, son réseau est gardé", await T.ev("REC.level == 11 && V.st.t >= 2"));
panne = false; await T.ctx.setOffline(false);

// ---------- 5. publication avec un autre moteur : le nouveau est pris, l'ancien effacé, les réseaux gardés
publie("moteurneuf", 3); await maj(3);
const c3 = await cache();
ok(`publication d'un nouveau moteur : un seul moteur gardé (${c3.join(", ")})`, c3.includes("riftbound.wasm?v=moteurneuf") && c3.filter(x => x.startsWith("riftbound")).length === 1 && c3.length === 3 && combien("riftbound.wasm") > w0 && combien("v16961.bin") === 1);
// une mauvaise copie dans le cache du service worker (page de connexion d'un wifi) : réseau et moteur sont redemandés
await T.ev("caches.open('riftbound-lab-moteur').then(async c => { for (const r of await c.keys()) await c.put(r, new Response('<html>connexion wifi</html>', { headers: { 'Content-Type': 'text/html' } })); })");
await T.pg.reload(); await T.waitFor(MENU);
ok("mauvaises copies gardées : moteur et réseau repris du serveur", await T.ev("J(T.new(7, null, 0, 9, null, null, null)).then(m => m.seed === 7)"));
await T.ctx.close();
writeFileSync(join(dir, "train.html"), page); writeFileSync(join(dir, "sw.js"), sw);

// ---------- 6. panne pendant le téléchargement : elle se dit, et un second essai marche (téléphone simulé, sans service worker)
const P = await open("block", true); panne = true;
await partie(P, 11); await P.waitFor("/n'a pas pu se télécharger/.test(document.getElementById('mbox').textContent)", 30000).catch(() => {});
ok("panne : le message dit quoi faire", await P.ev("/niveaux 1 à 8 jouent sans elle/.test(document.getElementById('mbox').textContent)") && !(await P.ev(TOAST)));
await P.pg.screenshot({ path: OUT + "/reseaux-panne.png" });
panne = false;
await P.pg.click("#bStart"); await P.waitFor(PRET); await joue(P, 3);
ok("connexion revenue : « Commencer » lance la partie de niveau 11", await P.ev("REC.level == 11 && V.st.t >= 2"));
// fichier d'une autre version : refusé, la page le dit
await P.pg.reload(); await P.waitFor(MENU);
const bon = readFileSync(join(dir, "reseaux/v1200.bin")); writeFileSync(join(dir, "reseaux/v1200.bin"), bon.subarray(0, bon.length - 4));
const faux = await P.ev("T.new(7, null, 0, 9, null, null, null).then(() => 'accepté', e => e.message)");
ok(`réseau d'une autre version : refusé (${faux})`, /recharge-la/.test(faux));
ok("après ce refus, le moteur marche encore", await P.ev("J(T.new(7, null, 0, 8, null, null, null)).then(m => m.seed === 7)"));
writeFileSync(join(dir, "reseaux/v1200.bin"), bon);
ok("bon fichier revenu : le mauvais, gardé par le navigateur, est redemandé", await P.ev("J(T.new(7, null, 0, 9, null, null, null)).then(m => m.seed === 7)"));
await P.pg.reload(); await P.waitFor(MENU);
// deux demandes de suite pendant un téléchargement : la seconde attend la première
lent = 800;
const ordre = await P.ev("(() => { const l = []; return Promise.all([T.new(7, null, 0, 9, null, null, null).then(() => l.push('niveau 9')), T.catalog().then(() => l.push('catalogue'))]).then(() => l.join(', ')) })()");
ok(`appels dans l'ordre pendant un téléchargement (${ordre})`, ordre === "niveau 9, catalogue");
lent = 0; await P.ctx.close();
// version anglaise : le message est traduit
const E = await open("block", false, URL0 + "?lang=en"); panne = true;
await partie(E, 10); await E.waitFor("/couldn't be downloaded/.test(document.getElementById('mbox').textContent)", 30000).catch(() => {});
ok("en anglais : message de panne traduit", await E.ev("/levels 1 to 8 play without it/.test(document.getElementById('mbox').textContent)"));
await E.ctx.close();

ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 3).join(" / ") : ""), !errs.length);
await b.close(); srv.closeAllConnections(); srv.close(); rmSync(dir, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
