import { existsSync } from "node:fs";
// Robot du bouton « Utiliser » (2026-12-30) : une capacité à cible n'a qu'une ligne dans le menu de la carte, quel que soit le
// nombre de cibles, puis toucher la cible la lance (sans « Valider »). Situation signalée par l'utilisateur : Retreat d'Akali,
// Rogue Assassin en showdown, deux alliés possibles ; en anglais chaque cible avait sa ligne (« Retreat: » sans espace).
// Ordinateur français et anglais, téléphone français ; vrais clics et touchers simulés, showdown lancé par un vrai déplacement.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_utiliser.mjs <dossier des captures> [port]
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
  await ev(`pyExec(${JSON.stringify(JSON.stringify([
    ["hand_clear", "me"], ["hand_clear", "op"], ["kill_units", "me"], ["kill_units", "op"],
    { as: "A", op: ["board", "me", "Mournful Witness", "base", true] }, { as: "B", op: ["board", "me", "Stellacorn Herder", "base", true] },
    ["board", "op", "Magma Wurm", 0, true], ["bf_ctrl", 0, "op"], ["d_none"]]))})`);
  await ev("(async()=>{ await pump(J(T.step())) })()"); await libre();
  const [A, B] = [String(await ev("pyGet('A')")), String(await ev("pyGet('B')"))];
  await ev(`(async()=>{ await pump(J(T.act(V.dec.options.find(o => o.k === "move" && String(o.loc) === "0" && o.us.length === 2).i))) })()`); await libre();
  const act = `(V.dec && V.dec.options || []).filter(o => o.k === "act" && /Retreat/.test(o.label))`;
  const cibles = await ev(`${act}.map(o => o.t1.map(String).join())`);
  ok(`${lab} : showdown, Retreat vise les deux alliés (${cibles})`, cibles.length === 2 && cibles.includes(A) && cibles.includes(B));
  const leg = await ev(`String(${act}[0].src)`);
  await tap(`#board [data-uid="${leg}"]`);
  const pop = await ev("$('pop').hidden ? [] : [...$('pop').querySelectorAll('button')].map(x => x.textContent)");
  ok(`${lab} : une seule ligne pour la capacité (${JSON.stringify(pop)})`, JSON.stringify(pop) === JSON.stringify(en ? ["Use", "Read the card"] : ["Utiliser", "Lire la carte"]));
  await pg.screenshot({ path: `${OUT}/utiliser-menu-${lab}.png` });
  await tap("#pop button[data-tg]");
  const vus = await ev("[...document.querySelectorAll('#board .drop-ok')].map(x => x.dataset.uid).sort().join()");
  ok(`${lab} : les deux alliés s'allument (${vus})`, vus === [A, B].sort().join());
  ok(`${lab} : pas de bouton « Valider », seulement « Annuler »`, await ev("!document.querySelector('#fbar #fOk') && !!document.querySelector('#fbar #fNo')"));
  await pg.screenshot({ path: `${OUT}/utiliser-cible-${lab}.png` });
  await tap(tel ? `#fbar .pick-strip [data-pk="u:${B}"]` : `#board .bf [data-uid="${B}"]`); await libre();
  ok(`${lab} : toucher la cible lance la capacité, sans « Valider »`, await ev("!mode || mode.type !== 'target'") && await ev(`${act}.length`) === 0);
  for (let i = 0; i < 10 && await ev("!!(V.dec && V.st.chain && V.st.chain.length && V.dec.options.some(o => o.k === 'pass'))"); i++) { await ev("(async()=>{ await pump(J(T.act(V.dec.options.find(o => o.k === 'pass').i))) })()"); await libre(); }
  await ev(`pyExec(${JSON.stringify(JSON.stringify([{ as: "L", op: ["loc", +B] }]))})`);
  ok(`${lab} : l'allié touché est rentré à la base`, await ev("pyGet('L')") === "base");
}
await cas("ordinateur", false, false);
await cas("anglais", false, true);
await cas("telephone", true, false);
ok(`aucune erreur JS (${errs.join(" | ")})`, !errs.length);
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exit(fails ? 1 : 0);
