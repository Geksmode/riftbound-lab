import { existsSync } from "node:fs";
import { ouvrePlus } from "./robot_plus.mjs";
// Robot de l'analyse des parties et de la prévision de combat (2026-12-21) :
// 1. « Mes parties » vide : carte de résumé ; puis une vraie partie jouée par vrais coups, avec une marque « Erreur de l'IA » ;
// 2. bouton « Exercices » de la ligne ; exercice réussi puis raté : « à revoir », essais datés ;
// 3. replay : repères (exercice, marque, analyse, note), précédent / suivant, analyse gardée après rechargement, verdict
//    recalculé ici (« on ne sait pas » sous 2 erreurs types), note échappée, gardée, effacée, stockage plein annoncé ;
//    quitter ramène à « Mes parties » ;
// 4. filtres de « Mes parties », période du bilan ;
// 5. prévision de combat : bulle du déplacement, bandeau du showdown, comparée à l'issue réelle quand personne ne joue rien ;
//    réglage qui la masque, absente d'un exercice ; temps par appel mesuré.
// Joué deux fois : ordinateur 1400×900 (souris) et téléphone 393×851 (toucher simulé).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_analyse.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let fails = 0;
const ok = (n, v) => { console.log((v ? "OK   " : "ÉCHEC") + " " + n); if (!v) fails++; };
const NOTE = `<img src=x onerror="window.__xss=1"> garder "Tour" & <b>défendre</b>`;

