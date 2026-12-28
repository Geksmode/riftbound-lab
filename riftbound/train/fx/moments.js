(() => {
  // Grands moments : ouverture, tour, fin de partie, runes, épuiser / redresser. On ne bouge que des objets réels
  // (cartes, runes, texte de l'état du tour) ; une idée par évènement, départ vif et arrêt net.
  const $q = s => document.querySelector(s);
  const tel = () => MOBILE.matches;
  const fini = () => !!V && V.winner !== null && V.winner !== undefined;
  const NET = "cubic-bezier(.15,.7,.3,1)", PART = "cubic-bezier(.6,0,.85,.4)";   // aucun dépassement

  // ---------------- ouverture : les deux cartes de légende, de part et d'autre de la bulle du mulligan
  let intro = 0;   // fin de l'ouverture : pas de titre de tour par-dessus
  const titre = n => { const [nom, ...reste] = String(n).split(/, | - /); return `<b>${esc(nom)}</b><small>${esc(reste.join(", "))}</small>`; };
  function faceAface() {
    if (!FX.full() || RP || !V || !V.st || fini()) return;
    const W = innerWidth, H = innerHeight, bul = $q("#fbar"), r = bul && !bul.hidden ? bul.getBoundingClientRect() : null;
    // téléphone : au-dessus de la bulle ; ordinateur : une carte de chaque côté
    const libre = r ? r.top : H, cw = tel() ? Math.min(W * .4, (libre - 90) / 1.4) : Math.min(300, (r ? r.left : W * .4) - 80, H * .45), ch = cw * 1.4;
    const cy = tel() ? Math.max(ch / 2 + 12, (libre - 70) / 2) : H / 2 - 30;
    FX.fly(FX.node("", "fx-moments-nuit"), [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .86 }, { opacity: 0 }], 1500);
    for (const [pid, s] of [[MEP, -1], [OPP(), 1]]) {
      const x = tel() ? W / 2 + s * W * .25 : r ? (s < 0 ? r.left / 2 : (r.right + W) / 2) : W * (.5 + s * .22), n = V.st.p[pid].leg.n;
      const g = FX.ghost({ x, y: cy, w: cw, h: ch }, { name: n, ex: exU(null, n, pid) });
      const nom = FX.node(pid !== MEP && rival() ? `<b>${RIVAL}</b><small>joue ${esc(n)}</small>` : titre(n), "fx-moments-nom", `left:${x - cw / 2}px;width:${cw}px;top:${cy + ch / 2 + 10}px`);
      const k = [{ translate: `${s * (W / 2)}px 0`, opacity: 1, easing: NET }, { translate: "0 0", opacity: 1, offset: .26 }, { translate: "0 0", opacity: 1, offset: .86, easing: PART }, { translate: `${s * 40}px 0`, opacity: 0 }];
      FX.fly(g, k, 1500);
      FX.fly(nom, [{ opacity: 0 }, { opacity: 0, offset: .26 }, { opacity: 1, offset: .34 }, { opacity: 1, offset: .86 }, { opacity: 0 }], 1500);
    }
    intro = performance.now() + 1500;
  }
  // « start » : premier rendu d'une partie neuve (launchGame, BO1) ; jamais à une reprise ni en replay. En BO3 et en duel, la scène « vs » le remplace.
  FX.on("start", () => requestAnimationFrame(faceAface));

  // ---------------- tour : au tien, deux mots sur le plateau ; au sien, seule la ligne d'état du tour se pose
  let mot = null;
  FX.on("turn", e => {
    if (!FX.full() || fini() || performance.now() < intro) return;
    if (mot) mot.remove();
    if (!e.mine) return void FX.anim(() => $q(tel() ? "#mTurn" : "#turnInfo"), [{ translate: "0 -6px", opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 260, easing: NET });
    const bf = FX.box($q("#board .bfrow")); if (!bf) return;
    mot = FX.node(`<b>À toi</b><small>Tour ${+e.t}</small>`, "fx-moments-tour", `left:${bf.x}px;top:${bf.y + bf.h * .25}px`);
    FX.fly(mot, [{ translate: "-50% calc(-50% + 14px)", opacity: 0, easing: NET }, { translate: "-50% -50%", opacity: 1, offset: .25 }, { translate: "-50% -50%", opacity: 1, offset: .8 }, { translate: "-50% -50%", opacity: 0 }], 800);
  });

  // ---------------- fin de partie : la carte de la légende gagnante et un mot ; la bulle reste devant, utilisable
  FX.on("over", e => {
    if (!FX.full()) return;
    requestAnimationFrame(() => document.querySelectorAll(".fxf").forEach(f => f.remove()));   // les « +N » des derniers points
    if ($q("#aiLine").classList.contains("opp")) toast("");   // « … termine son tour » n'a plus rien à dire
    if (mot) mot.remove();
    const nul = e.winner !== 0 && e.winner !== 1, W = innerWidth, H = innerHeight;
    const bul = $q("#fbar"), r = bul && !bul.hidden ? bul.getBoundingClientRect() : null;
    const dessus = r ? r.top : H, dessous = r ? H - r.bottom : 0, libre = Math.max(dessus, dessous), haut = dessous > dessus ? r.bottom : 0;
    const th = tel() ? 70 : 110, ch = Math.max(0, Math.min(tel() ? 300 : 440, libre - th - 32)), cy = haut + (libre - th) / 2, x = r ? r.left + r.width / 2 : W / 2;
    const tient = [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .85 }, { opacity: 0 }];
    FX.fly(FX.node("", "fx-moments-nuit"), tient, 1800);
    if (!nul && ch > 80) { const g = FX.ghost({ x, y: cy, w: ch / 1.4, h: ch }, { name: V.st.p[e.winner].leg.n, ex: exU(null, "", e.winner) });
    if (!e.won && rival()) g.style.background = `url('${tete(rivalLvl(), "estampe")}') center / cover`;   // Sehuy a gagné : son estampe
    FX.fly(g,
      [{ translate: `0 ${e.won ? 60 : -60}px`, opacity: 0, easing: NET }, { translate: "0 0", opacity: 1, offset: .25 }, { translate: "0 0", opacity: 1, offset: .85 }, { translate: "0 0", opacity: 0 }], 1800); }
    // le mot attend que la carte soit arrêtée
    FX.fly(FX.node(nul ? "Partie nulle" : e.won ? "Victoire" : "Défaite", "fx-moments-mot" + (e.won ? " v" : ""), `top:${nul ? cy : cy + ch / 2 + 8}px;left:${x - W}px;width:${2 * W}px`),
      [{ opacity: 0 }, { opacity: 0, offset: .29 }, { opacity: 1, offset: .3 }, { opacity: 1, offset: .85 }, { opacity: 0 }], 1800);
  });

  // ---------------- runes : le geste de la rune elle-même
  const rangee = pid => `#board .half.${pid === MEP ? "p0" : "p1"} .zrunes`;
  const slot = (pid, i) => $q(`${rangee(pid)} > .runeslot:nth-child(${i + 1})`);
  const dom = c => RUNE[c.slice(0, 2)] || "";
  FX.on("runes", e => {
    if (!FX.full()) return;
    const { pid, a, b } = e;
    // posées : chacune glisse à sa place
    for (let j = 0; j < Math.min(4, e.added); j++) {
      const i = b.length - e.added + j;
      FX.anim(() => slot(pid, i), [{ translate: "0 -18px", opacity: 0 }, { translate: "0 0", opacity: 1 }], { duration: 220, delay: j * 90, easing: NET, fill: "backwards" });
    }
    // recyclées : la carte de rune retourne à la réserve
    if (e.recycled) {
      const reste = b.map(c => c.slice(0, 2)), parties = [];
      a.forEach((c, i) => { const k = reste.indexOf(c.slice(0, 2)); if (k >= 0) reste.splice(k, 1); else parties.push([c, i]); });
      const res = FX.box($q(`${rangee(pid)} .res-line span:nth-child(2)`));
      if (res) parties.slice(0, 4).forEach(([c, i], j) => {
        const s = FX.box(slot(pid, Math.min(i, b.length - 1))) || FX.box($q(rangee(pid))); if (!s) return;
        const h = Math.max(s.h, tel() ? 22 : 56), w = h * .72;
        FX.fly(FX.node("", "fx-moments-rune", `left:${s.x - w / 2}px;top:${s.y - h / 2}px;width:${w}px;height:${h}px;${art(dom(c) + " Rune", pid === MEP ? undefined : "")}`),
          [{ translate: "0 0", scale: "1", opacity: 1 }, { translate: `${res.x - s.x}px ${res.y - s.y}px`, scale: ".3", opacity: 0 }], { duration: 320, delay: j * 70, easing: PART });
      });
    }
    // dépensées : la rune pivote de debout à couchée
    if (e.spent) b.map((c, i) => i).filter(i => b[i].endsWith("x") && a[i] && !a[i].endsWith("x")).slice(0, 6).forEach((i, j) => {
      FX.anim(() => { const s = slot(pid, i); return s && s.firstElementChild; }, [{ rotate: "-90deg" }, { rotate: "0deg" }], { duration: 200, delay: j * 40, easing: NET, fill: "backwards" });
    });
  });

  // ---------------- épuiser / redresser : la carte bascule un peu dans le sens du geste et s'arrête net
  const bascule = (uid, deg, delay = 0) => FX.anim(() => FX.unit(uid), [{ rotate: deg + "deg" }, { rotate: "0deg" }], { duration: 200, delay, easing: NET, fill: "backwards" });
  FX.on("exhaust", e => { if (FX.full()) bascule(e.uid, -10); });
  let pretes = [];
  FX.on("ready", e => {
    if (!FX.full()) return;
    // plus de 4 à la fois (début de tour) : de gauche à droite
    if (!pretes.length) queueMicrotask(() => {
      const l = pretes.map(u => ({ u, b: FX.box(FX.unit(u)) })).filter(x => x.b).sort((p, q) => p.b.x - q.b.x); pretes = [];
      const pas = l.length > 4 ? Math.min(60, 400 / l.length) : 0;
      l.forEach((x, i) => bascule(x.u, 10, i * pas));
    });
    pretes.push(e.uid);
  });
})();
