import { existsSync } from "node:fs";
// Robot des effets de match (2026-12-24, fx.js et modules fx/*.js). Il ne dépend pas du dessin de chaque effet : survie
// d'une animation au redessin du plateau, évènements sur une vraie partie contre l'IA débutante (« over » une seule fois),
// couche vide et cartes visibles après le dernier coup, couche qui ne prend aucun clic et ne déplace rien, réglages coupés
// et mode sobre, rien de caché dans la couche (cartes témoins dans la main adverse et face cachée), reprise sans effet à
// rebours, aucune erreur JS ni avertissement « effet … ». Ordinateur et téléphone, joués en même temps.
// Les coups passent par les fonctions de la page (T.act), pas par des touchers ; les états des points 4 et 5 sont posés à
// la main sur la vue (st). La pause de 650 ms entre deux coups de l'IA est raccourcie pour tenir sous la minute.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_effets.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", SEED = "9";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const errs = [], warns = [];
const EVTS = ["turn", "showdown", "sdend", "cast", "resolve", "play", "attach", "death", "leave", "move", "damage", "heal", "might", "buff", "stun", "empower", "exhaust", "ready", "draw", "discard", "runes", "xp", "conquer", "point", "over"];
const WANT = ["turn", "draw", "play", "move", "cast", "resolve", "showdown", "conquer", "point", "runes"];
// cartes témoins : chères et absentes des deux decks par défaut, mises dans la main et le deck adverses et face cachée
const SECRET = ["Magma Wurm", "Jinx, Demolitionist"];

// dans la page : tout ce qui entre dans la couche est examiné à son arrivée (clic, image ou nom d'une carte témoin)
const SPY = secret => {
  const W = window.__W = { added: 0, fx: [], mod: [], ptr: [], leak: [], wide: 0 };
  const cardUrl = u => !!u && u !== "none" && (u.includes("atlas/") || Object.values(IMG).some(x => u.includes(x)));
  const isPublic = n => { const st = V && V.st; if (!st) return false; const all = [...(st.chain || []).map(c => c.n)];
    st.bfs.forEach(x => [...x.u, ...(x.g || [])].forEach(o => all.push(o.n)));
    st.p.forEach(p => all.push(...[...p.base, ...p.gear].map(o => o.n), ...p.trash, ...(p.ban || []))); return all.includes(n); };
  const artOf = n => { const d = document.createElement("div"); d.style.cssText = art(n); return d.style.backgroundImage + d.style.backgroundPosition; };
  const ART = secret.map(n => [n, artOf(n)]);
  const look = el => {
    if (!el.isConnected) return;
    for (const e of [el, ...el.querySelectorAll("*")]) {
      const s = getComputedStyle(e), id = e.tagName.toLowerCase() + "." + (e.getAttribute("class") || "").replace(/ /g, ".");
      if (s.pointerEvents !== "none") W.ptr.push(id);
      for (const [n, a] of ART) {
        const seen = (s.backgroundImage !== "none" && e.style.backgroundImage + e.style.backgroundPosition === a) || e.outerHTML.slice(0, e.outerHTML.indexOf(">") + 1).includes(n) || [...e.childNodes].some(c => c.nodeType === 3 && c.data.includes(n));
        if (seen && !isPublic(n)) W.leak.push(n + " dans " + id);
      }
    }
  };
  new MutationObserver(ms => ms.forEach(m => {
    const note = e => { const c = e.getAttribute && e.getAttribute("class"); if (!c) return; (c.match(/(^| )fx-[\w-]+/g) || []).forEach(x => { x = x.trim(); W.fx.push(x); if (/^fx-[a-z0-9]+-/.test(x)) W.mod.push(x); }); };
    const inL = e => e.parentElement && e.parentElement.closest("#fxLayer");
    if (m.type === "attributes") { if (m.attributeName === "class") note(m.target); if (inL(m.target)) look(m.target); }
    else m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; note(n); n.querySelectorAll("*").forEach(note); if (inL(n)) { W.added++; look(n); } });
  })).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["class", "style"] });
  (function wide() { if (document.documentElement.scrollWidth > innerWidth + 1) W.wide++; requestAnimationFrame(wide); })();
};
const RESET = "(() => { const W = __W; W.added = 0; W.wide = 0; W.fx.length = W.mod.length = W.ptr.length = W.leak.length = 0; })()";
// état posé à la main à partir de la vue actuelle : tour, déplacement, dégâts, point, conquête, pioches
const FORGE = `(v => { const st = v.st, me = MEP, op = OPP(); st.t++; const u = st.p[me].base.shift(); if (u) { u.d = (u.d || 0) + 1; st.bfs[0].u.push(u); }
  const w = st.bfs.flatMap(x => x.u).find(x => x.c === op) || st.p[op].base[0]; if (w) w.d = (w.d || 0) + 1;
  st.pts[me]++; st.bfs[0].c = st.bfs[0].c === me ? op : me; st.p[op].hand.push(st.p[op].hand[0] || [0, "?"]);
  const h = st.p[me].hand[0]; if (h) st.p[me].hand.push([999999, ...h.slice(1)]); v.log = []; return v; })`;

