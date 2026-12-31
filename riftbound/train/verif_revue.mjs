import { existsSync } from "node:fs";
import { ouvrePlus } from "./robot_plus.mjs";
// Robot de la revue de partie (revue.js, histoire.js, 2026-12-28 : tours entiers et enchaînements) :
// 1. une vraie partie jouée par vrais coups, finie par une concession ; « Analyser » depuis « Mes parties » ;
// 2. « Arrêter » garde ce qui est fait, « Finir l'analyse » reprend sans refaire ;
// 3. l'histoire relue dans le journal du moteur : points par phase, tours couverts une fois, battlefields tenus ; écarts signalés nets et tenus ;
// 4. un tour signalé s'ouvre sur l'écran partagé (duo.js) : ouverture sur le premier coup différent, positions relues à chaque étape, un seul coup
//    fléché par côté, « ce que ça change » recompté dans les faits du moteur et relu dans le film, prudence sous le verdict, coup qui coûte marqué, côté fini figé, réactions, clavier, « Voir le plateau » et « Comparer » ; petits écrans ; anglais ; ancienne revue et revue abîmée ;
//    puis sur le plateau : les deux suites, ton coup fléché, le « où ça mène » relu dans les chiffres ; rejugé ;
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

// L'écran partagé, relu dans le film du jugement (RP.rt) : la page ne doit montrer que ce que le moteur a relevé.
const lireDuo = ev => ev(`(()=>{ const q = rvJugTour(rvTourDe(RP.k)), P = duoPlan(q), i = RP.duo.i, vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight + 1; };
    return { i, n: P.n, sep: P.sep, tit: $('duoE').textContent, w: $('duo').scrollWidth <= $('duo').clientWidth + 1, live: $('duoLu').textContent.length > 20, C: [q.me, q.ia].map((c, y) => { const s = document.querySelectorAll('#duo .duoc > section')[y], f = c.film[0], k = f.pas.findIndex(p => p.k === 'end'), m = k < 0 ? f.pas.length : k;
      const pos = i < m ? f.av[i] : i <= P.n ? (k < 0 ? f : f.av[k]) : c.film[1], uid = p => [...p.bfs.flatMap(b => b.u), ...p.base.flat()].map(u => u[0] + '/' + u[3]).sort().join(), p = i < m ? f.pas[i] : null;
      const fds = pos.bfs.map(b => (b.fd || []).map(f => f[0] + '/' + f[2] + '/' + (f[1] === '?')).sort().join()).join('|'), ici = f.reac.filter(r => (r[0] === i || (!i && r[0] < 0)) && r.length > 3 && i <= m).map(r => r[3]);
      return { m, fdn: pos.bfs.reduce((n, b) => n + (b.fd || []).length, 0), rea: ici.length,
        fd: [...s.querySelectorAll('.duop .vgz')].map(z => [...z.querySelectorAll('.fdc:not(.mort)')].map(x => x.dataset.u + '/' + (x.classList.contains('op') ? 1 : 0) + '/' + !/url\\(/.test(x.style.backgroundImage)).sort().join()).join('|') === fds
          && [...s.querySelectorAll('.duop .rea')].map(x => +x.dataset.u).every(u => ici.includes(u)) && s.querySelectorAll('.duok .fdr .duoi.fdc').length >= ici.length,
        pos: [...s.querySelectorAll('.duop .vgt:not(.mort, .fdc)')].map(x => x.dataset.u + '/' + x.querySelector('b').textContent).sort().join() === uid(pos) && [...s.querySelectorAll('.duop .vgs')].reverse().map(x => x.textContent).join() === pos.pts.join() && s.querySelectorAll('.duop .vgz').length === pos.bfs.length && new Set([...s.querySelectorAll('.duop .vgz')].map(x => x.offsetTop)).size === 1,
        fl: s.querySelectorAll('.duog').length, max: !p ? 0 : p.k === 'move' ? p.us.length : new Set([...(p.t1 || []), ...(p.t2 || [])]).size + 1, cur: [...s.querySelectorAll('[aria-current="step"]')].map(x => x.querySelector('button').textContent), txt: s.querySelector('.duok').textContent, dit: i >= m || s.querySelector('.duok').textContent.includes(cap(f.coups[i])),
        reac: i >= m || f.reac.filter(r => r[0] === i).every(r => s.querySelector('.duok').textContent.includes(r[2])), nb: s.querySelectorAll('.duol button').length, vue: vis(s.querySelector('.duop')) && (i >= m || vis(s.querySelector('.duok p'))) } }) } })()`);
// « Ce que ça change » et la prudence sous le verdict, dans `ou` (#duo ou #rvTour) : au plus trois faits dans le sens du verdict et un contraire, tous
// au-delà de la moitié des tirages ; un fait vrai dans tous les tirages d'un côté et aucun de l'autre se voit aussi dans le film montré.
const lireFaits = (ev, ou) => ev(`(() => { const D = document.querySelector('${ou}'), q = rvJugTour(rvTourDe(RP.k)), n = q.n, en = I18N.lang === 'en', L = [...D.querySelectorAll('.rvcc p')], bon = f => (f[5] > f[6]) === ((f[1] === 'b') === (f[2] === 0)), net = q.ch.filter(f => Math.abs(f[5] - f[6]) * 2 > n), sens = q.d[0] > 0, pour = net.filter(f => bon(f) === sens).length;
    const vus = L.map(p => { const t = p.textContent, f = q.ch.find(f => t.includes(f[1] === 'b' ? (RP.ft.bfs[f[4]] || f[3]) : f[3]) && t.includes(en ? ' ' + f[5] + ' times with your turn, ' + f[6] + ' times with the AI' : ' ' + f[5] + ' fois avec ton tour, ' + f[6] + ' fois avec celui de l')); return f && { f, inv: !!p.querySelector('i') }; });
    const film = (c, f) => { const v = c.film[f[0]]; return f[1] === 'b' ? (v.bfs[f[4]] || {}).c === f[2] : !v.bfs.flatMap(b => b.u).concat(v.base.flat()).some(u => u[1] === f[3] && u[2] === f[2]); };
    return { n: L.length, tous: net.length === q.ch.length, vus: vus.every(x => x && x.inv === (bon(x.f) !== sens)), nb: L.length === Math.min(3, pour) + (net.length > pour ? 1 : 0), sur: vus.every(x => !x || x.f[1] === 'u' && x.f[4] > 1 || Math.abs(x.f[5] - x.f[6]) < n || (film(q.me, x.f) === (x.f[5] === n) && film(q.ia, x.f) === (x.f[6] === n))),
      bas: [...D.querySelectorAll('.rvcc, .rvpr')].every(x => x.getBoundingClientRect().bottom <= innerHeight), prud: D.querySelectorAll('.rvpr').length === 1 && D.querySelector('.rvpr').textContent.includes(q.mx[0] ? ' ' + q.mx[0] + (en ? ' draw' : ' tirage') : (en ? 'none of the ' : 'aucun des ') + n) && /Juste en moyenne ; sur un tour précis, l'erreur peut dépasser 10 points|Right on average; on a given turn, the error can exceed 10 points/.test(D.textContent) === rvPese(q), txt: L.map(p => p.textContent).join(' | ') }; })()`);
