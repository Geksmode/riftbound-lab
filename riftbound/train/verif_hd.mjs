import { existsSync, readdirSync } from "node:fs";
// Robot « images nettes » (2026-12-25, signalé par l'utilisateur : « pendant les animations ils sont flou ») : chaque carte a son image HD
// (hd/, hd.py) ; rien de ce qui s'affiche en grand n'est agrandi au-delà de sa taille : scènes de tournoi, ouverture, sort montré, fin
// de partie, agrandi d'une carte ou d'un battlefield (en paysage). Mesuré sur les vraies images chargées, à densité 1 (ordinateur) et 2,6 (téléphone).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_hd.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const fichiers = readdirSync(new URL("./hd/", import.meta.url)).length;
async function run(mob) {
  const T = mob ? "téléphone" : "ordinateur", errs = [], hd = new Set();
  const pg = await (await b.newContext({ ...(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2.625 } : { viewport: { width: 1400, height: 900 } }), serviceWorkers: "block" })).newPage();
  pg.on("pageerror", e => errs.push(String(e))); pg.on("response", r => { if (/\/hd\//.test(r.url())) { hd.add(r.url()); if (r.status() >= 400) errs.push(r.status() + " " + r.url()); } });
  const ev = s => pg.evaluate(s), wait = async (s, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(40); } throw new Error("attente : " + s); };
  await pg.goto(`http://localhost:${PORT}/train.html`); await wait("(()=>{const x=document.querySelector('#menu .mitem[data-m=new]');return x&&!x.disabled&&!!CAT&&!CHKLATER})()", 90000);
  const cat = await ev("Object.values(CAT.by).filter(c => IMG[c.n] || ATL[c.n]).map(c => [c.n, hdDe(c.n) || lieuHD(c.n)])");
  const manque = cat.filter(([, u]) => !u || !existsSync(new URL("./" + u, import.meta.url))).map(x => x[0]);
  ok(`${T} : une image HD par carte du catalogue (${cat.length} cartes, ${fichiers} fichiers) ${manque.slice(0, 5).join(", ")}`, cat.length > 900 && !manque.length);
  // agrandissement : pixels affichés (densité comprise) / pixels de la première image du fond, une fois chargée
  // Tout est relevé avant la première attente : une carte retirée pendant qu'une image se charge compte quand même.
  await ev(`window.nette = async q => { const o = [], vus = [...document.querySelectorAll(q)].map(e => [(/url\\("?([^")]+)"?\\)/.exec(getComputedStyle(e).backgroundImage) || [])[1], e.getBoundingClientRect()]); for (const [u, r] of vus) { if (!u || !r.width) continue;
      const i = new Image(); i.src = u; try { await i.decode(); } catch (x) { o.push([u, "non chargée"]); continue; }
      // taille affichée du fond : l'image couvre l'élément (scale des animations compris dans le rectangle ; carte couchée : petit côté)
      const w = /hd\\//.test(u) || /sehuy/.test(u) ? Math.min(r.width, r.height) * devicePixelRatio : null; o.push([u.split("/").slice(-2).join("/"), w ? +(w / Math.min(i.naturalWidth, i.naturalHeight)).toFixed(2) : "vignette"]); } return o; }; 0`);
  // Les cartes de l'ouverture et de la fin ne vivent que 1,5 et 1,8 s : une machine chargée mesurait après (« rien vu », CI du 2026-12-31).
  // Figées à 0,5 s et mesurées dès qu'elles entrent dans la page, avant toute autre tâche. À appeler avant de les provoquer ; rend la mesure.
  const guette = (n, haut = 0) => ev(`window.vues = new Promise(ok => { const fin = l => { o.disconnect(); ok(l); }, o = new MutationObserver(() => {
      const G = [...document.querySelectorAll("#fxLayer .fxg")]; for (const a of G.flatMap(e => e.getAnimations())) { a.pause(); a.currentTime = 500; }
      if (G.filter(e => e.getBoundingClientRect().height > ${haut}).length >= ${n}) fin(nette("#fxLayer .fxg")); });
    o.observe(document.body, { childList: true, subtree: true }); setTimeout(fin, 60000, []); }); 0`);
  const juge = (n, l, max = 1.15) => ok(`${T} : ${n} (${l.slice(0, 4).map(x => x.join(" ×")).join(", ") || "rien vu"})`, l.length > 0 && l.every(x => typeof x[1] === "number" && x[1] <= max));
  const A = "'Akali, Rogue Assassin'", B = "'LeBlanc, Deceiver'";
  await pg.click("[data-m=new]"); await wait("!!document.getElementById('bStart')");
  for (const [n, d, q, t, max] of [["vs", `{a:${A},b:${B},ronde:1,n:5,nb:'Sehuy',adv:'Sehuy'}`, ".fxscene .fx-ta-art > div", 1200, mob ? 1.6 : 1.15], ["piece", `{a:${A},b:${B},win:0,nb:'Sehuy',adv:'Sehuy'}`, ".fxscene .moi .fx-ta-art > div", 2300], ["manche", `{a:${A},b:${B},game:2,wins:[1,0],nb:'Sehuy',adv:'Sehuy'}`, ".fxscene .fx-tb-por > span", 1200]]) {
    // la scène s'efface seule (« manche » : 1,5 s) : sur une machine chargée la mesure peut arriver après. Rien vu = scène rejouée, trois fois au
    // plus (CI du 2026-12-27) ; une image vue et trop agrandie échoue du premier coup.
    let l = []; for (let k = 0; k < 3 && !l.length; k++) {
      await ev(`FX.scene('${n}', ${d}); 0`); await pg.waitForTimeout(t); l = await ev(`nette("${q}")`);
      await pg.screenshot({ path: `${OUT}/hd-${n}-${mob ? "tel" : "ordi"}.png` }); await ev("FX.sceneStop(); 0"); await pg.waitForTimeout(400); }
    juge("scène " + n, l, max); }
  await ev("$('sSeed').value = '4'; $('sFirst').value = '0'"); await guette(2); await pg.click("#bStart");
  juge("ouverture, les deux légendes", await ev("vues")); await wait("!!document.getElementById('bKeep')"); await pg.click("#bKeep"); await wait("!!V && !working && !$('bKeep')");
  const N = await ev("Object.keys(CARDS).filter(n => hdDe(n)).length"); await wait(`performance.getEntriesByType('resource').filter(e => /\\/hd\\//.test(e.name)).length >= ${N}`, 30000).catch(() => {});
  ok(`${T} : les cartes de la partie sont demandées d'avance (${hd.size} sur ${N})`, hd.size >= N);
  await pg.waitForTimeout(1500);
  // la carte du sort ne vit que 680 ms : figée à 330 ms et mesurée dans le même evaluate que show, pour qu'une machine chargée ne la rate pas
  juge("sort montré en grand", await ev(`(() => { const v = structuredClone(V); v.log = []; v.st.chain = [{ n: "Falling Star", c: MEP, k: "spell", tg: [] }]; show(v);
    for (const a of document.getAnimations()) if (a.effect.target.matches(".fx-sorts-c")) { a.pause(); a.currentTime = 330; }
    return nette("#fxLayer .fx-sorts-c"); })()`));
  await pg.waitForTimeout(900); await ev(`showZoom(document.querySelector("#board .half.p0 .hand .card")); 0`); juge("agrandi d'une carte", await ev(`nette("#zoom .zspr")`), mob ? 1.35 : 1.15); await ev("$('zoom').hidden = true");
  await ev(`showZoom(document.querySelector("#board .bfcard")); 0`); await pg.waitForTimeout(300); juge("agrandi d'un battlefield", await ev(`nette("#zoom .lieu > span:last-child")`), mob ? 1.35 : 1.15);
  ok(`${T} : battlefield agrandi en paysage`, await ev(`(() => { const r = document.querySelector("#zoom .lieu").getBoundingClientRect(); return r.width > 300 && r.width > r.height; })()`));
  await pg.screenshot({ path: `${OUT}/hd-battlefield-${mob ? "tel" : "ordi"}.png` }); await ev("$('zoom').hidden = true");
  await guette(1, 150); await ev("concede(); 0"); juge("fin de partie", await ev("vues"));
  await pg.screenshot({ path: `${OUT}/hd-fin-${mob ? "tel" : "ordi"}.png` });
  ok(`${T} : aucune erreur (${errs.slice(0, 2).join(" ; ")})`, !errs.length); await pg.context().close();
}
try { await Promise.all([run(false), run(true)]); } catch (e) { fails++; console.log("ÉCHEC exception : " + (e && e.message)); }
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exitCode = fails ? 1 : 0;
