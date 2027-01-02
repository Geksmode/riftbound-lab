// ---------- rendu des états
function decorate() {
  document.querySelectorAll("#board .drop-ok, #board .drop-hover, #board .picked, #board .staged, #board .isel").forEach(x => { x.classList.remove("drop-ok", "drop-hover", "picked", "staged", "isel"); delete x.dataset.n; });
  const active = V && (V.dec || V.ask) && !working;
  if (!active) { mode = null; sel = null; }
  if (sel !== null && !mode) { const el = srcEl(sel); if (el) el.classList.add("isel"); }
  // téléphone : une carte touchée allume tout de suite ses zones et ses cibles ; en toucher une joue le coup (dropAt)
  if (sel !== null && !mode && active && MOBILE.matches) for (const o of optsFor(sel)) {
    const on = o.k === "move" ? [zoneEl(o.loc)] : hasT(o) ? o.t1.map(unitEl) : o.loc !== null && o.loc !== undefined && !hasMv(o) ? [zoneEl(o.loc)] : [];
    on.forEach(x => x && x.classList.add("drop-ok"));
  }
  if (mode && mode.type === "list" && MOBILE.matches) listZones().forEach((i, z) => { const x = zoneEl(z); if (x) x.classList.add("drop-ok"); });
  if (mode && mode.type === "target") {
    const ph = tPhase();
    if (ph === "t1") targetable().forEach(u => { const x = unitEl(u); if (x) x.classList.add("drop-ok"); });
    if (ph === "mover") moverSet().forEach(u => { const x = unitEl(u); if (x) x.classList.add("drop-ok"); });
    if (ph === "exh") exhVals().forEach(u => { const x = u !== "" && unitEl(u); if (x) x.classList.add(u === mode.X ? "staged" : "drop-ok"); });
    if (ph === "dest" || ph === "done") destSet().forEach(z => { const x = zoneEl(z); if (x) x.classList.add(z === mode.D ? "drop-hover" : "drop-ok"); });
    if (mode.M !== null) { const x = unitEl(mode.M); if (x) { x.classList.add("staged"); } }
    mode.P.forEach((u, k) => { const x = unitEl(u); if (x) { x.classList.add("picked"); x.dataset.n = (x.dataset.n ? x.dataset.n + "+" : "") + (k + 1); } });
    const se = srcEl(mode.src); if (se) se.classList.add("isel");
  }
  if (mode && mode.type === "bf") { bfSet().forEach(z => { const x = zoneEl(z); if (x) x.classList.add("drop-ok"); }); const se = srcEl(mode.src); if (se) se.classList.add("isel"); }
  if (mode && mode.type === "ask") {
    (mode.a.uids || []).forEach((u, i) => { if (u === null) return; const x = srcEl(u); if (x) { x.classList.add(i === mode.pick ? "picked" : "drop-ok"); if (i === mode.pick) x.dataset.n = "✓"; } });
    (mode.a.zs || []).forEach((z, i) => { if (z === null) return; const x = zoneEl(z); if (x) x.classList.add(i === mode.pick ? "drop-hover" : "drop-ok"); });
    const se = mode.a.src !== null && mode.a.src !== undefined ? srcEl(mode.a.src) : null; if (se) se.classList.add("isel");
  }
  if (mode && mode.type === "move") {
    mode.units.forEach(u => { const x = unitEl(u); if (x) x.classList.add("staged"); });
    moveDests(mode.units).forEach(z => { const x = zoneEl(z); if (x) x.classList.add("drop-ok"); });
  }
  if (sel !== null && !mode && active) { $("pop").innerHTML = popHTML(); kbTag(); placePop(); } else $("pop").hidden = true;
  pvAsk();
  const paie = !!(mode && mode.type === "ask" && /^pay_/.test(mode.a.kind || "")), undo = $("bUndo").disabled || $("bUndo").hidden ? "" : `<button id="fUndo" aria-label="Reprendre" title="Reprendre">↶</button>`;
  const ask = MOBILE.matches && active && !paie && mode && (mode.type === "ask" && mode.a.kind !== "mulligan" || mode.type === "list"), fb0 = fbarHTML();
  const fb = ask && fb0 ? tiroirHTML(fb0, undo) : fb0 && paie && MOBILE.matches ? fb0 + undo : fb0; $("fbar").innerHTML = fb; $("fbar").hidden = !fb; kbTag();
  $("fbar").classList.toggle("tiroir", !!(ask && fb)); $("fbar").classList.toggle("plie", !!(ask && fb && PLIE === V));
  if (ask && fb) $("fbar").scrollTop = 0;
  // téléphone : une seule ligne à la place de la barre de commande, rien du plateau n'est couvert
  $("fbar").classList.toggle("ligne", !!(fb && MOBILE.matches && mode && (["move", "target", "bf"].includes(mode.type) || paie)));
  document.body.classList.toggle("mainde", !!(fb && mode && mode.type === "ask" && mode.a.kind === "mulligan"));
  { const b = document.querySelector(".topbar").getBoundingClientRect(); $("fbar").style.setProperty("--tb", (b.width > innerWidth / 2 && b.bottom < innerHeight / 3 ? Math.round(b.bottom) : 0) + "px"); }   // la barre du haut (Menu, Journal) reste à portée
  placeFloat();
  drawArrows();
}

