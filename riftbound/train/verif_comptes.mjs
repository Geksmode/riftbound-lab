import { existsSync, readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { join, normalize } from "node:path";
// Playwright : celui de l'environnement cloud Claude, sinon le paquet npm « playwright » (CI).
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const { application, ouvreBase } = await import(new URL("../../serveur/comptes.mjs", import.meta.url));
// Robot des comptes (2026-12-30) : la vraie page et le vrai serveur de comptes sous une même adresse, comme en production (serveur/README.md).
// Deux « appareils » (ordinateur et téléphone simulé) : inscription, code de secours, decks et parties qui suivent, coupure du serveur, session
// finie, mot de passe oublié, deux joueurs sur le même navigateur, suppression ; et sans serveur de comptes : rien ne s'affiche.
// Usage : node verif_comptes.mjs <dossier des captures>
const OUT = process.argv[2] || ".";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let failed = 0; const errs = [];
const ok = (n, v) => { if (!v) failed++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", json: "application/json", wasm: "application/wasm", png: "image/png", jpg: "image/jpeg", webp: "image/webp", mp3: "audio/mpeg", webmanifest: "application/manifest+json" };
const db = ouvreBase(":memory:"), api = application(db, { proxy: true }); await new Promise(r => api.listen(0, "127.0.0.1", r));
let coupe = false, avecApi = true;   // coupe : le serveur de comptes ne répond plus ; avecApi = false : GitHub Pages
const site = createServer((q, a) => {
  if (q.url.startsWith("/api/") && avecApi) {
    if (coupe) return q.socket.destroy();
    const p = request({ host: "127.0.0.1", port: api.address().port, path: q.url, method: q.method, headers: { ...q.headers, "x-forwarded-for": "10.0.0.1" } }, r => { a.writeHead(r.statusCode, r.headers); r.pipe(a); });
    p.on("error", () => a.destroy()); return q.pipe(p);
  }
  let p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)); if (p.endsWith("/")) p += "train.html";
  let c; try { c = readFileSync(join("build", p)); } catch (e) { a.writeHead(404, { "Content-Type": "text/html" }); return a.end("<h1>404</h1>"); }
  a.writeHead(200, { "Content-Type": TYPES[p.split(".").pop()] || "application/octet-stream", "Cache-Control": "max-age=600" }); a.end(c);
});
await new Promise(r => site.listen(0, "127.0.0.1", r)); const URL0 = `http://localhost:${site.address().port}/train.html`;
const MENU = "(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return !!b&&!b.disabled&&!!CAT})()";
async function appareil(mob, url = URL0) {
  const ctx = await b.newContext({ ...(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } }) });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e))); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s), clic = s => mob ? pg.tap(s) : pg.click(s);
  const attend = async (s, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return true; } catch (e) {} await pg.waitForTimeout(80); } throw new Error("attente : " + s); };
  const T = { ctx, pg, ev, clic, attend, ecran: async () => { await attend(MENU); await ev("showMenu('reglages')"); await clic("#menu [data-m=compte]"); },
    recharge: async () => { await pg.reload(); await attend(MENU); },
    remplit: async o => { for (const [k, v] of Object.entries(o)) await pg.fill("#" + k, v); await clic("#cptForm [type=submit], #cptMdp [type=submit]"); },
    // « location.reload() » attendu : la page d'après a perdu la marque
    puisRecharge: async f => { await ev("window.AVANT = 1"); await f(); await attend("!window.AVANT"); await attend(MENU); } };
  await pg.goto(url); await attend(MENU); return T;
}
const deck = (T, nom, leg) => T.ev(`(async()=>{ const p = CAT.presets.find(x => x.deck.legend.startsWith(${JSON.stringify(leg)})); const d = fromEngine(p.deck, ${JSON.stringify(nom)}); d.updated = new Date().toISOString(); DK = d; openDecks; MYDECKS[d.id] = d; persist(d.id); const db = await dbh(); if (db) await db.collection('decks').doc(d.id).set(d); return d.id; })()`);
const noms = T => T.ev("Object.values(MYDECKS).map(d => d.name).sort()");
async function joue(T, n) {   // n décisions à moi, niveau 1
  await T.ev("hideMenu(), setupForm()"); await T.attend("!!document.getElementById('bStart')"); await T.ev("document.querySelector('[data-lvl=\"1\"]').click(), document.getElementById('sSeed').value = '7'"); await T.clic("#bStart");
  for (let i = 0; i < n; i++) { await T.attend("!!(V && !working && document.getElementById('modal').hidden)");
    if (await T.ev("!!V.ask")) await T.ev("(async()=>{ await answer(V.ask.kind === 'mulligan' ? [] : 0) })()"); else await T.ev("(async()=>{ await choose(V.dec.options.findIndex(o => o.k === 'end' || o.k === 'pass')) })()"); }
  await T.attend("!!(V && !working)");
}
const parties = T => T.ev("fetchGames().then(g => (g || []).map(x => [x.id, x.moves.length]))");
const surServeur = c => db.prepare("SELECT id FROM documents WHERE col = ? ORDER BY id").all(c).map(x => x.id);

