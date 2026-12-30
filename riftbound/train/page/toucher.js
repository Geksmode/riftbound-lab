// ---------- rendu des états
function decorate() {
  document.querySelectorAll("#board .drop-ok, #board .drop-hover, #board .picked, #board .staged, #board .isel").forEach(x => { x.classList.remove("drop-ok", "drop-hover", "picked", "staged", "isel"); delete x.dataset.n; });
  const active = V && (V.dec || V.ask) && !working;
  if (!active) { mode = null; sel = null; }
  if (sel !== null && !mode) { const el = srcEl(sel); if (el) el.classList.add("isel"); }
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
  const fb = fbarHTML(); $("fbar").innerHTML = fb; $("fbar").hidden = !fb; kbTag();
  document.body.classList.toggle("mainde", !!(fb && mode && mode.type === "ask" && mode.a.kind === "mulligan"));
  { const b = document.querySelector(".topbar").getBoundingClientRect(); $("fbar").style.setProperty("--tb", (b.width > innerWidth / 2 && b.bottom < innerHeight / 3 ? Math.round(b.bottom) : 0) + "px"); }   // la barre du haut (Menu, Journal) reste à portée
  placeFloat();
  drawArrows();
}

// ---------- toucher
// Téléphone : une main serrée (moins de 44 px visibles par carte, en pratique plus de 8 cartes) s'ouvre en grand au
// premier toucher ; on la fait défiler du doigt, on touche une carte (ses actions) ou on la glisse vers le plateau.
function handDense() {
  const h = document.querySelector("#board .half.p0 .hand"); if (!h || !MOBILE.matches) return false;
  const cs = [...h.querySelectorAll(":scope > .card")]; if (cs.length < 2) return false;
  return (h.clientWidth - cs[0].offsetWidth) / (cs.length - 1) < 44;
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
    if (inBase && baseDense(inBase)) { setBaseOpen(+inBase.dataset.bz); Z.hidden = true; return; }
    if (!inBase && BASEOPEN !== null && !(mode && ["target", "move", "ask"].includes(mode.type))) setBaseOpen(null);
  }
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
    if (i >= 0) { mode.pick = mode.pick === i ? null : i; SFX.play(mode.pick === null ? "untick" : "target"); Z.hidden = true; decorate(); return; }
  }
  if (V && (V.dec || (V.ask && mode && mode.ans)) && !working && e.target.closest("#board")) {
    let u = e.target.closest("#board [data-uid]"); const z = e.target.closest("#board [data-drop]");
    if (mode && mode.type === "target" && tPhase() === "t1") { const T1 = targetable(); u = gearVia(u, k => T1.has(k) || mode.P.includes(k)); }
    if (mode && mode.type === "bf") { if (z && bfSet().has(z.dataset.drop)) pickBf(z.dataset.drop); return; }
    // déplacement ouvert d'un toucher : toucher une carte qui ne part pas avec (main, équipement, légende) passe à elle
    if (mode && mode.type === "move" && mode.quick && u && u.classList.contains("can") && !(z && z.classList.contains("drop-ok")) && (u.closest(".hand") || !canMove(u.dataset.uid))) mode = null;
    if (mode && mode.type === "target") {
      const ph = tPhase(), drop = id => { SFX.play("untick"); mode.P.splice(mode.P.lastIndexOf(id), 1); mode.M = mode.D = mode.X = null; mode.skip = false; decorate(); };
      if (ph === "exh" && u && exhVals().has(u.dataset.uid)) { SFX.play(mode.X === u.dataset.uid ? "untick" : "target"); mode.X = mode.X === u.dataset.uid ? null : u.dataset.uid; decorate(); return; }
      if (mode.M !== null && u && u.dataset.uid === mode.M) { SFX.play("untick"); mode.M = mode.D = null; decorate(); return; }
      if (ph === "mover" && u && moverSet().has(u.dataset.uid)) { SFX.play("target"); mode.M = u.dataset.uid; decorate(); return; }
      if ((ph === "dest" || ph === "done") && z && destSet().has(z.dataset.drop)) { SFX.play("target"); mode.D = z.dataset.drop; decorate(); return; }
      if (u && mode.P.includes(u.dataset.uid) && !u.classList.contains("drop-ok")) return drop(u.dataset.uid);
      if (ph === "t1" && u && u.classList.contains("drop-ok")) { addTarget(u.dataset.uid); return; }
      if (u && mode.P.includes(u.dataset.uid)) return drop(u.dataset.uid);
    } else if (mode && mode.type === "move") {
      if (u && u.classList.contains("can") && canMove(u.dataset.uid) && !u.closest(".hand")) {
        const id = u.dataset.uid;
        SFX.play(mode.units.includes(id) ? "untick" : "tick");
        mode.units = mode.units.includes(id) ? mode.units.filter(x => x !== id) : [...mode.units, id];
        if (!mode.units.length) mode = null;
        decorate(); return;
      }
      if (z && z.classList.contains("drop-ok")) { SFX.play("target"); mode.dest = z.dataset.drop; decorate(); return; }
    } else if (u && u.classList.contains("can")) {
      if (!u.closest(".hand") && moveOnly(u.dataset.uid)) { Z.hidden = true; SFX.play("tick"); startMove(u.dataset.uid); mode.quick = true; return; }
      mode = null; sel = sel === u.dataset.uid ? null : u.dataset.uid; Z.hidden = true;
      const one = sel !== null && oneClick(sel);
      if (one) { SFX.play("tick"); sel = null; $("pop").hidden = true; choose(one.i); return; }
      SFX.play(sel === null ? "untick" : "tick");
      decorate(); return;
    } else if (sel !== null) { sel = null; decorate(); }
  } else if (sel !== null && !e.target.closest("#ctrl")) { sel = null; if (V) decorate(); }
  if (el && el.dataset.card && !el.closest(".mull")) showZoom(el); else Z.hidden = true;
});

