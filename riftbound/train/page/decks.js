// ------------------------------------------------------------ éditeur de deck
// Un deck : { id, name, legend, champion, main: {nom: qté}, sideboard: {nom: qté}, runes: {domaine: qté}, battlefields: [3] }.
// Le sideboard (règles de tournoi 601.1.c) : 10 cartes au plus, valides pour le Main Deck, 3 exemplaires deck + sideboard.
// Stocké dans la table (collection « decks ») et en copie locale ; seules les cartes modélisées sont jouables.
let DKV = ["img", "stats"].includes(store.get("rbt-dkview")) ? store.get("rbt-dkview") : "list", DKCAT = store.get("rbt-dkcat") !== "0", DKPOP = null;   // vue du deck, catalogue visible, menu ouvert
let MYDECKS = {}, DK = null, DKF = { q: "", dom: [], type: "", set: "", cost: "", sort: "", only: false, mine: true, lim: 120, to: "main" }, DKERR = [];
// Regroupement de la liste du deck (type, énergie, domaine), gardé dans le navigateur ; et état du deck au dernier
// enregistrement / chargement (DKSNAP), pour prévenir avant d'écraser un deck modifié (Nouveau, Ouvrir, Importer).
let DKG = ["e", "dom"].includes(store.get("rbt-dkgroup")) ? store.get("rbt-dkgroup") : "type", DKSNAP = "";
const dkSig = d => d ? JSON.stringify([d.name || "", d.legend, d.champion, d.main, d.sideboard || {}, d.runes, d.battlefields, d.xlegends || []]) : "";
const dkMark = () => { DKSNAP = dkSig(DK); dkDraftDrop(); if (DK && !DK.id) exCopie(null, ""); };   // deck neuf : aucun art choisi par exemplaire
const dkDirty = () => !!DK && dkSig(DK) !== DKSNAP;
const dkLose = () => !dkDirty() || confirm("Ce deck a des modifications non enregistrées. Les abandonner ?");
// Brouillon (clé rbt-draft, 2026-12-21) : les changements non enregistrés survivent à un rechargement. Jamais écrit dans
// les decks enregistrés : seul « Enregistrer » le fait. Il disparaît avec l'enregistrement, l'abandon ou « Jeter ».
const DK_DRAFT = "rbt-draft";
let DKBACK = null, DKOWN = false, DKDRAFTKO = false, DKFAIL = "";   // date du brouillon repris ; brouillon écrit par cette page
function dkDraft() { const o = jsonObj(store.get(DK_DRAFT)); return isObj(o.d) && isObj(o.d.main) && isObj(o.d.runes) && Array.isArray(o.d.battlefields) ? o : null; }
function dkDraftDrop() { DKBACK = null; DKOWN = false; DKDRAFTKO = false; DKFAIL = ""; try { localStorage.removeItem(DK_DRAFT); } catch (e) {} }
function dkDraftSync() {
  if (!DK) return;
  if (dkDirty()) { DKDRAFTKO = !stSet(DK_DRAFT, JSON.stringify({ t: new Date().toISOString(), d: DK })); DKOWN = true; }
  else if (DKOWN) dkDraftDrop();
}
// premier besoin du deck de l'éditeur après un chargement : le brouillon, s'il diffère du deck enregistré
function dkResume() {
  const o = !DK && dkDraft(); if (!o) return;
  const d = o.d, saved = d.id && MYDECKS[d.id];
  if (saved && dkSig(saved) === dkSig(d)) { dkDraftDrop(); return; }
  DK = d; DKSNAP = saved ? dkSig(saved) : ""; DKBACK = o.t || ""; DKOWN = true;
}
function dkNoteHTML() {
  if (DKFAIL) return `<div class="dkdraft ko" id="dkFail">${esc(DKFAIL)}</div>`;
  if (DKDRAFTKO && dkDirty()) return `<div class="dkdraft ko">Stockage plein : ces changements seront perdus si tu fermes la page.</div>`;
  if (DKBACK === null || !dkDirty()) return "";
  return `<div class="dkdraft" id="dkDraftNote"><span>Brouillon repris du ${esc(fmtDate(DKBACK))} : ces changements ne sont pas enregistrés.</span> <button id="dkDrop">Jeter le brouillon</button></div>`;
}
function dkDiscard() {
  if (!confirm("Jeter ce brouillon ? Les changements non enregistrés seront perdus.")) return;
  DK = DK.id && MYDECKS[DK.id] ? JSON.parse(JSON.stringify(MYDECKS[DK.id])) : blankDeck();
  if (!DK.sideboard) DK.sideboard = {};
  dkMark(); dkRender(); toast("Brouillon jeté.");
}
addEventListener("pagehide", () => dkDraftSync());
const RUNES = ["Fury", "Calm", "Mind", "Body", "Chaos", "Order"];
// Une seule fois (les appels simultanés attendent le même chargement) : catalogue, decks, puis vérification de tous les
// decks connus, pour que les rendus (menus, listes) trouvent leur verdict dans le cache CHK.
let CATP = null;
function loadCatalog() {
  if (CAT || !T) return Promise.resolve();
  if (!CATP) CATP = (async () => {
    const cat = await J(T.catalog());
    cat.by = {}; for (const c of cat.cards) cat.by[c.n] = c;
    // listes de référence sans champ « ban » (Akali G2, LeBlanc IQ#5) : même calcul que le moteur, sur le catalogue
    for (const p of cat.presets) if (!p.ban) { const d = p.deck; p.ban = [...new Set([d.legend, d.champion, ...d.main, ...(d.sideboard || []), ...d.battlefields])].filter(n => n && (cat.by[n] || {}).ban).sort(); }
    try { Object.assign(MYDECKS, JSON.parse(store.get("rbt-decks") || "{}")); } catch (e) {}
    const db = await dbh();
    if (db) {
      try { const qs = await db.collection("decks").get(); if (db.compte) for (const id of Object.keys(MYDECKS)) delete MYDECKS[id];   // compte : sa liste fait foi
        qs.docs.forEach(d => { const x = d.data(); if (x && x.id) MYDECKS[x.id] = x; }); } catch (e) {}
    }
    await Promise.all([...cat.presets.map(p => checkAsync(p.deck)), ...Object.values(MYDECKS).map(d => { try { return checkAsync(toEngine(d)); } catch (e) { return null; } })]);
    CAT = cat;
  })().catch(err => { CATP = null; throw err; });
  return CATP;
}
const cnt = o => Object.values(o || {}).reduce((a, b) => a + b, 0);
function toEngine(d) {
  const main = []; for (const [n, q] of Object.entries(d.main)) for (let i = 0; i < q; i++) main.push(n);
  const runes = []; for (const [r, q] of Object.entries(d.runes)) for (let i = 0; i < q; i++) runes.push(r + " Rune");
  const sideboard = []; for (const [n, q] of Object.entries(d.sideboard || {})) for (let i = 0; i < q; i++) sideboard.push(n);
  return { name: d.name, legend: d.legend, champion: d.champion, main, runes, battlefields: d.battlefields, sideboard, extra_legends: [...(d.xlegends || [])] };
}
function fromEngine(x, name) {
  const d = { id: slug(name), name, legend: x.legend, champion: x.champion, main: {}, sideboard: {}, runes: {}, battlefields: [...(x.battlefields || [])].slice(0, 3) };
  for (const n of x.main) d.main[n] = (d.main[n] || 0) + 1;
  for (const n of x.sideboard || []) d.sideboard[n] = (d.sideboard[n] || 0) + 1;
  for (const r of x.runes) { const k = r.replace(" Rune", ""); d.runes[k] = (d.runes[k] || 0) + 1; }
  if ((x.extra_legends || []).length) d.xlegends = [...x.extra_legends];
  return d;
}
const slug = s => (String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "deck").slice(0, 60);
// Vérification d'un deck (train.check) : le moteur répond plus tard (worker), les rendus lisent le cache CHK (clé : le deck
// au format moteur, en JSON). Un deck pas encore vérifié compte comme non jouable ; sa vérification part aussitôt et le
// menu ouvert est redessiné à son retour.
const CHK = new Map();
const blocking = errs => !errs || errs.some(e => !e.startsWith("⚠"));
async function checkAsync(x) {
  const k = JSON.stringify(x);
  if (!CHK.has(k)) { let r; try { r = await J(T.check(k)); } catch (e) { r = ["erreur de vérification : " + errTxt(e)]; } CHK.set(k, r); }
  return CHK.get(k);
}
let CHKLATER = null;
function checkCached(x) {
  const k = JSON.stringify(x);
  if (CHK.has(k)) return CHK.get(k);
  if (T) { const p = checkAsync(x); CHKLATER = Promise.all([CHKLATER, p]).then(() => { CHKLATER = null; if (!$("menu").hidden) menuRender(MENUV); }); }
  return null;
}
const check = d => checkCached(toEngine(d));
const deckOK = d => { try { return !blocking(check(d)); } catch (e) { return false; } };
const presetOK = p => !blocking(checkCached(p.deck));
// La clé est relue à chaque écriture et seuls les decks `ids` y changent (ajoutés, modifiés ou supprimés ici) : un autre
// onglet ouvert garde les siens, et un deck qu'il a supprimé ne revient pas.
function persist(...ids) {
  const all = jsonObj(store.get("rbt-decks"));
  for (const id of ids) if (MYDECKS[id]) all[id] = MYDECKS[id]; else delete all[id];
  return stSet("rbt-decks", JSON.stringify(all));
}
// Changement fait dans un autre onglet : la copie en mémoire suit, deck par deck (les decks en ligne ne bougent pas).
addEventListener("storage", e => {
  if (e.key === "rbt-arts") ARTS = jsonObj(e.newValue);
  if (e.key !== "rbt-decks") return;
  const a = jsonObj(e.oldValue), b = jsonObj(e.newValue);
  for (const id of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (JSON.stringify(a[id]) === JSON.stringify(b[id])) continue;
    if (b[id]) MYDECKS[id] = b[id]; else delete MYDECKS[id];
  }
  if (!$("menu").hidden && MENUV === "mydecks") menuRender(MENUV);
});
// Versions d'un deck (comme Rift Atlas : « saved decks keep their last 30 saved card lists, show added / removed,
// restore ») : chaque « Enregistrer » qui change la liste garde la liste enregistrée, la plus récente d'abord, 30 au plus,
// dans ce navigateur seulement (clé rbt-dkhist : { id du deck: [{ t: date, d: liste }] }).
const DKH_MAX = 30, dkhAll = () => { try { return JSON.parse(store.get("rbt-dkhist") || "{}") || {}; } catch (e) { return {}; } };
const dkhBody = d => ({ legend: d.legend || "", champion: d.champion || "", main: { ...d.main }, sideboard: { ...(d.sideboard || {}) }, runes: { ...d.runes }, battlefields: [...(d.battlefields || [])], xlegends: [...(d.xlegends || [])] });
const dkhSig = b => JSON.stringify([b.legend, b.champion, ...[b.main, b.sideboard, b.runes].map(o => Object.keys(o).filter(k => o[k] > 0).sort().map(k => [k, o[k]])), [...b.battlefields].sort(), [...(b.xlegends || [])].sort()]);
function dkhPush(id, d, oldId) {
  splMove(oldId, id); gpMove(oldId, id);
  const all = dkhAll();
  if (oldId && oldId !== id && all[oldId]) { all[id] = [...all[oldId], ...(all[id] || [])].slice(0, DKH_MAX); delete all[oldId]; }   // deck renommé : son historique le suit
  const h = all[id] || [], b = dkhBody(d);
  if (h.length && dkhSig(h[0].d) === dkhSig(b)) return stSet("rbt-dkhist", JSON.stringify(all));
  all[id] = [{ t: new Date().toISOString(), d: b }, ...h].slice(0, DKH_MAX);
  return stSet("rbt-dkhist", JSON.stringify(all));
}
// cartes ajoutées et retirées entre la version a (ancienne, ou null) et b : [[nom, +n ou -n]], deck principal, sideboard,
// runes et battlefields confondus par zone ; légende et champion à part
function dkhDiff(a, b) {
  const out = [];
  if (!a) return out;
  if (a.legend !== b.legend) out.push(["Légende : " + (b.legend || "aucune"), 0]);
  if (a.champion !== b.champion) out.push(["Champion : " + (b.champion || "aucun"), 0]);
  const bfc = l => { const o = {}; for (const n of l) o[n] = (o[n] || 0) + 1; return o; };
  for (const [za, zb, tag] of [[a.main, b.main, ""], [a.sideboard, b.sideboard, " (sideboard)"], [a.runes, b.runes, " Rune"], [bfc(a.battlefields), bfc(b.battlefields), ""]])
    for (const n of [...new Set([...Object.keys(za), ...Object.keys(zb)])].sort()) { const dlt = (zb[n] || 0) - (za[n] || 0); if (dlt) out.push([n + tag, dlt]); }
  return out;
}
function dkhOpen() {
  const h = (dkhAll()[DK.id] || []);
  const rows = h.map((v, i) => { const df = dkhDiff(h[i + 1] ? h[i + 1].d : null, v.d), n = cnt(v.d.main) + (v.d.champion ? 1 : 0);
    return `<div class="vrow" data-ver="${i}"><div class="grow"><div class="t">${esc(fmtDate(v.t))}${i ? "" : " · version enregistrée actuelle"}</div>
      <div class="vd">${h[i + 1] ? (df.length ? df.map(([nm, dl]) => `<span class="${dl > 0 ? "a" : dl < 0 ? "r" : ""}">${dl > 0 ? "+" + dl + " " : dl < 0 ? "−" + (-dl) + " " : ""}${esc(nm)}</span>`).join(" · ") : "mêmes cartes") : `première version gardée : ${n} cartes, ${cnt(v.d.runes)} runes`}</div></div>
      ${i ? `<button data-vres="${i}">Restaurer</button>` : ""}</div>`; }).join("");
  openModal(`<h3>Versions de « ${esc(DK.name || "Mon deck")} »</h3><div class="dkver" id="dkVer">${rows || `<div class="small">Aucune version gardée pour l'instant : elles s'ajoutent à chaque « Enregistrer » qui change la liste.</div>`}
    <div class="small">Les ${DKH_MAX} dernières listes enregistrées, gardées dans ce navigateur. En vert les cartes ajoutées par rapport à la version d'avant, en rouge les cartes retirées. « Restaurer » remet la liste dans l'éditeur : rien n'est écrasé tant que tu n'as pas enregistré.</div></div>`);
  $("mbox").classList.add("wide");
}
document.addEventListener("click", e => {
  const b = e.target.closest("#dkVer [data-vres]"); if (!b) return;
  const v = (dkhAll()[DK.id] || [])[+b.dataset.vres]; if (!v) return;
  Object.assign(DK, JSON.parse(JSON.stringify(dkhBody(v.d))));
  closeModal(); dkRender(); toast("Version du " + fmtDate(v.t) + " remise dans l'éditeur. Enregistre pour la garder.");
});
// identifiant libre pour ce nom (jamais celui d'un deck existant)
function dkFreeId(name) { let id = slug(name); for (let i = 2; Object.prototype.hasOwnProperty.call(MYDECKS, id); i++) id = slug(name).slice(0, 56) + "-" + i; return id; }
// Nom changé sur un deck enregistré : renommer, ou garder les deux ? (rend "rename", "both" ou null)
function dkAskName(from, to) {
  return new Promise(res => {
    openModal(`<h3>Le nom a changé</h3><div class="small" id="dkAskTxt">${esc(`« ${from} » devient « ${to} ».`)}</div><div class="big"><button class="main" id="dkRen">Renommer le deck</button><button id="dkBoth">Garder les deux</button><button id="dkAskNo">Annuler</button></div>`, false);
    const done = v => { closeModal(); res(v); };
    $("dkRen").onclick = () => done("rename"); $("dkBoth").onclick = () => done("both"); $("dkAskNo").onclick = () => done(null);
  });
}
// Ce qui désigne un deck par son identifiant suit le renommage : « my:<id> » (entraînement, dernier deck joué, duel),
// rbt-dk, et tout objet rbt-* rangé par identifiant de deck.
function dkRefsRename(old, nid) {
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  let keys = []; try { keys = Object.keys(localStorage); } catch (e) {}
  for (const k of keys) {
    if (!k.startsWith("rbt-") || ["rbt-decks", "rbt-dkhist", "rbt-games", "rbt-bilan", "rbt-puz", "rbt-draft"].includes(k)) continue;
    const v = store.get(k);
    if (v === "my:" + old) stSet(k, "my:" + nid);
    else if (k === "rbt-dk" && v === old) stSet(k, nid);
    else if (v && v[0] === "{") { const o = jsonObj(v); if (own(o, old) && !own(o, nid)) { o[nid] = o[old]; delete o[old]; stSet(k, JSON.stringify(o)); } }
  }
}
async function saveDeck() {
  const d = DK; d.name = ($("dkName").value || "").trim() || "Mon deck";
  const old = d.id, prev = old && MYDECKS[old] ? MYDECKS[old] : null;
  const nid = prev && prev.name === d.name ? old : slug(d.name);
  let rename = false;
  if (prev && nid !== old) {
    const c = await dkAskName(prev.name, d.name);
    if (!c) { toast("Rien n'est enregistré."); return false; }
    rename = c === "rename";
  }
  // jamais d'écrasement silencieux : un autre deck porte déjà ce nom (2026-12-10)
  if (nid !== old && MYDECKS[nid] && !confirm(window.I18N ? I18N.t(`Un deck « ${MYDECKS[nid].name} » existe déjà. Le remplacer par celui-ci ?`) : `Un deck « ${MYDECKS[nid].name} » existe déjà. Le remplacer par celui-ci ?`)) { toast("Rien n'est enregistré : change le nom du deck."); return false; }
  const before = { id: d.id, updated: d.updated, aka: d.aka }, keep = [nid, ...(rename ? [old] : [])].map(k => [k, MYDECKS[k]]);
  d.id = nid; d.updated = new Date().toISOString();
  // anciens noms d'un deck renommé : le Bilan et le tableau de bord retrouvent ses parties (gameWith)
  if (prev && (rename || nid === old)) { const aka = [...new Set([...(prev.aka || []), prev.name])].filter(n => n !== d.name).slice(-20); if (aka.length) d.aka = aka; else delete d.aka; }
  else delete d.aka;
  MYDECKS[nid] = JSON.parse(JSON.stringify(d)); if (rename) delete MYDECKS[old];
  const local = persist(nid, ...(rename ? [old] : [])), db = await dbh();
  let remote = false;
  if (db) { try { await db.collection("decks").doc(nid).set(MYDECKS[nid]); remote = true; } catch (e) {} }
  if (!local && !remote) {   // rien n'est écrit nulle part : on remet tout comme avant, et le deck reste « non enregistré »
    for (const [k, v] of keep) if (v) MYDECKS[k] = v; else delete MYDECKS[k];
    d.id = before.id; d.updated = before.updated; if (before.aka) d.aka = before.aka; else delete d.aka;
    DKFAIL = "Stockage plein : le deck n'est pas enregistré. Libère de la place, puis réessaie.";
    dkRender(); toast(DKFAIL); return false;
  }
  dkMark();
  if (nid !== old) exCopie(old || "", nid, rename || !old);   // l'art de chaque exemplaire suit le deck
  const hist = dkhPush(nid, d, rename ? old : null);
  if (rename) { dkRefsRename(old, nid); if (remote) { try { await db.collection("decks").doc(old).delete(); } catch (e) {} } }
  await checkAsync(toEngine(MYDECKS[nid]));
  if (!local) toast("Deck enregistré en ligne, mais pas sur cet appareil (stockage plein).");
  else if (!hist) toast("Deck enregistré sur cet appareil, mais pas sa version (stockage plein).");
  else if (remote) toast("Deck enregistré.");
  else if (db) toast("Deck gardé sur cet appareil seulement.");
  else toast(window.claude && claude.use ? "Deck gardé sur cet appareil (table indisponible)." : "Deck enregistré sur cet appareil.");
  dkRender();
  return true;
}
// Message avec « Annuler », 30 s (suppression d'un deck)
let undoT = 0;
function undoBar(msg, run) {
  let b = $("undoBar");
  if (!b) { b = document.createElement("div"); b.id = "undoBar"; b.className = "undobar"; b.setAttribute("role", "status"); document.body.appendChild(b); }
  clearTimeout(undoT);
  b.innerHTML = `<span>${esc(msg)}</span><button id="undoGo">Annuler</button><button id="undoNo" aria-label="Fermer">✕</button>`;
  b.hidden = false;
  const hide = () => { clearTimeout(undoT); b.hidden = true; };
  $("undoNo").onclick = hide;
  $("undoGo").onclick = async () => { if (await run()) hide(); };
  undoT = setTimeout(hide, 30000);
}
async function deleteDeck() {
  const d = DK; if (!d.id || !MYDECKS[d.id]) return;
  if (!confirm(`Supprimer le deck « ${d.name} » ?`)) return;
  const id = d.id, gone = MYDECKS[id], hist = dkhAll()[id], editing = dkDirty() ? JSON.parse(JSON.stringify(d)) : null;
  delete MYDECKS[id];
  const db = await dbh();
  if (!persist(id) && !db) { MYDECKS[id] = gone; toast("Stockage plein : le deck n'a pas pu être supprimé."); return; }
  { const all = dkhAll(); if (all[id]) { delete all[id]; stSet("rbt-dkhist", JSON.stringify(all)); } }
  if (db) { try { await db.collection("decks").doc(id).delete(); } catch (e) {} }
  DK = blankDeck(); dkMark(); dkRender(); toast("");
  undoBar(`Deck « ${gone.name} » supprimé.`, () => dkUndelete(id, gone, hist, editing));
}
async function dkUndelete(id, gone, hist, editing) {
  const nid = MYDECKS[id] ? dkFreeId(gone.name) : id, deck = { ...gone, id: nid };
  MYDECKS[nid] = deck;
  const local = persist(nid), db = await dbh();
  let remote = false;
  if (db) { try { await db.collection("decks").doc(nid).set(deck); remote = true; } catch (e) {} }
  if (!local && !remote) { delete MYDECKS[nid]; toast("Stockage plein : le deck n'a pas pu être restauré."); return false; }
  if (hist) { const all = dkhAll(); all[nid] = hist; stSet("rbt-dkhist", JSON.stringify(all)); }
  await checkAsync(toEngine(deck));
  // l'éditeur est resté vide : le deck y revient, avec ses changements non enregistrés s'il y en avait
  if (DK && !DK.id && !dkDirty()) { DK = JSON.parse(JSON.stringify(editing ? { ...editing, id: nid } : deck)); if (!DK.sideboard) DK.sideboard = {}; DKSNAP = dkSig(deck); }
  if (!$("deckView").hidden) dkRender(); else if (!$("menu").hidden) menuRender(MENUV);
  toast("Deck restauré, avec ses versions.");
  return true;
}
const blankDeck = () => ({ id: "", name: "", legend: "", champion: "", main: {}, sideboard: {}, runes: {}, battlefields: [] });
const MAINT = c => c && !["Legend", "Battlefield", "Rune"].includes(c.t);   // cartes valides pour le Main Deck (et le sideboard)