// « Le coup qui coûte » : dit et marqué sur sa seule ligne, à gauche ; rien quand le moteur se tait. Rend [dit ?, juste ?].
const lireCout = ev => ev(`(() => { const D = $('duo'), q = rvJugTour(rvTourDe(RP.k)), c = q.co, l = [...D.querySelectorAll('.duol .rvcm')], s = D.querySelector('.rvco'); if (!c) return [0, !l.length && !s && !D.querySelector('.rvcm')];
    const B = [...D.querySelectorAll('section.me .duol button')], k = q.me.film[0].no.indexOf(c.i); return [1, rvPese(q) && -q.d[0] / 2 <= c.d[0] + .001 && c.d[0] >= .04 && c.d[0] >= 2 * c.d[1] && s.textContent.includes(rvFin(c.moi)) && s.textContent.includes(rvFin(c.ia)) && s.textContent.includes(rvNb(c.d[0] * 100) + ' ± ' + rvNb(c.d[1] * 100))
      && s.getBoundingClientRect().bottom <= ($('duo').parentElement === document.body ? 1e9 : innerHeight) && (k < 0 ? !l.length : l.length === 1 && l[0].closest('button') === B[k])]; })()`);
async function ecran(pg, ev, waitFor, tap, noH, T, mobile, W, H) {
  const lu = () => lireDuo(ev);
  await waitFor("duoOn()"); await pg.waitForTimeout(700);
  let x = await lu();
  ok(`${T} écran partagé : ouvert sur le premier coup différent (coup ${x.i + 1})`, x.sep >= 0 && x.i === x.sep && x.tit === `Coup ${x.i + 1}`);
  ok(`${T} écran partagé : plateau caché, ni cliquable ni lu ; coups annoncés`, x.live && await ev(`(${mobile} ? document.querySelector('.shell') : $('board')).inert && getComputedStyle($('board')).visibility === 'hidden' && !document.querySelector('#arrowsG').children.length`));
  ok(`${T} écran partagé : verdict, chances avec leur marge et « après ce tour » de chaque côté, sans doublon dans le panneau`, await ev("(q => $('duo').textContent.includes(rvVerdict(q)) && document.querySelectorAll('#duo .rvbf u').length === 2 && document.querySelectorAll('#duo .rvb small').length === 2 && [q.me, q.ia].every((c, i) => document.querySelectorAll('#duo .rvbt strong')[i].textContent === rvPc(c.p[0])) && !document.querySelector('#rvTour .rvb, #rvTour .rvpas') && !!document.querySelector('#rvTour .rvp') && document.querySelectorAll('#rvTour .rvtj').length === 3)(rvJugTour(rvTourDe(RP.k)))"));
  const fa = await lireFaits(ev, "#duo"); ok(`${T} ce que ça change : ${fa.n} fait(s) comptés, vrais dans le film, contraire marqué${mobile ? "" : ", lus sans défiler"} (${fa.txt})`, fa.tous && fa.vus && fa.nb && fa.sur && (mobile || fa.bas) && await ev("!document.querySelector('#rvTour .rvcc, #rvTour .rvpr')"));
  ok(`${T} sous le verdict : nombre de tirages où ton tour fait mieux, et ce que vaut l'annonce`, fa.prud && await ev("/ ± .* points/.test(document.querySelector('.duov').textContent) && /marge due aux cartes cachées/.test($('duo').textContent)"));
  const co = await lireCout(ev); ok(`${T} le coup qui coûte : ${co[0] ? "dit et marqué sur sa ligne" : "rien à dire, rien d'affiché"}`, co[1]);
  await pg.screenshot({ path: `${OUT}/revue-duo-${W}.png` });
  for (let i = x.i; i > 0; i--) await tap('#duo [data-duod="-1"]');
  let bon = { pos: true, fl: true, cur: true, dit: true, reac: true, fini: true, w: true, vue: true }, et = [], fleches = 0;
  for (let i = 0; ; i++) {
    await pg.waitForTimeout(600); x = await lu(); et.push(x.tit); if (x.i !== i) { bon.cur = false; break; }
    for (const c of x.C) { fleches += c.fl; bon.pos &&= c.pos; bon.fl &&= c.fl <= c.max; bon.cur &&= c.cur.length === 1; bon.dit &&= c.dit; bon.reac &&= c.reac; if (i >= c.m && i < x.n) bon.fini &&= c.fl === 0 && /Tour fini|Fin de la partie/.test(c.txt); if (i < x.n) bon.vue &&= c.vue; }
    bon.w &&= x.w && await noH(); if (i > x.n) break; await tap('#duo [data-duod="1"]');
  }
  ok(`${T} écran partagé : ${et.length} étapes (${et.join(", ")})`, et.length === x.n + 2 && et[x.n] === "Fin du tour" && et[x.n + 1] === "Après la réponse de Sehuy" && await ev(`document.querySelector('#duo [data-duod="1"]').disabled`));
  ok(`${T} écran partagé : à chaque étape, unités, Might, points et battlefields du film`, bon.pos);
  ok(`${T} écran partagé : au plus un coup fléché par côté (${fleches} flèches en tout), texte du coup, réactions, ligne courante`, bon.fl && fleches > 0 && bon.dit && bon.reac && bon.cur);
  ok(`${T} écran partagé : le côté qui a fini reste sur sa fin de tour, sans flèche`, bon.fini);
  ok(`${T} écran partagé : rien ne déborde, les deux plateaux et les deux coups visibles sans défiler`, bon.w && bon.vue);
  if (mobile) { await tap("#duoTous"); ok(`${T} « Tous les coups » ouvre les deux listes`, await ev("[...document.querySelectorAll('.duol')].every(x => x.getClientRects().length) && $('duoTous').getAttribute('aria-expanded') === 'true'")); }
  await tap('#duo section.ia .duol [data-duo="0"]'); ok(`${T} toucher une ligne va à ce coup`, await ev("RP.duo.i === 0"));
  if (mobile) await tap("#duoTous");
  if (!mobile) {
    await pg.keyboard.press("ArrowRight"); ok(`${T} flèche droite : coup suivant, sans changer d'étape du replay`, await ev("RP.duo.i === 1 && RP.shown === RP.k && RP.k === rvTourDe(RP.k).coups[0][0]")); await pg.keyboard.press("ArrowLeft");
    await ev("$('rpRange').focus()"); const k = await ev("RP.k"); await pg.keyboard.press("ArrowRight"); await pg.waitForTimeout(250); ok(`${T} flèche dans la frise : c'est la frise qui bouge`, await ev(`RP.k === ${k + 1} && !duoOn()`));
    await ev(`rpGo(${k})`); await waitFor("duoOn()");
    await ev("rvOpen()"); await waitFor("!!$('rvPlot')"); await pg.keyboard.press("ArrowRight"); ok(`${T} fenêtre ouverte : les flèches ne touchent pas l'écran partagé`, await ev("RP.duo.i === 0")); await pg.keyboard.press("Escape"); await waitFor("$('modal').hidden"); ok(`${T} Échap ferme d'abord la fenêtre`, await ev("duoOn()"));
    await ev("document.activeElement.blur(), 0"); await pg.keyboard.press("Escape");
  } else await tap("#duoNon");
  await waitFor("!duoOn()"); ok(`${T} ${mobile ? "« Voir le plateau »" : "Échap"} : le plateau revient, cliquable, et le panneau propose de comparer`, await ev("!$('board').inert && !document.querySelector('.shell').inert && getComputedStyle($('board')).visibility === 'visible' && !!$('duoOui') && document.querySelectorAll('#rvTour .rvb').length === 2"));
  const fp = await lireFaits(ev, "#rvTour"); ok(`${T} le panneau dit alors ce que ça change, la prudence et le coup qui coûte`, fp.txt === fa.txt && fp.prud && await ev("(c => document.querySelectorAll('#rvTour .rvco, #rvTour .rvcm').length === (c ? 2 : 0))(rvJugTour(rvTourDe(RP.k)).co)"));
  await ev("rpGo(RP.k)"); await pg.waitForTimeout(300); ok(`${T} le choix tient pour ce tour`, await ev("!duoOn()"));
  await tap("#duoOui"); await waitFor("duoOn()");
  for (const [w, h] of [[360, 740], [329, 700], [740, 360], [900, 1100], ...(mobile ? [] : [[2000, 1200]])]) {
    await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(300); let bien = true, vue = true;
    for (let i = 0; i <= x.n + 1; i++) { await ev(`duoVa(${i})`); await pg.waitForTimeout(60); bien &&= await noH() && await ev("$('duo').scrollWidth <= $('duo').clientWidth + 1 && [...document.querySelectorAll('#duo *')].every(e => e.closest('.duolu') || !e.getClientRects().length || e.getBoundingClientRect().right <= innerWidth + 1) && [...document.querySelectorAll('#duo button')].every(e => !e.getClientRects().length || innerWidth > 999 || e.getBoundingClientRect().height >= 43.5)"); const l = await lu(); if (i < x.n) vue &&= l.C.every(c => c.vue); }
    ok(`${T} écran partagé à ${w}×${h} : rien ne déborde${w === 360 ? ", plateaux et coups sans défiler" : ""}, ${w === 740 || w > 640 ? "deux colonnes" : "l'un sous l'autre"}`, bien && (w !== 360 || vue) && await ev("(([a, b]) => a.top === b.top)([...document.querySelectorAll('#duo .duoc > section')].map(x => x.getBoundingClientRect()))") === w > 640);
    await ev(`duoVa(${x.sep})`); await pg.waitForTimeout(600); await pg.screenshot({ path: `${OUT}/revue-duo-${W}-${w}x${h}.png` });
  }
  await pg.setViewportSize({ width: W, height: H }); await pg.waitForTimeout(300);
  await ev("duoPlateau()"); await waitFor("!duoOn() && !!$('duoOui')");
}

