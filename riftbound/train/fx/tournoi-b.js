// Scènes de match et de tournoi (suite) : manche, champs de bataille révélés, résultat de ronde ou de duel, bilan.
// Un seul geste par scène, avec les objets réels (illustrations des cartes, feuille de tournoi). Aucun ornement.
// Le pseudo de l'ami vient du réseau : `nb` et `adv` passent toujours par esc().
(() => {
  const P = "fx-tb-";
  const E = s => esc(String(s == null ? "" : s));
  const NET = "cubic-bezier(.16,.9,.3,1)";   // départ vif, arrêt net, sans dépassement
  const el = (racine, sel) => racine.querySelector("." + P + sel);
  const els = (racine, sel) => [...racine.querySelectorAll("." + P + sel)];
  const joue = (e, images, duration, delay = 0) => e && e.animate(images, { duration, delay, easing: NET, fill: "both" });
  const parait = (e, delay, duration = 160) => joue(e, [{ opacity: 0 }, { opacity: 1 }], duration, delay);
  // ce qui s'inscrit sur la feuille, de gauche à droite
  const ecrit = (e, delay, duration) => joue(e, [{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], duration, delay);
  const son = (racine, n, ms, vol) => racine.son && racine.son(n, Math.round(ms), vol);

  const nom = n => { const i = String(n).indexOf(", "); return i < 0 ? [n, ""] : [n.slice(0, i), n.slice(i + 2)]; };
  const legende = n => { const [a, b] = nom(n || ""); return `<span class="${P}nom"><b>${E(a)}</b>${b ? `<i>${E(b)}</i>` : ""}</span>`; };
  // le dessin seul de la carte : la carte réelle, agrandie dans un cadre
  const portrait = (n, cls = "", a) => `<span class="${P}por ${cls}"><span style="${artHD(n || "", a)}"></span></span>`;
  const qui = (d, p) => p === 0 ? "Toi" : E(d.nb || "IA");
  const camp = (d, p) => `<div class="${P}camp ${P}p${p}">${portrait(p ? d.b : d.a, "", p ? "" : undefined)}<span class="${P}qui">${qui(d, p)}</span>${legende(p ? d.b : d.a)}</div>`;
  const score = s => `<div class="${P}score"><b class="${P}p0">${+s[0]}</b><em>–</em><b class="${P}p1">${+s[1]}</b></div>`;
  const pose = (racine, cls, html) => { racine.classList.add(P + "scene"); racine.innerHTML = `<div class="${P}c ${P}${cls}">${html}</div>`; };

  // ------------------------------------------------------------ 1. manche 2 ou 3 : les deux légendes se rapprochent du score
  FX.SC.manche = (racine, d) => {
    const w = d.wins || [0, 0];
    pose(racine, "manche", `<div class="${P}titre">Manche ${+d.game}</div>
      <div class="${P}decisive">${w[0] === 1 && w[1] === 1 ? "Manche décisive" : ""}</div>
      <div class="${P}duo">${camp(d, 0)}${score(w)}${camp(d, 1)}</div>`);
    els(racine, "camp").forEach((c, p) => joue(c, [{ translate: `${p ? 16 : -16}vw 0`, opacity: 0 }, { translate: "0 0", opacity: 1 }], 360));
    parait(el(racine, "score"), 450, 80);
    son(racine, "glisse", 120); son(racine, "cran", 450);
    return 1500;
  };

  // ------------------------------------------------------------ 2. champs de bataille, retournés en même temps (règle 486.5)
  FX.SC.champs = (racine, d) => {
    const carte = p => { const n = p ? d.bfb : d.bfa; return `<figure class="${P}terrain ${P}p${p}"><div class="${P}proprio"><b>${qui(d, p)}</b><span>${E(p ? d.b : d.a)}</span></div>
      <div class="${P}carte"><div class="${P}face ${P}dos"></div><div class="${P}face ${P}recto">${bfThumb(n || "", p ? "" : undefined)}<span class="${P}illu" style="background-image:url(&quot;${E(decor(n || "", p ? "" : undefined))}&quot;)"></span></div></div>
      <figcaption class="${P}bfnom">${E(n)}</figcaption></figure>`; };
    const moi = d.first === 0;
    pose(racine, "champs", `${carte(1)}${carte(0)}<div class="${P}annonce ${P}p${moi ? 0 : 1}${!moi && String(d.adv || "").length > 14 ? " " + P + "long" : ""}">${moi ? "Tu commences" : E(d.adv || "L'IA") + " commence"}</div>`);
    // le retournement : la tranche passe au milieu, les deux cartes ensemble
    els(racine, "dos").forEach(e => e.animate([{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }], { duration: 160, delay: 500, easing: "ease-in", fill: "both" }));
    els(racine, "recto").forEach(e => e.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 160, delay: 660, easing: "ease-out", fill: "both" }));
    els(racine, "bfnom").forEach(e => parait(e, 820));
    parait(el(racine, "annonce"), 1150);
    son(racine, "retourne", 660);
    return 2000;
  };

  // ------------------------------------------------------------ 3. résultat de ronde (tournoi) ou de match (duel) : la feuille
  const MOT = { w: "Gagnée", l: "Perdue", d: "Nulle" }, MATCHMOT = { w: "Match gagné", l: "Match perdu", d: "Match nul" };
  const totaux = d => `<div class="${P}total">${[["Gagnées", d.w, "w"], ["Perdues", d.l, "l"], ["Nulles", d.d, "d"]].map(([t, v, k]) => `<span class="${P}c${k}">${t}<b>${+v || 0}</b></span>`).join("")}</div>`;
  FX.SC.ronde = (racine, d) => {
    const res = MOT[d.res] ? d.res : "d", s = d.wins || [0, 0], n = +d.n || 0, tour = !d.duel && n > 0;
    pose(racine, "ronde", `<div class="${P}feuille"><div class="${P}tete">${tour ? `Ronde ${+d.ronde} sur ${n}` : "Match"}</div>
      <div class="${P}duo">${camp(d, 0)}${score(s)}${camp(d, 1)}</div>
      <div class="${P}case"><span class="${P}resultat ${P}c${res}">${(d.duel ? MATCHMOT : MOT)[res]}</span></div>${tour ? totaux(d) : ""}</div>`);
    parait(el(racine, "feuille"), 0, 180);
    // un seul geste : le résultat de la ronde s'inscrit sur la feuille
    ecrit(el(racine, "score"), 450, 220);
    ecrit(el(racine, "resultat"), 700, 320);
    son(racine, "papier", 80); son(racine, "cran", 700);
    return 1900;
  };

  // ------------------------------------------------------------ 4. bilan du tournoi : la feuille se remplit ligne par ligne
  FX.SC.bilan = (racine, d) => {
    const R = (d.rondes || []).slice(0, 12), n = R.length || 1;
    const pas = Math.min(190, Math.round(1600 / n)), fin = 300 + n * pas + 180;
    pose(racine, "bilan", `<div class="${P}feuille" style="--n:${n}">
      <div class="${P}entete">${portrait(d.a)}<div><div class="${P}tete">Tournoi</div>${legende(d.a)}</div></div>
      <table><colgroup><col class="${P}knum"><col class="${P}kvig"><col><col class="${P}kpts"><col class="${P}kres"></colgroup><thead><tr><th class="${P}num">Ronde</th><th colspan="2">Adversaire</th><th class="${P}pts">Manches</th><th class="${P}res">Résultat</th></tr></thead>
      <tbody>${R.map((r, i) => { const res = MOT[r.res] ? r.res : "d", s = r.w || [0, 0]; return `<tr><td class="${P}num">${i + 1}</td><td class="${P}vig">${portrait(r.lg, "", "")}</td><td class="${P}adv">${legende(r.lg)}</td><td class="${P}pts">${+s[0]}–${+s[1]}</td><td class="${P}res ${P}c${res}">${MOT[res]}</td></tr>`; }).join("")}</tbody></table>
      ${totaux(d)}</div>`);
    parait(el(racine, "feuille"), 0, 180);
    son(racine, "papier", 80);
    racine.querySelectorAll("tbody tr").forEach((tr, i) => { const t = 300 + i * pas; ecrit(tr, t, 170); son(racine, "cran", t, .4); });
    parait(el(racine, "bilan .fx-tb-total"), fin);
    son(racine, "cran", fin);
    if (R.length && +d.w === R.length) son(racine, "cloche", fin + 320);   // toutes les rondes gagnées
    return 3200;
  };
})();