// Ouverture d'une partie simple : les deux légendes en grand, devant la main de départ, qui couvre l'écran depuis le 2026-12-28 (elles y étaient
// minuscules et cachées derrière). Animation figée à 0,7 s dès son arrivée ; puis la main redevient touchable.
async function ouverture(w, h, log) {
  const mob = w < 1000, T = `${w}×${h}`, ok = (n, v) => { if (!v) fails++; log.push((v ? "OK   " : "ÉCHEC") + " " + n); }, cx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, serviceWorkers: "block" }), pg = await cx.newPage(), ev = s => pg.evaluate(s);
  pg.on("pageerror", e => errs.push(T + " : " + String(e)));
  const wait = async (s, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(40); } throw new Error("attente : " + s); };
  await pg.goto(`http://localhost:${PORT}/train.html`); await wait("(()=>{const x=document.querySelector('#menu .mitem[data-m=new]');return !!x&&!x.disabled&&!!CAT&&!CHKLATER})()");
  await pg.click("[data-m=new]"); await wait("!!document.getElementById('bStart')"); await ev("$('sSeed').value='4'; $('sFirst').value='0'; 0");
  await ev(`window.__O = new Promise(ok => { const fin = x => { o.disconnect(); ok(x); }, o = new MutationObserver(() => { const G = [...document.querySelectorAll("#fxLayer .fxg")]; if (G.length < 2) return;
      const A = document.getAnimations().filter(a => a.effect.target && a.effect.target.closest("#fxLayer")); for (const a of A) { a.pause(); a.currentTime = 700; }
      const R = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); }, z = q => +getComputedStyle(document.querySelector(q)).zIndex;
      window.__A = A; fin({ g: G.map(R), n: [...document.querySelectorAll(".fx-moments-nom")].map(R), z: [z("#fxLayer"), z("#fbar")], main: getComputedStyle(document.querySelector("#fbar")).pointerEvents }); });
    o.observe(document.body, { childList: true, subtree: true }); setTimeout(fin, 60000, null); }); 0`);
  await pg.click("#bStart"); const x = await ev("__O"); await pg.screenshot({ path: `${OUT}/ouverture-${w}.png` });
  const dans = r => r[0] >= 0 && r[1] >= 0 && r[2] <= w && r[3] <= h, [a, c] = x ? x.g : [];
  ok(`${T} : ouverture, deux légendes en grand (${x ? x.g.map(r => r[3] - r[1]).join(" et ") : "rien vu"} px), entières, chacune son nom dessous`, !!x && x.g.length === 2 && x.g.every(r => dans(r) && r[3] - r[1] >= h * .24) && a[2] <= c[0] && x.n.length === 2 && x.n.every((r, i) => dans(r) && r[1] >= x.g[i][3]) && x.n[0][2] <= x.n[1][0]);
  ok(`${T} : ouverture devant la main de départ, qui ne prend aucun toucher pendant ce temps (${x && x.z.join(" contre ")})`, !!x && x.z[0] > x.z[1] && x.main === "none");
  await ev("__A.forEach(a => a.finish()); 0"); await wait("!document.querySelector('.fx-moments-nom')", 5000).catch(() => {});
  ok(`${T} : ensuite la main revient, et « Garder ma main » répond`, await ev("(() => { $('bKeep').scrollIntoView({ block: 'center' }); const r = $('bKeep').getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && !!e.closest('#bKeep') && +getComputedStyle($('fbar')).zIndex > +getComputedStyle(document.querySelector('#fxLayer')).zIndex; })()"));
  await cx.close();
}
async function ouvrir(mob, sobre, log) {
  const T0 = (mob ? "téléphone" : "ordinateur") + (sobre ? " sobre" : "");
  const cx = await b.newContext({ ...(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } }), serviceWorkers: "block", reducedMotion: sobre ? "reduce" : "no-preference" });
  const pg = await cx.newPage();
  pg.on("pageerror", e => errs.push(T0 + " : " + String(e)));
  pg.on("console", m => { if (m.type() === "warning" && m.text().startsWith("effet")) warns.push(T0 + " : " + m.text()); });
  await pg.addInitScript(() => { const s = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => s(f, ms === 650 ? 40 : ms, ...a); });
  const ev = s => pg.evaluate(s);
  const wait = async (s, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(40); } throw new Error("attente : " + s); };
  const ready = () => wait("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return !!b&&!b.disabled})()");
  await pg.goto(`http://localhost:${PORT}/train.html`); await ready();
  await ev(`(${SPY})(${JSON.stringify(SECRET)})`);
  /*PANNE*/
  await ev(`window.__E = {}; ${JSON.stringify(EVTS)}.forEach(k => FX.on(k, () => { __E[k] = (__E[k] || 0) + 1; }))`);
  await pg.click("[data-m=new]"); await wait("!!document.getElementById('bStart')");
  await ev(`document.getElementById('sSeed').value='${SEED}'; document.getElementById('sFirst').value='0'; document.getElementById('sLvl').value='1'`);
  await pg.click("#bStart");
  const idle = () => wait("!!(V && !working)");
  // un coup simple : garder, première réponse, « play », sinon « move » vers un battlefield, sinon « pass » / « end »
  const coup = async () => {
    await idle();
    if (await ev("!!document.getElementById('bKeep')")) await pg.click("#bKeep");
    else if (await ev("!!V.ask")) await ev("(async()=>{ await pump(J(T.answer('0'))) })()");
    else await ev(`(async()=>{ const o = V.dec.options, f = k => o.findIndex(x => x.k === k), m = o.findIndex(x => x.k === 'move' && x.loc !== 'base');
      await pump(J(T.act(f('play') >= 0 ? f('play') : m >= 0 ? m : Math.max(0, o.findIndex(x => x.k === 'pass' || x.k === 'end'))))) })()`);
    await idle();
  };
  const poser = async ops => { await ev(`pyExec(${JSON.stringify(JSON.stringify(ops))})`); await ev("(async()=>{ await pump(J(T.step())) })()"); await idle(); };
  const ok = (n, v) => { if (!v) fails++; log.push((v ? "OK   " : "ÉCHEC") + " " + T0 + " : " + n); };
  return { pg, ev, wait, ready, idle, coup, poser, ok };
}

