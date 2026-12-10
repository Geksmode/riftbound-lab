import { existsSync } from "node:fs";
// Robot des indications et animations façon Rift Duels (2026-12-10) : pastilles de type et de timing sur les cartes de la
// main (unité, champion, sort + Action, sort + Reaction, équipement), animations après de vrais coups joués par le
// moteur (sort qui blesse : secousse et « −3 » ; unité jouée : entrée ; unité déplacée : déplacement ; battlefield
// conquis : point marqué), chaîne en liste (#1, cibles, « Se résout en premier ») et rôles du combat (épée, bouclier)
// rendus sur l'état réel avec une chaîne et un combat posés à la main, réglage « Animations des cartes » coupé, aucune
// erreur JS. Ordinateur et téléphone. Les coups passent par les fonctions de la page (T.act), pas par des touchers.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_riftduels.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
let pg; const errs = [];
const ev = s => pg.evaluate(s);
const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
const py = code => ev(`pyExec(${JSON.stringify(code)})`);
// jusqu'à ce que ce soit à nouveau à toi en phase principale : questions (première option) et passes
async function settle() {
  for (let i = 0; i < 30; i++) {
    await waitFor("!!(V && !working)");
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
    if (await ev("!!(V.dec && V.dec.kind !== 'main' && V.dec.options.some(o => o.k === 'pass'))")) { await ev("(async()=>{ await pump(J(T.act(V.dec.options.findIndex(o => o.k === 'pass')))) })()"); continue; }
    break;
  }
}
// joue l'option choisie par un prédicat (texte JS sur o) et rend les classes fx- vues et les nombres flottants
async function play(pred, what) {
  await ev("window.FXLOG = []");
  const i = await ev(`V.dec.options.findIndex(o => ${pred})`);
  ok(`${what} : coup offert par le moteur`, i >= 0);
  if (i < 0) return { fx: [], fl: [] };
  await ev(`(async()=>{ await pump(J(T.act(${i}))) })()`);
  await settle();
  await pg.waitForTimeout(80);
  const r = JSON.parse(await ev("JSON.stringify({ fx: FXLOG.slice(), fl: FXFL.slice() })"));
  await ev("FXFL.length = 0");
  return r;
}
async function partie(mob) {
  const T0 = mob ? "téléphone" : "ordinateur";
  pg = await (await b.newContext(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1400, height: 900 } })).newPage();
  pg.on("pageerror", e => errs.push(T0 + " : " + String(e)));
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  await pg.click("[data-m=new]"); await waitFor("!!document.getElementById('bStart')");
  await ev("document.getElementById('sSeed').value='4'; document.getElementById('sFirst').value='0'"); await pg.click("#bStart");
  for (let i = 0; i < 200; i++) {
    await waitFor("!!(V && !working)");
    if (await ev("!!document.getElementById('bKeep')")) { await pg.click("#bKeep"); continue; }
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
    if (await ev("!!(V.dec && V.dec.kind === 'main')")) break;
    await ev("(async()=>{ await pump(J(T.act(0))) })()");
  }
  // classes fx- posées sur la page, et nombres flottants créés
  await ev(`window.FXLOG = []; window.FXFL = [];
    new MutationObserver(ms => ms.forEach(m => {
      if (m.type === "attributes") { const c = m.target.getAttribute("class") || "", f = c.match(/\\bfx-\\w+/g); if (f) FXLOG.push(...f.map(x => x + ":" + (m.target.dataset.uid || m.target.className.split(" ")[0]))); }
      else m.addedNodes.forEach(n => { if (n.classList && n.classList.contains("fxf")) FXFL.push(n.className + ":" + n.textContent); });
    })).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });`);
  await py(JSON.stringify([   // opérations de rust/src/train_dbg.rs
    ["runes", "me", ["Fury", "Fury", "Fury", "Fury", "Fury", "Fury", "Fury"]], ["hand_clear", "me"],
    { as: "JX", op: ["card", "me", "Jinx, Demolitionist", "hand"] }, { as: "WS", op: ["card", "me", "Watchful Sentry", "hand"] },
    { as: "RAY", op: ["card", "me", "Hextech Ray", "hand"] }, { as: "DEFY", op: ["card", "me", "Defy", "hand"] },
    { as: "SUN", op: ["card", "me", "Sun Disc", "hand"] },
    { as: "WURM", op: ["board", "op", "Magma Wurm", 0, true] }, ["bf_ctrl", 0, "op"],
    { as: "MW", op: ["board", "me", "Mournful Witness", "base", true] },
    ["d_none"]]));
  await ev("(async()=>{ await pump(J(T.step())) })()"); await waitFor("!!(V && !working)"); await pg.waitForTimeout(300);
  const U = {}; for (const k of ["JX", "WS", "RAY", "DEFY", "SUN", "WURM", "MW"]) U[k] = String(await ev(`pyGet('${k}')`));
  // 1. pastilles de la main
  const ty = async k => ev(`(() => { const e = document.querySelector('#board .half.p0 .hand [data-uid="${U[k]}"]'); return e ? [...e.querySelectorAll('.ty .tyi')].map(i => i.classList[1]).join('+') : 'absente'; })()`);
  const want = { JX: "champ", WS: "unit", RAY: "spell+action", DEFY: "spell+react", SUN: "gear" };
  for (const [k, w] of Object.entries(want)) { const g = await ty(k); ok(`${T0} : pastille de ${k} = ${w} (${g})`, g === w); }
  const tyIn = await ev(`(() => { const e = document.querySelector('#board .half.p0 .hand [data-uid="${U.RAY}"]'), t = e.querySelector('.ty'), a = e.getBoundingClientRect(), r = t.getBoundingClientRect(); return r.width > 8 && r.left >= a.left - 8 && r.bottom <= a.bottom + 8 && r.top > a.top + a.height / 2 && t.title === 'Sort · Action'; })()`);
  ok(`${T0} : pastille en bas à gauche de la carte, titre « Sort · Action »`, tyIn);
  ok(`${T0} : la main de l'adversaire (dos de carte) n'a aucune pastille`, await ev("document.querySelectorAll('#board .half.p1 .hand .card.back .ty').length === 0"));
  await pg.screenshot({ path: `${OUT}/riftduels-main-${mob ? "tel" : "ordi"}.png` });
  // 2. sort qui blesse : secousse et « −3 » sur Magma Wurm (8 Might, survit)
  let r = await play(`o.k === "play" && String(o.src) === "${U.RAY}" && (o.t1 || []).map(String).includes("${U.WURM}")`, `${T0} : Hextech Ray sur Magma Wurm`);
  ok(`${T0} : la Wurm blessée secoue (fx-hit) (${r.fx.join(" ")})`, r.fx.includes("fx-hit:" + U.WURM));
  ok(`${T0} : « −3 » flotte au-dessus d'elle (${r.fl.join(" ")})`, r.fl.some(x => /hit/.test(x) && /−3/.test(x)));
  // 3. unité jouée : animation d'entrée
  r = await play(`o.k === "play" && String(o.src) === "${U.WS}" && (o.loc === null || o.loc === undefined || o.loc === "base")`, `${T0} : Watchful Sentry jouée`);
  ok(`${T0} : l'unité jouée entre en jeu animée (fx-in) (${r.fx.join(" ")})`, r.fx.includes("fx-in:" + U.WS));
  // 4. déplacement sur le battlefield libre : déplacement, conquête, point
  r = await play(`o.k === "move" && (o.us || []).map(String).join() === "${U.MW}" && String(o.loc) === "1"`, `${T0} : Mournful Witness vers le battlefield 1`);
  ok(`${T0} : l'unité déplacée s'anime (fx-mv) (${r.fx.join(" ")})`, r.fx.includes("fx-mv:" + U.MW));
  ok(`${T0} : battlefield conquis animé (fx-conq)`, r.fx.some(x => x.startsWith("fx-conq")));
  ok(`${T0} : point marqué : score animé et « +1 » (${r.fl.join(" ")})`, r.fx.some(x => x.startsWith("fx-score")) && r.fl.some(x => /pt/.test(x) && /\+1/.test(x)));
  await pg.screenshot({ path: `${OUT}/riftduels-anim-${mob ? "tel" : "ordi"}.png` });
  // 5. chaîne en liste, rendue sur l'état réel avec deux éléments posés à la main (le moteur résout vite les chaînes)
  await ev(`(() => { const st = structuredClone(V.st); st.chain = [{ n: "Hextech Ray", c: OPP(), k: "spell", tg: [${U.MW}] }, { n: "Defy", c: MEP, k: "spell", tg: [] }]; $("stack").innerHTML = chainHTML(st); })()`);
  const ch = JSON.parse(await ev(`JSON.stringify((() => { const its = [...document.querySelectorAll('#stack .sitem')], s = $("stack").getBoundingClientRect();
    return { n: its.length, nos: its.map(x => x.querySelector('.chno').textContent), first: its[0].dataset.ch, foot: its[0].querySelector('.chfoot')?.textContent || '', foot2: !!its[1].querySelector('.chfoot'),
      kind: its[1].querySelector('.chk').textContent, tg: [...its[1].querySelectorAll('.tgm')].map(t => t.dataset.card), head: document.querySelector('#stack .chhead')?.innerText.replace(/\\s+/g, ' ') || '',
      inside: its.every(x => { const r = x.getBoundingClientRect(); return r.width > 0 && r.left >= s.left - 1 && r.right <= s.right + 1; }), card: its[0].querySelector('.card').getBoundingClientRect().width }; })())`));
  ok(`${T0} : chaîne : #1 en haut (Defy, data-ch 1), #2 dessous (${ch.nos.join(" ")}, ${ch.first})`, ch.n === 2 && ch.nos.join() === "#1,#2" && ch.first === "1");
  ok(`${T0} : chaîne : « Se résout en premier » sous le #1 seulement (${ch.foot})`, /Se résout en premier/i.test(ch.foot) && !ch.foot2);
  ok(`${T0} : chaîne : type « Sort · Action » et cible Mournful Witness en vignette (${ch.kind}, ${ch.tg})`, ch.kind === "Sort · Action" && ch.tg.join() === "Mournful Witness");
  ok(`${T0} : chaîne : en-tête « Chaîne 2 » (ordinateur) et éléments dans leur colonne, carte ${Math.round(ch.card)} px`, ch.inside && (mob || /CHAÎNE 2|Chaîne 2/i.test(ch.head)));
  await pg.screenshot({ path: `${OUT}/riftduels-chaine-${mob ? "tel" : "ordi"}.png` });
  // 6. combat : épée sur l'attaquant, bouclier sur le défenseur (battlefield 0, toi attaquant)
  const roles = await ev(`(() => { const st = structuredClone(V.st); st.sd = { bf: 0, combat: true, a: MEP }; const d = document.createElement('div'); d.innerHTML = bfHTML(st, 0, new Set());
    const w = d.querySelector('[data-uid="${U.WURM}"] .role'); return [w && w.className, d.querySelector('.sdtag')?.textContent, !!d.querySelector('.bf.cbt')].join('|'); })()`);
  ok(`${T0} : combat : la Wurm adverse porte le bouclier du défenseur, étiquette « Combat », cadre rouge (${roles})`, roles === "role def|Combat|true");
  // 7. réglage coupé : plus aucune animation
  await ev("SET.anim = false");
  r = await play(`o.k === "end"`, `${T0} : fin du tour, animations coupées`);
  ok(`${T0} : animations coupées : aucune classe fx- ni nombre flottant (${r.fx.length}, ${r.fl.length})`, r.fx.length === 0 && r.fl.length === 0);
  await ev("SET.anim = true");
  const hs = await ev("document.documentElement.scrollWidth <= innerWidth + 1");
  ok(`${T0} : pas de défilement horizontal`, hs);
}
try {
  await partie(false);
  await partie(true);
} catch (e) { fails++; console.log("ÉCHEC exception : " + (e && e.message)); }
ok("aucune erreur JS (" + errs.slice(0, 3).join(" ; ") + ")", errs.length === 0);
await b.close();
console.log(fails ? `${fails} échec(s)` : "tout est vert");
process.exitCode = fails ? 1 : 0;
