import { existsSync } from "node:fs";
// Robot de la table inclinée (2026-12-26) : 6° sur ordinateur, réglage « Table inclinée ».
// 1. Un seul plan : chaque coin des zones est là où le met une seule perspective ; ta main, les scores et les boutons ne bougent pas.
// 2. Chaque carte se touche là où on la voit. Vraies souris : carte glissée de la main vers la base, unité glissée vers un battlefield.
// 3. La carte qui vole arrive à la place et à la taille de la vraie carte ; les flèches visent le centre des cartes.
// 4. Réglage coupé : plateau à plat, gardé après rechargement ; fenêtre redimensionnée ; téléphone : jamais incliné.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_incline.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", BASE = `http://localhost:${PORT}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [], X = (n, d, e) => Array(n).fill([d, e]);
const POS = { seed: 1, first: 0, decks: ["akali-g2", "leblanc-iq5"], bf: ["Sigil of the Storm", "Dusk Rose Lab"], ai: [null, null], p: [
  { hand: ["Shuriken Flip", "Noxus Hopeful", "Defy"], base: ["Noxus Hopeful", "Mournful Witness"], bfs: [["Mournful Witness", "Darius, Trifarian"], []], runes: [...X(7, "Fury", false), ...X(3, "Calm", false)], pts: 3 },
  { hand: ["Defy", "Defy"], base: ["Watchful Sentry"], bfs: [[], ["Watchful Sentry"]], runes: [...X(4, "Mind", false), ...X(3, "Order", false)], pts: 5 }] };
async function open(w, h, touch) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch }), pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(`${w} : ${e}`));
  const ev = s => pg.evaluate(s), attends = s => pg.waitForFunction(s, null, { timeout: 60000 });
  const pose = async () => { await attends("typeof READY !== 'undefined' && READY && !!CAT"); await ev(`bacStart(${JSON.stringify(POS)}, null)`); await attends("!!(V && !working && V.dec)"); await pg.waitForTimeout(900); };
  await pg.goto(BASE); await pose();
  return { pg, ev, attends, pose, ctx };
}
const RECTS = `(() => Object.fromEntries([['main', '.half.p0 .hand .card'], ['score', '#track .on'], ['bouton', '#bMain'], ['pile', '.half.p0 .pile']].map(([k, s]) => [k, [...document.querySelectorAll(s)].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(x => Math.round(x * 2) / 2); })])))()`;
// coins des zones : coins à plat (mesurés transform retiré) projetés par une seule perspective, comparés à l'affichage
const PLAN = `(() => { const Z = [...document.querySelectorAll('.incl')], vus = Z.map(z => z.getBoundingClientRect()), tr = Z.map(z => z.style.transform); Z.forEach(z => z.style.transform = 'none');
  const plats = Z.map(z => z.getBoundingClientRect()); Z.forEach((z, i) => z.style.transform = tr[i]); const B = $('board').getBoundingClientRect(), cx = B.left + B.width / 2, a = INCL.deg * Math.PI / 180;
  const P = (x, y) => { const s = INCL.D / (INCL.D - (y - INCL.y) * Math.sin(a)); return [cx + (x - cx) * s, INCL.y + (y - INCL.y) * Math.cos(a) * s]; };
  let pire = 0; Z.forEach((z, i) => { const r = plats[i], c = [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]].map(q => P(...q)), v = vus[i];
    pire = Math.max(pire, Math.abs(Math.min(...c.map(q => q[0])) - v.left), Math.abs(Math.max(...c.map(q => q[0])) - v.right), Math.abs(c[0][1] - v.top), Math.abs(c[2][1] - v.bottom)); }); return { n: Z.length, pire }; })()`;
const TOUCHE = `[...document.querySelectorAll('#board .card[data-uid]')].filter(e => { const r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * .3); return !x || !e.contains(x); }).map(e => e.dataset.card)`;
const A = await open(1440, 810), { pg, ev, attends } = A;
await pg.screenshot({ path: `${OUT}/incline-1440.png` });
let p = await ev(PLAN); ok(`5 zones dans un seul plan (écart au pire ${p.pire.toFixed(2)} px)`, p.n === 5 && p.pire < 1);
const r1 = await ev(RECTS); await ev("SET.incl = false; fitBoard()"); const r0 = await ev(RECTS);
ok("ta main, les scores, les boutons et tes piles ne bougent pas", JSON.stringify(r0) === JSON.stringify(r1) && r1.main.length === 3);
const haut = "document.querySelector('.half.p1 .zbase .card').offsetWidth && document.querySelector('.half.p1 .zbase').getBoundingClientRect().height";
const h0 = await ev(haut); await ev("SET.incl = true; fitBoard()"); const h1 = await ev(haut);
ok(`base adverse encore lisible : hauteur ${h0.toFixed(0)} → ${h1.toFixed(0)} px (au moins 90 %)`, h1 / h0 >= .9 && h1 < h0);
let t = await ev(TOUCHE); ok(`chaque carte se touche là où on la voit ${t.join(", ")}`, !t.length);
const DEDANS = "(() => { const w = document.querySelector('.boardwrap'), W = w.getBoundingClientRect(); return [w.scrollHeight - w.clientHeight, w.scrollWidth - w.clientWidth, [...document.querySelectorAll('#board .card')].filter(e => { const r = e.getBoundingClientRect(); return r.top < W.top - 1 || r.bottom > W.bottom + 1; }).length]; })()";
const d1 = await ev(DEDANS); await ev("SET.incl = false; fitBoard()"); const d0 = await ev(DEDANS); await ev("SET.incl = true; fitBoard()");
ok(`rien ne sort du plateau, pas plus de débordement qu'à plat (${d1} contre ${d0})`, d1[2] === 0 && d1[0] <= d0[0] && d1[1] <= d0[1]);
const bas = await ev("(() => { const h = Math.min(...[...document.querySelectorAll('.half.p0 .hand .card')].map(e => e.getBoundingClientRect().top)); return Math.max(...[...document.querySelectorAll('.half.p0 .zbase .card, .half.p0 .zrunes')].map(e => e.getBoundingClientRect().bottom)) <= h + 8; })()");
ok("ta base ne recouvre pas ta main", bas);

