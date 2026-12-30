// ------------------------------------------------------------ sauvegarde complète (menu « Sauvegarde », 2026-12-21)
// Un fichier : toutes les clés rbt-* du navigateur (dans claude.ai, plus les decks et parties de la base). Exclu : l'état
// du duel en cours (rbt-duel, rbt-duel-mid), lié à une connexion ouverte. Les réglages propres à l'appareil (taille des
// cartes, son, écran allumé, affichage) sont gardés dans le fichier mais ne remplacent jamais un réglage déjà choisi ici.
// Restaurer = fusion : rien de ce qui est sur l'appareil n'est écrasé ni effacé. Le fichier est une donnée non sûre :
// sa forme est vérifiée et « < » est neutralisé dans tous ses textes (aucun HTML ne peut entrer dans la page).
const BK_SKIP = ["rbt-duel", "rbt-duel-mid", "rbt-live", "rbt-tourms"], BK_OWN = ["rbt-decks", "rbt-dkhist", "rbt-games", "rbt-bilan", "rbt-puz", "rbt-draft"];
const bkClean = x => typeof x === "string" ? x.replace(/</g, "‹") : Array.isArray(x) ? x.map(bkClean)
  : isObj(x) ? Object.fromEntries(Object.entries(x).filter(([k]) => !["__proto__", "constructor", "prototype"].includes(k)).map(([k, v]) => [bkClean(k), bkClean(v)])) : x;
