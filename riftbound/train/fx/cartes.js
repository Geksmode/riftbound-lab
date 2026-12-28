// Effets de match, famille « cartes » : arrivée en jeu, déplacement, équipement, sortie (main, bannies, deck), pioche, défausse.
// La vraie carte est seulement rendue invisible le temps du vol (animation sans « fill » final : elle revient toujours).
(() => {
  const tel = () => MOBILE.matches;
  // place réelle d'une carte, sans ses animations d'arrivée et avec son inclinaison d'éventail (box() du socle les compte)
  function place(el) {
    if (!el || !el.isConnected || !el.offsetWidth) return null;
    const a = el.style.animation; el.style.animation = "none";
    const r = el.getBoundingClientRect(), t = getComputedStyle(el).transform, m = new DOMMatrix(t === "none" ? undefined : t);
    const p = el.parentElement, k = p.offsetWidth ? p.getBoundingClientRect().width / p.offsetWidth : 1, s = Math.hypot(m.a, m.b) || 1;
    const b = { x: r.left + r.width / 2, y: r.top + r.height / 2, w: el.offsetWidth * k * s, h: el.offsetHeight * k * s, rot: Math.atan2(m.b, m.a) * 180 / Math.PI };
    el.style.animation = a; return b;
  }
  // masque la vraie carte `get()` pendant ms
  const cacher = (get, ms) => FX.anim(get, [{ opacity: 0 }, { opacity: 0 }], { duration: ms, fill: "backwards" });
  // fait taire fx-in / fx-mv / fx-draw de la vraie carte pendant le vol
  const calme = (get, ms) => FX.anim(get, [{ translate: "0 0", scale: "1", filter: "none" }, { translate: "0 0", scale: "1", filter: "none" }], { duration: ms, fill: "backwards" });
  const slot = uid => () => { const e = FX.unit(uid); return e && (e.closest(".slot") || e); };
  const enMain = uid => () => FX.hand(uid);
  // rang dans la salve en cours (remis à zéro après le rendu)
  let lot = null;
  function salve() {
    if (!lot) { lot = { n: {}, rendus: [] }; const l = lot; queueMicrotask(() => { lot = null; l.rendus.forEach(r => versMain(r, null)); }); }
    return lot;
  }
  const rang = k => { const s = salve(); s.n[k] = (s.n[k] || 0) + 1; return s.n[k] - 1; };

  // Vol d'une carte : droit, vif au départ, freiné à l'arrivée. Une carte qui change de sens (unité qui entre ou finit épuisée) vole
  // droite et ne se couche qu'une fois posée. Rend l'instant (ms) où la vraie carte prend le relais ; la carte volante reste encore
  // TIENT ms dessous, pour qu'aucune image ne soit vide. o : name, back (part de dos), flip (se retourne en route), endBack, dur,
  // delay, arc, from0 et end (image clé de départ et d'arrivée ajoutées)
  const COUCHE = 130, TIENT = 60, freine = t => 1 - Math.pow(1 - t, 3);
  function vol(a, b, o) {
    const delay = o.delay || 0, dx = b.x - a.x, dy = b.y - a.y, arc = o.arc || 0, s1 = b.w / a.w, s2 = b.h / a.h, r0 = a.rot || 0, r1 = b.rot || 0;
    const tourne = Math.abs(r1 - r0) > 45, fin = o.dur + (tourne ? COUCHE : 0), tient = o.end ? 0 : TIENT, D = fin + tient;
    const frames = face => {
      const F = [], voit = back => face === undefined || face === back ? 1 : 0;
      for (let i = 0; i <= 12; i++) {
        const k = i / 12, t = freine(k), fx = o.flip ? Math.max(.04, Math.abs(1 - 2 * k)) : 1;
        F.push({ offset: k * o.dur / D, translate: `${dx * t}px ${dy * t - Math.sin(Math.PI * t) * arc}px`, scale: `${(1 + (s1 - 1) * t) * fx} ${1 + (s2 - 1) * t}`,
          rotate: (tourne ? r0 : r0 + (r1 - r0) * t) + "deg", opacity: voit(k >= .5) });
      }
      const pose = { translate: `${dx}px ${dy}px`, scale: `${s1} ${s2}`, opacity: voit(true) };
      if (tourne) F.push({ ...pose, offset: fin / D, rotate: r1 + "deg" });
      if (tient) F.push({ ...pose, offset: 1, rotate: r1 + "deg" });
      if (o.from0) Object.assign(F[0], o.from0);
      if (o.end) Object.assign(F[F.length - 1], o.end);
      return F;
    };
    const go = (back, face) => {
      const nu = !back && o.name && !art(o.name), g = FX.ghost(a, { back, name: o.name, ex: o.ex, cls: "fx-cartes-g" + (nu ? " noimg" : "") });
      if (nu) g.textContent = o.name;   // carte sans illustration (certains jetons)
      FX.fly(g, frames(face), { duration: D, delay, easing: "linear" });
    };
    if (o.flip) { go(!!o.back, false); go(!!o.endBack, true); } else go(!!o.back, undefined);
    return delay + fin;
  }

  // --- arrivée en jeu : de la main à sa place ; sans main, posée d'en haut
  FX.on("play", e => {
    if (!FX.full() || (e.many || 1) > 7) return;
    const b = place(FX.unit(e.uid)); if (!b) return;
    const delay = Math.min(rang("play") * 60, 240), s = slot(e.uid), opp = !!e.from?.back;
    let t;
    if (e.from && !e.token) {
      // lâchée sur le plateau : elle ne fait que gagner sa place, d'autant plus vite qu'elle est près
      const d = Math.hypot(b.x - e.from.x, b.y - e.from.y), dur = e.from.lache ? Math.max(90, Math.min(200, d * .7)) : 300;
      t = vol({ ...e.from, rot: 0 }, b, { name: e.n, ex: exU(e.uid, e.n, e.pid), dur, delay, back: opp, flip: opp });
    } else t = vol({ ...b, rot: 0, y: b.y - b.h * .25 }, { ...b, rot: 0 }, { name: e.n, ex: exU(e.uid, e.n, e.pid), dur: e.token ? 140 : 200, delay, from0: { opacity: 0 } });
    cacher(s, t); calme(() => FX.unit(e.uid), t + 80);
  });

  // --- déplacement
  FX.on("move", e => {
    if (!FX.full() || !e.from) return;
    const b = place(FX.unit(e.uid)); if (!b || Math.hypot(b.x - e.from.x, b.y - e.from.y) < 6) return;
    const t = vol({ ...e.from }, b, { name: e.n, ex: exU(e.uid, e.n, e.pid), dur: 300, delay: Math.min(rang("move") * 50, 220) });
    cacher(slot(e.uid), t); calme(() => FX.unit(e.uid), t + 80);
  });

  // --- équipement : se glisse derrière l'unité
  FX.on("attach", e => {
    if (!FX.full()) return;
    const b = place(FX.unit(e.uid)); if (!b) return;
    const bande = () => { const s = FX.unit(e.uid)?.closest(".slot"); return s && [...s.querySelectorAll(".card.behind")].filter(x => x.dataset.card === e.n).pop(); };
    const g = place(bande()) || { ...b, x: b.x - b.w * .2 }, a = e.from || { ...b, y: b.y - b.h * 1.2 }, dur = 300;
    const visible = !b.rot && g.x < b.x ? Math.max(8, b.x - b.w / 2 - (g.x - g.w / 2)) : 0;   // largeur qui dépasse à gauche
    vol(a, g, { name: e.n, ex: exU(e.gu, e.n, e.pid), dur, from0: { clipPath: "inset(0 0% 0 0)" },
      end: visible ? { clipPath: `inset(0 ${(100 - 100 * visible / g.w).toFixed(1)}% 0 0)` } : { opacity: 0 } });
    cacher(bande, dur);
  });

  // --- sortie du plateau : main (retour en cloche), bannies (mise de travers), deck (face cachée)
  // `cible` : élément de main qui attend la carte
  function versMain(r, cible) {
    const moi = r.pid === MEP, el = cible && cible(), b = el ? place(el) : FX.box(FX.zone("hand", r.pid));
    if (!b) return;
    const fin = el ? b : { ...b, w: r.from.w * .7, h: r.from.h * .7, rot: 0 }, dur = 320;
    vol(r.from, fin, { name: r.n, ex: exU(r.uid, r.n, r.pid), dur, delay: r.delay, arc: tel() ? 20 : 40, flip: !moi, endBack: !moi, end: el ? undefined : { opacity: 0 } });
    if (el) { cacher(cible, r.delay + dur); calme(cible, r.delay + dur); }
  }
  FX.on("leave", e => {
    if (!FX.full() || !e.from) return;
    const delay = Math.min(rang("leave") * 70, 210), at = e.at === undefined || e.at === null ? e.pid : e.at, a = e.from;
    if (e.to === "hand") { salve().rendus.push({ n: e.n, pid: at, from: a, delay }); return; }
    if (e.to === "ban") {   // mise à l'écart : elle va se coucher en travers sur la pile des bannies
      const b = FX.box(FX.zone("ban", at)) || FX.box(FX.zone("trash", at)) || { ...a, y: a.y - a.h };
      vol(a, { ...b, rot: 90 }, { name: e.n, ex: exU(e.uid, e.n, e.pid), dur: 300, delay });
      return;
    }
    const b = FX.box(FX.zone("deck", at)); if (!b) return;   // vers le deck : se retourne et glisse dessus
    vol(a, { ...b, rot: 0 }, { name: e.n, ex: exU(e.uid, e.n, e.pid), dur: 320, delay, flip: true, endBack: true });
  });

  // --- pioche : du deck à la main, l'une après l'autre
  FX.on("draw", e => {
    if (!FX.full()) return;
    const s = salve(), moi = e.pid === MEP;
    let cibles;
    if (moi) cibles = e.uids.map(u => ({ get: enMain(u), el: FX.hand(u) })).filter(c => c.el);
    else {
      const sel = "#board .half.p1 .hand > .card", all = document.querySelectorAll(sel).length;
      cibles = [...Array(Math.min(e.n, all))].map((_, i) => { const k = all - Math.min(e.n, all) + i, get = () => document.querySelectorAll(sel)[k]; return { get, el: get() }; });
    }
    // cartes revenues du plateau : elles ne sortent pas du deck
    s.rendus = s.rendus.filter(r => {
      if (r.pid !== e.pid) return true;
      const i = moi ? cibles.findIndex(c => c.el.dataset.card === r.n) : cibles.length - 1;
      if (i < 0) return true;
      versMain(r, cibles.splice(i, 1)[0].get); return false;
    });
    const deck = FX.box(FX.zone("deck", e.pid)); if (!deck) return;
    cibles.slice(0, 4).forEach((c, i) => {
      const b = place(c.el); if (!b) return;
      const delay = i * 90, dur = moi ? 340 : 300;
      vol({ ...deck, rot: 0 }, b, { name: moi ? c.el.dataset.card : "", ex: moi ? c.el.dataset.ex : undefined, dur, delay, back: true, flip: moi, endBack: !moi, from0: { opacity: 0 } });
      cacher(c.get, delay + dur); calme(c.get, delay + dur);
    });
  });

  // --- défausse : la carte tombe sur la pile
  FX.on("discard", e => {
    if (!FX.full() || !e.from) return;
    const b = FX.box(FX.zone("trash", e.pid)); if (!b) return;
    vol({ ...e.from, rot: 0 }, b, { name: e.n, ex: exU(e.uid, e.n, e.pid), dur: 280, delay: Math.min(rang("discard") * 80, 240), arc: 0 });
  });
})();