// ce qui reste dans la couche (hors canevas) et les cartes du plateau invisibles qui redeviennent visibles au redessin
async function propre(P, quand) {
  const r = await P.ev(`(async () => {
    const hid = () => [...document.querySelectorAll('#board .card, #stack .card')].filter(e => { if (!e.offsetWidth) return false; let o = 1; for (let x = e; x && x !== document.body; x = x.parentElement) { const s = getComputedStyle(x); o *= +s.opacity; if (x === e && s.visibility !== 'visible') return true; } return o < .2; }).map(e => e.dataset.card || e.dataset.uid || e.className);
    const left = [...document.querySelectorAll('#fxLayer > :not(.fxcv)')].map(e => e.className), before = hid();
    FX.clear(); show(V); await new Promise(r => setTimeout(r, 60));
    const after = hid(); return { left, hidden: before.length > after.length ? before : [] }; })()`);
  P.ok(`${quand} : couche vide 2,5 s après (${r.left.length} reste(s) ${r.left.slice(0, 4).join(", ")})`, r.left.length === 0);
  P.ok(`${quand} : aucune carte du plateau restée invisible (${r.hidden.slice(0, 4).join(", ") || "0"})`, r.hidden.length === 0);
}

async function partie(mob, log) {
  const P = await ouvrir(mob, false, log), { pg, ev, ok } = P, tag = mob ? "tel" : "ordi";
  // 2. évènements sur une vraie partie (graine fixe, 30 décisions au plus)
  let k = 0;
  for (; k < 30; k++) { await P.coup(); if (await ev(`V.winner !== null || ${JSON.stringify(WANT)}.every(e => __E[e])`)) break; }
  const E = await ev("__E"), miss = WANT.filter(e => !E[e]);
  ok(`évènements en ${k + 1} décisions contre l'IA débutante (${miss.length ? "manquent : " + miss.join(", ") : "tous arrivés"}), « over » absent en cours de partie`, !miss.length && !E.over);
  const same = async quand => { const r = await ev(`(() => { const a = JSON.stringify(__E), n = __W.added; show(V); show(V); return [a === JSON.stringify(__E), __W.added - n]; })()`); ok(`${quand} : redessiner la même vue n'émet rien et n'ajoute rien à la couche (${r[1]})`, r[0] && r[1] === 0); };
  await same("en partie");
  // 3. propreté après le dernier coup
  await pg.waitForTimeout(2500);
  await propre(P, "après le dernier coup");

  // 1. survie au redessin
  await P.poser([{ as: "MW", op: ["board", "me", "Mournful Witness", "base", true] }, ["d_none"]]);
  const u = String(await ev("pyGet('MW')"));
  const survie = () => ev(`(async () => {
    const get = () => FX.unit('${u}'), bf = () => FX.zone('bf', 0), sl = ms => new Promise(r => setTimeout(r, ms)); FX.clear();
    const el0 = get(); if (!el0) return null;
    FX.anim(get, [{ translate: '0 0' }, { translate: '0 8px' }], { duration: 3000 }); fxCls(get, 'fx-in'); fxCls(bf, 'fx-conq');
    await sl(150); show(V); const n1 = get() !== el0; await sl(60); show(V);
    const elapsed = a => a.currentTime - a.effect.getTiming().delay, el = get(), an = el.getAnimations();
    const css = an.find(a => a.animationName === 'fxIn'), js = an.find(a => !a.animationName), c = bf().getAnimations({ subtree: true }).find(a => a.animationName === 'obsConq');   // liseré de conquête, sur ::after
    return { neuf: n1, cls: el.classList.contains('fx-in') && bf().classList.contains('fx-conq'), in: css ? elapsed(css) : -1, waapi: js ? js.currentTime : -1, conq: c ? elapsed(c) : -1 }; })()`);
  // fx-in dure 450 ms : une mesure tombée après (machine chargée) ne dit rien, on recommence
  let s = await survie(); for (let k = 0; k < 3 && s && s.conq >= 440; k++) { await pg.waitForTimeout(1500); s = await survie(); }
  ok("survie : le redessin a bien remplacé la carte", !!s && s.neuf);
  ok(`survie : FX.anim reprise sur la nouvelle carte, non remise à zéro (${s && Math.round(s.waapi)} ms)`, !!s && s.waapi >= 180);
  ok(`survie : classes de fxCls reprises avec leur avancement (fx-in ${s && Math.round(s.in)} ms, liseré de conquête ${s && Math.round(s.conq)} ms)`, !!s && s.cls && s.in >= 180 && s.conq >= 180);

  // 4. ne gêne pas : effets déclenchés par un état posé, et une carte fantôme de la couche posée sur une carte
  await ev(`(() => { FX.clear(); show(V); window.__V0 = V; window.__V1 = ${FORGE}(structuredClone(V)); window.__P0 = __E.point || 0; })()`);
  await ev(RESET);
  const g = await ev(`(async () => {
    const sl = ms => new Promise(r => setTimeout(r, ms)), bad = [];
    const place = () => [...document.querySelectorAll('#board, #board .half, #board .bf, #board .zone, #board .card, #stack, #track')].map(e => { let x = 0, y = 0; for (let n = e; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return [e.dataset.uid || e.className.split(' ')[0], x, y, e.offsetWidth, e.offsetHeight].join(' '); });
    const hit = () => { for (const e of document.querySelectorAll('#board .card')) { const r = e.getBoundingClientRect(), h = r.width && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (h && h.closest('#fxLayer')) bad.push(h.className || h.tagName); } };
    show(__V1); const avec = place();
    const c = [...document.querySelectorAll('#board .zone .card, #board .bf .card')].find(e => e.offsetWidth); const bx = FX.box(c); const gh = FX.ghost(bx, { back: true }); hit();
    for (const t of [60, 200, 300]) { await sl(t); hit(); }
    const avec2 = place(), lay = getComputedStyle(FX.layer).pointerEvents, wide = document.documentElement.scrollWidth - innerWidth;
    gh.remove(); return { avec, avec2, bad, lay, wide, point: (__E.point || 0) - __P0 }; })()`);
  await pg.screenshot({ path: `${OUT}/effets-${tag}.png` });
  const w = await ev("({ ptr: __W.ptr, wide: __W.wide, added: __W.added })");
  ok(`état posé : les évènements partent (point ${g.point})`, g.point === 1);
  ok(`la couche ne prend aucun clic (pointer-events ${g.lay} ; ${w.added} élément(s) ajouté(s), fautifs : ${[...g.bad, ...w.ptr].slice(0, 3).join(", ") || "0"})`, g.lay === "none" && !g.bad.length && !w.ptr.length);
  ok(`aucun défilement horizontal pendant les effets (${g.wide} px, ${w.wide} image(s))`, g.wide <= 1 && w.wide === 0);
  await pg.waitForTimeout(2000);
  await propre(P, "après les effets de l'état posé");
  const sans = await ev(`(async () => { SET.fx = false; FX.clear(); show(structuredClone(__V1)); await new Promise(r => setTimeout(r, 80));
    const r = [...document.querySelectorAll('#board, #board .half, #board .bf, #board .zone, #board .card, #stack, #track')].map(e => { let x = 0, y = 0; for (let n = e; n; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return [e.dataset.uid || e.className.split(' ')[0], x, y, e.offsetWidth, e.offsetHeight].join(' '); }); SET.fx = true; return r; })()`);
  const diff = a => a.length !== sans.length ? [`${a.length} éléments contre ${sans.length}`] : a.filter((x, i) => x !== sans[i]);
  const d = [...diff(g.avec), ...diff(g.avec2)];
  ok(`mise en page identique avec et sans effets (${sans.length} rectangles${d.length ? ", écarts : " + d.slice(0, 3).join(" | ") : ""})`, !d.length);

  // 6. secret : témoins dans la main et le deck adverses et face cachée, puis une pioche posée, puis un vrai tour adverse
  await ev("(() => { FX.clear(); show(__V0); })()");
  await ev(RESET);
  await P.poser([["hand_clear", "op"], ...[0, 1, 0].map(i => ["card", "op", SECRET[i], "hand"]), ...[0, 1, 0, 1].map(i => ["card", "op", SECRET[i], "deck"]), ["facedown", 1, "op", SECRET[1]], ["d_none"]]);
  const pi = await ev(`(async () => { FX.clear(); const n = __E.draw || 0, v = structuredClone(V); v.log = []; const h = v.st.p[OPP()].hand; h.push(h[0]); v.st.p[OPP()].deck--; __W.added = 0; show(v);
    const imgs = new Set(); for (const t of [30, 120, 200]) { await new Promise(r => setTimeout(r, t)); for (const e of document.querySelectorAll('#fxLayer *:not(.back):not(.back *)')) { const u = getComputedStyle(e).backgroundImage + (e.getAttribute('src') || e.getAttribute('href') || ''); if (u.includes('atlas/') || Object.values(IMG).some(x => u.includes(x))) imgs.add(e.className || e.tagName); } }
    return { draw: (__E.draw || 0) - n, imgs: [...imgs] }; })()`);
  ok(`l'adversaire pioche : aucune image de carte dans la couche (${pi.imgs.join(", ") || "0"})`, pi.draw === 1 && !pi.imgs.length);
  await ev("(async()=>{ FX.clear(); await pump(J(T.step())) })()"); await P.idle();
  const t0 = await ev("V.st.t");
  for (let i = 0; i < 8; i++) {
    if (await ev(`V.winner !== null || (V.st.t > ${t0} && V.dec && V.dec.kind === 'main')`)) break;
    await ev(`(async()=>{ if (V.ask) await pump(J(T.answer('0'))); else await pump(J(T.act(Math.max(0, V.dec.options.findIndex(x => x.k === 'end' || x.k === 'pass'))))) })()`); await P.idle();
  }
  const sec = await ev("({ leak: __W.leak, t: V.st.t })");
  ok(`secret : ni nom ni illustration d'une carte témoin non publique dans la couche, tours ${t0} à ${sec.t} (${[...new Set(sec.leak)].slice(0, 3).join(" ; ") || "0"})`, sec.t > t0 && !sec.leak.length);

  // 7. reprendre un coup
  const undo = async quand => {
    await P.wait("!working && !document.getElementById('bUndo').disabled");
    await ev(`(() => { FX.node('x', 'robot-temoin'); })()`); await ev(RESET);
    const a = await ev("JSON.stringify(__E)");
    await ev("document.getElementById('bUndo').click()"); await P.idle(); await pg.waitForTimeout(150);
    const r = await ev("({ e: JSON.stringify(__E), n: __W.added, fx: __W.fx, left: document.querySelectorAll('#fxLayer > :not(.fxcv)').length })");
    ok(`reprendre ${quand} : aucun évènement, aucune classe fx-, couche vidée (${r.n} ajout(s), ${r.fx.length} classe(s), ${r.left} reste(s))`, r.e === a && !r.n && !r.fx.length && !r.left);
  };
  await undo("un coup");

  // 2 bis. fin de partie : concéder, « over » une seule fois
  await P.wait("!working && canConcede()");
  await ev("(async () => { await concede() })()"); await pg.waitForTimeout(200);
  ok(`fin de partie (concession) : « over » exactement une fois (${await ev("__E.over || 0")})`, await ev("__E.over === 1"));
  await same("partie finie");
  await pg.waitForTimeout(2300);
  await propre(P, "après la fin de partie");
  ok(`« over » toujours une seule fois après redessins (${await ev("__E.over || 0")})`, await ev("__E.over === 1"));
  await undo("la concession");

  // 5. réglages coupés (par le menu ♪) et rechargement
  const coche = id => ev(`(() => { if (!document.getElementById('${id}') || document.getElementById('sonPop').hidden) sonPop(true); const c = document.getElementById('${id}'); c.click(); return c.checked; })()`);
  const eteint = async () => { await ev("(() => { sonPop(false); FX.clear(); show(V); })()"); await ev(RESET);
    await ev(`(async () => { show(${FORGE}(structuredClone(V))); await new Promise(r => setTimeout(r, 400)); })()`);
    return ev("({ n: __W.added, l: document.querySelectorAll('#fxLayer > *').length, fx: [...new Set(__W.fx)], mod: [...new Set(__W.mod)] })"); };
  await P.idle();
  ok("case « Effets de match » décochée dans le menu ♪", await coche("setFx") === false);
  let r = await eteint();
  ok(`effets coupés : rien dans la couche (${r.n} ajout(s), ${r.l} élément(s)), aucune classe de module (${r.mod.join(" ") || "0"})`, !r.n && !r.l && !r.mod.length);
  await coche("setFx"); await coche("setAnim");
  r = await eteint();
  ok(`animations des cartes coupées : aucune classe fx- (${r.fx.join(" ") || "0"}), rien dans la couche (${r.n})`, !r.fx.length && !r.n && !r.l);
  await coche("setAnim"); await coche("setFx");
  await pg.reload(); await P.ready();
  const k2 = await ev("(() => { sonPop(true); return [localStorage.getItem('rbt-fx'), SET.fx, document.getElementById('setFx').checked]; })()");
  ok(`réglage gardé après rechargement (rbt-fx = ${k2[0]}, case ${k2[2] ? "cochée" : "décochée"})`, k2[0] === "0" && k2[1] === false && k2[2] === false);
}