function bkHTML(back) {
  return `<div class="menuin msub">${back}<h2>Sauvegarde</h2>
    <div class="mcard row"><div class="grow"><div class="t">Tout sauvegarder</div><div class="small">Un seul fichier : decks et leurs versions, brouillon, parties, résultats anciens, exercices et réglages. Garde-le hors du navigateur.</div></div><button class="go" id="bBkSave">Télécharger la sauvegarde</button></div>
    <div class="mcard row"><div class="grow"><div class="t">Restaurer une sauvegarde</div><div class="small">Tu vois d'abord ce que le fichier contient. Tout est ajouté à ce qui est déjà là : rien n'est écrasé ni effacé.</div></div><button id="bBkOpen">Choisir un fichier</button><input type="file" id="fBk" accept=".json,application/json" hidden></div></div>`;
}
function bkWire() {
  $("bBkSave").onclick = bkDownload;
  $("bBkOpen").onclick = () => $("fBk").click();
  $("fBk").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) bkOpen(f); };
}
async function bkData() {
  if (REC && recT) recSave(true, false);
  const data = {};
  for (const k of Object.keys(localStorage)) if (k.startsWith("rbt-") && !BK_SKIP.includes(k)) data[k] = localStorage.getItem(k);
  if (await dbh()) {   // claude.ai : les decks et les parties sont aussi dans la base
    await loadCatalog();
    const gs = await fetchGames(); if (!gs) throw new Error("base illisible");
    data["rbt-decks"] = JSON.stringify({ ...jsonObj(data["rbt-decks"]), ...MYDECKS });
    data["rbt-games"] = JSON.stringify({ ...jsonObj(data["rbt-games"]), ...Object.fromEntries(gs.map(g => [g.id, g])) });
  }
  return { app: "riftbound-lab", kind: "sauvegarde", version: 1, date: new Date().toISOString(), data };
}
async function bkDownload() {
  let o;
  try { o = await bkData(); } catch (e) { toast("Sauvegarde impossible : lecture des données refusée."); return; }
  downloadGames(o, "sauvegarde-riftbound-" + o.date.slice(0, 16).replace(/[:T]/g, "-"));
  toast("Sauvegarde prête : vérifie tes téléchargements.");
}
// fichier → { date, data } avec les parties connues déjà lues ; lève une erreur au message clair
function bkParse(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { throw new Error("Fichier illisible : ce n'est pas une sauvegarde. Rien n'est modifié."); }
  if (!isObj(o) || o.app !== "riftbound-lab" || o.kind !== "sauvegarde" || !isObj(o.data)) throw new Error("Ce fichier n'est pas une sauvegarde de la table. Rien n'est modifié.");
  if (o.version !== 1) throw new Error("Sauvegarde faite par une version plus récente de la table : recharge la page. Rien n'est modifié.");
  const bad = () => { throw new Error("Sauvegarde abîmée. Rien n'est modifié."); };
  const data = {};
  for (const [k, v] of Object.entries(o.data)) {
    if (!/^rbt-[\w-]{1,40}$/.test(k) || typeof v !== "string") bad();
    if (BK_SKIP.includes(k)) continue;
    let j; try { j = JSON.parse(v); } catch (e) { if (BK_OWN.includes(k)) bad(); data[k] = bkClean(v); continue; }
    if (BK_OWN.includes(k) && !isObj(j)) bad();
    data[k] = isObj(j) || Array.isArray(j) ? JSON.stringify(bkClean(j)) : bkClean(v);
  }
  return { date: String(o.date || ""), data };
}
// deck lu dans un fichier : forme garantie, champs inconnus gardés
function bkDeck(x) {
  if (!isObj(x) || !isObj(x.main)) return null;
  const counts = o => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([, q]) => Number.isInteger(q) && q > 0 && q <= 60));
  const str = v => typeof v === "string" ? v : "";
  const d = { ...x, name: (str(x.name) || "Mon deck").slice(0, 60), legend: str(x.legend), champion: str(x.champion), main: counts(x.main), sideboard: counts(x.sideboard), runes: counts(x.runes),
    battlefields: (Array.isArray(x.battlefields) ? x.battlefields : []).filter(n => typeof n === "string").slice(0, 3) };
  if (x.xlegends !== undefined) d.xlegends = (Array.isArray(x.xlegends) ? x.xlegends : []).filter(n => typeof n === "string").slice(0, 3);
  if (x.aka !== undefined) d.aka = (Array.isArray(x.aka) ? x.aka : []).filter(n => typeof n === "string").slice(-20);
  d.id = /^[a-z0-9-]{1,60}$/.test(str(x.id)) ? x.id : slug(d.name);
  return d;
}
function bkGame(id, g) {
  const num = v => typeof v === "number" && isFinite(v), opt = (v, f) => v === undefined || v === null || f(v);
  return /^[\w.-]{1,80}$/.test(id) && isObj(g) && g.id === id
    && opt(g.result, r => isObj(r) && opt(r.winner, num) && opt(r.turn, num) && opt(r.pts, p => Array.isArray(p) && p.every(num)))
    && opt(g.names, n => Array.isArray(n) && n.every(x => typeof x === "string")) && opt(g.moves, a => Array.isArray(a) && a.every(Array.isArray))
    && opt(g.seed, s => num(s) || typeof s === "string") && opt(g.level, v => num(+v)) && opt(g.mine, v => typeof v === "string");
}
// Ce que deviendrait chaque clé après fusion (rien n'est écrit ici), et les comptes pour l'aperçu.
async function bkPlan(data) {
  await loadCatalog();
  const db = await dbh(), out = {}, has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const st = { add: 0, both: 0, same: 0, vers: 0, cut: 0, games: 0, sum: 0, puz: 0, prune: 0, other: 0, kept: 0, bad: 0 };
  const part = k => jsonObj(data[k]);
  // decks : même nom mais contenu différent → les deux sont gardés
  const decks = { ...jsonObj(store.get("rbt-decks")), ...MYDECKS }, idMap = {}, newDecks = [];
  const body = d => dkhSig(dkhBody(bkClean(d))), isCopyName = (n, of) => n === of || n.startsWith(of + " (sauvegarde");
  for (const raw of Object.values(part("rbt-decks"))) {
    const d = bkDeck(raw); if (!d) { st.bad++; continue; }
    const src = d.id, mine = has(decks, src) ? decks[src] : null;
    if (mine && bkClean(mine.name) === d.name && body(mine) === body(d)) { idMap[src] = src; st.same++; continue; }
    if (mine) {
      const twin = Object.values(decks).find(x => isCopyName(bkClean(x.name), d.name) && body(x) === body(d));   // déjà restauré
      if (twin) { idMap[src] = twin.id; st.same++; continue; }
      const free = n => !has(decks, slug(n)) && !Object.values(decks).some(x => x.name === n);
      let name = `${d.name.slice(0, 40)} (sauvegarde)`; for (let i = 2; !free(name); i++) name = `${d.name.slice(0, 40)} (sauvegarde ${i})`;
      d.name = name; d.id = slug(name); delete d.aka; st.both++;
    } else st.add++;
    idMap[src] = d.id; decks[d.id] = d; newDecks.push(d.id);
  }
  if (newDecks.length) out["rbt-decks"] = JSON.stringify(decks);
  // versions : réunies, la version enregistrée actuelle reste en tête, DKH_MAX au plus
  const hist = dkhAll(); let hchg = false;
  for (const [fid, list] of Object.entries(part("rbt-dkhist"))) {
    const id = has(idMap, fid) ? idMap[fid] : fid; if (!has(decks, id) || !Array.isArray(list)) continue;
    const cur = hist[id] || [], sig = v => v.t + dkhSig(v.d), seen = new Set(cur.map(sig)), more = [];
    for (const v of list) { const d = isObj(v) && typeof v.t === "string" && bkDeck(v.d); if (!d) continue;
      const e = { t: v.t, d: dkhBody(d) }; if (!seen.has(sig(e))) { seen.add(sig(e)); more.push(e); } }
    if (!more.length) continue;
    const head = cur.slice(0, 1), all = head.concat(cur.slice(head.length).concat(more).sort((a, b) => b.t.localeCompare(a.t)));
    hist[id] = all.slice(0, DKH_MAX); hchg = true; st.cut += Math.max(0, all.length - DKH_MAX); st.vers += more.filter(v => hist[id].includes(v)).length;
  }
  if (hchg) out["rbt-dkhist"] = JSON.stringify(hist);
  // parties (réunies par identifiant : la plus avancée gagne) et résultats anciens
  const cur = db ? Object.fromEntries(((await fetchGames()) || []).map(g => [g.id, g])) : localGames(), games = { ...cur }, bilan = localBilan(), newGames = [];
  const rank = g => `${g.result ? 1 : 0}${g.imp ? 0 : 1}${g.updated || ""}`;
  for (const [id, g] of Object.entries(part("rbt-games"))) {
    if (!bkGame(id, g)) { st.bad++; continue; }
    if (has(games, id) && !(rank(g) > rank(games[id]))) continue;
    if (!has(games, id) && !has(bilan, id)) st.games++;
    games[id] = g; newGames.push(id);
  }
  for (const [id, g] of Object.entries(part("rbt-bilan"))) {
    if (!bkGame(id, g) || !g.result) { st.bad++; continue; }
    if (!has(bilan, id)) { bilan[id] = g; if (!has(games, id)) st.sum++; }
  }
  if (!db) {
    st.prune = pruneGames(games, bilan);
    const got = newGames.filter(id => has(games, id)), lost = Object.keys(cur).filter(id => !has(games, id));
    if (got.length || lost.length) out["rbt-games"] = JSON.stringify(games); else st.prune = 0;   // une partie déjà réduite à son résultat le reste
  }
  if (JSON.stringify(bilan) !== JSON.stringify(localBilan())) out["rbt-bilan"] = JSON.stringify(bilan);
  // exercices : réunis par partie puis par décision ; ce qui est ici gagne
  const puz = pzStore(); let pchg = false;
  for (const [gid, s] of Object.entries(part("rbt-puz"))) {
    if (!isObj(s) || !Array.isArray(s.items)) { st.bad++; continue; }
    const num = v => typeof v === "number" ? v : null;
    const items = s.items.filter(it => isObj(it) && Number.isInteger(it.k)).map(it => ({ ...it, gap: num(it.gap) || 0, se: num(it.se), t: num(it.t) }));
    const mine = has(puz, gid) ? puz[gid] : null, got = new Set(((mine && mine.items) || []).map(it => it.k)), more = items.filter(it => !got.has(it.k));
    const done = { ...(isObj(s.done) ? s.done : {}), ...((mine && mine.done) || {}) };
    // essais datés ([date, réussi]) : réunis par décision, sans doublon, du plus ancien au plus récent
    const hist = {}; for (const src of [mine && mine.hist, s.hist]) for (const [k, l] of Object.entries(isObj(src) ? src : {})) for (const x of Array.isArray(l) ? l : [])
      if (Array.isArray(x) && !(hist[k] = hist[k] || []).some(y => y[0] === x[0] && y[1] === x[1])) hist[k].push(x);
    for (const l of Object.values(hist)) l.sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    const next = mine ? { ...mine, items: [...(mine.items || []), ...more], done, hist } : { ...s, n: num(s.n) || 0, total: num(s.total) || 0, items, done, hist };
    if (JSON.stringify(next) !== JSON.stringify(mine)) { puz[gid] = next; pchg = true; st.puz += more.length; }
  }
  if (pchg) out["rbt-puz"] = JSON.stringify(puz);
  // brouillon : seulement s'il n'y en a pas déjà un ici
  if (data["rbt-draft"] && !dkDraft() && !dkDirty()) {
    const o = part("rbt-draft"), d = bkDeck(o.d);
    if (d) { if (has(idMap, d.id) && idMap[d.id] !== d.id) { d.name = decks[idMap[d.id]].name; d.id = idMap[d.id]; }
      if (!isObj(o.d) || !o.d.id) d.id = "";
      if (!(d.id && has(decks, d.id) && dkSig(decks[d.id]) === dkSig(d))) out["rbt-draft"] = JSON.stringify({ t: String(o.t || ""), d }); }
  }
  // autres clés (réglages, et ce que de nouvelles fonctions ajouteront) : ajoutées si absentes ; les objets et les listes
  // sont complétés, sans jamais changer une valeur présente ici
  const fill = (mine, got) => { for (const [k, v] of Object.entries(got)) { const key = has(idMap, k) ? idMap[k] : k;
    if (!has(mine, key)) mine[key] = v; else if (isObj(mine[key]) && isObj(v)) fill(mine[key], v); else if (JSON.stringify(mine[key]) !== JSON.stringify(v)) st.kept++; } return mine; };
  for (let [k, v] of Object.entries(data)) {
    if (BK_OWN.includes(k)) continue;
    if (v.startsWith("my:") && has(idMap, v.slice(3))) v = "my:" + idMap[v.slice(3)];
    else if (k === "rbt-dk" && has(idMap, v)) v = idMap[v];
    let j = null; try { j = JSON.parse(v); } catch (e) {}
    const here = store.get(k);
    let next = null;
    if (here === null) next = isObj(j) ? JSON.stringify(fill({}, j)) : v;
    else if (here !== v) {
      let h = null; try { h = JSON.parse(here); } catch (e) {}
      if (isObj(h) && isObj(j)) next = JSON.stringify(fill(h, j));
      else if (Array.isArray(h) && Array.isArray(j)) { const seen = new Set(h.map(x => JSON.stringify(x))); next = JSON.stringify(h.concat(j.filter(x => !seen.has(JSON.stringify(x))))); }
    }
    if (next !== null && next !== here) { out[k] = next; st.other++; }
  }
  return { out, st, decks, newDecks, games, newGames, db };
}
// tout ou rien : si une écriture échoue (stockage plein), les valeurs d'avant sont remises
function bkWrite(out) {
  const before = [];
  try { for (const [k, v] of Object.entries(out)) { before.push([k, localStorage.getItem(k)]); localStorage.setItem(k, v); } return true; }
  catch (e) {
    for (const [k] of before) { try { localStorage.removeItem(k); } catch (x) {} }
    for (const [k, v] of before) if (v !== null) stSet(k, v);
    return false;
  }
}
async function bkOpen(file) {
  let b, p;
  try {
    if (file.size > 40e6) throw new Error("Fichier trop gros pour une sauvegarde. Rien n'est modifié.");
    b = bkParse(await file.text()); p = await bkPlan(b.data);
  } catch (e) { toast(""); openModal(`<h3>Restaurer une sauvegarde</h3><div class="small" id="bkErr">${esc(/Rien n'est modifié\.$/.test(e.message) ? e.message : "Sauvegarde abîmée. Rien n'est modifié.")}</div>`); return; }
  const s = p.st, total = k => Object.keys(jsonObj(b.data[k])).length;
  const lines = [
    `Dans le fichier, decks : ${total("rbt-decks")}, parties : ${total("rbt-games")}, résultats anciens : ${total("rbt-bilan")}.`,
    s.add && `Decks ajoutés : ${s.add}`, s.both && `Decks différents sous un nom déjà pris, gardés tous les deux avec « (sauvegarde) » : ${s.both}`, s.same && `Decks déjà présents : ${s.same}`,
    s.vers && `Versions de deck ajoutées : ${s.vers}`, s.cut && `Versions les plus anciennes non gardées (${DKH_MAX} par deck au plus) : ${s.cut}`,
    s.games && `Parties ajoutées : ${s.games}`, s.sum && `Résultats anciens ajoutés au Bilan : ${s.sum}`, s.puz && `Exercices ajoutés : ${s.puz}`,
    s.prune && `Parties au-delà des ${LOCAL_MAX} plus récentes, gardées comme résultat seul (sans Revoir) : ${s.prune}`,
    s.kept && `Éléments différents ici et dans le fichier, ceux d'ici sont gardés : ${s.kept}`, s.bad && `Entrées illisibles ignorées : ${s.bad}`].filter(Boolean);
  const none = !Object.keys(p.out).length && !(p.db && (p.newDecks.length || p.newGames.length));
  toast("");
  openModal(`<h3>Restaurer une sauvegarde</h3><div class="small" id="bkDate">Sauvegarde du ${esc(fmtDate(b.date))}</div><ul class="bklist" id="bkList">${lines.map(l => `<li>${esc(l)}</li>`).join("")}</ul>
    ${none ? `<div class="small" id="bkNone">Tout est déjà là : rien à ajouter.</div>` : `<div class="small">Rien de ce qui est sur cet appareil n'est écrasé ni effacé.</div><div class="big"><button class="main" id="bkGo">Restaurer</button><button id="bkNo">Annuler</button></div>`}`);
  if (none) return;
  $("bkNo").onclick = () => closeModal();
  $("bkGo").onclick = async () => {
    $("bkGo").disabled = true;
    const q = await bkPlan(b.data);   // recalculé : une partie a pu être enregistrée entre-temps
    closeModal();
    if (!bkWrite(q.out)) { toast("Stockage plein : la sauvegarde n'est pas restaurée, rien n'est modifié."); return; }
    let lost = 0;
    Object.assign(MYDECKS, q.decks);
    if (q.db) for (const [col, ids, src] of [["decks", q.newDecks, q.decks], ["games", q.newGames, q.games]])
      for (const id of ids) { try { await q.db.collection(col).doc(id).set(src[id]); } catch (e) { lost++; } }
    for (const id of q.newDecks) await checkAsync(toEngine(MYDECKS[id]));
    if (!dkDirty()) DK = null;   // l'éditeur relira le deck (ou le brouillon restauré)
    menuRender("save");
    toast(lost ? `Restauration incomplète : ${lost} éléments n'ont pas pu être enregistrés en ligne.` : "Sauvegarde restaurée.");
  };
}
