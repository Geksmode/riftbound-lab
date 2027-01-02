import { existsSync } from "node:fs";
// Robot « au doigt » (2027-01-02, retour de l'utilisateur sur son téléphone) : envoyer plusieurs unités au même battlefield,
// énergie flottante visible, sort / Equip / Charm / Deathgrip en touchant la carte puis la cible, appui long pour lire,
// combat (confirmation, question dans un tiroir repliable), glisser avec de vrais événements tactiles, deuxième doigt,
// toucher qui tremble, bouton retour, base serrée. Situations posées dans le moteur (rust/src/train_dbg.rs).
// Toucher simulé : ce n'est pas un essai sur un vrai téléphone.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_doigt.mjs <dossier des captures> [port] [329x685] [cas,cas]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", TAILLES = process.argv[4] ? [process.argv[4]] : ["329x685", "393x851"], only = process.argv[5];
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0, w = 0, h = 0;
const ok = (n, v, x = "") => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n + (v || !x ? "" : " : " + x)); }, J = JSON.stringify;
async function ouvrir() {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }), pg = await ctx.newPage(); pg.setDefaultTimeout(8000);
  const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s), wait = ms => pg.waitForTimeout(ms);
  const attendre = async (s, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch {} await wait(80); } throw new Error("attente : " + s); };
  const pret = async () => { await attendre("!!(V && !working)"); await wait(350); };
  const centre = async (sel, k = 0) => { const r = await pg.locator(sel).nth(k).boundingBox(); if (!r) throw new Error("absent : " + sel); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const tap = async (sel, k = 0) => { const [x, y] = await centre(sel, k); await pg.touchscreen.tap(x, y); await wait(250); };   // là où est le doigt, quoi qu'il y ait dessus
  const cdp = await ctx.newCDPSession(pg);
  const drag = async (a, z) => { const [x0, y0] = await centre(a), [x1, y1] = await centre(z), t = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    await t("touchStart", x0, y0); for (let i = 1; i <= 12; i++) { await t("touchMove", x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12); await wait(16); } await t("touchEnd"); await wait(350); };
  const poser = async ops => { await ev(`pyExec(${J(J([...ops, ["d_none"]]))})`); await ev("(async()=>{ await pump(J(T.step())) })()"); await pret(); };
  // part (%) de l'élément qui reçoit vraiment le doigt
  const couvre = (sel, k = 0) => ev(`(()=>{const e=document.querySelectorAll(${J(sel)})[${k}];if(!e)return null;const r=e.getBoundingClientRect();let n=0;for(let i=0;i<9;i++)for(let j=0;j<9;j++){const q=document.elementFromPoint(r.left+r.width*(i+.5)/9,r.top+r.height*(j+.5)/9);if(q&&(q===e||e.contains(q)))n++}return{w:Math.round(r.width),h:Math.round(r.height),touchable:Math.round(n/.81)}})()`);
  const etat = () => ev("({ mode: mode && { type: mode.type, units: mode.units, dest: mode.dest, P: mode.P }, sel, pop: $('pop').hidden ? null : $('pop').innerText, fbar: $('fbar').hidden ? null : $('fbar').innerText, zoom: !Z.hidden, base: BASEOPEN })");
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await attendre("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  await pg.tap("[data-m=new]"); await attendre("!!document.getElementById('bStart')");
  await ev("document.getElementById('sSeed').value='4'; document.getElementById('sFirst').value='0'"); await pg.tap("#bStart");
  for (let i = 0; i < 200; i++) {
    await attendre("!!(V && !working)");
    if (await ev("!!document.getElementById('bKeep')")) { const [, y] = await centre("#bKeep"); if (y > h - 20) ok("« Garder ma main » à l'écran", false, y); await pg.tap("#bKeep"); continue; }
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
    if (await ev("!!(V.dec && V.dec.kind === 'main')")) break;
    await ev("(async()=>{ await pump(J(T.act(0))) })()");
  }
  await pret();
  return { ctx, pg, ev, wait, pret, tap, drag, poser, couvre, etat, errs, photo: n => pg.screenshot({ path: `${OUT}/doigt-${w}-${n}.png` }) };
}
const R = ["Calm","Calm","Calm","Mind","Mind","Mind","Body","Body"];
const M = n => `#board .half.p0 .hand [data-card="${n}"]`, B = n => `#board .half.p0 .zbase [data-card="${n}"]`, O = (k, n) => `#board .bf[data-drop="${k}"] .side.top [data-card="${n}"]`;
const cas = {
  async envoi(T) { await T.poser([["clear_base","me"],...["Stellacorn Herder","Noxus Hopeful","Mournful Witness"].map(n => ["board","me",n,"base",true]),["pool_e","me",3]]);
    const f = await T.couvre("#board .half.p0 .floatpool .fl-e"); ok("énergie flottante visible", !!f && f.touchable > 60 && /3/.test(await T.ev("document.querySelector('#board .half.p0 .floatpool').innerText")), J(f));
    await T.tap(B("Stellacorn Herder")); const c = await T.couvre(B("Noxus Hopeful")); ok("première unité touchée : la deuxième reste entière sous le doigt", c.touchable > 90, J(c)); await T.photo("envoi");
    await T.tap(B("Noxus Hopeful")); ok("2 unités choisies", (await T.ev("mode.units.length")) === 2); await T.tap("#fAll"); ok("« Toutes » : 3 unités", (await T.ev("mode.units.length")) === 3);
    await T.tap('#board .bf[data-drop="1"] .mid'); await T.pret(); ok("3 unités parties ensemble en touchant le battlefield", (await T.ev("V.st.bfs[1].u.filter(u => u.c === MEP).length")) === 3); await T.photo("envoi2");
    const t = await T.ev("[...document.querySelectorAll('#board .bf[data-drop=\"1\"] .tuiles > .slot')].map(x => x.getBoundingClientRect()).every((r, i, a) => !i || r.left >= a[i - 1].right - 1 || r.top >= a[i - 1].bottom - 1)"); ok("unités côte à côte sur le battlefield, aucune recouverte", t); },
  async sort(T) { await T.poser([["hand_clear","me"],["card","me","Back Off","hand"],["card","me","Charm","hand"],["board","op","Noxus Hopeful",1,true],["board","me","Mournful Witness","base",true]]);
    await T.tap(M("Back Off")); ok("sort : cibles allumées au 1er toucher", await T.ev("document.querySelectorAll('#board .card.drop-ok').length") >= 1); await T.photo("sort");
    const c = await T.couvre(B("Mournful Witness")); ok("base visible avec le menu ouvert", c.touchable > 90, J(c));
    await T.tap(O(1, "Noxus Hopeful")); await T.wait(500); const e = await T.etat(); ok("Back Off lancé en 2 touchers", !(await T.ev(`!!document.querySelector('${M("Back Off")}')`)) || /rune|pay/i.test(e.fbar || ""), J([e.mode, e.fbar])); await T.photo("sort2"); },
  async charm(T) { await T.poser([["hand_clear","me"],["card","me","Charm","hand"],["board","op","Noxus Hopeful",1,true]]);
    await T.tap(M("Charm")); await T.tap(O(1, "Noxus Hopeful")); const e = await T.etat(); ok("Charm : où va la cible, zones allumées", e.mode?.type === "list" && await T.ev("document.querySelectorAll('#board .drop-ok').length") > 0, J([e.mode, e.fbar])); await T.photo("charm");
    await T.tap("#fbar [data-i]"); await T.wait(500); ok("Charm parti", !(await T.ev(`!!document.querySelector('${M("Charm")}')`)) || !!(await T.etat()).fbar, J((await T.etat()).fbar)); },
  async grip(T) { await T.poser([["hand_clear","me"],["card","me","Deathgrip","hand"],["runes","me",["Order","Order","Order","Order","Order"]],["board","me","Stellacorn Herder","base",true],["board","me","Mournful Witness","base",true]]);
    await T.tap(M("Deathgrip")); await T.tap(B("Mournful Witness")); await T.photo("grip"); const e = await T.etat(); ok("Deathgrip : 1re cible prise, reste 1", e.mode?.P?.length === 1, J([e.mode, e.fbar]));
    await T.tap(B("Stellacorn Herder")); await T.wait(500); ok("Deathgrip parti à la 2e cible", (await T.etat()).mode?.type !== "target", J((await T.etat()).fbar)); await T.photo("grip2"); },
  async equip(T) { await T.poser([["runes","me",["Fury","Fury","Fury"]],["board","me","Long Sword","base",true],["board","me","Stellacorn Herder","base",true],["board","me","Noxus Hopeful","base",true]]);
    await T.tap(B("Long Sword")); await T.photo("equip"); await T.tap(B("Stellacorn Herder")); await T.wait(600); const e = await T.etat();
    for (let i = 0; i < 4 && await T.ev("!!(V.dec && V.dec.kind !== 'main' && V.dec.options.some(o => o.k === 'pass'))"); i++) { await T.tap("#bMain"); await T.pret(); }
    ok("Equip en 2 touchers sur la bonne unité", await T.ev("V.st.p[MEP].base.some(u => u.n === 'Stellacorn Herder' && u.g && u.g.length)"), J([e.mode, e.fbar])); await T.photo("rune"); },
  async lire(T) { await T.poser([["hand_clear","me"],["card","me","Stellacorn Herder","hand"]]); const r = await T.pg.locator(M("Stellacorn Herder")).boundingBox(), cdp = await T.pg.context().newCDPSession(T.pg), p = [{ x: r.x + 20, y: r.y + 30 }], n0 = await T.ev("V.st.p[MEP].base.length");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: p }); await T.wait(650); ok("appui long : la carte s'affiche, doigt posé", (await T.etat()).zoom); ok("texte de la carte à gauche de l'image", await T.ev("document.querySelector('#zoom h4').getBoundingClientRect().left < document.querySelector('#zoom .zspr').getBoundingClientRect().left - 40 && document.querySelector('#zoom .zt').getBoundingClientRect().top < document.querySelector('#zoom .zspr').getBoundingClientRect().bottom")); await T.photo("lire");
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await T.wait(500); ok("relâcher ne joue rien", (await T.ev("V.st.p[MEP].base.length")) === n0 && (await T.etat()).zoom);
    await T.tap("#board .half.p1 .zbase"); ok("toucher ailleurs ferme", !(await T.etat()).zoom);
    await T.tap(M("Stellacorn Herder")); await T.pret(); ok("un toucher joue (un clic)", (await T.ev("V.st.p[MEP].base.length")) === n0 + 1); },
  async combat(T) { await T.poser([["clear_base","me"],["bf_ctrl",0,"op"],["board","me","Stellacorn Herder","base",true],["board","me","Noxus Hopeful","base",true],["board","op","Mournful Witness",0,true],["board","op","Watchful Sentry",0,true]]);
    await T.tap(B("Stellacorn Herder")); await T.tap(B("Noxus Hopeful")); await T.tap('#board .bf[data-drop="0"] .mid'); await T.wait(500); let e = await T.etat(); ok("combat : confirmation demandée, prévision", e.mode?.dest === "0" && /Combat/.test(e.fbar), J(e.fbar)); await T.photo("combat1");
    ok("base et runes visibles", (await T.couvre(B("Noxus Hopeful"))).touchable > 90 && (await T.couvre("#board .half.p0 .zrunes")).touchable > 90);
    await T.tap("#fOk"); await T.pret(); await T.photo("combat2");
    for (let i = 0; i < 12; i++) { e = await T.etat(); if (await T.ev("!!V.ask")) { await T.photo("question"); ok("question : tiroir, base visible", (await T.couvre("#board .half.p0 .zbase")).touchable > 80, J(e.fbar));
        await T.tap("#fPli"); ok("repliée", (await T.couvre("#board .half.p0 .hand")).touchable > 60); await T.photo("plie"); await T.tap("#fPli");
        const s = await T.ev("(()=>{const u=V.ask.uids&&V.ask.uids.find(x=>x!==null);return u!==undefined&&u!==null?`#board [data-uid=\"${u}\"]`:'#fbar [data-a]'})()"); await T.tap(s); await T.pret(); continue; }
      if (await T.ev("!V.st.sd")) break; await T.tap("#bMain"); await T.pret(); }
    ok("combat terminé au doigt", await T.ev("!V.st.sd"), J(await T.ev("V.st.bfs[0].u.map(u=>u.n+u.c)"))); },
  async glisser(T) { await T.poser([["clear_base","me"],["board","me","Stellacorn Herder","base",true],["board","me","Noxus Hopeful","base",true]]);
    await T.drag(B("Stellacorn Herder"), '#board .bf[data-drop="0"]'); await T.drag(B("Noxus Hopeful"), '#board .bf[data-drop="0"]'); let e = await T.etat(); ok("glisser deux unités l'une après l'autre : groupe de 2", e.mode?.units?.length === 2 && e.mode.dest === "0", J(e.mode)); await T.photo("gl");
    await T.drag(B("Noxus Hopeful"), '#board .bf[data-drop="1"]'); e = await T.etat(); ok("glisser vers l'autre battlefield garde le groupe", e.mode?.units?.length === 2 && e.mode.dest === "1", J(e.mode));
    await T.tap("#fOk"); await T.pret(); ok("les 2 sont parties", (await T.ev("V.st.bfs[1].u.length")) === 2); },
  async doigts(T) { await T.poser([["clear_base","me"],["board","me","Stellacorn Herder","base",true],["board","me","Noxus Hopeful","base",true]]); const c = async s => { const r = await T.pg.locator(s).first().boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, cdp = await T.pg.context().newCDPSession(T.pg), s = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    const a = { ...await c(B("Stellacorn Herder")), id: 1 }, b = { ...await c(B("Noxus Hopeful")), id: 2 };
    await s("touchStart", [a]); for (let i = 1; i < 6; i++) await s("touchMove", [{ ...a, y: a.y - 12 * i }]); await T.wait(60); await T.photo("fantome"); await s("touchStart", [{ ...a, y: a.y - 60 }, b]); await s("touchMove", [{ ...a, y: a.y - 70 }, { ...b, y: b.y - 40 }]); await s("touchEnd", []); await T.wait(300);
    ok("deuxième doigt : pas de carte fantôme qui reste", (await T.ev("document.querySelectorAll('.ghost').length + document.querySelectorAll('.glisse').length")) === 0);
    await T.ev("reset(); decorate()"); await s("touchStart", [a]); await s("touchMove", [{ ...a, x: a.x + 10 }]); await s("touchEnd", []); await T.wait(300); ok("toucher qui tremble de 10 px : compte comme un toucher", (await T.etat()).mode?.type === "move", J((await T.etat()).mode));
    await T.pg.goBack(); await T.wait(300); ok("retour annule la sélection, reste sur la table", !(await T.etat()).mode && await T.ev("$('menu').hidden")); },
  async dense(T) { await T.poser([["clear_base","me"],...["Stellacorn Herder","Noxus Hopeful","Mournful Witness","Stellacorn Herder","Noxus Hopeful","Mournful Witness","Astral Heron","Stellacorn Herder"].map(n => ["board","me",n,"base",true])]);
    await T.tap("#board .half.p0 .zbase"); ok("base serrée ouverte", (await T.etat()).base !== null); await T.tap("#board .zbase.open > .slot > .card", 0); const c = await T.couvre("#board .zbase.open > .slot > .card", 1); ok("2e unité touchable, base ouverte", c.touchable > 85, J(c)); await T.photo("dense");
    await T.tap("#board .zbase.open > .slot > .card", 1); await T.tap("#fAll"); ok("toutes", (await T.ev("mode.units.length")) === 8); await T.tap('#board .bf[data-drop="0"] .mid'); await T.pret(); ok("8 unités au même battlefield", (await T.ev("V.st.bfs[0].u.length")) === 8); await T.photo("huit"); },
  async payer(T) { await T.poser([["hand_clear","me"],["runes","me",["Calm","Calm","Mind","Mind","Body","Body"],[true,false,true,false,false,false]],["card","me","Back Off","hand"],["bf_ctrl",0,"me"],["board","me","Mournful Witness",0,true]]);
    await T.tap(M("Back Off")); await T.pg.locator("#pop button").filter({ hasText: "Cacher" }).tap(); await T.wait(600); await T.photo("payer");
    const q = await T.ev("[...document.querySelectorAll('#fbar .payg button')].map(b => (b.querySelector('.runeslot.x') ? 'x' : '') + (b.querySelector('.rune') ? 'rune' : '?') + b.textContent.trim())"); ok("rune à recycler : des images, une par sorte, pas de phrase", J(q) === J(["xrune","rune","xrune","rune","rune×2"]), J(q));
    ok("tes runes, ta base et les battlefields restent visibles", (await T.couvre("#board .half.p0 .zrunes")).touchable > 90 && (await T.couvre("#board .half.p0 .zbase")).touchable > 90);
    ok("toutes les sortes tiennent à l'écran", await T.ev("[...document.querySelectorAll('#fbar .payg button')].every(b => { const r = b.getBoundingClientRect(), p = b.parentNode.getBoundingClientRect(); return r.left >= p.left - 1 && r.right <= p.right + 1; })"));
    await T.tap("#fbar .payg button", 2); await T.pret(); ok("toucher l'image recycle cette rune", J(await T.ev("V.st.p[MEP].runes.map(r => r.slice(0, 2) + (r.endsWith('x') ? 'x' : ''))")) === J(["Cax","Ca","Mi","Bo","Bo"]), J(await T.ev("V.st.p[MEP].runes"))); },
  async selection(T) { await T.poser([["clear_base","me"],["bf_ctrl",0,"me"],["board","me","Stellacorn Herder",0,true],["board","me","Noxus Hopeful","base",true]]); const S0 = '#board .bf[data-drop="0"] [data-card="Stellacorn Herder"]', n = () => T.ev("V.st.bfs[0].u.length");
    await T.tap(S0); await T.tap(B("Noxus Hopeful")); await T.wait(500); let e = await T.etat(); const u = await T.ev(`document.querySelector('${B("Noxus Hopeful")}').dataset.uid`);
    ok("unité d'un battlefield, puis unité de la base : la sélection change, rien ne part", (await n()) === 1 && e.mode?.units?.join() === u, J(e.mode));
    await T.tap(S0); await T.wait(500); e = await T.etat(); ok("unité de la base, puis unité du battlefield : destination choisie, à lancer", (await n()) === 1 && e.mode?.dest === "0", J(e.mode)); await T.tap("#fOk"); await T.pret(); ok("lancé : 2 unités", (await n()) === 2); },
  async double(T) { await T.poser([["clear_base","me"],["bf_ctrl",0,"op"],["board","me","Noxus Hopeful","base",true],["board","op","Mournful Witness",0,true]]); await T.tap(B("Noxus Hopeful")); const z = '#board .bf[data-drop="0"] .mid'; await T.tap(z); await T.tap(z); await T.wait(700); await T.tap(z); await T.wait(400);
    ok("toucher plusieurs fois un battlefield ennemi ne lance pas le combat", (await T.etat()).mode?.dest === "0" && await T.ev("!V.st.sd")); },
  async retour(T) { await T.poser([["runes","me",["Fury","Calm","Mind","Body","Chaos","Order"].flatMap(d => [d, d])],["hand_clear","me"],["card","me","Bilgewater Tracker","hand"],["board","op","Soaring Scout","base",true],["board","op","Noxus Hopeful","base",true],["board","me","Soaring Scout","base",true]]);
    await T.tap(M("Bilgewater Tracker")); if ((await T.etat()).pop) await T.tap('#board .half.p0 .zbase'); await T.pret();
    for (let i = 0; i < 12 && !(await T.ev("!!(mode && mode.multi)")); i++) { if (await T.ev("!!(V.ask)")) await T.tap("#fbar [data-a]"); else if (await T.ev("!!(V.dec && V.dec.options.some(o => o.k === 'pass'))")) await T.tap("#bMain"); await T.pret(); }
    ok("question « jusqu'à 2 unités » posée", await T.ev("!!(mode && mode.multi)"), J(await T.etat()).slice(0, 300)); await T.tap('#board .half.p1 .zbase [data-card="Noxus Hopeful"]');
    await T.pg.goBack(); await T.wait(300); const e = await T.etat(); ok("retour vide le choix, la question reste", !!e.fbar && e.mode?.P?.length === 0 && await T.ev("$('menu').hidden"), J(e).slice(0, 300)); },
  // images (2027-01-02, « regarde mon Vilemaw ») : une carte de planche (atlas/) recadrée en tuile doit montrer SA case, pas ses voisines
  async tuiles(T) { const N = ["Vilemaw", "The Empyrean", "Mech", "Lecturing Yordle", "Scuttle Crab"]; await T.poser([["clear_base","me"],["bf_ctrl",0,"me"],["bf_ctrl",1,"op"],...N.slice(0, 3).map((n, i) => ["board","me",n,0,i !== 1]),...N.map((n, i) => ["board","op",n,1,i % 2 === 0]),["board","me","Noxus Hopeful","base",false]]); await T.photo("tuiles");
    const r = await T.ev(`[...document.querySelectorAll('#board .tuiles > .slot > .card:not(.behind)')].map(e => { const n = e.dataset.card, s = getComputedStyle(e), a = ATL[n]; if (!/atlas\\//.test(s.backgroundImage)) return [n, 'img', true];
      const w = e.offsetWidth, h = e.offsetHeight, k = a[1], px = (v, d) => { let t = 0; for (const m of v.replace(/^calc\\(|\\)$/g, '').matchAll(/([+-]?\\s*[\\d.]+)(px|%)/g)) t += +m[1].replace(/\\s/g, '') * (m[2] === '%' ? d / 100 : 1); return t; }, [sx, sy] = s.backgroundSize.split(' ').map(parseFloat);
      const cw = (/%/.test(s.backgroundSize.split(' ')[0]) ? sx / 100 * e.clientWidth : sx) / 10, ch = sy / 6, p = s.backgroundPosition.match(/calc\\([^)]*\\)|\\S+/g), x = -px(p[0], e.clientWidth - cw * 10), y = -px(p[1], e.clientHeight - ch * 6);
      return [n, [x / cw, y / ch, (y + e.clientHeight) / ch].map(v => +v.toFixed(2)).join(' '), a[0] === +/a(\\d+)\\.jpg/.exec(s.backgroundImage)[1] && Math.abs(x / cw - k % 10) < .06 && y / ch > Math.floor(k / 10) - .04 && (y + e.clientHeight) / ch < Math.floor(k / 10) + 1.04 && Math.abs(ch / cw - 1.395) < .06]; })`);
    ok(`tuiles : chaque carte montre son illustration, à ses proportions (${r.length} cartes)`, r.length === 8 && r.every(x => x[2]), J(r));
    ok("total de Might dans la bande du nom, sur aucune unité", await T.ev("[...document.querySelectorAll('#board .bfsum')].every(s => { const a = s.getBoundingClientRect(), m = s.closest('.bf').querySelector('.mid').getBoundingClientRect(); return a.top >= m.top - 3 && a.bottom <= m.bottom + 3; })"));
    ok("épuisée : droite, voilée, comme en tuile", await T.ev(`(() => { const r = document.querySelector('${B("Noxus Hopeful")}').getBoundingClientRect(); return r.height > r.width; })()`)); },
  async jouer(T) { await T.poser([["hand_clear","me"],["card","me","Stellacorn Herder","hand"],["card","me","Back Off","hand"],["bf_ctrl",0,"me"],["board","me","Mournful Witness",0,true]]);
    await T.tap(M("Stellacorn Herder")); const e = await T.etat(); await T.photo("jouer"); ok("unité : zones allumées, et c'est tout ce qu'on demande", await T.ev("document.querySelectorAll('#board [data-drop].drop-ok').length") >= 1 && /Touche où la jouer/.test(e.pop), J([e.sel, e.pop]));
    await T.tap(M("Back Off")); ok("passer à une autre carte en 1 toucher", (await T.ev(`sel === document.querySelector('${M("Back Off")}').dataset.uid`)), J(await T.etat()).slice(0, 200)); 
    await T.poser([["hand_clear","me"],["card","me","Stellacorn Herder","hand"],["board","me","Noxus Hopeful","base",true]]); const n = await T.ev("V.st.p[MEP].base.length"); await T.tap(M("Stellacorn Herder")); await T.tap(B("Noxus Hopeful")); await T.pret();
    ok("base allumée : toucher une unité qui s'y trouve y joue la carte", (await T.ev("V.st.p[MEP].base.length")) === n + 1); },
};
for (const t of TAILLES) {
  [w, h] = t.split("x").map(Number);
  for (const n of only ? only.split(",") : Object.keys(cas)) {
    console.log(`--- ${t} ${n}`); let T = null;
    try { T = await ouvrir(); await T.poser([["runes", "me", R], ["pool_e", "me", 0]]); await cas[n](T); ok("aucune erreur JS", !T.errs.length, J(T.errs)); }
    catch (e) { ok(n, false, String(e.message).slice(0, 300)); if (T) await T.photo("echec-" + n); }
    if (T) await T.ctx.close();
  }
}
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout est vert");
process.exit(fails ? 1 : 0);
