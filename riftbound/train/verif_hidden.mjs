import { existsSync } from "node:fs";
// Robot du mot-clé Hidden (règles 421, 811) dans la vraie table : une carte Hidden en main se cache au doigt
// (menu « Cacher → … ») ET en la glissant sur un battlefield contrôlé, puis se joue depuis la face cachée.
// La situation est posée dans le moteur (WebAssembly : opérations de rust/src/train_dbg.rs) au début d'un tour à moi ; tout le reste passe par les gestes.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_hidden.mjs <dossier des captures> [port] [carte]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", CARD = process.argv[4] || "Back Off";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
const pg = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
const errs = []; pg.on("pageerror", e => errs.push(String(e)));
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const ev = s => pg.evaluate(s);
const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(150); } throw new Error("attente : " + s); };
const idle = () => waitFor("!!(V && !working)");
const py = code => ev(`pyExec(${JSON.stringify(code)})`);
const refresh = () => ev("(async()=>{ await pump(J(T.step())) })()");
async function start(seed) {
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  await pg.click("[data-m=new]"); await waitFor("!!document.getElementById('bStart')");
  await ev(`document.getElementById('sSeed').value='${seed}'; document.getElementById('sFirst').value='0'`); await pg.click("#bStart");
  for (let i = 0; i < 200; i++) {            // mulligan gardé, jusqu'à ma première décision du tour
    await idle();
    if (await ev("!!document.getElementById('bKeep')")) { await pg.click("#bKeep"); continue; }
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
    if (await ev("!!(V.dec && V.dec.kind === 'main')")) return;
    await ev("(async()=>{ await pump(J(T.act(0))) })()");
  }
  throw new Error("pas de décision principale");
}
const facedowns = () => py(JSON.stringify([{ as: "FD", op: ["facedowns"] }])).then(() => ev("pyGet('FD').then(JSON.stringify)"));
// Situation : la carte en main, 5 runes prêtes (elle peut AUSSI être jouée tout de suite), une unité à moi au battlefield 0 (que je contrôle), une unité adverse en base.
const SETUP = JSON.stringify([   // 5 runes prêtes, la carte en main, un Buccaneer à toi au battlefield 0 (contrôlé), un adverse en base
  ["runes_fill", "me", "Calm", 5], ["runes_exh", "me", false], { as: "HID_UID", op: ["card", "me", CARD, "hand"] },
  ["clear_facedowns"], ["board", "me", "Brazen Buccaneer", 0, true], ["bf_ctrl", 0, "me"],
  ["board", "op", "Brazen Buccaneer", "base", true], ["d_none"]]);
await start(process.env.RB_SEED || "4");
await py(SETUP); await refresh(); await idle();
const uid = String(await ev("pyGet('HID_UID')")), ouid = String(await ev(`ALIAS["${uid}"] ?? "${uid}"`));   // exemplaire qui porte les options
const opts = await ev(`V.dec.options.filter(o => String(o.src) === "${ouid}").map(o => o.k + ":" + o.loc + ":" + (o.t1||[]).length)`);
ok(`${CARD} en main : le moteur propose de la cacher (${opts.join(", ")})`, opts.some(o => o.startsWith("hide:0")));
await pg.screenshot({ path: OUT + "/hidden-avant.png" });
// 1. au doigt
await pg.click(`#board .hand [data-uid="${uid}"]`); await pg.waitForTimeout(300);
const pop = await ev("$('pop').hidden ? '' : $('pop').innerText");
ok(`toucher la carte : « Cacher » dans le menu (${JSON.stringify(pop.replace(/\n/g, " | "))})`, /Cacher/.test(pop));
await ev("sel=null; mode=null; decorate()"); await pg.waitForTimeout(200);
// 2. au glisser sur le battlefield contrôlé
const s = await pg.locator(`#board .hand [data-uid="${uid}"]`).boundingBox();
const z = await pg.locator(`#board [data-drop="0"]`).first().boundingBox();
await pg.mouse.move(s.x + s.width / 2, s.y + s.height / 2); await pg.mouse.down();
await pg.mouse.move(s.x + s.width / 2 + 20, s.y + s.height / 2 - 20, { steps: 3 });
await pg.mouse.move(z.x + z.width / 2, z.y + 12, { steps: 10 });
console.log("  pendant le glisser : zones en surbrillance", await ev("[...document.querySelectorAll('.drop-ok')].map(x=>x.dataset.drop||x.dataset.uid).join(',')"),
  "· sous le doigt", await ev(`(()=>{const e=document.elementFromPoint(${z.x + z.width / 2},${z.y + 12}); const t=e&&e.closest('#board [data-uid], #board [data-drop]'); return t? (t.dataset.drop??('u'+t.dataset.uid)) : String(e&&e.className)})()`));
