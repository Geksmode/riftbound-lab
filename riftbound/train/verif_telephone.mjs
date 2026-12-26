import { existsSync, readFileSync, writeFileSync, cpSync, rmSync, mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
// Playwright : celui de l'environnement cloud Claude, sinon le paquet npm « playwright » (CI).
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
// Robot de la mission « telephone » : paysage, chaîne et score adverse, tour visible, « Commencer », éditeur de deck,
// replays, ordinateur inchangé (souris 1400×900), puis installation, hors ligne et nouvelle version (service worker).
// Toucher simulé : ce n'est pas un essai sur un vrai téléphone.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_telephone.mjs <dossier des captures> [port]
// La partie « hors ligne » sert une copie de build/ avec son propre serveur (port choisi par le système) : elle peut
// l'arrêter (vraiment hors ligne) et changer la version servie.
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", URL0 = `http://localhost:${PORT}`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let failed = 0; const errs = [];
const ok = (n, v) => { if (!v) failed++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
async function open(w, h, touch, url = URL0 + "/train.html", opts = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, ...opts });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(120); } throw new Error("attente : " + s); };
  const press = s => touch ? pg.tap(s) : pg.click(s);
  await pg.goto(url);
  return { ctx, pg, ev, waitFor, press };
}
const MENU = "(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return !!b&&!b.disabled})()";
async function newGame(T, seed = 7) {
  await T.waitFor(MENU); await T.press("#menu [data-m=new]"); await T.waitFor("!!document.getElementById('bStart')");
  await T.ev(`document.getElementById('sSeed').value='${seed}'`);
}
async function start(T) { await T.press("#bStart"); await T.waitFor("!!(V && !working)"); }
// Joue avec de vrais touchers : garder la main, une carte jouable de la main, le gros bouton ; les questions par le moteur.
async function play(T, turn, max = 60) {
  let cards = 0, mains = 0;
  for (let i = 0; i < max; i++) {
    await T.waitFor("!!(V && !working)"); await T.pg.waitForTimeout(150);
    if (await T.ev(`V.winner !== null && V.winner !== undefined || V.st.t >= ${turn}`)) break;
    if (await T.ev("!!document.getElementById('bKeep')")) { await T.press("#bKeep"); continue; }
    if (await T.ev("!!V.ask")) { await T.ev("(async()=>{ await answer(V.ask.kind === 'mulligan' ? [] : 0) })()"); continue; }
    const uid = cards <= mains ? await T.ev("(()=>{const c=[...document.querySelectorAll('#board .half.p0 .hand .card.can')].find(x=>x.dataset.uid&&V.dec.options.some(o=>o.k==='play'&&String(o.src)===x.dataset.uid));return c?c.dataset.uid:null})()") : null;
    if (uid) {
      cards++;
      const before = await T.ev("LOGSTACK.length");
      await T.press(`#board .half.p0 .hand [data-uid="${uid}"]`); await T.pg.waitForTimeout(250);
      if (await T.ev(`LOGSTACK.length === ${before} && !document.getElementById('pop').hidden && !!document.querySelector('#pop [data-i]')`)) await T.press("#pop [data-i]");
      await T.ev("(()=>{ if (mode) { mode = null; sel = null; decorate(); } })()");
      continue;
    }
    if (await T.ev("!document.getElementById('bMain').disabled")) { mains++; await T.press("#bMain"); }
  }
  await T.waitFor("!!(V && !working)"); await T.pg.waitForTimeout(500);
  return { cards, mains, turn: await T.ev("V.st.t") };
}
// l'élément est entièrement dans la fenêtre et c'est bien lui qu'on touche en son centre
const reach = sel => `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;const r=e.getBoundingClientRect();if(!r.width||r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1)return false;const h=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!h&&(e===h||e.contains(h))})()`;