// Téléphone : une question est un tiroir en bas ; ▾ le replie pour regarder le plateau (on peut aussi y répondre en touchant
// une carte allumée), ↶ annule le coup comme le bouton de la barre qu'il recouvre.
let PLIE = null;   // vue dont la question est repliée
const tiroirHTML = (h, undo) => `<div class="tirb">${undo}<button id="fPli">${PLIE === V ? "Répondre" : "▾ Plateau"}</button></div>${h}`;
// Variantes qui ne diffèrent que par la zone (Charm : où va la cible ?) : zone → coup.
function listZones() {
  const z = new Map(); if (!mode.cands.every(o => o.loc !== null && o.loc !== undefined)) return z;
  mode.cands.forEach(o => z.set(S(o.loc), o.i)); return z.size === mode.cands.length ? z : new Map();
}

// ---------- toucher
// Téléphone : une main serrée (moins de 44 px visibles par carte, en pratique plus de 8 cartes) s'ouvre en grand au
// premier toucher ; on la fait défiler du doigt, on touche une carte (ses actions) ou on la glisse vers le plateau.
function handDense() {
  const h = document.querySelector("#board .half.p0 .hand"); if (!h || !MOBILE.matches) return false;
  const cs = [...h.querySelectorAll(":scope > .card")]; if (cs.length < 2) return false;
  return (h.clientWidth - cs[0].offsetWidth) / (cs.length - 1) < 50;
}
function setHandOpen(on) {
  HANDOPEN = !!on;
  const h = document.querySelector("#board .half.p0 .hand"); if (h) h.classList.toggle("open", HANDOPEN);
}
// Téléphone : une base serrée (une carte cachée d'au moins un cinquième par sa voisine) s'ouvre de même au premier
// toucher, en grande rangée qui défile au doigt, au-dessus de sa moitié de plateau ; on y touche ou glisse ses cartes.
// Elle reste ouverte pendant un ciblage, un déplacement préparé ou une question ; elle se ferme après un coup, au
// bouton « Fermer » ou en touchant ailleurs.
function baseDense(z) {
  if (!z || !MOBILE.matches || z.classList.contains("open")) return false;
  const ss = [...z.querySelectorAll(":scope > .slot")].map(x => x.getBoundingClientRect());
  return ss.some((r, k) => k > 0 && r.left - ss[k - 1].left < .8 * ss[k - 1].width);
}
function setBaseOpen(pid) {
  if (pid === BASEOPEN) return;
  BASEOPEN = pid;
  if (pid !== null) setHandOpen(false);
  document.querySelectorAll("#board .bhead").forEach(x => x.remove());
  document.querySelectorAll("#board .zbase").forEach(z => {
    const on = pid !== null && +z.dataset.bz === pid; z.classList.toggle("open", on);
    if (on) z.insertAdjacentHTML("afterend", bheadHTML(pid, z.querySelectorAll(":scope > .slot").length));
  });
  if (V) decorate();
}
document.addEventListener("click", e => {
  if (noClick) { noClick = false; return; }
  if (MOBILE.matches && !e.target.closest("#pop, #fbar, #zoom, #hpop, #fpop, #modal")) {
    const inHand = e.target.closest("#board .half.p0 .hand");
    if (inHand && !HANDOPEN && handDense()) { setBaseOpen(null); setHandOpen(true); Z.hidden = true; return; }
    if (!inHand && HANDOPEN && !(mode && mode.type === "target")) setHandOpen(false);
    const inBase = e.target.closest("#board [data-bz]");
    if (e.target.closest("#board [data-bclose]")) { setBaseOpen(null); Z.hidden = true; return; }
    if (inBase && !inBase.classList.contains("drop-ok") && baseDense(inBase)) {   // allumée comme destination : la toucher y va, elle ne s'ouvre pas
       setBaseOpen(+inBase.dataset.bz); Z.hidden = true; return; }
    if (!inBase && BASEOPEN !== null && !(mode && ["target", "move", "ask"].includes(mode.type))) setBaseOpen(null);
  }
  if (e.target.closest("#zoom") && MOBILE.matches) { Z.hidden = true; return; }   // l'agrandi défile au doigt ; un toucher dessus le ferme
  if (e.target.closest("#pop, #fbar, #zoom, #hpop, #fpop")) return;
  if (!$("hpop").hidden && !e.target.closest("#bHint")) $("hpop").hidden = true;
  if (!$("fpop").hidden && !e.target.closest("#bFlag")) $("fpop").hidden = true;
  const el = e.target.closest("[data-card]");
  if (e.target.closest("#modal")) { if (el && el.dataset.card) showZoom(el); else Z.hidden = true; return; }
  const tr = e.target.closest("#board [data-trash]");
  if (tr) { Z.hidden = true; return openTrash(+tr.dataset.trash); }
  const bz = e.target.closest("#board [data-ban]");
  if (bz) { Z.hidden = true; return openBanish(+bz.dataset.ban); }
  if (e.target.closest("#board [data-deck]")) { Z.hidden = true; return openKnownTop(); }
  if (V && V.ask && mode && mode.type === "ask" && !working && e.target.closest("#board")) {
    const u = gearVia(e.target.closest("#board [data-uid]"), k => (mode.a.uids || []).some(x => x !== null && String(x) === k)), z = e.target.closest("#board [data-drop]");
    let i = u ? (mode.a.uids || []).findIndex(x => x !== null && String(x) === u.dataset.uid) : -1;
    if (i < 0 && z) i = (mode.a.zs || []).findIndex(x => x !== null && x === z.dataset.drop);
    if (i >= 0 && (MOBILE.matches || /^pay_/.test(mode.a.kind || ""))) { SFX.play("target"); Z.hidden = true; return answer(i); }
    if (i >= 0) { mode.pick = mode.pick === i ? null : i; SFX.play(mode.pick === null ? "untick" : "target"); Z.hidden = true; decorate(); return; }
  }
  if (V && (V.dec || (V.ask && mode && mode.ans)) && !working && e.target.closest("#board")) {
    let u = e.target.closest("#board [data-uid]"); const z = e.target.closest("#board [data-drop]");
    if (mode && mode.type === "target" && tPhase() === "t1") { const T1 = targetable(); u = gearVia(u, k => T1.has(k) || mode.P.includes(k)); }
    if (mode && mode.type === "list" && MOBILE.matches && z && listZones().has(z.dataset.drop)) return pickI(listZones().get(z.dataset.drop));
    // téléphone, carte déjà touchée : une cible ou une zone allumée joue le coup ; une autre de tes cartes jouables prend sa place
    if (sel !== null && !mode && MOBILE.matches) {
      const k = gearVia(u, x => optsFor(sel).some(o => hasT(o) && o.t1.map(String).includes(x)));
      const cible = k && optsFor(sel).some(o => hasT(o) && o.t1.map(String).includes(k.dataset.uid));
      if (k && k.dataset.uid === sel) { sel = null; SFX.play("untick"); decorate(); return; }
      if (cible) return dropAt(sel, k);
      if (z && z.classList.contains("drop-ok") && (!(u && u.classList.contains("can")) || baseDense(z) || !!srcEl(sel).closest(".hand") && !u.closest(".hand"))) return dropAt(sel, z);   // carte de ta main : la zone allumée l'emporte sur l'unité qui s'y trouve
    }
    if (mode && mode.type === "bf") { if (z && bfSet().has(z.dataset.drop)) pickBf(z.dataset.drop); return; }
    // déplacement ouvert d'un toucher : toucher une carte qui ne part pas avec (main, équipement, légende) passe à elle
    if (mode && mode.type === "move" && mode.quick && u && u.classList.contains("can") && !(z && z.classList.contains("drop-ok")) && (u.closest(".hand") || !canMove(u.dataset.uid))) mode = null;
    if (mode && mode.type === "target") {
      const ph = tPhase(), drop = id => { SFX.play("untick"); mode.P.splice(mode.P.lastIndexOf(id), 1); mode.M = mode.D = mode.X = null; mode.skip = false; decorate(); };
      if (ph === "exh" && u && exhVals().has(u.dataset.uid)) { SFX.play(mode.X === u.dataset.uid ? "untick" : "target"); mode.X = mode.X === u.dataset.uid ? null : u.dataset.uid; decorate(); return; }
      if (mode.M !== null && u && u.dataset.uid === mode.M) { SFX.play("untick"); mode.M = mode.D = null; decorate(); return; }
      if (ph === "mover" && u && moverSet().has(u.dataset.uid)) { SFX.play("target"); mode.M = u.dataset.uid; decorate(); return; }
      if ((ph === "dest" || ph === "done") && z && destSet().has(z.dataset.drop)) { SFX.play("target"); return destTap(z.dataset.drop); }
      if (u && mode.P.includes(u.dataset.uid) && !u.classList.contains("drop-ok")) return drop(u.dataset.uid);
      if (ph === "t1" && u && u.classList.contains("drop-ok")) { addTarget(u.dataset.uid); return; }
      if (u && mode.P.includes(u.dataset.uid)) return drop(u.dataset.uid);
    } else if (mode && mode.type === "move") {
      // unité déjà posée là où va le groupe : c'est la destination, sauf si elle peut partir avec lui
      const id = u && u.dataset.uid, seule = MOBILE.matches && id && z && z.classList.contains("drop-ok") && !mode.units.includes(id) && !moveDests([...mode.units, id]).size;
      if (seule && canMove(id) && z.dataset.drop === "base" && !baseDense(z)) { SFX.play("tick"); mode = null; startMove(id); mode.quick = true; return; }   // une unité de la base qui ne peut pas l'accompagner : c'est elle qu'on choisit
      if (u && !seule && u.classList.contains("can") && canMove(id) && !u.closest(".hand")) {
        SFX.play(mode.units.includes(id) ? "untick" : "tick");
        mode.units = mode.units.includes(id) ? mode.units.filter(x => x !== id) : [...mode.units, id];
        if (!mode.units.length) mode = null;
        decorate(); return;
      }
      if (z && z.classList.contains("drop-ok")) { if (MOBILE.matches) return moveTap(z.dataset.drop, seule && canMove(id)); SFX.play("target"); mode.dest = z.dataset.drop; decorate(); return; }
    } else if (u && u.classList.contains("can")) {
      if (!u.closest(".hand") && (moveOnly(u.dataset.uid) || MOBILE.matches && canMove(u.dataset.uid))) { Z.hidden = true; SFX.play("tick"); startMove(u.dataset.uid); mode.quick = true; return; }
      mode = null; sel = sel === u.dataset.uid ? null : u.dataset.uid; Z.hidden = true;
      const one = sel !== null && oneClick(sel);
      if (one) { SFX.play("tick"); sel = null; $("pop").hidden = true; choose(one.i); return; }
      SFX.play(sel === null ? "untick" : "tick");
      decorate(); return;
    } else if (sel !== null) { sel = null; decorate(); }
  } else if (sel !== null && !e.target.closest("#ctrl")) { sel = null; if (V) decorate(); }
  if (el && el.dataset.card && !el.closest(".mull")) showZoom(el); else Z.hidden = true;
});

