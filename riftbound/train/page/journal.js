let seenLog = 0;
function journal(open) {
  $("drawer").classList.toggle("open", open); $("bJournal").setAttribute("aria-expanded", open);
  store.set("rbt-journal", open ? "1" : "");
  if (open) { seenLog = LOG.length; $("log").scrollTop = $("log").scrollHeight; }
  badge();
}
function badge() { const n = $("drawer").classList.contains("open") ? 0 : LOG.length - seenLog; $("bJournal").innerHTML = "Journal" + (n > 0 ? `<b>${n > 99 ? "99+" : n}</b>` : ""); }
$("bJournal").onclick = () => journal(!$("drawer").classList.contains("open"));
$("bJClose").onclick = () => journal(false);
// Bouton « ♪ » : petit menu des sons (activés ou coupés, ambiance ; choisir une ambiance la fait entendre)
function sonBtn() { const b = $("bSon"); b.classList.toggle("off", !SFX.on); b.setAttribute("aria-label", "Sons : " + (SFX.on ? SFX.PACKS[SFX.pack] : "coupés")); }
// Réglages, une rubrique par ligne [titre, contenu] : menu « ♪ » de la table et page Réglages (client.js).
const setParts = () => [
  ["Sons de la table", `<button class="sonon ${SFX.on ? "on" : ""}" data-son="toggle" aria-pressed="${SFX.on}">${SFX.on ? "Son activé" : "Son coupé"}</button>` +
    `<label class="sonvol"><span class="small">Volume</span><input type="range" id="sonVol" min="0" max="100" step="1" value="${SFX.vol}" aria-label="Volume des sons"><b id="sonVolN">${SFX.vol}</b></label>` +
    `<div class="small">Ambiance</div><div class="sonpk">${Object.entries(SFX.PACKS).map(([k, n]) => `<button data-pk="${k}" class="${SFX.on && SFX.pack === k ? "on" : ""}" aria-pressed="${SFX.on && SFX.pack === k}">${n}</button>`).join("")}</div>` +
    ``],
  ["Musique d'ambiance", `<label class="setrow"><input type="checkbox" id="setMus"${MUS.on ? " checked" : ""}>Musique pendant la partie</label>` +
    `<label class="sonvol"><span class="small">Volume</span><input type="range" id="musVol" min="0" max="100" step="1" value="${MUS.vol}" aria-label="Volume de la musique"><b id="musVolN">${MUS.vol}</b></label>` +
    ``],
  ["Affichage", `` +
    `<label class="sonvol csrow"><span class="small">Taille des cartes en jeu</span><input type="range" id="setCs" min="70" max="130" step="5" value="${SET.cs}" aria-label="Taille des cartes en jeu"><b id="setCsN">${SET.cs} %</b></label>` +
    `<label class="setrow csrow"><input type="checkbox" id="setIncl"${SET.incl ? " checked" : ""}>Table inclinée</label>` +
    `<label class="setrow"><input type="checkbox" id="setMight"${SET.might ? " checked" : ""}>Total de Might par battlefield</label>` +
    `<label class="setrow"><input type="checkbox" id="setAlert"${SET.alert ? " checked" : ""}>Me prévenir quand c'est à moi</label>` +
    `<label class="setrow"><input type="checkbox" id="setAnim"${SET.anim ? " checked" : ""}>Animations des cartes</label>` +
    `<label class="setrow"><input type="checkbox" id="setFx"${SET.fx ? " checked" : ""}>Effets de match (sorts, combats, victoire)</label>` +
    `<label class="setrow"><input type="checkbox" id="setOne"${SET.one ? " checked" : ""}>Jouer en un clic (carte à un seul coup)</label>` +
    `<label class="setrow"><input type="checkbox" id="setPass"${SET.autopass ? " checked" : ""}>Passer tout seul quand c'est le seul coup (contre Sehuy)</label>` +
    `<label class="setrow">Vitesse de Sehuy <select id="setVit"><option value="0">Normale</option><option value="1"${SET.vit ? " selected" : ""}>Rapide</option></select></label>` +
    `<label class="setrow"><input type="checkbox" id="setPrev"${SET.prev ? " checked" : ""}>Prévision de combat</label>` +
    `<label class="setrow"><input type="checkbox" id="setWake"${SET.wake ? " checked" : ""}>Garder l'écran allumé en partie</label>`]];
