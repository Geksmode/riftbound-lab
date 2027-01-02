import { existsSync } from "node:fs";
// Robot de Charm (« Move an enemy unit. ») : le joueur choisit la cible ET la zone où elle va. Bug du 2026-11-29 : le sort
// lâché sur une zone prenait cette zone pour destination sans rien demander (et l'unité adverse de cette zone n'était
// plus ciblable). Ordinateur : glisser sur la zone de la cible, puis sur l'unité ; téléphone : toucher, « Cibler ».
// Dans les deux cas la bulle demande « où va la cible ? » et le sort résolu met l'unité là où on l'a dit.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_charm.mjs <dossier des captures> [port]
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
async function partie(mob, destBtn, destLoc) {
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
    { as: "CH", op: ["card", "me", "Charm", "hand"] },
    { as: "FOE", op: ["board", "op", "Watchful Sentry", 1, true] }, ["bf_ctrl", 1, "op"],
    { as: "FOE2", op: ["board", "op", "Mournful Witness", "base", true] },
    ["d_none"]]));
  await ev("(async()=>{ await pump(J(T.step())) })()"); await waitFor("!!(V && !working)"); await pg.waitForTimeout(300);
  const ch = String(await ev("pyGet('CH')")), foe = String(await ev("pyGet('FOE')")), chu = String(await ev(`ALIAS["${ch}"] ?? "${ch}"`));
  const dests = await ev(`JSON.stringify(V.dec.options.filter(o => o.k === "play" && String(o.src) === "${chu}" && (o.t1 || []).map(String).includes("${foe}")).map(o => String(o.loc)).sort())`);
  ok(`${T0} : le moteur offre la base et l'autre battlefield pour l'unité du battlefield 1 (${dests})`, dests === '["0","base"]');
  if (!mob) {
    // Charm lâché sur le battlefield où se trouve la cible : la zone n'est ni la cible ni la destination
    await drag(`#board [data-uid="${ch}"]`, '#board [data-drop="1"]');
    const tg = await ev("JSON.stringify(mode && mode.type === 'target' ? [...targetable()].sort() : null)");
    ok(`${T0} : lâché sur le battlefield 1, l'unité qui s'y trouve reste ciblable (${tg})`, !!tg && JSON.parse(tg || "[]").includes(foe));
    await tapSel(`#board [data-uid="${foe}"]`);
  } else {
    await tapSel(`#board [data-uid="${ch}"]`); await tapSel(`#board [data-uid="${foe}"]`);   // téléphone : la carte, puis la cible sur le plateau, sans « Valider »
  }
  if (!mob) await tapSel("#fOk");
  const q = await fbar();
  ok(`${T0} : après la cible, la bulle demande où elle va (${JSON.stringify(q)})`, /où va la cible/.test(q) && /Base/.test(q) && /Forgotten Monument/.test(q));
  await pg.screenshot({ path: OUT + `/charm-${mob ? "tel" : "ordi"}.png` });
  const n = await ev(`[...document.querySelectorAll('#fbar button[data-i]')].findIndex(x => x.textContent.trim() === ${JSON.stringify(destBtn)})`);
  ok(`${T0} : bouton « ${destBtn} » présent`, n >= 0);
  await tapSel(`#fbar button[data-i] >> nth=${n}`); await pg.waitForTimeout(600); await waitFor("!!(V && !working)");
  for (let i = 0; i < 20; i++) { if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); await waitFor("!!(V && !working)"); } else if (await ev("!!(V.dec && V.dec.kind !== 'main' && V.dec.options.some(o => o.k === 'pass'))")) { await ev("(async()=>{ await pump(J(T.act(V.dec.options.findIndex(o => o.k === 'pass')))) })()"); await waitFor("!!(V && !working)"); } else break; }
  await py(JSON.stringify([{ as: "R", op: ["list", ["in_trash", "me", +chu], ["loc", +foe]] }]));
  const r = await ev("pyGet('R').then(JSON.stringify)");
  ok(`${T0} : Charm résolu, l'unité est là où on l'a choisi (${r}, attendu ${JSON.stringify(destLoc)})`, JSON.parse(r)[0] === true && String(JSON.parse(r)[1]) === String(destLoc));
  await pg.context().close();
}
await partie(false, "Forgotten Monument", 0);
await partie(true, "Base", "base");
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