async function openDecks() {
  await loadCatalog();
  dkResume();
  if (!DK) { const k = store.get("rbt-dk"); DK = k && MYDECKS[k] ? JSON.parse(JSON.stringify(MYDECKS[k])) : blankDeck(); dkMark(); }
  if (!DK.sideboard) DK.sideboard = {};   // decks enregistrés avant le sideboard
  $("deckView").hidden = false; document.body.classList.add("dkopen"); railRender(); entree($("deckView"), "deck");
  dkRender();
}
function closeDecks(toMenu) { DKPOP = null; $("deckView").hidden = true; document.body.classList.remove("dkopen"); if (DK && DK.id) store.set("rbt-dk", DK.id); if (toMenu === true) showMenu("mydecks"); }

function ident() { const L = CAT.by[DK.legend]; return L ? L.d : []; }
function ltags() { const L = CAT.by[DK.legend]; return L ? L.tg : []; }
function canChamp(c) { return c && c.t === "Unit" && c.s === "Champion" && c.tg.some(t => ltags().includes(t)); }
function copies(n) { return (DK.main[n] || 0) + (DK.champion === n ? 1 : 0) + ((DK.sideboard || {})[n] || 0); }
function sideAdd(n) {
  const c = CAT.by[n]; if (!c) return;
  if (!MAINT(c)) return toast("Le sideboard ne prend que des cartes du deck principal : pas de légende, rune ni battlefield (règle 601.1.c).");
  if (cnt(DK.sideboard) >= 10) return toast("Sideboard plein : 10 cartes au plus (règle 601.1.c.1).");
  if (copies(n) >= 3) return toast("3 exemplaires au plus, sideboard compris (règle 601.1.c.3).");
  DK.sideboard[n] = (DK.sideboard[n] || 0) + 1;
  SFX.play("tick");
  if (!c.m) toast(`${n} n'est pas encore modélisée : tu peux préparer le deck, mais pas encore le jouer.`);
  dkRender();
}
function sideSub(n) { if (DK.sideboard[n]) { DK.sideboard[n]--; if (!DK.sideboard[n]) delete DK.sideboard[n]; } dkRender(); }
// Déplacer un exemplaire du deck principal vers le sideboard, ou l'inverse (le total d'exemplaires ne change pas).
function toSide(n) {
  if (!DK.main[n]) return;
  if (cnt(DK.sideboard) >= 10) return toast("Sideboard plein : 10 cartes au plus (règle 601.1.c.1).");
  DK.main[n]--; if (!DK.main[n]) delete DK.main[n];
  DK.sideboard[n] = (DK.sideboard[n] || 0) + 1; dkRender();
}
function toMain(n) {
  if (!DK.sideboard[n]) return;
  DK.sideboard[n]--; if (!DK.sideboard[n]) delete DK.sideboard[n];
  if (!DK.champion && canChamp(CAT.by[n])) DK.champion = n; else DK.main[n] = (DK.main[n] || 0) + 1;
  dkRender();
}
function addCard(n, fromGrid) {
  const c = CAT.by[n]; if (!c) return;
  if (fromGrid && DKF.to === "side" && MAINT(c)) return sideAdd(n);
  if (c.t === "Legend") {
    DK.legend = n;
    if (!cnt(DK.runes)) { DK.runes = {}; DK.runes[c.d[0]] = 6; DK.runes[c.d[1] || c.d[0]] = (DK.runes[c.d[1] || c.d[0]] || 0) + 6; }
    if (DK.champion && !canChamp(CAT.by[DK.champion])) { DK.main[DK.champion] = (DK.main[DK.champion] || 0) + 1; DK.champion = ""; }
  } else if (c.t === "Battlefield") {
    const i = DK.battlefields.indexOf(n);
    if (i >= 0) DK.battlefields.splice(i, 1); else if (DK.battlefields.length < 3) DK.battlefields.push(n); else return toast("Déjà 3 battlefields : retire-en un d'abord.");
  } else if (c.t === "Rune") {
    const d = c.d[0]; if (cnt(DK.runes) >= 12) return toast("Déjà 12 runes."); DK.runes[d] = (DK.runes[d] || 0) + 1;
  } else {
    if (copies(n) >= 3) return toast("3 exemplaires au plus.");
    if (!DK.champion && canChamp(c)) DK.champion = n; else DK.main[n] = (DK.main[n] || 0) + 1;
  }
  SFX.play("tick");
  if (!c.m) toast(`${n} n'est pas encore modélisée : tu peux préparer le deck, mais pas encore le jouer.`);
  dkRender();
}
function subCard(n) {
  if (DK.main[n]) { DK.main[n]--; if (!DK.main[n]) delete DK.main[n]; }
  else if (DK.champion === n) DK.champion = "";
  SFX.play("untick");
  dkRender();
}
function makeChamp(n) {
  if (!DK.main[n]) return;
  if (DK.champion) DK.main[DK.champion] = (DK.main[DK.champion] || 0) + 1;
  DK.main[n]--; if (!DK.main[n]) delete DK.main[n];
  DK.champion = n; dkRender();
}

