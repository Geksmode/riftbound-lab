// Gestes du joueur : la carte survolée s'incline, la carte tenue penche, la carte refusée dit « non », mire sur la cible
// choisie, boutons qui s'enfoncent. Seul l'objet touché bouge. Écouteurs passifs : aucun gestionnaire de src.html modifié.
{
  // la page (drag, mode, SET…) est définie par le script principal, chargé après : rien n'est écouté avant qu'il ait tourné
  const brancher = () => {
  const P = { passive: true }, PC = { passive: true, capture: true };
  const full = () => FX.full();
  const q = u => document.querySelector(`#board [data-uid="${CSS.escape(String(u))}"]`);
  const borne = (x, m) => Math.max(-m, Math.min(m, x));
  // place d'une carte, rotation de l'éventail comprise (lecture ponctuelle)
  function pose(el) {
    const r = el.getBoundingClientRect(); if (!r.width) return null;
    const m = getComputedStyle(el).transform, a = m === "none" ? null : new DOMMatrixReadOnly(m);
    const s = a ? Math.hypot(a.a, a.b) : 1;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: el.offsetWidth * s, h: el.offsetHeight * s, rot: a ? Math.atan2(a.b, a.a) * 180 / Math.PI : 0 };
  }
  const place = (b, plus = 0) => `left:${b.x - b.w / 2 - plus}px;top:${b.y - b.h / 2 - plus}px;width:${b.w + 2 * plus}px;height:${b.h + 2 * plus}px;rotate:${b.rot || 0}deg`;

  // ---------- 1. souris : la carte survolée s'incline (ajout au transform existant : éventail et agrandi intacts)
  let carte = null, anim = null, der = null, rafT = 0, pos = null;
  const plat = "perspective(600px) rotateX(0deg) rotateY(0deg)";
  function lacher() {
    const a = anim, el = carte; anim = carte = null;
    if (!a) return;
    if (!el.isConnected) return a.cancel();
    a.effect.setKeyframes([{ transform: der, composite: "add" }, { transform: plat, composite: "add" }]);
    a.effect.updateTiming({ duration: 180, easing: "ease-out" }); a.currentTime = 0; a.play(); a.onfinish = () => a.cancel();
  }
  function incliner() {
    rafT = 0; if (!pos) return;
    const el = full() && pos.el.isConnected ? pos.el : null;
    if (el !== carte) { lacher(); carte = el; }
    if (!el) return;
    const r = el.getBoundingClientRect(); if (!r.width) return;
    let x = borne((pos.x - r.left) / r.width * 2 - 1, 1), y = borne((pos.y - r.top) / r.height * 2 - 1, 1);
    if (el.closest(".slot.x")) [x, y] = [y, -x];   // carte épuisée : ses axes sont couchés
    der = `perspective(600px) rotateX(${(-y * 6).toFixed(1)}deg) rotateY(${(x * 6).toFixed(1)}deg)`;
    const k = [{ transform: der, composite: "add" }, { transform: der, composite: "add" }];
    if (!anim) anim = el.animate(k, { duration: 1, fill: "both" }); else anim.effect.setKeyframes(k);
  }
  document.addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || !e.target.closest) return;
    const el = !e.buttons && e.target.closest("#board .card[data-uid]");
    if (!el) { pos = null; if (anim) lacher(); return; }
    pos = { el, x: e.clientX, y: e.clientY };
    if (!rafT) rafT = requestAnimationFrame(incliner);
  }, P);
  document.addEventListener("pointerdown", () => { pos = null; if (anim) { anim.cancel(); anim = carte = null; } }, PC);
  document.documentElement.addEventListener("pointerleave", () => { pos = null; lacher(); }, P);

  // ---------- 2. glisser : la carte tenue penche avec sa vitesse, et se redresse à l'arrêt
  let G = null;   // { g, x, v }
  function boucle() {
    if (!G) return;
    if (!drag || !drag.on || drag.g !== G.g) { G = null; return; }
    G.v = G.v * .75 + (drag.px - G.x) * .25; G.x = drag.px;
    G.g.style.rotate = borne(G.v * .9, MOBILE.matches ? 9 : 13).toFixed(1) + "deg";
    requestAnimationFrame(boucle);
  }
  document.addEventListener("pointermove", () => {   // après celui de src.html : la carte tenue existe déjà
    if (G || !drag || !drag.on || !drag.g || !full()) return;
    G = { g: drag.g, x: drag.px, v: 0 }; requestAnimationFrame(boucle);
  }, P);

  // ---------- 3. coup refusé (toast « flash ») : la carte en cause fait un petit « non »
  let source = null, quand = 0;
  const noter = u => { source = u; quand = performance.now(); };
  document.addEventListener("pointerdown", e => { const c = e.target.closest && e.target.closest("#board [data-uid]"); noter(c ? c.dataset.uid : null); }, PC);
  document.addEventListener("pointerup", () => { if (drag && drag.on) noter(drag.src); }, PC);
  const toastEl = document.getElementById("aiLine");
  new MutationObserver(() => {
    const u = source;
    if (!full() || u === null || performance.now() - quand > 900 || toastEl.hidden || !toastEl.classList.contains("flash") || !q(u)) return;
    FX.anim(() => q(u), [0, -7, 6, -3, 0].map(x => ({ translate: x + "px 0px" })), { duration: 280, easing: "ease-in-out" });
  }).observe(toastEl, { attributes: true, attributeFilter: ["class"] });

  // ---------- 4. mire sur la cible choisie
  const choisies = () => {
    if (!mode) return [];
    if (mode.type === "target") return [...new Set([...(mode.P || []), mode.M, mode.X])].filter(u => u !== null && u !== undefined && u !== "").map(String);
    if (mode.type === "ask" && mode.pick !== null && mode.a.uids) { const u = mode.a.uids[mode.pick]; return u === null || u === undefined ? [] : [String(u)]; }
    return [];
  };
  let avant = [];
  // quatre coins qui se referment sur la carte, s'arrêtent net, puis s'effacent
  function mire(b) {
    const n = FX.node("<i></i><i></i><i></i><i></i>", "fx-gestes-mire", `left:${b.x - b.w / 2 - 3}px;top:${b.y - b.h / 2 - 3}px;width:${b.w + 6}px;height:${b.h + 6}px;rotate:${b.rot}deg`);
    FX.fly(n, [{ scale: "1.3", opacity: 0, easing: "cubic-bezier(.3,.7,.4,1)" }, { scale: "1", opacity: 1, offset: .3 }, { scale: "1", opacity: 1, offset: .75 }, { scale: "1", opacity: 0 }], { duration: 560 });
  }
  function verifier() {
    const c = choisies();
    if (full()) c.filter(u => !avant.includes(u)).forEach(u => { const el = q(u), b = el && pose(el); if (b) mire(b); });
    avant = c;
  }
  document.addEventListener("pointerup", () => setTimeout(verifier, 0), PC);
  document.addEventListener("click", () => setTimeout(verifier, 0), PC);

  // ---------- 5. boutons du plateau : enfoncement net tant qu'on appuie, sans bouger ni changer de taille
  const BTN = "#bMain, #fbar button, .prompt button:not(:has(.card))";
  let bas = null;
  const relever = () => { if (bas) bas.classList.remove("fx-gestes-bas"); bas = null; };
  document.addEventListener("pointerdown", e => {
    const b = full() && e.target.closest && e.target.closest(BTN);
    if (b && !b.disabled) { bas = b; b.classList.add("fx-gestes-bas"); }
  }, P);
  addEventListener("pointerup", relever, PC); addEventListener("pointercancel", relever, PC);
  };
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", brancher, { once: true }); else brancher();
}
