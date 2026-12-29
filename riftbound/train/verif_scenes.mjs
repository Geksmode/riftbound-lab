import { existsSync } from "node:fs";
// Robot « scènes de match » (2026-12-24, fx.js et fx/tournoi-*.js) : légendes face à face, pièce, battlefields, manche, fiche de
// ronde, bilan. (a) Vraie préparation d'un tournoi par clics : chaque scène à sa place, une seule fois, dans l'ordre ; la face de la
// pièce est celle du gagnant du tirage du moteur ; sons demandés. (b) Une scène ne bloque ni ne vole rien : toucher de trop, double
// appui, touche, réglage coupé, mode sobre en route, erreur, bouton de fin d'un duel déjà quitté. Ordinateur (souris) et téléphone
// (toucher simulé). Résultats de ronde injectés. Le duel à deux est dans verif_duel.mjs.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_scenes.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
async function run(mob) {
  const T = mob ? "téléphone" : "ordinateur", errs = [];
  const pg = await (await b.newContext(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } })).newPage();
  pg.on("pageerror", e => errs.push(String(e))); pg.on("console", m => { if (/^effet /.test(m.text())) errs.push(m.text()); });
  const ev = s => pg.evaluate(s), tap = s => mob ? pg.tap(s) : pg.click(s), ici = () => mob ? pg.touchscreen.tap(196, 300) : pg.mouse.click(700, 300);
  const wait = async (s, ms = 45000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(30); } throw new Error("attente : " + s); };
  const vide = "!document.querySelector('.fxscene, .fxvoile') && FX.scenes === 0";
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await wait("(()=>{const x=document.querySelector('#menu .mitem[data-m=new]');return x&&!x.disabled&&!!CAT&&!CHKLATER})()", 90000);
  await ev(`window.J0 = []; window.TXT = []; window.SONS = []; const c0 = SFX.cue; SFX.cue = (k, ms, v) => { SONS.push(k); return c0(k, ms, v); };
    new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(n => { if (n.classList && n.classList.contains("fxscene")) { J0.push(n.className.split("fx-sc-")[1].split(" ")[0]); TXT.push(n.innerText.replace(/\\s+/g, " ")); } }))).observe(document.body, { childList: true }); 0`);
  // le texte est lu dès que la scène apparaît (tout y est déjà, avant les animations) : une machine lente ne la manque pas ; la capture
  // est pour l'œil, elle peut tomber après la fin
  let vues = 0;
  const scene = async (n, ms) => { await wait(`J0.length > ${vues}`); const k = vues++, nom = await ev(`J0[${k}]`), t = nom === n ? await ev(`TXT[${k}]`) : `scène « ${nom} » au lieu de « ${n} »`;
    await pg.waitForTimeout(ms); await pg.screenshot({ path: `${OUT}/scene-${n}-${mob ? "tel" : "ordi"}.png` }); await wait(`!document.querySelector('.fx-sc-${n}')`); return t; };

  // (a) un tournoi, par clics
  await tap("[data-m=new]"); await wait("!!document.getElementById('bStart')"); await tap("#sTour"); await tap("#bStart");
  let t = await scene("vs", 1100); ok(`${T} : légendes face à face, ronde 1 (${t})`, /Akali/.test(t) && /Ronde 1 sur \d/.test(t) && t.includes(await ev("deckLegend(MATCH.ok).split(', ')[0]")));
  await tap("[data-pbf]"); await tap("#pNext"); t = await scene("piece", 2300);
  const roll = await ev("MATCH.nx.roll"); ok(`${T} : la pièce annonce le gagnant du moteur (${roll} : ${t})`, (roll === 0) === /Tu gagnes le tirage/.test(t) && t.includes(await ev("$('pRoll').innerText")));
  if (await ev("!!document.querySelector('[data-pf]')")) await tap('[data-pf="0"]');
  await tap("#bLaunch"); t = await scene("champs", 1500); ok(`${T} : battlefields et premier joueur (${t})`, await ev(`META.bf.every(x => ${JSON.stringify(t)}.includes(x))`) && (await ev("META.first") === 0) === /Tu commences/.test(t));
  await wait("!!document.getElementById('bKeep')"); ok(`${T} : pas d'ouverture de partie simple en plus`, !(await ev("!!document.querySelector('.fx-moments-nom')")));
  await tap("#bKeep"); await wait("!!V && !working && !$('bKeep')"); await ev("concede(); 0"); await wait("MATCH.cur && MATCH.cur.done");
  await ev("matchPrep(); 0"); t = await scene("manche", 1200); ok(`${T} : manche 2 et score (${t})`, /Manche 2/.test(t) && /0 – 1/.test(t));
  await ev("MATCH.st = { ...MATCH.st, wins: [1, 2], over: true, winner: 1 }; matchSave(); closeModal(); tourOpen(); 0"); t = await scene("ronde", 1400); ok(`${T} : fiche de la ronde (${t})`, /Perdue/.test(t) && /1 – 2/.test(t));
  await ev("(() => { const t = tourGet(), r = t.r[0]; t.n = 3; t.r = [r, { ...r, res: 'w', w: [2, 0] }, { ...r, res: 'd', w: [1, 1] }]; t.vu = 2; tourSet(t); tourOpen(); })()"); await scene("ronde", 50);
  t = await scene("bilan", 2900); ok(`${T} : bilan du tournoi (${t.slice(-40)})`, /Gagnées 1 Perdues 1 Nulles 1/.test(t));
  await ev("tourOpen(); 0"); await pg.waitForTimeout(200);
  const J = (await ev("J0")).join(" "); ok(`${T} : chaque scène une fois, dans l'ordre (${J})`, J === "vs piece champs manche ronde ronde bilan");
  const so = await ev("SONS"); ok(`${T} : sons demandés (${new Set(so).size} différents, tous connus)`, new Set(so).size >= 8 && await ev("SONS.every(k => SFX.SCENE[k])"));

  // (b) une scène ne bloque ni ne vole rien
  const D = "{ a: 'Akali, Rogue Assassin', b: 'LeBlanc, Deceiver', win: 0, ronde: 0, n: 0, nb: '<img src=x onerror=window.PIEGE=1>', adv: '<img src=x onerror=window.PIEGE=1>' }";
  await ev(`openModal('<button id="zz" style="position:fixed;inset:0">dessous</button>'); window.NB = 0; $('zz').onclick = () => NB++; 0`);
  // le voile de fin de scène dure 350 ms : un troisième toucher arrivé après (machine chargée, CI du 2026-12-26) ne mesure rien, on recommence
  await ev("window.TOU = []; window.VOI = 0; addEventListener('pointerdown', () => TOU.push(performance.now()), true); new MutationObserver(() => { if (document.querySelector('.fxvoile') && !VOI) VOI = performance.now(); }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] }); 0");
  for (let essai = 1; essai <= 10; essai++) {
    await ev(`NB = 0; TOU.length = 0; VOI = 0; FX.scene('piece', ${D}); 0`); await pg.waitForTimeout(400); await ici(); await ici(); await pg.waitForTimeout(80); await ici();
    if (!(await ev("VOI && TOU[TOU.length - 1] - VOI > 330")) || essai === 10) break;
    await wait(vide);
  }
  ok(`${T} : trois touchers pour passer une scène : le bouton dessous n'est pas touché`, await ev("NB") === 0);
  await wait(vide); await ici(); ok(`${T} : ensuite il répond`, await ev("NB") === 1);
  // un second toucher à plus de 250 ms du premier n'est plus un double appui (machine chargée, CI du 2026-12-28) : on recommence
  for (let essai = 1; essai <= 10; essai++) {
    await ev(`TOU.length = 0; FX.scene('vs', ${D}); FX.scene('piece', ${D}); 0`); await pg.waitForTimeout(400); await ici(); await ici(); await pg.waitForTimeout(120);
    if (await ev("TOU[1] - TOU[0] < 200") || essai === 10) break;
    await wait(vide);
  }
  ok(`${T} : un double appui ne passe qu'une scène`, await ev("!!document.querySelector('.fx-sc-piece')"));
  await pg.waitForTimeout(250); await pg.keyboard.press("Space"); await pg.waitForTimeout(60); ok(`${T} : la barre d'espace passe la scène sans toucher la page`, await ev("FX.scenes === 0 && NB === 1"));
  await ev(`FX.scene('vs', ${D}); FX.scene('piece', ${D}); 0`); await pg.waitForTimeout(60); await ev("sonPop(true); $('setFx').click(); 0"); await pg.waitForTimeout(500); ok(`${T} : réglage coupé pendant une scène : tout s'arrête`, await ev(`${vide} && !SET.fx`));
  await ev(`FX.scene('vs', ${D}); 0`); await pg.waitForTimeout(60); ok(`${T} : réglage coupé : aucune scène`, await ev("!document.querySelector('.fxscene')")); await ev("$('setFx').click(); sonPop(false); 0");
  await ev(`FX.scene('vs', ${D}); FX.scene('piece', ${D}); 0`); await pg.waitForTimeout(100); await pg.emulateMedia({ reducedMotion: "reduce" });
  // les deux scènes durent plus de 4 s : vides avant 2,5 s, elles ont bien été arrêtées
  ok(`${T} : mode sobre activé en route : tout s'arrête`, await pg.waitForFunction(vide, null, { timeout: 2500 }).then(() => true, () => false)); await pg.emulateMedia({ reducedMotion: "no-preference" });
  ok(`${T} : pseudo piégé affiché comme du texte`, !(await ev("window.PIEGE")));
  ok(`${T} : une scène en erreur ne fait pas attendre la table`, await ev("(async () => { FX.SC.essai = r => { r.getAnimations = () => { throw new Error('essai'); }; return 50; }; const t = performance.now(), f = e => e.preventDefault(); addEventListener('error', f); FX.scene('essai'); await FX.idle(); await sleep(30); removeEventListener('error', f); return performance.now() - t < 800; })()"));
  ok(`${T} : bouton de fin d'un duel déjà quitté : menu`, await ev("(() => { try { closeModal(); duelOut(); return !$('menu').hidden; } catch (e) { return false; } })()"));
  const E = errs.filter(e => !/essai/.test(e)); ok(`${T} : aucune erreur (${E.slice(0, 2).join(" ; ")})`, !E.length);
}
try { await Promise.all([run(false), run(true)]); } catch (e) { fails++; console.log("ÉCHEC exception : " + (e && e.message)); }
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exitCode = fails ? 1 : 0;
