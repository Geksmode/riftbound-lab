// ---------- tournoi (2026-12-22) : 3 à 9 BO3 à la suite, sans « Conseil », « Reprendre » limité au dernier coup. Clé rbt-tour : un seul tournoi, liste
// figée au départ, r = rondes déjà tirées { lg, ok, seed, mid (match), w (manches), res (w, l, d) }. L'adversaire et la donne
// sont écrits dès le tirage : fermer la page ne les change pas. Méta : riftbound/decks/meta_parts.json (build.sh).
const META_PARTS = /*META*/{ parts: [] };
const TOUR_KEY = "rbt-tour", TOUR_MIN = 3, TOUR_MAX = 9;
// Forme vérifiée à la lecture : une sauvegarde restaurée peut contenir n'importe quoi.
const tourOK = t => isObj(t) && !!t.id && Number.isInteger(t.n) && t.n <= TOUR_MAX && Array.isArray(t.r) && t.r.length <= TOUR_MAX
  && t.r.every(r => isObj(r) && Array.isArray(r.w) && (!r.res || ["w", "l", "d"].includes(r.res)) && (!r.g || Array.isArray(r.g) && r.g.every(isObj)));
const tourGet = () => { const t = jsonObj(store.get(TOUR_KEY)); return tourOK(t) ? t : null; };
const tourLeft = t => t.r.length < t.n || t.r.some(r => !r.res);
const tourOn = () => { const t = tourGet(); return t && tourLeft(t) ? t : null; };
const tourMid = () => { const t = tourOn(), r = t && t.r.find(x => !x.res); return r ? r.mid : null; };
function tourSet(t) { if (stSet(TOUR_KEY, JSON.stringify(t))) return true; toast("Tournoi NON enregistré : le stockage du navigateur refuse l'écriture.", "flash"); return false; }
// La partie sur la table est-elle une manche de tournoi ? (REC d'abord : MATCH peut déjà être le match suivant en préparation)
const strict = () => !DU && !RP && !!(REC ? REC.match && REC.match.tour : MATCH && MATCH.tour);
// « Reprendre » en tournoi (demande de l'utilisateur, 2026-12-22) : le dernier coup seulement, comme contre un humain. Même règle
// qu'en duel (jamais un « Passer » ni un « Terminer le tour », ni après une décision de l'IA), et pas deux reprises de suite.
// TBASE : nombre de décisions de l'IA (T.flag) juste avant ton coup ; s'il n'a pas bougé quand tu reprends la main, TUNDO s'allume.
let TUNDO = false, TBASE = null;
const tourUndo = () => TUNDO && tourLive() && !!V.dec && !V.ask && !V.busy && !!V.undo;
const tourLive = () => strict() && !!V && (V.winner === null || V.winner === undefined);
const tourTag = () => MATCH && MATCH.tour ? ` · Tournoi, ronde ${MATCH.tour.k + 1}/${MATCH.tour.n}` : "";
const tourPool = () => META_PARTS.parts.map(([lg, q]) => ({ lg, q, ok: legendDefault(lg) })).filter(x => x.ok);
function tourDraw(rnd = Math.random) {   // tirage avec remise, au poids de la légende dans la méta
  const P = tourPool(); let x = rnd() * P.reduce((a, p) => a + p.q, 0);
  return P.find(p => (x -= p.q) < 0) || P[P.length - 1];
}
function tourStart(mk, lvl, n) {
  if (tourOn()) return tourOpen();
  if (!tourFile()) return;   // le tournoi fini d'avant entre dans l'historique avant d'être remplacé
  store.set("rbt-mine", mk); store.set("rbt-nivt", lvl); store.set("rbt-mode", "tour"); store.set("rbt-tourn", n);
  if (tourSet({ id: Date.now().toString(36) + "-t", mk, mine: deckArg(mk), deck: engineDeck(mk), lvl, n, r: [], at: new Date().toISOString() })) tourPlay();
}
let TOURBUSY = false;
async function tourPlay() {   // lance ou continue la ronde en cours ; un double appui ne tire qu'un adversaire
  const t = tourOn(); if (!t || TOURBUSY) return;
  if (DU) { toast("Quitte d'abord le duel en cours.", "flash"); return; }
  if (working) { toast("Sehuy réfléchit encore : réessaie dans un instant.", "flash"); return; }
  TOURBUSY = true;
  try {
    await loadCatalog();
    let k = t.r.findIndex(r => !r.res);
    if (k < 0) {
      const d = tourDraw(); k = t.r.length;
      t.r.push({ lg: d.lg, ok: d.ok, seed: Math.floor(Math.random() * 1e6), w: [0, 0] });
      if (!tourSet(t)) return;
    }
    const r = t.r[k];
    closeModal();
    if (r.mid && matchAll()[r.mid]) {
      const g = V && V.winner !== null && V.winner !== undefined ? null : REC;
      if (g && onTable(g.id) && g.match && g.match.id === r.mid) { hideMenu(); tableWake(); return; }
      return await matchResume(r.mid);
    }
    hideMenu();
    await start({ bf: "", first: "", lvl: t.lvl, seed: String(r.seed), mk: t.mk, ok: r.ok, mode: "bo3", tour: { mine: t.mine, deck: t.deck, ref: { id: t.id, k, n: t.n } } });
  } finally { TOURBUSY = false; }
}
function tourSync(src = REC) {   // appelé par matchSave : score de la ronde, détail de ses manches, puis son résultat
  const x = MATCH.tour, t = x && tourGet(), r = t && t.id === x.id && t.r[x.k];
  if (!r || r.res) return;
  r.mid = MATCH.id; r.w = MATCH.st.wins.slice();
  // g : manches finies { f : premier joueur, w : gagnant, id : partie, e : moteur, ms : réflexion (null : pas mesurée), pts }
  const had = r.g || [], of = h => src && src.match && src.match.id === MATCH.id && src.match.game === h.game;
  r.g = (MATCH.st.history || []).map((h, i) => ({ ...had[i], f: h.first, w: h.winner, ...(!(had[i] && had[i].id) && of(h) ? { id: src.id, e: src.engine || null,
    ms: typeof src.think === "number" ? Math.round(src.think) : null, pts: src.result ? src.result.pts : V ? V.st.pts : null } : {}) }));
  if (MATCH.st.over) r.res = MATCH.st.winner === 0 ? "w" : MATCH.st.winner === 1 ? "l" : "d";
  if (tourSet(t)) tourFile();   // dernier résultat : le tournoi entre dans l'historique
}
// ---- temps de réflexion (2026-12-29) : compté chaque seconde quand c'est à toi, page et table visibles, sans fenêtre ouverte
// (REC.think, ms). Copié à mesure dans rbt-tourms ([manche, ms]) : une manche rechargée ou relancée ne repart pas de zéro. Une
// manche commencée avant ce suivi n'a pas de REC.think : elle reste sans temps, jamais avec un temps partiel. Repère : la moitié d'une ronde de 60 min (604.1). Il avertit, il ne coupe rien : la fin du temps (408) n'est pas jouée.
const TOUR_MS = 30 * 60000, clockTxt = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const minTxt = ms => ms < 59500 ? Math.round(ms / 1000) + " s" : Math.round(ms / 60000) + " min";
function tourMs() {   // ronde de la partie sur la table : manches finies, plus celle en cours
  const x = REC && REC.match && REC.match.tour, t = x && tourGet(), r = t && t.id === x.id && t.r[x.k], g = r && r.g || [];
  return g.reduce((a, m) => a + (typeof m.ms === "number" ? m.ms : 0), 0) + (g.some(m => m.id === REC.id) ? 0 : REC.think);
}
const TMS_KEY = "rbt-tourms", tmsKey = () => `${REC.match.id}/${REC.match.game}`;
function tmsGet() { let x = null; try { x = JSON.parse(store.get(TMS_KEY)); } catch (e) {} return Array.isArray(x) && x[0] === tmsKey() && typeof x[1] === "number" ? x[1] : 0; }
let TICK = Date.now();
function tourTick() {
  const now = Date.now(), d = Math.min(now - TICK, 2000), c = $("gtime"); TICK = now;   // 2 s au plus : la veille du PC ne compte pas
  const on = strict() && !!REC && !!V && typeof REC.think === "number"; c.hidden = !on; if (!on) return;
  const mine = tourLive() && !working && !V.busy && (V.dec || V.ask) && !document.hidden && $("menu").hidden && $("deckView").hidden && $("modal").hidden;
  if (mine) { REC.think += d; stSet(TMS_KEY, JSON.stringify([tmsKey(), REC.think])); }
  const ms = tourMs(); c.textContent = `${clockTxt(ms)} / 30:00`; c.classList.toggle("over", ms >= TOUR_MS);
  if (mine && ms >= TOUR_MS && ms - d < TOUR_MS) toast("30 min de réflexion dans cette ronde : la moitié d'une vraie ronde de 60 min.", "flash");
}
setInterval(tourTick, 1000);
// ---- historique (2026-12-29), clé rbt-tours : { id: tournoi fini ou abandonné, sans la liste du deck }. Rendu du plus récent au plus ancien.
const TOURS_KEY = "rbt-tours";
function tourArchive(t, stop) {
  const all = jsonObj(store.get(TOURS_KEY)), { deck, mine, ...x } = t;
  all[t.id] = { ...x, name: (deck && deck.name) || "", lg: (deck && deck.legend) || "", ...(stop ? { stop: 1 } : {}) };
  if (stSet(TOURS_KEY, JSON.stringify(all))) return true;
  toast("Tournoi NON enregistré : le stockage du navigateur refuse l'écriture.", "flash"); return false;
}
// Tournoi fini mais pas encore dans l'historique (ou seulement comme abandonné, après une restauration) : l'y mettre.
function tourFile() {
  const t = tourGet(), h = t && !tourLeft(t) && jsonObj(store.get(TOURS_KEY))[t.id];
  return !t || tourLeft(t) || (!!h && !h.stop) || tourArchive(t);
}
function tourHistAll() {
  tourFile();
  return Object.values(jsonObj(store.get(TOURS_KEY))).filter(tourOK)
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
const tourN = (t, k) => t.r.filter(r => r.res === k).length;
const tourScore = t => `Gagnées ${tourN(t, "w")} · Perdues ${tourN(t, "l")} · Nulles ${tourN(t, "d")}`;
// Bilan d'un tournoi : des comptes, pas de pourcentage (trop peu de manches).
function tourSumHTML(t) {
  const G = t.r.flatMap(r => r.g || []), q = (xs, w) => xs.filter(m => m.w === w).length, wl = xs => `${q(xs, 0)}-${q(xs, 1)}${q(xs, -1) ? "-" + q(xs, -1) : ""}`;
  if (!G.length) return "";
  const T = t.r.filter(r => r.res && (r.g || []).length && r.g.every(m => typeof m.ms === "number")).map(r => r.g.reduce((a, m) => a + m.ms, 0));
  return `<div class="toursum small" id="tSum"><span>Manches : ${wl(G)} · quand tu commences : ${wl(G.filter(m => m.f === 0))} · quand Sehuy commence : ${wl(G.filter(m => m.f === 1))}</span>${
    T.length ? `<span>Réflexion par ronde : ${minTxt(T.reduce((a, b) => a + b, 0) / T.length)} en moyenne, ${minTxt(Math.max(...T))} au plus (repère : 30 min)</span>` : ""}</div>`;
}
function tourRow(t, i) {
  const r = t.r[i], st = !r ? "à jouer" : r.res === "w" ? "Gagnée" : r.res === "l" ? "Perdue" : r.res === "d" ? "Nulle" : t.stop ? "arrêtée" : "en cours";
  const line = `<span>Ronde ${i + 1}</span><b>${r ? esc(r.lg) : "?"}</b><span>${st}</span><span class="tw">${r ? esc(r.w[0] + "-" + r.w[1]) : ""}</span>`, G = r && r.g || [];
  const game = (m, j) => `<div class="tourg ${m.w === 0 ? "gwon" : m.w === 1 ? "glost" : ""}"><span>Manche ${j + 1}</span><span>${m.w === 0 ? "Gagnée" : m.w === 1 ? "Perdue" : "Nulle"}</span>${Array.isArray(m.pts) ? `<span class="tw">${esc(m.pts.join("-"))}</span>` : ""}<span>${m.f === 0 ? "tu commences" : "Sehuy commence"}</span>${
    typeof m.ms === "number" ? `<span>réflexion ${minTxt(m.ms)}</span>` : ""}${r.res || t.stop ? `<span class="tga" data-tg="${esc(m.id || "")}"${m.w === 1 ? " data-lost" : ""}></span>` : ""}</div>`;
  return `<li class="${r && r.res || (r ? "on" : "")}">${G.length ? `<details${r.res === "l" ? " open" : ""}><summary class="tr">${line}</summary>${G.map(game).join("")}</details>` : `<div class="tr">${line}</div>`}</li>`;
}
// « Revoir » (et « Trouver mes erreurs » sur une manche perdue), seulement si la partie est encore gardée en détail.
async function tourGames(t) {
  const gs = (await fetchGames()) || [];
  for (const x of $("mbox").querySelectorAll("[data-tg]")) {
    const g = gs.find(y => y.id === x.dataset.tg && Array.isArray(y.moves)); if (!g || x.innerHTML) continue;
    x.innerHTML = `<button data-tgo="rp">Revoir</button>${x.hasAttribute("data-lost") ? `<button data-tgo="pz">Trouver mes erreurs</button>` : ""}`;
    x.onclick = async e => {
      const b = e.target.closest("[data-tgo]"); if (!b) return;
      if (working) { toast("Sehuy réfléchit encore : réessaie dans un instant.", "flash"); return; }
      if (b.dataset.tgo === "pz") { closeModal(); showMenu("puz"); return pzScan(g); }
      await startReplay(g); if (RP && RP.g === g) RP.tour = t.id;   // « Quitter » ramène à ce tournoi
    };
  }
}
function tourView(id) {   // tournoi de l'historique, ou celui en cours
  const cur = tourGet(); if (cur && cur.id === id) return tourOpen();
  const t = tourHistAll().find(x => x.id === id); if (!t) return tourHist();
  openModal(`<h3>Tournoi</h3><div class="small"><span>${esc(t.name)}</span> · <span>Sehuy, ${lvlName(+t.lvl)}</span> · ${esc(fmtDate(t.at))}</div>
    <div class="mscore" id="tScore">${tourScore(t)}</div>${tourSumHTML(t)}
    <ol class="tourl">${t.r.map((_, i) => tourRow(t, i)).join("")}</ol>
    <div class="big"><button class="main" id="tHist">Mes tournois</button></div>`, true);
  $("tHist").onclick = () => tourHist(); tourGames(t);
}
// Cumul des rondes par légende adverse. Jamais regroupés : deux légendes jouées, deux niveaux ou deux versions de l'IA.
function tourCumulHTML(H) {
  const M = new Map();
  for (const t of H) for (const r of t.r) { if (!r.res) continue;
    const es = [...new Set((r.g || []).map(m => m.e))], e = es.length === 1 && es[0] ? es[0] : "?", k = JSON.stringify([t.lg, e, +t.lvl]);
    M.set(k, (M.get(k) || []).concat({ names: ["", String(r.lg)], result: { winner: { w: 0, l: 1 }[r.res] } })); }
  return [...M].map(([k, gs]) => { const [lg, e, l] = JSON.parse(k), by = r => r.w + r.l + r.d;
    // versions inconnues ou mélangées : des comptes seulement, ni taux ni intervalle
    const row = e !== "?" ? bilanRow : (r, t) => `<div class="bilrow" data-k="${esc(r.k)}" data-w="${r.w}"><span class="bn">${esc(t)}</span><span class="bs">${r.w} V · ${r.l} D${r.d ? ` · ${r.d} N` : ""}</span></div>`;
    return `<div class="mcard tourc"><div class="t"><span>${esc(lg)}</span> · <span>${esc(engName(`${e}|${l}`))}</span></div>${[row(bilanGroups(gs, () => "tot")[0], "Toutes les rondes"),
      ...bilanGroups(gs, g => g.names[1]).sort((a, b) => by(b) - by(a) || a.k.localeCompare(b.k)).map(r => row(r, r.k))].join("")}</div>`; }).join("");
}
function tourHist() {
  const H = tourHistAll();
  openModal(`<h3>Mes tournois</h3>${H.length ? H.map(t => `<div class="tourh2"><div class="grow"><b>${esc(t.name)}</b><div class="small"><span>${esc(fmtDate(t.at))}</span> · <span>Sehuy, ${lvlName(+t.lvl)}</span>${t.stop ? ` · <span>abandonné</span>` : ""}</div></div><span class="tw">${tourN(t, "w")}-${tourN(t, "l")}${tourN(t, "d") ? "-" + tourN(t, "d") : ""}</span><button data-tv="${esc(t.id)}">Voir</button></div>`).join("")
    + `<h3>Par légende adverse</h3><div class="small">Une ronde (BO3) compte pour une. Une ronde arrêtée en cours ne compte pas : abandonner quand tu perds embellit ces chiffres. « Version inconnue » : rondes jouées avant ce suivi ou sur deux versions de Sehuy, sans taux.</div>${tourCumulHTML(H)}`
    : `<div class="small">Aucun tournoi fini pour l'instant.</div>`}`, true);
  for (const b of $("mbox").querySelectorAll("[data-tv]")) b.onclick = () => tourView(b.dataset.tv);
}
function tourOpen() {
  const t = tourGet(); if (!t) return setupForm();
  const fini = t.r.filter(r => r.res).length;   // résultat de la dernière ronde, puis bilan du tournoi : une seule fois
  if (fini && (t.vu || 0) < fini) {
    const k = fini - 1, r = t.r[k], N = x => t.r.filter(q => q.res === x).length, base = { a: (t.deck && t.deck.legend) || "", nb: RIVAL, adv: RIVAL, n: t.n, w: N("w"), l: N("l"), d: N("d") };
    t.vu = fini; tourSet(t);
    FX.scene("ronde", { ...base, b: r.lg, ronde: k + 1, res: r.res, wins: r.w.slice() });
    if (!tourLeft(t)) FX.scene("bilan", { ...base, rondes: t.r.map(q => ({ lg: q.lg, res: q.res, w: q.w.slice() })) });
  }
  const cur = t.r.find(r => !r.res), left = tourLeft(t);
  openModal(`<h3>Tournoi</h3><div class="small">${esc((t.deck && t.deck.name) || "")} · Sehuy, ${lvlName(t.lvl)}</div>
    <div class="mscore" id="tScore">${tourScore(t)}</div>${tourSumHTML(t)}
    <ol class="tourl">${Array.from({ length: t.n }, (_, i) => tourRow(t, i)).join("")}</ol>
    ${left ? `<div class="big"><button id="tStop">Abandonner le tournoi</button><button class="main" id="tGo">${cur ? "Continuer la ronde" : "Jouer la ronde"} ${(cur ? t.r.indexOf(cur) : t.r.length) + 1}</button></div>`
      : `<div class="big"><button id="tHist">Mes tournois</button><button class="main" id="tNew">Nouveau tournoi</button></div>`}`, true);
  tourGames(t);
  if ($("tHist")) $("tHist").onclick = () => tourHist();
  if ($("tGo")) $("tGo").onclick = () => tourPlay();
  if ($("tNew")) $("tNew").onclick = () => { store.set("rbt-mode", "tour"); setupForm(); };
  if ($("tStop")) $("tStop").onclick = () => {
    openModal(`<h3>Abandonner le tournoi ?</h3><div class="small">Les rondes restantes ne seront pas jouées. Les parties finies restent dans « Mes parties » et dans le Bilan, et le tournoi dans « Mes tournois ».</div>
      <div class="prow"><button class="go" id="tNo">Garder le tournoi</button><button id="tYes">Abandonner</button></div>`, true);
    $("tNo").onclick = () => tourOpen();
    $("tYes").onclick = () => { if (t.r.some(r => r.res || (r.g || []).length) && !tourArchive(t, true)) return; const all = matchAll(), id = tourMid(); if (id) { delete all[id]; store.set(MATCH_KEY, JSON.stringify(all)); } try { localStorage.removeItem(TOUR_KEY); } catch (e) {} setupForm(); };
  };
}
// Préparation d'une manche de tournoi : ronde, adversaire et bouton « Guide » (back : l'écran à retrouver).
const tourHead = () => MATCH && MATCH.tour && !DU ? `<div class="tourh"><span>Ronde ${MATCH.tour.k + 1} sur ${MATCH.tour.n} · contre <b>${esc(deckLegend(MATCH.ok))}</b></span><button id="tGuide">Guide</button></div>` : "";
function tourModal(html, back) {
  openModal(html, true);
  if ($("tGuide")) $("tGuide").onclick = () => planVsOpen(deckLegend(MATCH.ok), MATCH.deck.legend, back);
}

async function start(again) {
  if (!duelQuit()) return;
  const { bf, first, lvl, seed, mk, ok, mode } = again || { bf: $("sBf").value, first: $("sFirst").value, lvl: $("sLvl").value,
    seed: $("sSeed").value.trim(), mk: $("sMine").value, ok: $("sOpp").value, mode: $("bStart").dataset.mode === "bo3" ? "bo3" : "bo1" };
  const tr = again && again.tour;   // ronde de tournoi : liste figée au départ, aucun réglage de l'écran changé
  const mine = tr ? tr.mine : deckArg(mk), opp = deckArg(ok);
  hdPrecharge([tr ? tr.deck.legend : deckLegend(mk), deckLegend(ok)]);   // prêtes pour la première scène
  if (!tr) { store.set("rbt-bf", bf); store.set("rbt-first", first); store.set("rbt-niv", lvl); store.set("rbt-mine", mk); store.set("rbt-opp", ok); store.set("rbt-mode", mode); }
  let st;
  GEN++; working = true;   // jusqu'au lancement : l'ancien plateau ne se joue plus pendant que le moteur prépare la partie
  try { st = await J(T.match_new(mode, seed === "" ? null : +seed, mine, opp)); }
  catch (err) { working = false; setupForm(String(err.message || err).split("\n").filter(Boolean).slice(-1)[0]); return; }
  MATCH = { id: Date.now().toString(36) + "-m" + st.seed, mode, st, mine, opp, mk, ok, lvl, deck: tr ? tr.deck : engineDeck(mk), orig: tr ? tr.deck : engineDeck(mk), sb: {}, cur: null, ...(tr ? { tour: tr.ref } : {}), old: V ? (MATCH && !MATCH.cur ? MATCH.old : MATCH) : undefined };
  if (mode === "bo1") {
    // BO1 : battlefields au hasard des deux côtés (485.5) ; « Ton battlefield » reste une option d'entraînement.
    let nx;
    try { nx = await J(T.match_next(JSON.stringify(st), mine, opp)); } catch (err) { working = false; throw err; }
    closeModal();
    return launchGame(nx, bf === "" ? nx.human_bf : bf === "plan" ? null : bf, first === "" ? null : +first);
  }
  working = false;
  matchPrep();
}