// ---------- 1. inscription depuis un ordinateur qui a déjà un deck
const P = await appareil(false);
await deck(P, "Deck du PC", "Akali");
await P.ecran(); ok("écran « Se connecter », sans email", await P.ev("!!document.getElementById('cptPass') && !/e-?mail *<input/i.test(document.getElementById('menu').innerHTML)"));
await P.clic("[data-cpt=inscription]"); await P.pg.screenshot({ path: OUT + "/compte-inscription.png" });
await P.remplit({ cptLogin: "a b", cptNeuf: "motdepasse1" }); await P.attend("/3 à 20 lettres/.test(document.getElementById('cptErr').textContent)"); ok("login refusé : la page dit pourquoi", true);
await P.remplit({ cptLogin: "Thanh", cptNeuf: "motdepasse1" }); await P.attend("!!document.getElementById('cptCode')");
const code = await P.ev("document.getElementById('cptCode').textContent"); ok("code de secours montré une fois", /^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/.test(code)); await P.pg.screenshot({ path: OUT + "/compte-code.png" });
await P.puisRecharge(() => P.clic("#cptNote"));
await P.attend("!!CPT && CPT.ok && !Object.keys(cptLis('file')).length"); ok("deck de l'appareil ajouté au compte", surServeur("decks").join() === "deck-du-pc" && (await noms(P)).join() === "Deck du PC");
await joue(P, 4); await P.ev("recSave(true)"); await P.attend("document.getElementById('saveChip').textContent.includes('Enregistrement')");
ok("partie en cours envoyée au compte", surServeur("games").length === 1);
await P.ev("store.set('rbt-notes', JSON.stringify({ g1: { 3: 'note du PC' } })), cptVeille()"); await P.attend("!!cptLis('vers')['rbt-notes']");

// ---------- 2. le téléphone retrouve tout
const M = await appareil(true); await deck(M, "Deck du téléphone", "LeBlanc");
await M.ecran(); await M.pg.screenshot({ path: OUT + "/compte-connexion-tel.png" });
await M.remplit({ cptLogin: "thanh", cptPass: "pasle bon" }); await M.attend("/incorrect/.test(document.getElementById('cptErr').textContent)"); ok("mauvais mot de passe : message, rien ne change", (await noms(M)).length === 1);
await M.puisRecharge(() => M.remplit({ cptLogin: "thanh", cptPass: "motdepasse1" })); await M.attend("CPT.ok && !Object.keys(cptLis('file')).length && cptSuit.fait");
ok(`téléphone : decks réunis (${(await noms(M)).join(", ")})`, (await noms(M)).join() === "Deck du PC,Deck du téléphone");
const g = await parties(M); ok("téléphone : la partie du PC est dans « Parties »", g.length === 1 && g[0][1] >= 4); ok("téléphone : les notes suivent", await M.ev("store.get('rbt-notes').includes('note du PC')"));
await M.ev(`showMenu('games')`); await M.attend("!!document.querySelector('#menu [data-rs], #menu [data-rp]')"); await M.ev(`resumeGame(window.__GAMES[0])`); await M.attend("!!(V && !working && META)");
ok("téléphone : la partie commencée sur le PC se continue", await M.ev("REC && REC.moves.length >= 4")); await joue1(M);
async function joue1(T) { const n = await T.ev("REC.moves.length"); await T.ev(`(async()=>{ if (V.ask) await answer(V.ask.kind === 'mulligan' ? [] : 0); else await choose(V.dec.options.findIndex(o => o.k === 'end' || o.k === 'pass')) })()`); await T.attend(`!working && REC.moves.length > ${n}`); await T.ev("recSave(true)"); await T.pg.waitForTimeout(1500); }
await P.recharge(); const g2 = await parties(P); ok("PC : il voit le coup joué au téléphone", g2.length === 1 && g2[0][1] > g[0][1]);
// deck effacé d'un côté : il ne revient pas de l'autre
await P.ev("(async()=>{ delete MYDECKS['deck-du-telephone']; persist('deck-du-telephone'); await (await dbh()).collection('decks').doc('deck-du-telephone').delete(); })()"); await M.recharge(); ok("deck effacé sur le PC : parti du téléphone", (await noms(M)).join() === "Deck du PC");

// ---------- 3. coupure du serveur : on joue, tout part au retour
coupe = true; await M.recharge(); ok("serveur coupé : la page s'ouvre avec les decks et les parties", (await noms(M)).length === 1 && (await parties(M)).length === 1);
await deck(M, "Deck hors ligne", "Kai'Sa"); await joue(M, 3); await M.ev("recSave(true)"); await M.pg.waitForTimeout(800);
ok("serveur coupé : deck et partie en attente", await M.ev("Object.keys(cptLis('file')).length") === 2 && surServeur("decks").length === 1);
coupe = false; await M.recharge(); await M.attend("CPT.ok && !Object.keys(cptLis('file')).length"); ok("serveur revenu : tout est parti", surServeur("decks").length === 2 && surServeur("games").length === 2);

