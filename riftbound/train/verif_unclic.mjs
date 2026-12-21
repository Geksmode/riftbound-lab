import { existsSync } from "node:fs";
// Robot du « jouer en un clic » (2026-12-10, d'après Rift Duels ; réglage « Affichage », clé rbt-one, activé par défaut).
// 1. Ordinateur, souris (1400×900) : une unité sans cible, à un seul endroit, payée en énergie seule, se joue au premier clic
//    (aucun menu), puis « Reprendre » la remet en main.
// 2. Carte avec coût en puissance (Staunch Survivor, 3 runes Body : le moteur demanderait quelle rune recycler) : le
//    menu s'ouvre, rien n'est joué (contrat 2026-12-10 : « sans question de paiement »).
// 3. Carte à deux façons d'être jouée (Accelerate) : le menu s'ouvre, rien n'est joué.
// 4. Réglage décoché : la carte simple ouvre le menu, comme avant.
// 5. Téléphone, toucher simulé (393×851) : même carte simple jouée au toucher.
// 6. Anglais : libellé du réglage traduit.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_unclic.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];

async function session(viewport, touch) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  const py = code => ev(`pyExec(${JSON.stringify(code)})`);
  const get = async k => JSON.parse(await ev(`pyGet(${JSON.stringify(k)}).then(JSON.stringify)`));
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  // nouvelle partie (graine 4), jusqu'à ma phase principale ; puis main vidée, 3 runes Body prêtes, la carte en main
  const fresh = async (name, runes = ["Body", "Body", "Body"], exh = []) => {
    await ev("showMenu('main')").catch(() => {});
    await ev("document.querySelector('[data-m=new]').click()"); await waitFor("!!document.getElementById('bStart')");
    await ev("document.getElementById('sSeed').value='4'; document.getElementById('sFirst').value='0'; document.getElementById('bStart').click()");
    for (let i = 0; i < 200; i++) {
      await waitFor("!!(V && !working)");
      if (await ev("!!document.getElementById('bKeep')")) { await ev("document.getElementById('bKeep').click()"); continue; }
      if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
      if (await ev("!!(V.dec && V.dec.kind === 'main')")) break;
      await ev("(async()=>{ await pump(J(T.act(0))) })()");
    }
    await py(JSON.stringify([["hand_clear", "me"], ["runes", "me", runes, exh], ["pool_e", "me", 0],
      { as: "C", op: ["card", "me", name, "hand"] }, ["d_none"]]));
    await ev("(async()=>{ await pump(J(T.step())) })()"); await waitFor("!!(V && !working && V.dec)"); await pg.waitForTimeout(300);
    return String(await get("C"));
  };
  const tap = async u => {
    const sel = `#board .hand [data-uid="${u}"]`;
    if (touch) { const r = await ev(`(()=>{ const x = document.querySelector('${sel}'); if (!x) return null; x.scrollIntoView({block:"center",inline:"center"}); const q = x.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; })()`); if (!r) return false; await pg.touchscreen.tap(r[0], r[1]); }
    else await pg.click(sel);
    await pg.waitForTimeout(400); return true;
  };
  return { pg, ev, waitFor, py, get, fresh, tap, ctx };
}