await pg.mouse.up();
await pg.waitForTimeout(500); await idle();
// cacher coûte une rune au choix : la table demande quelle rune recycler (2026-11-06) ; on touche une rune, Valider
if (await ev("!!(V.ask && V.ask.kind === 'pay_rune')")) {
  const ru = await ev("String(V.ask.uids.find(u => u !== null))");
  await pg.click(`#board [data-uid="${ru}"]`); await pg.waitForTimeout(250);
  await pg.click("#fOk"); await pg.waitForTimeout(500); await idle();
  ok(`cacher : la table demande quelle rune recycler, la rune touchée (${ru}) est recyclée`,
    await ev(`!V.st.p[MEP].runeu.map(String).includes("${ru}")`));
}
const after = await ev(`({inHand: !!document.querySelector('#board .hand [data-uid="${ouid}"]'), mode: mode ? mode.type : null,
  fb: $('fbar').hidden ? '' : $('fbar').innerText})`);
await pg.screenshot({ path: OUT + "/hidden-apres-glisser.png" });
const fd = await facedowns();
ok(`glisser sur le battlefield : carte cachée (en main : ${after.inHand}, mode : ${after.mode}, bulle : ${JSON.stringify(after.fb.slice(0, 80))})`,
   !after.inHand && after.mode !== "target" && JSON.parse(fd)[0].includes(+ouid));