// ---------- 1. paysage
for (const [w, h] of [[740, 360], [851, 393]]) {
  const T = await open(w, h, true);
  await newGame(T);
  ok(`${w}×${h} : « Commencer » visible sans défiler`, await T.ev(reach("#bStart")));
  await start(T);
  const r = await play(T, 4);
  ok(`${w}×${h} : plusieurs tours joués au toucher simulé (tour ${r.turn}, ${r.cards} cartes touchées, ${r.mains} appuis sur le gros bouton)`, r.turn >= 4 && r.cards >= 1 && r.mains >= 2);
  const g = await T.ev(`(()=>{const W=document.querySelector('.boardwrap'),R=W.getBoundingClientRect(),f=document.querySelector('#board .bfrow').getBoundingClientRect(),
    c=[...document.querySelectorAll('#board .half.p0 .hand .card')];
    return { bf: f.top >= R.top - 4 && f.bottom <= R.bottom + 4, bfh: Math.round(f.height), hand: c.length, seen: c.filter(x=>{const q=x.getBoundingClientRect(), e=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2); return q.bottom<=innerHeight+2&&q.top>=0&&(x===e||x.contains(e))}).length,
      scroll: W.scrollHeight > W.clientHeight, main: Math.round(document.getElementById('bMain').getBoundingClientRect().height), x: document.documentElement.scrollWidth <= innerWidth + 1 } })()`);
  ok(`${w}×${h} : les battlefields entiers à l'écran (${g.bfh} px de haut)`, g.bf && g.bfh >= 180);
  ok(`${w}×${h} : ma main visible et touchable (${g.seen}/${g.hand} cartes)`, g.hand > 0 && g.seen === g.hand);
  ok(`${w}×${h} : gros bouton accessible (${g.main} px), pas de défilement horizontal`, g.main >= 44 && g.x && await T.ev(reach("#bMain")));
  await T.pg.screenshot({ path: `${OUT}/tel-paysage-${w}.png` });
  await T.ev("document.querySelector('.boardwrap').scrollTop = 0"); await T.pg.waitForTimeout(150);
  const top = await T.ev("(()=>{const s=document.querySelector('#board .half.p1 .score');const q=s.getBoundingClientRect();return q.top>=0&&q.bottom<=innerHeight})()");
  await T.ev("document.querySelector('.boardwrap').scrollTop = 9999"); await T.pg.waitForTimeout(150);
  ok(`${w}×${h} : on atteint en défilant le haut (score adverse) et le bas (ma base)`, g.scroll && top && await T.ev("(()=>{const q=document.querySelector('#board .half.p0 .score').getBoundingClientRect(),R=document.querySelector('.boardwrap').getBoundingClientRect();return q.top>=R.top&&q.bottom<=R.bottom+1})()"));
  if (w === 851) {   // replay de cette partie
    await T.ev("recSave(true)"); await T.pg.waitForTimeout(300); await T.ev("showMenu('games')"); await T.waitFor("!!document.querySelector('[data-rp]')");
    await T.press("[data-rp]"); await T.waitFor("!!(RP && document.getElementById('rpbar'))"); await T.pg.waitForTimeout(400);
    ok("replay de la table en paysage : bouton Lecture et curseur (44 px) accessibles", await T.ev(reach("#bMain")) && await T.ev(reach("#rpRange")) && await T.ev("$('rpRange').getBoundingClientRect().height >= 44"));
    await T.pg.screenshot({ path: `${OUT}/tel-replay-table-${w}.png` });
  }
  await T.ctx.close();
}

// ---------- 2 et 3. portrait : tour visible, chaîne, « Commencer »
for (const [w, h] of [[393, 760], [360, 740]]) {
  const T = await open(w, h, true);
  await newGame(T);
  ok(`${w}×${h} : « Commencer » visible et touchable sans défiler`, await T.ev(reach("#bStart")));
  await start(T);
  const r = await play(T, 3);
  const t = await T.ev("(()=>{const e=document.getElementById('mTurn');return {s:e.textContent,v:e.getBoundingClientRect().width>40}})()");
  ok(`${w}×${h} : à qui le tour, numéro et score affichés (« ${t.s} »)`, t.v && new RegExp(`(À toi|Tour adverse)Tour ${r.turn} · \\d+-\\d+`).test(t.s) && await T.ev(reach("#mTurn")));
  await T.ev("$('stack').innerHTML = '<div class=\"chhead\">Chaîne</div><div class=\"empty\">Chaîne vide</div>'");
  ok(`${w}×${h} : chaîne vide = pas de cadre`, await T.ev("getComputedStyle($('stack')).display === 'none'"));
  await T.ev("$('stack').innerHTML = [1,2,3].map(i => '<div class=\"sitem\"><div class=\"chrow\"><div class=\"card\"></div><div class=\"chtx\"><span class=\"chname\">Sort ' + i + '</span></div></div></div>').join('')");
  const c = await T.ev("(()=>{const s=$('stack').getBoundingClientRect(),q=document.querySelector('#board .half.p1 .score').getBoundingClientRect();return {s:s.height, over:s.left<q.right&&s.right>q.left&&s.top<q.bottom&&s.bottom>q.top}})()");
  ok(`${w}×${h} : chaîne pleine affichée, score adverse toujours lisible`, c.s > 40 && !c.over);
  await T.pg.screenshot({ path: `${OUT}/tel-chaine-${w}.png` });
  await T.ctx.close();
}

