import { existsSync } from "node:fs";
import { ouvrePlus } from "./robot_plus.mjs";
// Robot de la revue de partie (revue.js, histoire.js, 2026-12-28 : tours entiers et enchaînements) :
// 1. une vraie partie jouée par vrais coups, finie par une concession ; « Analyser » depuis « Mes parties » ;
// 2. « Arrêter » garde ce qui est fait, « Finir l'analyse » reprend sans refaire ;
// 3. l'histoire relue dans le journal du moteur : points par phase, tours couverts une fois, battlefields tenus ; écarts signalés nets et tenus ;
// 4. un tour signalé s'ouvre sur le plateau : les deux suites, les flèches numérotées, le « où ça mène » relu dans les chiffres ; rejugé ;
// 5. rechargement sans recalcul ; revue abîmée ignorée ; partie en cours rendue ; partie d'un ancien moteur : l'arrêt du rejeu est dit.
// Joué deux fois : ordinateur 1400×900 et téléphone 393×851 (toucher simulé).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_revue.mjs <dossier des captures> [port]
import { readFileSync } from "node:fs";
const ANCIENNE = [JSON.parse(readFileSync(new URL("games/games/mvs7kory-6407823.json", import.meta.url), "utf8"))].flat()[0];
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
  await jouer(12, 9);
  // finie comme après une concession : « Analyser » n'est proposé que pour une partie finie
  await ev("REC.result = { winner: 1, pts: V.st.pts, turn: V.st.t, conceded: true }; recSave(true)"); const G = JSON.stringify(await ev("REC.id"));
  await waitFor(`!!JSON.parse(localStorage.getItem('rbt-games') || '{}')[${G}].result`);
  await jouer(13, 2); await ev("recSave(true)");
  await waitFor("!!JSON.parse(localStorage.getItem('rbt-games') || '{}')[REC.id]");   // enregistrée après un aller-retour avec le moteur ; la liste n'est lue qu'à son ouverture
  const live = await ev("JSON.stringify([REC.id, V.st.t, V.st.pts, V.st.p[0].hand])");
  await ev("showMenu('games')"); await waitFor("document.querySelectorAll('.gligne').length === 2");
  ok(`${T} « Analyser » : partie finie seulement`, await ev(`[...new Set([...document.querySelectorAll('[data-rv]')].map(x => x.dataset.rv))].join() === ${G}`));

  // ---------------------------------------------------------------- arrêter, reprendre
  const pret2 = "!!(RP && !RP.scan && !RP.busy && RP.ft && $('rvPlot') && $('mClose'))";
  await tap(mobile ? ".ganal2" : ".ganal"); await waitFor("!!(RP && RP.scan && Object.keys(RP.rt).length >= 1 && $('rvStop'))");
  ok(`${T} pendant l'analyse : avancement, courbe déjà tracée, fenêtre non fermable`, await ev("/Étape \\d+ sur \\d+/.test($('rvTxt').textContent) && !!document.querySelector('#rvPlot svg') && !$('mClose')"));
  await ev("window.__b = $('rvStop'), 0"); await tap("#rvStop"); await waitFor(pret2);
  const d1 = await ev("({ vu: RP.rvvu.size, n: rvTaches(RP).length, un: JSON.stringify(Object.values(RP.rt)[0]) })");
  ok(`${T} « Arrêter » garde ce qui est fait (${d1.vu} sur ${d1.n})`, d1.vu >= 1 && d1.vu < d1.n && await ev("/Finir l'analyse/.test($('rvRun').textContent)"));
  const t0 = Date.now(); await tap("#rvRun"); await waitFor(`${pret2} && !$('rvRun') && !!$('rvPhases')`, 200000);
  ok(`${T} « Finir l'analyse » va au bout (${((Date.now() - t0) / 1000).toFixed(0)} s) sans refaire le début`, await ev("JSON.stringify(Object.values(RP.rt)[0])") === d1.un);

  // ---------------------------------------------------------------- l'histoire, relue dans le journal et les images du moteur
  const h = await ev(`(()=>{ const F = RP.ft, P = rvPhases(), S = rvSuiteP(), tous = P.flatMap(p => p.tours.map(t => t.t)), J = RP.r.log.filter(l => LOG_PT.test(l[1])).length, pese = F.T.filter(t => rvJugTour(t) && rvPese(rvJugTour(t)));
    return { n: P.length, tous: tous.join(), T: F.T.map(t => t.t).join(), pts: P.reduce((s, p) => s.map((x, i) => x + p.pts[i]), [0, 0]).join(), fin: RP.r.end.pts.join(), J, long: Math.max(...P.map(p => p.X.length)),
      suite: P.every((p, i) => !i || p.de === P[i - 1].a), somme: P.every(p => Math.abs(p.a - p.de - p.choix - p.reste) < 1e-9),
      nets: pese.every(t => { const r = rvJugTour(t); return -r.d[0] >= RV_CLE && -r.d[0] >= 2 * r.d[1] && r.dl[0] < 0 && -r.dl[0] >= 2 * r.dl[1] && r.n === RV_NT; }), pese: pese.map(t => t.t), cartes: document.querySelectorAll('.rvl.cher').length,
      lignes: document.querySelectorAll('.rvl').length, tours: F.T.length, ph: document.querySelectorAll('.rvph').length, nan: /NaN|undefined|\bnull\b/.test($('mbox').innerHTML), S: S.length } })()`);
  ok(`${T} l'histoire : ${h.n} phase(s), chaque tour une seule fois, 3 de tes tours au plus par phase`, h.n >= 1 && h.tous === h.T && h.long <= 3 && h.ph === h.n && h.lignes === h.tours && h.suite && h.somme && !h.nan);
  ok(`${T} points racontés = score du moteur (${h.pts})`, h.pts === h.fin);
  ok(`${T} tours signalés (${h.pese.join(", ")}) : nets, et tenus trois tours plus loin`, h.pese.length >= 1 && h.nets && h.cartes === h.pese.length);
  const fils = await ev("rvFils().map(f => ({ camp: f.camp, z: f.z, de: f.de, a: f.a, pts: f.pts, vrai: RP.ft.T.filter(t => t.t >= f.de && t.t <= f.a).reduce((s, t) => s + t.pts.filter(p => p[2] === f.z && p[0] === f.camp).length, 0), pris: RP.ft.T.find(t => t.t === f.de).ctrl[f.z] }))");
  ok(`${T} battlefields tenus : ${fils.map(f => `tours ${f.de} à ${f.a}, ${f.pts} points`).join(" ; ") || "aucun de 2 points"}`, fils.every(f => f.pts === f.vrai && f.pris === f.camp));
  ok(`${T} la fenêtre tient à l'écran, courbe comprise`, await noH() && await ev("(()=>{const m=$('mbox').getBoundingClientRect(),s=document.querySelector('#rvPlot svg').getBoundingClientRect();return m.left>=0&&m.right<=innerWidth+1&&s.right<=m.right+1&&$('mbox').scrollWidth<=$('mbox').clientWidth+1})()"));
  if (!mobile) {
    const r = await pg.locator("#rvPlot").boundingBox(), X = await ev("RP.rvg.X(2)"); await pg.mouse.move(r.x + X, r.y + 100); await pg.waitForTimeout(60);
    ok(`${T} survol : bulle du tour sous la souris`, await ev("!$('rvTip').hidden && $('rvTip').textContent.startsWith('Tour ' + RP.ft.T[2].t)"));
  }
  await shot("partie");
  // ---------------------------------------------------------------- le film : la courbe pilote un mini-plateau, relu dans les images du rejeu
  const uid = sel => ev(`[...document.querySelectorAll('${sel} .vgt:not(.mort)')].map(x => +x.dataset.u).sort((a, b) => a - b).join()`);
  const vrai = i => ev(`(async () => { const st = (await J(T.replay_frame(RP.ft.T[${i}].k1))).v.st; return [...st.p.flatMap(p => p.base), ...st.bfs.flatMap(b => b.u)].map(u => u.u).sort((a, b) => a - b).join() + '|' + st.pts.join() })()`);
  const film = async i => { await pg.waitForTimeout(620); return await uid("#flP") + "|" + await ev("[...document.querySelectorAll('#flP .vgs')].reverse().map(x => x.textContent).join()") === await vrai(i) && await ev(`$('flT').textContent.startsWith('Tour ' + RP.ft.T[${i}].t)`); };
  ok(`${T} le film s'ouvre sur le premier tour coûteux`, await ev("(t => rvPese(rvJugTour(t)) && RP.fl.i === RP.ft.T.findIndex(x => rvJugTour(x) && rvPese(rvJugTour(x))))(RP.ft.T[RP.fl.i])"));
  let tous = true; for (let i = 0; i < h.tours; i++) { await ev(`flVa(${i})`); tous = await film(i) && tous; }
  ok(`${T} les ${h.tours} mini-plateaux montrent les unités et le score du moteur`, tous);
  const act = await ev("RP.ft.T.map((t, i) => { const q = rvJugTour(t); if (!q) return null; flVa(i); const x = document.querySelector('#flD .flia'); return !!x && x.textContent.includes('niveau ' + LVL_MAX) && (!q.ia || q.ia.s.every(s => x.textContent.includes(rvFin(s)))); }).filter(x => x !== null)");
  ok(`${T} les actions de l'IA la plus haute sont écrites à chacun de tes tours (${act.length})`, act.length === h.S && act.every(Boolean));
  const col = async i => { const r = await pg.locator("#rvPlot").boundingBox(), x = r.x + await ev(`RP.rvg.X(${i})`), y = r.y + 60; if (mobile) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y); };
  await ev("$('rvPlot').scrollIntoView({ block: 'center' })"); await col(3); await pg.waitForTimeout(100); ok(`${T} toucher la courbe choisit le tour`, await ev("RP.fl.i === 3"));
  await tap('#rvScene [data-fl="1"]'); ok(`${T} ▶ passe au tour suivant`, await ev("RP.fl.i === 4"));
  if (!mobile) {   // bouton survolé : texte sombre sur fond clair, ou l'inverse (il était devenu gris sur gris)
    const lum = `(sel => { const c = getComputedStyle(document.querySelector(sel)), l = x => { const [r, g, b, a = 1] = x.match(/[\\d.]+/g).map(Number); return (.2126 * r + .7152 * g + .0722 * b) * a + 34 * (1 - a); }; return Math.abs(l(c.color) - l(c.backgroundColor)); })`;
    for (const s of ["#flPlay", '#rvScene [data-fl="1"]', ".flv"]) { await pg.hover(s); await pg.waitForTimeout(250); const d = await ev(`${lum}(${JSON.stringify(s)})`); ok(`${T} ${s} survolé : lisible (écart de clarté ${Math.round(d)})`, d > 90); }
  }
  if (!mobile) { await pg.keyboard.press("ArrowLeft"); await pg.waitForTimeout(60); ok(`${T} flèche gauche du clavier : tour précédent`, await ev("RP.fl.i === 3")); }
  await ev(`flVa(${h.tours - 3})`); await tap("#flPlay"); await waitFor(`RP.flt === null && RP.fl.i === ${h.tours - 1}`, 9000); ok(`${T} « Lecture » avance seule et s'arrête à la fin`, await ev("$('flPlay').textContent === 'Lecture'"));
  await ev("flVa(RP.ft.T.findIndex(x => rvJugTour(x) && rvPese(rvJugTour(x))))"); await tap("#flEt"); await waitFor("RP.flt === null && RP.fl.e === 3", 12000); await pg.waitForTimeout(650);
  const si = await ev(`(()=>{ const q = rvJugTour(RP.ft.T.find(t => t.j === RP.fl.si)), lu = i => [...document.querySelectorAll('#flP' + i + ' .vgs')].reverse().map(x => +x.textContent), a = lu(0), b = lu(1), m = q.dt[3][0][0] - q.dt[3][1][0], v = a[0] - a[1] - b[0] + b[1];
    return { a, b, vrai: [q.me, q.ia].map(c => c.film[3].pts).join('|') === [a, b].join('|'), sens: Math.abs(m) < .5 || v * m >= 0, m, v, puces: document.querySelectorAll('.flx').length, suite: [q.me, q.ia].every(c => c.film[0].coups.length && c.film[0].coups[0] === c.s[0]) } })()`);
  ok(`${T} « Et si ? » : deux plateaux jusqu'à trois tours plus loin (${si.a.join("-")} contre ${si.b.join("-")}), dans le sens de la moyenne (${si.v} montré, ${si.m.toFixed(1)} en moyenne)`, si.vrai && si.sens && si.suite && si.puces >= 1);
  ok(`${T} rien ne déborde dans la scène`, await noH() && await ev("$('mbox').scrollWidth <= $('mbox').clientWidth + 1")); await shot("et-si");
  const fond = await ev(`(()=>{ const F = $('rvFond'), t = F.textContent, der = RP.ft.T.filter(x => !x.qui), k = new Map(); der.forEach(x => x.main.forEach(([u]) => k.set(u, (k.get(u) || 0) + 1))); return { n: F.querySelectorAll('.flg').length, nan: /NaN|undefined|null|Infinity/.test(F.innerHTML), att: [...k.values()].filter(x => x >= 3).length, lig: F.querySelectorAll('.flmr').length, runes: der.reduce((s, x) => s + x.pretes, 0), t } })()`);
  ok(`${T} en profondeur : ${fond.n} images, ${fond.lig} carte(s) qui attendent, ${fond.runes} runes laissées`, fond.n >= 2 && !fond.nan && fond.lig === Math.min(6, fond.att) && fond.t.includes(`Tu en laisses ${fond.runes} en tout`));
  // ---------------------------------------------------------------- jouer autour : probabilités et runes recalculées ici, à partir de l'image du rejeu
  await ev("flVa(0)");
  const aut = await ev(`(async () => { const T0 = RP.ft.T, o = { tours: 0, cartes: 0, faux: [], sur: 0 };
    for (let i = 0; i < T0.length; i++) { const t = T0[i], q = rvJugTour(t); if (!q) continue; o.tours++; const st = (await J(T.replay_frame(t.coups[0][0]))).v.st, adv = st.p[1], main = Array.isArray(adv.hand) ? adv.hand.length : adv.hand; flVa(i);
      const el = document.querySelector('#flA .fla'); if (!el) { o.faux.push('pas de bloc t' + t.t); continue; } if (/NaN|undefined|null|Infinity/.test(el.innerHTML)) o.faux.push('NaN t' + t.t);
      if (q.adv.main !== main) o.faux.push('main ' + q.adv.main + ' ' + main); if (t.adv !== adv.runes.filter(r => !r.endsWith('x')).length) o.faux.push('runes t' + t.t);
      if (el.querySelectorAll('.flab.sur').length) o.sur++;
      for (const a of [q.me.au, q.ia && q.ia.au, ...q.autres.map(x => x[2])]) if (a) { if (!(a.passe >= 0 && a.passe <= 1 && a.e <= a.p + .002)) o.faux.push('passe t' + t.t);
        for (const [n, p, r, tot, b, , quand] of a.c) { o.cartes++; let sans = 1; const h = main + (quand ? 1 : 0), N = q.adv.reste; for (let k = 0; k < h; k++) sans *= Math.max(0, N - r - k) / (N - k); if (!q.adv.vues && Math.abs(1 - sans - p) > .002) o.faux.push(n + ' ' + p + ' ' + (1 - sans)); if (r > tot || b < .0395) o.faux.push(n + ' copies'); } } }
    return o })()`);
  ok(`${T} jouer autour : ${aut.tours} tours, ${aut.cartes} cartes, probabilités exactes, main et runes du rejeu ${aut.faux.slice(0, 3).join(" ; ")}`, aut.tours > 0 && aut.tours === await ev("rvSuiteP().length") && aut.cartes > 0 && !aut.faux.length);
  ok(`${T} jouer autour ne déborde pas`, await noH() && await ev("$('mbox').scrollWidth <= $('mbox').clientWidth + 1 && [...document.querySelectorAll('.fla *')].every(x => x.getBoundingClientRect().right <= $('mbox').getBoundingClientRect().right)")); await shot("autour");
  await ev("$('rvRecit').open = true, 0"); await ev("document.querySelectorAll('.rvph').forEach(d => { d.open = true; }), 0"); await ev("document.querySelector('.rvl.cher').scrollIntoView({ block: 'center' })"); await pg.waitForTimeout(150); await shot("enchainement"); ok(`${T} phases ouvertes : rien ne déborde`, await noH() && await ev("$('mbox').scrollWidth <= $('mbox').clientWidth + 1"));
  // l'en-tête d'une phase se lit sur sa grille : numéro, titre à côté ; les chances à droite (ordinateur) ou sous le titre (téléphone)
  ok(`${T} en-tête des phases : numéro, titre et chances alignés`, await ev(`[...document.querySelectorAll('.rvph > summary')].every(s => { const [n, t, d] = ['.rvno', '.rvpt1', '.rvpd'].map(c => s.querySelector(c).getBoundingClientRect()), h = s.getBoundingClientRect(); return t.left - n.right < 30 && n.top < t.bottom && n.bottom > t.top && (${mobile} ? Math.abs(d.left - t.left) < 2 && d.top >= t.bottom : d.left >= t.right && h.right - d.right < 20 && d.top < t.bottom); })`));

  // ---------------------------------------------------------------- un tour sur le plateau
  await tap(".rvl.cher .rvkey"); await waitFor("!!(RP && $('modal').hidden && RP.shown === RP.k && $('rvTour'))");
  if (mobile) { await pg.waitForTimeout(150); ok(`${T} panneau ouvert : pas de flèche par-dessus`, await ev("!document.querySelector('#arrowsG .rva')")); await shot("tour"); await tap("#rpFold"); }
  await pg.waitForTimeout(300);
  const dec = await ev(`(()=>{ const t = rvTourDe(RP.k), r = rvJugTour(t), o = RP.f.v.dec.options; return { t: t.t, deb: t.coups[0][0] === RP.k, moi: r.me.s, joue: RP.r.mine.find(x => x[0] === RP.k)[1], un: o[t.coups[0][1]].label, ia: r.ia.s, vuM: [...document.querySelectorAll('#rvTour .rvsu.me li')].length, vuI: [...document.querySelectorAll('#rvTour .rvsu.ia li')].length,
    vrai: r.ia.pas.filter(p => p.k !== 'end' && p.k !== 'pass').length, fi: document.querySelectorAll('#arrowsG .rva.ia').length, no: [...document.querySelectorAll('#arrowsG .rvano.ia text')].map(x => x.textContent) } })()`);
  ok(`${T} tour ${dec.t} : ta suite est celle de la partie (${dec.moi.join(" → ")})`, dec.deb && dec.joue.endsWith(dec.un) && dec.vuM === dec.moi.length && dec.vuI === dec.ia.length);
  ok(`${T} flèches de l'IA (${dec.fi}), numérotées dans l'ordre (${[...new Set(dec.no)].join()})`, dec.fi >= 1 && [...new Set(dec.no)].every((x, i) => +x === i + 1) && dec.vrai >= 1);
  if (mobile) { await shot("plateau"); await tap("#rpFold"); }
  const pq = await ev(`(()=>{ const r = rvJugTour(rvTourDe(RP.k)), D = rvDiffs(r); return { t: rvPhrases(r), ok: D.length > 0 && D.every(([c, camp, m, bon, st]) => { const x = r.dt[st][c * 2 + camp]; return x[0] === m && Math.abs(m) >= 2 * x[1] && bon === (camp ? m < 0 : m > 0); }), quand: rvQuand(r), vu: document.querySelector('#rvTour .rvp').textContent, tr: document.querySelectorAll('#rvTour .rvtj svg').length } })()`);
  ok(`${T} où ça mène (${pq.quand}) : « ${pq.t.join(" ")} »`, pq.ok && pq.t.every(x => pq.vu.includes(x)) && pq.tr === 3);
  const re = await ev("(async()=>{ const t = rvTourDe(RP.k), r = rvJugTour(t), q = await J(T.replay_turn(t.coups[0][0], t.coups, 24, 777)); return [r.d, q.moi.d.p] })()");
  ok(`${T} tour rejugé sur d'autres tirages : ${re.map(x => (x[0] * 100).toFixed(1) + " ± " + (x[1] * 100).toFixed(1)).join(" puis ")} points, même sens`, re[1][0] < 0 && -re[1][0] >= 2 * re[1][1]);
  ok(`${T} rien ne déborde`, await noH()); if (!mobile) await shot("tour");
  await tap("#rpAn"); await waitFor("!!(RP && !RP.busy && $('rvPanel'))"); ok(`${T} « Analyser ce coup seul » s'ajoute sous le tour`, await ev("!!$('rvTour') && $('rpVerdict').textContent.length > 20"));
  await tap("#rvVue"); await waitFor("!!$('rvPhases')"); await tap("#mClose"); await waitFor("$('modal').hidden && !!RP");

  // ---------------------------------------------------------------- rechargement, revue abîmée, ancien moteur, sortie
  await tap("#rpQuit"); await waitFor("!RP && !$('menu').hidden && MENUV === 'games' && !!document.querySelector('.gligne')");   // la partie en cours revient après un aller-retour avec le moteur
  ok(`${T} quitter rend la partie en cours telle quelle`, await ev("JSON.stringify([REC.id, V.st.t, V.st.pts, V.st.p[0].hand])") === live && await ev("!document.body.classList.contains('revue')"));
  const lit = `(() => { const a = JSON.parse(localStorage.getItem('rbt-rev'))[${G}]; return JSON.stringify([a.tt, a.d]); })()`, avant = await ev(lit);
  await pg.reload(); await pret(); await ev("showMenu('games')"); await waitFor("!!document.querySelector('[data-rv]')"); await tap(mobile ? ".ganal2" : ".ganal"); await waitFor("!!$('rvPhases')");
  ok(`${T} après rechargement : l'histoire est là, sans recalcul`, await ev("!RP.scan && !$('rvRun') && JSON.stringify([RP.rt, RP.rv])") === avant);
  await tap("#mClose"); await tap("#rpQuit"); await waitFor("!RP && !$('menu').hidden");
  await ev(`(()=>{ const a = JSON.parse(localStorage.getItem('rbt-rev')), d = a[${G}].tt, k = Object.keys(d); d[k[0]].me.p = ['<img src=x onerror=window.__x=1>', 0]; d[k[1]].me.s = ['<img src=x onerror=window.__x=1>']; localStorage.setItem('rbt-rev', JSON.stringify(a)); })()`);
  await ev(`startReplay(window.__GAMES.find(g => g.id === ${G}))`); await waitFor("!!(RP && RP.shown === RP.k && RP.ft)"); const n2 = await ev("Object.keys(RP.rt).length");
  await ev("rpGo(RP.ft.T.find(t => rvJugTour(t)).coups[0][0])"); await waitFor("RP.shown === RP.k && !!$('rvTour')"); await ev("rvOpen()"); await waitFor("!!$('rvPlot')");
  ok(`${T} revue abîmée : tour illisible ignoré (${n2} sur ${h.S}), texte jamais lu comme du HTML`, n2 === h.S - 1 && await ev("!window.__x && !!$('rvRun')"));
  await tap("#mClose"); await tap("#rpQuit"); await waitFor("!RP && !$('menu').hidden");
  await pg.evaluate(async g => { await startReplay({ ...g, id: "vieille" }); await rvOpen(); }, ANCIENNE);
  ok(`${T} partie d'un ancien moteur : l'arrêt du rejeu est dit`, await ev("/Le moteur a changé depuis cette partie : le rejeu s'arrête au tour \\d+ sur 18/.test($('mbox').textContent)")); await tap("#mClose"); await tap("#rpQuit"); await waitFor("!RP");
  ok(`${T} aucune erreur JS (${errs.join(" | ")})`, !errs.length);
  await ctx.close();
}
await Promise.all([run(1400, 900, false), run(393, 851, true)]);
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout est OK");
process.exit(fails ? 1 : 0);