// ---------- appui long (téléphone) : lire la carte sans la jouer. Le doigt peut ensuite partir en glisser ; un relâchement ne joue rien.
let LP = null;
document.addEventListener("pointerdown", e => {
  if (e.pointerType !== "touch" || !e.isPrimary) return;
  const el = e.target.closest("#board [data-card], #stack [data-card], #fbar [data-card]"); if (!el || !el.dataset.card) return;
  const p = LP = { id: e.pointerId, x: e.clientX, y: e.clientY, lu: false };
  p.t = setTimeout(() => { if (LP === p && !(drag && drag.on)) { p.lu = true; SFX.play("tick"); showZoom(el); } }, 420);
}, true);
document.addEventListener("pointermove", e => { if (LP && e.pointerId === LP.id && Math.hypot(e.clientX - LP.x, e.clientY - LP.y) > 10) clearTimeout(LP.t); }, true);
document.addEventListener("pointerup", e => { if (!LP || e.pointerId !== LP.id) return; clearTimeout(LP.t); if (LP.lu) LUA = Date.now(); LP = null; }, true);
document.addEventListener("pointercancel", () => { if (LP) clearTimeout(LP.t); LP = null; }, true);
let LUA = 0;   // fin du dernier appui long : le clic qui le suit est avalé, où qu'il tombe (plateau ou bulle)
document.addEventListener("click", e => { if (Date.now() - LUA < 80) { LUA = 0; e.stopPropagation(); e.preventDefault(); } }, true);