// 5 bis. mode sobre : une vraie partie de quelques coups et l'état posé, rien du tout
// Carte glissée de la main (signalé par l'utilisateur, 2026-12-24 : « l'animation de posage de carte est bizarre ») : elle repartait
// de la main après le lâcher, tournait en vol et disparaissait avant de se poser. Vrai glisser à la souris, chaque image relevée.
async function glisser(log, essai = 1) {
  const P = await ouvrir(false, false, log), { pg, ev, wait } = P;
  const unite = "(() => { const o = V.dec && V.dec.kind === 'main' && V.dec.options.find(o => o.k === 'play' && V.st.p[MEP].hand.some(([u, n]) => String(u) === String(o.src) && CARDS[n].t === 'Unit')); return o ? String(o.src) : null; })()";
  let u = null;
  for (let k = 0; k < 60 && !u; k++) {
    await wait("!!(V && !working)");
    if (await ev("!!document.getElementById('bKeep')")) await pg.click("#bKeep");
    else if (await ev("!!V.ask")) await ev("(async () => { await pump(J(T.answer(JSON.stringify(0)))); })()");
    else if (!(u = await ev(unite))) await ev("(async () => { await pump(J(T.act(Math.max(0, V.dec.options.findIndex(o => o.k === 'pass' || o.k === 'end'))))); })()");
  }
  await pg.waitForTimeout(1500);
  const c = await pg.locator(`#board .half.p0 .hand [data-uid="${u}"]`).boundingBox(), z = await pg.locator("#board .half.p0 .zbase").boundingBox();
  const X = z.x + z.width * .8, Y = z.y + z.height / 2;
  await pg.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await pg.mouse.down(); await pg.mouse.move(X, Y, { steps: 10 }); await pg.waitForTimeout(200);
  // à chaque image après le lâcher : cartes volantes (centre, angle), carte encore visible dans la main, vraie carte visible sur le plateau
  await ev(`window.IMG0 = []; addEventListener("pointerup", () => { const t0 = performance.now(), f = () => { const op = e => { let o = 1; for (; e && e.id !== "board"; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
    const g = [...document.querySelectorAll("#fxLayer .fxg")].map(e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, parseFloat(getComputedStyle(e).rotate) || 0]; }), m = FX.hand("${u}"), b = FX.unit("${u}");
    IMG0.push({ t: performance.now() - t0, g, main: !!m && op(m) > .05, pose: !!b && op(b) > .3 }); if (performance.now() - t0 < 900) requestAnimationFrame(f); }; requestAnimationFrame(f); }, { once: true }); 0`);
  await pg.mouse.up(); await pg.waitForTimeout(1200);
  const I = await ev("IMG0");
  // machine trop chargée pour relever assez d'images : on mesure de nouveau (3 essais). Un mauvais trajet, lui, n'est jamais rejoué.
  if (I.length <= 10 && essai < 3) { await pg.context().close(); return glisser(log, essai + 1); }
  const pl = await ev(`(() => { const r = FX.unit("${u}").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const loin = I.flatMap(i => i.g).filter(([x, y]) => Math.hypot(x - X, y - Y) > Math.hypot(pl[0] - X, pl[1] - Y) + 40);
  P.ok(`carte glissée : le vol part du lâcher et va droit à sa place (${I.length} images, ${loin.length} hors du trajet)`, I.length > 10 && I.some(i => i.g.length) && !loin.length);
  P.ok(`carte glissée : jamais revenue dans la main (${I.filter(i => i.main).length} image(s))`, !I.some(i => i.main));
  P.ok(`carte glissée : visible à chaque image (${I.filter(i => !i.g.length && !i.pose).length} vide(s))`, I.every(i => i.g.length || i.pose));
  const tourne = I.flatMap(i => i.g).filter(([x, y, r]) => Math.abs(r) > 8 && Math.hypot(x - pl[0], y - pl[1]) > 12);
  P.ok(`carte glissée : elle ne se couche qu'une fois à sa place (${tourne.length} image(s) penchées en vol)`, !tourne.length);
}
async function sobre(mob, log) {
  const P = await ouvrir(mob, true, log);
  for (let i = 0; i < 6; i++) await P.coup();
  const r = await P.ev(`(async () => { show(${FORGE}(structuredClone(V))); await new Promise(r => setTimeout(r, 300));
    return { n: __W.added, l: document.querySelectorAll('#fxLayer > *').length, fx: [...new Set(__W.fx)], a: document.getAnimations().filter(a => /^fx/.test(a.animationName || '') || (a.effect.target && a.effect.target.closest('#fxLayer'))).length }; })()`);
  P.ok(`rien du tout (${r.n} ajout(s), ${r.l} élément(s), classes ${r.fx.join(" ") || "0"}, ${r.a} animation(s))`, !r.n && !r.l && !r.fx.length && !r.a);
}

const logs = [[], [], [], [], [], [], [], [], []];
try {
  const res = await Promise.allSettled([partie(false, logs[0]), partie(true, logs[1]), sobre(false, logs[2]), sobre(true, logs[3])]);
  res.push(...await Promise.allSettled([[1400, 900], [393, 851], [375, 667], [851, 393]].map(([w, h], i) => ouverture(w, h, logs[5 + i]))));
  // seul, les autres pages fermées : ce contrôle compte les images affichées pendant le vol (2026-12-26, échecs de la CI sous charge)
  for (const c of b.contexts()) await c.close();
  res.splice(4, 0, ...await Promise.allSettled([glisser(logs[4])]));   // même rang que son journal
  res.forEach((r, i) => { if (r.status === "rejected") { fails++; logs[i].push("ÉCHEC exception : " + (r.reason && r.reason.message || r.reason).split("\n")[0]); } });
} finally { await b.close(); }
logs.flat().forEach(l => console.log(l));
const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
ok("aucune erreur JS (" + errs.slice(0, 3).join(" ; ") + ")", errs.length === 0);
ok("aucun avertissement « effet … » (" + [...new Set(warns)].slice(0, 3).join(" ; ") + ")", warns.length === 0);
console.log(fails ? `${fails} échec(s)` : "tout est vert");
process.exitCode = fails ? 1 : 0;