// ---------- 4. éditeur de deck sur téléphone
{
  const T = await open(360, 740, true);
  await T.waitFor(MENU); await T.press("#rail [data-rail=mydecks]"); await T.press("#menu [data-m=deck]"); await T.waitFor("!!document.querySelector('.dkc')"); await T.pg.waitForTimeout(500);
  const rows = () => T.ev("(()=>{const c=document.querySelector('.dkcat').getBoundingClientRect(),s=new Set();for(const x of document.querySelectorAll('.dkc')){const r=x.getBoundingClientRect();if(r.top>=c.top&&r.bottom<=c.bottom+1)s.add(Math.round(r.top))}return s.size})()");
  const small = () => T.ev("[...document.querySelectorAll('#deckView button:not(.dkc):not(.dkv), #deckView select, #deckView input[type=search], #dkName, #deckView .dkf .ck')].filter(x=>{const h=x.getBoundingClientRect().height;return h>0&&h<40}).map(x=>x.id||x.textContent.trim().slice(0,12))");
  const n0 = await rows();
  ok(`éditeur 360 : ${n0} rangées de cartes entières à l'ouverture`, n0 >= 2);
  let s = await small(); ok(`éditeur 360 : boutons et champs d'au moins 40 px (${s.join(", ") || "tous"})`, !s.length);
  ok("éditeur 360 : « Fermer » touchable, sans défilement horizontal", await T.ev(reach("#dkClose")) && await T.ev("document.documentElement.scrollWidth <= innerWidth + 1"));
  await T.pg.screenshot({ path: OUT + "/tel-editeur-360.png" });
  await T.press("#dkFT"); await T.pg.selectOption("#dkType", "Spell"); await T.press("[data-dom=Calm]");
  ok("éditeur 360 : filtres dépliés, compteur de filtres actifs (2)", await T.ev("$('dkFT').textContent.replace(/\\s+/g,' ').trim() === 'Filtres 2' && $('dkType').getBoundingClientRect().height >= 40"));
  s = await small(); ok(`éditeur 360 : filtres dépliés, tout fait 40 px (${s.join(", ") || "tous"})`, !s.length);
  await T.press("#dkFT");
  ok("éditeur 360 : filtres repliés, le filtre reste appliqué", await T.ev("$('dkType').getBoundingClientRect().height === 0 && [...document.querySelectorAll('.dkc')].every(x => CAT.by[x.dataset.add].t === 'Spell')"));
  await T.press(".dkc"); await T.pg.waitForTimeout(400);
  ok("éditeur 360 : une carte touchée compte dans le bandeau", await T.ev("/Mon deck · 1\\/40/.test($('dkSheet').textContent) && !document.querySelector('.dkdeck .dkr')?.getBoundingClientRect().height"));
  await T.press("#dkSheet"); await T.pg.waitForTimeout(300);
  ok("éditeur 360 : bandeau déplié, la liste, « Enregistrer » et les vues sont là", await T.ev(reach("#dkSave")) && await T.ev(reach("#dkVImg")) && await T.ev("document.querySelector('.dkdeck .dkr').getBoundingClientRect().height > 0"));
  s = await small(); ok(`éditeur 360 : liste dépliée, tout fait 40 px (${s.join(", ") || "tous"})`, !s.length);
  await T.press("#dkVImg"); await T.pg.waitForTimeout(300); await T.press("#dkCatT"); await T.pg.waitForTimeout(200);
  await T.press("#dkCatT"); await T.press("#dkSheet"); await T.pg.waitForTimeout(200);
  ok("éditeur 360 : vue Images, puis repli", await T.ev("!$('dkVImg').getBoundingClientRect().height && document.querySelector('.dkc').getBoundingClientRect().height > 0"));
  await T.ctx.close();
}

