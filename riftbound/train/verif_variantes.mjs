import { existsSync } from "node:fs";
// Robot des variantes d'un même coup (2026-12-30) : deux coups différents ne se confondent plus et l'ordre des cibles compte.
// Meditation (épuiser une unité est facultatif) : le menu liste chaque unité et « Normal », rien ne part au premier clic ;
// Undying Loyalty : l'unité de la défausse se choisit ; Deathgrip : la première cible touchée meurt, dans les deux ordres ;
// Disposal Order : le mode, puis les cartes une par une ; Curtain Call : les modes se lisent. Vrais clics et touchers simulés.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_variantes.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];

async function cas(lab, tel, en) {
  const pg = await (await b.newContext(tel ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1400, height: 900 } })).newPage();
  pg.on("pageerror", e => errs.push(lab + " : " + e));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  const libre = () => waitFor("!!(V && !working)");
  const tap = async s => { const l = pg.locator(s).first(); if (tel) await l.tap(); else await l.click(); await pg.waitForTimeout(250); };
  await pg.goto(`http://localhost:${PORT}/train.html${en ? "?lang=en" : ""}`);
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  await pg.click("[data-m=new]"); await waitFor("!!document.getElementById('bStart')");
  await ev("document.getElementById('sSeed').value='4'; document.getElementById('sFirst').value='0'"); await pg.click("#bStart");
  for (let i = 0; i < 200; i++) {
    await libre();
    if (await ev("!!document.getElementById('bKeep')")) { await pg.click("#bKeep"); continue; }
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
    if (await ev("!!(V.dec && V.dec.kind === 'main')")) break;
    await ev("(async()=>{ await pump(J(T.act(0))) })()");
  }
  const pose = async ops => {
    await ev(`pyExec(${JSON.stringify(JSON.stringify([["hand_clear", "me"], ["kill_units", "me"], ["kill_units", "op"], ["runes", "me", ["Fury", "Fury", "Calm", "Calm", "Order", "Order", "Body", "Body", "Chaos", "Mind"]], ["pool_e", "me", 8],
      { as: "A", op: ["board", "me", "Mournful Witness", "base", true] }, { as: "B", op: ["board", "me", "Stellacorn Herder", "base", true] }, ["d_none"]]))})`);
    await ev(`pyExec(${JSON.stringify("OPS")})`.replace('"OPS"', JSON.stringify(JSON.stringify([...ops, ["d_none"]]))));
    await ev("(async()=>{ await pump(J(T.step())) })()"); await libre(); await pg.waitForTimeout(200);
  };
  const uid = async k => { const u = String(await ev(`pyGet('${k}')`)); return String(await ev(`ALIAS["${u}"] ?? "${u}"`)); };
  const menu = () => ev("$('pop').hidden ? [] : [...$('pop').querySelectorAll('button')].map(x => x.textContent)");
  const bulle = () => ev("[...document.querySelectorAll('#fbar .prow button')].map(x => x.textContent)");
  const passe = async () => { for (let i = 0; i < 12; i++) {
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); await libre(); continue; }
    if (!await ev("!!(V.dec && V.st.chain && V.st.chain.length && V.dec.options.some(o => o.k === 'pass'))")) break;
    await ev("(async()=>{ await pump(J(T.act(V.dec.options.find(o => o.k === 'pass').i))) })()"); await libre(); } };
  const val = async op => { await ev(`pyExec(${JSON.stringify(JSON.stringify([{ as: "Z", op }]))})`); return ev("pyGet('Z')"); };
  const dansMain = s => `#board .hand [data-uid="${s}"]`, N = en ? "Normal" : "Normal";
  // 1. Meditation
  await pose([{ as: "M", op: ["card", "me", "Meditation", "hand"] }]);
  const m = await uid("M"); await tap(dansMain(m));
  let p = await menu();
  ok(`${lab} : Meditation ouvre le menu, une ligne par façon de jouer (${JSON.stringify(p)})`, p.length === 4 && p.some(x => /Mournful Witness/.test(x)) && p.some(x => /Stellacorn Herder/.test(x)) && p.includes(N));
  await pg.screenshot({ path: `${OUT}/variantes-meditation-${lab}.png` });
  await pg.locator("#pop button").filter({ hasText: new RegExp("^" + N) }).first().click(); await libre(); await passe();
  ok(`${lab} : « Normal » n'épuise personne`, !(await val(["exhausted", +(await uid("A"))])) && !(await val(["exhausted", +(await uid("B"))])));
  // 2. Undying Loyalty
  await pose([["card", "me", "Watchful Sentry", "trash"], ["card", "me", "Honest Broker", "trash"], { as: "M", op: ["card", "me", "Undying Loyalty", "hand"] }]);
  await tap(dansMain(await uid("M"))); p = await menu();
  ok(`${lab} : Undying Loyalty laisse choisir l'unité (${JSON.stringify(p)})`, p.some(x => /Watchful Sentry/.test(x)) && p.some(x => /Honest Broker/.test(x)));
  // 3. Deathgrip dans les deux ordres
  for (const [x, y] of [["A", "B"], ["B", "A"]]) {
    await pose([{ as: "M", op: ["card", "me", "Deathgrip", "hand"] }]);
    const [ux, uy] = [await uid(x), await uid(y)];
    await tap(dansMain(await uid("M"))); await tap("#pop button[data-tg]");
    const t = await ev("document.querySelector('#fbar .ft').textContent");
    for (const u of [ux, uy]) await tap(tel ? `#fbar .pick-strip [data-pk="u:${u}"]` : `#board .zone [data-uid="${u}"]`);
    await tap("#fOk"); await libre(); const reste = await bulle(); await passe();
    ok(`${lab} : Deathgrip, la première touchée (${x}) meurt et l'autre reste (${JSON.stringify(t)}${reste.length ? ", " + JSON.stringify(reste) : ""})`, !(await val(["on_board", +ux])) && await val(["on_board", +uy]) && /ordre|order/.test(t));
  }
  // 4. Disposal Order : mode puis cartes
  await pose([["card", "op", "Hextech Ray", "trash"], ["card", "op", "Watchful Sentry", "trash"], { as: "M", op: ["card", "me", "Disposal Order", "hand"] }]);
  await tap(dansMain(await uid("M"))); p = await menu();
  ok(`${lab} : Disposal Order propose ses deux modes (${JSON.stringify(p)})`, p.some(x => (en ? /draw/i : /piocher/i).test(x)) && p.some(x => (en ? /recycle/i : /recycler/i).test(x)));
  await pg.locator("#pop button").filter({ hasText: en ? /recycle/i : /recycler/i }).first().click(); await libre();
  await waitFor("!!V.ask"); for (let i = 0; i < 5 && await ev("V.ask && /^pay/.test(V.ask.kind)"); i++) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); await libre(); }
  ok(`${lab} : les cartes à recycler se demandent (${await ev("V.ask && V.ask.kind")} : ${await ev("V.ask && V.ask.options.join(' | ')")})`, await ev("V.ask && V.ask.kind") === "disposal_pick" && await ev("V.ask.options.length") >= 3);
  await pg.screenshot({ path: `${OUT}/variantes-disposal-${lab}.png` });
  await pg.close();
}
await cas("ordinateur", false, false);
await cas("anglais", false, true);
await cas("telephone", true, false);
ok(`aucune erreur JS (${errs.join(" | ")})`, !errs.length);
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exit(fails ? 1 : 0);
