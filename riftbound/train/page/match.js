// ------------------------------------------------------------ match BO1 / BO3 (moteur : match.py ; règles 485, 486, tournoi 403, 407)
// MATCH garde l'état du match rendu par le moteur (st), les decks envoyés (mine change après un sideboard, sans toucher au
// deck enregistré : règle 403.8) et la manche en cours (cur).
let MATCH = null;
function engineDeck(key) {
  if (key && key.startsWith("my:")) { const d = MYDECKS[key.slice(3)]; return d ? toEngine(d) : null; }
  const p = CAT && CAT.presets.find(x => x.key === key);
  return p ? { ...JSON.parse(JSON.stringify(p.deck)), name: p.name } : null;
}
const bo3 = () => MATCH && MATCH.mode === "bo3";
// ---- reprise d'un match BO3 après un rechargement (2026-12-21) : les matchs non finis sont gardés dans ce navigateur (clé
// rbt-match : { id: match }, les 5 derniers), dès le lancement d'une manche : score, decks après sideboard, manche en cours.
const MATCH_KEY = "rbt-match", MATCH_MAX = 5;
function matchAll() { try { return JSON.parse(store.get(MATCH_KEY) || "{}") || {}; } catch (e) { return {}; } }
function matchSave(g) {   // g : manche finie relue dans « Mes parties » (page fermée avant son enregistrement)
  if (!bo3() || !MATCH.cur) return;
  tourSync(g);
  const all = matchAll();
  if (MATCH.st.over) delete all[MATCH.id];
  else {
    const { nx, pick, old, cur, ...m } = MATCH;
    all[m.id] = { ...m, cur: { game: cur.game, done: !!cur.done, prev: cur.prev || null }, updated: new Date().toISOString() };
    const live = tourMid();   // le match du tournoi en cours n'est jamais effacé
    for (const id of Object.keys(all).sort((a, b) => (b === live) - (a === live) || String(all[b].updated).localeCompare(String(all[a].updated))).slice(MATCH_MAX)) delete all[id];
  }
  store.set(MATCH_KEY, JSON.stringify(all));
}
// Nouveau match préparé puis fenêtre fermée sans le lancer : la partie restée sur la table retrouve son match, et l'IA
// reprend son tour si elle jouait.
function prepLeave() {
  if (MATCH && !MATCH.cur && MATCH.old !== undefined) { MATCH = MATCH.old; matchChip(); }
  tableWake();
}
function tableWake() { if (T && V && V.busy && !working && !RP && !DU) pump(J(T.step())); }
const scoreTxt = w => `toi ${w[0]} – ${w[1]} ${RIVAL}`;

