import { existsSync } from "node:fs";
// Robot du ciblage au format téléphone : la bulle liste les choix possibles en grandes cartes (camp et emplacement),
// car sur le plateau ils sont petits ou cachés sous la bulle (ta base). Shuriken Flip : ennemi, allié de ta base à
// déplacer, destination, Valider, tout par la liste, puis le sort résolu. Situation posée dans le moteur (WebAssembly : opérations de rust/src/train_dbg.rs).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_cibles.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
const pg = await (await b.newContext({ viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })).newPage();
const errs = []; pg.on("pageerror", e => errs.push(String(e)));
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const ev = s => pg.evaluate(s);
const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
const py = code => ev(`pyExec(${JSON.stringify(code)})`);
const tapSel = async sel => { const r = await pg.locator(sel).first().boundingBox(); await pg.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await pg.waitForTimeout(250); };
const strip = () => ev("[...document.querySelectorAll('#fbar .pick-strip .pk')].map(b => (b.querySelector('.pkn') || b).textContent + ' / ' + ((b.querySelector('.pkw') || {}).textContent || ''))");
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
await py(JSON.stringify([   // opérations de rust/src/train_dbg.rs
  ["runes", "me", ["Calm", "Calm", "Fury", "Fury"]],
  { as: "SF", op: ["card", "me", "Shuriken Flip", "hand"] },
  { as: "ALLY", op: ["board", "me", "Stellacorn Herder", "base", true] },
  ["board", "me", "Mournful Witness", "base", true],
  { as: "FOE", op: ["board", "op", "Watchful Sentry", 1, true] }, ["bf_ctrl", 1, "op"],
  ["d_none"]]));
