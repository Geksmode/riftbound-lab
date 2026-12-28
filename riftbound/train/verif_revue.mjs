import { existsSync } from "node:fs";
import { ouvrePlus } from "./robot_plus.mjs";
// Robot de la revue de partie (revue.js, 2026-12-28) :
// 1. une vraie partie courte jouée par vrais coups, finie par une concession ; « Analyser » depuis « Mes parties » ;
// 2. « Arrêter » garde ce qui est fait, « Finir l'analyse » reprend sans refaire ; courbe, bulle au survol, moments clés ;
// 3. un moment clé ouvre la décision : flèches sur les bonnes cartes, chances, « pourquoi » relu dans les chiffres du moteur ;
// 4. rechargement : tout est encore là sans recalcul ; revue abîmée ignorée ; la partie en cours est rendue telle quelle.
// Joué deux fois : ordinateur 1400×900 et téléphone 393×851 (toucher simulé).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_revue.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
let fails = 0;
const ok = (n, v) => { console.log((v ? "OK   " : "ÉCHEC") + " " + n); if (!v) fails++; };

async function run(W, H, mobile) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mobile, hasTouch: mobile });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(String(e))); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s), T = `${W} px :`;
  const waitFor = async (s, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(50); } throw new Error("attente : " + s); };
  const tap = async sel => { await ouvrePlus(pg, sel, mobile); const l = pg.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await pg.waitForTimeout(60); const r = await l.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (mobile) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y); };
  const shot = n => pg.screenshot({ path: `${OUT}/revue-${n}-${W}.png` });
  const noH = () => ev("document.documentElement.scrollWidth <= innerWidth + 1");
  const pret = () => waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()");
  const jouer = async (seed, tours) => {
    await ev("showMenu('main')"); await tap("#menu [data-m=new]"); await waitFor("!!$('bStart')"); await ev(`$('sSeed').value='${seed}'; $('sFirst').value='0'`); await tap("#bStart"); await waitFor("!!$('bKeep')"); await tap("#bKeep");
    for (let i = 0; i < 80; i++) {   // finir ses tours sans rien jouer : de vrais écarts avec l'IA
      await waitFor("!working && V && (V.dec || V.ask)"); if (await ev(`V.st.t >= ${tours} && !!V.dec`)) break;
      const n = await ev("REC.moves.length");
      await ev("(()=>{ if (V.ask) return answer(V.ask.kind === 'mulligan' ? [] : 0); const o = V.dec.options; choose((o.find(x => x.k === 'end') || o.find(x => x.k === 'pass') || o[0]).i); })()");
      await waitFor(`REC.moves.length > ${n}`);
    }
  };
  await pg.goto(`http://localhost:${PORT}/train.html`); await pret();
  await jouer(12, 7);
  // finie comme après une concession : « Analyser » n'est proposé que pour une partie finie
  await ev("REC.result = { winner: 1, pts: V.st.pts, turn: V.st.t, conceded: true }; recSave(true)"); const G = JSON.stringify(await ev("REC.id"));
  await waitFor(`!!JSON.parse(localStorage.getItem('rbt-games') || '{}')[${G}].result`);
  await jouer(13, 2); await ev("recSave(true)");
  await waitFor("!!JSON.parse(localStorage.getItem('rbt-games') || '{}')[REC.id]");   // enregistrée après un aller-retour avec le moteur ; la liste n'est lue qu'à son ouverture
  const live = await ev("JSON.stringify([REC.id, V.st.t, V.st.pts, V.st.p[0].hand])");
  await ev("showMenu('games')"); await waitFor("document.querySelectorAll('.gligne').length === 2");
  ok(`${T} « Analyser » : partie finie seulement`, await ev(`[...new Set([...document.querySelectorAll('[data-rv]')].map(x => x.dataset.rv))].join() === ${G}`));

  // ---------------------------------------------------------------- arrêter, reprendre
  await tap(mobile ? ".ganal2" : ".ganal"); await waitFor("!!(RP && RP.scan && RP.rvvu.size >= 2 && $('rvStop'))");
  ok(`${T} pendant l'analyse : avancement, courbe déjà tracée, fenêtre non fermable`, await ev("/Ta décision \\d+ sur \\d+/.test($('rvTxt').textContent) && !!document.querySelector('#rvPlot svg') && !$('mClose')"));
  ok(`${T} « Arrêter » reste le même bouton d'une décision à l'autre (un clic à cheval n'est pas perdu)`, await ev("(async()=>{ const b = $('rvStop'), n = RP.rvvu.size; while (RP.scan && RP.rvvu.size === n) await new Promise(r => setTimeout(r, 20)); return !!RP.scan && b === $('rvStop') && b.isConnected })()"));
  await tap("#rvStop"); await waitFor("!!(RP && !RP.scan && !RP.busy && $('rvRun'))");
  const d1 = await ev("({ vu: RP.rvvu.size, n: RP.r.mine.filter(rvActe).length, un: JSON.stringify(rvPtsList()[0]) })");
  ok(`${T} « Arrêter » garde ce qui est fait (${d1.vu} sur ${d1.n})`, d1.vu >= 2 && d1.vu < d1.n && await ev("/Finir l'analyse/.test($('rvRun').textContent)"));
  const t0 = Date.now(); await tap("#rvRun"); await waitFor("!!(RP && !RP.scan && !RP.busy && RP.rvvu.size === RP.r.mine.filter(rvActe).length && !$('rvRun'))", 200000);
  ok(`${T} « Finir l'analyse » va au bout (${((Date.now() - t0) / 1000).toFixed(0)} s) sans refaire le début`, await ev("JSON.stringify(rvPtsList()[0])") === d1.un);

  // ---------------------------------------------------------------- vue de la partie
  const vue = await ev(`(()=>{ const L = rvPtsList(), C = rvCles(L); return { n: L.length, c: C.length, bon: C.every(x => -x.r.d[0] >= RV_CLE && -x.r.d[0] >= 2 * x.r.d[1] && x.r.n === RV_N2), cartes: document.querySelectorAll('.rvkey').length,
    p: document.querySelectorAll('#rvPlot .pi').length, li: document.querySelector('#rvPlot .li').getAttribute('d').split('L').length, tab: document.querySelectorAll('.rvtab tbody tr').length, nan: /NaN|undefined|null/.test($('mbox').innerHTML) } })()`);
  ok(`${T} vue de la partie : ${vue.n} décisions sur la courbe, ${vue.c} moment(s) clé(s), tous nets sur tirages neufs`, vue.n >= 3 && vue.c >= 1 && vue.bon && vue.cartes === vue.c && vue.p === vue.c && vue.li >= vue.n && vue.tab === vue.n && !vue.nan);
  ok(`${T} la fenêtre tient à l'écran, courbe comprise`, await noH() && await ev("(()=>{const m=$('mbox').getBoundingClientRect(),s=document.querySelector('#rvPlot svg').getBoundingClientRect();return m.left>=0&&m.right<=innerWidth+1&&s.right<=m.right+1&&$('mbox').scrollWidth<=$('mbox').clientWidth+1})()"));
  if (!mobile) {
    const r = await pg.locator("#rvPlot").boundingBox(), X = await ev("RP.rvg.X(RP.rvg.L[1].k)"); await pg.mouse.move(r.x + X, r.y + 100); await pg.waitForTimeout(60);
    ok(`${T} survol de la courbe : bulle de la décision sous la souris`, await ev("!$('rvTip').hidden && $('rvTip').textContent.includes(rvPc(RP.rvg.L[1].r.me.p[0])) && $('rvTip').textContent.includes(cap(RP.rvg.L[1].r.me.l))"));
  }
  await shot("partie");

  // ---------------------------------------------------------------- vue de la décision
  const cle = await ev("rvCles(rvPtsList()).map(x => x.k)");
  await tap(".rvkey"); await waitFor(`!!(RP && $('modal').hidden && RP.shown === ${cle[0]} && $('rvPanel'))`);
  if (mobile) { await pg.waitForTimeout(150); ok(`${T} panneau ouvert : pas de flèche par-dessus`, await ev("!document.querySelector('#arrowsG .rva')")); await shot("decision"); await tap("#rpFold"); }
  await pg.waitForTimeout(300);
  const dec = await ev(`(()=>{ const r = rvRec(RP.k), o = RP.f.v.dec.options, but = i => { const x = o[i]; return x.k === 'end' || x.k === 'pass' ? 0 : 1; };
    return { v: rvV(r), me: but(r.me.i), ia: but(r.ia.i), fm: document.querySelectorAll('#arrowsG .rva.me').length, fi: document.querySelectorAll('#arrowsG .rva.ia').length,
      labIA: o[r.ia.i].label, l: r.ia.l, joue: RP.r.mine.find(x => x[0] === RP.k)[1], labMoi: o[r.me.i].label } })()`);
  ok(`${T} décision : coups relus dans la position (« ${dec.labMoi} » / « ${dec.labIA} »)`, dec.v === "gap" && dec.joue.endsWith(dec.labMoi) && (dec.l.startsWith(dec.labIA) || /finir le tour|passer/.test(dec.l)));
  ok(`${T} flèches : aucune pour « finir le tour » ou « passer », au moins une pour un vrai coup (toi ${dec.fm}, IA ${dec.fi})`, !!dec.fm === !!dec.me && !!dec.fi === !!dec.ia);
  if (mobile) { await shot("plateau"); await tap("#rpFold"); }
  // le « pourquoi » est relu dans les chiffres du jugement ; mêmes tirages, mêmes chiffres quand on redemande au moteur
  const pq = await ev(`(()=>{ const r = rvRec(RP.k), D = rvDiffs(r); return { t: rvPhrases(r), ok: D.every(([c, camp, m, bon, st]) => { const x = (st ? r.dq : r.df)[c * 2 + camp]; return x[0] === m && Math.abs(m) >= 2 * x[1] && bon === (camp ? m < 0 : m > 0); }), vu: document.querySelectorAll('.rvp p').length, barres: [...document.querySelectorAll('.rvb strong')].map(x => x.textContent).join() === [r.me, r.ia].map(c => rvPc(c.p[0])).join() } })()`);
  ok(`${T} pourquoi : « ${pq.t.join(" ")} »`, pq.ok && pq.vu === pq.t.length && pq.vu > 0 && pq.barres);
  const re = await ev("(async()=>{ const r = rvRec(RP.k), q = await J(T.replay_judge(RP.k, [r.ia.i, r.me.i], 24, 777)); return [r.d, q.c[1].d.p] })()"), z = Math.abs(re[0][0] - re[1][0]) / Math.hypot(re[0][1], re[1][1], .005);
  ok(`${T} rejugé sur 24 autres tirages : ${re.map(x => (x[0] * 100).toFixed(1) + " ± " + (x[1] * 100).toFixed(1)).join(" puis ")} points, même sens`, re[1][0] < 0 && z < 5);
  ok(`${T} rien ne déborde`, await noH()); if (!mobile) await shot("decision");
  await tap("#rvVue"); await waitFor("!!$('rvPlot')"); await tap("#mClose"); await waitFor("$('modal').hidden && !!RP");

  // ---------------------------------------------------------------- rechargement, revue abîmée, sortie
  await tap("#rpQuit"); await waitFor("!RP && !$('menu').hidden && MENUV === 'games' && !!document.querySelector('.gligne')");   // la partie en cours revient après un aller-retour avec le moteur
  const rendu = await ev("JSON.stringify([REC.id, V.st.t, V.st.pts, V.st.p[0].hand])");
  ok(`${T} quitter rend la partie en cours telle quelle`, rendu === live && await ev("!document.body.classList.contains('revue')"));
  const avant = await ev(`JSON.stringify(JSON.parse(localStorage.getItem('rbt-rev'))[${G}].d)`);
  await pg.reload(); await pret(); await ev("showMenu('games')"); await waitFor("!!document.querySelector('[data-rv]')"); await tap(mobile ? ".ganal2" : ".ganal"); await waitFor("!!$('rvPlot')");
  ok(`${T} après rechargement : la revue est là, sans recalcul`, await ev("!RP.scan && !$('rvRun') && JSON.stringify(RP.rv)") === avant);
  await tap("#mClose"); await tap("#rpQuit"); await waitFor("!RP && !$('menu').hidden");
  await ev(`(()=>{ const a = JSON.parse(localStorage.getItem('rbt-rev')), d = a[${G}].d, k = Object.keys(d); d[k[0]].me.l = 5; d[k[1]].me.p = ['<img src=x onerror=window.__x=1>', 0]; d[k[2]].alt = [['<img src=x onerror=window.__x=1>', [0.5, 0]]]; localStorage.setItem('rbt-rev', JSON.stringify(a)); })()`);
  await ev(`startReplay(window.__GAMES.find(g => g.id === ${G}))`); await waitFor("!!(RP && RP.shown === RP.k)"); const n2 = await ev("rvPtsList().length");
  await ev("rpGo(rvPtsList()[0].k)"); await waitFor("RP.shown === RP.k && !!$('rvPanel')");
  ok(`${T} revue abîmée : entrées illisibles ignorées (${n2} sur ${vue.n}), texte jamais lu comme du HTML`, n2 === vue.n - 2 && await ev("!window.__x"));
  ok(`${T} aucune erreur JS (${errs.join(" | ")})`, !errs.length);
  await ctx.close();
}
await Promise.all([run(1400, 900, false), run(393, 851, true)]);
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout est OK");
process.exit(fails ? 1 : 0);