// ---------- glisser
document.addEventListener("pointerdown", e => {
  if (!e.isPrimary) return;   // un deuxième doigt ne prend pas une deuxième carte
  if (drag) { if (drag.g) drag.g.remove(); drag = null; document.body.classList.remove("glisse"); }   // premier doigt reposé : le geste d'avant est fini, même si sa fin s'est perdue
  if (!V || !V.dec || working || e.button > 0) return;
  const doigt = e.pointerType === "touch";
  const c = e.target.closest("#board [data-uid].can");
  // carte de ta main sans coup possible : elle se glisse quand même, et le lâcher dit pourquoi elle ne se joue pas
  // (avant le 2026-11-30 elle ne bougeait pas, sans message : « mon deuxième Jhin n'apparaît pas »)
  const dead = !c && !mode ? e.target.closest("#board .half.p0 .hand > [data-uid]:not(.can)") : null;
  if (dead) { e.preventDefault(); drag = { src: dead.dataset.uid, el: dead, x0: e.clientX, y0: e.clientY, on: false, dead: true, id: e.pointerId, doigt }; return; }   // preventDefault : pas de sélection de texte en glissant
  if (!c || (mode && mode.type === "target")) return;
  drag = { src: c.dataset.uid, el: c, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId, doigt };
});
document.addEventListener("pointermove", e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (!drag.on) {
    // un doigt tremble plus qu'une souris : sous 16 px c'est un toucher ; rangée ouverte en grand : 8 px, il faut choisir tôt entre défiler et glisser
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < (drag.doigt && !drag.el.closest(".hand.open, .zbase.open") ? 16 : 8)) return;
    // main agrandie : un geste plutôt horizontal fait défiler la main, seul un geste vers le plateau glisse la carte
    if (drag.el.closest(".hand.open, .zbase.open") && Math.abs(e.clientX - drag.x0) > Math.abs(e.clientY - drag.y0)) { drag = null; return; }
    drag.on = true; Z.hidden = true; $("pop").hidden = true; SFX.play("lift");
    document.querySelectorAll(".drop-hover").forEach(x => x.classList.remove("drop-hover"));
    if (drag.dead) { if (sel !== null) { sel = null; decorate(); } }
    else if (!(mode && mode.type === "move")) { mode = null; sel = drag.src; }
    const r = drag.el.getBoundingClientRect(), g = drag.el.cloneNode(true);
    g.classList.add("ghost"); g.classList.remove("isel");
    const w = Math.min(r.width, r.height * 1.4), h = w * 1.397;   // toujours une carte entière et droite, même prise depuis une tuile ou épuisée
    g.style.width = w + "px"; g.style.height = h + "px"; g.style.setProperty("--cw", w + "px"); g.style.setProperty("--chh", h + "px");
    const nu = mode && mode.type === "move" ? new Set([...mode.units, drag.src]).size : 1;   // unités déjà choisies : elles partent avec celle-ci
    if (nu > 1) g.insertAdjacentHTML("beforeend", `<span class="gn">×${nu}</span>`);
    document.body.classList.add("glisse");   // téléphone : la main ou la base ouverte en grand s'efface, pour voir et viser ce qu'elle couvre
    document.body.appendChild(g); drag.g = g; drag.w = w; drag.h = h;
    // surbrillance pendant le glisser : cibles possibles, zones de jeu ou de déplacement
    const ops = optsFor(drag.src);
    ops.forEach(o => { if (hasT(o)) o.t1.forEach(u => { const x = unitEl(u); if (x) x.classList.add("drop-ok"); });
      else if (o.k === "move") { if (contains(o.us, [drag.src])) { const x = zoneEl(o.loc); if (x) x.classList.add("drop-ok"); } }
      else if (o.loc !== null && o.loc !== undefined) { const x = zoneEl(o.loc); if (x) x.classList.add("drop-ok"); } });
  }
  // une seule mise à jour par image : un écran tactile envoie plus de pointermove que d'images, et chacune mesure toutes
  // les cibles (flèches) ; on garde la dernière position
  drag.px = e.clientX; drag.py = e.clientY;
  if (!drag.raf) drag.raf = requestAnimationFrame(dragFrame);
});
function dragFrame() {
  if (!drag || !drag.on) return;
  drag.raf = 0;
  const x = drag.px, y = drag.py;
  drag.g.style.left = (x - drag.w / 2) + "px"; drag.g.style.top = (drag.doigt ? y - drag.h - 14 : y - drag.h / 2) + "px";   // au doigt : au-dessus, sinon il la cache
  const over = viser(x, y, drag.doigt), t = over && over.closest(".drop-ok");
  if (t !== drag.hov) { if (drag.hov) drag.hov.classList.remove("drop-hover"); if (t) t.classList.add("drop-hover"); drag.hov = t; }
  drawArrows(x, y);
}
// Ce que vise le doigt : l'élément dessous, sinon la cible allumée la plus proche à moins de 24 px.
function viser(x, y, doigt) {
  const o = document.elementFromPoint(x, y);
  if (!doigt || (o && o.closest(".drop-ok"))) return o;
  let best = null, bd = 24;
  for (const k of document.querySelectorAll("#board .drop-ok")) { const r = k.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < bd) { bd = d; best = k; } }
  return best || o;
}
// Le navigateur ne reprend pas le geste (défilement) une fois la carte prise.
document.addEventListener("touchmove", e => { if (drag && drag.on && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener("pointerup", e => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null;
  if (!d.on) return;
  noClick = true; setTimeout(() => { noClick = false; }, 50);
  d.g.remove();
  document.querySelectorAll(".drop-hover").forEach(x => x.classList.remove("drop-hover"));
  const over = viser(e.clientX, e.clientY, d.doigt);
  document.body.classList.remove("glisse");
  if (d.dead) { if (over && over.closest("#board [data-drop], #board [data-uid]") && !over.closest(".half.p0 .hand")) flash(whyNot(d.el.dataset.card)); return; }
  dropAt(d.src, over && over.closest("#board [data-uid], #board [data-drop]"));
});
document.addEventListener("pointercancel", e => {
  if (!drag || e.pointerId !== drag.id) return;
  const d = drag; drag = null; if (!d.on) return;
  cancelAnimationFrame(d.raf); d.g.remove(); document.body.classList.remove("glisse");
  if (!(mode && mode.type === "move")) sel = null;
  decorate();
});
function dropAt(src, t) {
  if (!t || (t.dataset.uid === src)) { if (!(mode && mode.type === "move")) sel = null; return decorate(); }
  const ops = optsFor(src), isUnit = !!(t.dataset.uid && !t.dataset.drop);
  if (isUnit) t = gearVia(t, k => ops.some(o => hasT(o) && o.t1.map(String).includes(k)));
  // 1. sort ou capacité ciblée lâchée sur une unité : on passe au choix des cibles, rien n'est joué avant « Valider »
  if (isUnit && ops.some(o => hasT(o) && o.t1.map(String).includes(t.dataset.uid))) { sel = src; return startTarget(ops.filter(o => hasT(o) && o.t1.map(String).includes(t.dataset.uid)), [t.dataset.uid]); }
  const z = (isUnit ? t.closest("[data-drop]") : t);
  const zone = z ? z.dataset.drop : null;
  if (zone === null) { sel = null; return decorate(); }
  // 2. unité déplacée : déplacement préparé, lancé ensuite par le bouton
  if (ops.some(o => o.k === "move")) {
    // reposée là où elle était déjà : on renonce, rien à préparer
    const de = srcEl(src) && srcEl(src).closest("[data-drop]");
    if (de && de.dataset.drop === zone && !moveDests([src]).has(zone)) return dropAt(src, null);
    // les unités déjà choisies suivent si elles peuvent toutes aller dans cette zone ; sinon on le dit
    if (mode && mode.type === "move" && !moveDests([...new Set([...mode.units, String(src)])]).has(zone)) { if (!(mode.units.length === 1 && mode.units[0] === String(src))) toast("Ces unités ne peuvent pas partir ensemble : seule la dernière est gardée.", "flash"); mode = null; }
    SFX.play("target");
    return startMove(src, zone);
  }
  // 3. carte jouée sur une zone. Les coups qui visent exactement cette zone passent d'abord : une carte Hidden lâchée
  // sur un battlefield est cachée (règle 421), même si elle pourrait aussi être jouée tout de suite avec une cible (Back Off).
  // Sort qui déplace sa cible (Charm : `loc` = destination de la cible, `dst`) : la zone du lâcher ne choisit ni la cible
  // ni la destination. On choisit la cible, puis la bulle demande où elle va.
  const toDst = o => !!o.dst && hasT(o);
  const exact = ops.filter(o => o.k !== "move" && !toDst(o) && o.loc !== null && o.loc !== undefined && String(o.loc) === zone);
  if (ops.some(hasMv) && !exact.some(o => o.k === "hide")) { sel = src; return startTarget(ops.filter(needs)); }
  const m = exact.length ? exact : ops.filter(o => o.k !== "move" && (toDst(o) || o.loc === null || o.loc === undefined));
  if (m.some(needs)) { sel = src; return startTarget(m); }
  sel = null; decorate(); run(m);
}