// carte simple : unité payée en énergie seule, sans Accelerate, Hidden, Ambush ni cible à son arrivée
const S = await session({ width: 1400, height: 900 }, false);
const simple = ["Stalwart Poro", "Sunlit Guardian", "Eager Apprentice", "Watchful Sentry", "Void Drone", "Lonely Poro", "Daring Poro"];
let name = null, cu = null;
for (const n of simple) {   // la première dont le moteur ne propose qu'un seul coup
  cu = await S.fresh(n);
  if (await S.ev(`!!oneClick(${JSON.stringify(cu)}) || (oneClick(${JSON.stringify(cu)}), false)`)) { name = n; break; }
}
ok(`carte simple trouvée : ${name}`, !!name);
if (name) {
  // ---------- 1. un clic joue la carte
  await S.ev("$('pop').hidden = true");
  await S.tap(cu); await S.waitFor("!!(V && !working)");
  await S.py(JSON.stringify([{ as: "R", op: ["list", ["unit_has", "me", { v: "C" }], ["hand_len", "me"]] }]));
  const r = await S.get("R");
  ok(`1 clic : ${name} est en jeu, la main est vide, aucun menu (${JSON.stringify(r)})`, r[0] === true && r[1] === 0 && await S.ev("$('pop').hidden"));
  await S.pg.screenshot({ path: OUT + "/unclic-joue.png" });
  ok("« Reprendre » est disponible après le coup", await S.ev("!$('bUndo').disabled"));
  await S.ev("$('bUndo').click()"); await S.waitFor("!!(V && !working && V.dec)");
  await S.py(JSON.stringify([{ as: "R2", op: ["list", ["unit_has", "me", { v: "C" }], ["hand_len", "me"]] }]));
  const r2 = await S.get("R2");
  ok(`« Reprendre » remet ${name} en main (${JSON.stringify(r2)})`, r2[0] === false && r2[1] === 1);
  // ---------- 4. réglage décoché : le menu s'ouvre
  await S.ev("SET.one = false; store.set('rbt-one', '0')");
  const u4 = await S.fresh(name);
  await S.tap(u4);
  await S.py(JSON.stringify([{ as: "R4", op: ["list", ["unit_has", "me", { v: "C" }]] }]));
  ok(`réglage décoché : le menu s'ouvre et ${name} reste en main`, !(await S.get("R4"))[0] && await S.ev("!$('pop').hidden && !!$('pop').querySelector('button[data-i]')"));
  await S.ev("SET.one = true; store.set('rbt-one', '1'); $('pop').hidden = true; sel = null");
}
// ---------- 2. paiement à choisir : la question du moteur reste
{
  // une rune épuisée parmi les 3 : des runes identiques se recyclent sans question (2026-12-21)
  const u = await S.fresh("Staunch Survivor", ["Body", "Body", "Body"], [false, false, true]);
  ok("Staunch Survivor : un seul coup, mais coût en puissance : pas de jeu en un clic", await S.ev(`uniq(optsFor(${JSON.stringify(u)})).length === 1 && !oneClick(${JSON.stringify(u)})`));
  await S.tap(u); await S.pg.waitForTimeout(300);
  ok("1 clic sur Staunch Survivor : le menu s'ouvre, la carte reste en main", await S.ev(`!$('pop').hidden && !!$('pop').querySelector('button[data-i]') && V.st.p.some(p => (p.hand || []).some(x => String(x[0]) === ${JSON.stringify(String(u))}))`));
  // le menu choisi, le moteur pose bien sa question de paiement
  await S.ev("$('pop').querySelector('button[data-i]').click()"); await S.waitFor("!!(V && !working && V.ask)");
  ok(`choix dans le menu : le moteur demande quelle rune recycler (${await S.ev("V.ask.kind")})`, (await S.ev("V.ask.kind")) === "pay_rune");
  await S.ev("$('pop').hidden = true; sel = null");
}
// ---------- 3. deux façons de jouer (Accelerate) : menu
{
  const acc = ["Legion Rearguard", "Kraken Hunter", "Sharkling", "War Scout", "Mister Root", "Reckless Innovator"];
  let done = false;
  for (const n of acc.slice(0, 15)) {
    const u = await S.fresh(n, ["Body", "Body", "Calm", "Calm", "Chaos", "Chaos", "Fury", "Fury", "Mind", "Mind", "Order", "Order"]);
    const nops = await S.ev(`uniq(optsFor(${JSON.stringify(u)})).length`);
    if (nops < 2) continue;
    await S.tap(u);
    await S.py(JSON.stringify([{ as: "R3", op: ["list", ["unit_has", "me", { v: "C" }]] }]));
    const btn = await S.ev("$('pop').hidden ? 0 : $('pop').querySelectorAll('button[data-i]').length");
    ok(`${n} (${nops} façons de jouer) : le menu s'ouvre avec ${btn} choix, rien n'est joué`, !(await S.get("R3"))[0] && btn >= 2);
    done = true; break;
  }
  ok("une carte à Accelerate jouable trouvée", done);
}
// ---------- 6. anglais : libellé du réglage
{
  await S.ev("$('bSon').click()"); await S.pg.waitForTimeout(200);
  ok("réglage « Jouer en un clic » dans Affichage, coché par défaut", await S.ev("!!$('setOne') && $('setOne').checked"));
  await S.pg.goto(`http://localhost:${PORT}/train.html?lang=en`);
  await S.waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  await S.ev("$('bSon').click()"); await S.pg.waitForTimeout(500);
  const t = await S.ev("$('setOne').parentElement.textContent");
  ok(`anglais : « ${t} »`, /One-click play/.test(t));
}
await S.ctx.close();
// ---------- 5. téléphone, toucher simulé
if (name) {
  const M = await session({ width: 393, height: 851 }, true);
  const u = await M.fresh(name);
  await M.ev("typeof setHandOpen === 'function' && setHandOpen(true)"); await M.pg.waitForTimeout(300);
  await M.tap(u); await M.waitFor("!!(V && !working)");
  await M.py(JSON.stringify([{ as: "R", op: ["list", ["unit_has", "me", { v: "C" }]] }]));
  ok(`téléphone : un toucher joue ${name}`, (await M.get("R"))[0] === true);
  await M.pg.screenshot({ path: OUT + "/unclic-tel.png" });
  await M.ctx.close();
}
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