async function run(W, H, mobile) {
  console.log(`\n=== ${W}×${H} ${mobile ? "(téléphone, toucher simulé)" : "(ordinateur, souris)"} ===`);
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mobile, hasTouch: mobile });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(String(e))); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(80); } throw new Error("attente : " + s); };
  const tap = async sel => { await ouvrePlus(pg, sel, mobile); const loc = pg.locator(sel).first(); await loc.scrollIntoViewIfNeeded(); await pg.waitForTimeout(80); const r = await loc.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (mobile) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y); };
  const shot = n => pg.screenshot({ path: `${OUT}/analyse-${n}-${W}.png` });
  const noH = () => ev("document.documentElement.scrollWidth <= innerWidth + 1");
  const menuReady = () => waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()");
  const inView = sel => ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return r.width>0&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1})()`);

  // ---------------------------------------------------------------- 1. liste vide, partie jouée, marque
  await pg.goto(`http://localhost:${PORT}/train.html`); await menuReady();
  await ev("showMenu('games')"); await waitFor("!!document.getElementById('gamesNone')");
  ok("« Mes parties » vide : carte de résumé et bouton « Nouvelle partie », sans filtres", await ev("/revoir coup par coup/.test($('gamesNone').textContent) && !document.getElementById('gfBar')"));
  await tap("#gamesNone [data-m=new]"); await waitFor("!!document.getElementById('bStart')");
  await ev("$('sSeed').value='12'"); await tap("#bStart"); await waitFor("!!document.getElementById('bKeep')"); await tap("#bKeep");
  for (let k = 0; k < 60; k++) {   // tours finis sans rien jouer : de vraies décisions, souvent loin du conseil
    await waitFor("!working && V && (V.dec || V.ask)");
    if (await ev("V.st.t >= 6 && !!V.dec")) break;
    const r0 = await ev("REC.moves.length");
    await ev("(()=>{ if (V.ask) return answer(V.ask.kind === 'mulligan' ? [] : 0); const o = V.dec.options; const e = o.find(x => x.k === 'end') || o.find(x => x.k === 'pass') || o[0]; choose(e.i); })()");
    await waitFor(`REC.moves.length > ${r0}`);
  }
  await waitFor("!working && V && V.dec && !$('bFlag').disabled");
  await tap("#bFlag"); await waitFor("!$('fpop').hidden"); await tap("#fpop [data-f=autre]");
  await pg.fill("#flNote", "il <b>devait</b> attaquer"); await pg.keyboard.press("Enter"); await waitFor("REC.moves.some(m => m[0] === 'flag')");
  await ev("recSave(true)"); await waitFor("Object.values(JSON.parse(localStorage.getItem('rbt-games')||'{}')).some(g=>g.moves.some(m=>m[0]==='flag'))");
  const gid = await ev("REC.id"), G = JSON.stringify(gid);

  // ---------------------------------------------------------------- 2. exercices depuis la ligne
  await ev("showMenu('games')"); await waitFor(`!!document.querySelector('[data-gex=${G}]')`);
  ok("la ligne de la partie montre sa marque", await ev("/⚑ 1/.test(document.querySelector('#gamesBox .gmk').textContent)"));
  await shot("parties");
  const t0 = Date.now();
  await tap(`[data-gex=${G}]`);
  await waitFor(`!!pzStore()[${G}] && !working && document.querySelectorAll('.pzrow').length > 0`, 90000);
  const items = await ev(`pzStore()[${G}].items`);
  ok(`« Exercices » de la ligne : analyse (${((Date.now() - t0) / 1000).toFixed(0)} s) puis ${items.length} exercice(s), tous au-delà de 2 erreurs types`, items.length > 0 && items.every(x => x.lose || -x.gap >= 2 * x.se));
  await tap(".pzrow [data-pzgo]"); await waitFor("!!(RP && RP.pz && RP.shown === RP.pz.k && V.dec && $('pzAsk'))");
  ok("dans un exercice : ni prévision, ni repères, ni note", await ev("!$('pvBox') && !$('rpMkL') && !$('rpNoteE') && pvWant() === undefined"));
  const k0 = await ev("RP.pz.k");
  const play = async w => { await ev(`choose(V.dec.options.find(o => normLab(o.label) === normLab(RP.pz.it.${w})).i)`); await waitFor("!!(RP && RP.pz && RP.pz.res && RP.pz.ans >= 0 && $('pzV'))"); };
  await play("best"); const d1 = await ev(`pzStore()[${G}].done[${k0}]`);
  await tap("#rpbar [data-pz=retry]"); await waitFor("pzLive() && RP.shown === RP.pz.k && !!V.dec"); await play("mine");
  const h = await ev(`pzStore()[${G}].hist[${k0}]`), d2 = await ev(`pzStore()[${G}].done[${k0}]`);
  ok(`réussi puis raté : l'exercice n'est plus « réussi » (${d1} puis ${d2}), deux essais datés`, d1 === 1 && d2 === 0 && h.length === 2 && h[0][1] === 1 && h[1][1] === 0 && h.every(x => !isNaN(Date.parse(x[0]))));
  await tap("#rpbar [data-pz=quit]"); await waitFor("!RP && MENUV === 'puz' && document.querySelectorAll('.pzrow').length > 0");
  await waitFor(`/essais/.test(document.querySelector('.pzrow[data-k="${k0}"]').textContent)`, 5000).catch(() => {});
  const row = await ev(`document.querySelector('.pzrow[data-k="${k0}"]').textContent.replace(/\\s+/g,' ')`);
  ok(`liste : « à revoir » et les essais (${row.slice(-60)})`, /à revoir/.test(row) && /essais : ✓ .+, ✗ /.test(row) && await noH());
  await shot("exercices");

  // ---------------------------------------------------------------- 3. replay
  const open = async () => { await ev("showMenu('games')"); await waitFor(`!!document.querySelector('[data-rp=${G}]:not([disabled])')`); await tap(`[data-rp=${G}]`); await waitFor("!!(RP && RP.g.id === " + G + " && $('rpMkL'))"); if (await ev("!!document.querySelector('.rpbar.fold')")) await ev("document.querySelector('#rpbar [data-rpfold], #rpFold, .rpfold')?.click()"); };
  await open();
  let mk = await ev("RP.mk.map(m => m.c + ':' + m.k)");
  ok(`repères : ${mk.join(" ")}`, items.every(x => mk.includes("ex:" + x.k)) && mk.filter(x => x[0] === "i").length === 1);
  ok("un repère cliquable par étape repérée, dans la barre", await ev("(()=>{const B=[...document.querySelectorAll('.rpmk button')],p=$('rpbar').getBoundingClientRect();return B.length===new Set(RP.mk.map(m=>m.k)).size&&B.every(b=>{const r=b.getBoundingClientRect();return r.left>=p.left-2&&r.right<=p.right+2})})()") && await noH());
  const ks = [...new Set(mk.map(x => +x.split(":")[1]))].sort((a, b) => a - b);
  const seen = []; await ev("rpGo ? rpGo(0) : 0").catch(() => {});
  for (let i = 0; i < ks.length + 1; i++) { if (await ev("$('rpMkN').disabled")) break; await tap("#rpMkN"); await pg.waitForTimeout(150); await waitFor("RP.shown === RP.k"); seen.push(await ev("RP.k")); }
  const exp = seen.length ? ks.filter(k => k >= seen[0]) : ks;
  ok(`« Repère suivant » : étapes ${seen.join(", ")}`, seen.length > 0 && seen.join() === exp.join());
  if (seen.length > 1) { await tap("#rpMkP"); await waitFor(`RP.k === ${seen[seen.length - 2]} && RP.shown === RP.k`); ok("« Repère précédent » revient au repère d'avant", true); }
  await ev("rpGo(RP.r.flags[0][0])"); await waitFor("RP.k === RP.r.flags[0][0] && RP.shown === RP.k");
  // le coup marqué (déterministe : même donne, mêmes coups) finit le tour de l'IA, ou porte son nom dans le journal
  const fl = await ev("({ l: RP.r.flags[0][2], k: RP.r.flags[0][0], log: RP.r.log.filter(x => x[2] === RP.r.flags[0][0]).map(x => x[1]) })");
  ok(`la marque est à l'étape du coup marqué (« ${fl.l} » → étape ${fl.k + 1} : « ${fl.log[0]} »)`, fl.l === "termine son tour" ? /^Tour \d+, à Akali/.test(fl.log[0]) : fl.log.length > 0);
  await tap("#rpMkL"); await waitFor("!!$('rpMkList')");
  ok("la liste montre la marque de l'IA et sa précision, en texte seul", await ev("[...document.querySelectorAll('#rpMkList button[data-c=ia]')].some(x => /Erreur de Sehuy : Autre erreur/.test(x.textContent) && x.textContent.includes('il <b>devait</b> attaquer')) && !document.querySelector('#rpMkList b')"));
  await shot("reperes"); await tap("#rpMkL"); await waitFor("!$('rpMkList')");
  // analyse d'une de tes décisions (celle d'un exercice : elle a plusieurs coups possibles)
  const ka = items[0].k;
  const goTo = async k => { await ev(`(()=>{const r=$('rpRange');r.value=${k};r.dispatchEvent(new Event('input',{bubbles:true}));r.dispatchEvent(new Event('change',{bubbles:true}))})()`); await waitFor(`RP.k === ${k} && RP.shown === ${k}`); };
  await goTo(ka); await tap("#rpAn"); await waitFor("!!$('rpVerdict') && !RP.busy", 120000);
  const an = await ev("({ v: $('rpVerdict').textContent, r: (x => ({ s: rvV(x), d: x.d }))(rvRec(RP.k)) })");
  const want = { best: /aurait joué le même coup/, eq: /^On ne sait pas/, gap: /^Écart net/, petit: /^Écart trop faible/, mieux: /^Ton coup fait mieux/ }[an.r.s];
  ok(`analyse : « ${an.v} » (écart ${an.r.d ? an.r.d.map(x => (x * 100).toFixed(1)).join(" ± ") : "aucun"}), jamais le mot « erreur » pour un écart non départagé`, want.test(an.v) && (an.r.s !== "gap" || -an.r.d[0] >= 2 * an.r.d[1]) && !/ton erreur|mauvais coup/i.test(an.v) && await ev("RP.mk.some(m => m.c === 'an' && m.k === RP.k)"));
  const vd = await ev("[[-3,2],[-9,2],[-1,.1]].map(([gap,se]) => { const x = { i: 1, label: 'b', gap, se }; return rpVerdict([{ i: 0, label: 'a', gap: 0, se: 0 }, x], x); })");
  ok(`verdicts : 3 ± 2 « ${vd[0].slice(0, 15)}… », 9 ± 2 « ${vd[1].slice(0, 9)}… », 1 ± 0,1 « ${vd[2].slice(0, 17)}… »`, /^On ne sait pas/.test(vd[0]) && /^Écart net/.test(vd[1]) && /^Écart trop faible/.test(vd[2]));
  // note
  await tap("#rpNoteE"); await waitFor("!!$('rpNoteT')"); await pg.fill("#rpNoteT", NOTE);
  await ev("window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'rbt-notes') throw new Error('plein'); return window.__set.call(this, k, v); }; 0");
  await tap("#rpNoteOk"); await pg.waitForTimeout(250);
  ok("stockage plein : la page dit que la note n'est pas gardée et garde le texte saisi", await ev("/non enregistrée/.test(document.body.textContent) && $('rpNoteT') && $('rpNoteT').value.length > 10 && !localStorage.getItem('rbt-notes')"));
  await ev("Storage.prototype.setItem = window.__set; 0");
  await tap("#rpNoteOk"); await waitFor("!!$('rpNoteV')");
  ok("note écrite, affichée en texte seul", await ev(`$('rpNoteV').textContent === ${JSON.stringify(NOTE)} && !$('rpNoteV').children.length && RP.mk.some(m => m.c === 'no' && m.k === RP.k)`));
  await ev("$('rpNoteV').scrollIntoView({block:'center'})"); await shot("note");
  ok("replay : pas de défilement horizontal", await noH());
  await pg.reload(); await menuReady(); await open(); await goTo(ka);
  ok("après rechargement : l'analyse et la note sont toujours là, sans recalcul", await ev(`$('rpVerdict').textContent === ${JSON.stringify(an.v)} && $('rpNoteV').textContent === ${JSON.stringify(NOTE)} && !window.__xss`));
  await tap("#rpQuit"); await waitFor("!RP && !$('menu').hidden && MENUV === 'games' && !!document.querySelector('.gmk')");
  await pg.waitForTimeout(200);
  ok("quitter ramène à « Mes parties », sur la partie, avec sa note comptée", await inView(`[data-rp=${G}]`) && await ev("/✎ 1/.test(document.querySelector('.gmk').textContent)"));

  // ---------------------------------------------------------------- 4. filtres et période
  const day = n => new Date(Date.now() - n * 864e5).toISOString();
  const mkG = (i, o, w, d) => ({ id: "z" + i, seed: i, names: ["Akali", o], level: 6, lvs: 10, whoFirst: 0, mine: "x", moves: [], started: day(d), updated: day(d), result: w === null ? null : { winner: w, pts: [8, 5], turn: 9 } });
  const extra = [mkG(1, "Darius", 0, 2), mkG(2, "Darius", 1, 3), mkG(3, "Darius", 0, 12), mkG(4, "Yi", 0, 20), mkG(5, "Yi", 1, 45), mkG(6, "Yi", 2 - 2, 50)];
  await ev(`(()=>{const a=JSON.parse(localStorage.getItem('rbt-games'));for(const g of ${JSON.stringify(extra)})a[g.id]=g;localStorage.setItem('rbt-games',JSON.stringify(a))})()`);
  await pg.reload(); await menuReady(); await ev("showMenu('games')"); await waitFor("!!$('gfBar') && document.querySelectorAll('#gamesBox [data-dl]').length === 7");
  const nb = () => ev("document.querySelectorAll('#gamesBox [data-dl]').length");
  const sel = async (k, v) => { await pg.selectOption(`[data-gf=${k}]`, v); await pg.waitForTimeout(150); return nb(); };
  const f1 = await sel("opp", "Darius"), f2 = await sel("res", "win"), f3 = await sel("opp", "");
  ok(`filtres : Darius ${f1}, Darius gagnées ${f2}, gagnées ${f3} (attendu 3, 2, 4)`, f1 === 3 && f2 === 2 && f3 === 4);
  ok("barre des filtres compacte, les deux listes côte à côte", await ev("(()=>{const a=document.querySelector('[data-gf=opp]').getBoundingClientRect(),b=document.querySelector('[data-gf=res]').getBoundingClientRect();return Math.abs(a.top-b.top)<2&&$('gfBar').offsetHeight<170})()"));
  await shot("filtres");
  await tap("[data-gf=mk]"); await waitFor("!!$('gfNone')"); await tap("[data-gfx]"); await waitFor("document.querySelectorAll('#gamesBox [data-dl]').length === 7");
  await tap("[data-gf=mk]"); await waitFor("document.querySelectorAll('#gamesBox [data-dl]').length === 1");
  ok("« Avec marques ou notes » : seulement la partie annotée ; aucun résultat : le dire et effacer les filtres", await ev(`!!document.querySelector('[data-rp=${G}]')`) && await noH());
  await ev("BILALL = true; showMenu('bilan')"); await waitFor("!!document.querySelector('[data-bilp]')");
  const per = {}; for (const d of [7, 30, 0]) { await tap(`[data-bilp="${d}"]`); await waitFor(`document.querySelector('[data-bilp="${d}"]').getAttribute('aria-pressed') === 'true'`); per[d] = await ev("(r => r.dataset.w + '-' + r.dataset.l)(document.querySelector('#bilTot .bilrow'))"); }
  ok(`bilan 7 jours ${per[7]}, 30 jours ${per[30]}, tout ${per[0]} (attendu 1-1, 3-1, 4-2)`, per[7] === "1-1" && per[30] === "3-1" && per[0] === "4-2");
  await shot("bilan");

  // ---------------------------------------------------------------- 5. prévision de combat
  const spec = (a, d) => ({ v: 1, seed: 5, first: 0, decks: ["akali-g2", "leblanc-iq5"], bf: ["Void Gate", "Star Spring"], ai: [null, null], p: [{ base: a }, { bfs: [d, []] }] });
  const P = "Stalwart Poro";
  const start = async s => { await ev(`bacStart(${JSON.stringify(s)}, null)`); await waitFor("!working && V && V.dec && V.dec.options.some(o => o.k === 'move')"); };
  const units = () => ev("JSON.stringify(V.st.bfs[0].u.map(u => [u.n, u.c]))");
  // combat joué pour de vrai, personne ne joue rien ; rend l'état du battlefield après coup
  const settle = async () => { for (let i = 0; i < 12; i++) { await waitFor("!working && V && (V.dec || V.ask)"); if (await ev("!V.st.sd && !!V.dec && !V.dec.options.some(o => o.k === 'pass')")) break; await ev("V.ask ? answer(0) : choose(V.dec.options.find(o => o.k === 'pass').i)"); await pg.waitForTimeout(120); } };
  for (const [nm, a, d, rx] of [["1 contre 1", [P], [P], /garde Void Gate/], ["3 contre 1", [P, P, P], [P], /Tu conquiers Void Gate/]]) {
    await start(spec(a, d)); const snap = await ev("JSON.stringify([V.st, LOG.length])");
    const U = await ev("V.st.p[0].base.map(u => String(u.u))");
    await ev(U.slice(0, a.length).map(u => `startMove("${u}", "0");`).join("") + "0");
    await waitFor("!!document.querySelector('#pvMove .pv')"); const t1 = await ev("document.querySelector('#pvMove .pv').textContent");
    ok(`${nm}, avant de lancer : « ${t1} »`, /^Si personne ne joue plus rien/.test(t1) && rx.test(t1));
    if (a.length > 1) { await waitFor("(r => r.top >= 0 && r.bottom <= innerHeight + 1)(document.querySelector('#fOk').getBoundingClientRect())"); await shot("bulle"); }
    ok(`${nm} : la prévision ne change ni le plateau ni le journal`, await ev("JSON.stringify([V.st, LOG.length])") === snap);
    await tap("#fOk"); await waitFor("!working && V && V.st.sd && V.dec");
    let t2 = ""; if (await ev("pvWant() === null")) { await waitFor("!!document.querySelector('#pvBox .pv')"); t2 = await ev("document.querySelector('#pvBox .pv').textContent"); await shot("showdown-" + a.length); }
    ok(`${nm}, pendant le showdown : même annonce, bandeau à l'écran`, t2 === t1 && await inView("#pvBox"));
    const pts0 = await ev("V.st.p ? [V.st.pts[0], V.st.pts[1]] : V.st.pts"), before = JSON.parse(await units());
    await settle(); const after = JSON.parse(await units()), pts1 = await ev("[V.st.pts[0], V.st.pts[1]]");
    ok(`${nm}, issue réelle : ${JSON.stringify(before)} → ${JSON.stringify(after)}, points ${pts0} → ${pts1}`, a.length === 1 ? after.length === 1 && after[0][1] === 1 && pts1[0] === pts0[0] : after.length > 0 && after.every(u => u[1] === 0) && pts1[0] === pts0[0] + 1);
  }
  await start(spec([P], [P]));
  const mi = await ev("V.dec.options.find(o => o.k === 'move').i");
  const ms = await ev(`(async()=>{const T0=performance.now();for(let i=0;i<20;i++)await J(T.preview(${mi}));return (performance.now()-T0)/20})()`);
  ok(`prévision dans le navigateur : ${ms.toFixed(1)} ms par appel (attendu < 300)`, ms < 300 && await ev(`J(T.preview(${mi})).then(p => !!p && p.dead.length === 1)`));
  await ev("$('bSon').click()"); await waitFor("!!$('setPrev') && $('setPrev').getBoundingClientRect().width > 0"); await tap("#setPrev"); await ev("sonPop(false)");
  await ev("startMove(String(V.st.p[0].base[0].u), '0')"); await waitFor("!!$('fOk') && !$('fOk').disabled"); await pg.waitForTimeout(400);
  ok("réglage « Prévision de combat » décoché : plus rien, et le choix est gardé", await ev("!document.querySelector('.pv') && localStorage.getItem('rbt-prev') === '0'"));
  await ev("$('bSon').click()"); await waitFor("!!$('setPrev')"); await tap("#setPrev"); await ev("sonPop(false)"); await waitFor("!!document.querySelector('#pvMove .pv')");
  ok("recoché : la prévision revient tout de suite", await ev("localStorage.getItem('rbt-prev') === '1'"));
  await ev(`bacStart(${JSON.stringify(spec([P], [P]))}, 0)`); await waitFor("!working && V && V.dec && BAC.puz === 0");
  await ev("startMove(String(V.st.p[0].base[0].u), '0')"); await waitFor("!!$('fOk') && !$('fOk').disabled"); await pg.waitForTimeout(400);
  ok("position envoyée comme exercice : pas de prévision", await ev("!!$('fOk') && !document.querySelector('.pv')"));
  // ---------------------------------------------------------------- 6. en anglais, rien de mes textes ne reste en français
  await pg.goto(`http://localhost:${PORT}/train.html?lang=en`); await menuReady();
  const FR = /[éèêàçùœ]|\b(le|la|les|des|du|une|et|ton|ta|tes|avec|sur|si|meurt|garde|repères?|coup|partie|écart|jours)\b/i, left = [];
  const look = async q => { const t = await ev(`[...document.querySelectorAll(${JSON.stringify(q)})].flatMap(e => [e, ...e.querySelectorAll('*')]).filter(e => !e.closest('[data-raw]')).flatMap(e => [...e.childNodes].filter(n => n.nodeType === 3).map(n => n.data).concat(e.title || '', e.getAttribute('aria-label') || '', e.placeholder || ''))`); if (!t.length) left.push("(rien : " + q + ")"); left.push(...t.filter(x => FR.test(x))); };
  await open(); await goTo(ka); await tap("#rpMkL"); await waitFor("!!$('rpMkList')"); await look(".rpmknav, .rpmk, #rpMkList button > span > span:first-child, #rpVerdict, .rpnote, #rpAn, .rplab.rpmark > span"); await tap("#rpQuit"); await waitFor("!RP && !$('menu').hidden && MENUV === 'games' && !!$('gfBar')"); await look("#gfBar, .gmk, [data-gex]");
  await ev("showMenu('puz')"); await waitFor("!!document.querySelector('.pztry')"); await look(".pzrow .bilv, .pztry"); await ev("showMenu('bilan')"); await waitFor("!!document.querySelector('[data-bilp]')"); await look("[data-bilp]");
  await start(spec([P, P, P], [P])); await ev("V.st.p[0].base.map(u => String(u.u)).forEach(u => startMove(u, '0'))"); await waitFor("!!document.querySelector('#pvMove .pv')"); await look(".pv");
  ok(`en anglais : repères, notes, filtres, essais, période et prévision traduits${left.length ? " ; reste " + JSON.stringify([...new Set(left)]) : ""}`, !left.length);
  ok(`aucune erreur JavaScript${errs.length ? " : " + errs.join(" | ") : ""}`, errs.length === 0);
  await ctx.close();
}
try { await run(1400, 900, false); await run(393, 851, true); }
catch (e) { console.log("ÉCHEC " + e.message.split("\n")[0]); fails++; }
await b.close();
console.log(fails ? `\n${fails} ÉCHEC(S)` : "\nTout est bon.");
process.exit(fails ? 1 : 0);