// En anglais, sur une partie où les deux camps jouent plus de cartes : aucun texte français, et le même contrôle à chaque étape de chaque tour
async function anglais() {
  const fr = new Set(), D = { fdn: 0, rea: 0, faux: [], faits: 0, couts: 0, fl: 0, reac: 0, long: 0, moi: 0 }; let n = 0, tours = 0;
  // Deux parties, relevés ajoutés : la première a une carte cachée adverse retournée en réaction, la seconde des tours où tu as réagi. Graines
  // choisies avec le juge du niveau 11 (2026-12-31) : à refaire si le réseau de la revue change (un relevé à 0 plus bas).
  const partie = async (graine, fin) => {
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } }), pg = await ctx.newPage(), errs = []; pg.on("pageerror", e => errs.push(String(e))); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s), waitFor = async (s, ms = 200000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(50); } throw new Error("attente : " + s); };
  await pg.goto(`http://localhost:${PORT}/train.html?lang=en`); await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()");
  await ev("showMenu('main')"); await ev("document.querySelector('#menu [data-m=new]').click()"); await waitFor("!!$('bStart')"); await ev(`$('sSeed').value='${graine}'; $('sFirst').value='0'; $('bStart').click()`); await waitFor("!!$('bKeep')"); await ev("$('bKeep').click()");
  for (let i = 0; i < 220; i++) { await waitFor("!working && V && (V.dec || V.ask)"); if (await ev(`V.st.t >= ${fin} && !!V.dec`)) break; const n = await ev("REC.moves.length");
    await ev(`(()=>{ if (V.ask) return answer(V.ask.kind === 'mulligan' ? [] : 0); const o = V.dec.options, l = o.filter(x => x.k !== 'end' && x.k !== 'pass'), c = l.length && ${i} % 4 && l[${i * 7} % l.length]; choose((c || o.find(x => x.k === 'end') || o.find(x => x.k === 'pass') || o[0]).i); })()`); await waitFor(`REC.moves.length > ${n}`); }
  await ev("REC.result = { winner: 1, pts: V.st.pts, turn: V.st.t, conceded: true }; recSave(true)"); await waitFor("Object.values(JSON.parse(localStorage.getItem('rbt-games') || '{}')).some(g => g.result)");
  await ev("showMenu('games')"); await waitFor("!!document.querySelector('[data-rv]')"); await ev("document.querySelector('[data-rv]').click()"); await waitFor("!!(RP && !RP.scan && !RP.busy && RP.ft && $('rvPhases'))"); await ev("closeModal()");
  const K = await ev("RP.ft.T.filter(t => duoPret(t)).map(t => [t.t, t.coups[0][0], duoPlan(rvJugTour(t)).n, !!t.moi])"); tours += K.length;
  const lire = () => ev(`[...document.querySelectorAll('#duo, #rvTour')].flatMap(r => { const o = [], w = document.createTreeWalker(r, 5); for (let x; (x = w.nextNode());) if (x.nodeType === 3) o.push(x.data); else for (const a of ['title', 'aria-label']) if (x.getAttribute(a)) o.push(x.getAttribute(a)); return o; }).map(x => x.trim()).filter(x => /[àâçéèêëîïôûùœ«»]|\\b(tour|coup|coups|joue|cible|base de|vers|ton|tes|ici|même|réagit|chances après|tirages?|fois|tiens|tient|unités?|déplace|plateau|fini|après)\\b/i.test(x.replace(/chances after/, '')))`);
  for (const [, k, N] of K) { await ev(`rpGo(${k})`); await waitFor("duoOn()"); const x = await lireFaits(ev, "#duo"); D.faits += x.n; if (!(x.tous && x.vus && x.nb && x.sur && x.bas && (x.prud || await ev("rvV(rvJugTour(rvTourDe(RP.k))) === 'nul'")))) D.faux.push("faits " + k + JSON.stringify(x));
    const y = await lireCout(ev); D.couts += y[0]; if (!y[1]) D.faux.push("coup qui coûte " + k);
    for (let i = 0; i <= N + 1; i++) { await ev(`duoVa(${i})`); n++; for (const x of await lire()) fr.add(x); await pg.waitForTimeout(560); const l = await lireDuo(ev);
      for (const c of l.C) { D.fl += c.fl; D.fdn += c.fdn; D.rea += c.rea; if (!c.pos || !c.fd || c.fl > c.max || !c.dit || !c.reac || c.cur.length !== 1) D.faux.push([k, i, c.pos, c.fl, c.max, c.dit, c.reac, c.cur.length].join()); } }
    D.long = Math.max(D.long, N); D.reac += await ev("document.querySelectorAll('#duo .duol .duor').length"); if (await ev("(t => !!t.moi !== /you also reacted with/.test($('duo').textContent))(rvTourDe(RP.k))")) D.faux.push("avertissement " + k);
    await ev("duoPlateau()"); if (await ev("(t => !!t.moi !== /you also reacted with/.test($('rvTour').textContent))(rvTourDe(RP.k))")) D.faux.push("avertissement du panneau " + k); D.moi += await ev("!!rvTourDe(RP.k).moi"); for (const x of await lire()) fr.add(x); await ev("RP.duoNon.clear()"); }
    return { ctx, pg, ev, waitFor, errs, lire, K };
  };
  const [une, { ctx, pg, ev, waitFor, errs, lire, K }] = await Promise.all([partie(31, 13), partie(21, 10)]);
  await une.ctx.close(); errs.push(...une.errs);
  ok(`partie variée : ${tours} tours jusqu'à ${D.long} coups, ${D.fl} flèches, ${D.reac} réactions, ${D.moi} tour(s) où tu as réagi, ${D.faits} faits comptés (« ce que ça change »), ${D.couts} coup(s) qui coûte(nt), chaque étape relue dans le film ${D.faux.slice(0, 3).join(" ; ")}`, !D.faux.length && D.faits > 0 && D.couts > 0 && D.fl > 5 && D.reac > 0 && D.moi > 0 && D.long > 1);
  // cartes face cachée (Hidden) : la tienne avec son dessin, celle de l'adversaire de dos, entourée quand une réaction la retourne ; jouée comme un coup, elle est la source
  // de la flèche (cas fabriqué : l'IA la retourne presque toujours en réaction) ; une revue d'avant ce relevé se lit sans elles
  ok(`cartes face cachée : ${D.fdn} montrées à leur battlefield, ${D.rea} retournée(s) en réaction et entourée(s)`, D.fdn > 0 && D.rea > 0);
  const fc = await ev(`(async () => { const t = RP.ft.T.find(t => { const q = duoPret(t); return q && duoN(q.me) > 0; }), q = rvJugTour(t), e = q.me.film[0], z = e.av[0].bfs[0], [p, x, fd] = [e.pas[0], e.coups[0], z.fd]; await rpGo(t.coups[0][0]);
    z.fd = [[99999, 'Back Off', 0]]; e.pas[0] = { k: 'play', src: 99999, t1: [], loc: null }; e.coups[0] = 'plays Back Off (hidden card)'; RP.duo = null; duoMaj(); duoVa(0);
    const s = document.querySelector('#duo .duoc > section'), r = [!!s.querySelector('.duop .fdc.vis[data-u="99999"]'), !!s.querySelector('.duok > .duoi.fdc svg'), /Crossed-out eye/.test($('duo').textContent)]; z.fd = fd; e.pas[0] = p; e.coups[0] = x;
    const V = [q.me, q.ia].flatMap(c => [...c.film[0].av, ...c.film]).flatMap(v => v.bfs), av = V.map(b => b.fd); V.forEach(b => delete b.fd); RP.duo = null; duoMaj(); r.push(!!duoPret(t) && duoOn() && !document.querySelector('#duo .duop .fdc:not(.mort)') && !/Crossed-out eye/.test($('duo').textContent)); V.forEach((b, i) => b.fd = av[i]); RP.duo = null; duoMaj(); return r; })()`);
  ok(`carte face cachée jouée comme un coup : entourée, dessin marqué, légende ; ancienne revue lisible (${fc})`, fc.every(Boolean));
  ok("premier coup différent : au milieu, après un tour plus court, ou les mêmes coups dans un autre ordre", await ev(`(() => { const c = (...l) => ({ film: [{ coups: [...l, 'end'], pas: [...l.map(() => ({ k: 'play' })), { k: 'end' }] }] }), p = (a, b) => { const x = duoPlan({ me: c(...a), ia: c(...b) }); return [x.n, x.sep, x.ordre].join(); };
    return p(['a', 'b', 'c'], ['a', 'd']) === '3,1,false' && p(['a', 'b'], ['a']) === '2,1,false' && p(['a', 'b', 'c'], ['a', 'c', 'b']) === '3,1,true' && p(['a'], ['a']) === '1,-1,false'; })()`));
  ok("partie gagnée pendant le tour ou perdue pendant la réponse : dit, jamais « début de ton tour suivant »", await ev(`(() => { const v = fin => ({ pts: [8, 0], bfs: [], base: [[], []], main: [0, 0], fin, reac: [], coups: [] }), e = { ...v(0), coups: ['a'], pas: [{ k: 'play' }], av: [v(null)] }, g = { film: [e, v(0)] }, p = { film: [{ ...v(null), coups: ['a', 'end'], pas: [{ k: 'play' }, { k: 'end' }], av: [v(null), v(null)] }, v(1)] }, x = (c, i) => { const y = duoEtape({ t: 3 }, c, i, 2); return [y.tit, y.txt || '', y.sous || ''].join('/'); };
    return x(g, 1) === 'Fin de la partie/Tu gagnes la partie./' && x(g, 3) === 'Fin de la partie/Tu gagnes la partie./' && x(p, 1).startsWith('Tour fini/') && x(p, 2).startsWith('Fin du tour/') && x(p, 3) === 'Après la réponse de Sehuy//Sehuy gagne la partie.'; })()`));
  ok("écart et erreur nuls : « Même résultat », sans prudence ; petit écart, écart passager, égalités : dits sans dire « juste en moyenne »", await ev(`(() => { const r = (d, dl, mx) => ({ tt: 1, n: 48, d, dl, mx, ia: { p: [.5, 0] }, me: { p: [.4, 0] } }), p = (...a) => rvPrudence(r(...a)).join(' '), nul = r([0, 0], [0, 0], [0, 48]);
    return rvV(nul) === 'nul' && rvVerdict(nul) === 'Même résultat avec les deux tours, sur 48 tirages.' && !rvPrudence(nul).length && rvPhrases(nul).join() === 'Aucun tirage ne les départage.' && rvV(r([0, .01])) === 'eq'
      && p([-.1, .01], [-.1, .01], [1, 0]) === "Ton tour fait mieux dans 1 tirage sur 48. Juste en moyenne ; sur un tour précis, l'erreur peut dépasser 10 points." && p([-.1, .01], [0, .01], [0, 2]) === "Ton tour ne fait mieux dans aucun des 48 tirages. Égalité : 2 sur 48. Écart passager : on ne sait pas s'il coûte des victoires."
      && p([-.01, .001], [-.1, .01], [7, 0]) === "Ton tour fait mieux dans 7 tirages sur 48. Sur un tour précis, l'erreur peut dépasser 10 points." && p([.001, .01], [0, .01], [20, 0]) === 'Ton tour fait mieux dans 20 tirages sur 48.' && p([-.1, .01], [-.1, .01], [99, 'x']).startsWith('Juste') && !p([-.1, .01], [-.1, .01], undefined).includes('fait mieux'); })()`));
  ok("choix des faits : trois au plus dans le sens du verdict, battlefields d'abord, le contraire le plus fort ; faits abîmés ignorés", await ev(`(() => { const f = (s, c, n, a, b) => [1, s, c, n, 0, a, b], r = ch => ({ tt: 1, n: 48, d: [-.1, .01], dl: [-.1, .01], ia: {}, ch }), c = l => rvChange(r(l)).map(([x, i]) => (i ? '!' : '') + x[3]).join();
    const L = [f('u', 0, 'a', 48, 0), f('u', 1, 'b', 0, 47), f('u', 1, 'z', 46, 0), f('u', 0, 'c', 45, 0), f('b', 0, 'd', 0, 40), f('b', 1, 'e', 5, 40)];
    const k = (co, d = [-.1, .01]) => rvCout({ tt: 1, n: 48, d, dl: d, ia: {}, co }), C = { i: 0, moi: 'a', ia: 'b', d: [.08, .01] }; if (k(C) !== C || k(C, [-.03, .01]) || k(null) || k({ ...C, i: 'x' }) || k({ ...C, ia: {} }) || k({ ...C, d: [1] })) return false;
    return c(L) === 'd,a,b,!z' && c([f('b', 0, 'x', 48, 0)]) === '!x' && c([f('b', 0, 'x', 48, 0), [1, 'b', 0, {}, 0, 1, 2]]) === '' && c('x') === '' && c(undefined) === ''; })()`));
  // ta partie s'est finie pendant ce tour, le tirage montré continue : les coups que l'IA ajoute à gauche sont signalés, et le premier coup différent est là
  const aj = await ev(`(async () => { const t = RP.ft.T.find(t => { const q = duoPret(t); return q && duoN(q.me) > 0 && duoNo(q.me).every(i => i >= 0); }); if (!t) return null; const q = rvJugTour(t), e = q.me.film[0], no = e.no.slice(), pas = q.me.pas, n = duoN(q.me), f = q.ia.film[0]; await rpGo(t.coups[0][0]);
    e.no = no.map((x, i) => i < n - 1 ? x : -1); q.me.pas = pas.slice(0, n - 1); RP.duo = null; duoMaj(); duoVa(n - 1); const s = document.querySelectorAll('#duo .duoc > section'), T = /Your game ended here: the AI plays the rest/;
    const r = { li: s[0].querySelectorAll('li.duoaj').length === 1 && !s[1].querySelector('.duoaj') && T.test(s[0].querySelector('.duok').textContent), avant: n < 2 || (duoVa(0), !T.test(s[0].querySelector('.duok').textContent)), sep: duoPlan(q).sep >= 0 && duoPlan(q).sep <= n - 1, saute: !/not shown/.test($('duo').textContent) };
    e.no = no; q.me.pas = pas; RP.duo = null; duoMaj(); return { ...r, apres: !document.querySelector('.duoaj') }; })()`);
  ok(`coups ajoutés par l'IA après la fin de ta partie : signalés, à gauche seulement ${JSON.stringify(aj)}`, !!aj && Object.values(aj).every(Boolean));
  await ev(`rpGo(${K[0][1]})`); await waitFor("duoOn()"); await pg.waitForTimeout(600); await pg.screenshot({ path: `${OUT}/revue-duo-anglais.png` });
  ok(`anglais : ${K.length} tours, ${n} étapes de l'écran partagé sans texte français (${[...fr].slice(0, 5).join(" | ")})`, K.length > 1 && n > 5 && !fr.size && !errs.length);
  await ctx.close();
}

