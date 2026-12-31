import { existsSync } from "node:fs";
// Robot du Bilan (2026-12-30) : ce qu'il dit est vrai, et « Ce qui te coûte » additionne les revues sans rien mêler.
// 1. filtre par niveau et version de Sehuy, réglé sur la dernière partie : 20-2 au niveau 6 et 1-5 au niveau 10 ne donnent plus « favorable » ;
//    « Tout » : des comptes, ni intervalle ni verdict ;
// 2. « Ce qui te coûte » sur des résumés fabriqués : moyenne et erreur type entre parties recalculées ici, « on ne sait pas » sous 2 erreurs types
//    ou sous 5 parties, tours qui s'additionnent, deux moteurs jamais mêlés, résumé abîmé ou partie effacée ;
// 3. trois vraies parties : une analysée à la main, les autres par « Analyser les parties pas encore vues » (arrêt, reprise) ; total = somme des
//    revues ; partie qui ne se rejoue pas pareil dite et pas comptée ; encore là après 13 analyses et un rechargement ; stockage plein dit.
// Joué deux fois : ordinateur 1440×900 et téléphone 360×740 (toucher simulé) ; puis en anglais.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_bilan.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let fails = 0;
const ok = (n, v) => { console.log((v ? "OK   " : "ÉCHEC") + " " + n); if (!v) fails++; };
const wilson = (w, n) => { const z = 1.96, p = w / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d; return [Math.round(Math.max(0, c - h) * 100), Math.round(Math.min(1, c + h) * 100)]; };
const FR = /[àâçéèêëîïôûùœ«»]|\b(le|la|les|des|du|une|et|ou|ton|tes|pour|avec|sans|sur|partie|parties|tour|tours|par|version de|coûte|mêlés|tout)\b/i;

