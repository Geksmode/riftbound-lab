// ------------------------------------------------------------ mode replay (« Mes parties » → « Revoir »)
// Le moteur rejoue la partie enregistrée (train.replay_load : moteur déterministe, suite exacte de tes choix) et garde une
// image de chaque étape. Même plateau que la partie, en lecture seule ; la colonne de droite devient la barre de lecture :
// étapes, tes décisions (⇤ ⇥), lecture automatique, et « Analyser ce coup » (conseil de l'IA à ta place, écart en points).
// La partie en cours éventuelle est gardée et rendue en quittant.
let RP = null;
async function startReplay(g, pz) {
  if (RP) return;
  if (working) { toast("Sehuy réfléchit encore : réessaie dans un instant.", "flash"); return; }
  recKeep();   // avant le rejeu : ensuite, le journal de l'IA du moteur est celui de la partie revue
  BAC = null;   // une position du bac à sable ne reprend pas après le replay
  const from = $("menu").hidden ? null : MENUV;   // ouvert depuis « Mes parties » : « Quitter » y ramène
  openModal(`<h3>Revoir la partie</h3><div class="think"><i></i>Le moteur rejoue la partie coup par coup…</div><div class="small">Sehuy recalcule ses coups : de quelques secondes à une minute.</div>`, false);
  working = true;   // le rejeu prend du temps (worker) : rien d'autre ne part vers le moteur pendant ce temps
  let r;
  try { r = await J(T.replay_load(JSON.stringify(g))); }
  catch (err) { working = false; closeModal(); toast("Rejeu impossible : " + String(err.message || err).split("\n").filter(Boolean).slice(-1)[0], "flash"); return; }
  let cards;
  try { cards = await J(T.cards()); }
  catch (err) { working = false; closeModal(); toast("Rejeu impossible : " + String(err.message || err).split("\n").filter(Boolean).slice(-1)[0], "flash"); return; }
  working = false;
  closeModal(); hideMenu(); setHandOpen(false); setBaseOpen(null); toast("");
  RP = { g, r, k: 0, timer: null, hint: {}, busy: false, fold: MOBILE.matches && !LAND.matches,   // téléphone : le plateau d'abord, le détail sur demande
    keep: { V, LOG, LOGSTACK, META, PN, MEP, lastAI, CARDS, seenLog, gmeta: $("gmeta").textContent, gres: $("gres").hidden } };
  MEP = 0; META = r.meta; PARTIES.set(META, artsPartie(g.mk, g.mine, g.opp)); PN = r.meta.names; CARDS = cards; LOGSTACK = [];
  RP.warn = []; RP.pz = pz ? { ...pz, ans: null } : null; RP.pzmode = !!pz;
  // sauts du replay (comme Rift Atlas) : étapes où un tour commence et étapes où un point est marqué, lues dans le journal
  const stepsOf = re => [...new Set(r.log.filter(l => re.test(l[1])).map(l => l[2]))].sort((a, b) => a - b);
  RP.turns = stepsOf(LOG_TURN); RP.pts = stepsOf(LOG_PT);
  RP.from = from; rpKeepLoad(); rvLoad();
  if (g.engine && BUILD.engine && g.engine !== BUILD.engine) RP.warn.push("moteur différent de celui de la partie : le rejeu peut s'écarter");
  if (r.desync !== null && r.desync !== undefined) RP.warn.push(`le rejeu s'arrête à ta décision n° ${r.desync + 1} (moteur changé depuis)`);
  else if (!r.same && !(g.result && g.result.conceded && String(r.end.pts) === String(g.result.pts))) RP.warn.push("fin différente de la partie enregistrée (moteur changé depuis)");
  $("gmeta").textContent = `Replay · donne ${g.seed} · ${PN[0]} contre ${PN[1]}${g.match && g.match.mode === "bo3" ? " · BO3 manche " + g.match.game : ""} · ${fmtDate(g.updated || g.started)}`;
  $("gres").hidden = true;
  document.body.classList.add("replay");
  rpGo(pz ? pz.k : 0);
}
// Les images arrivent du moteur plus tard : seule la dernière étape demandée est affichée (RP.tok).
async function rpGo(k) {
  if (!RP) return;
  k = Math.max(0, Math.min(RP.r.n - 1, k | 0)); RP.k = k;
  const tok = RP.tok = (RP.tok || 0) + 1, rp = RP;
  let f;
  try { f = await J(T.replay_frame(k)); } catch (err) { console.error(err); return; }
  if (RP !== rp || RP.tok !== tok) return;
  RP.f = f; RP.fk = k;
  LOG = RP.r.log.filter(l => l[2] <= k).map(l => [l[0], l[1]]); seenLog = LOG.length;
  lastAI = f.v.aii || null; mode = null; sel = null;
  const live = pzLive();   // exercice : ta décision de cette étape est jouable (le coup choisi est noté, pas envoyé au moteur)
  const v = { ...f.v, dec: live ? f.v.dec : null, ask: null, ai: null, aii: null, alias: live ? f.v.alias || {} : {}, undo: 0, busy: false, wait: null };
  V = v; show(v); addLog([]); RP.shown = k;   // étape affichée (les robots l'attendent)
}
function rpStop() { flStop(); if (RP && RP.timer) { clearInterval(RP.timer); RP.timer = null; } }
function rpPlay() {
  if (!RP) return;
  if (RP.timer) { rpStop(); rpCtrl(V); return; }
  if (RP.k >= RP.r.n - 1) rpGo(0);
  RP.timer = setInterval(() => { if (!RP) return; if (RP.k >= RP.r.n - 1) { rpStop(); rpCtrl(V); return; } rpGo(RP.k + 1); }, 1100);
  rpCtrl(V);
}
const normLab = x => String(x || "").replace(/^Tu joues : /, "").toLowerCase().trim();
function rpCtrl(v) {
  const M = $("bMain"), I = $("turnInfo"), f = RP.f || { lab: "", who: "jeu" }, k = RP.k, n = RP.r.n;
  $("bUndo").hidden = $("bHint").hidden = true;
  if (RP.pz) return pzBar(v);
  I.innerHTML = `<b class="rpt">Replay</b><span class="tn">tour ${v.st.t} · étape ${k + 1}/${n}</span>`;
  M.className = "endbtn"; M.disabled = false; M.onclick = rpPlay;
  M.textContent = RP.timer ? "Pause" : k >= n - 1 ? "Revoir du début" : "Lecture";
  let bar = $("rpbar");
  if (!bar) { bar = document.createElement("div"); bar.id = "rpbar"; bar.className = "rpbar"; $("stack").before(bar); }
  const mine = RP.r.mine.find(x => x[0] === k);
  const nx = RP.r.mine.find(x => x[0] > k), pv = [...RP.r.mine].reverse().find(x => x[0] < k);
  const hs = RP.hint[k], meO = hs && mine ? rpMe(hs, k) : null;
  const rows = hs ? (hs.length ? `<div class="rpmark" id="rpVerdict">${esc(rpVerdict(hs, meO))}</div>` + hs.map((x, j) => { const me = x === meO;
      return `<div class="hintrow ${j ? "" : "best"} ${me ? "mine" : ""}"><span>${esc(cap(x.label))}${me ? " <b>(ton coup)</b>" : ""}</span><span class="v">${j ? esc(gapTxt(x)) : "meilleur"}</span></div>`; }).join("")
      + `<div class="small" style="color:var(--ink-3)">Moyenne de ${PZ_REP} calculs de l'IA de niveau ${RP.old && RP.old.has(k) ? 8 : LVL_MAX}, ± erreur type : sous 2 erreurs types, deux coups ne sont pas départagés. Écart en points de chances de gagner.</div><button id="rpAn"${RP.busy ? " disabled" : ""}>${RP.busy ? "Analyse…" : "Recalculer"}</button>`
    : `<div class="small">Rien à conseiller ici (un seul coup possible).</div>`) : "";
  const end = v.winner !== null && v.winner !== undefined ? `<div class="rpend ${v.winner === 0 ? "w" : "l"}">${v.winner === 0 ? "Victoire" : v.winner === 1 ? "Défaite" : "Partie nulle"} ${v.st.pts[0]}-${v.st.pts[1]}</div>` : "";
  const gave = RP.g.result && RP.g.result.conceded && k >= n - 1 ? `<div class="rpend l">Partie concédée ${esc((RP.g.result.pts || []).join("-"))}</div>` : "";
  bar.classList.toggle("fold", !!RP.fold);
  bar.innerHTML = `<button class="rpfold" id="rpFold" aria-expanded="${!RP.fold}">${RP.fold ? "Afficher le détail" : "▾ Réduire pour voir le plateau"}</button><div class="rpnav" role="group" aria-label="Navigation du replay">
      <button data-rpg="0" title="Début" aria-label="Début">⏮︎</button><button data-rpg="${pv ? pv[0] : 0}" title="Ta décision précédente" aria-label="Ta décision précédente">⇤</button><button data-rpg="${k - 1}" title="Étape précédente" aria-label="Étape précédente">◀</button><button data-rpg="${k + 1}" title="Étape suivante" aria-label="Étape suivante">▶</button><button data-rpg="${nx ? nx[0] : n - 1}" title="Ta décision suivante" aria-label="Ta décision suivante">⇥</button><button data-rpg="${n - 1}" title="Fin" aria-label="Fin">⏭︎</button></div>
    <div class="rpnav rpjump" role="group" aria-label="Sauts du replay">${[["turns", -1, "◀ Tour", "Tour précédent"], ["turns", 1, "Tour ▶", "Tour suivant"], ["pts", -1, "◀ Point", "Point marqué précédent"], ["pts", 1, "Point ▶", "Point marqué suivant"]].map(([w, d, lab, tt]) => {
      const to = d < 0 ? [...RP[w]].reverse().find(x => x < k) : RP[w].find(x => x > k);
      return `<button data-rpg="${to === undefined ? k : to}" data-rpj="${w}${d < 0 ? "-" : "+"}" title="${tt}" aria-label="${tt}"${to === undefined ? " disabled" : ""}>${lab}</button>`; }).join("")}</div>
    ${rvTete()}${rpMarksHTML(k, n)}<input type="range" id="rpRange" min="0" max="${n - 1}" value="${k}" aria-label="Étape du replay">
    ${RP.warn.length ? `<div class="small rpwarn">${esc(RP.warn.join(" · "))}</div>` : ""}
    ${end || gave}
    ${f.lab ? `<div class="rplab ${f.who}">${esc(dire(f.lab))}</div>` : ""}
    ${rpHereHTML(k)}
    ${mine ? `<div class="rpmine"><div class="rpq">Ici, ${esc(mine[1].replace(/^(Tu|You) /, m => m.toLowerCase()))}</div>${/^(Tu joues|You play)/.test(mine[1]) ? rvPanelTour(k) + (rvRec(k) ? rvPanel(k) : RP.rvnul && RP.rvnul.has(k) ? `<div class="small">Rien à conseiller ici (un seul coup possible).</div>` : hs ? rows : `<button id="rpAn"${RP.busy ? " disabled" : ""}>${RP.busy ? "Analyse…" : rvJugTour(rvTourDe(k)) ? "Analyser ce coup seul" : "Analyser ce coup"}</button>`) : `<div class="small">Réponse à une question : pas de conseil.</div>`}</div>${rpNoteHTML(k)}` : ""}
    <button id="rpFrom" class="rpfrom">Jouer d'ici</button><div class="small rpfrom" style="color:var(--ink-3)">Exercice contre Sehuy, hors Bilan.</div>
    <button id="rpQuit">Quitter le replay</button>`;
  document.body.classList.toggle("revue", Object.keys(RP.rv).length + Object.keys(RP.rt).length > 0);
  duoMaj(); rvMini(); rpPlace(); redraw();   // la colonne a pu s'élargir : flèches refaites après la mise en page
}
// Téléphone : le panneau du replay se pose juste au-dessus de la barre de commande (#ctrl), sans la recouvrir.
function rpPlace() {
  const bar = $("rpbar"); if (!bar) return;
  if (!MOBILE.matches || LAND.matches) { bar.style.bottom = bar.style.top = ""; return; }
  // replié, ou exercice à jouer : une ligne en haut, sur la main adverse ; ta main, ta base et les battlefields restent à toi
  const haut = bar.classList.contains("fold") || !!bar.querySelector("#pzAsk");
  bar.classList.toggle("haut", haut);
  if (haut) { bar.style.bottom = "auto"; bar.style.top = Math.round(document.querySelector(".topbar").getBoundingClientRect().bottom + 2) + "px"; return; }
  bar.style.top = "auto";
  const c = $("ctrl").getBoundingClientRect();
  bar.style.bottom = Math.max(8, innerHeight - c.top + 6) + "px";
}
addEventListener("resize", () => { if (RP) rpPlace(); });
document.addEventListener("click", async e => {
  if (!RP) return;
  if (e.target.closest("#rpbar [data-pz]")) return pzClick(e.target.closest("[data-pz]").dataset.pz);
  const b = e.target.closest("#rpbar [data-rpg]");
  if (b) { rpStop(); rpGo(+b.dataset.rpg); return; }
  if (e.target.closest("#rpQuit")) { const tour = RP && RP.tour; await exitReplay(); if (tour) tourView(tour); return; }
  if (e.target.closest("#rpFrom")) return playFrom();
  if (e.target.closest("#rpFold")) { RP.fold = !RP.fold; rpCtrl(V); return; }
  if (e.target.closest("#rpAn") && !RP.busy) {
    rvOne(RP.k);
  }
});
document.addEventListener("input", e => { if (RP && e.target.id === "rpRange") { rpStop(); rpGo(+e.target.value); } });
// « Jouer d'ici » (2026-12-21) : partie d'exercice contre l'IA depuis l'image affichée, à ta décision (sinon la suivante). Le
// moteur donne le début de la partie (train.replay_from) ; elle devient un enregistrement à part (champ « ex »), hors du
// Bilan. La partie d'origine n'est pas modifiée. L'ordre des decks et la main adverse restent ceux de la partie, cachés.
async function playFrom() {
  if (!RP || RP.pz || RP.busy || working) return;
  if (RP.g.duel || RP.g.kind === "duel") { toast("Un duel ne se continue pas contre Sehuy : les choix de ton ami n'y sont pas ceux d'une IA.", "flash"); return; }
  if (DU) { toast("Quitte d'abord le duel en cours.", "flash"); return; }
  rpStop();
  const k = RP.k, g = RP.g; let f;
  try { f = await J(T.replay_from(k)); } catch (err) { toast("Impossible de jouer d'ici : " + errTxt(err), "flash"); return; }
  if (!RP || RP.g !== g) return;
  if (!f) { toast("Plus de décision à toi après cette étape : recule dans le replay.", "flash"); return; }
  EXB = g;
  const rec = { ...f.rec, id: Date.now().toString(36) + "-" + g.seed + "x", started: new Date().toISOString(), result: null, commit: BUILD.commit, engine: BUILD.engine,
    ex: { gid: g.id, k, n: f.rec.moves.length, d: g.match ? g.match.seed : g.seed } };
  await exitReplay();
  await resumeGame(rec, f.k === k ? "À toi de jouer. Partie d'exercice, hors Bilan." : `Cette étape n'est pas une décision à toi : tu reprends à la suivante (étape ${f.k + 1}). Partie d'exercice, hors Bilan.`);
}
// ---------- repères et notes du replay (2026-12-21)
// Repères sur la frise : ◎ exercice trouvé par « Chercher des exercices » (rbt-puz), ◇ coup analysé (« Analyser ce coup »,
// résultat gardé dans rbt-ana), ⚑ coup de l'IA marqué « Erreur de l'IA » pendant la partie, ✎ ta note (rbt-notes).
// Notes et analyses sont rangées par numéro de décision (ta n-ième décision, pas l'étape) : ce numéro ne bouge pas quand
// l'IA ou le moteur changent. Un écart sous 2 erreurs types s'affiche « on ne sait pas », jamais comme une erreur.
const NOTES_KEY = "rbt-notes", ANA_KEY = "rbt-ana", NOTE_MAX = 500;
const keyRead = k => { try { const x = JSON.parse(store.get(k) || "{}"); return x && typeof x === "object" && !Array.isArray(x) ? x : {}; } catch (e) { return {}; } };
const keyPut = (k, x) => { const t = JSON.stringify(x); store.set(k, t); return store.get(k) === t; };   // faux : rien n'a été gardé
const gameNotes = gid => Object.entries(keyRead(NOTES_KEY)[gid] || {}).filter(([, x]) => x && x.t);
const gameFlags = g => (g.moves || []).filter(m => m[0] === "flag").length;
const rpMoves = g => (g.moves || []).filter(m => m[0] === "act" || m[0] === "ans");
const rpJ = (k, rp = RP) => rp.r.mine.findIndex(x => x[0] === k);   // numéro de la décision de l'étape k
function rpMe(hs, k, rp = RP) {   // ton coup parmi les coups évalués
  const j = rpJ(k, rp), m = rp.mv[j]; if (j < 0) return null;
  return (m && m[0] === "act" && hs.find(x => x.i === m[1])) || hs.find(x => normLab(x.label) === normLab(pzLab(rp.r.mine[j][1]))) || null;
}
function rpVerdict(hs, me) {
  if (!me) return "Ton coup n'a pas été évalué par l'IA : trop de coups possibles ici.";
  if (me === hs[0]) return "C'est le coup préféré de l'IA.";
  if (typeof me.se !== "number" || -me.gap < 2 * me.se) return `On ne sait pas : l'écart de ton coup (${gapTxt(me)}) est sous 2 erreurs types.`;
  if (me.lose) return "Écart net : dans la simulation, ton coup perd la partie.";
  return pzWorse(me) ? `Écart net : ton coup est à ${gapTxt(me)} du coup préféré de l'IA.` : `Écart trop faible pour compter (${gapTxt(me)}).`;
}
function rpKeepLoad() {
  RP.mv = rpMoves(RP.g); RP.edit = null;
  const a = (keyRead(ANA_KEY)[RP.g.id] || {}).d || {};
  for (const [j, x] of Object.entries(a)) { const m = RP.r.mine[j], mv = RP.mv[j]; if (m && mv && x && Array.isArray(x.hs) && x.mi === mv[1]) { RP.hint[m[0]] = x.hs; if (x.eng !== BUILD.engine) (RP.old = RP.old || new Set()).add(m[0]); } }
}
const MKI = { ex: "◎", an: "◇", ia: "⚑", no: "✎" };
function rpMarks() {   // [{ k, c: sorte, t: titre, x: texte du joueur }], dans l'ordre de la partie
  const out = [], mine = new Set(RP.r.mine.map(x => x[0]));
  for (const it of (pzStore()[RP.g.id] || {}).items || []) { const m = RP.mv[rpJ(it.k)];
    if (mine.has(it.k) && m && (it.mi === null || it.mi === undefined || it.mi === m[1])) out.push({ k: it.k, c: "ex", t: it.lose ? "Exercice : dans la simulation, ton coup perd la partie" : `Exercice : écart ${gapTxt(it)} avec le coup préféré de l'IA`, x: "" }); }
  for (const x of rvReperes()) out.push({ k: x.k, c: "an", t: x.t, x: "" });
  for (const [k, hs] of Object.entries(RP.hint)) if (!rvRec(+k) && hs.length && mine.has(+k)) out.push({ k: +k, c: "an", t: rpVerdict(hs, rpMe(hs, +k)), x: "" });
  for (const [k, why, lab, note] of RP.r.flags || []) out.push({ k, c: "ia", t: `Erreur de Sehuy : ${(FLAGS.find(f => f[0] === why) || ["", "Autre erreur"])[1]}`, l: lab || "", x: note || "" });
  for (const [j, x] of gameNotes(RP.g.id)) if (RP.r.mine[j]) out.push({ k: RP.r.mine[j][0], c: "no", t: "Ta note", x: x.t });
  return out.sort((a, b) => a.k - b.k);
}
function rpMarksHTML(k, n) {
  const M = RP.mk = rpMarks(); if (!M.length) return "";
  const ks = [...new Set(M.map(m => m.k))], pv = ks.filter(x => x < k).pop(), nx = ks.find(x => x > k);
  const at = x => M.filter(m => m.k === x), order = ["no", "ia", "ex", "an"];
  return `<div class="rpnav rpjump rpmknav" role="group" aria-label="Repères"><button data-rpg="${pv === undefined ? k : pv}" id="rpMkP" title="Repère précédent" aria-label="Repère précédent"${pv === undefined ? " disabled" : ""}>◀ Repère</button><button id="rpMkL" aria-expanded="${!!RP.list}">${ks.length > 1 ? `${ks.length} repères` : "1 repère"} ${RP.list ? "▴" : "▾"}</button><button data-rpg="${nx === undefined ? k : nx}" id="rpMkN" title="Repère suivant" aria-label="Repère suivant"${nx === undefined ? " disabled" : ""}>Repère ▶</button></div>
    ${RP.list ? `<div class="rpmklist" id="rpMkList">${M.map(m => `<button data-rpg="${m.k}" data-c="${m.c}"><span class="mk-${m.c}" aria-hidden="true">${MKI[m.c]}</span><span><span>${esc(m.t)}</span>${m.x ? ` <span data-raw>${esc(m.x)}</span>` : ""}</span></button>`).join("")}</div>` : ""}
    <div class="rpmk" role="group" aria-label="Repères">${ks.map(x => { const a = at(x), c = order.find(o => a.some(m => m.c === o));
      return `<button class="mk-${c}${x === k ? " on" : ""}" data-rpg="${x}" data-mk="${a.map(m => m.c).join(" ")}" style="left:${(x / Math.max(1, n - 1) * 100).toFixed(2)}%" tabindex="-1" title="${esc(a[0].t)}" aria-label="${esc(a[0].t)}">${MKI[c]}</button>`; }).join("")}</div>`;
}
// à l'étape affichée : ce que disent les repères (l'analyse et la note ont leur propre bloc)
const rpHereHTML = k => (RP.mk || []).filter(m => m.k === k && (m.c === "ex" || m.c === "ia")).map(m => `<div class="rplab rpmark"><span class="mk-${m.c}" aria-hidden="true">${MKI[m.c]}</span> <span>${esc(m.t)}</span>${m.l ? `<br><span>${esc(m.l)}</span>` : ""}${m.x ? `<br><span data-raw>${esc(m.x)}</span>` : ""}</div>`).join("")
  + (RP.old && RP.old.has(k) ? `<div class="small">Analyse faite avec une version précédente du moteur.</div>` : "");
