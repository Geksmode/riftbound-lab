// Effets « combat » : la charge, la conquête, le point. Ce qui bouge est l'objet du plateau (cartes, illustration, liseré, chiffre).
(() => {
  const P = "fx-combat-";

  // --- combat : les deux camps reculent, chargent, restent 80 ms au contact, reviennent
  FX.on("showdown", e => {
    if (!FX.full() || !e.combat) return;   // sans combat : le liseré d'or déjà posé suffit
    const camps = [false, true].map(mien => V.st.bfs[e.bf].u.filter(u => (u.c === MEP) === mien).map(u => u.u));
    const R = camps.map(us => {
      const r = us.map(u => FX.unit(u)).filter(Boolean).map(el => el.getBoundingClientRect());
      return r.length && { x: (Math.min(...r.map(q => q.left)) + Math.max(...r.map(q => q.right))) / 2, haut: Math.min(...r.map(q => q.top)), bas: Math.max(...r.map(q => q.bottom)) };
    });
    if (!R[0] || !R[1]) return;
    const [adv, moi] = R, dy = Math.max(0, moi.haut - adv.bas) / 2, dx = (moi.x - adv.x) / 2, recul = MOBILE.matches ? 5 : 10;
    camps.forEach((us, k) => {
      const s = k ? -1 : 1;   // l'adversaire (en haut) descend, toi tu montes
      // le camp passe au-dessus de la bande du milieu le temps de la charge
      FX.anim(() => { const z = FX.zone("bf", e.bf); return z && z.querySelectorAll(":scope > .side")[k]; }, [{ zIndex: 5, overflow: "visible" }, { zIndex: 5, overflow: "visible" }], 620);
      us.forEach(u => FX.anim(() => FX.unit(u), [
        { translate: "0 0", easing: "cubic-bezier(.3,0,.3,1)" },
        { translate: `0 ${-s * recul}px`, offset: .24, easing: "cubic-bezier(.7,0,1,.6)" },
        { translate: `${s * dx}px ${s * dy}px`, offset: .43 },
        { translate: `${s * dx}px ${s * dy}px`, offset: .56, easing: "cubic-bezier(.4,0,.2,1)" },
        { translate: "0 0" }], 620));
    });
  });

  // --- conquête : le liseré du nouveau contrôleur part de son côté et fait le tour ; l'illustration avance et s'éclaircit
  let conq = null;   // conquête du même rendu : le chiffre tourne après elle
  const lisere = c => `inset 0 0 0 2px ${c}, inset 0 0 46px 10px rgba(14,18,48,.75)`;
  FX.on("conquer", e => {
    conq = { pid: e.pid, t: performance.now() };
    if (!FX.full()) return;
    const terrain = () => FX.zone("bf", e.bf), b = FX.box(terrain()); if (!b) return;
    const avant = e.was === null || e.was === undefined ? "rgba(237,235,250,.16)" : FX.pcol(e.was);
    // l'ancien liseré reste dessous jusqu'à la fin du tracé (filter et opacity neutralisent le flash obsConq)
    const vieux = { boxShadow: lisere(avant), filter: "none", opacity: 1 };
    FX.anim(terrain, [vieux, vieux], { duration: 700, pseudoElement: "::after" });
    const fixe = { filter: "brightness(1)", scale: "1", clipPath: "inset(0%)" }, pres = { filter: "brightness(1.35)", scale: "1.04", clipPath: "inset(1.9%)" };
    FX.anim(terrain, [{ ...fixe, easing: "cubic-bezier(.2,.7,.3,1)" }, { ...pres, offset: .3 }, { ...pres, offset: .4, easing: "cubic-bezier(.4,0,.6,1)" }, fixe], { duration: 1000, pseudoElement: "::before" });
    // tracé : une fenêtre qui s'ouvre depuis le milieu du bas, des deux côtés (élément retourné pour l'adversaire)
    const l = FX.node("", P + "lisere", `left:${b.x - b.w / 2}px;top:${b.y - b.h / 2}px;width:${b.w}px;height:${b.h}px;border-color:${FX.pcol(e.pid)};rotate:${e.pid === MEP ? 0 : 180}deg`);
    const q = (g1, g2, g, d, d2, d1) => ({ clipPath: `polygon(50% 50%, ${g}, ${g2}, ${g1}, 50% 100%, ${d1}, ${d2}, ${d})` });
    const O = "50% 100%", BG = "0% 100%", HG = "0% 0%", BD = "100% 100%", HD = "100% 0%", H = "50% 0%", s = b.w + b.h;
    FX.fly(l, [q(O, O, O, O, O, O), { ...q(BG, BG, BG, BD, BD, BD), offset: b.w / 2 / s }, { ...q(BG, HG, HG, HD, HD, BD), offset: (b.w / 2 + b.h) / s }, q(BG, HG, H, H, HD, BD)],
      { duration: 620, easing: "cubic-bezier(.45,0,.25,1)" });
  });

  // --- point : le chiffre tourne comme sur un compteur, son cran s'allume
  const score = pid => { const t = document.querySelector(`#track .trk.p${vp(pid)} .on`); return t && t.getClientRects().length ? t : FX.zone("score", pid); };
  const annonce = new WeakMap();   // partie (sa 1re ligne de journal, qui survit à « Reprendre ») → joueurs déjà annoncés
  FX.on("point", e => {
    if (!FX.full()) return;
    const el = score(e.pid); if (!el || !el.firstChild) return;
    const r0 = document.createRange(); r0.selectNodeContents(el.firstChild);
    const r = r0.getBoundingClientRect(), cs = getComputedStyle(el); if (!r.height) return;
    const l = Math.max(r.width, parseFloat(cs.fontSize)) + 8;   // un « 0 » est plus large qu'un « 1 »
    const attente = conq && conq.pid === e.pid && performance.now() - conq.t < 120 ? 450 : 80, roule = 320, fin = attente + roule;
    const c = FX.node(`<b><i>${e.total - e.by}</i><i>${e.total}</i></b>`, P + "compteur",
      `left:${r.left + r.width / 2 - l / 2}px;top:${r.top}px;width:${l}px;height:${r.height}px;font:${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize}/${r.height}px ${cs.fontFamily};color:${cs.color}`);
    c.firstChild.animate([{ translate: "0 0" }, { translate: "0 -50%" }], { duration: roule, delay: attente, fill: "both", easing: "cubic-bezier(.7,0,.2,1)" });
    setTimeout(() => c.remove(), fin);
    // le vrai chiffre reste invisible pendant ce temps (transform : neutralise le grossissement fx-score)
    const cache = { color: "transparent", transform: "none" };
    FX.anim(() => score(e.pid), [cache, cache], fin);
    const cran = k => { const t = document.querySelector(`#track .trk.p${vp(e.pid)}`); return t && t.children[e.pid === MEP ? e.goal - k : k]; };
    const eteint = { background: FX.css("--trait-2", "#2C3466") };
    for (let k = e.total - e.by; k < e.total; k++) FX.anim(() => cran(k), [eteint, eteint], fin);
    if (e.match) {
      const cle = (typeof LOG === "object" && LOG[0]) || V;
      let vus = annonce.get(cle); if (!vus) annonce.set(cle, vus = new Set());
      if (!vus.has(e.pid)) { vus.add(e.pid); pointDeMatch(FX.box(el), fin); }
    }
  });
  // les mots près du score, un filet dessous ; place : la première qui ne couvre ni carte ni pile
  function pointDeMatch(s, delay) {
    const n = FX.node("Point de match", P + "match", "left:0;top:0"), w = n.offsetWidth, h = n.offsetHeight;
    const pris = [...document.querySelectorAll("#board .card, #board .pl")].map(el => el.getBoundingClientRect());
    const libre = ([x, y]) => x >= 4 && y >= 4 && x + w <= innerWidth - 4 && y + h <= innerHeight - 4 &&
      !pris.some(q => q.width && x < q.right && x + w > q.left && y < q.bottom && y + h > q.top);
    const d = s.x + s.w / 2 + 10, g = s.x - w / 2;
    const [x, y] = [[d, s.y - h / 2], [g, s.y - s.h / 2 - h - 2], [g, s.y + s.h / 2 + 2], [d, s.y - h - 6], [d, s.y + 6]].find(libre) || [d, s.y - h / 2];
    n.style.left = x + "px"; n.style.top = y + "px";
    FX.fly(n, [{ clipPath: "inset(0 100% 0 0)", easing: "cubic-bezier(.3,0,.2,1)" }, { clipPath: "inset(0 0% 0 0)", offset: .22 }, { clipPath: "inset(0 0% 0 0)", offset: .82, easing: "cubic-bezier(.6,0,.8,.4)" }, { clipPath: "inset(0 0 0 100%)" }],
      { duration: 1100, delay });
  }
})();
