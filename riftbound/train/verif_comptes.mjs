import { existsSync, readFileSync } from "node:fs";
import { createServer, request } from "node:http";
import { join, normalize } from "node:path";
// Playwright : celui de l'environnement cloud Claude, sinon le paquet npm « playwright » (CI).
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const { application, ouvreBase } = await import(new URL("../../serveur/comptes.mjs", import.meta.url));
// Robot des comptes (2026-12-30) : la vraie page et le vrai serveur de comptes sous une même adresse, comme en production (serveur/README.md).
// Deux « appareils » (ordinateur et téléphone simulé) : inscription, code de secours, decks et parties qui suivent, coupure du serveur, session
// finie, mot de passe oublié, deux joueurs sur le même navigateur, suppression, deux appareils ouverts en même temps ; et sans serveur de comptes : rien ne s'affiche.
// Usage : node verif_comptes.mjs <dossier des captures>
const OUT = process.argv[2] || ".";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let failed = 0; const errs = [];
const ok = (n, v) => { if (!v) failed++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", json: "application/json", wasm: "application/wasm", png: "image/png", jpg: "image/jpeg", webp: "image/webp", mp3: "audio/mpeg", webmanifest: "application/manifest+json" };
const db = ouvreBase(":memory:"), api = application(db, { proxy: true }); await new Promise(r => api.listen(0, "127.0.0.1", r));
let coupe = false, avecApi = true, v030 = false;   // v030 : serveur de comptes 0.3.0, qui ne lit pas « ?si= » et ne l'annonce pas ; coupe : le serveur de comptes ne répond plus ; avecApi = false : GitHub Pages
const site = createServer((q, a) => {
  if (q.url.startsWith("/api/") && avecApi) {
    if (coupe) return q.socket.destroy();
    const p = request({ host: "127.0.0.1", port: api.address().port, path: v030 ? q.url.split("?")[0] : q.url, method: q.method, headers: { ...q.headers, "x-forwarded-for": "10.0.0.1" } }, r => { if (v030 && q.url === "/api/moi") return r.on("data", x => { const { si, ...j } = JSON.parse(x); a.writeHead(200, { "Content-Type": "application/json" }); a.end(JSON.stringify(j)); }); a.writeHead(r.statusCode, r.headers); r.pipe(a); });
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
await P.ev("store.set('rbt-cout', JSON.stringify({ [REC.id]: { v: 1, pc: 1 }, autre: { v: 1 } })), store.set('rbt-nivt', '7'), store.set('rbt-vit', '1')");
await P.ev("store.set('rbt-notes', JSON.stringify({ g1: { 3: 'note du PC' } })), cptVeille()"); await P.attend("!!cptLis('vers')['rbt-notes']");

// ---------- 2. le téléphone retrouve tout
const M = await appareil(true); await deck(M, "Deck du téléphone", "LeBlanc"); await M.ev("store.set('rbt-cout', JSON.stringify({ tel: { v: 1 } })), store.set('rbt-nivt', '3')");
await M.ecran(); await M.pg.screenshot({ path: OUT + "/compte-connexion-tel.png" });
await M.remplit({ cptLogin: "thanh", cptPass: "pasle bon" }); await M.attend("/incorrect/.test(document.getElementById('cptErr').textContent)"); ok("mauvais mot de passe : message, rien ne change", (await noms(M)).length === 1);
await M.puisRecharge(() => M.remplit({ cptLogin: "thanh", cptPass: "motdepasse1" })); await M.attend("CPT.ok && !Object.keys(cptLis('file')).length && cptSuit.fait");
ok(`téléphone : decks réunis (${(await noms(M)).join(", ")})`, (await noms(M)).join() === "Deck du PC,Deck du téléphone");
const g = await parties(M); ok("téléphone : la partie du PC est dans « Parties »", g.length === 1 && g[0][1] >= 4); ok("téléphone : les notes suivent", await M.ev("store.get('rbt-notes').includes('note du PC')"));
const cout = T => T.ev("Object.keys(jsonObj(store.get('rbt-cout'))).length"); ok("téléphone : « Ce qui te coûte » réuni avec le sien, son niveau de tournoi reste le sien", await cout(M) === 3 && await M.ev("store.get('rbt-nivt') === '3' && store.get('rbt-vit') === null"));
await M.ev(`showMenu('games')`); await M.attend("!!document.querySelector('#menu [data-rs], #menu [data-rp]')"); await M.ev(`resumeGame(window.__GAMES[0])`); await M.attend("!!(V && !working && META)");
ok("téléphone : la partie commencée sur le PC se continue", await M.ev("REC && REC.moves.length >= 4")); await joue1(M);
async function joue1(T) { const n = await T.ev("REC.moves.length"); await T.ev(`(async()=>{ if (V.ask) await answer(V.ask.kind === 'mulligan' ? [] : 0); else await choose(V.dec.options.findIndex(o => o.k === 'end' || o.k === 'pass')) })()`); await T.attend(`!working && REC.moves.length > ${n}`); await T.ev("recSave(true)"); await T.pg.waitForTimeout(1500); }
await P.recharge(); const g2 = await parties(P); ok("PC : il voit le coup joué au téléphone", g2.length === 1 && g2[0][1] > g[0][1]);
// deck effacé d'un côté : il ne revient pas de l'autre
await P.ev("(async()=>{ delete MYDECKS['deck-du-telephone']; persist('deck-du-telephone'); await (await dbh()).collection('decks').doc('deck-du-telephone').delete(); })()"); await M.recharge(); ok("deck effacé sur le PC : parti du téléphone", (await noms(M)).join() === "Deck du PC");

// ---------- 3. coupure du serveur : on joue, tout part au retour
const bilan = async T => { await T.ev("showMenu('bilan')"); await T.attend("!!document.querySelector('#bilCout, #bilNone, #bilBox .mcard')"); await T.pg.waitForTimeout(200); };
coupe = true; await M.recharge(); await bilan(M); ok("serveur coupé : ouvrir le Bilan n'efface aucun résumé", await cout(M) === 3); await M.ev("showMenu('main')"); ok("serveur coupé : la page s'ouvre avec les decks et les parties", (await noms(M)).length === 1 && (await parties(M)).length === 1);
await deck(M, "Deck hors ligne", "Kai'Sa"); await joue(M, 3); await M.ev("recSave(true)"); await M.pg.waitForTimeout(800);
ok("serveur coupé : deck et partie en attente", await M.ev("Object.keys(cptLis('file')).length") === 2 && surServeur("decks").length === 1);
coupe = false; await M.recharge(); await M.attend("CPT.ok && !Object.keys(cptLis('file')).length"); ok("serveur revenu : tout est parti", surServeur("decks").length === 2 && surServeur("games").length === 2);
await bilan(M); ok("serveur là : seuls les résumés de parties effacées partent", await cout(M) === 1);
// le serveur tombe pendant la visite, et la copie d'ici n'a pas toutes les parties : le Bilan rouvert ne prend pas les absentes pour des effacées
coupe = true; await M.ev("(() => { const l = localGames(); for (const k of Object.keys(jsonObj(store.get('rbt-cout')))) delete l[k]; stSet(LOCAL_GAMES, JSON.stringify(l)); CPTGAMES[0] = 0; showMenu('main'); })()"); await bilan(M);
ok("serveur coupé en cours de route : aucun résumé effacé", await cout(M) === 1); coupe = false; await M.recharge(); await M.attend("CPT.ok && cptSuit.fait");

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
ok("déconnecté : plus rien du compte sur l'appareil", (await noms(P)).length === 0 && (await parties(P)).length === 0 && await P.ev("!store.get('rbt-notes') && !store.get('rbt-cout') && !store.get('compte:login')")); ok("déconnecté : niveau du tournoi et vitesse de Sehuy gardés", await P.ev("store.get('rbt-nivt') === '7' && store.get('rbt-vit') === '1'"));
await deck(P, "Deck sans compte", "Vi"); await P.ecran(); await P.clic("[data-cpt=inscription]"); await P.pg.uncheck("#cptGarde"); await P.remplit({ cptLogin: "ami", cptNeuf: "motdepasse2" }); await P.attend("!!document.getElementById('cptCode')"); await P.puisRecharge(() => P.clic("#cptNote"));
ok("autre joueur : son compte est vide, le deck de l'appareil n'y entre pas (case décochée)", (await noms(P)).length === 0 && db.prepare("SELECT count(*) n FROM documents d JOIN comptes c ON c.id = d.compte WHERE c.login = 'ami' AND col = 'decks'").get().n === 0);
// ---------- 6. suppression du compte ; ce qui était sur l'appareil revient
await P.ecran(); await P.clic(".cptfin summary"); await P.pg.fill("#cptMdpS", "motdepasse2"); await P.puisRecharge(() => P.clic("#cptSuppr [type=submit]")); await P.attend("!!CPT");
ok("compte supprimé, deck de l'appareil revenu", (await noms(P)).join() === "Deck sans compte" && db.prepare("SELECT count(*) n FROM comptes").get().n === 1);
await P.ctx.close(); await M.ctx.close(); await X.ctx.close();

// ---------- 6 bis. plantage du moteur, compte connecté : le coup fautif, déjà parti au serveur, ne revient pas ; un appareil plus avancé reste protégé
{
  const G = () => db.prepare("SELECT corps FROM documents WHERE col = 'games' AND compte = (SELECT id FROM comptes WHERE login = 'plante')").all().map(x => JSON.parse(x.corps)), vrais = g => JSON.stringify(g.moves.filter(m => m[0] !== "hint"));
  const libre = "!!(V && !working && document.getElementById('modal').hidden)", TOASTS = "window.__dits = [], new MutationObserver(() => { const t = document.getElementById('aiLine'); if (!t.hidden) __dits.push(t.textContent); }).observe(document.getElementById('aiLine'), { attributes: true, childList: true, characterData: true, subtree: true }), 0";
  const coup = (T, k = "end") => T.ev(`(()=>{ if (V.ask) return void answer(V.ask.kind === 'mulligan' ? [] : 0); const o = V.dec.options; choose((o.find(x => x.k === '${k}') || o.find(x => x.k === 'pass') || o[0]).i); })()`);
  // le tour de Sehuy dure 3 s puis plante : le coup d'avant a le temps de partir au serveur
  const piege = T => T.ev(`(() => { const T0 = T; window.__on = true; T = new Proxy({}, { get: (_, fn) => typeof fn !== "string" || fn === "then" ? undefined : (...a) => __on && fn === "step" ? sleep(3000).then(() => recSave(true)).then(() => sleep(600)).then(() => engineCall({ fn, args: a, exec: '[["bf_ctrl",99,"me"]]' })) : T0[fn](...a) }); })()`);
  const plante = async T => { await T.attend(libre + " && !!V.dec && V.dec.options.some(o => o.k === 'end')"); await piege(T); await coup(T); await T.attend("!!document.getElementById('mortGo')"); await T.pg.waitForTimeout(1500); await T.ev("__on = false, 0"); };
  const A = await appareil(false); await A.ecran(); await A.clic("[data-cpt=inscription]"); await A.remplit({ cptLogin: "plante", cptNeuf: "motdepasse1" }); await A.attend("!!document.getElementById('cptCode')"); await A.puisRecharge(() => A.clic("#cptNote")); await A.attend("!!CPT && CPT.ok");
  await joue(A, 1); await A.attend(libre + " && !!V.dec"); for (let i = 0; i < 20 && !(await A.ev("V.dec && V.dec.options.some(o => o.k === 'end')")); i++) { await coup(A, "pass"); await A.attend(libre); }
  await A.ev("recSave(true)"); await A.pg.waitForTimeout(800); const avant = vrais(G()[0]), etat = await A.ev("JSON.stringify([V.st, V.dec])"); await A.ev(TOASTS); await plante(A);
  ok(`plantage, compte connecté : le serveur n'a plus le coup fautif (${vrais(G()[0]).length - avant.length} caractères de trop)`, G().length === 1 && vrais(G()[0]) === avant);
  ok(`plantage : pas de faux « avancé sur un autre appareil » (${(await A.ev("__dits")).join(" | ")})`, !(await A.ev("__dits.some(t => /autre appareil/.test(t))")));
  await A.pg.screenshot({ path: OUT + "/compte-plantage.png" }); await A.clic("#mortMenu"); await A.recharge(); await A.attend("!!document.querySelector('#dLast [data-rs]')"); await A.clic("#dLast [data-rs]"); await A.attend(libre);
  ok("rechargement puis « Continuer » : juste avant le coup fautif", await A.ev("JSON.stringify(REC.moves.filter(m => m[0] !== 'hint'))") === avant && await A.ev("JSON.stringify([V.st, V.dec])") === etat);
  await coup(A, "pass"); await A.attend(libre); await A.ev("recSave(true)"); await A.pg.waitForTimeout(800); ok("la suite s'ajoute à la même partie, une seule au serveur et dans « Parties »", G().length === 1 && vrais(G()[0]).length > avant.length && (await parties(A)).length === 1);
  // vrai second appareil : il avance de plusieurs coups, puis le premier, resté ouvert, plante
  const B = await appareil(true); await B.ecran(); await B.puisRecharge(() => B.remplit({ cptLogin: "plante", cptPass: "motdepasse1" })); await B.attend("CPT.ok && cptSuit.fait"); await B.ev("fetchGames().then(g => resumeGame(g[0]))"); await B.attend("!!REC && " + libre);
  for (let i = 0; i < 6; i++) { const n = await B.ev("REC.moves.length"); await coup(B); await B.attend(`REC.moves.length > ${n} && ` + libre); } await B.ev("recSave(true)"); await B.pg.waitForTimeout(1200); const loin = vrais(G()[0]);
  await A.ev(TOASTS); for (let i = 0; i < 20 && !(await A.ev("V.dec && V.dec.options.some(o => o.k === 'end')")); i++) { await coup(A, "pass"); await A.attend(libre); } await plante(A);
  ok(`second appareil plus avancé (${await A.ev("REC ? REC.moves.length : Object.values(localGames())[0].moves.length")} coups ici, ${G()[0].moves.length} au serveur) : sa partie n'est pas remplacée`, G().length === 1 && vrais(G()[0]) === loin);
  ok("et l'appareil en retard le dit", await A.ev("__dits.some(t => /autre appareil/.test(t))"));
  await A.ctx.close(); await B.ctx.close();
}

// ---------- 7. anglais, et site sans serveur de comptes (GitHub Pages)
const E = await appareil(false, URL0 + "?lang=en"); await E.ev("showMenu('reglages')"); await E.clic("#menu [data-m=compte]"); await E.pg.waitForTimeout(300);
for (const v of ["inscription", "oubli", "connexion"]) { if (v !== "connexion") await E.ev(`CPTVU = '${v}', menuRender('compte')`); else await E.ev("CPTVU = null, menuRender('compte')"); await E.pg.waitForTimeout(250); const t = await E.ev("document.querySelector('#menu .cpt').innerText"); ok(`anglais, ${v} : pas de français`, !/[àâçéèêëîïôûù]|mot de passe|compte|appareil/i.test(t)); }
// ---------- 6 ter. un compte ouvert sur deux appareils : ce que l'un ajoute n'efface pas ce que l'autre a gardé, et ce qui est effacé ne revient pas
{
  const A = await appareil(false), B = await appareil(true);
  await A.ecran(); await A.clic("[data-cpt=inscription]"); await A.remplit({ cptLogin: "duo", cptNeuf: "motdepasse1" }); await A.attend("!!document.getElementById('cptCode')"); await A.puisRecharge(() => A.clic("#cptNote"));
  await B.ecran(); await B.puisRecharge(() => B.remplit({ cptLogin: "duo", cptPass: "motdepasse1" })); const pret = T => T.attend("!!CPT && CPT.ok && cptSuit.fait && !cptVeille.la"); await pret(A); await pret(B);
  const change = (T, k, f) => T.ev(`(() => { const o = jsonObj(store.get('${k}')); (${f})(o); store.set('${k}', JSON.stringify(o)); })()`), envoie = async (T, fin = false) => { await T.attend("!cptVeille.la"); await T.ev(`cptVeille(${fin})`); };
  const lettres = o => Object.entries(o.x || {}).map(([l, v]) => l + (v.t === "1" ? "" : v.t)).sort().join(""), la = k => lettres(JSON.parse(JSON.parse(db.prepare("SELECT corps FROM documents WHERE col = 'cles' AND id = ? AND compte = (SELECT id FROM comptes WHERE login = 'duo')").get(k).corps).v)), ici = async (T, k) => lettres(await T.ev(`jsonObj(store.get('${k}'))`));
  const met = l => `o => { for (const l of '${l}') (o.x = o.x || {})[l] = { t: '1' }; }`, ote = l => `o => { delete o.x['${l}']; }`;
  // par les vrais boutons : un plan de side et une note sur chaque appareil, puis un effacement
  const id = await deck(A, "Deck duo", "Akali"); await joue(A, 3); await A.ev("recSave(true)"); await A.pg.waitForTimeout(800); await B.recharge(); await pret(B); await A.recharge(); await pret(A);
  const LG = await A.ev("CAT.legends.map(l => l.n).slice(0, 2)"), plan = async (T, lg, note) => { await T.ev(`splOpen(${JSON.stringify(lg)}, ${JSON.stringify(id)})`); if (note) { await T.pg.fill("#splNote", note); await T.clic("#splSave"); await T.attend("SPL.msg === 'Plan enregistré.'"); } else await T.clic("#splDel"); await T.ev("closeModal()"); await envoie(T); };
  const gardes = async (T, k, i) => (await T.ev(`Object.keys(jsonObj(store.get('${k}'))[${JSON.stringify(i)}] || {})`)).sort().join();
  await plan(A, LG[0], "du PC"); await plan(B, LG[1], "du téléphone"); ok("boutons, plans de side : les deux plans sont là", await gardes(B, "rbt-sideplans", id) === [...LG].sort().join());
  await plan(A, LG[0]); await plan(B, LG[1], "du téléphone, revu"); await A.recharge(); await pret(A); ok("boutons, plan supprimé sur le PC : il ne revient pas", await gardes(B, "rbt-sideplans", id) === LG[1] && await gardes(A, "rbt-sideplans", id) === LG[1]);
  for (const T of [A, B]) { await T.ev("(async () => { hideMenu(); await startReplay((await fetchGames())[0]); })()"); await T.attend("!!RP && !RP.busy && !!RP.r"); await T.ev("RP.fold && document.getElementById('rpFold').click()"); }   // téléphone : replay replié d'office, les notes sont dans le détail
  const G = await A.ev("RP.g.id"), note = async (T, j, t) => { await T.ev(`rpGo(RP.r.mine[${j}][0])`); await T.attend(`!RP.busy && rpJ(RP.k) === ${j} && !!document.querySelector('#rpNoteE')`); if (t) { await T.clic("#rpNoteE"); await T.pg.fill("#rpNoteT", t); await T.clic("#rpNoteOk"); } else await T.clic("#rpNoteD"); await envoie(T); };
  await note(A, 0, "note du PC"); await note(B, 1, "note du téléphone"); ok("boutons, notes : les deux notes sont là", await gardes(B, "rbt-notes", G) === "0,1");
  await note(A, 0); await note(B, 2, "autre note"); ok("boutons, note effacée sur le PC : elle ne revient pas", await gardes(B, "rbt-notes", G) === "1,2");
  // autres formes : versions de decks (listes, la plus récente d'abord), plans de jeu, essais des exercices ; sans commun (copie de la 0.3.0), tout est gardé
  const unit = (k, commun, la, ici) => A.ev(`cptReunit('${k}', ${JSON.stringify(JSON.stringify(la))}, ${JSON.stringify(JSON.stringify(ici))}, ${commun ? `cptArbre(${JSON.stringify(commun)}, CPT_FOND['${k}'] || 1)` : "undefined"})`), v = t => ({ t, d: 1 }), pareil = (n, u, voulu) => ok(`réunion, ${n} (${u})`, u === JSON.stringify(voulu));
  pareil("versions de decks", await unit("rbt-dkhist", { d: [v("1")] }, { d: [v("2"), v("1")] }, { d: [v("3"), v("1")] }), { d: [v("3"), v("2"), v("1")] });
  pareil("plans de jeu", await unit("rbt-plans", { d: { gen: { t1: 1 }, vs: { L: 1, M: 1 } } }, { d: { gen: { t1: 2 }, vs: { L: 1, M: 1, N: 1 } } }, { d: { gen: { t1: 1, t2: 1 }, vs: { M: 1 } } }), { d: { gen: { t1: 2, t2: 1 }, vs: { M: 1, N: 1 } } });
  pareil("exercices", await unit("rbt-puz", { g: { n: 2, done: {} }, h: { n: 1 } }, { g: { n: 2, done: { 4: 1 } }, h: { n: 1 } }, { g: { n: 2, done: { 7: 0 } } }), { g: { n: 2, done: { 4: 1, 7: 0 } } });
  pareil("sans commun", await unit("rbt-notes", null, { g: { 1: "a" } }, { g: { 2: "b" }, h: { 3: "c" } }), { g: { 1: "a", 2: "b" }, h: { 3: "c" } });
  for (v030 of [false, true]) for (const [k, nom] of [["rbt-sideplans", "plans de side"], ["rbt-notes", "notes"]]) {
    for (const T of [A, B]) { await T.recharge(); await pret(T); }
    const n = `deux appareils ouverts, ${nom}${v030 ? ", serveur 0.3.0" : ""}`, dit = (t, voulu, ...vus) => ok(`${n} : ${t} (voulu ${voulu}, vu ${vus.join(" ")})`, vus.every(x => x === voulu));
    await change(A, k, met("ab")); await envoie(A); await change(B, k, met("c")); await envoie(B); dit("le PC garde a et b, le téléphone ajoute c", "abc", la(k), await ici(B, k));
    await change(A, k, met("d")); await envoie(A); dit("le PC reçoit c en ajoutant d", "abcd", la(k), await ici(A, k));
    await change(A, k, ote("a")); await envoie(A); await change(B, k, met("e")); await envoie(B); dit("a effacé sur le PC ne revient pas du téléphone", "bcde", la(k), await ici(B, k));
    await change(A, k, ote("b")); await envoie(A); await change(B, k, "o => { (o.x = o.x || {}).b = { t: '2' }; }"); await envoie(B); dit("b effacé sur le PC mais modifié sur le téléphone : gardé", "b2cde", la(k), await ici(B, k));
    await change(A, k, met("f")); await envoie(A); await change(B, k, met("g")); await envoie(B, true); await envoie(B); dit("envoi en quittant la page", "b2cdefg", la(k), await ici(B, k));
    coupe = true; await change(A, k, ote("c")); await envoie(A); coupe = false; await change(B, k, met("h")); await envoie(B); await A.recharge(); await pret(A); dit("c effacé hors ligne, page rouverte", "b2defgh", la(k), await ici(A, k));
    if (!v030) { await change(A, k, met("i")); await change(B, k, met("j")); await Promise.all([envoie(A), envoie(B)]); await envoie(A); await envoie(B); dit("les deux envoient au même instant", "b2defghij", la(k)); }
    await A.recharge(); await pret(A); await change(A, k, "o => { delete o.x; }"); await envoie(A); await B.recharge(); await pret(B); dit("tout effacé sur le PC", "", la(k), await ici(B, k));
  }
  v030 = false; await A.ctx.close(); await B.ctx.close();
}
await E.ctx.close(); avecApi = false;
const S = await appareil(true), rouge = []; S.pg.on("console", m => { if (m.type() === "error") rouge.push(m.text()); }); await S.recharge(); await S.ev("showMenu('reglages')"); await S.pg.waitForTimeout(500);
ok("sans serveur de comptes : aucune ligne « Compte », decks et parties dans le navigateur", !(await S.ev("!!document.querySelector('#menu [data-m=compte]')")) && await S.ev("dbh().then(d => d === null)"));
ok(`sans serveur de comptes : aucune erreur dans la console${rouge.length ? " : " + rouge[0] : ""}`, !rouge.length); await S.ctx.close();
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 3).join(" / ") : ""), !errs.length);
await b.close(); site.closeAllConnections(); site.close(); api.closeAllConnections(); api.close();
process.exit(failed ? 1 : 0);
