// ------------------------------------------------------------ écran partagé de la revue (2026-12-30) : ton tour et celui de l'IA, coup par coup
// Demande de l'utilisateur : « on comprend rien avec les flèches, il faudrait un split screen avec le play qu'on a fait à gauche et le play que
// l'IA aurait fait à droite ». Au premier coup d'un tour analysé où l'IA joue autrement, #duo prend la place du plateau : de chaque côté, la
// position avant le coup en cours, ce coup seul fléché, puis la fin du tour et la réponse adverse. Tout vient du film du jugement
// (train.replay_turn), dans le vrai monde depuis le 2026-12-31 : à gauche ta partie, réactions des deux joueurs comprises ; à droite le tour de l'IA face
// aux mêmes cartes adverses. Positions et réactions relevées par le moteur, rien n'est rejoué ni déduit ici.
// L'état vit dans RP, car show() et rpCtrl() réécrivent la page : RP.duo = { j : tour, i : étape, tous : listes ouvertes (téléphone) },
// RP.duoNon = tours où l'utilisateur a demandé le plateau. Fichier inliné par build.sh, style dans revue.css.
const DUO_PLEIN = matchMedia("(max-width: 999px)");   // téléphone et tablette : tout l'écran ; sinon la place du plateau
const DUO_MAX = 99;   // coups par tour, au plus, dans une revue gardée
// Une revue restaurée est une donnée non sûre ; une revue d'avant le 2026-12-30 n'a pas ces champs : pas d'écran partagé, le reste se lit.
const duoNul = x => x === null || x === undefined;
const duoPasOk = p => rvPasOk(p) && typeof p.k === "string" && [p.src, p.mover].every(x => duoNul(x) || Number.isInteger(x) || x === "legend") && (duoNul(p.loc) || p.loc === "base" || (Number.isInteger(p.loc) && p.loc >= 0 && p.loc < 6)) && (p.us || []).length < 40;
const duoReacOk = e => Array.isArray(e.reac) && e.reac.length <= DUO_MAX && e.reac.every(r => Array.isArray(r) && (r.length === 3 || (r.length === 4 && Number.isInteger(r[3]))) && Number.isInteger(r[0]) && r[0] >= -1 && r[0] < Math.max(1, e.coups.length) && (r[1] === 0 || r[1] === 1) && typeof r[2] === "string");
const duoFilmOk = ({ film: [e, rep] }) => [e.av, e.pas].every(l => Array.isArray(l) && l.length && l.length <= DUO_MAX && l.length === e.coups.length) && e.av.every(flPosOk) && e.pas.every(duoPasOk) && duoReacOk(e) && duoReacOk(rep);
// Rang de chaque coup montré dans la suite jouée ; -1 : ajouté par l'IA, parce que ta partie s'est finie pendant ce tour. Absent avant le 2026-12-30
const duoNo = ({ film: [e] }) => Array.isArray(e.no) && e.no.length === e.pas.length && e.no.every(i => Number.isInteger(i) && i >= -1 && i < DUO_MAX) ? e.no : null;
const duoAjout = c => { const i = (duoNo(c) || []).indexOf(-1); return i < 0 ? DUO_MAX : i; }, DUO_AJOUT = "Ta partie s'est finie ici : l'IA joue la suite.";
const duoPret = t => { const q = rvJugTour(t); return q && q.ia && duoFilmOk(q.me) && duoFilmOk(q.ia) ? q : null; };
// Le tour à montrer maintenant, ou null
function duoTour() {
  if (!RP || RP.pz || RP.timer || RP.scan || RP.fk !== RP.k) return null;
  const t = rvTourDe(RP.k); return t && t.coups[0][0] === RP.k && !(RP.duoNon && RP.duoNon.has(t.j)) && duoPret(t) ? t : null;
}
const duoOn = () => !!RP && !!$("duo") && !$("duo").hidden;

