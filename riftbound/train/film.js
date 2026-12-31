// ------------------------------------------------------------ le film de la partie (2026-12-28) : regarder avant de lire
// Demande de l'utilisateur : « plus approfondie, visuel, mais quand même intuitif ». La courbe (histoire.js) pilote une scène :
//   - la partie telle qu'elle s'est jouée, un mini-plateau par fin de tour ; les unités glissent d'une position à la suivante ;
//   - « Et si ? » sur un tour coûteux : ton tour et celui de l'IA côte à côte, avec les vraies cartes de la partie, jusqu'à trois tours plus loin ;
//   - « En profondeur » : d'où viennent les variations, rapport de force, cartes restées en main.
// Positions réelles : images du rejeu. Positions du « Et si ? » : les vraies cartes de la partie (train.replay_turn, `film`) ; les
// chiffres écrits dessous sont les moyennes de tous les tirages. Fichier inliné par build.sh, style dans revue.css.
const RV_PAS = 1700;   // ms entre deux tours en lecture
const flSt = st => ({ pts: st.pts, main: st.p.map(p => p.hand.length), base: st.p.map((p, i) => p.base.map(u => [u.u, u.n, i, u.m, u.x ? 1 : 0])), bfs: st.bfs.map(b => ({ c: b.c, u: b.u.map(u => [u.u, u.n, u.c, u.m, u.x ? 1 : 0]), fd: (b.fds || []).map((f, i) => [(b.fdus || [])[i] ?? null, f[1], f[0]]) })) });
const flUOk = u => Array.isArray(u) && Number.isInteger(u[0]) && typeof u[1] === "string" && (u[2] === 0 || u[2] === 1) && Number.isInteger(u[3]);
const flFdOk = l => l === undefined || (Array.isArray(l) && l.length < 9 && l.every(f => Array.isArray(f) && (f[0] === null || Number.isInteger(f[0])) && typeof f[1] === "string" && (f[2] === 0 || f[2] === 1)));   // absent d'une revue d'avant le 2026-12-30
const flPosOk = e => isObj(e) && [e.pts, e.main].every(x => Array.isArray(x) && x.length === 2 && x.every(Number.isInteger)) && Array.isArray(e.base) && e.base.length === 2 && e.base.every(l => Array.isArray(l) && l.length < 99 && l.every(flUOk))
  && Array.isArray(e.bfs) && e.bfs.length >= 2 && e.bfs.length < 6 && e.bfs.every(b => isObj(b) && Array.isArray(b.u) && b.u.length < 99 && b.u.every(flUOk) && flFdOk(b.fd));
const flOk = f => Array.isArray(f) && f.length === 4 && f.every(e => flPosOk(e) && Array.isArray(e.coups) && e.coups.every(x => typeof x === "string"));

