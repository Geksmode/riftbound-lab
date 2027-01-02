async function tutoStart() {
  if (!T || working) return;
  if (!duelQuit()) return;
  if (RP) await exitReplay();
  closeModal(); hideMenu();
  const kept = recKeep();
  GEN++; working = true;
  REC = null; MATCH = null; MEP = 0;   // la partie du tutoriel n'est pas enregistrée dans « Mes parties »
  try { META = await J(T.tuto()); CARDS = await J(T.cards()); }
  catch (err) { working = false; toast("Erreur du moteur : " + String(err.message || err).split("\n").filter(Boolean).slice(-1)[0], "flash"); return; }
  PN = META.names;
  LOG = []; LOGSTACK = []; V = null; lastAI = null; toast("");
  TUTO = { meta: META, k: 0, sawMull: false, won: false, tips: {}, open: true, fresh: -1, tip: null, end: false, kw: null };
  $("gmeta").textContent = `Tutoriel · ${PN[0]} contre ${PN[1]} (IA débutante)`;
  $("gres").hidden = true; matchChip(); if (kept) toast(KEPT);
  await pump(J(T.step()));
}
// Appelée à chaque rendu (show) : avance les défis, déclenche les astuces, dessine la puce et le coach.
function tutoCheck(v, fromNext) {
  const U = TUTO;
  if (!U || U.meta !== META || DU || RP) { if (U && U.meta !== META) TUTO = null; $("coach").hidden = true; $("gtuto").hidden = true; tutoFocus(null); return; }
  if (v.ask && v.ask.kind === "mulligan") U.sawMull = true;
  if (v.dec && v.dec.kind === "focus") U.sawFocus = true;
  if ((v.cw || []).includes(MEP)) U.won = true;          // combat gagné, en attaque ou en défense (moteur : combat_won, 467)
  const d0 = tDone(U.k);
  while (U.k < TSTEPS.length && !TSTEPS[U.k].info && TSTEPS[U.k].ok(v, U)) U.k++;
  const cur = TSTEPS[U.k];
  // une leçon dont le moment arrive rouvre le coach (une fois), même s'il était replié
  if (cur && cur.info && (!cur.when || cur.when(v, U)) && U.readyK !== U.k) { U.readyK = U.k; U.open = true; }
  if (tDone(U.k) > d0) { U.fresh = tDone(U.k) - 1; U.tip = null; U.kw = null; U.open = true; const c = $("gtuto"); c.classList.remove("tbump"); void c.offsetWidth; c.classList.add("tbump"); }
  else if (!U.tip && !fromNext && U.k > 1 && cur && !(cur.info && (!cur.when || cur.when(v, U)))) {
    // pas d'astuce par-dessus une leçon en cours de lecture, ni sur un défi qui vient de s'afficher (« Suivant »)
    const tp = TTIPS.find(x => !U.tips[x.id] && x.when(v));
    if (tp) { U.tips[tp.id] = 1; U.tip = tp; U.kw = null; U.open = true; }
  }
  const over = v.winner !== null && v.winner !== undefined;
  if ((U.k === TSTEPS.length || over) && !U.end && !working) { U.end = true; return tutoEnd(v); }
  tutoDraw();
}
// surligne ce dont parle le coach (après chaque rendu du plateau)
function tutoFocus(sel) {
  document.body.classList.toggle("tplateau", sel === "#board .bfrow");   // leçon sur le plateau : la main de départ attend
  document.querySelectorAll(".tfocus").forEach(e => e.classList.remove("tfocus"));
  if (sel) document.querySelectorAll(sel).forEach(e => e.classList.add("tfocus"));
}
function tutoDraw() {
  const U = TUTO, C = $("coach"), chip = $("gtuto");
  if (!U) { C.hidden = chip.hidden = true; tutoFocus(null); return; }
  const N = TSTEPS.length, done = U.k >= N, cur = TSTEPS[Math.min(U.k, N - 1)], nd = tDone(U.k);
  const waiting = !done && cur.info && cur.when && V && !cur.when(V, U);
  chip.hidden = false;
  chip.innerHTML = done ? `Tuto ${nd}/${TDEFIS.length}` : `Tuto ${U.k + 1}/${N}<span class="tg">${esc(cur.t)}</span>`;
  C.hidden = !U.open;
  const shown = U.tip || (done || waiting ? null : cur);
  tutoFocus(U.open && shown && V ? (typeof shown.fx === "function" ? shown.fx(V) : shown.fx) : null);
  if (!U.open) return;
  const won = U.fresh >= 0 ? `<div class="won">Défi réussi : ${esc(TDEFIS[U.fresh].t)}</div>` : "";
  const kws = x => x && x.kw && x.kw.length ? `<div class="kws"><span class="kwl">Touche un mot :</span>${x.kw.map(k => `<button class="kw${U.kw === k ? " on" : ""}" data-kw="${esc(k)}" aria-expanded="${U.kw === k}">${esc(GLOSS[k][0])}</button>`).join("")}</div>
    ${U.kw && x.kw.includes(U.kw) ? `<div class="kwdef"><b>${esc(GLOSS[U.kw][0])}</b><span>${esc(GLOSS[U.kw][1])}</span></div>` : ""}` : "";
  let body, btn;
  if (done) { body = `<h4>Tutoriel réussi</h4><p>Tu connais les bases. Finis la partie jusqu'à 8 points, ou lance une vraie partie depuis le menu.</p>`; btn = `<button class="go" id="cOk">Compris</button>`; }
  else if (U.tip) { body = `<h4>${esc(U.tip.t)}</h4><p>${esc(U.tip.h)}</p>${kws(U.tip)}<p class="tip">${cur.info ? "Ensuite" : "Défi en cours"} : ${esc(cur.t)}.</p>`; btn = `<button class="go" id="cOk">Compris</button>`; }
  else if (waiting) { body = `${won}<h4>Patiente un instant</h4><p>${esc(cur.wait || "Continue la partie.")}</p>`; btn = `<button class="go" id="cOk">Compris</button>`; }
  else if (cur.info) { body = `${won}<h4>${esc(cur.t)}</h4><p>${esc(cur.h)}</p>${kws(cur)}`; btn = `<button class="go" id="cNext">${U.k === N - 1 ? "Terminer le tutoriel" : "Suivant"}</button>`; }
  else { body = `${won}<h4>Défi ${nd + 1} · ${esc(cur.t)}</h4><p>${esc(cur.h)}</p>${kws(cur)}`; btn = `<button class="go" id="cOk">Compris</button>`; }
  C.innerHTML = `<div class="chh"><span class="who">Coach · étape ${Math.min(U.k + 1, N)}/${N}</span>${tStars(nd, U.fresh)}</div>${body}
    <div class="chb"><button id="cGlos">Lexique</button>${btn}</div>`;
  C.querySelectorAll(".kw").forEach(b => b.onclick = () => { U.kw = U.kw === b.dataset.kw ? null : b.dataset.kw; tutoDraw(); });
  $("cGlos").onclick = () => openGlossary();
  if ($("cNext")) $("cNext").onclick = () => { U.k++; U.fresh = -1; U.kw = null; if (V) tutoCheck(V, true); };
  if ($("cOk")) $("cOk").onclick = () => {
    if (U.tip) { U.tip = null; U.kw = null; U.open = !!cur.info && !waiting; }   // une astuce lue : retour à la leçon en cours
    else U.open = false;
    U.fresh = -1; tutoDraw();
  };
}
function tutoEnd(v) {
  const U = TUTO, over = v.winner !== null && v.winner !== undefined, n = tDone(U.k), all = n === TDEFIS.length;
  U.open = false; tutoDraw();
  const res = over ? (v.winner === MEP ? `Victoire ${v.st.pts[MEP]}-${v.st.pts[OPP()]}` : v.winner === OPP() ? `Défaite ${v.st.pts[MEP]}-${v.st.pts[OPP()]}` : "Partie nulle") : "";
  const head = all ? "Tutoriel terminé" : "Partie terminée";
  openModal(`<div class="tintro" id="tEnd"><h3>${head}</h3>${tStars(n, -1)}
    <p>${res ? esc(res) + " · " : ""}${n} défi${n > 1 ? "s" : ""} réussi${n > 1 ? "s" : ""} sur ${TDEFIS.length}.</p>
    <p>${all ? "Tu sais jouer une unité, prendre et tenir un champ, et gagner un combat. Le reste (sorts, réactions, mots-clés) s'apprend en jouant : touche une carte pour lire ses mots-clés, et le bouton « Conseil » est là quand tu hésites." : "Tu peux recommencer le tutoriel : même donne, même main de départ."}</p>
    <div class="big">${over ? "" : `<button id="tGo">Continuer la partie</button>`}<button id="tAgain">Recommencer le tuto</button><button class="main" id="tReal">Partie contre Sehuy</button></div></div>`, true);
  if ($("tGo")) $("tGo").onclick = () => closeModal();
  $("tAgain").onclick = () => tutoStart();
  $("tReal").onclick = () => { closeModal(); setupForm(); };
}
$("gtuto").onclick = () => { if (!TUTO) return; TUTO.open = !TUTO.open; if (!TUTO.open) { TUTO.fresh = -1; TUTO.tip = null; } tutoDraw(); };
// Main de départ au téléphone : les cartes commencent sous le coach, quelle que soit sa hauteur (mobile.css, --coach).
new ResizeObserver(() => { const h = $("coach").offsetHeight; if (h) document.body.style.setProperty("--coach", h + "px"); }).observe($("coach"));
