import { existsSync } from "node:fs";
// Robot de Resonating Strike (« Choose a battlefield you control and a unit you control at a different location. Move
// that unit to that battlefield and give it +2 might this turn. ») : le battlefield se choisit, puis l'unité. Bug du
// 2026-11-29 : la table ne montrait jamais le choix du battlefield (deux coups au même libellé, le premier était pris).
// Ordinateur : glisser sur un battlefield contrôlé = ce battlefield, seules les unités d'ailleurs sont ciblables.
// Téléphone : « Cibler » demande d'abord le battlefield, puis l'unité. Le sort résolu déplace l'unité là, +2 might.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_resonating.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
let pg, MOB = false; const errs = [];
const ev = s => pg.evaluate(s);
const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
const py = code => ev(`pyExec(${JSON.stringify(code)})`);
const tapSel = async sel => { const r = await pg.locator(sel).first().boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (MOB) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y); await pg.waitForTimeout(250); };
const fbar = () => ev("$('fbar').hidden ? '' : $('fbar').innerText.replace(/\\n/g, ' | ')");
const drag = async (from, to) => { const a = await pg.locator(from).first().boundingBox(), z = await pg.locator(to).first().boundingBox();
  await pg.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await pg.mouse.down(); await pg.mouse.move(a.x + a.width / 2 + 20, a.y - 30, { steps: 4 });
  await pg.mouse.move(z.x + z.width / 2, z.y + z.height / 2, { steps: 10 }); await pg.mouse.up(); await pg.waitForTimeout(400); };
async function partie(mob) {
  MOB = mob; const T0 = mob ? "téléphone" : "ordinateur";
  pg = await (await b.newContext(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1400, height: 900 } })).newPage();
  pg.on("pageerror", e => errs.push(String(e)));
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
    ["runes", "me", ["Calm", "Calm", "Calm"]],
    { as: "RS", op: ["card", "me", "Resonating Strike", "hand"] },
    { as: "A", op: ["board", "me", "Watchful Sentry", 0, true] }, ["bf_ctrl", 0, "me"],
    { as: "B", op: ["board", "me", "Stellacorn Herder", 1, true] }, ["bf_ctrl", 1, "me"],
    { as: "C", op: ["board", "me", "Mournful Witness", "base", true] },
    ["d_none"]]));
  await ev("(async()=>{ await pump(J(T.step())) })()"); await waitFor("!!(V && !working)"); await pg.waitForTimeout(300);
  const [rs, A, B, C] = [String(await ev("pyGet('RS')")), String(await ev("pyGet('A')")), String(await ev("pyGet('B')")), String(await ev("pyGet('C')"))];
  const rsu = String(await ev(`ALIAS["${rs}"] ?? "${rs}"`));
  const opts = await ev(`JSON.stringify(V.dec.options.filter(o => o.k === "play" && String(o.src) === "${rsu}").map(o => o.loc + ":" + o.t1[0]).sort())`);
  ok(`${T0} : le moteur offre chaque battlefield contrôlé avec les unités d'ailleurs (${opts})`, opts === JSON.stringify([`0:${B}`, `0:${C}`, `1:${A}`, `1:${C}`].sort()));
  const tgs = () => ev("JSON.stringify(mode && mode.type === 'target' ? [...targetable()].sort() : null)");
  let unit, bf;
  if (!mob) {
    unit = C; bf = 0;
    await drag(`#board [data-uid="${rs}"]`, '#board [data-drop="0"]');
    const tg = await tgs();
    ok(`${T0} : glissé sur le battlefield 0, seules les unités qui n'y sont pas sont ciblables (${tg})`, tg === JSON.stringify([B, C].sort()));
    await tapSel(`#board [data-uid="${unit}"]`);
  } else {
    unit = A; bf = 1;
    await tapSel(`#board [data-uid="${rs}"]`); await tapSel("#pop button[data-tg]");
    const q = await fbar();
    ok(`${T0} : « Cibler » demande d'abord le battlefield (${JSON.stringify(q)})`, /Choisis d'abord le battlefield/.test(q) && /Forgotten Monument/.test(q) && /Dusk Rose Lab/.test(q));
    await pg.screenshot({ path: OUT + "/resonating-tel-1.png" });
    await tapSel('#fbar button[data-bf="1"]');
    const tg = await tgs();
    ok(`${T0} : battlefield 1 choisi, seules les unités qui n'y sont pas sont ciblables (${tg})`, tg === JSON.stringify([A, C].sort()));
    await tapSel(`#board [data-uid="${unit}"]`);
  }
  await pg.screenshot({ path: OUT + `/resonating-${mob ? "tel-2" : "ordi"}.png` });
  await py(JSON.stringify([{ as: "M0", op: ["might", +unit] }]));
  if (await ev("!!document.getElementById('fOk')")) await tapSel("#fOk");   // téléphone : la cible touchée suffit
  await pg.waitForTimeout(600); await waitFor("!!(V && !working)");
  for (let i = 0; i < 20; i++) { if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); await waitFor("!!(V && !working)"); } else if (await ev("!!(V.dec && V.dec.kind !== 'main' && V.dec.options.some(o => o.k === 'pass'))")) { await ev("(async()=>{ await pump(J(T.act(V.dec.options.findIndex(o => o.k === 'pass')))) })()"); await waitFor("!!(V && !working)"); } else break; }
  await py(JSON.stringify([{ as: "R", op: ["list", ["in_trash", "me", +rsu], ["loc", +unit], ["might", +unit]] }]));
  const r = await ev("pyGet('R').then(JSON.stringify)"), m0 = await ev("pyGet('M0')");
  ok(`${T0} : Resonating Strike résolu, l'unité est sur le battlefield choisi avec +2 might (${r}, might avant ${m0}, attendu battlefield ${bf})`, JSON.parse(r)[0] === true && JSON.parse(r)[1] === bf && JSON.parse(r)[2] === m0 + 2);
  await pg.context().close();
}
await partie(false);
await partie(true);
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