async function run(W, HT, mobile, lang) {
  const T = `${W} px${lang ? " (anglais)" : ""} :`, ctx = await b.newContext({ viewport: { width: W, height: HT }, isMobile: mobile, hasTouch: mobile }), pg = await ctx.newPage(), errs = [];
  pg.on("pageerror", e => errs.push(String(e))); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s), waitFor = async (s, ms = 240000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(50); } throw new Error(T + " attente : " + s); };
  const tap = async sel => { const l = pg.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await pg.waitForTimeout(60); const r = await l.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (mobile) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y); };
  const pret = () => waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()"), shot = n => pg.screenshot({ path: `${OUT}/bilan-${n}-${W}${lang || ""}.png`, fullPage: true });
  const bilan = async () => { await ev("showMenu('bilan')"); await waitFor("!!$('bilCout') || !!$('bilNone')"); await pg.waitForTimeout(150); };
  const tient = () => ev("document.documentElement.scrollWidth <= innerWidth + 1 && [...document.querySelectorAll('#bilBox *')].every(e => !e.getClientRects().length || (e.getBoundingClientRect().right <= innerWidth + 1 && e.getBoundingClientRect().left >= -1))");
  const pose = (G, C) => ev(`localStorage.setItem('rbt-games', ${JSON.stringify(JSON.stringify(Object.fromEntries(G.map(g => [g.id, g]))))}); localStorage.setItem('rbt-cout', ${JSON.stringify(JSON.stringify(C || {}))}); BILVER = null; COUTJ = null; BILPER = 0; BILALL = true; 0`);
  const choisir = async v => { await pg.selectOption("[data-bilv]", v); await waitFor(`document.querySelector('[data-bilv]') && document.querySelector('[data-bilv]').value === ${JSON.stringify(v)}`); await pg.waitForTimeout(150); };
  const textes = async () => (await ev("(() => { const o = [], w = document.createTreeWalker(document.querySelector('#modal:not([hidden]) #mbox') || $('bilBox'), 5); for (let x; (x = w.nextNode());) if (x.nodeType === 3) o.push(x.data); else for (const a of ['title', 'aria-label']) if (x.getAttribute(a)) o.push(x.getAttribute(a)); return o.map(x => x.trim()).filter(Boolean); })()")).filter(x => FR.test(x));
  const mk = (i, opp, w, level, engine, jour) => ({ id: "s" + i, seed: i, names: ["Akali", opp], level, lvs: 10, engine, whoFirst: i % 2, mine: "x", moves: [["act", 0]], started: `2026-12-${String(jour).padStart(2, "0")}T10:00:00Z`, updated: `2026-12-${String(jour).padStart(2, "0")}T10:30:00Z`, result: { winner: w ? 0 : 1, pts: w ? [8, 5] : [4, 8], turn: 12 } });
  await pg.goto(`http://localhost:${PORT}/train.html${lang ? "?lang=" + lang : ""}`); await pret();

  // ---------------------------------------------------------------- 1. filtre par niveau et version
  const E = await ev("String(BUILD.engine)"), G = []; for (let i = 0; i < 28; i++) G.push(i < 22 ? mk(i, "LeBlanc", i < 20, 6, E, 1 + i) : mk(i, "LeBlanc", i === 22, 10, E, 29 + (i & 1)));
  await pose(G); await bilan();
  const tot = () => ev("(r => ({ w: +r.dataset.w, l: +r.dataset.l, lo: +r.dataset.lo, hi: +r.dataset.hi, v: (r.querySelector('.bilv') || {}).textContent }))(document.querySelector('#bilTot .bilrow'))"), sait = lang ? "we don't know" : "on ne sait pas", fav = lang ? "favourable" : "favorable";
  let t = await tot(); const w10 = wilson(1, 6), w6 = wilson(20, 22);
  ok(`${T} réglé sur la dernière partie, au niveau 10 : ${t.w}-${t.l}, ${t.lo}-${t.hi} %, « ${t.v} »`, await ev("document.querySelector('[data-bilv]').value") === E + "|10" && t.w === 1 && t.l === 5 && t.lo === w10[0] && t.hi === w10[1] && t.v === sait);
  await choisir(E + "|6"); t = await tot(); ok(`${T} niveau 6 seul : ${t.w}-${t.l}, ${t.lo}-${t.hi} %, « ${t.v} »`, t.w === 20 && t.l === 2 && t.lo === w6[0] && t.hi === w6[1] && t.v === fav);
  if (lang) { const x = await textes(); ok(`${T} aucun texte français dans le Bilan (${x.slice(0, 4).join(" | ")})`, !x.length); }
  await choisir(""); t = await tot(); ok(`${T} « Tout » : ${t.w}-${t.l}, des comptes sans intervalle ni verdict`, t.w === 21 && t.l === 7 && await ev("!document.querySelector('#bilBox .bilv, #bilBox .bilbar') && !/ %|\\d%/.test($('bilBox').textContent) && document.querySelectorAll('#bilLvl .bilrow').length === 2") && await tient());
  await shot("tout");

  // ---------------------------------------------------------------- 2. « Ce qui te coûte », résumés fabriqués
  const c = (t, x = {}) => ({ v: 6, ia: 10, eng: E, at: "2026-12-30T10:00:00Z", nf: 0, n: 6, t, r: [], ...x }), H = [], C = {};
  const LB = [[[3, 12], [6, 20]], [[4, 9], [5, 18]], [[3, 15]], [[5, 22], [9, 6]], [[4, 11], [6, 14]], [[3, 10]]], YI = [[[7, 30]], [], [], [], [[8, 5]]], DA = [[[3, 8]], [[3, 8]]];
  [["LeBlanc", LB], ["Master Yi", YI], ["Darius", DA]].forEach(([n, l]) => l.forEach((x, i) => { const g = mk(H.length, n, i % 2, 10, E, 1 + H.length); H.push(g); C[g.id] = c(x, i ? {} : { r: [[2, 7]] }); }));
  const plus = (x, y, jour = 2) => { const g = mk(H.length, "LeBlanc", 1, 10, E, jour); H.push(g); if (x) C[g.id] = x; return y; };
  plus(c([], { nf: 1, n: 0 })); plus(c([[3, 40]], { eng: "vieux0", at: "2026-12-01T10:00:00Z" })); plus(c([[3, "<img src=x onerror=window.__x=1>"]])); plus(null);
  H.push({ ...mk(90, "LeBlanc", 1, 10, E, 2), moves: undefined }); H.push(mk(91, "LeBlanc", 1, 6, E, 1)); C.s91 = c([[3, 50]]); C.effacee = c([[3, 99]]);
  await pose(H, C); await bilan();
  const lit = () => ev("[...document.querySelectorAll('.coutd')].map(d => ({ k: d.dataset.k, n: +d.dataset.n, pts: +d.dataset.pts, v: (d.querySelector('summary .bilv') || {}).textContent, r: [...d.querySelectorAll('.coutr')].map(x => [+x.dataset.r, +x.dataset.pts, (x.querySelector('.bilv') || {}).textContent]) }))");
  const nb = x => (Math.abs(x) < .05 ? 0 : x).toLocaleString(lang || "fr", { maximumFractionDigits: 1 }), att = l => { const n = l.length, m = l.reduce((s, x) => s + x, 0) / n, s = Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1) / n); return n < 5 || (m && m < 2 * s) ? sait : m ? `${nb(m)} ± ${nb(s)} ${lang ? "per game" : "par partie"}` : lang ? "no costly turn" : "aucun tour coûteux"; };
  const attL = l => att(l).replace(/(par partie|per game)$/, (x) => `${x}, ${lang ? "over" : "sur"} ${l.length} ${lang ? "games" : "parties"}`), juste = (d, l) => { const som = f => l.map(g => g.filter(f).reduce((s, x) => s + x[1], 0)), S = a => a.reduce((s, x) => s + x, 0); return !!d && d.n === l.length && d.pts === S(som(() => true)) && d.v === att(som(() => true)) && S(d.r.map(x => x[1])) === d.pts && d.r.every(([r, p, v]) => { const x = som(y => Math.ceil(y[0] / 2) === r); return p === S(x) && v === attL(x); }); };   // tour : la moyenne porte sur toutes les parties, pas sur celles où il a coûté : c'est écrit
  let L = await lit(); const de = k => L.find(x => x.k === k);
  ok(`${T} ce qui te coûte : ${L.map(x => `${x.k} ${x.pts} (${x.v})`).join(" ; ")}`, juste(L[0], [...LB, ...YI, ...DA]) && juste(de("LeBlanc"), LB) && juste(de("Master Yi"), YI) && juste(de("Darius"), DA) && de("LeBlanc").v !== sait && de("Master Yi").v === sait && de("Darius").v === sait && L.map(x => x.k).slice(1).join() === "LeBlanc,Master Yi,Darius");
  ok(`${T} réponses à part, partie mal rejouée, trop ancienne et pas encore vues : dites, pas comptées`, await ev(`(e => / 21 points .* 3\\./.test($('coutRep').textContent) && e.length === 3 && / 1\\.$/.test(e[1]) && / 1\\.$/.test(e[2]))([...document.querySelectorAll('#coutEtat span')].map(x => x.textContent)) && /\\(2\\)/.test($('coutGo').textContent) && !window.__x`));
  ok(`${T} partie effacée : son résumé disparaît, les autres restent`, await ev("(c => !c.effacee && Object.keys(c).length === " + (Object.keys(C).length - 1) + ")(JSON.parse(localStorage.getItem('rbt-cout')))"));
  ok(`${T} rien ne déborde`, await tient()); await shot("cout");
  if (lang) { const x = await textes(); ok(`${T} aucun texte français dans « What costs you » (${x.slice(0, 4).join(" | ")})`, !x.length); }
  await tap('.coutd[data-k="LeBlanc"] summary'); ok(`${T} toucher un adversaire ouvre ses tours`, await ev("document.querySelector('.coutd[data-k=\"LeBlanc\"]').open") && await tient()); await shot("cout-ouvert");
  await tap(".htrow [data-coutj]:not([aria-pressed=true])"); await waitFor("document.querySelector('.coutd').dataset.pts === '40'"); L = await lit(); ok(`${T} autre version du moteur : à part, jamais mêlée`, L.length === 1 && L[0].n === 1 && L[0].v === sait);
  await ev("COUTJ = null, 0"); await choisir(""); L = await lit(); ok(`${T} « Tout » : ${L[0].pts} points, sans ± ni verdict`, L[0].n === 14 && L[0].pts === [...LB, ...YI, ...DA].flat().reduce((s, x) => s + x[1], 50) && await ev("!document.querySelector('#bilCout .bilv') && !/±/.test($('bilCout').textContent)") && await tient());
  if (lang) return fin();

  // ---------------------------------------------------------------- 3. de vraies parties
  await pose([], {}); await ev("localStorage.removeItem('rbt-rev'), 0"); const ids = [];
  for (const seed of [12, 14, 15]) {
    await ev("showMenu('main')"); await ev("document.querySelector('#menu [data-m=new]').click()"); await waitFor("!!$('bStart')"); await ev(`$('sSeed').value='${seed}'; $('sFirst').value='0'; $('bStart').click()`); await waitFor("!!$('bKeep')"); await ev("$('bKeep').click()");
    for (let i = 0; i < 80; i++) {   // finir ses tours sans rien jouer : de vrais écarts avec l'IA
      await waitFor("!working && V && (V.dec || V.ask)"); if (await ev("V.st.t >= 7 && !!V.dec")) break; const n = await ev("REC.moves.length");
      await ev("(()=>{ if (V.ask) return answer(V.ask.kind === 'mulligan' ? [] : 0); const o = V.dec.options; choose((o.find(x => x.k === 'end') || o.find(x => x.k === 'pass') || o[0]).i); })()"); await waitFor(`REC.moves.length > ${n}`);
    }
    if (seed < 15) await ev("REC.result = { winner: 1, pts: V.st.pts, turn: V.st.t, conceded: true }"); await ev("recSave(true)"); ids.push(await ev("REC.id"));
    await waitFor(`(g => g && (${seed} === 15 || g.result))(JSON.parse(localStorage.getItem('rbt-games') || '{}')[REC.id])`);
  }
  const live = await ev("JSON.stringify([REC.id, V.st.t, V.st.pts, V.st.p[0].hand])");
  // une copie de la première, au tour près ; une copie au score faux : le rejeu ne finit pas pareil
  await ev(`(() => { const a = JSON.parse(localStorage.getItem('rbt-games')), g = a[${JSON.stringify(ids[0])}]; a.copie = { ...g, id: 'copie', names: [g.names[0], 'Copie'] }; a.fausse = { ...g, id: 'fausse', result: { winner: 0, pts: [8, 0], turn: 7 } }; localStorage.setItem('rbt-games', JSON.stringify(a)); BILALL = true; })()`);
  // la somme des « Ce tour te coûte N points » que montre la revue d'une partie
  const revue = async id => { await ev(`(async () => { await fetchGames(); await rvPartie(window.__GAMES.find(g => g.id === ${JSON.stringify(id)})); })()`); await waitFor("!!(RP && !RP.scan && !RP.busy && RP.ft && $('rvScene') && !$('rvRun'))"); const n = await ev("RP.ft.T.reduce((s, t, i) => { flVa(i); const m = /^Ce tour te coûte (\\d+) points/.exec(($('flD').querySelector('.flq b') || {}).textContent || ''); return s + (m ? +m[1] : 0); }, 0)"); await ev("closeModal(); exitReplay()"); await waitFor("!RP && !working"); return n; };
  const R = {}; R[ids[0]] = await revue(ids[0]); await bilan(); L = await lit();
  ok(`${T} une partie analysée à la main : ${L[0] && L[0].pts} points, comme sa revue (${R[ids[0]]}) ; trois restent à voir`, L.length === 1 && L[0].pts === R[ids[0]] && R[ids[0]] > 0 && await ev("/\\(3\\)/.test($('coutGo').textContent)"));
  await tap("#coutGo"); await waitFor("!!$('lotStop') && /Partie 1 sur 3/.test($('lotTxt').textContent) && parseInt($('lotBar').style.width) > 0"); await shot("lot"); await tap("#lotStop"); await waitFor("!working && $('modal').hidden && !!$('coutGo')"); await pg.waitForTimeout(200);
  ok(`${T} « Arrêter » : la partie en route n'est pas comptée`, await ev("/\\(3\\)/.test($('coutGo').textContent)") && (await lit())[0].n === 1);
  await tap("#coutGo"); await waitFor("!!$('lotStop')"); await waitFor("!working && $('modal').hidden && !$('coutGo')"); await pg.waitForTimeout(200); L = await lit();
  ok(`${T} toutes vues : ${L.map(x => x.k + " " + x.pts).join(", ")} ; celle qui ne se rejoue pas pareil est dite, pas comptée`, L[0].n === 3 && await ev("/ne finit pas comme la partie : 1\\./.test($('coutEtat').textContent)") && await tient());
  ok(`${T} la partie en cours n'a pas bougé`, await ev("JSON.stringify([REC.id, V.st.t, V.st.pts, V.st.p[0].hand])") === live && await ev("!RP"));
  await shot("reel"); for (const id of [ids[1], "copie"]) R[id] = await revue(id);
  const somme = Object.values(R).reduce((s, x) => s + x, 0); ok(`${T} total = somme des trois revues (${Object.values(R).join(" + ")} = ${somme})`, L[0].pts === somme);
  // 13 analyses : la plus ancienne des complètes est effacée, pas son résumé ; ni au rechargement
  await ev(`(() => { const a = JSON.parse(localStorage.getItem('rbt-rev')); delete a.copie; for (let i = 0; i < 12; i++) a['x' + i] = { v: 6, at: '2099-01-01T00:00:0' + (i % 10), vu: [], d: {}, tt: {} }; localStorage.setItem('rbt-rev', JSON.stringify(a)); })()`); await revue("copie");
  ok(`${T} au-delà de 12 analyses : plus aucune des trois n'est gardée en entier`, await ev("(a => a.length === 12 && a.every(k => k[0] === 'x'))(Object.keys(JSON.parse(localStorage.getItem('rbt-rev'))))"));
  await pg.reload(); await pret(); await ev("BILALL = true, 0"); await bilan(); L = await lit(); ok(`${T} après rechargement, sans aucune des trois analyses : toujours ${somme} points sur 3 parties`, L[0].n === 3 && L[0].pts === somme && !await ev("!!$('coutGo')"));
  // stockage plein : dit, rien de compté à tort
  await ev("(() => { const a = JSON.parse(localStorage.getItem('rbt-cout')); delete a.copie; localStorage.setItem('rbt-cout', JSON.stringify(a)); window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'rbt-cout') throw new Error('plein'); return window.__set.call(this, k, v); }; })()"); await bilan();
  await tap("#coutGo"); await waitFor("!!$('lotStop')"); await waitFor("!working && $('modal').hidden && !!$('coutGo')"); await pg.waitForTimeout(200);
  ok(`${T} stockage plein : dit, et la partie reste à voir`, await ev("/^Stockage plein : analyse arrêtée/.test($('aiLine').textContent) && /\\(1\\)/.test($('coutGo').textContent)") && (await lit())[0].n === 2);
  await ev("Storage.prototype.setItem = window.__set, 0");
  return fin();
  async function fin() { ok(`${T} aucune erreur JS (${errs.join(" | ")})`, !errs.length); await ctx.close(); }
}
await Promise.all([run(1440, 900, false), run(360, 740, true), run(1000, 800, false, "en")]);
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout est OK");
process.exit(fails ? 1 : 0);