// Baron Nashor ajoute un battlefield pendant le tour : trois colonnes dans les deux mini-plateaux, positions et flèches justes (partie de rust/tests)
async function baron() {
  const ctx = await b.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true }), pg = await ctx.newPage(), errs = []; pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s), waitFor = async (s, ms = 200000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(50); } throw new Error("attente : " + s); };
  await pg.goto(`http://localhost:${PORT}/train.html`); await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()");
  await pg.evaluate(async g => { await startReplay({ ...g, id: "baron" }); await rvScan(); closeModal(); }, JSON.parse(readFileSync(new URL("../../rust/tests/data/battlefield_ajoute.json", import.meta.url), "utf8")));
  const k = await ev("(t => t && t.coups[0][0])(RP.ft.T.find(t => { const q = duoPret(t); return q && q.ia.film[0].av[0].bfs.length === 2 && q.ia.film[0].bfs.length === 3; }))"), nb = new Set(); let bon = Number.isInteger(k), n = 0;
  if (bon) { await ev(`rpGo(${k})`); await waitFor("duoOn()"); for (let i = 0, N = await ev("duoPlan(RP.duo.q).n"); i <= N + 1; i++) { await ev(`duoVa(${i})`); await pg.waitForTimeout(600); const l = await lireDuo(ev); n++; bon &&= l.w && l.C.every(c => c.pos && c.fl <= c.max && c.dit) && await ev("[...document.querySelectorAll('.duop .vgn')].every(x => x.scrollWidth <= x.clientWidth + 1 && x.getBoundingClientRect().right <= x.closest('.vgz').getBoundingClientRect().right + 1)"); nb.add(await ev("document.querySelectorAll('#duo section.ia .vgz').length")); } await pg.screenshot({ path: `${OUT}/revue-duo-baron.png` }); }
  const F = { n: 0, ko: [] }; for (const k of await ev("RP.ft.T.filter(t => duoPret(t)).map(t => t.coups[0][0])")) { await ev(`rpGo(${k})`); await waitFor(`duoOn() && RP.k === ${k}`); const x = await lireFaits(ev, "#duo"); F.n += x.n; if (!(await lireCout(ev))[1]) F.ko.push("coup qui coûte " + k); if (!(x.tous && x.vus && x.nb && x.sur && (x.prud || await ev("rvV(rvJugTour(rvTourDe(RP.k))) === 'nul'")) && await ev("$('duo').scrollWidth <= $('duo').clientWidth + 1"))) F.ko.push(k + JSON.stringify(x)); }
  ok(`téléphone : ce que ça change, ${F.n} faits comptés, relus dans le film ${F.ko.join(" ; ")}`, F.n > 0 && !F.ko.length);
  ok(`battlefield ajouté en route (Baron Nashor) : ${[...nb].join(" puis ")} colonnes, ${n} étapes justes, noms dans leur case ${errs.join(" | ")}`, bon && [...nb].join() === "2,3" && !errs.length);
  await ctx.close();
}