// ---------- glisser
document.addEventListener("pointerdown", e => {
  if (!V || !V.dec || working || e.button > 0) return;
  const c = e.target.closest("#board [data-uid].can");
  // carte de ta main sans coup possible : elle se glisse quand même, et le lâcher dit pourquoi elle ne se joue pas
  // (avant le 2026-11-30 elle ne bougeait pas, sans message : « mon deuxième Jhin n'apparaît pas »)
  const dead = !c && !mode ? e.target.closest("#board .half.p0 .hand > [data-uid]:not(.can)") : null;
  if (dead) { e.preventDefault(); drag = { src: dead.dataset.uid, el: dead, x0: e.clientX, y0: e.clientY, on: false, dead: true }; return; }   // preventDefault : pas de sélection de texte en glissant
  if (!c || (mode && mode.type === "target")) return;
  drag = { src: c.dataset.uid, el: c, x0: e.clientX, y0: e.clientY, on: false };
});
document.addEventListener("pointermove", e => {
  if (!drag) return;
  if (!drag.on) {
    if (Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 8) return;
    // main agrandie : un geste plutôt horizontal fait défiler la main, seul un geste vers le plateau glisse la carte
    if (drag.el.closest(".hand.open, .zbase.open") && Math.abs(e.clientX - drag.x0) > Math.abs(e.clientY - drag.y0)) { drag = null; return; }
    drag.on = true; Z.hidden = true; $("pop").hidden = true; SFX.play("lift");
    document.querySelectorAll(".drop-hover").forEach(x => x.classList.remove("drop-hover"));
    if (drag.dead) { if (sel !== null) { sel = null; decorate(); } }
    else if (!(mode && mode.type === "move")) { mode = null; sel = drag.src; }
    const r = drag.el.getBoundingClientRect(), g = drag.el.cloneNode(true);
    g.classList.add("ghost"); g.classList.remove("isel"); g.style.width = r.width + "px"; g.style.height = r.height + "px";
    document.body.appendChild(g); drag.g = g; drag.w = r.width; drag.h = r.height;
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
  drag.g.style.left = (x - drag.w / 2) + "px"; drag.g.style.top = (y - drag.h / 2) + "px";
  const over = document.elementFromPoint(x, y), t = over && over.closest(".drop-ok");
  if (t !== drag.hov) { if (drag.hov) drag.hov.classList.remove("drop-hover"); if (t) t.classList.add("drop-hover"); drag.hov = t; }
  drawArrows(x, y);
}
document.addEventListener("pointerup", e => {
  if (!drag) return;
  const d = drag; drag = null;
  if (!d.on) return;
  noClick = true; setTimeout(() => { noClick = false; }, 50);
  d.g.remove();
  document.querySelectorAll(".drop-hover").forEach(x => x.classList.remove("drop-hover"));
  const over = document.elementFromPoint(e.clientX, e.clientY);
  if (d.dead) { if (over && over.closest("#board [data-drop], #board [data-uid]") && !over.closest(".half.p0 .hand")) flash(whyNot(d.el.dataset.card)); return; }
  dropAt(d.src, over && over.closest("#board [data-uid], #board [data-drop]"));
});
document.addEventListener("pointercancel", () => { if (drag && drag.g) drag.g.remove(); drag = null; });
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
    if (mode && mode.type === "move" && mode.dest !== null && mode.dest !== zone) mode = null;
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

