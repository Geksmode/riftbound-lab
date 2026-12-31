// ------------------------------------------------------------ reprendre une partie contre l'IA (2026-12-21)
// Une partie sans résultat se continue après un rechargement : le moteur rejoue la graine, tes coups et ceux de l'IA
// (train.resume), vérifie chaque libellé, et rend la main au même point ; la suite s'ajoute au MÊME enregistrement. Si le
// rejeu s'écarte (moteur changé), rien n'est repris : on le dit et on propose « Revoir ».
// Copie de secours (clé rbt-live) : la partie en cours est écrite à chaque coup, tout de suite ; un onglet tué par le
// téléphone ne perd donc rien d'autre que le coup non encore joué. Au démarrage, elle rejoint « Mes parties ».
const LIVE_KEY = "rbt-live", KEPT = "Tu peux continuer ta partie d'avant dans « Mes parties ».";
let LIVEG = null;   // partie de secours lue au démarrage, tant qu'elle n'est pas rangée dans « Mes parties »
const exIdle = () => !!(REC && REC.ex && REC.moves.length <= REC.ex.n);   // partie d'exercice sans coup nouveau : rien à garder
function recLive() {
  if (!REC || DU || REC.kind === "duel" || exIdle()) return;
  store.set(LIVE_KEY, JSON.stringify({ ...REC, mc: campsDe(LOG), updated: new Date().toISOString(), turn: V ? V.st.t : 0, pts: V ? V.st.pts : [0, 0] }));
}
function liveMerge(gs) {   // la copie de secours est-elle plus avancée que la partie rangée ?
  const l = LIVEG, i = l ? gs.findIndex(g => g.id === l.id) : -1, o = gs[i];
  if (!l) return null;
  if (o && (!Array.isArray(o.moves) || o.moves.length > l.moves.length || (o.moves.length === l.moves.length && (o.result || !l.result)))) return null;
  const g = { ...(o || {}), ...l, ai: o && (o.ai || []).length > (l.ai || []).length ? o.ai : l.ai };
  if (o) gs[i] = g; else gs.push(g);
  return g;
}
async function liveFlush() {
  try { LIVEG = JSON.parse(store.get(LIVE_KEY) || "null"); } catch (e) {}
  if (!LIVEG || !LIVEG.id || !Array.isArray(LIVEG.moves)) { LIVEG = null; return; }
  const id = LIVEG.id, db = await dbh();
  let gs; try { gs = db ? (await db.collection("games").get()).docs.map(d => d.data()) : Object.values(localGames()); } catch (e) { return; }
  const g = liveMerge(gs);
  if (g) { if (db) { try { await db.collection("games").doc(id).set(g); } catch (e) { return; } } else if (!localSave(g)) return; }
  LIVEG = null;
  try { if ((JSON.parse(store.get(LIVE_KEY) || "null") || {}).id === id && !(REC && REC.id === id)) localStorage.removeItem(LIVE_KEY); } catch (e) {}
}
// Avant de lancer autre chose : la partie en cours est enregistrée avec les derniers coups de l'IA (demandés au moteur avant
// qu'il change de partie). Rend vrai si elle reste à continuer (message KEPT).
function recKeep() {
  if (!REC || DU || REC.kind === "duel" || !REC.moves.length || exIdle()) return false;
  if (recT) recSave(true);
  return !REC.result;
}
const canResume = g => !!g && !g.result && !g.imp && !g.duel && g.kind !== "duel" && Array.isArray(g.moves) && g.moves.length > 0 && g.seed !== undefined && g.seed !== null;
const onTable = id => !!(REC && REC.id === id && V && (V.winner === null || V.winner === undefined));
// Matchs BO3 arrêtés entre deux manches : la manche en cours est finie, le match non.
const matchBetween = gs => Object.values(matchAll()).filter(m => m.cur && !m.st.over && (m.cur.done || (gs || []).some(g => g.match && g.match.id === m.id && g.match.game === m.cur.game && g.result)));
// Ce qui attend d'être continué, le plus récent d'abord : parties non finies et matchs entre deux manches.
function interrupted(gs) {
  return [...(gs || []).filter(g => canResume(g) && !g.ex).map(g => ({ g, at: String(g.updated || g.started || "") })), ...matchBetween(gs).map(m => ({ m, at: String(m.updated || "") }))]
    .sort((a, b) => b.at.localeCompare(a.at));
}
function resumeFail(g, r, msg) {
  console.warn("reprise :", r);
  if (r.reseau) {   // niveau 9 ou 10 pas encore téléchargé : la partie n'est pas perdue, il suffit de recommencer quand le réseau revient
    openModal(`<h3>Reprise impossible pour l'instant</h3><div class="mcard"><p id="rsWhy">${esc(r.why)}</p><div class="small">Ta partie est gardée, au même point.</div></div>
    <div class="big"><button class="main" id="rsRetry">Réessayer</button><button id="rsNo">Fermer</button></div>`);
    $("rsRetry").onclick = () => resumeGame(g, msg); $("rsNo").onclick = () => closeModal(true); return;
  }
  openModal(`<h3>Reprise impossible</h3><div class="mcard"><p id="rsWhy">${r.desync ? `Le rejeu s'écarte de ta partie à ta décision n° ${r.desync} : le moteur a changé depuis.` : "Le moteur n'a pas pu recréer cette partie."}</p><div class="small">Continuer donnerait une autre partie que la tienne. Tu peux encore essayer de la revoir, jusqu'au point où le rejeu s'arrête.</div></div>
    <div class="big">${g.match && g.match.tour && matchAll()[g.match.id] ? `<button class="main" id="rsAgain">Rejouer cette manche</button>` : ""}<button class="main" id="rsView">Revoir</button><button id="rsNo">Fermer</button></div>`);
  if ($("rsAgain")) $("rsAgain").onclick = () => { closeModal(); matchResume(g.match.id, true); };
  $("rsView").onclick = () => { closeModal(); startReplay(g); };
  $("rsNo").onclick = () => closeModal(true);
}
// Match de la partie reprise : BO1, recréé depuis sa graine ; BO3, relu dans rbt-match (score, decks).
async function resumeMatch(g) {
  const m = g.match; if (!m || !m.id) return null;
  const cur = { game: m.game, done: false, prev: null };
  if (m.mode !== "bo3") return { id: m.id, mode: "bo1", st: await J(T.match_new("bo1", m.seed, g.mine, g.opp)), mine: g.mine, opp: g.opp, mk: g.mk, ok: g.ok, lvl: lvlOf(g), deck: null, sb: {}, cur };
  const s = matchAll()[m.id]; if (!s || !s.cur || s.cur.game !== m.game) return null;
  return { ...s, st: s.cur.done ? s.cur.prev : s.st, mine: g.mine, cur };
}
async function resumeGame(g, msg) {
  if (!T) return;
  if (DU) { toast("Quitte d'abord le duel en cours.", "flash"); return; }
  if (RP) await exitReplay();
  if (onTable(g.id)) { hideMenu(); tableWake(); return; }
  if (working) { toast("Sehuy réfléchit encore : réessaie dans un instant.", "flash"); return; }
  const kept = recKeep();
  openModal(`<h3>Reprise de la partie</h3><div class="think"><i></i>Le moteur rejoue la partie coup par coup…</div>`, false);
  GEN++; working = true;
  let r, cards, M = null;
  try {
    r = await J(T.resume(JSON.stringify(g)));
    if (r.desync === undefined) { cards = await J(T.cards()); M = await resumeMatch(g); }
  } catch (err) { r = { why: errTxt(err), reseau: err.reseau }; }
  if (!cards) { working = false; resumeFail(g, r, msg); return; }
  const { log, updated, turn, pts, ...rec } = g;
  REC = { ...rec, moves: g.moves.slice(), result: null }; recDuree(true);
  if (typeof REC.think === "number" && REC.match) REC.think = Math.max(REC.think, tmsGet());
  if (g.engine !== BUILD.engine) { REC.engine = BUILD.engine; REC.commit = BUILD.commit; }   // rejouée sans écart jusqu'ici par ce moteur
  TUNDO = false; TBASE = null; MATCH = M; BAC = null; TUTO = null; MEP = 0; META = r.meta; PARTIES.set(META, artsPartie(g.mk, g.mine, g.opp)); PN = META.names; CARDS = cards;
  LOG = campsRendre(r.log, g.mc); LOGSTACK = r.stack; seenLog = LOG.length; V = null; lastAI = r.aii; lastAIlab = r.lastai; SEENX = null; sel = null; mode = null; recapReset();
  chip(""); closeModal(); hideMenu(); setHandOpen(false); setBaseOpen(null);
  $("gmeta").textContent = `${REC.ex ? "Exercice (hors Bilan) · donne " : "Donne "}${g.match ? g.match.seed : g.ex && g.ex.d ? g.ex.d : g.seed}${bo3() ? " · BO3" : ""}${tourTag()} · ${PN[0]} contre ${PN[1]} · ${META.first === 0 ? "tu commences" : PN[1] + " commence"} · ${META.bf[0]} / ${META.bf[1]} · Sehuy, ${lvlName(lvlOf(g))}`;
  $("gres").hidden = true; matchChip(); matchSave();
  fxRun.skip = true;   // tout le plateau arrive d'un coup : pas d'animation
  r.v.ai = null;
  toast(msg || (kept ? KEPT : g.match && g.match.mode === "bo3" && !M ? "Partie reprise. Le score du match n'a pas été retrouvé : la manche continue seule." : "Partie reprise là où tu l'avais laissée."));
  await pump(r.v);
}
// Match BO3 arrêté entre deux manches : score, sideboard et préparation de la manche suivante.
async function matchResume(id, again) {   // again : manche de tournoi relancée depuis son début (partie perdue ou moteur changé)
  const m = matchAll()[id]; if (!m || !T) return;
  if (DU) { toast("Quitte d'abord le duel en cours.", "flash"); return; }
  if (RP) await exitReplay();
  if (working) { toast("Sehuy réfléchit encore : réessaie dans un instant.", "flash"); return; }
  if (MATCH && MATCH.id === id && V) { hideMenu(); if (MATCH.cur && MATCH.cur.done) matchPrep(); return; }
  let g = null;
  if (!m.cur.done) {   // page fermée avant que la fin de la manche entre dans le score : son résultat est dans la partie
    g = again ? null : ((await fetchGames()) || []).find(x => x.match && x.match.id === id && x.match.game === m.cur.game);
    if (!g && !m.tour) return;
    if (g && !g.result) return resumeGame(g);
    const w = g && g.result.winner;
    if (g) { m.cur.prev = m.st; m.cur.done = true; }
    if (g) try { m.st = await J(T.match_record(JSON.stringify(m.st), g.whoFirst, JSON.stringify(g.bfs), w === 0 || w === 1 ? w : -1)); }
    catch (err) { toast("Erreur du moteur : " + errTxt(err), "flash"); return; }
  }
  recKeep();
  GEN++; REC = null; BAC = null; TUTO = null; V = null; LOG = []; LOGSTACK = []; lastAI = null; MATCH = m; matchSave(g || undefined);
  $("board").innerHTML = `<div class="loading">Prépare la manche suivante.</div>`; $("stack").innerHTML = ""; $("gres").hidden = true; exChip();
  for (const b of ["bMain", "bHint", "bUndo", "bFlag"]) $(b).disabled = true;   // rallumés au premier rendu de la manche
  matchChip(); hideMenu();
  if (MATCH.st.over) { if (MATCH.tour) tourOpen(); else showMenu("games"); return; }
  matchPrep();
}