// ---------- mini-plateau
function flU(u) {
  const art = tileArt(u[1]);
  return `<i class="vgt ${u[2] ? "op" : "me"}${u[4] ? " x" : ""}" data-u="${u[0]}" title="${esc(u[1])}" style="${art}">${art ? "" : `<em>${esc(u[1].slice(0, 2))}</em>`}<b>${u[3]}</b></i>`;
}
// Une carte posée face cachée ([Hidden]) : la tienne avec son dessin, celle de l'adversaire de dos ; l'œil barré prend la place de la Might.
const FL_OEIL = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M4 20 20 4"/></svg>`;
const flFd = ([u, n, c]) => `<i class="vgt fdc ${c ? "op" : "me"}"${u === null ? "" : ` data-u="${u}"`} title="${n === "?" ? "Carte cachée" : esc(n)}" style="${tileArt(n)}"><b>${FL_OEIL}</b></i>`;
function flPlateau(N) {
  const F = RP.ft, rang = (i, cls) => `<div class="vgr ${cls}"><b class="vgs" data-s="${i}">${N.pts[i]}</b><div class="vgb">${N.base[i].map(flU).join("")}</div><span class="vgm" title="Cartes en main"><small>main</small>${N.main[i]}</span></div>`;
  return `<div class="vg">${rang(1, "op")}<div class="vgf" style="--nb:${N.bfs.length}">${N.bfs.map((b, z) => { const nom = F.bfs[z] || "Baron Pit", m = c => b.u.filter(u => u[2] === c), fd = c => (b.fd || []).filter(x => x[2] === c).map(flFd).join(""), f = l => l.reduce((s, u) => s + u[3], 0);
    return `<div class="vgz${b.c === 0 ? " c0" : b.c === 1 ? " c1" : ""}" style="background-image:linear-gradient(rgba(14,18,48,.45),rgba(14,18,48,.45)),url('${decor(F.bfs0[z] || nom, "")}')"><div class="vgu op">${m(1).map(flU).join("")}${fd(1)}</div><div class="vgn"><span>${esc(nom)}</span>${b.u.length ? `<small><b class="op">${f(m(1))}</b> – <b class="me">${f(m(0))}</b></small>` : ""}</div><div class="vgu me">${m(0).map(flU).join("")}${fd(0)}</div></div>`; }).join("")}</div>${rang(0, "me")}</div>`;
}
// Remplace un plateau en faisant glisser les unités de leur ancienne place à la nouvelle ; les mortes s'effacent, les nouvelles arrivent.
function flPose(el, N) {
  const av = new Map(), r0 = el.getBoundingClientRect(), pts = [...el.querySelectorAll(".vgs")].map(x => x.textContent);
  if (!sobre()) for (const x of el.querySelectorAll(".vgt[data-u]")) av.set(x.dataset.u, { r: x.getBoundingClientRect(), x });
  el.innerHTML = flPlateau(N); if (!av.size) return;
  for (const x of el.querySelectorAll(".vgt[data-u]")) {
    const a = av.get(x.dataset.u); av.delete(x.dataset.u);
    if (!a) { x.animate([{ opacity: 0, scale: ".6" }, { opacity: 1, scale: "1" }], { duration: 380, easing: "ease-out" }); continue; }
    const r = x.getBoundingClientRect(), dx = a.r.left - r.left, dy = a.r.top - r.top;
    if (Math.abs(dx) + Math.abs(dy) > 2) x.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0 0" }], { duration: 520, easing: "cubic-bezier(.3,.7,.2,1)" });
  }
  for (const { r, x } of av.values()) { const m = x.cloneNode(true); m.classList.add("mort"); m.removeAttribute("data-u"); m.style.left = r.left - r0.left + "px"; m.style.top = r.top - r0.top + "px"; el.append(m); m.animate([{ opacity: 1 }, { opacity: 0, scale: ".7", filter: "grayscale(1)" }], { duration: 520 }).finished.then(() => m.remove(), () => m.remove()); }
  el.querySelectorAll(".vgs").forEach((x, i) => { if (x.textContent !== pts[i]) x.animate([{ scale: "1.7" }, { scale: "1" }], { duration: 600, easing: "ease-out" }); });
}