// flèche : une cible, visée au centre
const fl = await ev("(() => { const e = document.querySelector('.half.p1 .zbase .card'), r = e.getBoundingClientRect(), c = centre(e); return Math.hypot(c[0] - r.left - r.width / 2, c[1] - r.top - r.height / 2); })()"); ok("flèches : elles visent le centre affiché", fl < 1);
const bx = await ev("(() => { const e = document.querySelector('.half.p1 .zbase .card'), b = FX.box(e), r = e.getBoundingClientRect(); return [b.w / r.width, b.h / r.height]; })()");
ok(`cartes volantes : taille de la vraie carte (${bx.map(x => x.toFixed(3)).join(" × ")})`, bx.every(x => x > .94 && x < 1.05));

// vraie souris : unité de la main vers la base, vol relevé à chaque image
const glisse = async (de, vers) => { await pg.mouse.move(...de); await pg.mouse.down(); await pg.mouse.move(...vers, { steps: 12 }); await pg.waitForTimeout(120); await pg.mouse.up(); };
const milieu = s => ev(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
const uid = await ev("[...document.querySelectorAll('.half.p0 .hand .card')].find(e => e.dataset.card === 'Noxus Hopeful').dataset.uid"), nb = await ev("V.st.p[MEP].base.length");
await ev(`window.VOL = []; (function f() { const g = document.querySelector('#fxLayer .fxg'); if (g) { const r = g.getBoundingClientRect(); VOL.push([r.left + r.width / 2, r.top + r.height / 2]); } window.__f = requestAnimationFrame(f); })(); 0`);
const z = await ev("(() => { const r = document.querySelector('.half.p0 .zbase').getBoundingClientRect(); return [r.right - 30, r.top + r.height / 2]; })()");
await glisse(await milieu(`.half.p0 .hand [data-uid="${uid}"]`), z);
await attends(`!working && V.st.p[MEP].base.length === ${nb + 1}`); await pg.waitForTimeout(1200);
const fin = await ev(`(() => { cancelAnimationFrame(__f); const c = centre(FX.unit('${uid}')), v = VOL[VOL.length - 1]; return v ? Math.hypot(v[0] - c[0], v[1] - c[1]) : -1; })()`);
ok(`carte glissée de la main vers ta base : jouée, le vol finit sur la vraie carte (écart ${fin.toFixed(1)} px)`, fin >= 0 && fin < 14);
p = await ev(PLAN); ok("toujours un seul plan après le coup", p.n === 5 && p.pire < 1);
// unité de la base vers un battlefield
const un = await ev("(() => { const o = V.dec.options.find(o => o.k === 'move' && String(o.loc) === '1'); return o && String(o.us[0]); })()");
ok("une unité peut avancer (préparation)", !!un);
if (un) { await glisse(await milieu(`.half.p0 .zbase [data-uid="${un}"]`), await milieu(".bf:nth-child(2) .side:not(.top)")); await pg.waitForTimeout(200);
  ok("unité glissée vers le second battlefield : déplacement préparé au bon endroit", await ev("!!mode && mode.type === 'move' && String(mode.dest) === '1'"));
  await pg.click("#fOk"); await attends(`!working && V.st.bfs[1].u.some(u => String(u.u) === '${un}')`); await pg.waitForTimeout(900); ok("déplacement joué", true); }
await pg.screenshot({ path: `${OUT}/incline-coup.png` });

// trois battlefields, fenêtre redimensionnée, réglage
await ev("(() => { const v = structuredClone(V); v.st.bfs.push({ ...structuredClone(v.st.bfs[1]), n: 'Baron Pit', c: null, u: [] }); window.__V0 = V; show(v); })()"); p = await ev(PLAN); ok("trois battlefields : même plan", p.n === 5 && p.pire < 1); await ev("show(__V0)");
for (const [w, h] of [[1100, 760], [1920, 1080]]) { await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(300); p = await ev(PLAN); t = await ev(TOUCHE); ok(`fenêtre ${w}×${h} : un seul plan, cartes touchables ${t.join(", ")}`, p.n === 5 && p.pire < 1 && !t.length); await pg.screenshot({ path: `${OUT}/incline-${w}.png` }); }
await pg.click("#bSon"); await pg.click("#setIncl"); ok("réglage coupé : table à plat", await ev("!SET.incl && !document.querySelector('.incl') && [...document.querySelectorAll(INCL_Z)].every(z => getComputedStyle(z).transform === 'none')"));
await pg.reload(); await A.pose(); ok("réglage gardé après rechargement", await ev("!SET.incl && !document.querySelector('.incl')"));
await A.ctx.close();
for (const [w, h] of [[390, 844], [844, 390]]) { const M = await open(w, h, true); ok(`téléphone ${w}×${h} : jamais incliné`, await M.ev("SET.incl && !document.querySelector('.incl')")); await M.ctx.close(); }
ok("aucune erreur JS", !errs.length); if (errs.length) console.log(errs);
await b.close(); console.log(fails ? `${fails} ÉCHEC(S)` : "table inclinée : tout est bon"); process.exit(fails ? 1 : 0);
