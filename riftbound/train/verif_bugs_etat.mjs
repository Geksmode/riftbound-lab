import { existsSync, createReadStream, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
// Robot des bugs d'état de la table (chasse aux bugs du 2026-12-30, hors duel : voir verif_duel.mjs pour le duel).
// 39 deux onglets ne s'écrasent plus leurs decks ni leurs arts ; 42 concéder pendant le tour de Sehuy prend effet après son
// coup en cours, et « Reprendre » lui rend son tour ; 43 « Revoir » pendant son tour le dit ; 46 les liens n'emportent pas
// « lang » ; 47 serveur en panne (5xx) : la table s'ouvre depuis la copie gardée (mais un 404 reste un 404).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_bugs_etat.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];

async function onglet(ctx, url) {
  const pg = await ctx.newPage();
  pg.on("pageerror", e => errs.push(String(e)));
  pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  await pg.goto(url);
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  return { pg, ev, waitFor };
}
const URL_ = `http://localhost:${PORT}/train.html`;

// ---------- 39 : deux onglets du même navigateur
try {
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const A = await onglet(ctx, URL_), B = await onglet(ctx, URL_);
  for (const P of [A, B]) await P.ev("(async()=>{ await loadCatalog(); await openDecks(); })()");
  // Le navigateur met un court délai à montrer à un onglet ce que l'autre vient d'écrire (bien plus long si l'onglet est occupé,
  // machine de CI chargée) : attendre que les deux lisent la même chose avant l'action suivante.
  const cles = "JSON.stringify(['rbt-decks','rbt-dkhist','rbt-arts'].map(k=>localStorage.getItem(k)))";
  const synchro = async () => { const t = Date.now(); while (await A.ev(cles) !== await B.ev(cles)) { if (Date.now() - t > 30000) throw new Error("les deux onglets ne lisent pas la même chose"); await A.pg.waitForTimeout(20); } };
  const noms = () => A.ev("Object.values(JSON.parse(localStorage.getItem('rbt-decks')||'{}')).map(d=>d.name+':'+(d.legend||'-')).sort().join(' ; ')");
  const enregistre = async (P, nom, lg = "") => { await P.ev(`(async()=>{ DK = blankDeck(); DK.name = ${JSON.stringify(nom)}; DK.legend = ${JSON.stringify(lg)}; dkRender(); await saveDeck(); })()`); await synchro(); };
  await enregistre(A, "Deck A"); await enregistre(B, "Deck B");
  let n = await noms();
  ok(`39 ajout : les deux decks sont gardés (${n})`, n === "Deck A:- ; Deck B:-");
  await A.ev("(async()=>{ DK = JSON.parse(JSON.stringify(MYDECKS['deck-a'])); DK.legend = 'X'; dkRender(); await saveDeck(); })()"); await synchro();
  await enregistre(B, "Deck C");
  n = await noms();
  ok(`39 modification : celle d'un onglet survit à l'enregistrement de l'autre (${n})`, n === "Deck A:X ; Deck B:- ; Deck C:-");
  await A.ev("(async()=>{ DK = JSON.parse(JSON.stringify(MYDECKS['deck-a'])); dkMark(); await deleteDeck(); })()"); await synchro();
  await enregistre(B, "Deck B");
  n = await noms();
  ok(`39 suppression : le deck supprimé ne revient pas (${n})`, n === "Deck B:- ; Deck C:-");
  // écriture sans que l'onglet ait été prévenu (évènement « storage » pas encore arrivé) : la clé est relue
  await A.ev("(()=>{const all=JSON.parse(localStorage.getItem('rbt-decks')); all['deck-z']={...all['deck-b'],id:'deck-z',name:'Deck Z'}; localStorage.setItem('rbt-decks',JSON.stringify(all)); MYDECKS['deck-y']={...all['deck-b'],id:'deck-y',name:'Deck Y'}; persist('deck-y');})()");
  n = await noms();
  ok(`39 relecture avant écriture (${n})`, n === "Deck B:- ; Deck C:- ; Deck Y:- ; Deck Z:-");
  ok("39 versions (rbt-dkhist) : les deux onglets sont gardés", await A.ev("(()=>{const h=JSON.parse(localStorage.getItem('rbt-dkhist'));return !!h['deck-b'] && !!h['deck-c'] && !h['deck-a']})()"));
  const [n1, v1, n2, v2] = await A.ev("(()=>{const e=Object.entries(ALT).filter(x=>x[1].length); return [e[0][0],e[0][1][0][0],e[1][0],e[1][1][0][0]]})()");
  await A.ev(`artChoisir(${JSON.stringify(n1)}, ${JSON.stringify(v1)}, null)`); await synchro(); await B.ev(`artChoisir(${JSON.stringify(n2)}, ${JSON.stringify(v2)}, null)`); await synchro();
  const arts = await A.ev("JSON.parse(localStorage.getItem('rbt-arts')||'{}')");
  ok(`39 arts (rbt-arts) : les deux choix sont gardés (${JSON.stringify(arts)})`, arts[n1] === v1 && arts[n2] === v2);
  await ctx.close();
} catch (e) { ok("39 déroulé : " + e.message, false); }

// ---------- 42, 43 : pendant le tour de Sehuy ; 46 : liens
try {
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  const P = await onglet(ctx, URL_ + "?lang=en"), { pg, ev, waitFor } = P;
  const liens = await ev("[linkBase(), roomLink('ABCDEF'), (history.replaceState(null,'','train.html?peer=localhost:1&lang=en'), roomLink('ABCDEF')), (history.replaceState(null,'','train.html?lang=en&peer=localhost:1'), linkBase())]");
  ok(`46 lien de partage et de room sans « lang », ?peer= gardé (${liens.join(" | ")})`, liens.every(l => !/lang=/.test(l)) && liens[1].endsWith("/train.html#room=ABCDEF") && liens[2].endsWith("/train.html?peer=localhost:1#room=ABCDEF") && liens[3].endsWith("/train.html?peer=localhost:1"));
  await ev("localStorage.clear()"); await pg.goto(URL_); await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  await pg.click("[data-m=new]"); await waitFor("!!document.getElementById('bStart')");
  await ev("document.getElementById('sSeed').value='9'; document.getElementById('sFirst').value='0'"); await pg.click("#bStart");
  const main = async () => { for (let i = 0; i < 300; i++) {
    await waitFor("!!(V && !working)");
    if (await ev("!!document.getElementById('bKeep')")) { await pg.click("#bKeep"); continue; }
    if (await ev("!!V.ask")) { await ev("(async()=>{ await answer(V.ask.kind === 'mulligan' ? [] : 0) })()"); continue; }
    if (await ev("!!(V.dec && V.dec.kind === 'main')")) return;
    await ev("(async()=>{ await choose(V.dec.options[0].i) })()");
  } throw new Error("pas de tour pour moi"); };
  const finTour = async () => { await main(); await ev("window.FIN = choose(V.dec.options.find(o => o.k === 'end').i); 0"); };
  for (let i = 0; i < 3; i++) { await finTour(); await ev("window.FIN"); }
  // chaque coup de Sehuy est ralenti : la demande tombe à coup sûr au milieu de son tour
  // (T est un Proxy sans écriture : c'est T lui-même qu'on remplace)
  await ev("window.STEPS = 0; const R = T; T = new Proxy({}, { get: (_, f) => f === 'step' ? async () => { window.STEPS++; await new Promise(r => setTimeout(r, 1500)); return R.step(); } : R[f] }); 0");
  await finTour();
  await waitFor("working && V.busy && window.STEPS > 0", 20000);
  await ev("startReplay(REC)");
  const t43 = await ev("document.getElementById('aiLine').hidden ? '' : document.getElementById('aiLine').textContent");
  ok(`43 « Revoir » pendant le tour de Sehuy : un message (« ${t43} »)`, /Sehuy réfléchit encore/.test(t43) && await ev("!RP"));
  await ev("toast(''); window.STEPS = 0; concedeAsk()");
  await pg.click("#cYes");
  const t42 = await ev("document.getElementById('aiLine').textContent");
  ok(`42 message immédiat (« ${t42} »)`, /Concession…/.test(t42));
  await waitFor("!!(REC.result && REC.result.conceded)", 60000);
  const apres = await ev("window.STEPS");
  ok(`42 concession après le coup en cours, sans finir le tour (${apres} coup(s) de Sehuy lancé(s) après la demande)`, apres === 0 && await ev("V.conceded && !working"));
  await pg.screenshot({ path: `${OUT}/etat-concede.png` });
  await waitFor("Object.values(JSON.parse(localStorage.getItem('rbt-games')||'{}')).some(g => g.result && g.result.conceded)", 20000);
  await pg.click("#bUndo");
  await waitFor("!!(V && !working && !V.busy && (V.dec || V.ask))", 60000);
  ok(`42 « Annuler la concession » : Sehuy reprend son tour et la main revient (${await ev("window.STEPS")} coup(s))`, await ev("window.STEPS > 0 && !REC.result && !V.conceded"));
  // concéder de nouveau pendant son tour, puis revoir la partie enregistrée
  await finTour(); await waitFor("working && V.busy", 20000);
  await ev("concede()");
  await waitFor("!!(REC.result && REC.result.conceded)", 60000);
  await pg.waitForTimeout(500);
  const id = await ev("REC.id");
  await ev(`startReplay(JSON.parse(localStorage.getItem('rbt-games'))[${JSON.stringify(id)}])`);
  await waitFor("!!RP && !working", 120000);
  ok(`42 la partie concédée en plein tour de Sehuy se revoit (${await ev("RP.r.n || (RP.r.frames || []).length || 'ouverte'")})`, await ev("!!RP"));
  await ctx.close();
} catch (e) { ok("42/43/46 déroulé : " + e.message, false); }

// ---------- 47 : serveur à part, mis en panne à la demande
const BUILD_DIR = join(fileURLToPath(import.meta.url), "..", "build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/manifest+json" };
let panne = 0;
const srv = createServer((q, r) => {
  const f = join(BUILD_DIR, decodeURIComponent(new URL(q.url, "http://x").pathname));
  if (panne || !f.startsWith(BUILD_DIR) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(panne || 404, { "content-type": "text/html" }); return r.end(`<title>${panne || 404}</title>Erreur ${panne || 404}`); }
  r.writeHead(200, { "content-type": TYPES[extname(f)] || "application/octet-stream" }); createReadStream(f).pipe(r);
});
await new Promise(res => srv.listen(0, "127.0.0.1", res));
try {
  const ctx = await b.newContext();
  const P = await onglet(ctx, `http://localhost:${srv.address().port}/train.html`), { pg, ev } = P;
  await ev("navigator.serviceWorker.ready.then(() => 1)");
  await P.waitFor("!!navigator.serviceWorker.controller", 120000);
  panne = 503;
  const r = await pg.reload();
  await P.waitFor("!!document.querySelector('#menu .mitem[data-m=new]')", 60000).catch(() => {});
  ok(`47 serveur en 503 : la table s'ouvre depuis la copie (statut ${r.status()}, « ${await pg.title()} »)`, r.status() === 200 && await ev("!!document.querySelector('#menu .mitem[data-m=new]')"));
  ok("47 un fichier demandé par la page (pas une navigation) garde l'erreur", await ev("fetch('plans/absent.md').then(x => x.status)") === 503);
  panne = 404;
  const r4 = await pg.reload();
  ok(`47 un 404 n'est pas remplacé par la copie (statut ${r4.status()})`, r4.status() === 404);
  await ctx.close();
} catch (e) { ok("47 déroulé : " + e.message, false); }
srv.close();
ok(`aucune erreur JS (${errs.join(" | ")})`, !errs.length);
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exit(fails ? 1 : 0);
