import { existsSync } from "node:fs";
// Robot de la refonte « Observatory » (2026-12-21) : menu d'accueil et plateau.
// 1. Menu (ordinateur, grand écran, tablette dans les deux sens, téléphones ; français et anglais ; sans deck puis avec un
//    deck et une partie en cours) : pas de défilement horizontal, ni vertical au téléphone (dès 329 × 640), aucun libellé coupé, boutons assez grands au doigt,
//    rien de cliquable caché, chaque bouton mène à son écran.
// 2. Chaque battlefield du catalogue a son illustration (decors/) et elle se charge.
// 3. Plateau : illustration posée dans chaque zone ; chaîne vide invisible ; trois battlefields (posés par l'état) : noms,
//    totaux et étiquettes dans leur zone ; conquête et point marqué animés, sauf en mode sobre.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_accueil.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", BASE = `http://localhost:${PORT}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];
async function open(viewport, { touch = false, url = BASE, motion = "no-preference" } = {}) {
  const ctx = await b.newContext({ viewport, hasTouch: touch, isMobile: touch, reducedMotion: motion });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  await pg.goto(url); await waitFor("typeof READY !== 'undefined' && READY && !!CAT && !$('menu').querySelector('[data-m=new]').disabled");
  return { pg, ev, waitFor, ctx };
}
const X = (n, d, e) => Array(n).fill([d, e]);
const POS = { seed: 1, first: 0, decks: ["akali-g2", "leblanc-iq5"], bf: ["Sigil of the Storm", "Dusk Rose Lab"], ai: [null, null], p: [
  { hand: ["Shuriken Flip", "Noxus Hopeful", "Defy"], base: ["Noxus Hopeful", "Mournful Witness"], bfs: [["Mournful Witness", "Darius, Trifarian"], []], runes: [...X(5, "Fury", false), ...X(2, "Calm", false)], pts: 3 },
  { hand: ["Defy", "Defy"], base: ["Watchful Sentry"], bfs: [[], ["Watchful Sentry"]], runes: [...X(4, "Mind", false), ...X(3, "Order", false)], pts: 5 }] };
const MENU = `(() => { const M = $('menu'), B = [...M.querySelectorAll('.accin button')], vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1; };
  const hit = e => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(), x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.contains(x); };
  return { n: B.length, sw: M.scrollWidth, w: innerWidth, dy: M.scrollHeight - M.clientHeight, coupe: B.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), dehors: B.filter(e => !vis(e)).map(e => e.textContent),
    cache: B.filter(e => !hit(e)).map(e => e.textContent), petit: Math.min(...B.map(e => e.offsetHeight)),
    rub: [...M.querySelectorAll('.accrub b')].filter(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().right > e.nextElementSibling.getBoundingClientRect().left + 1; }).map(e => e.textContent) }; })()`;
const TAILLES = [[1280, 800], [1920, 1080], [1024, 768], [820, 1180, true], [375, 812, true], [360, 640, true], [329, 685, true], [320, 640, true]];
for (const lang of ["fr", "en"]) for (const [w, h, touch] of TAILLES) {
  const P = await open({ width: w, height: h }, { touch, url: `${BASE}?lang=${lang}` });
  const juge = async quoi => {
    const m = await P.ev(MENU), min = touch ? 44 : 32;
    const bon = m.n >= 13 && m.sw <= m.w && (!touch || w < 329 || m.dy <= 0) && !m.coupe.length && !m.dehors.length && !m.cache.length && !m.rub.length && m.petit >= min;
    ok(`menu ${lang} ${w}×${h}, ${quoi} : ${m.n} boutons lisibles, atteignables, ≥ ${min} px${bon ? "" : " " + JSON.stringify(m)}`, bon);
  };
  await juge("sans deck");
  await P.ev(`(async () => { store.set('rbt-train', 'akali-g2'); await bacStart(${JSON.stringify(POS)}, null); showMenu(); menuRender('main'); })()`);
  await P.waitFor("!!document.querySelector('.accin .deckc:not(.none)') && !!document.querySelector('.accin [data-m=resume]')"); await P.pg.waitForTimeout(400);
  await juge("deck et partie en cours");
  await P.ev("$('menu').scrollTop = 0"); await P.pg.screenshot({ path: `${OUT}/accueil-${lang}-${w}.png` });
  await P.ctx.close();
}