await ev("(async()=>{ await pump(J(T.step())) })()"); await waitFor("!!(V && !working)"); await pg.waitForTimeout(300);
const sf = String(await ev("pyGet('SF')")), ally = String(await ev("pyGet('ALLY')")), foe = String(await ev("pyGet('FOE')"));
const sfu = String(await ev(`ALIAS["${sf}"] ?? "${sf}"`));
await tapSel(`#board [data-uid="${sf}"]`);
const pop = await ev("$('pop').hidden ? '' : $('pop').innerText");
ok(`Shuriken Flip touchée : « Cibler » proposé (${JSON.stringify(pop.replace(/\n/g, " | "))})`, /Cibler/.test(pop));
// téléphone (2027-01-02) : tout se touche sur le plateau, que la bulle d'une ligne ne couvre pas
const allume = u => ev(`(() => { const e = document.querySelector('#board [data-uid="${u}"]'), r = e.getBoundingClientRect(), q = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e.classList.contains('drop-ok') && (q === e || e.contains(q)); })()`);
ok("carte touchée : l'ennemi est allumé et touchable, sans passer par « Cibler »", await allume(foe));
await tapSel("#pop button[data-tg]");
let st = await strip();
ok(`étape 1 : l'ennemi se touche sur le plateau, pas de liste en plus (${st.join(" ; ")})`, st.length === 0 && await allume(foe));
await pg.screenshot({ path: OUT + "/cibles-etape1.png" });
await tapSel(`#board [data-uid="${foe}"]`);
ok("étape 2 : l'allié à déplacer se touche dans la base, rien ne le cache", await allume(ally));
await pg.screenshot({ path: OUT + "/cibles-etape2.png" });
await tapSel(`#board [data-uid="${ally}"]`);
const zs = await ev("[...document.querySelectorAll('#board .bf.drop-ok')].map(x => x.dataset.drop)");
ok(`étape 3 : les destinations sont allumées (${zs})`, zs.length > 0);
await tapSel(`#board .bf[data-drop="${zs[0]}"] .mid`);   // la destination touchée lance le sort
await pg.waitForTimeout(600); await waitFor("!!(V && !working)");
for (let i = 0; i < 20; i++) { if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); await waitFor("!!(V && !working)"); } else if (await ev("!!(V.dec && V.dec.kind !== 'main' && V.dec.options.some(o => o.k === 'pass'))")) { await ev("(async()=>{ await pump(J(T.act(V.dec.options.findIndex(o => o.k === 'pass')))) })()"); await waitFor("!!(V && !working)"); } else break; }
await py(JSON.stringify([{ as: "R", op: ["list", ["in_trash", "me", +sfu], ["loc", +ally]] }]));   // [Shuriken Flip à la défausse ?, lieu de l'allié]
const r = await ev("pyGet('R').then(JSON.stringify)");
ok(`Shuriken Flip résolu (défausse, allié déplacé : ${r})`, JSON.parse(r)[0] === true && JSON.parse(r)[1] !== "base");
// ---- équipements déjà attachés (2026-12-28) : Brittle Steel les vise, et l'agrandi d'une unité montre les siens
// Position : à l'adversaire une unité à 2 équipements (battlefield 1), une épuisée à 1 équipement (battlefield 0).
async function gearCase(pg, tap, lab) {
  const ev = s => pg.evaluate(s), py = ops => ev(`pyExec(${JSON.stringify(JSON.stringify(ops))})`), get = async k => String(await ev(`pyGet('${k}')`));
  const idle = async () => { for (let i = 0; i < 1800; i++) { if (await ev("!!(V && !working)")) return; await pg.waitForTimeout(100); } throw new Error("attente : table"); };
  const strip = () => ev("[...document.querySelectorAll('#fbar .pick-strip .pk')].map(b => b.querySelector('.pkn').textContent + ' / ' + b.querySelector('.pkw').textContent)");
  const settle = async () => { for (let i = 0; i < 20; i++) {
    if (await ev("!!V.ask")) await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()");
    else if (await ev("!!(V.dec && V.dec.kind !== 'main' && V.dec.options.some(o => o.k === 'pass'))")) await ev("(async()=>{ await pump(J(T.act(V.dec.options.find(o => o.k === 'pass').i))) })()");
    else break;
    await idle(); } };
  await py([["hand_clear", "me"], ["runes", "me", ["Fury", "Fury", "Fury", "Fury", "Fury", "Fury"]], ["kill_units", "op"], ["kill_units", "me"],
    { as: "BS1", op: ["card", "me", "Brittle Steel", "hand"] }, { as: "BS2", op: ["card", "me", "Brittle Steel", "hand"] },
    { as: "U2", op: ["board", "op", "Watchful Sentry", 1, true] }, { as: "U1", op: ["board", "op", "Mournful Witness", 0, false] },
    { as: "G1", op: ["board", "op", "Soul Sword", "base", true] }, { as: "G2", op: ["board", "op", "Long Sword", "base", true] }, { as: "G3", op: ["board", "op", "Pendulum Blade", "base", true] },
    ["attach", { v: "G1" }, { v: "U2" }], ["attach", { v: "G2" }, { v: "U2" }], ["attach", { v: "G3" }, { v: "U1" }],
    ["bf_ctrl", 0, "op"], ["bf_ctrl", 1, "op"], ["d_none"]]);
  await ev("(async()=>{ await pump(J(T.step())) })()"); await idle(); await pg.waitForTimeout(400);
  const [b1, b2, u2, u1, g1, g2, g3] = await Promise.all(["BS1", "BS2", "U2", "U1", "G1", "G2", "G3"].map(get));
  // ces équipements ne sont dans aucun des deux decks : la fiche d'une carte du deck est posée à la main
  await ev(`CARDS["Long Sword"] = { t: "Gear", tx: "[Quick-Draw] test du texte", eb: 2 }`);
  // agrandi de l'unité : ses deux équipements, noms et images, dans l'écran
  const zu = pg.locator(`#board [data-uid="${u2}"]`);
  if (tap) await zu.tap(); else await zu.hover();
  await pg.waitForTimeout(300);
  const z = await ev(`(() => { const r = $('zoom').getBoundingClientRect(); return { hidden: $('zoom').hidden, names: [...document.querySelectorAll('#zoom .zgi > b')].map(x => x.textContent), top: r.top, bottom: r.bottom, right: r.right, h: innerHeight, w: innerWidth, sh: $('zoom').scrollHeight - $('zoom').clientHeight }; })()`);
  ok(`${lab} : l'agrandi de l'unité montre ses 2 équipements (${JSON.stringify(z)})`, !z.hidden && z.names.length === 2 && /Soul Sword/.test(z.names.join()) && /Long Sword/.test(z.names.join()));
  ok(`${lab} : cet agrandi tient dans l'écran`, z.top >= 0 && z.bottom <= z.h && z.right <= z.w);
  ok(`${lab} : texte et bonus de l'équipement affichés`, await ev("/Long Sword \\+2/.test($('zoom').textContent) && /test du texte/.test($('zoom').textContent)"));
  await pg.screenshot({ path: `${OUT}/equip-agrandi-${lab}.png` });
  await ev("$('zoom').hidden = true");
  // Brittle Steel n° 1 : les trois équipements attachés sont proposés ; toucher l'unité à un seul équipement le choisit
  const valide = async () => { if (!tap) await pg.locator("#fOk").click(); };   // téléphone : la cible touchée lance le sort
  const open = async b => { const c = pg.locator(`#board .hand [data-uid="${b}"]`); if (tap) await c.tap(); else await c.click(); await pg.waitForTimeout(250); const t = pg.locator("#pop button[data-tg]"); if (tap) await t.tap(); else await t.click(); await pg.waitForTimeout(250); };
  await open(b1);
  const lit = await ev(`${JSON.stringify([g1, g2, g3])}.map(u => { const x = document.querySelector('#board [data-uid="' + u + '"]'); return !!x && x.classList.contains('drop-ok'); })`), st = await strip();
  ok(`${lab} : les 3 équipements attachés sont en surbrillance (${lit})`, lit.every(Boolean));
  ok(`${lab} : la bulle les liste avec leur porteur (${st.join(" ; ")})`, ["Soul Sword", "Long Sword", "Pendulum Blade"].every(n => st.some(x => x.startsWith(n) && /adverse · porté par /.test(x))));
  await pg.screenshot({ path: `${OUT}/equip-cibles-${lab}.png` });
  if (!tap) {   // glisser le sort sur l'unité à un seul équipement : même choix
    await pg.click("#fNo"); await pg.waitForTimeout(200);
    const p = await ev(`centre(srcEl("${b1}"))`), q = await ev(`centre(srcEl("${u1}"))`);
    await pg.mouse.move(p[0], p[1]); await pg.mouse.down(); await pg.mouse.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { steps: 6 }); await pg.mouse.move(q[0], q[1], { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(250);
    ok(`${lab} : glisser Brittle Steel sur cette unité choisit son équipement`, await ev(`!!mode && mode.P.join() === "${g3}"`));
    await pg.click("#fNo"); await pg.waitForTimeout(200); await open(b1);
  }
  const c1 = pg.locator(`#board [data-uid="${u1}"]`); if (tap) await c1.tap(); else await c1.click(); await pg.waitForTimeout(250);
  if (!tap) ok(`${lab} : toucher l'unité à un seul équipement choisit cet équipement`, await ev(`mode && mode.P.join() === "${g3}"`));
  await valide();
  await pg.waitForTimeout(500); await idle(); await settle();
  await py([{ as: "R", op: ["list", ["on_board", { v: "G3" }], ["on_board", { v: "U1" }], ["on_board", { v: "G1" }], ["on_board", { v: "G2" }]] }]);
  let r = await ev("pyGet('R').then(JSON.stringify)");
  ok(`${lab} : Pendulum Blade détruite, son unité et les autres équipements restent (${r})`, r === "[false,true,true,true]");
  // n° 2 : l'unité à deux équipements ; on choisit Soul Sword (souris : bande visible sur le plateau ; doigt : bulle)
  await open(b2);
  if (tap) await pg.locator(`#fbar .pick-strip [data-pk="u:${g1}"]`).tap();
  else { const [x, y] = await ev(`centre(srcEl("${g1}"))`); await pg.mouse.click(x, y); }
  await pg.waitForTimeout(250);
  if (!tap) ok(`${lab} : Soul Sword choisie parmi les deux équipements de la même unité`, await ev(`mode && mode.P.join() === "${g1}"`));
  await valide();
  await pg.waitForTimeout(500); await idle(); await settle();
  await py([{ as: "R", op: ["list", ["on_board", { v: "G1" }], ["on_board", { v: "G2" }], ["on_board", { v: "U2" }]] }]);
  r = await ev("pyGet('R').then(JSON.stringify)");
  ok(`${lab} : seule Soul Sword est détruite (${r})`, r === "[false,true,true]");
}
await gearCase(pg, true, "telephone");
const pc = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); pc.on("pageerror", e => errs.push(String(e)));
await pc.goto(`http://localhost:${PORT}/train.html`);
await pc.waitForFunction("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()", null, { timeout: 180000 });
await pc.click("[data-m=new]"); await pc.waitForSelector("#bStart");
await pc.evaluate("document.getElementById('sSeed').value='4'; document.getElementById('sFirst').value='0'"); await pc.click("#bStart");
for (let i = 0; i < 200; i++) {
  await pc.waitForFunction("!!(V && !working)", null, { timeout: 180000 });
  if (await pc.evaluate("!!document.getElementById('bKeep')")) { await pc.click("#bKeep"); continue; }
  if (await pc.evaluate("!!V.ask")) { await pc.evaluate("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
  if (await pc.evaluate("!!(V.dec && V.dec.kind === 'main')")) break;
  await pc.evaluate("(async()=>{ await pump(J(T.act(0))) })()");
}
await gearCase(pc, false, "ordinateur");
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