// ---------- 5. lecteur de replays
for (const [w, h] of [[851, 393], [740, 360], [360, 740]]) {
  const T = await open(w, h, true, URL0 + "/replays.html");
  await T.waitFor("+document.getElementById('slider').max > 0", 60000); await T.pg.waitForTimeout(500);
  const g = await T.ev("({ b: Math.min(...[...document.querySelectorAll('.rail button')].map(x => Math.min(x.getBoundingClientRect().width, x.getBoundingClientRect().height))), s: $('slider').getBoundingClientRect().height, top: Math.round($('board').getBoundingClientRect().top), x: document.documentElement.scrollWidth <= innerWidth + 1 })");
  const all = await T.ev("[...document.querySelectorAll('.rail button')].every(x => { const r = x.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth })");
  ok(`replays ${w}×${h} : boutons ≥ 40 px (${g.b}) tous à l'écran, curseur ${g.s} px`, g.b >= 40 && g.s >= 44 && all && g.x);
  if (w > h) ok(`replays ${w}×${h} : en-tête compact (plateau à ${g.top} px du haut)`, g.top <= 150);
  await T.pg.screenshot({ path: `${OUT}/tel-replays-${w}.png` });
  await T.ctx.close();
}

// ---------- ordinateur : rien ne change
{
  const T = await open(1400, 900, false);
  await newGame(T); await start(T); await play(T, 2);
  ok("ordinateur : pas de puce de tour, colonne « tour » et logo en place", await T.ev("getComputedStyle($('mTurn')).display === 'none' && $('turnInfo').getBoundingClientRect().height > 0 && document.querySelector('.topbar h1').getBoundingClientRect().width > 100 && $('ctrl').parentElement.classList.contains('boardgrid')"));
  ok("ordinateur : le plateau reste mis à l'échelle, sans défilement", await T.ev("/scale/.test(document.querySelector('.boardgrid').style.transform)"));
  await T.ev("showMenu('main')"); await T.press("#rail [data-rail=mydecks]"); await T.press("#menu [data-m=deck]"); await T.waitFor("!!document.querySelector('.dkc')");
  ok("ordinateur : éditeur inchangé (filtres visibles, ni bouton « Filtres » ni bandeau)", await T.ev("$('dkType').getBoundingClientRect().height > 0 && !$('dkFT').getBoundingClientRect().width && !$('dkSheet').getBoundingClientRect().width && $('dkName').getBoundingClientRect().height > 0"));
  await T.pg.screenshot({ path: OUT + "/tel-ordi-editeur.png" });
  await T.ctx.close();
}

