// Effets de match, module « sorts » : la carte vole (main → grand format → chaîne) ; à la résolution, un trait d'encre
// part d'elle et la carte visée encaisse. Le domaine se lit à la couleur et au mouvement du trait, sans symbole.
(() => {
  // caractère du trait : d durée du trajet (ms), e vitesse, w plein au départ (px), c1/c2 écart des deux points de
  // contrôle (part de la longueur), recul de la cible (px) et arrêt à l'impact (ms)
  const TRAIT = {
    Fury:  { d: 110, e: "cubic-bezier(.6,0,1,1)",    w: 6,   c1: .03, c2: .02,  recul: 10, arret: 60 },
    Calm:  { d: 320, e: "cubic-bezier(.45,0,.55,1)", w: 6,   c1: .26, c2: .26,  recul: 5,  arret: 80 },
    Mind:  { d: 170, e: "linear",                    w: 4.5, c1: 0,   c2: 0,    recul: 7,  arret: 70 },
    Body:  { d: 180, e: "cubic-bezier(.7,0,1,.6)",   w: 11,  c1: .08, c2: .06,  recul: 13, arret: 90 },
    Chaos: { d: 260, e: "cubic-bezier(.3,.2,.6,1)",  w: 6,   c1: .3,  c2: -.2,  recul: 8,  arret: 70 },
    Order: { d: 260, e: "linear",                    w: 6,   c1: 0,   c2: 0,    recul: 8,  arret: 80 },
  };
  const tel = () => MOBILE.matches;
  const dom = n => ((CARDS[n] || {}).d || []).find(d => TRAIT[d]);
  const col = (n, pid) => { const d = dom(n); return d ? FX.css("--" + d.toLowerCase(), FX.pcol(pid)) : FX.pcol(pid); };
  const chEl = i => document.querySelector(`#stack [data-ch="${i}"] .card`);
  const f = v => v.toFixed(1);
  const DEPART = "cubic-bezier(.3,.6,.3,1)", RETOUR = "cubic-bezier(.5,0,.2,1)";
  // plusieurs résolutions dans la même étape : légèrement décalées
  let rang = 0;
  const suivant = () => { if (!rang) queueMicrotask(() => { rang = 0; }); return rang++; };
  const carteG = (b, n, ex, gris) => FX.ghost(b, { name: n, ex, cls: "fx-sorts-c" + (gris ? " fx-sorts-gris" : "") });

  // place du passage en grand : à côté de la chaîne, jamais au centre du plateau
  function grande(pid) {
    const h = tel() ? 110 : 180, w = h * 5 / 7, mien = pid === MEP;
    const st = document.getElementById("stack"), r = st && st.getClientRects().length ? st.getBoundingClientRect() : null;
    let x = innerWidth - w / 2 - 10, y;
    if (tel() && innerWidth > innerHeight) { x = (r ? r.left : innerWidth) - w / 2 - 8; y = innerHeight * (mien ? .68 : .3); }
    else if (tel()) y = mien ? innerHeight * .7 : Math.max(r ? r.bottom + 6 : 0, 100) + h / 2;
    else { if (r && r.left > innerWidth / 2) x = r.left - w / 2 - 12; y = innerHeight * (mien ? .68 : .3); }
    return { x, y, w, h, rot: 0 };
  }

  // --- cast : seuls les sorts ont une carte à montrer
  FX.on("cast", e => {
    if (!FX.full() || e.kind !== "spell") return;
    const { n, pid, i } = e, G = grande(pid), cible = FX.box(chEl(i)), mien = pid === MEP;
    const dep = e.from || FX.box(FX.zone("legend", pid)) || { ...G, y: mien ? innerHeight + G.h : -G.h };
    const D = 680, ech = dep.w / G.w, face = carteG(G, n, exU(e.src, n, pid));
    const fin = cible ? FX.at(G, cible, { opacity: 1 }) : { translate: "0 0", scale: "1", opacity: 0 };
    const pose = o => [{ translate: "0 0", scale: "1", rotate: "0deg", opacity: 1, offset: o }, { translate: "0 0", scale: "1", rotate: "0deg", opacity: 1, offset: .72, easing: RETOUR }, { ...fin, offset: .97 }, { ...fin, opacity: 0 }];
    if (dep.back || (!e.from && !mien)) {   // dos, qui se retourne en face à mi-chemin
      const dos = FX.ghost(G, { back: true }), tx = (dep.x - G.x) / 2, ty = (dep.y - G.y) / 2, em = (ech + 1) / 2, mil = `${f(tx)}px ${f(ty)}px`;
      FX.fly(dos, [{ translate: `${f(dep.x - G.x)}px ${f(dep.y - G.y)}px`, scale: `${ech} ${ech}` }, { translate: mil, scale: `0 ${em}` }], { duration: D * .22, easing: "ease-in" });
      FX.fly(face, [{ translate: mil, scale: `0 ${em}`, opacity: 0, offset: 0 }, { translate: mil, scale: `0 ${em}`, opacity: 0, offset: .219 }, { translate: mil, scale: `0.02 ${em}`, opacity: 1, offset: .22, easing: DEPART }, ...pose(.5)], { duration: D });
    } else FX.fly(face, [{ ...FX.at(G, dep, { opacity: 1 }), offset: 0, easing: DEPART }, ...pose(.34)], { duration: D });
    // la carte de la chaîne n'apparaît qu'à l'arrivée
    if (cible) FX.anim(() => chEl(i), [{ opacity: 0 }, { opacity: 0, offset: .96 }, { opacity: 1 }], { duration: D * .99, fill: "backwards" });
  });

  // --- le trait : de a à b, plein au départ, effilé à l'arrivée, révélé depuis a à la vitesse du domaine
  function trait(a, b, c, s, w, t) {
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy); if (len < 24) return;
    const sens = dx >= 0 ? 1 : -1, nx = dy / len * sens, ny = -dx / len * sens, borne = v => Math.sign(v) * Math.min(150, Math.abs(v) * len);
    const P = [a, { x: a.x + dx / 3 + nx * borne(s.c1), y: a.y + dy / 3 + ny * borne(s.c1) }, { x: a.x + dx * 2 / 3 + nx * borne(s.c2), y: a.y + dy * 2 / 3 + ny * borne(s.c2) }, b];
    const g = [], d = [], N = 36;
    for (let i = 0; i <= N; i++) {
      const k = i / N, u = 1 - k, B = [u * u * u, 3 * u * u * k, 3 * u * k * k, k * k * k], T = [-u * u, u * u - 2 * u * k, 2 * u * k - k * k, k * k];
      const x = P.reduce((v, p, j) => v + B[j] * p.x, 0), y = P.reduce((v, p, j) => v + B[j] * p.y, 0);
      const tx = P.reduce((v, p, j) => v + T[j] * p.x, 0), ty = P.reduce((v, p, j) => v + T[j] * p.y, 0), l = Math.hypot(tx, ty) || 1;
      const e = w / 2 * Math.pow(u, .75) + .3;   // demi-épaisseur
      g.push([x - ty / l * e, y + tx / l * e]); d.push([x + ty / l * e, y - tx / l * e]);
    }
    const pts = g.concat(d.reverse()), m = 6;
    const x0 = Math.min(...pts.map(q => q[0])) - m, y0 = Math.min(...pts.map(q => q[1])) - m, W = Math.max(...pts.map(q => q[0])) + m - x0, H = Math.max(...pts.map(q => q[1])) + m - y0;
    const chemin = "M" + pts.map(q => f(q[0] - x0) + " " + f(q[1] - y0)).join("L") + "Z";
    const el = FX.node(`<svg width="${f(W)}" height="${f(H)}"><path d="${chemin}" fill="${c}" stroke="var(--encre)" stroke-width="1.2" stroke-linejoin="round"/></svg>`, "fx-sorts-m", `left:${f(x0)}px;top:${f(y0)}px;width:${f(W)}px;height:${f(H)}px`);
    const at = ` at ${f(a.x - x0)}px ${f(a.y - y0)}px)`, plein = "circle(" + Math.ceil(Math.hypot(W, H)) + "px" + at;
    const D = s.d + 200;
    FX.fly(el, [{ clipPath: "circle(0px" + at, opacity: 1, easing: s.e }, { clipPath: "circle(" + Math.ceil(len + 4) + "px" + at, opacity: 1, offset: s.d / D }, { clipPath: plein, opacity: 1, offset: (s.d + 90) / D }, { clipPath: plein, opacity: 0 }], { duration: D, delay: t });
  }

  // --- resolve
  const contre = n => ((V && V.log) || []).some(l => { const t = String(l[1]).trim(); return t.startsWith(n) && /est contrée?(\(e\))?$|is countered$/.test(t); });
  const defausse = (pid, to) => (to === "ban" && FX.box(FX.zone("ban", pid))) || FX.box(FX.zone("trash", pid));   // Flow : le sort est banni (829)
  // contré : la carte part, s'arrête net en route, perd ses couleurs et retombe à la défausse
  function arretee(n, pid, dep, t, ex) {
    const G = grande(pid), T = defausse(pid) || { ...dep, y: dep.y + 120 }, D = 760;
    const mi = { ...G, x: (dep.x + G.x) / 2, y: (dep.y + G.y) / 2 };
    const img = [{ ...FX.at(G, dep), offset: 0, easing: DEPART }, { ...FX.at(G, mi), offset: .22 }, { ...FX.at(G, mi), offset: .55, easing: "cubic-bezier(.5,0,1,.7)" }, { ...FX.at(G, T, { rotate: "9deg" }), offset: .93, opacity: 1 }, { ...FX.at(G, T, { rotate: "9deg" }), opacity: 0 }];
    FX.fly(carteG(G, n, ex), img, { duration: D, delay: t });
    // la même carte sans couleurs, par-dessus, qui apparaît à l'arrêt
    FX.fly(carteG(G, n, ex, true), img.map((k, j) => ({ ...k, opacity: [0, 0, 1, 1, 0][j] })), { duration: D, delay: t });
  }
  FX.on("resolve", e => {
    if (!FX.full()) return;
    const sort = e.kind === "spell", t = suivant() * 110, { n, pid } = e;
    const dep = e.from || FX.box(FX.zone(tel() ? "base" : "legend", pid)); if (!dep) return;
    const cibles = [...new Set((e.tg || []).map(String))].map(u => ({ u, b: FX.box(FX.unit(u)) || (e.boxes && e.boxes.get(u)) })).filter(x => x.b).slice(0, 4);
    const c = col(n, pid), s = TRAIT[dom(n)] || TRAIT.Order;
    if (!sort) return cibles.forEach(x => trait(dep, x.b, c, { ...TRAIT.Order, d: 180 }, 3, t));   // capacité : un trait fin, rien d'autre
    if (contre(n)) return arretee(n, pid, dep, t, exU(e.src, n, pid));
    // avec cibles : la carte reste à côté de la chaîne ; sans cible : au centre de la zone du lanceur
    const zone = !cibles.length && FX.box(FX.zone("base", pid));
    const G = zone ? { ...grande(pid), x: zone.x, y: Math.min(innerHeight - (tel() ? 60 : 95), Math.max(tel() ? 60 : 95, zone.y)) } : grande(pid);
    const T = defausse(pid, e.to), m = cibles.length ? cibles[0].b : null;
    const tour = m ? Math.max(-7, Math.min(7, (m.x - G.x) / 60)).toFixed(1) + "deg" : "0deg";
    const vient = 160, part = vient + 40, arrive = part + s.d;   // la carte se pose, puis le trait part
    const reste = cibles.length ? arrive + s.arret + 90 : vient + 340, D = reste + 200;
    const pose = { translate: "0 0", scale: "1", rotate: tour, opacity: 1 }, fin = T ? FX.at(G, T, { rotate: "0deg" }) : { translate: "0 0", scale: "1", rotate: "0deg" };
    FX.fly(carteG(G, n, exU(e.src, n, pid)), [{ ...FX.at(G, dep), opacity: 1, offset: 0, easing: DEPART }, { ...pose, offset: vient / D }, { ...pose, offset: reste / D, easing: RETOUR }, { ...fin, opacity: 1, offset: .95 }, { ...fin, opacity: 0 }], { duration: D, delay: t });
    cibles.forEach(({ u, b }) => {
      const dx = b.x - G.x, dy = b.y - G.y, q = Math.min(1, G.w / 2 / (Math.abs(dx) || 1), G.h / 2 / (Math.abs(dy) || 1)), l = Math.hypot(dx, dy) || 1;
      trait({ x: G.x + dx * q, y: G.y + dy * q }, b, c, s, tel() ? s.w * .9 : s.w * 1.4, t + part);
      // la carte visée encaisse : poussée, arrêt, retour
      const k = tel() ? s.recul * .7 : s.recul, p = `${f(dx / l * k)}px ${f(dy / l * k)}px`, R = 40 + s.arret + 180;
      FX.anim(() => FX.unit(u), [{ translate: "0 0", easing: "ease-out" }, { translate: p, offset: 40 / R }, { translate: p, offset: (40 + s.arret) / R, easing: RETOUR }, { translate: "0 0" }], { duration: R, delay: t + arrive });
    });
  });
})();
