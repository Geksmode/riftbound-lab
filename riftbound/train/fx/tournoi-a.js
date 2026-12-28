// Scènes de tournoi (et de duel entre amis), 1 sur 2 : « vs » (les deux légendes face à face) et « piece » (tirage au sort).
// Elles ne montrent qu'un résultat déjà tiré par le moteur ; tout vit dans la racine de la scène (le socle la retire).
(() => {
  const BZ = "cubic-bezier(.16,.9,.25,1)";
  // élément libre ; html déjà échappé
  const el = (cls, html = "", style = "", par) => { const e = document.createElement("div"); e.className = cls; e.style.cssText = style; e.innerHTML = html; if (par) par.appendChild(e); return e; };
  const an = (e, frames, o) => e.animate(frames, { fill: "both", easing: BZ, ...o });
  const couper = n => { const i = n.indexOf(", "); return i < 0 ? [n, ""] : [n.slice(0, i), n.slice(i + 2)]; };
  // corps de police qui fait tenir le nom dans `larg` (Instrument Serif : environ 0,45 em par signe)
  const corps = (t, max, larg) => Math.round(Math.min(max, larg / (Math.max(4, t.length) * .46)));
  const abrege = (t, n) => { const a = Array.from(t); return a.length > n ? a.slice(0, n - 1).join("").trimEnd() + "…" : t; };
  const noms = d => ({ nb: String(d.nb || "Adversaire"), adv: String(d.adv || d.nb || "L'adversaire") });
  const ronde = d => d.ronde > 0 && !d.duel ? `Ronde ${d.ronde | 0} sur ${d.n | 0}` : "";
  // illustration : la carte entière agrandie dans un cadre qui coupe le texte. cw : largeur de la carte ; (fx, fy) : point
  // de la carte (en fraction) amené au centre du cadre de w × h
  const illus = (nom, w, h, cw, fx, fy, a) => `<div class="fx-ta-art" style="width:${cw}px;height:${cw * 1.397}px;left:${w / 2 - cw * fx}px;top:${h / 2 - cw * 1.397 * fy}px"><div style="${artHD(nom, a)}"></div></div>`;
  FX.SC.vs = (racine, d) => {
    const W = innerWidth, H = innerHeight, haut = H > W * 1.1, { nb } = noms(d), SORTIE = 2150, TOTAL = 2620, CHOC = 330;
    // l'illustration, sans cadre : en haut à gauche et en bas à droite ; au téléphone, en haut et en bas sur toute la largeur
    const aw = Math.round(haut ? W : Math.min(W * .45, H * .72)), ah = Math.round(haut ? H * .33 : H * .665), cw = Math.round(Math.max(aw * (haut ? 1.04 : 1.12), ah / (1.397 * .6)));
    // fond nuit jusqu'à la sortie, puis transparent : l'écran dessous se découvre
    an(racine, [{ backgroundColor: "#0E1230" }, { backgroundColor: "#0E1230", offset: .999 }, { backgroundColor: "rgba(14,18,48,0)" }], { duration: SORTIE, easing: "linear" });
    const moitie = moi => {
      // ordinateur : toi à gauche ; téléphone : toi en bas, comme sur le plateau
      const sens = haut ? (moi ? 1 : -1) : (moi ? -1 : 1), nom = moi ? d.a : d.b, [perso, titre] = couper(nom), premier = sens < 0;
      const clip = haut ? (premier ? "polygon(0 0,100% 0,100% calc(46% - 3px),0 calc(54% - 3px))" : "polygon(0 calc(54% + 3px),100% calc(46% + 3px),100% 100%,0 100%)")
        : (premier ? "polygon(0 0,calc(56% - 3px) 0,calc(44% - 3px) 100%,0 100%)" : "polygon(calc(56% + 3px) 0,100% 0,100% 100%,calc(44% + 3px) 100%)");
      // le trait de coupe (4 px à la couleur du joueur), en SVG : [x1, y1, x2, y2] en fractions de l'écran, puis son épaisseur
      const e = premier ? -5 : 5, trait = haut ? `x1="0" y1="${H * .54 + e}" x2="${W}" y2="${H * .46 + e}"` : `x1="${W * .56 + e}" y1="0" x2="${W * .44 + e}" y2="${H}"`;
      const m = el("fx-ta-moitie " + (moi ? "moi" : "lui"), "", `clip-path:${clip}`, racine);
      el("fx-ta-fen", illus(nom, aw, ah, cw, .5, haut ? .02 + ah / 2 / (cw * 1.397) : .325, moi ? undefined : ""), `left:${premier ? 0 : W - aw}px;top:${premier ? 0 : H - ah}px;width:${aw}px;height:${ah}px`, m);
      el("fx-ta-bord", `<svg viewBox="0 0 ${W} ${H}"><line ${trait} stroke-width="4"/></svg>`, "", m);
      const marge = Math.round(haut ? 18 : W * .04), tw = Math.round(haut ? W * .8 : W * .4);
      const taille = corps(perso, Math.round(haut ? Math.min(W * .16, H * .072) : Math.min(132, H * .135)), tw);
      // le nom : dans l'aplat libre, du côté opposé à l'illustration
      const pos = haut ? (premier ? `left:${marge}px;top:${ah + 14}px` : `right:${marge}px;bottom:${ah + 14}px`)
        : (premier ? `left:${marge}px;top:${Math.round(ah + (H - ah) / 2)}px;translate:0 -50%` : `right:${marge}px;top:${Math.round((H - ah) / 2)}px;translate:0 -50%`);
      const txt = el("fx-ta-nom " + (premier ? "g" : "d"), `<div class="qui">${moi ? "Toi" : esc(abrege(nb, 24))}</div><div class="perso" style="font-size:${taille}px">${esc(perso)}</div><div class="titre">${esc(titre)}</div>`, `${pos};width:${tw}px`, m);
      // les deux moitiés arrivent vite, claquent l'une contre l'autre et ne bougent plus
      const dep = v => haut ? `0px ${v * sens}%` : `${v * sens}% 0px`, t0 = moi ? 90 : 0;
      an(m, [{ translate: dep(60) }, { translate: "0px 0px" }], { delay: t0, duration: CHOC - t0, easing: "cubic-bezier(.55,0,.85,.55)" });
      son(racine, "lame", t0 + 80, .8);
      an(txt, [{ opacity: 0 }, { opacity: 1 }], { delay: CHOC + 90, duration: 160, easing: "linear" });
      // chaque moitié repart de son côté et découvre l'écran
      m.animate([{ translate: "0px 0px" }, { translate: dep(62) }], { delay: SORTIE, duration: TOTAL - SORTIE - 30, fill: "forwards", easing: "cubic-bezier(.6,0,.8,.4)" });
    };
    moitie(false); moitie(true);
    son(racine, "choc", CHOC); son(racine, "rideau", SORTIE + 110);
    const r = ronde(d);
    if (r) {
      const t = el("fx-ta-ronde", `<span>${r}</span>`, haut ? `top:${ah + 30}px;justify-content:flex-end;right:2px` : `top:${H / 2}px`, racine);   // ordinateur : sur la coupe ; téléphone : à droite du nom adverse
      an(t, [{ opacity: 0 }, { opacity: 1 }], { delay: CHOC + 220, duration: 160, easing: "linear" });
      t.animate([{ opacity: 1 }, { opacity: 0 }], { delay: SORTIE - 60, duration: 120, fill: "forwards" });
    }
    return TOTAL;
  };

  // courbe de Bézier CSS (pour retrouver, à partir des images clés, l'instant où la pièce passe sur la tranche)
  const bez = ([x1, y1, x2, y2]) => u => { let a = 0, b = 1; const B = (t, p, q) => 3 * p * t * (1 - t) ** 2 + 3 * q * t * t * (1 - t) + t ** 3; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; B(m, x1, x2) < u ? a = m : b = m; } return B(a, y1, y2); };
  const css = c => c ? `cubic-bezier(${c.join(",")})` : "linear";
  const son = (racine, n, ms, vol = 1) => racine.son && racine.son(n, Math.round(ms), vol);

  // --- la pièce : deux faces, une tranche faite de petits pans, le tout en 3D
  function face(nom, moi, qui, D, tete) {   // tete : portrait de Sehuy à la place de la légende
    const f = Math.round(D * .76), cw = Math.round(f * 1.38);
    const crans = `<svg viewBox="0 0 200 200" fill="none"><circle cx="100" cy="100" r="99" stroke="#7A5A1E" stroke-width="2"/><circle cx="100" cy="100" r="92" stroke="#7A5A1E" stroke-width="7" stroke-dasharray="1.6 5.6"/><circle cx="100" cy="100" r="85" stroke="#7A5A1E" stroke-width="2"/><circle cx="100" cy="100" r="83" stroke="#F8E3A6" stroke-width="1.5"/></svg>`;
    return `<div class="fx-ta-face ${moi ? "moi" : "lui"}">${crans}<div class="fx-ta-medaillon" style="width:${f}px;height:${f}px">${tete ? `<div class="fx-ta-art" style="inset:0;background:url('${tete}') center/cover"></div>` : illus(nom, f, f, cw, .52, .29)}</div>
      <div class="fx-ta-grave" style="font-size:${Math.round(D * (Array.from(qui).length > 9 ? .068 : .09))}px">${esc(qui)}</div></div>`;
  }

  FX.SC.piece = (racine, d) => {
    const W = innerWidth, H = innerHeight, haut = H > W * 1.1, { nb, adv } = noms(d), gagne = d.win ? 1 : 0, TOTAL = 2750;
    const D = Math.round(haut ? Math.min(W * .62, H * .29) : Math.min(400, H * .44)), ep = Math.max(10, Math.round(D * .075));
    const sol = Math.round(H * (haut ? .6 : .65)), y0 = sol - D / 2;      // centre de la pièce au repos
    const ombre = el("fx-ta-ombre", "", `left:${W / 2 - D * .42}px;top:${sol - D * .045}px;width:${D * .84}px;height:${D * .13}px`, racine);
    const vol = el("fx-ta-vol", "", `left:${W / 2 - D / 2}px;top:${y0 - D / 2}px;width:${D}px;height:${D}px`, racine);
    const piece = el("fx-ta-piece", "", "", vol);
    const N = 56, pan = Math.ceil(Math.PI * D / N) + 1;
    let tranche = "";
    for (let i = 0; i < N; i++) tranche += `<i style="width:${pan}px;height:${ep}px;left:${D / 2 - pan / 2}px;top:${D / 2 - ep / 2}px;background:${i % 2 ? "#8C6823" : "#C79F47"};transform:rotateZ(${i * 360 / N}deg) translateY(${-D / 2 + .6}px) rotateX(90deg)"></i>`;
    piece.innerHTML = tranche + face(d.a, true, "Toi", D) + face(d.b, false, abrege(nb, 12), D, d.tete);
    const [fa, fb] = piece.querySelectorAll(".fx-ta-face");
    fa.style.transform = `translateZ(${ep / 2}px)`; fb.style.transform = `rotateX(180deg) translateZ(${ep / 2}px)`;

    // Temps (ms) : pichenette, envol, deux rebonds, vacillement, repos. Le hasard change les tours, jamais la face finale.
    const DUR = 1950, tours = 4 + Math.floor(FX.rnd(0, 3)), F = tours * 360 + gagne * 180, PENTE = 13;
    const haute = Math.min(y0 - D * .5 - H * .03, H * .36);       // hauteur du lancer
    const k = t => t / DUR, rot = (x, z = 0) => `rotateX(${x}deg) rotateZ(${z}deg)`;
    const z = FX.rnd(8, 16) * (FX.rnd() < .5 ? -1 : 1);
    const DOUX = [.42, 0, .58, 1], SORT = [0, 0, .58, 1], MONTE = [.2, .62, .45, 1], TOMBE = [.55, 0, .8, .4];
    // rotation : [ms, angle autour de X, angle autour de Z, courbe]
    const ROT = [
      [0, PENTE, 0], [200, PENTE + 16, 0, [.25, .35, .6, .75]], [700, (F - 180) * .62, z, [.3, .4, .55, .9]],
      [1170, F - 180 + PENTE, 0], [1240, F - 180 + PENTE, 0, [.3, .2, .6, 1]],   // à plat, il montre l'autre face : 70 ms…
      [1520, F + PENTE - 8, z * .2], [1590, F + PENTE - 8, z * .2, DOUX],        // … le rebond la retourne
      [1665, F + PENTE + 24, -z * .15, DOUX], [1740, F + PENTE - 14, z * .1, DOUX], [1830, F + PENTE + 8, 0, DOUX], [1900, F + PENTE - 3, 0, DOUX], [DUR, F + PENTE, 0],
    ];
    piece.animate(ROT.map(([t, x, rz, c]) => ({ transform: rot(x, rz), offset: k(t), easing: css(c) })), { duration: DUR, fill: "both" });
    // hauteur : [ms, hauteur au-dessus du sol, échelle, courbe]
    const VOL = [
      [0, 0, 1, SORT], [180, -D * .06, .97, MONTE], [700, haute, 1.14, TOMBE], [1170, 0, 1], [1240, 0, 1, MONTE],
      [1390, haute * .2, 1.03, TOMBE], [1520, 0, 1], [1590, 0, 1, MONTE], [1665, haute * .045, 1, TOMBE], [1740, 0, 1], [DUR, 0, 1],
    ];
    vol.animate(VOL.map(([t, y, e, c]) => ({ translate: `0px ${-y}px`, scale: String(e), offset: k(t), easing: css(c) })), { duration: DUR, fill: "both" });
    // sons, tirés des images clés : un rebond à chaque retour au sol, quelques tintements quand la pièce passe sur la tranche
    const chocs = VOL.filter(([, y], i) => i && y <= 0 && VOL[i - 1][1] > 0).map(x => x[0]);
    const tranches = [];
    for (let t = 200, p = null; t <= chocs[0]; t += 4) {
      let i = ROT.findIndex(x => x[0] > t); const [t0, x0, , c] = ROT[i - 1], [t1, x1] = ROT[i], u = (t - t0) / (t1 - t0);
      const n = Math.floor((x0 + (x1 - x0) * (c ? bez(c)(u) : u) - 90) / 180);
      if (p !== null && n !== p) tranches.push(t); p = n;
    }
    son(racine, "jet", VOL[1][0]);
    const libres = tranches.filter(t => t > 300 && t < chocs[0] - 120);
    for (let i = 0; i < 3 && libres.length >= 3; i++) son(racine, "tourne", libres[Math.round(i * (libres.length - 1) / 2)], .8 - i * .15);
    chocs.forEach((t, i) => son(racine, "rebond", t, [1, .55, .3][i] || .2));
    son(racine, "pose", DUR);
    // l'ombre suit la hauteur, image clé par image clé
    ombre.animate(VOL.map(([t, y, , c]) => { const q = Math.max(0, y) / haute; return { scale: String(1 - .62 * q), opacity: .75 - .47 * q, offset: k(t), easing: css(c) }; }), { duration: DUR, fill: "both" });
    // le résultat : la phrase, rien d'autre
    const phrase = gagne ? `${adv} gagne le tirage au sort.` : "Tu gagnes le tirage au sort.";
    const res = el("fx-ta-res " + (gagne ? "lui" : "moi"), `<span>${esc(phrase)}</span>`, `top:${Math.round(sol + D * (haut ? .26 : .2))}px`, racine);
    an(res, [{ opacity: 0, translate: "0px 10px" }, { opacity: 1, translate: "0px 0px" }], { delay: DUR + 70, duration: 220 });
    return TOTAL;
  };
})();