// ---------- 4. mot de passe oublié : login + code, l'autre appareil est déconnecté sans rien perdre
const X = await appareil(false); await X.ecran(); await X.clic("[data-cpt=oubli]");
await X.remplit({ cptLogin: "thanh", cptSecours: "AAAA-AAAA-AAAA-AAAA", cptNeuf: "nouveaumdp" }); await X.attend("/code de secours incorrect/.test(document.getElementById('cptErr').textContent)"); ok("oubli : le login seul ne suffit pas", true); await X.pg.screenshot({ path: OUT + "/compte-oubli.png" });
await X.remplit({ cptLogin: "thanh", cptSecours: code.toLowerCase(), cptNeuf: "nouveaumdp" }); await X.attend("!!document.getElementById('cptCode')"); ok("oubli : nouveau code donné", await X.ev("document.getElementById('cptCode').textContent") !== code);
await X.puisRecharge(() => X.clic("#cptNote")); ok("oubli : le compte est là", (await noms(X)).length === 2);
await P.recharge(); await P.attend("!!CPT && !CPT.ok"); ok("PC : session finie, decks et parties toujours là", (await noms(P)).length >= 1 && (await parties(P)).length >= 1);
await deck(P, "Deck session finie", "Jinx"); await P.ecran(); await P.puisRecharge(() => P.remplit({ cptLogin: "thanh", cptPass: "nouveaumdp" })); await P.attend("CPT.ok && !Object.keys(cptLis('file')).length");
ok("PC reconnecté : ce qui attendait est parti, rien en double", surServeur("decks").join() === "deck-du-pc,deck-hors-ligne,deck-session-finie");

// ---------- 5. déconnexion, puis un autre joueur sur le même navigateur
await P.ecran(); await P.pg.screenshot({ path: OUT + "/compte-ouvert.png" }); await P.puisRecharge(() => P.clic("#cptSort")); await P.attend("!!CPT");
ok("déconnecté : plus rien du compte sur l'appareil", (await noms(P)).length === 0 && (await parties(P)).length === 0 && await P.ev("!store.get('rbt-notes') && !store.get('compte:login')"));
await deck(P, "Deck sans compte", "Vi"); await P.ecran(); await P.clic("[data-cpt=inscription]"); await P.pg.uncheck("#cptGarde"); await P.remplit({ cptLogin: "ami", cptNeuf: "motdepasse2" }); await P.attend("!!document.getElementById('cptCode')"); await P.puisRecharge(() => P.clic("#cptNote"));
ok("autre joueur : son compte est vide, le deck de l'appareil n'y entre pas (case décochée)", (await noms(P)).length === 0 && db.prepare("SELECT count(*) n FROM documents d JOIN comptes c ON c.id = d.compte WHERE c.login = 'ami' AND col = 'decks'").get().n === 0);
// ---------- 6. suppression du compte ; ce qui était sur l'appareil revient
await P.ecran(); await P.clic(".cptfin summary"); await P.pg.fill("#cptMdpS", "motdepasse2"); await P.puisRecharge(() => P.clic("#cptSuppr [type=submit]")); await P.attend("!!CPT");
ok("compte supprimé, deck de l'appareil revenu", (await noms(P)).join() === "Deck sans compte" && db.prepare("SELECT count(*) n FROM comptes").get().n === 1);
await P.ctx.close(); await M.ctx.close(); await X.ctx.close();

// ---------- 7. anglais, et site sans serveur de comptes (GitHub Pages)
const E = await appareil(false, URL0 + "?lang=en"); await E.ev("showMenu('reglages')"); await E.clic("#menu [data-m=compte]"); await E.pg.waitForTimeout(300);
for (const v of ["inscription", "oubli", "connexion"]) { if (v !== "connexion") await E.ev(`CPTVU = '${v}', menuRender('compte')`); else await E.ev("CPTVU = null, menuRender('compte')"); await E.pg.waitForTimeout(250); const t = await E.ev("document.querySelector('#menu .cpt').innerText"); ok(`anglais, ${v} : pas de français`, !/[àâçéèêëîïôûù]|mot de passe|compte|appareil/i.test(t)); }
await E.ctx.close(); avecApi = false;
const S = await appareil(true), rouge = []; S.pg.on("console", m => { if (m.type() === "error") rouge.push(m.text()); }); await S.recharge(); await S.ev("showMenu('reglages')"); await S.pg.waitForTimeout(500);
ok("sans serveur de comptes : aucune ligne « Compte », decks et parties dans le navigateur", !(await S.ev("!!document.querySelector('#menu [data-m=compte]')")) && await S.ev("dbh().then(d => d === null)"));
ok(`sans serveur de comptes : aucune erreur dans la console${rouge.length ? " : " + rouge[0] : ""}`, !rouge.length); await S.ctx.close();
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 3).join(" / ") : ""), !errs.length);
await b.close(); site.closeAllConnections(); site.close(); api.closeAllConnections(); api.close();
process.exit(failed ? 1 : 0);