console.log("  cartes face cachée par battlefield :", fd);
// 3. tour suivant : la carte cachée se joue depuis la face cachée, au doigt, pour 0 énergie (811.1.b)
if (JSON.parse(await facedowns())[0].includes(+ouid)) {
  await ev("(async()=>{ await pump(J(T.act(V.dec.options.findIndex(o => o.k === 'end')))) })()");
  let mine = false;
  for (let i = 0; i < 400 && !mine; i++) {
    await idle();
    if (await ev("V.winner !== null && V.winner !== undefined")) break;
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(V.ask.options.length - 1)))) })()"); continue; }
    if (await ev(`!!(V.dec && V.dec.options.some(o => String(o.src) === "${ouid}" && o.k === "play"))`)) { mine = true; break; }
    if (await ev("!!V.dec")) await ev("(async()=>{ const i = V.dec.options.findIndex(o => o.k === 'pass' || o.k === 'end'); await pump(J(T.act(i < 0 ? 0 : i))) })()");
  }
  ok("tour suivant : la carte cachée peut être jouée", mine);
  if (mine) {
    await py(JSON.stringify([["runes_exh", "me", true], ["d_none"]])); await refresh(); await idle();   // 0 énergie disponible
    const el = pg.locator(`#board [data-uid="${ouid}"]`).first();
    ok("la carte cachée est affichée et touchable sur le battlefield", await el.count() > 0);
    await el.click(); await pg.waitForTimeout(300);
    const pop2 = await ev("$('pop').hidden ? '' : $('pop').innerText");
    ok(`toucher la carte cachée : on peut la jouer sans énergie (${JSON.stringify(pop2.replace(/\n/g, " | "))})`, /Cibler|Jouer/.test(pop2));
    if (/Cibler/.test(pop2)) {
      await pg.click("#pop button[data-tg]"); await pg.waitForTimeout(300);
      const t = await ev("(()=>{ const x = document.querySelector('#board .drop-ok[data-uid]'); return x ? x.dataset.uid : null })()");
      if (t) { await pg.click(`#board [data-uid="${t}"]`); await pg.waitForTimeout(200); }
      await ev("(()=>{ const b = [...document.querySelectorAll('#fbar button')].find(b => /Valider/.test(b.textContent)); if (b) b.click(); })()");
      await pg.waitForTimeout(400); await idle();
      for (let i = 0; i < 20; i++) { if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); await idle(); } else break; }
      for (let i = 0; i < 40; i++) {             // l'adversaire peut répondre : on passe jusqu'à la résolution
        await idle();
        if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
        if (await ev("!!(V.dec && V.dec.kind !== 'main' && V.dec.options.some(o => o.k === 'pass'))")) { await ev("(async()=>{ await pump(J(T.act(V.dec.options.findIndex(o => o.k === 'pass')))) })()"); continue; }
        break;
      }
      console.log("  après : mode", await ev("mode ? mode.type : null"), "· bulle", JSON.stringify(await ev("$('fbar').hidden ? '' : $('fbar').innerText.slice(0,120)")));
      await py(JSON.stringify([{ as: "FDZ", op: ["in_trash", "me", +ouid] }]));
      { const t = JSON.parse(await ev("pyGet('FDZ').then(JSON.stringify)")); await py(JSON.stringify([["set", "FDZ", t ? ["trash"] : []]])); }
      const z = await ev("pyGet('FDZ').then(JSON.stringify)");
      await pg.screenshot({ path: OUT + "/hidden-jouee.png" });
      ok(`la carte cachée est jouée et résolue (cible ${t}, défausse : ${z})`, z.includes("trash"));
    }
  }
}
// 4. Bandle Tree (« You may hide an additional card here ») : deux cartes cachées au même endroit, chacune affichée
//    à part et touchable ; celles de l'adversaire en dos de carte. La 2e n'était pas transmise à la table.
await py(JSON.stringify([   // deux cartes cachées à toi au battlefield 0, deux adverses au battlefield 1, runes prêtes
  ["clear_facedowns"], { as: "BT0", op: ["facedown", 0, "me", CARD] }, { as: "BT1", op: ["facedown", 0, "me", CARD] },
  ["facedown", 1, "op", "Back Off"], ["facedown", 1, "op", "Gust"], ["runes_exh", "me", false], ["d_none"]]));
{ const b0 = await ev("pyGet('BT0')"), b1 = await ev("pyGet('BT1')"); await py(JSON.stringify([["set", "BT", [b0, b1]]])); } await refresh(); await idle();
const bt = JSON.parse(await ev("pyGet('BT').then(JSON.stringify)")).map(String);
const shown = await ev(`[...document.querySelectorAll('#board [data-drop="0"] .side:not(.top) .fdc[data-uid]')].map(x => x.dataset.uid)`);
const opp = await ev(`[...document.querySelectorAll('#board [data-drop="1"] .side.top .card.back.fdc')].map(x => (x.dataset.card || "") + (x.dataset.uid || ""))`);
// au format d'une unité, avec l'œil barré (demande de l'utilisateur, 2026-12-30 : « c'est trop petit »), sans sortir du battlefield
const taille = await ev(`(()=>{ const h = e => Math.round(e.getBoundingClientRect().height), u = document.querySelector('#board .bf .side .slot:not(.x) .card:not(.fdc)'), F = [...document.querySelectorAll('#board .bf .fdc')];
  return { u: u ? h(u) : 0, f: F.map(h), dedans: F.every(x => { const a = x.getBoundingClientRect(), b = x.closest('.bf').getBoundingClientRect(); return a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }), oeil: F.every(x => !!x.querySelector('.oeil svg')) } })()`);
ok(`cartes cachées au format d'une unité (${taille.f.join(", ")} px, unité ${taille.u} px), œil barré, dans leur battlefield`, taille.f.length === 4 && taille.f.every(h => h >= 60 && (!taille.u || h >= taille.u * .95)) && taille.dedans && taille.oeil);
await pg.screenshot({ path: OUT + "/hidden-bandle-tree.png" });
ok(`Bandle Tree : mes deux cartes cachées sont affichées séparément (${shown.join(", ")})`, shown.length === 2 && bt.every(u => shown.includes(u)));
ok(`Bandle Tree : les deux cartes cachées adverses sont deux dos de carte, sans nom ni identifiant`, opp.length === 2 && opp.every(x => !x));
const r2 = await pg.locator(`#board [data-uid="${bt[1]}"]`).first().boundingBox(), r1 = await pg.locator(`#board [data-uid="${bt[0]}"]`).first().boundingBox();
ok("Bandle Tree : les deux cartes ne se recouvrent pas", !!(r1 && r2) && (r1.x + r1.width <= r2.x || r2.x + r2.width <= r1.x));
if (r2) {
  await pg.mouse.click(r2.x + r2.width / 2, r2.y + r2.height / 2); await pg.waitForTimeout(300);
  const pop3 = await ev("$('pop').hidden ? '' : $('pop').innerText");
  ok(`Bandle Tree : toucher la 2e carte cachée permet de la jouer (${JSON.stringify(pop3.replace(/\n/g, " | "))})`, /Cibler|Jouer/.test(pop3));
}
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
