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

  // départ vif, arrêt net : la carte arrive encore lancée et s'immobilise d'un coup (le poids vient du temps)
  const tombe = t => t * t * (1.8 - .8 * t);
  // Vol d'une carte. o : name, back (part de dos), flip (se retourne à mi-course), endBack, dur, delay, arc,
  // tilt (inclinaison en marche, degrés), from0 et end (image clé de départ et d'arrivée ajoutées)
  function vol(a, b, o) {
    const dur = o.dur, delay = o.delay || 0, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const arc = o.arc === undefined ? Math.min(tel() ? 30 : 60, d * .18) : o.arc;
    // normale à la marche, tournée vers le haut de l'écran
    let nx = -dy / d, ny = dx / d; if (ny > 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
    const cx = dx / 2 + nx * arc * 2, cy = dy / 2 + ny * arc * 2, sens = Math.abs(dx) > 8 ? Math.sign(dx) : Math.sign(dy) || 1;
    const tilt = o.tilt === undefined ? 6 : o.tilt, s1 = b.w / a.w, r0 = a.rot || 0, r1 = b.rot || 0;
    const frames = face => {
      const F = [];
      for (let i = 0; i <= 10; i++) {
        const k = i / 10, t = tombe(k), u = 1 - t, s = 1 + (s1 - 1) * t, fx = o.flip ? Math.max(.04, Math.abs(1 - 2 * k)) : 1;
        F.push({ offset: k, translate: `${2 * u * t * cx + t * t * dx}px ${2 * u * t * cy + t * t * dy}px`, scale: `${s * fx} ${s}`,
          rotate: (r0 + (r1 - r0) * t + Math.sin(Math.PI * t) * tilt * sens) + "deg", opacity: face === undefined || face === (k >= .5) ? 1 : 0 });
      }
      if (o.from0) Object.assign(F[0], o.from0);
      if (o.end) Object.assign(F[10], o.end);
      return F;
    };
    const go = (back, face) => {
      const nu = !back && o.name && !art(o.name), g = FX.ghost(a, { back, name: o.name, cls: "fx-cartes-g" + (nu ? " noimg" : "") });
      if (nu) g.textContent = o.name;   // carte sans illustration (certains jetons)
      FX.fly(g, frames(face), { duration: dur, delay, easing: "linear" });
    };
    if (o.flip) { go(!!o.back, false); go(!!o.endBack, true); } else go(!!o.back, undefined);
  }

  // --- arrivée en jeu : de la main à sa place ; sans main, posée d'en haut
  FX.on("play", e => {
    if (!FX.full() || (e.many || 1) > 7) return;
    const b = place(FX.unit(e.uid)); if (!b) return;
    const delay = Math.min(rang("play") * 60, 240), s = slot(e.uid), opp = !!e.from?.back;
    let dur;
    if (e.from && !e.token) {
      dur = 380;
      vol({ ...e.from, rot: 0 }, b, { name: e.n, dur, delay, back: opp, flip: opp, arc: tel() ? 30 : 65 });
    } else {
      dur = e.token ? 140 : e.gear ? 200 : 260;
      vol({ ...b, y: b.y - b.h * (e.token || e.gear ? .25 : .9) }, b, { name: e.n, dur, delay, arc: 0, tilt: 0, from0: { opacity: 0, scale: "1.15" } });
    }
    cacher(s, delay + dur); calme(() => FX.unit(e.uid), delay + dur + 80);
  });

  // --- déplacement
  FX.on("move", e => {
    if (!FX.full() || !e.from) return;
    const b = place(FX.unit(e.uid)); if (!b || Math.hypot(b.x - e.from.x, b.y - e.from.y) < 6) return;
    const delay = Math.min(rang("move") * 50, 220), dur = 420;
    vol({ ...e.from }, b, { name: e.n, dur, delay, tilt: tel() ? 5 : 7 });
    cacher(slot(e.uid), delay + dur); calme(() => FX.unit(e.uid), delay + dur);
  });

  // --- équipement : se glisse derrière l'unité
  FX.on("attach", e => {
    if (!FX.full()) return;
    const b = place(FX.unit(e.uid)); if (!b) return;
    const bande = () => { const s = FX.unit(e.uid)?.closest(".slot"); return s && [...s.querySelectorAll(".card.behind")].filter(x => x.dataset.card === e.n).pop(); };
    const g = place(bande()) || { ...b, x: b.x - b.w * .2 }, a = e.from || { ...b, y: b.y - b.h * 1.2 }, dur = 420;
    const visible = !b.rot && g.x < b.x ? Math.max(8, b.x - b.w / 2 - (g.x - g.w / 2)) : 0;   // largeur qui dépasse à gauche
    vol(a, g, { name: e.n, dur, tilt: -8, arc: tel() ? 24 : 45, from0: { clipPath: "inset(0 0% 0 0)" },
      end: visible ? { clipPath: `inset(0 ${(100 - 100 * visible / g.w).toFixed(1)}% 0 0)` } : { opacity: 0 } });
    cacher(bande, dur);
  });

  // --- sortie du plateau : main (retour en cloche), bannies (mise de travers), deck (face cachée)
  // `cible` : élément de main qui attend la carte
  function versMain(r, cible) {
    const moi = r.pid === MEP, el = cible && cible(), b = el ? place(el) : FX.box(FX.zone("hand", r.pid));
    if (!b) return;
    const fin = el ? b : { ...b, w: r.from.w * .7, h: r.from.h * .7, rot: 0 }, dur = 440;
    vol(r.from, fin, { name: r.n, dur, delay: r.delay, arc: tel() ? 45 : 95, tilt: -10, flip: !moi, endBack: !moi, end: el ? undefined : { opacity: 0 } });
    if (el) { cacher(cible, r.delay + dur); calme(cible, r.delay + dur); }
  }
  FX.on("leave", e => {
    if (!FX.full() || !e.from) return;
    const delay = Math.min(rang("leave") * 70, 210), at = e.at === undefined || e.at === null ? e.pid : e.at, a = e.from;
    if (e.to === "hand") { salve().rendus.push({ n: e.n, pid: at, from: a, delay }); return; }
    if (e.to === "ban") {   // mise à l'écart : elle va se coucher en travers sur la pile des bannies
      const b = FX.box(FX.zone("ban", at)) || FX.box(FX.zone("trash", at)) || { ...a, y: a.y - a.h };
      vol(a, { ...b, rot: 90 }, { name: e.n, dur: 460, delay, arc: tel() ? 20 : 40, tilt: 0 });
      return;
    }
    const b = FX.box(FX.zone("deck", at)); if (!b) return;   // vers le deck : se retourne et glisse dessus
    vol(a, { ...b, rot: 0 }, { name: e.n, dur: 460, delay, flip: true, endBack: true, arc: tel() ? 14 : 26, tilt: 0 });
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
      const delay = i * 90, dur = moi ? 420 : 340;
      vol({ ...deck, rot: 0 }, b, { name: moi ? c.el.dataset.card : "", dur, delay, back: true, flip: moi, endBack: !moi, arc: tel() ? 24 : 50, tilt: 4, from0: { opacity: 0 } });
      cacher(c.get, delay + dur); calme(c.get, delay + dur);
    });
  });

  // --- défausse : la carte tombe sur la pile
  FX.on("discard", e => {
    if (!FX.full() || !e.from) return;
    const b = FX.box(FX.zone("trash", e.pid)); if (!b) return;
    vol({ ...e.from, rot: 0 }, { ...b, rot: 12 }, { name: e.n, dur: 360, delay: Math.min(rang("discard") * 80, 240), arc: tel() ? 30 : 70, tilt: -12 });
  });
})();