// ---------- 6. installation, hors ligne, nouvelle version
{
  const dir = mkdtempSync(join(tmpdir(), "rb-tel-"));
  cpSync("build", dir, { recursive: true });
  const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", json: "application/json", wasm: "application/wasm", png: "image/png", jpg: "image/jpeg", mp3: "audio/mpeg", webmanifest: "application/manifest+json" };
  const serve = port => new Promise(res => {
    const s = createServer((q, a) => {
      let p = normalize(decodeURIComponent(new URL(q.url, "http://x").pathname)); if (p.endsWith("/")) p += "train.html";
      let body; try { body = readFileSync(join(dir, p)); } catch (e) { a.writeHead(404); a.end(); return; }
      a.writeHead(200, { "Content-Type": TYPES[p.split(".").pop()] || "application/octet-stream", "Cache-Control": "max-age=600" }); a.end(body);
    });
    s.listen(port, "127.0.0.1", () => res(s));
  });
  let srv = await serve(0); const port = srv.address().port, U = `http://localhost:${port}/train.html`;
  const stop = () => { srv.closeAllConnections(); return new Promise(r => srv.close(r)); };
  const T = await open(393, 851, true, U);
  await T.waitFor(MENU);
  await T.waitFor("!!navigator.serviceWorker.controller", 60000);
  const man = await T.ev("(async()=>{const l=document.querySelector('link[rel=manifest]');if(!l)return null;const m=await (await fetch(l.href)).json();const s=await Promise.all(m.icons.map(async i=>{const r=await fetch(new URL(i.src,l.href));const img=await createImageBitmap(await r.blob());return i.sizes===img.width+'x'+img.height}));return {n:m.name,d:m.display,ok:s.every(Boolean)}})()");
  ok("installation : manifeste lié, icônes aux bonnes tailles", man && man.d === "standalone" && man.ok);
  const keys0 = await T.ev("caches.keys()");
  await newGame(T); await start(T); await play(T, 2);   // une première partie : images et sons vus
  await stop(); await T.ctx.setOffline(true);
  await T.pg.reload();
  await T.waitFor(MENU, 60000);
  await newGame(T, 11); await start(T);
  const r = await play(T, 4);
  ok(`hors ligne (serveur arrêté) : page rechargée, partie contre l'IA jouée (tour ${r.turn})`, r.turn >= 4);
  await T.pg.screenshot({ path: OUT + "/tel-hors-ligne.png" });
  ok("hors ligne : une image jamais vue manque sans rien casser", await T.ev("fetch('atlas/a99.jpg').then(() => false, () => true)"));
  // nouvelle version servie
  const V1 = keys0.find(k => k.startsWith("riftbound-lab-app-"));
  writeFileSync(join(dir, "train.html"), readFileSync(join(dir, "train.html"), "utf8") + "\n<script>window.VERSION_DU_ROBOT = 2</script>");
  writeFileSync(join(dir, "sw.js"), readFileSync(join(dir, "sw.js"), "utf8").replace(/const VERSION = "[^"]*"/, 'const VERSION = "robot2"'));
  srv = await serve(port); await T.ctx.setOffline(false);
  // la partie en cours n'est pas rechargée quand la nouvelle version arrive
  await T.ev("window.PAS_RECHARGE = 1; navigator.serviceWorker.getRegistration().then(r => r.update())");
  await T.waitFor("!!document.getElementById('newVer')", 60000);
  ok("nouvelle version : « recharger » proposé, partie en cours intacte", await T.ev("window.PAS_RECHARGE === 1 && V.st.t >= 4") && await T.ev(reach("#newVerGo")));
  // l'activation (qui efface) peut finir un instant après le changement de contrôleur
  await T.waitFor(`caches.keys().then(k => !k.includes(${JSON.stringify(V1)}))`, 20000).catch(() => {});
  const keys1 = await T.ev("caches.keys()");
  ok(`nouvelle version : l'ancien cache est effacé (${keys1.join(", ")})`, !!V1 && !keys1.includes(V1) && keys1.includes("riftbound-lab-app-robot2"));
  await T.press("#newVerGo"); await T.waitFor("window.VERSION_DU_ROBOT === 2", 60000);
  ok("nouvelle version : prise au rechargement", true);
  await stop(); await T.ctx.setOffline(true); await T.pg.reload(); await T.waitFor(MENU, 60000);
  ok("nouvelle version : c'est elle qui sert hors ligne", await T.ev("window.VERSION_DU_ROBOT === 2"));
  await T.ctx.close();
  // en cadre (artefact claude.ai) : aucune inscription
  writeFileSync(join(dir, "cadre.html"), `<!DOCTYPE html><iframe src="train.html" width="780" height="580"></iframe>`);
  srv = await serve(0);
  const F = await open(800, 600, false, `http://localhost:${srv.address().port}/cadre.html`);
  await F.pg.frameLocator("iframe").locator("#menu .mitem[data-m=new]").waitFor({ timeout: 60000 });
  await F.pg.waitForTimeout(1000);
  const fr = F.pg.frames()[1];
  ok("dans un cadre : ni manifeste ni service worker", !!fr && await fr.evaluate("!document.querySelector('link[rel=manifest]') && !!document.getElementById('menu')") && await fr.evaluate("navigator.serviceWorker ? navigator.serviceWorker.getRegistrations().then(r => r.length === 0) : true"));
  await F.ctx.close(); await stop(); rmSync(dir, { recursive: true, force: true });
}
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 3).join(" / ") : ""), !errs.length);
await b.close();
process.exit(failed ? 1 : 0);