function sonPop(open) {
  const P = $("sonPop"); P.hidden = !open; $("bSon").setAttribute("aria-expanded", !!open);
  if (!open) return;
  P.innerHTML = setParts().map(([t, h]) => `<div class="pt">${t}</div>${h}`).join("<hr>");
  const r = $("bSon").getBoundingClientRect();
  P.style.left = Math.max(8, Math.min(innerWidth - P.offsetWidth - 8, r.right - P.offsetWidth)) + "px"; P.style.top = (r.bottom + 6) + "px";
  P.style.maxHeight = (innerHeight - r.bottom - 14) + "px";   // menu plus haut que l'écran : il défile
}
$("bSon").onclick = e => { e.stopPropagation(); sonPop($("sonPop").hidden); };
// barre de volume : réglée en direct, un son d'essai quand on la lâche
for (const P of [$("sonPop"), $("menu")]) {   // le menu « ♪ » et la page Réglages
P.addEventListener("input", e => { const N = id => P.querySelector("#" + id); if (e.target.id === "sonVol") { SFX.setVol(e.target.value); N("sonVolN").textContent = SFX.vol; }
  if (e.target.id === "musVol") { MUS.setVol(e.target.value); N("musVolN").textContent = MUS.vol; }
  if (e.target.id === "setCs") { SET.cs = +e.target.value; store.set("rbt-cs", SET.cs); N("setCsN").textContent = SET.cs + " %"; setApply(); fitBoard(); } });
P.addEventListener("change", e => { if (e.target.id === "sonVol") SFX.play("play");
  if (e.target.id === "setMus") MUS.setOn(e.target.checked);
  if (e.target.id === "setVit") { SET.vit = e.target.value === "1"; store.set("rbt-vit", e.target.value); }
  const k = { setIncl: "incl", setMight: "might", setAlert: "alert", setWake: "wake", setAnim: "anim", setFx: "fx", setOne: "one", setPass: "autopass", setPrev: "prev" }[e.target.id]; if (!k) return;
  SET[k] = e.target.checked; store.set("rbt-" + k, SET[k] ? "1" : "0");
  if ((k === "anim" || k === "fx") && !SET[k]) { FX.sceneStop(); FX.clear(); }
  if (k === "incl") { fitBoard(); if (V) decorate(); }
  if (k === "might" && V) show(V);
  if (k === "prev") { PV = null; if (V) decorate(); }
  if (k === "alert" || k === "wake") nudge(V); });
P.addEventListener("click", e => {
  if (P.id === "sonPop") e.stopPropagation();
  const b = e.target.closest("[data-son],[data-pk]"); if (!b) return;
  if (b.dataset.son) SFX.setOn(!SFX.on); else if (b.dataset.pk) SFX.setPack(b.dataset.pk); else return;
  MUS.sync(); sonBtn();
  if (P.id === "sonPop") return sonPop(true);
  const k = b.dataset.son ? "[data-son]" : `[data-pk="${b.dataset.pk}"]`, y = P.scrollTop; menuRender("reglages"); P.scrollTop = y; P.querySelector(k).focus();
});
}
document.addEventListener("click", e => { if (!$("sonPop").hidden && !e.target.closest("#sonPop, #bSon")) sonPop(false); }, true);
document.addEventListener("keydown", e => { if (e.key === "Escape") sonPop(false); });
sonBtn();
// Le journal n'ajoute que les lignes neuves : le reconstruire en entier à chaque coup coûtait de plus en plus cher au fil
// de la partie (des milliers de lignes). Il est reconstruit quand LOG a été remplacé (nouvelle partie, Reprendre, replay).
// Journal condensé (comme Rift Atlas) : des lignes identiques à la suite (« X pioche une carte » ×3) font une seule ligne avec
// un compteur ; les points marqués (classe pt) et les combats / showdowns (classe cb) sont surlignés. LOG garde toutes
// les lignes : seul l'affichage est regroupé (logG = nombre de lignes affichées, logLast = dernière ligne affichée).
let logDom = null, logN = 0, logG = 0, logLast = null;
const LOG_PT = /\+\d+ points? \(/, LOG_CB = /^(COMBAT |Combat damage: |Dégâts de combat |Showdown )/, LOG_TURN = /^(Tour|Turn) /;
const logLine = ([ind, t], n = 1) => `<div class="${LOG_TURN.test(t) ? "turn" : ind ? "sub" : ""} ${/^(Tu|You) /.test(t) || t.startsWith(PN[MEP] + " ") ? "me" : t.startsWith(PN[OPP()] + " ") ? "opp" : ""}${LOG_PT.test(t) ? " pt" : LOG_CB.test(t) ? " cb" : ""}"${n > 1 ? ` data-x="${n}"` : ""}>${esc(dire(t))}${n > 1 ? `<b class="lx">×${n}</b>` : ""}</div>`;
function logPut(el, lines) {
  let html = "";
  const flush = () => { if (logLast && logLast.pend) { html += logLine(logLast.l, logLast.n); logLast.pend = false; logG++; } };
  for (const l of lines) {
    if (logLast && logLast.l[0] === l[0] && logLast.l[1] === l[1] && !LOG_TURN.test(l[1])) {
      logLast.n++;
      if (!logLast.pend) { const d = el.lastElementChild; if (d) d.outerHTML = logLine(logLast.l, logLast.n); }   // déjà à l'écran : son compteur monte
    } else { flush(); logLast = { l, n: 1, pend: true }; }
  }
  flush();
  if (html) el.insertAdjacentHTML("beforeend", html);
}
function addLog(lines) {
  if (LOG.length < seenLog) seenLog = LOG.length;
  for (const l of lines) LOG.push(l.length > 2 ? [l[0], l[1], l[2]] : [l[0], l[1]]);   // [2] : camp de l'unité morte (parties.js)
  const el = $("log");
  if (logDom !== LOG || logN > LOG.length || el.childElementCount !== logG) { el.innerHTML = ""; logG = 0; logLast = null; logPut(el, LOG); logDom = LOG; }
  else if (LOG.length > logN) logPut(el, LOG.slice(logN));
  logN = LOG.length;
  el.scrollTop = el.scrollHeight;
  if ($("drawer").classList.contains("open")) seenLog = LOG.length;
  badge();
}

// Bulle au milieu du plateau : dernier coup de LeBlanc ou message court ; elle s'efface seule.
let toastT = 0;
let TOASTNET = false;   // le message affiché est celui de netCharge
function toast(msg, cls = "") {
  const t = $("aiLine"); clearTimeout(toastT); TOASTNET = false;
  if (!msg) { t.hidden = true; return; }
  t.className = "toast " + cls; t.textContent = msg; t.hidden = false; placeFloat();
  toastT = setTimeout(() => { t.hidden = true; }, cls === "flash" || MOBILE.matches ? 2600 : 5000);
}

/* lavis des deux coins de la table : couleurs des domaines des légendes en jeu (observatoire.css, --moi-* et --lui-*) */
function lavisDomaines(v) {
  const R = document.documentElement.style;
  for (const [k, pid] of [["moi", MEP], ["lui", OPP()]]) {
    const p = v && v.st && v.st.p[pid], c = p && p.leg && CAT && CAT.by[p.leg.n], d = (c && c.d || []).filter(x => DOMC[x]);
    for (const i of [0, 1]) d.length ? R.setProperty(`--${k}-${i + 1}`, `var(--p-${DOMC[d[i] || d[0]]})`) : R.removeProperty(`--${k}-${i + 1}`);
  }
}
function show(v) {
  if (bacOn() && typeof v.me === "number") MEP = v.me;   // bac à sable : plateau vu par la place qui décide
  if (v !== V) { sfxView(V, v); addLog(mortsCote(V, v, v.log || [])); if (v.ai) { toast(foe() + " " + v.ai, "opp"); lastAIlab = v.ai; } if (v.aii) lastAI = v.aii; recapAdd(v); }
  if (!v.dec && !v.ask) { mode = null; sel = null; }
  if (v.ask && !(mode && (mode.type === "ask" || mode.multi) && V && V.ask === v.ask)) {
    mode = v.ask.tg ? multiMode(v.ask) : { type: "ask", a: v.ask, pick: null, mull: new Set() }; sel = null;
  }
  ALIAS = v.alias || {};
  if (HDP !== CARDS) { HDP = CARDS; const c = CARDS, r = n => (c[n].t === "Legend" ? 0 : c[n].s === "Champion" ? 1 : 2); hdPrecharge(Object.keys(c).sort((a, b) => r(a) - r(b))); }
  if (v !== V) { fxSur(() => FX.before()); FX.prev = V; }
  const mort = v !== V && (v.log || []).some(estMort);
  V = v; exAttaches(v.st); lavisDomaines(v);
  if (mort && REC && !DU && (REC.moves || []).length && !REC.result && !RP) recLive();   // camp des unités mortes : gardé tout de suite, une page tuée ne le perd pas
  const st = v.st, fxPrev = FXP;
  const srcs = new Set();
  if (v.dec) for (const o of v.dec.options) { if (o.src !== null) srcs.add(String(o.src)); if (o.us) o.us.forEach(u => srcs.add(String(u))); }
  for (const [k, t] of Object.entries(v.alias || {})) if (srcs.has(String(t))) srcs.add(k);
  $("board").innerHTML =
    `<div class="half p1 ${st.tp === OPP() ? "active" : ""}">${handHTML(st, OPP(), srcs)}${rowHTML(st, OPP(), srcs)}</div>` +
    `<div class="bfrow${st.bfs.length > 2 ? " n3" : ""}" style="--nb:${st.bfs.length}">${st.bfs.map((_, i) => bfHTML(st, i, srcs)).join("")}</div>` +   // 3 avec le Baron Pit (Baron Nashor)
    `<div class="half p0 ${st.tp === MEP ? "active" : ""}">${rowHTML(st, MEP, srcs)}${handHTML(st, MEP, srcs)}</div>`;
  chainFocus = null;   // la chaîne change : on revient à ses cibles du haut
  // partie finie : plus rien ne se résout, la chaîne est vidée à l'écran
  $("stack").innerHTML = chainHTML(v.winner === null || v.winner === undefined ? st : { ...st, chain: [] });
  recapRender(v);
  renderTrack(st);
  fitBoard();
  renderCtrl(v);
  decorate();
  fxRun(fxPrev, v);
  if (FX.debut) { FX.debut = false; FX.emit("start"); }
  fxSur(() => FX.rebind());   // les animations en cours reprennent sur les nouveaux éléments
  tutoCheck(v);
  nudge(v);
}