// Les actions que l'IA la plus haute prévoyait à ta place, à chacun de tes tours (demande de l'utilisateur, 2026-12-29)
const rvIaDit = q => q.ia ? `<p class="rvpq flia"><b>L'IA de niveau ${LVL_MAX} aurait joué :</b> ${q.ia.s.map(x => `<span>${esc(rvFin(x))}</span>`).join(" → ")}</p>` : `<p class="rvpq flia"><b>L'IA de niveau ${LVL_MAX} aurait joué le même tour.</b></p>`;
const flPerte = r => Math.round(r.ia.p[0] * 100) - Math.round(r.me.p[0] * 100);   // comme les deux pourcentages affichés à côté
// ---------- la scène : un tour de la partie, ou un « Et si ? »
const flI = () => { const T = RP.ft.T; if (RP.fl === undefined || !T[RP.fl.i]) { const c = T.findIndex(t => { const q = rvJugTour(t); return q && rvPese(q); }); RP.fl = { i: Math.max(0, c), si: null }; } return RP.fl; };
function flStop() { if (RP && RP.flt) { clearInterval(RP.flt); RP.flt = null; } }
function flScene() {
  const S = $("rvScene"); if (!S || !RP || !RP.ft || !RP.ft.T.length) return;
  const L = flI(); return L.si === null ? flTour(S, L) : flSi(S, L);
}
function flTour(S, L) {
  const T = RP.ft.T, t = T[L.i], q = rvJugTour(t), cher = q && rvPese(q), A = esc(foe()), re = rvReacs(t)[0];
  if (S.dataset.m !== "tour") { S.dataset.m = "tour"; S.innerHTML = `<div class="flh"><button data-fl="-1" aria-label="Tour précédent">◀</button><div class="flt" id="flT" aria-live="polite"></div><button data-fl="1" aria-label="Tour suivant">▶</button><button id="flPlay" class="flpl"></button></div><div class="flc"><div class="flp" id="flP"></div><div class="fld" id="flD"></div></div><div id="flA"></div>`; }
  $("flT").innerHTML = `<b>Tour ${t.t}</b> <span class="${t.qui ? "op" : "me"}">${t.qui ? A : "toi"}</span>`; $("flPlay").textContent = RP.flt ? "Pause" : "Lecture";
  S.querySelector('[data-fl="-1"]').disabled = !L.i; S.querySelector('[data-fl="1"]').disabled = L.i === T.length - 1;
  flPose($("flP"), t.pos);
  $("flD").innerHTML = `<p class="flf">${rvDit(t).map(x => `<span>${x}</span>`).join(" ")}</p>${rvPtsHTML(t)}
    ${cher ? `<div class="flq"><p><b>Ce tour te coûte ${flPerte(q)} points de chances.</b></p>${rvBarre({ ...q.me, l: "" }, "me", "Ton tour")}${rvBarre({ ...q.ia, l: "" }, "ia", "Le tour de l'IA")}<button class="main" id="flEt">Et si tu avais joué comme l'IA ?</button></div>`
      : re ? `<div class="flq"><p><b>Pendant ce tour, un choix te coûte ${flPerte(re.r)} points de chances.</b> <span class="rvpq">${RV_REP}</span></p><p><span>Toi : ${esc(rvFin(re.r.me.l))}.</span> <span>L'IA : ${esc(rvFin(re.r.ia.l))}.</span></p><p>${esc(rvPhrases(re.r)[0])}</p></div>`
      : q ? `<p class="rvpq">${rvV(q) === "best" || rvV(q) === "mieux" ? "Bon tour : celui de l'IA ne fait pas mieux." : rvCle(q) ? `Petit doute : l'IA préférait une autre suite, d'environ ${flPerte(q)} points. L'écart ne se voit plus nettement à la fin du tour ${t.t + 3}.` : rvV(q) === "eq" ? `On ne sait pas : écart de ${rvPts(q)} points entre ton tour et celui de l'IA.` : "Tour correct : pas d'écart qui compte avec l'IA."}</p>` : ""}
    ${q ? rvIaDit(q) : ""}
    <button class="flv" data-rvk="${cher ? t.coups[0][0] : re ? re.k : t.k0}">${cher && duoPret(t) ? "Voir les deux tours coup par coup" : "Ouvrir sur le vrai plateau"}</button>`;
  $("flA").innerHTML = q ? flAutour(t, q) : "";
}
// « Jouer autour » (2026-12-29, demande de l'utilisateur : « c'est pas des échecs […] trouver le play qui a le plus de chances de passer »). Calcul
// du moteur (`juge::parade`) : chaque carte que l'adversaire peut encore avoir et payer, au pire moment ; probabilité exacte selon sa main.
// Sous FL_FORT, une carte n'a montré aucun effet dans les parties de contrôle (docs/wiki/pages/jouer-autour.md) : montrée à part, jamais citée.
const FL_FORT = .1, flCourt = c => esc(c.split(",")[0]);
// La phrase de conclusion : la première carte du tableau, contre les deux tours. x.d : baisse contre le tien et celui de l'IA (null : pas relevée).
function flDit(x, pm, pn) {
  if (x.b < FL_FORT) return "Aucune carte relevée ne coûte 10 points ou plus : rien de démontré à craindre.";
  const c = flCourt(x.n), [a, b] = [pm, pn].map((p, i) => x.d[i] === null ? null : rvPc(Math.max(0, p - x.d[i])));
  if (b === null) return `${c} n'est relevée que contre ton tour : au pire, il tombe à ${a}. Celui de l'IA est à ${rvPc(pn)}.`;
  if (a === null) return `${c} n'est relevée que contre le tour de l'IA : au pire, il tombe à ${b}. Le tien est à ${rvPc(pm)}.`;
  const e = parseInt(b) - parseInt(a), s = RV_CLE * 100;   // les pourcentages affichés ; moins de 4 points d'écart ne tranche rien
  return e >= s ? `S'il a ${c}, au pire : ${a} avec ton tour, ${b} avec celui de l'IA. Celui de l'IA garde plus de chances.` : e <= -s ? `S'il a ${c}, au pire : ${a} avec ton tour, ${b} avec celui de l'IA. Le tien garde plus de chances.` : `S'il a ${c}, au pire : ${a} avec ton tour, ${b} avec celui de l'IA. Trop proche pour les départager.`;
}
function flAutour(t, q) {
  const A = esc(foe()), M = q.me.au, I = q.ia && q.ia.au, C = new Map();
  // une ligne par carte : n nom, p probabilité qu'il l'ait, q moments (0 pendant ton tour, 1 au sien), d baisses, b la plus forte et son coup
  [M, I].forEach((a, i) => { if (a) for (const c of a.c) { const x = C.get(c[0]) || { n: c[0], p: 0, r: c[2], tot: c[3], q: new Set(), d: [null, null], b: 0, coup: "" }; x.q.add(c[6]); x.p = Math.max(x.p, c[1]); x.d[i] = Math.max(x.d[i] || 0, c[4]); if (c[4] > x.b) { x.b = c[4]; x.coup = c[5]; } C.set(c[0], x); } });
  const L = [...C.values()].sort((a, b) => (b.b >= FL_FORT) - (a.b >= FL_FORT) || b.p * b.b - a.p * a.b).slice(0, 4), forte = L.filter(x => x.b >= FL_FORT), faible = L.filter(x => x.b < FL_FORT);
  const lui = `<p><span>${q.adv.main > 1 ? `${A} a ${q.adv.main} cartes en main` : q.adv.main ? `${A} a 1 carte en main` : `${A} n'a plus de carte en main`}</span> <span>${t.adv > 1 ? `et ${t.adv} runes prêtes pour réagir pendant ton tour.` : t.adv ? "et 1 rune prête pour réagir pendant ton tour." : "et aucune rune prête : il ne peut presque rien faire pendant ton tour."}</span></p>`;
  if (!L.length) return `<section class="fla"><h4>Jouer autour</h4>${lui}<p>Aucune carte de son deck ne te coûte 4 points ou plus à elle seule, ni maintenant, ni à son prochain tour.</p></section>`;
  // Un tour qui ne tente rien « passe » toujours : on montre donc aussi ce qui reste si l'adversaire a la carte la plus coûteuse.
  const P = (nom, a, p, cls, s) => { const w = a.c.reduce((m, c) => c[4] >= FL_FORT && c[4] > m[4] ? c : m, ["", 0, 0, 0, 0]); return { nom, a, p, cls, s, w: w[0], pire: Math.max(0, p - w[4]) }; };
  const X = [P("Ton tour", M, q.me.p[0], "me")]; if (I) X.push(P("Le tour de l'IA", I, q.ia.p[0], "ia"));
  const [m, n] = X, fort = n && n.a.e > m.a.e ? n : m;
  // le plus sûr des tours essayés, s'il passe nettement plus souvent que le meilleur sans coûter de chances
  const R = q.autres.map(([s, p, a]) => P("Le plus sûr", a, p, "sur", s)).filter(x => x.a.passe >= fort.a.passe + .05 && x.a.e >= fort.a.e - .03).sort((x, y) => y.a.passe - x.a.passe || y.a.e - x.a.e)[0]; if (R) X.push(R);
  const dit = n ? flDit(L[0], m.p, n.p) : "";
  const bar = x => `<div class="flab ${x.cls}"><span>${x.nom}</span><i><b style="width:${(x.p * 100).toFixed(1)}%"></b><u style="width:${(x.pire * 100).toFixed(1)}%"></u></i><strong>${rvPc(x.p)}</strong></div><p class="flap">${x.w ? `<span>Au pire, ${rvPc(x.pire)} s'il a ${flCourt(x.w)}.</span> ` : ""}<span>${x.a.passe >= .995 ? "Aucune carte seule ne le casse." : `Passe dans ${rvPc(x.a.passe)} des cas.`}</span></p>`;
  const d = x => x === null ? `<b class="nul">–</b>` : x >= FL_FORT ? `<b class="fort">−${Math.round(x * 100)}</b>` : `<b>−${Math.min(9, Math.round(x * 100))}</b>`;
  const lig = ({ n: c, p, r, tot, q: mo, d: x, coup }) => `<tr title="${esc(cap(rvFin(coup)))}"><td>${ATL[c] ? mini(c) : ""}</td><td><b>${flCourt(c)}</b><small><span>${mo.size > 1 ? "pendant ton tour ou au sien" : mo.has(1) ? "à son prochain tour" : "pendant ton tour"}</span> · <span>${`${r} sur ${tot} pas encore vue${r > 1 ? "s" : ""}`}</span></small></td><td>${rvPc(p)}</td><td>${d(x[0])}</td>${I ? `<td>${d(x[1])}</td>` : ""}</tr>`;
  return `<section class="fla"><h4>Jouer autour</h4>${dit ? `<p class="flad"><b>${dit}</b></p>` : ""}${lui}
    <div class="flag"><div><h5>Tes chances, et s'il a la pire carte</h5>${X.map(bar).join("")}${R ? `<p class="rvpq"><span>Le plus sûr</span> : ${R.s.map(x => `<span>${esc(cap(rvFin(x)))}</span>`).join(" → ")}</p>` : ""}</div>
    <div><table class="flat"><thead><tr><th colspan="2">${forte.length ? "Carte à craindre" : "Effet pas démontré"}</th><th>Il l'a</th><th>Ton tour</th>${I ? "<th>L'IA</th>" : ""}</tr></thead><tbody>${forte.map(lig).join("")}${forte.length && faible.length ? `<tr class="flno"><th colspan="${I ? 5 : 4}">Effet pas démontré</th></tr>` : ""}${faible.map(lig).join("")}</tbody></table></div></div>
    <div class="small">Un tour passe si ${A} n'a aucune carte qui te coûte 10 points de chances ou plus : ne rien tenter passe toujours, sans rien rapporter. Calcul : la taille de sa main, ses runes, les cartes déjà vues et la liste de son deck ; une seule carte à la fois, jouée au pire moment : en vrai, elle coûte souvent moins. Sous 10 points, aucun effet n'a été vu dans les parties de contrôle. Tiret : carte pas relevée contre ce tour. Pour son prochain tour, c'est une estimation, pas encore confirmée.</div></section>`;
}
// Ce qui sépare les deux suites à cette étape : moyennes de tous les tirages, seulement ce qui est net
function flEcarts(q, e) {
  const o = q.dt[e].map(([m, s], i) => [i, m, s]).filter(([i, m, s]) => Math.abs(m) >= .25 && Math.abs(m) >= 2 * s && Math.abs(m) * RV_POIDS[i >> 1] >= .15).sort((a, b) => Math.abs(b[1]) * RV_POIDS[b[0] >> 1] - Math.abs(a[1]) * RV_POIDS[a[0] >> 1]).slice(0, 4);
  return o.length ? o.map(([i, m]) => `<span class="flx ${m > 0 === !(i & 1) ? "h" : "b"}"><b>${m > 0 ? "+" : "−"}${rvNb(Math.abs(m))}</b> <span>${RV_TIT[i >> 1]}</span> <small>${i & 1 ? esc(foe()) : "toi"}</small></span>`).join("") : `<span class="rvpq">Rien de net à cette étape.</span>`;
}
function flSi(S, L) {
  const t = RP.ft.T.find(x => x.j === L.si), q = rvJugTour(t); if (!q || !q.ia) { L.si = null; return flTour(S, L); }
  const A = esc(foe()), e = L.e, F = [q.me, q.ia];
  if (S.dataset.m !== "si" + L.si) { S.dataset.m = "si" + L.si;
    S.innerHTML = `<div class="flh"><button id="flBack">← Retour au film</button><div class="flt"><b>Et si… tour ${t.t}</b></div><button id="flPlay" class="flpl"></button></div>
      <div class="fle" role="group" aria-label="Étapes">${[0, 1, 2, 3].map(i => `<button data-fle="${i}"><b>Tour ${t.t + i}</b><span>${i & 1 ? A : "toi"}</span></button>`).join("")}</div>
      <div class="fl2">${["me", "ia"].map((c, i) => `<section class="${c}"><h4><i class="rvk"></i><span>${i ? "Le tour de l'IA" : "Ton tour"}</span> <b>${rvPc(F[i].p[0])}</b></h4><div class="flp" id="flP${i}"></div><ol class="flo" id="flO${i}"></ol></section>`).join("")}</div>
      <div class="flm"><p>Avec ton tour plutôt que celui de l'IA, en moyenne :</p><div class="flxs" id="flX"></div></div>
      ${q.autres.length ? `<details class="rvx"><summary>Autres suites essayées par l'IA</summary>${q.autres.map(([s, p]) => `<div class="hintrow"><span>${s.map(x => esc(rvFin(x))).join(" → ")}</span><span class="v">${rvPc(p)}</span></div>`).join("")}<div class="small">Premier tri sur ${RV_N1} tirages : à prendre comme un ordre de grandeur.</div></details>` : ""}
      <div class="small">Plateaux : les vraies cartes de ta partie, des deux côtés ; après ton tour, l'IA joue les deux camps. Chiffres : moyenne de ${q.n} tirages des cartes de ${A}, les plateaux peuvent donc finir autrement.</div>
      <button class="flv" data-rvk="${t.coups[0][0]}">${duoPret(t) ? "Voir les deux tours coup par coup" : "Ouvrir sur le vrai plateau"}</button>`; }
  $("flPlay").textContent = RP.flt ? "Pause" : "Lecture";
  for (const b of S.querySelectorAll("[data-fle]")) b.setAttribute("aria-pressed", +b.dataset.fle === e);
  F.forEach((c, i) => { flPose($("flP" + i), c.film[e]); $("flO" + i).innerHTML = c.film[e].coups.map(x => `<li>${esc(cap(rvFin(x)))}</li>`).join("") || `<li>Rien.</li>`; });
  $("flX").innerHTML = flEcarts(q, e);
}
function flVa(i) { const L = flI(); L.si = null; L.i = Math.max(0, Math.min(RP.ft.T.length - 1, i)); flScene(); rvPlot(); }
function flLecture() {
  if (RP.flt) { flStop(); return flScene(); }
  const L = flI(), si = L.si !== null; if (si && L.e === 3) L.e = -1; else if (!si && L.i === RP.ft.T.length - 1) L.i = -1;
  const pas = () => { if (!RP || !$("rvScene")) return flStop(); if (si) L.e++; else L.i++; if (si ? L.e >= 3 : L.i >= RP.ft.T.length - 1) flStop(); flScene(); if (!si) rvPlot(); };
  RP.flt = setInterval(pas, RV_PAS); pas();
}

// ---------- en profondeur : trois images, une phrase chacune
function flCascade(w) {   // chaque tour : ce que font les cartes et l'adversaire, puis ce que coûte ton tour
  const S = rvSuiteP(); if (S.length < 2) return "";
  // suite de niveaux mesurés : avant ton tour, après ton tour, et de même autour d'une réponse coûteuse pendant le tour adverse
  const T = RP.ft.T, end = RP.r.end || {}, P = []; let v = S[0].av, ch = 0, au = 0;
  const col = (nom, a, b, choix) => { const x = []; if (Math.abs(a - v) > .001) { x.push(["au", v, a]); au += a - v; } if (choix) { x.push(["cho", a, b]); ch += b - a; } v = b; P.push([nom, x, b]); };
  for (const t of T) { const q = S.find(x => x.t === t); if (q) col(t.t, q.av, q.ap, q.g); else for (const { r } of rvReacs(t)) col(t.t, r.ia.p[0], r.me.p[0], true); }
  if (end.winner === 0 || end.winner === 1) { const f = end.winner ? 0 : 1; if (Math.abs(f - v) > .001) col("fin", f, f, false); }
  const h = 170, g = 40, cw = (w - g - 6) / P.length, Y = p => 8 + (1 - Math.max(0, Math.min(1, p))) * (h - 32), lw = Math.min(16, cw * .36);
  let s = [0, .5, 1].map(p => `<line class="${p === .5 ? "ref" : "gr"}" x1="${g}" x2="${w - 6}" y1="${Y(p)}" y2="${Y(p)}"/><text class="ax" x="${g - 6}" y="${Y(p) + 4}" text-anchor="end">${rvPc(p)}</text>`).join("");
  P.forEach(([t, x, f], i) => { const X = g + i * cw; x.forEach(([c, a, b], u) => { const x1 = X + cw / 2 + (u - x.length / 2) * (lw + 2); s += `<rect class="${c}" x="${x1.toFixed(1)}" y="${Math.min(Y(a), Y(b)).toFixed(1)}" width="${lw.toFixed(1)}" height="${Math.max(2, Math.abs(Y(a) - Y(b))).toFixed(1)}" rx="2"/>`; });
    if (i < P.length - 1) s += `<line class="pl" x1="${(X + cw * .2).toFixed(1)}" x2="${(X + cw * 1.8).toFixed(1)}" y1="${Y(f).toFixed(1)}" y2="${Y(f).toFixed(1)}"/>`; s += `<text class="ax" x="${(X + cw / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle">${t === "fin" ? "fin" : t}</text>`; });
  const c = Math.round(-ch * 100), a = Math.round(au * 100), A = foe(), gagne = end.winner === 0;
  return `<section class="flg"><h4>D'où viennent les écarts</h4><p>${c < 4 ? `Tes tours ne te coûtent presque rien ; les cartes et le jeu de ${esc(A)} font le reste.` : gagne ? `Tes choix te coûtent environ ${c} points en route, sans te coûter la partie.` : a >= 0 ? `Tes choix expliquent toute la baisse ; les cartes et le jeu de ${esc(A)} t'aidaient plutôt.` : `Tes choix te coûtent environ ${c} points en tout, les cartes et le jeu de ${esc(A)} environ ${-a}.`}</p>
    <svg class="rvc" viewBox="0 0 ${w} ${h}" role="img" aria-label="Variation de tes chances, tour par tour">${s}</svg><div class="rvleg"><span><i class="cho"></i>Tes choix</span><span><i class="au"></i>Cartes et jeu de ${esc(A)}</span></div></section>`;
}
function flForces(w) {   // toi au-dessus de la ligne, l'adversaire dessous
  const T = RP.ft.T, A = foe(), N = T.length, h = 92, un = (tit, val, phrase) => { const V = T.map(val), M = Math.max(1, ...V.flat().filter(x => x !== null)), cw = w / N, bw = Math.max(3, Math.min(14, cw - 3)), k = (h / 2 - 9) / M;
    return `<div class="flfo"><b>${tit}</b><svg class="rvc" viewBox="0 0 ${w} ${h}" role="img" aria-label="${tit}"><line class="gr" x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}"/>${V.map(([a, b], i) => { const x = i * cw + (cw - bw) / 2, i0 = i === V.length - 1; return (a ? `<rect class="c0" x="${x.toFixed(1)}" y="${(h / 2 - 1 - a * k).toFixed(1)}" width="${bw.toFixed(1)}" height="${(a * k).toFixed(1)}" rx="2"/>` : "") + (b ? `<rect class="c1" x="${x.toFixed(1)}" y="${h / 2 + 1}" width="${bw.toFixed(1)}" height="${(b * k).toFixed(1)}" rx="2"/>` : ""); }).join("")}</svg><p>${phrase(V)}</p></div>`; };
  const might = t => [0, 1].map(c => t.pos.base[c].reduce((s, u) => s + u[3], 0) + t.pos.bfs.reduce((s, b) => s + b.u.filter(u => u[2] === c).reduce((x, u) => x + u[3], 0), 0));
  return `<section class="flg"><h4>Le rapport de force, tour par tour</h4><div class="flf3">${un("Might en jeu", might, V => { for (const c of [1, 0]) { let i = V.length; while (i > 0 && V[i - 1][c] > V[i - 1][1 - c]) i--; if (V.length - i >= 3) return c ? `${esc(A)} a plus de Might que toi du tour ${T[i].t} à la fin.` : `Tu as plus de Might que ${esc(A)} du tour ${T[i].t} à la fin.`; } return "Personne ne domine longtemps."; })}
    ${un("Cartes en main", t => t.pos.main, V => { const m = V.reduce((s, [a, b]) => s + a - b, 0) / V.length; return m >= 1 ? `Tu gardes en moyenne ${rvNb(m)} cartes de plus que ${esc(A)}.` : m <= -1 ? `${esc(A)} garde en moyenne ${rvNb(-m)} cartes de plus que toi.` : "Mains de taille proche."; })}
    ${un("Runes laissées prêtes", t => t.qui ? [null, t.runes[1]] : [t.runes[0], null], V => `Tu en laisses ${V.reduce((s, x) => s + (x[0] || 0), 0)} en tout à la fin de tes tours, ${esc(A)} ${V.reduce((s, x) => s + (x[1] || 0), 0)}.`)}</div><div class="rvleg"><span><i class="p0"></i>Toi, au-dessus</span><span><i class="p1"></i>${esc(A)}, dessous</span></div></section>`;
}
function flMain() {   // cartes restées en main à la fin d'au moins 3 de tes tours
  const T = RP.ft.T, C = new Map(); let mes = 0;
  T.forEach((t, i) => { if (t.qui) return; mes++; for (const [u, n] of t.main) { const c = C.get(u) || { n, de: i, a: i, k: 0, pay: 0 }; c.a = i; c.k++; const x = CARDS[n]; if (x && Number.isFinite(+x.e) && x.e !== "" && +x.e + (+x.p || 0) <= t.nr) c.pay++; C.set(u, c); } });
  const L = [...C.values()].filter(c => c.k >= 3).sort((a, b) => b.k - a.k || a.de - b.de).slice(0, 6); if (!L.length) return "";
  const der = T.map(t => t.qui).lastIndexOf(0), N = T.length, pc = i => (i / N * 100).toFixed(1) + "%";
  return `<section class="flg"><h4>Les cartes qui ont attendu dans ta main</h4><p>${`${esc(L[0].n.split(",")[0])} reste en main à la fin de ${L[0].k} de tes ${mes} tours.`}</p><div class="flma">${L.map(c => `<div class="flmr"><span class="rvart">${mini(c.n)}</span><span class="flmn">${esc(c.n.split(",")[0])}</span><span class="flmb"><i class="${c.a === der ? "reste" : ""}" style="left:${pc(c.de)};width:${pc(c.a - c.de + 1)}"></i></span><small>${c.pay ? `${c.k} tours, payable à ${c.pay}` : `${c.k} tours, jamais payable`}</small></div>`).join("")}</div><div class="small">Barre : tours où la carte est dans ta main ; dorée si elle y est encore à ton dernier tour. Payable : assez de runes en tout, sans compter la couleur ni une cible.</div></section>`;
}
document.addEventListener("click", e => {
  if (!RP || !$("rvScene")) return; const t = e.target.closest("#rvScene button, #rvScene [data-fle]"); if (!t || t.dataset.rvk !== undefined) return;
  const L = flI();
  if (t.id === "flPlay") return flLecture();
  flStop();
  if (t.dataset.fl) return flVa(L.i + +t.dataset.fl);
  if (t.id === "flEt") { L.si = RP.ft.T[L.i].j; L.e = -1; $("rvScene").scrollIntoView({ block: "start", behavior: sobre() ? "auto" : "smooth" }); if (sobre()) { L.e = 0; return flScene(); } return flLecture(); }
  if (t.id === "flBack") return flVa(L.i);
  if (t.dataset.fle) { L.e = +t.dataset.fle; return flScene(); }
});
addEventListener("keydown", e => {
  if (!$("rvScene") || !RP || RP.scan || e.ctrlKey || e.metaKey || e.altKey || !["ArrowLeft", "ArrowRight"].includes(e.key) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  e.preventDefault(); e.stopPropagation(); flStop(); const L = flI(), d = e.key === "ArrowLeft" ? -1 : 1;
  if (L.si === null) flVa(L.i + d); else { L.e = Math.max(0, Math.min(3, L.e + d)); flScene(); }
}, true);
