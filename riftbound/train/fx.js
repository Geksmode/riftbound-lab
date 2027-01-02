// Effets de match (2026-12-24) : socle commun, puis un module par famille d'effets (fx/*.js, assemblés par build.sh).
// Rien ne change dans le moteur : on compare la vue affichée et la nouvelle (st), et on en tire des évènements.
//
// Pourquoi un socle : show() reconstruit le plateau (innerHTML) à chaque étape, et une seconde fois à la fin de pump. Une
// animation posée sur une carte était coupée au bout de 10 à 130 ms (mesuré le 2026-12-24 : 86 sur 103). Ici :
//   - FX.anim / FX.cls retrouvent leur élément après chaque rendu et reprennent l'animation là où elle en était ;
//   - les cartes qui volent, éclats et bandeaux vivent dans une couche à part (#fxLayer), que show() ne touche pas.
//
// Règles (docs/wiki/pages/design.md) : aucune lueur ni flou coloré, décor fixe, pas de surtitre en capitales espacées, pas d'émoji ;
// rien en mode sobre (prefers-reduced-motion) ; aucun effet du plateau ne retarde le jeu ni ne prend un clic (seules les scènes le font, et un toucher les passe) ; jamais d'information
// cachée (main de l'adversaire, cartes face cachée). Hasard des tracés : FX.rnd, jamais celui du moteur.
const FX = (() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)");
  const H = {};                 // évènement → fonctions des modules
  let live = [], pre = null, layer = null, seed = 20261224;
  const on = () => SET.anim && !RM.matches && !document.hidden;
  const full = () => on() && SET.fx;      // réglage « Effets de match » (rbt-fx)
  const rnd = (a = 1, b) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; const x = (seed >>> 0) / 4294967296; return b === undefined ? x * a : a + x * (b - a); };
  const css = (n, d) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d;
  const pcol = pid => css(vp(pid) === 0 ? "--akali" : "--leblanc", vp(pid) === 0 ? "#72E2BC" : "#FF8F7E");
  const DOMV = { Fury: "fury", Calm: "calm", Mind: "mind", Body: "body", Chaos: "chaos", Order: "order" };
  // couleur d'encre du premier domaine d'une carte ; couleur du joueur si elle n'en a pas
  const dcol = (n, pid) => { const d = ((CARDS[n] || {}).d || [])[0]; return (d && DOMV[d] && css("--" + DOMV[d])) || pcol(pid); };
  function L() {
    if (!layer) { layer = document.createElement("div"); layer.id = "fxLayer"; layer.setAttribute("aria-hidden", "true"); document.body.appendChild(layer); }
    return layer;
  }
  // position à l'écran d'une carte : centre, taille droite (w, h) et rotation. Le centre vient du rectangle affiché ; la taille, de la
  // taille de mise en page à l'échelle du plateau : le rectangle d'une carte penchée (main en éventail) ou en cours d'animation est faux.
  function box(el) {
    if (!el || !el.isConnected) return null;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return null;
    const g = el.closest(".boardgrid"), k = g ? g.getBoundingClientRect().width / g.offsetWidth * inclEch(el, r.top + r.height / 2) : 1, w = (el.offsetWidth || r.width / k) * k, h = (el.offsetHeight || r.height / k) * k;
    let rot = 0;
    if (el.classList.contains("card")) {
      if (el.closest(".hand")) { const m = new DOMMatrixReadOnly(getComputedStyle(el).transform); rot = Math.round(Math.atan2(m.b, m.a) * 1800 / Math.PI) / 10; }
      else if (r.width > r.height * 1.12 && h > w) rot = 90;
    }
    // unité en tuile (téléphone, image recadrée) : la carte qui vole garde ses proportions
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w, h: el.closest && el.closest(".side.tuiles") && MOBILE.matches ? w * 1.397 : h, rot };
  }
  const E = u => CSS.escape(String(u));
  const unit = u => document.querySelector(`#board .bf [data-uid="${E(u)}"], #board .zone [data-uid="${E(u)}"]`);
  const hand = u => document.querySelector(`#board .half.p0 .hand [data-uid="${E(u)}"]`);
  const half = pid => pid === MEP ? "p0" : "p1";
  const zone = (z, pid) => document.querySelector(z === "bf" ? `#board .bfrow > .bf:nth-child(${pid + 1})`
    : `#board .half.${half(pid)} ` + { deck: ".pl.deck", trash: ".pl.trash", ban: ".pl.ban", hand: ".hand", base: ".zbase", runes: ".zrunes", legend: ".zone.legend", score: ".score" }[z]);
  const top = () => document.querySelector("#stack .sitem.top .card");

  // --- animations liées à un élément du plateau : `get` est une FONCTION qui le retrouve après un rendu
  function anim(get, frames, opts) {
    const o = typeof opts === "number" ? { duration: opts } : { ...opts }, x = { get, frames, o, t0: performance.now(), el: null, a: null };
    x.end = x.t0 + (o.delay || 0) + o.duration * (o.iterations || 1) + 20;
    bind(x); live.push(x); return x;   // une image clé invalide lève ici, elle ne reste pas dans la file
  }
  function bind(x) {
    const el = x.get(); if (!el || el === x.el) return;
    x.el = el;
    if (x.cls) {
      el.classList.remove(x.cls); void el.offsetWidth; el.classList.add(x.cls);
      const t = performance.now() - x.t0 - x.delay; el.style.animationDelay = -t + "ms";
      clearTimeout(x.tm); x.tm = setTimeout(() => { el.classList.remove(x.cls); el.style.animationDelay = ""; fxArrows(); }, Math.max(0, x.end - performance.now()));
    } else { x.a = el.animate(x.frames, x.o); x.a.currentTime = performance.now() - x.t0; x.a.onfinish = () => fxArrows(); }
  }
  // même chose avec une classe CSS (.fx-in…) ; dur : durée de son animation
  function cls(get, c, dur, delay = 0) {
    const el0 = get(); if (!el0) return;
    live = live.filter(x => !(x.cls === c && x.el === el0));
    const x = { get, cls: c, delay, t0: performance.now(), end: performance.now() + delay + dur, el: null }; live.push(x); bind(x);
  }
  // réglage coupé ou mode sobre entre-temps : rien ne reprend
  function rebind() { if (!SET.anim || RM.matches) { live = []; return; } const t = performance.now(); live = live.filter(x => x.end > t); live.forEach(bind); }

  // --- objets de la couche d'effets
  // carte qui n'est plus (ou pas encore) sur le plateau ; b : box() ; o.back : dos ; o.name ; rendue centrée sur (0,0) de b
  function ghost(b, o = {}) {
    const e = document.createElement("div"); e.className = "fxg card" + (o.back ? " back" : "") + (o.cls ? " " + o.cls : "");
    e.style.cssText = `left:${b.x - b.w / 2}px;top:${b.y - b.h / 2}px;width:${b.w}px;height:${b.h}px;rotate:${b.rot || 0}deg;` + (o.back ? "" : artHD(o.name || "", artEx(o.name, o.ex)));
    L().appendChild(e); return e;
  }
  function node(html, c = "", style = "") { const e = document.createElement("div"); e.className = "fxn " + c; e.style.cssText = style; e.innerHTML = html; L().appendChild(e); return e; }
  // joue une animation sur un élément de la couche puis le retire
  function fly(e, frames, opts) {
    const o = { fill: "both", ...(typeof opts === "number" ? { duration: opts } : opts) }, a = e.animate(frames, o);
    const rm = () => e.remove(); a.onfinish = rm; a.oncancel = rm; setTimeout(rm, (o.delay || 0) + o.duration * (o.iterations || 1) + 400);
    return a;
  }
  // image clé qui amène un ghost créé sur la boîte `a` à la boîte `b`
  const at = (a, b, x = {}) => ({ translate: `${b.x - a.x}px ${b.y - a.y}px`, scale: String(b.w / a.w), rotate: (b.rot || 0) + "deg", ...x });

  // --- scènes plein écran (tournoi : légendes face à face, pièce, battlefields révélés, résultat de ronde). Elles se jouent
  // l'une après l'autre, au-dessus des fenêtres ; un toucher ou une touche passe la scène (et n'atteint rien dessous). Elles ne font
  // que montrer un résultat déjà connu et déjà écrit dans la page. SC[nom] = (racine, données) => durée en ms.
  const SC = {}; let sceneQ = Promise.resolve(), sceneN = 0, sceneGen = 0;
  function scene(k, e = {}) {
    if (!SC[k] || !full()) return Promise.resolve();
    sceneN++; const gen = sceneGen;
    return sceneQ = sceneQ.then(() => gen !== sceneGen || !full() ? null : new Promise(done => joue(k, e, done))).finally(() => { sceneN--; });
  }
  function joue(k, e, done) {
    const root = document.createElement("div"), sons = [], t0 = performance.now(), KEYS = ["keydown", "keyup"];
    let tm = 0, out = false;
    root.className = "fxscene fx-sc-" + k; root.setAttribute("aria-hidden", "true");
    root.son = (n, ms, vol) => { if (!out) sons.push(SFX.cue(n, ms, vol)); };
    // saute : passée par le joueur ou arrêtée, ses sons se coupent aussi
    const end = saute => {
      if (out) return;
      out = true; clearTimeout(tm); KEYS.forEach(x => removeEventListener(x, touche, true));
      try { if (saute) sons.forEach(f => f()); root.getAnimations({ subtree: true }).forEach(a => a.cancel()); }
      finally { voile(root); done(); }   // quoi qu'il arrive : la table attend la fin (FX.idle)
    };
    const mange = ev => { ev.preventDefault(); ev.stopImmediatePropagation(); };
    const touche = ev => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || /^F\d+$/.test(ev.key)) return;   // raccourcis du navigateur
      mange(ev);
      if (ev.type === "keydown" && !ev.repeat) { end(true); addEventListener("keyup", mange, { capture: true, once: true }); }
    };
    root.fxEnd = () => end(true);
    root.addEventListener("click", ev => {
      ev.stopPropagation();
      if (performance.now() - t0 >= 250) end(true);   // avant : second toucher d'un double appui, il ne saute pas cette scène aussi
    });
    KEYS.forEach(x => addEventListener(x, touche, true)); document.body.appendChild(root);
    let d = 0; try { d = SC[k](root, e) || 0; } catch (err) { console.warn("effet scène " + k, err); }
    if (d) tm = setTimeout(end, Math.min(d, 5000), false); else end(false);
  }
  // scène finie : un voile transparent garde sa place 350 ms, pour qu'un toucher de trop n'atteigne pas un bouton dessous
  function voile(root) { root.className = "fxvoile"; root.innerHTML = ""; setTimeout(() => root.remove(), 350); }
  RM.addEventListener("change", () => { if (RM.matches) { sceneStop(); clear(); } });
  const sceneStop = () => { sceneGen++; document.querySelectorAll(".fxscene").forEach(x => x.fxEnd && x.fxEnd()); };

  // --- carte glissée : au lâcher, elle reste où le joueur l'a posée jusqu'à la réponse du moteur, et son vol part de là (pas de la main)
  let lache = null;
  const poser = () => { if (lache) { lache.g.remove(); lache = null; } };
  let tenue = null;
  addEventListener("pointerup", () => {   // capture : avant le gestionnaire de la page, qui retire la carte tenue
    tenue = null; if (typeof drag === "undefined" || !drag || !drag.on || !drag.g || !full()) return;
    const uid = String(drag.src), el = hand(uid), r = drag.g.getBoundingClientRect(); if (!el || !r.width) return;
    tenue = { uid, n: el.dataset.card, b: { x: r.left + r.width / 2, y: r.top + r.height / 2, w: drag.w, h: drag.h, rot: 0 } };
  }, true);
  addEventListener("pointerup", () => {   // même évènement, après lui : aucune image entre les deux
    const l = tenue; tenue = null;
    if (!l || !working) return;   // rien n'est joué (cible à choisir, coup refusé) : la carte est revenue dans la main
    poser(); l.g = ghost(l.b, { name: l.n, ex: exU(l.uid, l.n, MEP) }); lache = l; anim(() => hand(l.uid), [{ opacity: 0 }, { opacity: 0 }], 600);
    setTimeout(() => { if (lache === l) poser(); }, 600);
  });

  // --- évènements
  const listen = (k, f) => { (H[k] = H[k] || []).push(f); };
  function emit(k, e = {}) { (H[k] || []).forEach(f => { try { f(e); } catch (err) { console.warn("effet " + k, err); } }); return (H[k] || []).length > 0; }
  // avant le rendu : place de chaque carte affichée (elles vont être remplacées)
  function before() {
    pre = null; moi = MEP; if (!on() || !V || !V.st) return;
    const P = { u: new Map(), hand: new Map(), opp: [], ch: [] };
    for (const el of document.querySelectorAll("#board .bf [data-uid], #board .zone [data-uid]")) { const b = box(el); if (b) P.u.set(el.dataset.uid, b); }
    for (const el of document.querySelectorAll("#board .half.p0 .hand [data-uid]")) { const b = box(el); if (b) P.hand.set(el.dataset.uid, { ...b, n: el.dataset.card }); }
    for (const el of document.querySelectorAll("#board .half.p1 .hand > .card")) { const b = box(el); if (b) P.opp.push(b); }
    for (const el of document.querySelectorAll("#stack .sitem")) P.ch[+el.dataset.ch] = box(el.querySelector(".card"));
    pre = P;
  }
  function objs(st) {
    const m = new Map(), add = (x, z, pid, g) => m.set(String(x.u), { x, z, pid, g });
    st.bfs.forEach((b, i) => { b.u.forEach(x => add(x, "b" + i, x.c)); (b.g || []).forEach(x => add(x, "b" + i, x.c, true)); });
    st.p.forEach((p, k) => { p.base.forEach(x => add(x, "p" + k, k)); p.gear.forEach(x => add(x, "p" + k, k, true)); });
    return m;
  }
  const count = (xs, n) => xs.reduce((a, x) => a + (x === n), 0);
  // zone où est allée une carte sortie du plateau (un jeton cesse d'exister)
  function whither(A, B, n, own) {
    for (const pid of own === undefined ? [0, 1] : [own, 1 - own]) {
      if (count(B.p[pid].trash, n) > count(A.p[pid].trash, n)) return { to: "trash", at: pid };
      if (count(B.p[pid].ban || [], n) > count(A.p[pid].ban || [], n)) return { to: "ban", at: pid };
      if (B.p[pid].hand.length > A.p[pid].hand.length) return { to: "hand", at: pid };
      if (B.p[pid].deck > A.p[pid].deck) return { to: "deck", at: pid };
    }
    return { to: null, at: own };
  }
  // après le rendu : évènements entre l'état affiché `A` et le nouveau `B` (mêmes numéros de joueur que le moteur)
  function run(A, v) {
    const B = v.st, P = pre; pre = null;
    if (!A || !P || !on() || moi !== MEP) return;   // P absent : même vue redessinée (fin de pump, réglage), rien de neuf
    const a = objs(A), b = objs(B), over = v.winner !== null && v.winner !== undefined;
    // tour, showdown et combat
    if (B.t !== A.t || B.tp !== A.tp) emit("turn", { t: B.t, pid: B.tp, mine: B.tp === MEP });
    const sa = A.sd, sb = B.sd;
    if (sb && (!sa || sa.bf !== sb.bf || (sb.combat && !sa.combat))) emit("showdown", { bf: sb.bf, combat: !!sb.combat, atk: sb.a });
    // chaîne : éléments résolus, puis ajoutés ; ce qui n'a pas bougé en bas (k) et en haut (s) n'émet rien, même si un élément part du milieu
    const ca = A.chain || [], cb = B.chain || [], same = (x, y) => x && y && x.n === y.n && x.c === y.c && x.k === y.k;
    let k = 0; while (k < ca.length && k < cb.length && same(ca[k], cb[k])) k++;
    let s = 0; while (s < ca.length - k && s < cb.length - k && same(ca[ca.length - 1 - s], cb[cb.length - 1 - s])) s++;
    for (let i = ca.length - 1 - s; i >= k; i--) { const n = cardFor(ca[i].n) || ca[i].n; emit("resolve", { n, src: ca[i].src, pid: ca[i].c, kind: ca[i].k, to: [0, 1].some(p => count(B.p[p].ban || [], n) > count(A.p[p].ban || [], n)) ? "ban" : "trash", tg: (ca[i].tg || []).map(String), from: P.ch[i] || null, boxes: P.u }); }
    const gone = [...P.hand].filter(([u]) => !B.p[MEP].hand.some(h => String(h[0]) === u));   // cartes parties de ta main
    // le moteur peut retirer la carte de la main une étape avant de la poser : on garde sa place jusqu'au tour suivant
    if (B.t !== A.t) { late = []; lateOpp = []; }
    const leave = n => { const i = gone.findIndex(([, h]) => h.n === n); if (i >= 0) return gone.splice(i, 1)[0][1]; const j = late.findIndex(h => h.n === n); return j < 0 ? null : late.splice(j, 1)[0]; };
    for (let i = A.p[OPP()].hand.length - B.p[OPP()].hand.length; i > 0 && P.opp.length; i--) lateOpp.push({ ...P.opp[P.opp.length >> 1], back: true });
    const pris = n => { const h = leave(n); return h && lache && lache.n === n ? { ...h, ...lache.b, lache: true } : h; };
    const fromHand = (n, pid) => pid === MEP ? pris(n) : lateOpp.shift() || null;
    for (let i = k; i < cb.length - s; i++) { const n = cardFor(cb[i].n) || cb[i].n; emit("cast", { i, n, src: cb[i].src, pid: cb[i].c, kind: cb[i].k, tg: (cb[i].tg || []).map(String), from: cb[i].k === "spell" ? fromHand(n, cb[i].c) : null }); }
    // cartes du plateau
    const news = [...b].filter(([u]) => !a.has(u)), outs = [...a].filter(([u]) => !b.has(u));
    const att = u => [...b].find(([w, o]) => a.has(w) && (o.x.g || []).length > (a.get(w).x.g || []).length && (o.x.g || []).includes(u));
    for (const [u, o] of news.slice(0, 10)) { const from = o.x.t ? null : fromHand(o.x.n, o.pid); emit("play", { uid: u, n: o.x.n, pid: o.pid, z: o.z, gear: !!o.g, token: !!o.x.t, from, many: news.length }); }
    for (const [u, o] of outs.slice(0, 12)) {
      const w = o.g ? att(o.x.n) : null, bx = P.u.get(u) || null;
      if (w) { emit("attach", { uid: w[0], gu: u, n: o.x.n, pid: o.pid, from: bx }); continue; }
      const d = o.x.t ? { to: null, at: o.pid } : whither(A, B, o.x.n, o.pid);
      emit(d.to === "trash" || d.to === null ? "death" : "leave", { uid: u, n: o.x.n, pid: o.pid, z: o.z, gear: !!o.g, token: !!o.x.t, from: bx, combat: !!(sa && sa.combat && o.z === "b" + sa.bf), ...d });
    }
    for (const [u, o] of b) {
      const q = a.get(u); if (!q) continue; const e = { uid: u, n: o.x.n, pid: o.pid }, x = o.x, y = q.x;
      if (o.z !== q.z) emit("move", { ...e, a: q.z, z: o.z, from: P.u.get(u) || null });
      if ((x.d || 0) > (y.d || 0)) emit("damage", { ...e, d: x.d - (y.d || 0), left: x.m == null ? null : x.m - x.d, combat: !!(sa && sa.combat && q.z === "b" + sa.bf) });
      else if ((x.d || 0) < (y.d || 0)) emit("heal", { ...e, d: y.d - (x.d || 0) });
      if (x.m != null && y.m != null && x.m !== y.m) emit("might", { ...e, by: x.m - y.m });
      if (!!x.x !== !!y.x && o.z === q.z) emit(x.x ? "exhaust" : "ready", e);
      if (x.s && !y.s) emit("stun", e);
      if (x.e && !y.e) emit("empower", e);
      if ((x.bf || 0) > (y.bf || 0)) emit("buff", { ...e, by: x.bf - (y.bf || 0) });
    }
    // mains et runes
    const drawn = B.p[MEP].hand.map(h => String(h[0])).filter(u => !A.p[MEP].hand.some(h => String(h[0]) === u));
    if (drawn.length) emit("draw", { pid: MEP, uids: drawn, n: drawn.length });
    const od = B.p[OPP()].hand.length - A.p[OPP()].hand.length; if (od > 0) emit("draw", { pid: OPP(), uids: [], n: od });
    gone.forEach(([u, h]) => { if (count(B.p[MEP].trash, h.n) > count(A.p[MEP].trash, h.n) && !ca.some(c => c.n === h.n)) emit("discard", { pid: MEP, uid: u, n: h.n, from: h }); else late.push(h); });
    [0, 1].forEach(p => {
      const x = A.p[p].runes, y = B.p[p].runes, rd = r => r.filter(s => !s.endsWith("x")).length;
      if (x.join() !== y.join()) emit("runes", { pid: p, added: Math.max(0, y.length - x.length), recycled: Math.max(0, x.length - y.length), spent: y.length === x.length ? Math.max(0, rd(x) - rd(y)) : 0, a: x, b: y });
      if (!!A.p[p].leg.e !== !!B.p[p].leg.e && B.p[p].leg.e) emit("empower", { uid: null, legend: true, n: B.p[p].leg.n, pid: p });
      if ((B.p[p].xp || 0) > (A.p[p].xp || 0)) emit("xp", { pid: p, by: B.p[p].xp - (A.p[p].xp || 0) });
    });
    if (sa && (!sb || sb.bf !== sa.bf)) emit("sdend", { bf: sa.bf, combat: !!sa.combat, atk: sa.a, pid: B.bfs[sa.bf] ? B.bfs[sa.bf].c : null });
    B.bfs.forEach((x, i) => { const y = A.bfs[i]; if (y && x.c !== y.c && x.c !== null && x.c !== undefined) emit("conquer", { bf: i, pid: x.c, was: y.c === undefined ? null : y.c, n: x.n }); });
    B.pts.forEach((p, i) => { if (p > A.pts[i]) emit("point", { pid: i, by: p - A.pts[i], total: p, goal: B.v, match: p === B.v - 1 && A.pts[i] < p }); });
    if (over && !(V0 && V0.winner !== null && V0.winner !== undefined)) emit("over", { winner: v.winner, won: v.winner === MEP, pts: B.pts });
    poser();   // les modules ont repris la carte lâchée
  }
  let moi = 0, V0 = null, late = [], lateOpp = [];   // vue affichée avant (posée par show) ; cartes parties d'une main, pas encore posées
  function clear() { live.forEach(x => { if (x.a) x.a.cancel(); }); live = []; pre = null; lache = null; late = []; lateOpp = []; if (layer) layer.innerHTML = ""; }
  return { on: listen, emit, before, run, rebind, clear, active: on, full, rnd, css, pcol, dcol, box, unit, hand, zone, top, anim, cls, ghost, node, fly, at, SC, scene, sceneStop, idle: () => sceneQ, get scenes() { return sceneN; }, get layer() { return L(); }, set prev(v) { V0 = v; }, get n() { return layer ? layer.childElementCount : 0; }, H };
})();