// ---------- les étapes : les coups 1 à N, la fin du tour (N), la réponse adverse (N + 1)
const duoN = c => { const i = c.film[0].pas.findIndex(p => p.k === "end"); return i < 0 ? c.film[0].pas.length : i; };   // « finir le tour » n'est pas un coup
const duoCles = c => c.film[0].pas.slice(0, duoN(c)).map((p, i) => c.film[0].coups[i] + (p.k === "act" ? JSON.stringify([p.t1, p.loc]) : ""));   // le texte dit la carte, les cibles, la destination et l'unité déplacée ; pas les cibles d'une capacité
function duoPlan(q) {
  const [a, b] = [duoCles(q.me).map((x, i) => i < duoAjout(q.me) ? x : null), duoCles(q.ia)], n = Math.max(a.length, b.length); let s = 0; while (s < n && a[s] === b[s]) s++;
  return { n, sep: s < n ? s : -1, ordre: s < n && a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n") };
}
const duoSepTxt = P => P.ordre ? "Mêmes coups, dans un autre ordre." : "Ici, les deux tours se séparent.";
// Ce qu'un côté montre à l'étape i : titre, texte, position, coup fléché ou null, réactions, coups adverses
function duoEtape(q, c, i, N) {
  const e = c.film[0], n = duoN(c), reac = (f, k) => f.reac.filter(r => r[0] === k || (k === 0 && r[0] < 0));
  if (i < n) return { no: i, tit: `Coup ${i + 1} sur ${n}`, txt: cap(e.coups[i]), pos: e.av[i], pas: e.pas[i], reac: reac(e, i) };
  // partie gagnée ou perdue pendant ce tour (film[0]) ou pendant la réponse (film[1])
  const der = n < e.pas.length, r = c.film[1], fini = p => p.fin === 0 ? "Tu gagnes la partie." : p.fin === 1 ? `${foe()} gagne la partie.` : p.fin === null ? "" : "Partie nulle.";
  if (i <= N) { const p = der ? e.av[n] : e, f = der ? "" : fini(e), deb = `Début du tour ${q.t + 1}`;
    return { no: n, tit: f ? "Fin de la partie" : i < N ? "Tour fini" : der ? "Fin du tour" : deb, txt: f || (i < N ? (der ? "Rien de plus n'est joué de ce côté." : deb) : der ? "Tout est joué, juste avant de finir le tour." : ""), pos: p, reac: der && i === N ? reac(e, n) : [] }; }
  const f = fini(r); return fini(e) ? { no: n + 1, tit: "Fin de la partie", txt: f, pos: r, reac: [] } : { no: n + 1, tit: `Après la réponse de ${foe()}`, sous: f || "début de ton tour suivant", rep: r, pos: r, reac: [] };
}
// r[3] : la carte cachée que cette réaction retourne ; son dessin se voit à côté du texte (`art`), sa place sur le plateau est entourée (duoFleches)
const duoReac = (l, art) => l.map(r => `<small class="duor${art && r.length > 3 ? " fdr" : ""}">${art && r.length > 3 ? duoCarte(rvNoms(r[2])[0], true) : ""}${r[1] ? `<b>${esc(foe())} réagit :</b>` : "<b>Tu réagis :</b>"} <span>${esc(r[2])}</span></small>`).join("");
const duoCarte = (n, fd) => n ? `<i class="duoi${fd ? " fdc" : ""}" title="${esc(n)}" style="${artHD(n)}">${fd ? `<b>${FL_OEIL}</b>` : ""}</i>` : "";
// La réponse adverse : ses coups, chacun suivi des réactions qu'il provoque
const duoRep = r => (r.coups.map((x, k) => `<span class="duoa"><span>${esc(cap(rvFin(x)))}</span>${duoReac(r.reac.filter(y => y[0] === k || (k === 0 && y[0] < 0)), true)}</span>`).join("") || `<span class="duoa">${esc(foe())} finit son tour sans rien jouer.</span>${duoReac(r.reac, true)}`);
const duoFds = v => v.bfs.flatMap(b => b.fd || []);
// Cartes à montrer en grand : la carte jouée, ou les unités déplacées ; l'œil barré sur une carte que ce coup cache, ou joue depuis sa face cachée
const duoArt = E => { const L = !E.pas ? [] : rvNoms(E.txt).slice(0, E.pas.k === "move" ? 3 : 1); return L.map(n => duoCarte(n, E.pas.k === "hide" || (E.pas.k === "play" && duoFds(E.pos).some(f => f[0] === E.pas.src)))).join(""); };

// ---------- l'écran
function duoMaj() {
  const t = duoTour(); let D = $("duo");
  document.body.classList.toggle("duo", !!t);
  for (const x of [$("board"), $("track"), document.querySelector(".shell")]) x.inert = false;
  if (!t) { if (D) { D.hidden = true; D.innerHTML = ""; D.dataset.m = ""; } return; }
  const plein = DUO_PLEIN.matches;
  if (!D) { D = document.createElement("section"); D.id = "duo"; D.setAttribute("aria-label", "Ton tour et celui de l'IA, coup par coup"); }
  const P = plein ? document.body : document.querySelector(".boardgrid"); if (D.parentElement !== P) P.append(D);
  for (const x of plein ? [document.querySelector(".shell")] : [$("board"), $("track")]) x.inert = true;   // caché : ni cliquable, ni lu
  const q = rvJugTour(t), L = duoPlan(q), C = [q.me, q.ia], A = esc(foe());
  if (!RP.duo || RP.duo.j !== t.j || RP.duo.q !== q) RP.duo = { j: t.j, q, i: Math.max(0, L.sep), tous: false };
  const S = RP.duo, m = `${RP.g.id}/${t.j}/${plein}`; D.hidden = false;
  if (D.dataset.m !== m || S.vu !== q) { D.dataset.m = m; S.vu = q;
    const no = duoNo(q.me), saute = q.me.film[0].fin === null ? q.me.pas.length - (no ? no.filter(i => i >= 0) : q.me.film[0].pas).length : 0;
    const dit = `<div class="duod">${rvPrud(q)}${rvCoutHTML(q)}${rvFaitsHTML(q)}</div>`;   // téléphone : sous les deux plateaux, qui doivent se voir sans défiler
    D.innerHTML = `<header class="duoh"><p class="duov">${esc(rvVerdict(q))}</p><button id="duoNon">Voir le plateau</button>${plein ? "" : dit}
        <div class="duon" role="group" aria-label="Étapes du tour"><button data-duod="-1" aria-label="Coup précédent">◀</button><div class="duoe"><b id="duoE"></b><span id="duoS"></span></div><button data-duod="1" aria-label="Coup suivant">▶</button></div></header>
      <div class="duoc">${C.map((c, x) => `<section class="${x ? "ia" : "me"}">${rvBarre({ ...c, l: "" }, x ? "ia" : "me", `<span>${x ? "Le tour de l'IA" : "Ton tour"}</span> <small>chances après ce tour</small>`)}
        <div class="duop flp" aria-hidden="true"></div><div class="duok"></div><ol class="duol"></ol><svg class="duof" aria-hidden="true"></svg></section>`).join("")}</div>
      <button id="duoTous" aria-expanded="false">Tous les coups</button>
      ${plein ? dit : ""}<div class="duox small">${duoAussi(t)}${saute > 0 ? `<p>${saute > 1 ? `${saute} de tes coups ne sont pas montrés : ils ne sont plus possibles dans ce tirage.` : "Un de tes coups n'est pas montré : il n'est plus possible dans ce tirage."}</p>` : ""}<p><span>${q.vr ? "À gauche, ton tour tel que tu l'as joué, réactions comprises." : "À gauche, tes coups ; les réactions et les réponses sont choisies par l'IA."}</span> <span>${`${A} a ses vraies cartes des deux côtés. L'IA joue pour ${A} face au tour de droite, et pour les deux joueurs après ton tour.`}</span></p><p>${`Les chances viennent de ${q.n} tirages de ses cartes : les plateaux peuvent finir autrement.`}</p><p>Trait fin : marge due aux cartes cachées.</p>${C.some(c => [...c.film[0].av, ...c.film].some(v => duoFds(v).length)) ? "<p>Œil barré : carte posée face cachée (Hidden).</p>" : ""}</div>
      <div class="duolu" id="duoLu" aria-live="polite"></div>`; }
  const i = S.i = Math.max(0, Math.min(L.n + 1, S.i)), E = C.map(c => duoEtape(q, c, i, L.n));
  D.querySelector('[data-duod="-1"]').disabled = !i; D.querySelector('[data-duod="1"]').disabled = i > L.n;
  $("duoE").textContent = i < L.n ? `Coup ${i + 1}` : i === L.n ? "Fin du tour" : `Après la réponse de ${foe()}`;
  $("duoS").textContent = L.sep < 0 ? "Mêmes coups des deux côtés." : i < L.sep ? "Même coup des deux côtés." : i === L.sep ? duoSepTxt(L) : "";
  D.classList.toggle("tous", S.tous); $("duoTous").setAttribute("aria-expanded", S.tous);
  const cout = rvCout(q), rang = cout && duoNo(q.me) ? duoNo(q.me).indexOf(cout.i) : -1, cher = (y, k) => !y && k === rang ? ` <em class="rvcm">${RV_COUT}</em>` : "";   // sa ligne dans ce tirage
  [...D.querySelectorAll(".duoc > section")].forEach((x, y) => {
    const c = C[y], e = E[y], f = c.film[0], n = duoN(c), pl = x.querySelector(".duop");
    if (pl.dataset.i !== `${i}`) { pl.dataset.i = i; flPose(pl, e.pos); }
    x.querySelector(".duok").innerHTML = `${duoArt(e)}<div><b class="duot"><span>${esc(e.tit)}</span>${cher(y, e.no)}${e.sous ? ` · <small>${esc(e.sous)}</small>` : ""}</b>${e.rep ? `<p class="duoq">${duoRep(e.rep)}</p>` : e.txt ? `<p>${esc(e.txt)}</p>` : ""}${duoReac(e.reac, true)}${!y && i < n && i >= duoAjout(c) ? `<small class="duoaj">${DUO_AJOUT}</small>` : ""}</div>`;
    const li = (k, txt, sous, no) => `${k === L.sep || (L.sep > n && k === n) ? `<li class="duos">${duoSepTxt(L)}</li>` : ""}${!y && k === duoAjout(c) ? `<li class="duoaj">${DUO_AJOUT}</li>` : ""}<li${k === e.no ? ' aria-current="step"' : ""}><button data-duo="${k < n ? k : L.n + k - n}"><i>${no}</i><span><span>${txt}</span>${cher(y, k)}</span></button>${sous}</li>`;
    x.querySelector(".duol").innerHTML = f.coups.slice(0, n).map((s, k) => li(k, esc(cap(s)), duoReac(f.reac.filter(r => r[0] === k)), k + 1)).join("")
      + li(n, n < f.pas.length ? esc(cap(rvFin(f.coups[n]))) : f.fin === null ? `Début du tour ${q.t + 1}` : "Fin de la partie", n < f.pas.length ? duoReac(f.reac.filter(r => r[0] === n)) : "", "")
      + (f.fin === null ? li(n + 1, `Après la réponse de ${A}`, "", "") : "");
  });
  $("duoLu").innerHTML = E.map((e, x) => `<p><span>${x ? "Le tour de l'IA" : "Ton tour"}</span> : <span>${esc(e.tit)}</span>. <span>${esc(e.txt || "")}</span></p>`).join("");
  duoFleches();
}
// Vieille partie dont les réactions n'ont pas pu être relevées (train/fil.rs) : ces choix sont ceux de l'IA
const duoAussi = t => t.moi && t.moi.length && !(rvJugTour(t) || {}).vr ? `<p class="duow">Pendant ce tour, tu as aussi réagi avec ${esc(t.moi.join(", "))}. Ici, l'IA choisit les réactions à ta place.</p>` : "";

// ---------- le coup en cours, fléché dans chaque colonne (coordonnées de mise en page : justes pendant que les unités glissent)
function duoRect(e, sec) { let x = 0, y = 0; for (let n = e; n && n !== sec; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return { x, y, w: e.offsetWidth, h: e.offsetHeight }; }
function duoFleches() {
  if (!duoOn()) return "";
  const q = RP.duo.q, N = duoPlan(q).n;
  [...document.querySelectorAll("#duo .duoc > section")].forEach((sec, y) => {
    const e = duoEtape(q, y ? q.ia : q.me, RP.duo.i, N), p = e.pas, svg = sec.querySelector(".duof"), F = [];
    const pl = sec.querySelector(".duop");
    sec.querySelectorAll(".vis, .zon, .rea").forEach(x => x.classList.remove("vis", "zon", "rea")); svg.innerHTML = "";
    for (const r of e.reac) if (r.length > 3) { const x = pl.querySelector(`.fdc[data-u="${+r[3]}"]`); if (x) x.classList.add("rea"); }
    if (!p) return;
    const un = u => pl.querySelector(`.vgt[data-u="${+u}"]:not(.mort)`), vu = u => { const x = un(u); if (x) x.classList.add("vis"); return x; };
    const z = duoNul(p.loc) ? null : p.loc === "base" ? pl.querySelector(".vgr.me") : pl.querySelectorAll(".vgz")[p.loc]; if (z) z.classList.add("zon");
    const tg = [...(p.t1 || []), ...(p.t2 || [])].filter(Number.isInteger).map(vu).filter(Boolean), main = sec.querySelector(".duok > .duoi");
    if (p.k === "move") (p.us || [p.src]).map(vu).forEach(u => F.push([u, z]));
    else { const s = (Number.isInteger(p.src) && vu(p.src)) || main, m = duoNul(p.mover) ? null : vu(p.mover); [...new Set(tg)].forEach(t => F.push([s, t]));
      if (m) F.push([m, z]); else if (z) F.push([tg.length && p.dst ? tg[0] : tg.length ? null : s, z]); }
    svg.innerHTML = F.map(([a, b]) => duoTrait(a, b, sec)).join("");
  });
  return "";
}
// D'une carte à une cible, ou à une place libre d'une zone (à côté des unités déjà là) : la pointe ne désigne jamais une unité qui n'est pas visée
function duoTrait(a, b, sec) {
  if (!a || !b || a === b) return "";
  const A = duoRect(a, sec), x1 = A.x + A.w / 2, cible = b.classList.contains("vgt"); let B = duoRect(cible ? b : b.querySelector(".vgu.me, .vgb"), sec), x2 = B.x + B.w / 2, y2 = B.y + B.h / 2;
  if (!cible) { const u = [...b.querySelectorAll(".vgt.me:not(.mort)")].map(x => duoRect(x, sec)).filter(r => r.y + r.h > B.y + B.h - r.h); if (u.length) { const g = Math.min(...u.map(r => r.x)) - 14, d = Math.max(...u.map(r => r.x + r.w)) + 14; x2 = (x1 < g && g > B.x + 10) || d > B.x + B.w - 10 ? Math.max(B.x + 6, g) : d; y2 = Math.max(...u.map(r => r.y + r.h / 2)); } }
  const bas = A.y + A.h / 2 > y2 + 4, carte = a.classList.contains("duoi"), y1 = carte ? A.y + A.h * .3 : bas ? A.y - 4 : A.y + A.h + 4; if (cible) y2 = bas ? B.y + B.h + 7 : B.y - 7;
  // la courbe quitte la carte tout droit, puis tourne : elle ne traverse pas ses voisines
  const plat = Math.abs(y2 - y1) < 34, qx = plat ? (x1 + x2) / 2 : x1 + (x2 - x1) * .12, qy = plat ? Math.min(y1, y2) - 30 : y1 + (y2 - y1) * .72, u = Math.hypot(x2 - qx, y2 - qy) || 1, ux = (x2 - qx) / u, uy = (y2 - qy) / u, f = v => v.toFixed(1);
  const d = `M${f(x1)},${f(y1)} Q${f(qx)},${f(qy)} ${f(x2 - ux * 9)},${f(y2 - uy * 9)}`;
  return `<g class="duog"><path class="o" d="${d}"/><path class="l" d="${d}"/>${carte ? `<circle class="t" cx="${f(x1)}" cy="${f(y1)}" r="7"/>` : ""}<path class="t" d="M${f(x2)},${f(y2)} L${f(x2 - ux * 15 - uy * 8)},${f(y2 - uy * 15 + ux * 8)} L${f(x2 - ux * 15 + uy * 8)},${f(y2 - uy * 15 - ux * 8)} z"/></g>`;
}

// ---------- commandes
function duoVa(i) { if (!duoOn()) return; RP.duo.i = i; duoMaj(); }
function duoPlateau() { (RP.duoNon = RP.duoNon || new Set()).add(RP.duo.j); rpCtrl(V); drawArrows(); const b = $("duoOui"); if (b && b.getClientRects().length) b.focus({ preventScroll: true }); }
function duoComparer(t) { rpStop(); if (RP.duoNon) RP.duoNon.delete(t.j); if (RP.k !== t.coups[0][0]) return rpGo(t.coups[0][0]); rpCtrl(V); drawArrows(); }
document.addEventListener("click", e => {
  if (!RP) return; const b = e.target.closest("#duo button, #duoOui"); if (!b) return;
  if (b.id === "duoOui") return duoComparer(rvTourDe(RP.k));
  if (b.id === "duoNon") return duoPlateau();
  if (b.id === "duoTous") { RP.duo.tous = !RP.duo.tous; return duoMaj(); }
  if (b.dataset.duod) return duoVa(RP.duo.i + +b.dataset.duod);
  const sec = b.closest("section"), k = b.dataset.duo; duoVa(+k); sec.querySelector(`[data-duo="${k}"]`).focus({ preventScroll: true });   // la liste vient d'être réécrite
});
addEventListener("keydown", e => {
  if (!["ArrowLeft", "ArrowRight", "Escape"].includes(e.key) || !duoOn() || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || typing(e.target) || !$("modal").hidden || !$("menu").hidden || !$("deckView").hidden || !$("zoom").hidden) return;
  if (e.key === "Escape") { if (!$("drawer").classList.contains("open")) duoPlateau(); return; }
  e.preventDefault(); duoVa(RP.duo.i + (e.key === "ArrowLeft" ? -1 : 1));
}, true);
DUO_PLEIN.addEventListener("change", () => { if (RP && V) duoMaj(); });