const A = await open({ width: 1280, height: 800 });
for (const [m, titre] of [["mydecks", "Mes decks"], ["games", "Mes parties"], ["bilan", "Bilan"], ["puz", "Exercices"], ["help", "Aide"], ["friend", "Jouer avec un ami"], ["pick", "Choisir mon deck"]]) {
  await A.ev("showMenu(); menuRender('main')"); await A.pg.click(`.accin [data-m=${m}]`); await A.pg.waitForTimeout(250);
  ok(`menu → ${titre}`, await A.ev(`!$('menu').classList.contains('accueil') && ($('menu').querySelector('h2') || {}).textContent.startsWith(${JSON.stringify(titre)})`));
}
await A.ev("DU = { st: {}, code: 'AB12', names: ['Moi', 'Un ami au nom long'] }; showMenu(); menuRender('main')");
const du = await A.ev("(() => { const x = document.querySelector('.accin [data-m=duel]'); return x && { t: x.textContent, ti: x.title, tient: x.getBoundingClientRect().right <= innerWidth && x.scrollWidth <= x.clientWidth + 1 }; })()");
ok(`duel en cours : « Retour au duel » remplace « Contre un ami » ${JSON.stringify(du)}`, !!du && du.t === "Retour au duel" && /AB12/.test(du.ti) && du.tient && !(await A.ev("document.querySelector('.accin [data-m=friend]')")));
await A.ev("DU = null; menuRender('main')");
const dec = await A.ev(`(async () => { const n = Object.values(CAT.by).filter(c => c.t === 'Battlefield').map(c => c.n), ko = [];
  await Promise.all(n.map(async x => { const i = new Image(); i.src = decor(x); try { await i.decode(); if (i.naturalWidth < 700) ko.push(x); } catch (e) { ko.push(x); } })); return { n: n.length, ko }; })()`);
ok(`illustrations : ${dec.n} battlefields au catalogue, ${dec.ko.length} sans décor ${dec.ko.join(", ")}`, dec.n >= 70 && !dec.ko.length);

// plateau
for (const [w, h, touch] of [[1280, 800], [375, 812, true]]) for (const motion of ["no-preference", "reduce"]) {
  const P = await open({ width: w, height: h }, { touch, motion }), T = `plateau ${w}×${h}${motion === "reduce" ? " (mode sobre)" : ""}`;
  await P.ev(`bacStart(${JSON.stringify(POS)}, null)`); await P.waitFor("!!(V && !working && V.dec)"); await P.pg.waitForTimeout(500);
  if (motion !== "reduce") {
    ok(`${T} : illustration dans chaque battlefield`, await P.ev("[...document.querySelectorAll('#board .bf')].every(x => /decors\\/[a-z-]+\\.webp/.test(getComputedStyle(x, '::before').backgroundImage))"));
    ok(`${T} : chaîne vide invisible`, await P.ev("(() => { const c = getComputedStyle($('stack')); return c.display === 'none' || c.visibility === 'hidden'; })()"));
    if (!touch) ok(`${T} : score en grand (3 et 5)`, await P.ev("[...document.querySelectorAll('#track .on')].map(x => x.textContent).join() === '5,3' && [...document.querySelectorAll('#track .on')].every(x => parseFloat(getComputedStyle(x).fontSize) > 60)"));
    // trois battlefields (Baron Pit) avec un combat au milieu : même rendu, état modifié à la main
    const n3 = await P.ev(`(() => { window.__V0 = V; const v = structuredClone(V); v.st.bfs.push({ ...structuredClone(v.st.bfs[1]), n: 'Baron Pit', c: null }); v.st.sd = { bf: 1, combat: true, a: 0 }; show(v);
      const R = e => e.getBoundingClientRect(), bad = []; for (const x of document.querySelectorAll('#board .bf')) { const p = R(x); for (const e of x.querySelectorAll('.bname, .bfsum, .sdtag, .ctrl')) { const r = R(e); if (r.width && (r.left < p.left - 1 || r.right > p.right + 1)) bad.push(e.className + ' ' + e.textContent); }
        const nm = R(x.querySelector('.bname')), s = [...x.querySelectorAll('.bfsum')].map(R), t = x.querySelector('.mid .sdtag') && R(x.querySelector('.mid .sdtag'));
        const cr = document.createRange(); cr.selectNodeContents(x.querySelector('.bname')); const nr = Math.min(R(cr).right, nm.right);
        if (nm.width < 20) bad.push('nom écrasé'); if (${!touch} && s.some(q => q.left < nr && q.right > nm.left)) bad.push('total sur le nom ' + x.querySelector('.bname').textContent); if (${!touch} && t && s.some(q => q.right > t.left && q.left < t.right)) bad.push('total sur étiquette'); }
      return { n: document.querySelectorAll('#board .bf').length, bad }; })()`);
    await P.pg.screenshot({ path: `${OUT}/plateau3-${w}.png` });
    ok(`${T} : trois battlefields, rien ne se chevauche ${n3.bad.join(" ; ")}`, n3.n === 3 && !n3.bad.length);
  }
  // conquête et point : show() compare deux états (fxRun)
  const fx = await P.ev(`(async () => { const v0 = window.__V0 || V; FXP = null; show(v0); const v = structuredClone(v0); v.st.bfs[1].c = 0; v.st.pts[0] = 4; show(v); await new Promise(r => setTimeout(r, 60));
    const c = document.querySelector('#board .bf.fx-conq'); return { conq: c ? getComputedStyle(c, '::after').animationName : null, plus: [...document.querySelectorAll('.fxf.pt')].filter(e => getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().left > 0).length }; })()`);
  if (motion === "reduce") ok(`${T} : pas d'animation`, (!fx.conq || fx.conq === "none") && fx.plus === 0);
  else ok(`${T} : conquête et « +1 » animés ${JSON.stringify(fx)}`, fx.conq === "obsConq" && fx.plus === 1);
  await P.ctx.close();
}
ok("aucune erreur JS", !errs.length); if (errs.length) console.log(errs);
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "accueil et plateau : tout est bon");
process.exit(fails ? 1 : 0);
