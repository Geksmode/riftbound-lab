import { existsSync } from "node:fs";
// Robot de l'écran de sélection contre l'IA (à la Smash Bros) dans la vraie table : toutes les légendes (58 depuis
// Radiance) + « ? » ; une légende
// sans deck jouable est grisée et ne se choisit pas ; panneau IA actif → la légende touchée prend son deck par défaut
// (train.default_decks) ; chaque menu ne montre que les variantes de sa légende ; panneau Toi actif → la légende va à ton deck ; « ? » tire une légende jouable au lancement ;
// niveau « Très fort » (2026-10-27) : bouton, réglages reçus par le moteur ; niveaux 9 « Expert », 10 « Maître » (2026-12-29) et 11 « Grand maître » (2026-12-31) de même ; la partie démarre avec les bonnes légendes. Ordinateur et téléphone : tout tient à l'écran (pas de défilement horizontal).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_vs.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
for (const [w, h, mob] of [[1400, 900, false], [393, 851, true]]) {
  const pg = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob })).newPage();
  const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  const tap = async sel => { if (mob) { const bb = await pg.locator(sel).first().boundingBox(); await pg.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); } else await pg.click(sel, { force: true }); await pg.waitForTimeout(120); };
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  await pg.click("[data-m=new]"); await waitFor("!!document.querySelector('.roster')"); await pg.waitForTimeout(400);
  const n = await ev("document.querySelectorAll('.vtile').length"), on = await ev("[...document.querySelectorAll('.vtile:not(.off)')].map(t => t.dataset.leg)");
  const dflt = await ev("Object.fromEntries(CAT.legends.filter(l => l.key).map(l => [l.n, l.key]))");
  const nleg = await ev("CAT.legends.length");
  ok(`${w} px : ${nleg} légendes + « ? » (${n}), jouables = légendes avec un deck par défaut + « ? » (${on.length})`, n === nleg + 1 && nleg >= 58 && Object.keys(dflt).every(l => on.includes(l)) && on.includes("?"));
  const off = await ev("document.querySelector('.vtile.off')?.dataset.leg ?? null");
  if (off) { const before = await ev("$('sOpp').value"); await tap(`.vtile.off[data-leg="${off}"]`);
    ok(`${w} px : une légende grisée (${off}) ne se choisit pas`, await ev("$('sOpp').value") === before); }
  else ok(`${w} px : aucune légende grisée, toutes ont un deck par défaut`, Object.keys(dflt).length === nleg);
  await tap(".vpad.cpu .vtag"); await tap('.vtile[data-leg="Akali, Rogue Assassin"]');
  ok(`${w} px : IA → Akali prend son deck par défaut (${await ev("$('sOpp').value")})`, await ev("$('sOpp').value") === dflt["Akali, Rogue Assassin"] && await ev("document.querySelector('.vtile.cpu').dataset.leg") === "Akali, Rogue Assassin");
  await tap(".vpad.p1 .vtag"); await tap('.vtile[data-leg="LeBlanc, Deceiver"]');
  ok(`${w} px : Toi → LeBlanc va à ton deck (${await ev("$('sMine').value")}), l'IA garde Akali`, await ev("$('sMine').value") === dflt["LeBlanc, Deceiver"] && await ev("$('sOpp').value") === dflt["Akali, Rogue Assassin"] && await ev("document.querySelector('.vpad.p1 .vlg').textContent") === "LeBlanc");
  const legsOf = id => ev(`[...$('${id}').options].map(o => deckLegend(o.value))`);
  const lo = await legsOf("sOpp"), lm = await legsOf("sMine");
  ok(`${w} px : le menu de l'IA ne montre que les variantes d'Akali (${lo.length}), le tien que celles de LeBlanc (${lm.length})`, lo.length >= 2 && lo.every(x => x === "Akali, Rogue Assassin") && lm.length >= 2 && lm.every(x => x === "LeBlanc, Deceiver"));
  ok(`${w} px : le deck par défaut est en tête du menu, marqué ★`, await ev("$('sOpp').options[0].value === $('sOpp').value && $('sOpp').options[0].text.startsWith('★')"));
  const fit = await ev("(()=>{const m=$('mbox'),r=m.getBoundingClientRect();return {sw: document.documentElement.scrollWidth, w: innerWidth, right: r.right, bottom: [...document.querySelectorAll('.vpad')].map(x=>x.getBoundingClientRect().bottom), h: innerHeight}})()");
  ok(`${w} px : pas de défilement horizontal, les deux panneaux visibles sans défiler (${JSON.stringify(fit)})`, fit.sw <= fit.w && fit.right <= fit.w && Math.max(...fit.bottom) <= fit.h);
  // Boutons de niveau dans le panneau de l'IA, aussi avec la police agrandie du téléphone (« Très fort » débordait, 2026-10-27)
  const lvlIn = () => ev("(()=>{const p=document.querySelector('.vpad.cpu').getBoundingClientRect();return [...document.querySelectorAll('.vpad.cpu .vlvl button')].filter(x=>x.offsetParent).every(x=>{const q=x.getBoundingClientRect();return q.left>=p.left&&q.right<=p.right&&x.scrollWidth<=x.clientWidth})})()");
  const lvlN = await lvlIn(); await ev("(()=>{const s=document.createElement('style');s.id='bigf';s.textContent='.vlvl, .vlvl button { font-size: 17px !important; }';document.head.append(s)})()");
  const lvlG = await lvlIn(); await ev("document.getElementById('bigf').remove()");
  ok(`${w} px : les boutons de niveau (dix à l'ordinateur, − et + au téléphone) tiennent dans le panneau de l'IA (police normale ${lvlN}, agrandie ${lvlG})`, lvlN && lvlG);
  const art = await ev("getComputedStyle(document.querySelector('.vtile:not(.off) .vart')).backgroundImage");
  ok(`${w} px : les tuiles montrent l'image de la légende`, /atlas|img/.test(art));
  // L'affiche (2026-12-28, « mal calibrée ») : jamais les runes ni le cadre de la carte (20 % à gauche, 5,5 % en haut), le panneau toujours
  // rempli, et le point du visage visible, pour chaque légende et chaque variante ; chaque dessin a sa ligne dans VISAGES.
  const aff = await ev(`(() => { const d = document.querySelector(".vs .vpart"), av = d.getAttribute("style"), arts = { ...ARTS }, r = d.getBoundingClientRect(), sans = [], mal = []; let nb = 0;
    for (const l of CAT.legends) for (const v of ["", ...(ALT[l.n] || []).map(x => x[0])]) { nb++; if (v) ARTS[l.n] = v; else delete ARTS[l.n];
      const k = hdDe(l.n).replace(/^.*\\/|(-sig)?\\.webp$/g, ""), f = VISAGES[k]; if (!f) { sans.push(k); continue; }
      d.setAttribute("style", artHD(l.n) + visage(l.n)); const c = getComputedStyle(d, "::before");
      const [W, H] = c.backgroundSize.split(",")[0].split(" ").map(parseFloat), [x, y] = c.backgroundPosition.split(",")[0].split(" ").map(parseFloat), px = x + f[0] / 100 * W, py = y + f[1] / 100 * H;
      if (!(-x / W > .199 && -y / H > .054 && x + W >= r.width && y + H * .653 >= r.height - 1 && px > 0 && px < r.width && py > 0 && py < r.height * .75)) mal.push(k); }
    for (const n of Object.keys(ARTS)) delete ARTS[n]; Object.assign(ARTS, arts); d.setAttribute("style", av); return { nb, sans, mal }; })()`);
  ok(`${w} px : affiche sans runes ni cadre, visage visible, sur ${aff.nb} dessins (sans ligne : ${aff.sans.join(" ") || "aucun"} ; mal cadrés : ${aff.mal.join(" ") || "aucun"})`, aff.nb >= 162 && !aff.sans.length && !aff.mal.length);
  await pg.screenshot({ path: `${OUT}/vs_${w}.png` });
  ok(`${w} px : la grille des légendes s'est refermée au choix`, await ev("!document.querySelector('.vtile').offsetParent && !!$('bStart').offsetParent"));
  await tap(".vpad.cpu .vtag"); await tap('.vtile[data-leg="?"]');
  ok(`${w} px : « ? » met l'IA au hasard`, await ev("document.querySelector('.vpad.cpu .vlg').textContent") === "Au hasard");
  if (mob) { for (let k = 0; k < 5; k++) await tap('[data-lvs="1"]'); for (let k = 0; k < 2; k++) await tap('[data-lvs="-1"]'); } else await tap('[data-lvl="8"]');
  ok(`${w} px : le bouton « Commencer » est à l'écran sans défiler`, await ev("(()=>{const r=$('bStart').getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()"));
  ok(`${w} px : onze niveaux, le niveau 8 « Très fort » se choisit (${await ev("$('sLvl').value")})`, await ev("document.querySelectorAll('.vpad.cpu [data-lvl]').length") === 11 && await ev("$('sLvl').value") === "8" && await ev("document.querySelector('[data-lvl=\"8\"]').getAttribute('aria-checked')") === "true" && await ev("$('sLvlName').textContent") === "Très fort");
  await ev("$('sSeed').value='7'"); await tap("#bStart");
  await waitFor("!!(V && !working)");
  const lg = await ev("pyExec(JSON.stringify([{ as: 'LG', op: ['legends'] }]), 'LG')");
  ok(`${w} px : la partie démarre, toi LeBlanc, l'IA une légende jouable tirée au hasard (${lg})`, lg[0] === "LeBlanc, Deceiver" && Object.keys(dflt).includes(lg[1]));
  const lv = await ev("pyExec(JSON.stringify([{ as: 'LV', op: ['ai_cfg'] }]), 'LV')");
  ok(`${w} px : l'IA de niveau 8 a 8 mondes, un faisceau de 8, 3 mondes hors préparation du tour (${lv}), bandeau « Sehuy, niveau 8 »`, JSON.stringify(lv) === "[8,8,3]" && (await ev("$('gmeta').textContent")).includes("Sehuy, niveau 8"));
  // niveaux 9 « Expert », 10 « Maître » et 11 « Grand maître » : page neuve, choisi puis partie lancée
  for (const [n, nom] of [[9, "Expert"], [10, "Maître"], [11, "Grand maître"]]) {
    await pg.reload();
    await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
    await pg.click("[data-m=new]"); await waitFor("!!document.querySelector('.roster')"); await pg.waitForTimeout(400);
    await tap(mob ? '[data-lvs="1"]' : `[data-lvl="${n}"]`);
    ok(`${w} px : le niveau ${n} « ${nom} » se choisit (${await ev("$('sLvl').value")})`, await ev("$('sLvl').value") === String(n) && await ev(`document.querySelector('[data-lvl="${n}"]').getAttribute('aria-checked')`) === "true" && await ev("$('sLvlName').textContent") === nom);
    await ev("$('sSeed').value='7'"); await tap("#bStart");
    await waitFor(`!!(V && !working && REC && REC.level === ${n})`);
    const l = await ev("pyExec(JSON.stringify([{ as: 'LV', op: ['ai_cfg'] }]), 'LV')");
    ok(`${w} px : l'IA de niveau ${n} a les réglages [32,null,null] (${JSON.stringify(l)}), bandeau « Sehuy, niveau ${n} »`, JSON.stringify(l) === "[32,null,null]" && (await ev("$('gmeta').textContent")).includes(`Sehuy, niveau ${n}`));
  }
  ok(`${w} px : aucune erreur JS (${errs.join(" | ")})`, !errs.length);
}
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout est OK");
process.exit(fails ? 1 : 0);