async function run(W, H, mobile) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mobile, hasTouch: mobile });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(String(e))); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s), T = `${W} px :`;
  const waitFor = async (s, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(50); } throw new Error("attente : " + s); };
  const tap = async sel => { await ouvrePlus(pg, sel, mobile); const l = pg.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await pg.waitForTimeout(60); const r = await l.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2; if (mobile) await pg.touchscreen.tap(x, y); else await pg.mouse.click(x, y); };
  const quitter = async () => { if (mobile && await ev("duoOn()")) { await tap("#duoNon"); await waitFor("!duoOn()"); } await tap("#rpQuit"); };   // au téléphone, l'écran partagé prend tout l'écran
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
  await ecran(pg, ev, waitFor, tap, noH, T, mobile, W, H);
  if (mobile) { await pg.waitForTimeout(150); ok(`${T} panneau ouvert : pas de flèche par-dessus`, await ev("!document.querySelector('#arrowsG .rva')")); await shot("tour"); await tap("#rpFold"); }
  await pg.waitForTimeout(300);
  const dec = await ev(`(()=>{ const t = rvTourDe(RP.k), r = rvJugTour(t), o = RP.f.v.dec.options, p = r.me.pas[0]; return { t: t.t, deb: t.coups[0][0] === RP.k, moi: r.me.s, joue: RP.r.mine.find(x => x[0] === RP.k)[1], un: o[t.coups[0][1]].label, ia: r.ia.s, vuM: [...document.querySelectorAll('#rvTour .rvsu.me li')].length, vuI: [...document.querySelectorAll('#rvTour .rvsu.ia li')].length,
    fi: document.querySelectorAll('#arrowsG .rva.ia').length, fm: document.querySelectorAll('#arrowsG .rva.me').length, max: p.k === 'end' ? 0 : Math.max((p.us || []).length, (p.t1 || []).length + (p.t2 || []).length + 1), no: document.querySelectorAll('.rvano').length } })()`);
  ok(`${T} tour ${dec.t} : ta suite est celle de la partie (${dec.moi.join(" → ")})`, dec.deb && dec.joue.endsWith(dec.un) && dec.vuM === dec.moi.length && dec.vuI === dec.ia.length);
  ok(`${T} sur le plateau : ton coup seul (${dec.fm} flèche(s)), plus de suites superposées ni de numéros`, dec.fi === 0 && dec.no === 0 && dec.fm <= dec.max);
  if (mobile) { await shot("plateau"); await tap("#rpFold"); }
  const pq = await ev(`(()=>{ const r = rvJugTour(rvTourDe(RP.k)), D = rvDiffs(r); return { t: rvPhrases(r), ok: D.length > 0 && D.every(([c, camp, m, bon, st]) => { const x = r.dt[st][c * 2 + camp]; return x[0] === m && Math.abs(m) >= 2 * x[1] && bon === (camp ? m < 0 : m > 0); }), quand: rvQuand(r), vu: document.querySelector('#rvTour .rvp').textContent, tr: document.querySelectorAll('#rvTour .rvtj svg').length } })()`);
  ok(`${T} où ça mène (${pq.quand}) : « ${pq.t.join(" ")} »`, pq.ok && pq.t.every(x => pq.vu.includes(x)) && pq.tr === 3);
  const re = await ev("(async()=>{ const t = rvTourDe(RP.k), r = rvJugTour(t), q = await J(T.replay_turn(t.coups[0][0], t.coups, 24, 777)); return [r.d, q.moi.d.p] })()");
  ok(`${T} tour rejugé sur d'autres tirages : ${re.map(x => (x[0] * 100).toFixed(1) + " ± " + (x[1] * 100).toFixed(1)).join(" puis ")} points, même sens`, re[1][0] < 0 && -re[1][0] >= 2 * re[1][1]);
  ok(`${T} rien ne déborde`, await noH()); if (!mobile) await shot("tour");
  await tap("#rpAn"); await waitFor("!!(RP && !RP.busy && $('rvPanel'))"); ok(`${T} « Analyser ce coup seul » s'ajoute sous le tour`, await ev("!!$('rvTour') && $('rpVerdict').textContent.length > 20"));
  await tap("#rvVue"); await waitFor("!!$('rvPhases')"); await tap("#mClose"); await waitFor("$('modal').hidden && !!RP");

  // ---------------------------------------------------------------- rechargement, revue abîmée, ancien moteur, sortie
  await quitter(); await waitFor("!RP && !$('menu').hidden && MENUV === 'games' && !!document.querySelector('.gligne')");   // la partie en cours revient après un aller-retour avec le moteur
  ok(`${T} quitter rend la partie en cours telle quelle`, await ev("JSON.stringify([REC.id, V.st.t, V.st.pts, V.st.p[0].hand])") === live && await ev("!document.body.classList.contains('revue')"));
  const lit = `(() => { const a = JSON.parse(localStorage.getItem('rbt-rev'))[${G}]; return JSON.stringify([a.tt, a.d]); })()`, avant = await ev(lit);
  await pg.reload(); await pret(); await ev("showMenu('games')"); await waitFor("!!document.querySelector('[data-rv]')"); await tap(mobile ? ".ganal2" : ".ganal"); await waitFor("!!$('rvPhases')");
  ok(`${T} après rechargement : l'histoire est là, sans recalcul`, await ev("!RP.scan && !$('rvRun') && JSON.stringify([RP.rt, RP.rv])") === avant);
  await tap("#mClose"); await quitter(); await waitFor("!RP && !$('menu').hidden");
  const brute = await ev("localStorage.getItem('rbt-rev')");
  await ev(`(()=>{ const a = JSON.parse(localStorage.getItem('rbt-rev')), d = a[${G}].tt, k = Object.keys(d); d[k[0]].me.p = ['<img src=x onerror=window.__x=1>', 0]; d[k[1]].me.s = ['<img src=x onerror=window.__x=1>']; localStorage.setItem('rbt-rev', JSON.stringify(a)); })()`);
  await ev(`startReplay(window.__GAMES.find(g => g.id === ${G}))`); await waitFor("!!(RP && RP.shown === RP.k && RP.ft)"); const n2 = await ev("Object.keys(RP.rt).length");
  await ev("rpGo(RP.ft.T.find(t => rvJugTour(t)).coups[0][0])"); await waitFor("RP.shown === RP.k && !!$('rvTour')"); await ev("rvOpen()"); await waitFor("!!$('rvPlot')");
  ok(`${T} revue abîmée : tour illisible ignoré (${n2} sur ${h.S}), texte jamais lu comme du HTML`, n2 === h.S - 1 && await ev("!window.__x && !!$('rvRun')"));
  // une revue d'avant l'écran partagé (sans positions par coup), puis des positions abîmées : la revue se lit, l'écran ne s'ouvre pas, la page dit quoi faire
  for (const [nom, casse] of [["d'avant l'écran partagé", "for (const e of c.film) { delete e.av; delete e.pas; delete e.reac; delete e.no; } delete d[j].ch; delete d[j].mx; delete d[j].co;"], ["aux positions abîmées", "c.film[0].av[0].bfs[0].u = [['<img src=x onerror=window.__x=1>', 0]]; c.film[0].coups[0] = '<img src=x onerror=window.__x=1>';"], ["aux coups abîmés", "c.film[0].pas[0].src = '<img src=x onerror=window.__x=1>';"], ["aux réactions abîmées", "c.film[0].reac = [[0, 5, {}]];"], ["aux positions trop nombreuses", "const e = c.film[0]; for (const k of ['av', 'pas', 'coups']) e[k] = Array(5000).fill(e[k][0]);"]]) {
    await tap("#mClose"); await quitter(); await waitFor("!RP && !$('menu').hidden");
    const j = await ev(`(()=>{ const a = JSON.parse(${JSON.stringify(brute)}), d = a[${G}].tt, j = Object.keys(d).find(j => d[j].ia), c = d[j].ia; ${casse} localStorage.setItem('rbt-rev', JSON.stringify(a)); return +j; })()`);
    await ev(`startReplay(window.__GAMES.find(g => g.id === ${G}))`); await waitFor("!!(RP && RP.shown === RP.k && RP.ft)");
    const lu = await ev(`!!RP.rt[${j}]`); if (lu) { await ev(`rpGo(RP.ft.T.find(t => t.j === ${j}).coups[0][0])`); await waitFor("RP.shown === RP.k && !!$('rvTour')"); }
    ok(`${T} revue ${nom} : tour lisible, pas d'écran partagé, relance proposée`, lu && await ev("!duoOn() && !window.__x && !$('board').inert && /Relance l'analyse pour voir les deux tours coup par coup/.test($('rvTour').textContent) && !!document.querySelector('#rvTour #rvRe') && !$('duoOui') && document.querySelectorAll('#rvTour .rvb').length === 2"));
    await ev("rvOpen()"); await waitFor("!!$('rvPlot')");
  }
  // revue de l'écran partagé d'avant « ce que ça change », puis faits abîmés : l'écran s'ouvre sans eux
  for (const [nom, casse] of [["sans les faits comptés", "delete r.ch; delete r.mx; delete r.co; for (const c of [r.me, r.ia]) delete c.film[0].no;"], ["aux faits abîmés", "r.ch = [[1, 'b', 0, '<img src=x onerror=window.__x=1>', 0, 48, '<img src=x onerror=window.__x=1>']]; r.mx = ['<img src=x onerror=window.__x=1>', 0]; r.co = { i: 0, moi: '<img src=x onerror=window.__x=1>', ia: 3, d: [0, 0] }; r.me.film[0].no = ['<img src=x onerror=window.__x=1>'];"]]) {
    await tap("#mClose"); await quitter(); await waitFor("!RP && !$('menu').hidden");
    const j = await ev(`(()=>{ const a = JSON.parse(${JSON.stringify(brute)}), d = a[${G}].tt, j = Object.keys(d).find(j => d[j].ia), r = d[j]; ${casse} localStorage.setItem('rbt-rev', JSON.stringify(a)); return +j; })()`);
    await ev(`startReplay(window.__GAMES.find(g => g.id === ${G}))`); await waitFor("!!(RP && RP.shown === RP.k && RP.ft)"); await ev(`rpGo(RP.ft.T.find(t => t.j === ${j}).coups[0][0])`); await waitFor("duoOn()");
    ok(`${T} revue ${nom} : écran partagé ouvert, sans faits ni nombre inventés`, await ev("!window.__x && !document.querySelector('#duo .rvcc, #duo .rvco, #duo .rvcm') && !/fait mieux dans|ne fait mieux/.test($('duo').textContent) && !/NaN|undefined|null/.test($('duo').textContent)"));
    await ev("rvOpen()"); await waitFor("!!$('rvPlot')");
  }
  // revue de forme valide avec du HTML dans chaque texte, dont le coup « finir le tour » : l'écran s'ouvre, le texte se lit tel quel, rien ne s'exécute
  await tap("#mClose"); await quitter(); await waitFor("!RP && !$('menu').hidden");
  const jh = await ev(`(()=>{ const X = '"><img src=x onerror=window.__x=1>', a = JSON.parse(${JSON.stringify(brute)}), d = a[${G}].tt, j = Object.keys(d).find(j => d[j].ia), pasTexte = ['sig', 'k', 'src', 'loc', 't1', 't2', 'dst', 'mover'];
    const html = (x, c) => typeof x === 'string' ? (pasTexte.includes(c) ? x : X + x) : Array.isArray(x) ? x.map(y => html(y, c)) : isObj(x) ? Object.fromEntries(Object.entries(x).map(([c, y]) => [c, html(y, c)])) : x;
    const r = d[j] = html(d[j]); r.d = r.dl = [-.1, .01]; r.ch = [[1, 'b', 0, X, 9, 0, r.n], [1, 'u', 0, X, 1, r.n, 0], [0, 'u', 1, X, 2, r.n, 0]]; r.co = { i: 0, moi: X, ia: X, d: [.1, .01] };
    for (const c of [r.me, r.ia]) { c.film[1].coups.push(X); for (const e of c.film.slice(0, 2)) e.reac = e.coups.flatMap((_, k) => [[k, 0, X], [k, 1, X]]); } localStorage.setItem('rbt-rev', JSON.stringify(a)); return +j; })()`);
  await ev(`startReplay(window.__GAMES.find(g => g.id === ${G}))`); await waitFor("!!(RP && RP.shown === RP.k && RP.ft)"); await ev(`rpGo(RP.ft.T.find(t => t.j === ${jh}).coups[0][0])`); await waitFor("duoOn()");
  const tel = await ev(`[...document.querySelectorAll('#duo .duol')].every((l, y) => [...l.querySelectorAll('button')].slice(0, duoN([RP.duo.q.me, RP.duo.q.ia][y]) + 1).every(x => x.textContent.includes('<img src=x'))) && document.querySelectorAll('#duo .rvcc p').length === 3 && !!document.querySelector('#duo .rvco')`);
  for (let i = 0, N = await ev("duoPlan(RP.duo.q).n"); i <= N + 1; i++) await ev(`duoVa(${i})`);
  await ev("duoPlateau()"); await waitFor("!!document.querySelector('#rvTour .rvpas')"); await ev("rvOpen()"); await waitFor("!!$('rvPlot')");
  await ev(`(()=>{ const i = RP.ft.T.findIndex(t => t.j === ${jh}); RP.fl = { i, si: null }; flScene(); for (const e of [0, 1, 2, 3]) { RP.fl = { i, si: ${jh}, e }; flScene(); } })()`); await pg.waitForTimeout(300);
  ok(`${T} revue de forme valide avec du HTML dans chaque texte : écran partagé, panneau et film ouverts, lu tel quel, rien d'exécuté`, tel && await ev("!window.__x && !document.querySelector('img[src=\"x\"]')"));
  await tap("#mClose"); await quitter(); await waitFor("!RP && !$('menu').hidden");
  await pg.evaluate(async g => { await startReplay({ ...g, id: "vieille" }); await rvOpen(); }, ANCIENNE);
  ok(`${T} partie d'un ancien moteur : l'arrêt du rejeu est dit`, await ev("/Le moteur a changé depuis cette partie : le rejeu s'arrête au tour \\d+ sur 18/.test($('mbox').textContent)")); await tap("#mClose"); await quitter(); await waitFor("!RP");
  ok(`${T} aucune erreur JS (${errs.join(" | ")})`, !errs.length);
  await ctx.close();
}
await Promise.all([run(1400, 900, false), run(393, 851, true), anglais(), baron()]);
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout est OK");
process.exit(fails ? 1 : 0);