function rpNoteHTML(k) {
  const j = rpJ(k); if (j < 0) return "";
  const cur = ((keyRead(NOTES_KEY)[RP.g.id] || {})[j] || {}).t || "";
  if (RP.edit && RP.edit.j === j) return `<div class="rpnote"><textarea id="rpNoteT" maxlength="${NOTE_MAX}" placeholder="Ta note sur cette décision" aria-label="Ta note sur cette décision">${esc(RP.edit.t)}</textarea><div class="pzacts"><button class="go" id="rpNoteOk">Enregistrer la note</button><button id="rpNoteNo">Annuler</button></div></div>`;
  return `<div class="rpnote">${cur ? `<div class="nt" id="rpNoteV" data-raw>${esc(cur)}</div>` : ""}<div class="pzacts"><button id="rpNoteE">${cur ? "Modifier la note" : "Ajouter une note"}</button>${cur ? `<button id="rpNoteD">Effacer la note</button>` : ""}</div></div>`;
}
function rpNoteSet(j, t) {
  const all = keyRead(NOTES_KEY), s = all[RP.g.id] = all[RP.g.id] || {};
  t = String(t || "").trim().slice(0, NOTE_MAX);
  if (t) s[j] = { t, at: new Date().toISOString() }; else delete s[j];
  if (!Object.keys(s).length) delete all[RP.g.id];
  if (!keyPut(NOTES_KEY, all)) { toast("Note non enregistrée (stockage plein ?).", "flash"); return false; }
  toast(t ? "Note enregistrée ✓" : "Note effacée."); return true;
}
document.addEventListener("click", e => {
  if (!RP || RP.pz) return;
  const b = e.target.closest("#rpMkL, #rpNoteE, #rpNoteD, #rpNoteOk, #rpNoteNo"); if (!b) return;
  const j = rpJ(RP.k);
  if (b.id === "rpMkL") RP.list = !RP.list;
  else if (b.id === "rpNoteE") { rpStop(); RP.edit = { j, t: ((keyRead(NOTES_KEY)[RP.g.id] || {})[j] || {}).t || "" }; }
  else if (b.id === "rpNoteD") { if (!confirm("Effacer cette note ?")) return; rpNoteSet(j, ""); }
  else if (b.id === "rpNoteNo") RP.edit = null;
  else if (RP.edit && rpNoteSet(RP.edit.j, RP.edit.t)) RP.edit = null;
  rpCtrl(V);
  if (b.id === "rpNoteE" && $("rpNoteT")) $("rpNoteT").focus();
});
document.addEventListener("input", e => { if (RP && RP.edit && e.target.id === "rpNoteT") RP.edit.t = e.target.value; });
async function exitReplay() {
  if (!RP) return;
  rpStop();
  const K = RP.keep, wasPz = !!RP.pzmode, back = RP.from === "games" ? RP.g.id : null; RP = null;
  const bar = $("rpbar"); if (bar) bar.remove();
  document.body.classList.remove("replay", "revue"); $("mTurn").hidden = true; duoMaj();
  let r = { prev: false };
  try { r = await J(T.replay_exit()); } catch (e) {}
  LOG = K.LOG; LOGSTACK = K.LOGSTACK; META = K.META; PN = K.PN; MEP = K.MEP; lastAI = K.lastAI; CARDS = K.CARDS; seenLog = K.seenLog;
  $("gmeta").textContent = K.gmeta; $("gres").hidden = K.gres;
  mode = null; sel = null;
  if (K.V && r.prev) { V = K.V; show(K.V); addLog([]); if (wasPz) showMenu("puz"); else if (back) { GF.back = back; showMenu("games"); } }
  else { V = null; $("board").innerHTML = `<div class="loading">Choisis une partie à revoir, ou commence une nouvelle partie.</div>`; $("stack").innerHTML = ""; GF.back = back; showMenu(wasPz ? "puz" : "games"); }
}

