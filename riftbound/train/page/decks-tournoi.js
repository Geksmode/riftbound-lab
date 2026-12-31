// ------------------------------------------------------------ tournoi : cartes bannies, plans de side, Mes decks, fiche
const deckBans = d => CAT ? [...new Set([d.legend, d.champion, ...Object.keys(d.main || {}), ...Object.keys(d.sideboard || {}), ...(d.battlefields || [])])].filter(n => n && (CAT.by[n] || {}).ban).sort() : [];
const deckKeyBans = k => { if (!CAT) return []; if (k.startsWith("my:")) return MYDECKS[k.slice(3)] ? deckBans(MYDECKS[k.slice(3)]) : []; const p = CAT.presets.find(x => x.key === k); return p ? p.ban || [] : []; };
const banTag = l => l && l.length ? `<div class="small banx">⚠ Carte bannie : ${l.map(esc).join(", ")}</div>` : "";

// Plans de sideboard par légende adverse, dans ce navigateur : rbt-sideplans = { id du deck: { légende: { out, in, note,
// sig (liste au moment de l'enregistrement), t } } }. Les échanges sont vérifiés par le moteur (match_swap).
const splAll = () => { try { return JSON.parse(store.get("rbt-sideplans") || "{}") || {}; } catch (e) { return {}; } };
function splWrite(all) { try { localStorage.setItem("rbt-sideplans", JSON.stringify(all)); return true; } catch (e) { return false; } }
const splSig = d => JSON.stringify([d.champion || "", ...[d.main, d.sideboard || {}].map(o => Object.keys(o).filter(k => o[k] > 0).sort().map(k => [k, o[k]]))]);
function splMove(oldId, id) {   // deck renommé : ses plans le suivent (copiés si l'ancien deck existe encore)
  if (!oldId || oldId === id) return;
  const all = splAll(); if (!all[oldId]) return;
  all[id] = { ...JSON.parse(JSON.stringify(all[oldId])), ...(all[id] || {}) };
  if (!MYDECKS[oldId]) delete all[oldId];
  splWrite(all);
}
const splList = o => Object.entries(o || {}).flatMap(([n, q]) => Array(q).fill(n));
const splFits = (pl, d) => Object.entries(pl.out).every(([n, q]) => (d.main[n] || 0) >= q) && Object.entries(pl.in).every(([n, q]) => ((d.sideboard || {})[n] || 0) >= q);
let SPL = null;
function splOpen(lg, id = DK && DK.id, back) {   // back : revenir au plan de jeu d'où on vient
  const d = MYDECKS[id]; if (!d) return;
  const plans = splAll()[d.id] || {};
  lg = lg || Object.keys(plans).sort()[0] || (CAT.legends.find(l => l.n !== d.legend) || CAT.legends[0]).n;
  const cur = plans[lg] || { out: {}, in: {}, note: "" };
  SPL = { id: d.id, lg, out: { ...cur.out }, in: { ...cur.in }, note: cur.note || "", err: null, seq: 0, msg: "", back };
  splRender();
}
function splRender() {
  const d = MYDECKS[SPL.id], plans = splAll()[d.id] || {}, saved = plans[SPL.lg];
  const no = cnt(SPL.out), ni = cnt(SPL.in), stale = saved && saved.sig !== splSig(d);
  const rows = (k, src) => [...new Set([...Object.keys(src), ...Object.keys(SPL[k])])].sort((a, b) => ((+(CAT.by[a] || {}).e || 0) - (+(CAT.by[b] || {}).e || 0)) || a.localeCompare(b)).map(n => { const v = SPL[k][n] || 0, q = src[n] || 0;
    return `<div class="splr${v ? " on" : ""}${v > q ? " bad" : ""}" data-n="${esc(n)}"><span class="nm">${esc(n)} <small>×${q}</small>${(CAT.by[n] || {}).ban ? ` <i class="banx">bannie</i>` : ""}</span><button data-spm="${k}" data-n="${esc(n)}" aria-label="Moins ${esc(n)}"${v ? "" : " disabled"}>−</button><b>${v}</b><button data-spp="${k}" data-n="${esc(n)}" aria-label="Plus ${esc(n)}"${v < q ? "" : " disabled"}>+</button></div>`; }).join("") || `<div class="small">Sideboard vide.</div>`;
  openModal(`<h3>Plans de side de « ${esc(d.name)} »</h3>
    <label class="splsel">Contre <select id="splLg">${CAT.legends.map(l => l.n).sort().map(n => `<option value="${esc(n)}"${n === SPL.lg ? " selected" : ""}>${esc(n)}${plans[n] ? " ●" : ""}${plans[n] && plans[n].sig !== splSig(d) ? " à revoir" : ""}</option>`).join("")}</select></label>
    ${stale ? `<div class="mcard warn" id="splStale">La liste a changé depuis ce plan : à revoir. Vérifie les cartes, puis enregistre-le à nouveau.</div>` : ""}
    ${DK && DK.id === d.id && dkDirty() ? `<div class="small">Le plan porte sur la liste enregistrée : tes modifications non enregistrées ne comptent pas.</div>` : ""}
    <div class="splcols"><div id="splOut"><div class="grp">À sortir <b>${no}</b></div>${rows("out", d.main)}</div><div id="splIn"><div class="grp">À entrer <b>${ni}</b></div>${rows("in", d.sideboard || {})}</div></div>
    <textarea id="splNote" class="dktxt splnote" placeholder="Note : ce qu'il faut garder en tête contre cette légende" maxlength="1000">${esc(SPL.note)}</textarea>
    <div class="mstat" id="splStat"></div>
    <div class="big">${SPL.back ? `<button id="splBack">Retour au plan de jeu</button>` : ""}${saved ? `<button id="splDel">Supprimer ce plan</button>` : ""}<button id="splGuide" hidden>Partir du guide</button><button class="main" id="splSave" disabled>Enregistrer le plan</button></div>`);
  $("mbox").classList.add("wide");
  $("splLg").onchange = e => splOpen(e.target.value, SPL.id, SPL.back);
  if ($("splBack")) $("splBack").onclick = $("mClose").onclick = SPL.back;
  if (SPL.note) $("splNote").style.height = $("splNote").scrollHeight + 4 + "px";   // note entière : marques et conditions du guide se lisent sans défiler
  $("splNote").oninput = e => { SPL.note = e.target.value; $("splGuide").hidden = true; splVerify(); };
  // plan vide, deck Akali : proposer la ligne du guide ; rien n'est enregistré, et un plan existant n'est jamais remplacé
  if (!saved && !no && !ni && !SPL.note && /^Akali,/.test(d.legend)) { const S_ = SPL; gpSideSeed(S_.lg).then(g => {
    if (!g || SPL !== S_ || !$("splGuide") || cnt(S_.out) || cnt(S_.in) || S_.note) return;
    $("splGuide").hidden = false;
    $("splGuide").onclick = () => { Object.assign(S_, g, { msg: "Rempli depuis le guide, pas encore enregistré : lis la note." }); splRender(); };
  }).catch(() => {}); }
  $("mbox").querySelectorAll("[data-spp],[data-spm]").forEach(b => b.onclick = () => {
    const k = b.dataset.spp || b.dataset.spm, n = b.dataset.n;
    SPL[k][n] = (SPL[k][n] || 0) + (b.dataset.spp ? 1 : -1); if (SPL[k][n] <= 0) delete SPL[k][n];
    SPL.msg = ""; const y = $("mbox").scrollTop; splRender(); $("mbox").scrollTop = y;
  });
  if ($("splDel")) $("splDel").onclick = () => { if (!confirm("Supprimer ce plan de side ?")) return; const all = splAll(); delete all[SPL.id][SPL.lg]; if (splWrite(all)) { splOpen(SPL.lg, SPL.id, SPL.back); toast("Plan supprimé."); } else toast("Écriture impossible : rien n'est supprimé.", "flash"); };
  $("splSave").onclick = () => {
    const all = splAll(); (all[SPL.id] = all[SPL.id] || {})[SPL.lg] = { out: SPL.out, in: SPL.in, note: SPL.note.trim(), sig: splSig(d), t: new Date().toISOString() };
    if (!splWrite(all)) return toast("Plan NON enregistré : le stockage du navigateur refuse l'écriture.", "flash");
    SPL.msg = "Plan enregistré."; splRender();
  };
  splVerify();
}
// Contrôle d'un plan : cartes présentes, autant de sorties que d'entrées, puis le deck obtenu vérifié par le moteur.
async function splVerify() {
  const d = MYDECKS[SPL.id], no = cnt(SPL.out), ni = cnt(SPL.in), seq = ++SPL.seq, S_ = SPL;
  const show = (ok, txt) => { if (SPL !== S_ || seq !== S_.seq || !$("splStat")) return; $("splStat").className = "mstat " + (ok ? "ok" : "err"); $("splStat").textContent = [S_.msg, ...[].concat(txt)].filter(Boolean).map(x => I18N.t(x)).join(" "); $("splSave").disabled = !ok || !(no || S_.note.trim()); };
  if (!splFits(SPL, d)) return show(false, "Des cartes du plan ne sont plus dans la liste (en rouge).");
  if (no !== ni) return show(false, `Sortent ${no}, entrent ${ni} : il en faut autant de chaque côté (403.4).`);
  if (!no) return show(true, "Aucun échange : seule la note sera gardée.");
  try {
    const nd = await J(T.match_swap(JSON.stringify(toEngine(d)), JSON.stringify(splList(SPL.out)), JSON.stringify(splList(SPL.in)), null));
    const warn = (await checkAsync(nd)).filter(e => e.startsWith("⚠"));
    show(true, [`${no} échange${no > 1 ? "s" : ""} : deck valide ✓`, ...warn.map(w => "· " + w)]);
  } catch (err) { show(false, String(err.message || err).split("\n").filter(Boolean).slice(-1)[0]); }
}
// Entre deux manches : le plan enregistré contre la légende adverse, s'il porte bien sur le deck de ce match.
function splSb() {
  if (!SB) return null;
  const d = SB.ctx.deck, id = slug(d.name || ""), saved = MYDECKS[id];
  if (!saved || (!DU && !(MATCH && MATCH.mk === "my:" + id))) return null;
  let lg = "";
  try { if (DU) lg = DU.decks[1 - DU.place].legend; else lg = MATCH.opp && MATCH.opp[0] === "{" ? JSON.parse(MATCH.opp).legend : deckLegend(MATCH.ok); } catch (e) {}
  const pl = (splAll()[id] || {})[lg]; if (!pl) return null;
  const base = (!DU && MATCH.orig) || toEngine(saved), tally = x => { const m = {}; for (const n of x) m[n] = (m[n] || 0) + 1; return m; };
  const pool = x => [x.champion, ...x.main, ...(x.sideboard || [])].sort().join("|");
  const b = { champion: base.champion, main: tally(base.main), sideboard: tally(base.sideboard || []) };
  return { lg, pl, base, b, stale: pl.sig !== splSig(b), ok: pool(base) === pool(d) && splFits(pl, b) };
}
function splSbHTML() {
  const x = splSb(); if (!x) return "";
  return `<div class="mcard sbplan" id="sbPlanBox"><div class="t">Mon plan contre ${esc(x.lg)}</div>
    <div class="small">${[...Object.entries(x.pl.out).map(([n, q]) => `<span class="r">−${q} ${esc(n)}</span>`), ...Object.entries(x.pl.in).map(([n, q]) => `<span class="a">+${q} ${esc(n)}</span>`)].join(" · ") || "Aucun échange."}</div>
    ${x.pl.note ? `<div class="splnt" id="sbPlanNote">${esc(x.pl.note)}</div>` : ""}
    ${x.stale || !x.ok ? `<div class="small banx">La liste a changé depuis ce plan : à revoir.</div>` : ""}
    ${cnt(x.pl.out) ? `<div class="acts"><button id="sbPlan"${x.ok ? "" : " disabled"}>Appliquer mon plan</button></div>` : ""}</div>`;
}
// Le plan vise la liste de départ du match : depuis le deck en cours (peut-être déjà modifié), on calcule les échanges.
function splApply() {
  const x = splSb(); if (!x || !x.ok) return;
  const d = SB.ctx.deck, bc = x.base.champion;
  const rm = (l, n) => { const i = l.indexOf(n); if (i >= 0) l.splice(i, 1); return i >= 0; };
  const target = [...x.base.main];
  splList(x.pl.out).forEach(n => rm(target, n)); target.push(...splList(x.pl.in));
  if (d.champion !== bc && (target.includes(bc) || !(d.sideboard || []).includes(bc))) target.push(bc);
  const diff = (a, b) => { const rest = [...b], m = {}; for (const n of a) if (!rm(rest, n)) m[n] = (m[n] || 0) + 1; return m; };
  SB.out = diff(d.main, target); SB.inn = diff(target, d.main); SB.champ = bc; SB.err = "";
  const same = !cnt(SB.out) && !cnt(SB.inn) && bc === d.champion;
  sbRender(); toast(same ? "Ton plan est déjà appliqué : garde le deck." : "Plan appliqué : modifie-le si tu veux, puis valide.");
}

// « Mes decks » : tri, duplication, comparaison, cartes bannies.
function mydecksHTML(back) {
  const by = store.get("rbt-decksort") === "name" ? "name" : "date";
  const ds = Object.values(MYDECKS).sort((a, b) => (by === "date" ? String(b.updated || "").localeCompare(String(a.updated || "")) : 0) || a.name.localeCompare(b.name));
  const carte = d => { const ok = deckOK(d), lg = d.legend && CAT && CAT.by[d.legend];
    return `<article class="dtuile" data-deck="${esc(d.id)}"><button class="dimg" data-edit="${esc(d.id)}" aria-label="Modifier ${esc(d.name)}"><span style="${lg ? artHD(d.legend) : ""}"></span></button>
      <div class="dnom"><div class="grow"><div class="t">${esc(d.name)}</div><div class="small">${esc(d.legend || "sans légende")}</div>${ok ? "" : `<div class="small dko">pas encore jouable · ${cnt(d.main) + (d.champion ? 1 : 0)}/40 cartes</div>`}${banTag(deckBans(d))}</div>
      ${plus(`<button data-play="${esc(d.id)}"${ok ? "" : " disabled"}>Jouer</button><button data-gpdeck="${esc(d.id)}">Plan de jeu</button><button data-dup="${esc(d.id)}">Dupliquer</button><button data-cmp="my:${esc(d.id)}">Comparer avec…</button>`)}</div></article>`; };
  return `<div class="menuin msub large">${back}<div class="ptete"><h2>Mes decks</h2><div class="ptr">${ds.length > 1 ? `<select id="mdSort" aria-label="Trier">${[["date", "Récents d'abord"], ["name", "Par nom"]].map(([v, l]) => `<option value="${v}"${by === v ? " selected" : ""}>${l}</option>`).join("")}</select>` : ""}
      <button class="mitem go" data-m="deck"${dkDraft() ? ` title="Brouillon non enregistré.">Reprendre le brouillon` : ">Créer un deck"}</button>${plus(`<button data-cmp="">Comparer deux listes</button><button data-m="save">Sauvegarde</button>`)}</div></div>
    ${ds.length ? `<div class="dgal">${ds.map(carte).join("")}</div>` : `<p class="vide">Aucun deck pour l'instant. Crée le tien, ou choisis une liste de tournoi.</p><div><button class="plat" data-m="pick">Voir les listes de tournoi</button></div>`}</div>`;
}
async function deckDup(id) {
  const src = MYDECKS[id]; if (!src) return;
  const base = src.name.slice(0, 45);
  let name = base + " (copie)", i = 2;
  while (MYDECKS[slug(name)]) name = `${base} (copie ${i++})`;
  const d = { ...JSON.parse(JSON.stringify(src)), id: slug(name), name, updated: new Date().toISOString() };
  delete d.aka;   // les parties des anciens noms restent à l'original
  MYDECKS[d.id] = d; persist(d.id);
  let kept = false; try { kept = !!JSON.parse(store.get("rbt-decks"))[d.id]; } catch (e) {}
  if (!kept) { delete MYDECKS[d.id]; return toast("Copie non enregistrée : le stockage du navigateur refuse l'écriture.", "flash"); }
  await checkAsync(toEngine(d));
  const db = await dbh(); if (db) { try { await db.collection("decks").doc(d.id).set(d); } catch (e) {} }
  if (MENUV === "mydecks" && !$("menu").hidden) menuRender("mydecks");
  toast("Deck dupliqué.");
}
function cmpBody(k) {
  if (k.startsWith("my:")) return MYDECKS[k.slice(3)] ? dkhBody(MYDECKS[k.slice(3)]) : null;
  const p = CAT.presets.find(x => x.key === k); return p ? dkhBody(fromEngine(p.deck, p.name)) : null;
}
function cmpOpen(a, b) {
  const mine = Object.values(MYDECKS).sort((x, y) => x.name.localeCompare(y.name));
  const lg = k => (cmpBody(k) || {}).legend;
  const pre = CAT.presets;
  if (!a) a = mine.length ? "my:" + mine[0].id : pre[0].key;
  if (!b) b = ((pre.find(p => p.key !== a && p.deck.legend === lg(a) && !(p.ban || []).length) || pre.find(p => p.key !== a && p.deck.legend === lg(a)) || pre.find(p => p.key !== a)) || pre[0]).key;
  const opts = sel => `<optgroup label="Mes decks">${mine.map(d => `<option value="my:${esc(d.id)}"${sel === "my:" + d.id ? " selected" : ""}>${esc(d.name)}</option>`).join("")}</optgroup><optgroup label="Decks de référence">${pre.map(p => `<option value="${esc(p.key)}"${sel === p.key ? " selected" : ""}>${esc(presetLabel(p))}</option>`).join("")}</optgroup>`;
  const A = cmpBody(a), B = cmpBody(b), empty = { legend: "", champion: "", main: {}, sideboard: {}, runes: {}, battlefields: [] };
  const zone = (z, label) => { const only = x => ({ ...empty, [z]: x[z] }), df = dkhDiff(only(A), only(B));
    return `<div class="cmpz" data-zone="${z}"><div class="grp">${label}</div>${df.length ? df.map(([n, q]) => `<div class="${q > 0 ? "a" : "r"}">${q > 0 ? "+" + q : "−" + -q} ${esc(n.replace(/ \(sideboard\)$/, ""))}</div>`).join("") : `<div class="small">Identique.</div>`}</div>`; };
  const head = ["legend", "champion"].filter(k => A[k] !== B[k]).map(k => `<div>${k === "legend" ? "Légende" : "Champion"} : <span class="r">${esc(A[k] || "aucun")}</span> → <span class="a">${esc(B[k] || "aucun")}</span></div>`).join("");
  openModal(`<h3>Comparer deux listes</h3><label class="splsel">De <select id="cmpA">${opts(a)}</select></label>${banTag(deckKeyBans(a))}<label class="splsel">Vers <select id="cmpB">${opts(b)}</select></label>${banTag(deckKeyBans(b))}
    <div class="small">Ce qu'il faut changer pour passer de la première liste à la seconde : en vert les cartes ajoutées, en rouge les cartes retirées.</div>
    <div id="cmpHead">${head}</div><div class="cmpcols">${zone("main", "Deck principal")}${zone("sideboard", "Sideboard")}${zone("runes", "Runes")}${zone("battlefields", "Battlefields")}</div>`);
  $("mbox").classList.add("wide");
  $("cmpA").onchange = e => cmpOpen(e.target.value, b); $("cmpB").onchange = e => cmpOpen(a, e.target.value);
}

// Fiche de deck imprimable (fenêtre d'impression du navigateur). Les coordonnées tapées ne sont enregistrées nulle part.
const FICHE_F = [["name", "Nom du joueur"], ["pid", "Identifiant joueur"], ["event", "Événement"], ["date", "Date"]];
function ficheHTML(vals) {
  const C = n => CAT.by[n] || {}, sum = l => l.reduce((a, x) => a + x[1], 0);
  const sorted = o => Object.entries(o || {}).filter(x => x[1] > 0).sort((a, b) => a[0].localeCompare(b[0]));
  const tab = (title, rows, total) => rows.length ? `<div class="fsec"><h4>${title}<b>${total === undefined ? sum(rows) : total}</b></h4>${rows.map(([n, q]) => `<div class="fline"><span>${q}</span>${esc(n)}</div>`).join("")}</div>` : "";
  const main = sorted(DK.main), of = f => main.filter(([n]) => f(C(n).t));
  const errs = CHK.get(JSON.stringify(toEngine(DK))) || ["Deck pas encore vérifié."], bad = errs.filter(e => !e.startsWith("⚠")), ban = deckBans(DK);
  return `<div class="fiche"><h3>Fiche de deck : ${esc(DK.name || "Mon deck")}</h3>
    <div class="ffields">${FICHE_F.map(([k, l]) => `<div>${l} : <span data-fv="${k}">${esc(vals[k] || "")}</span></div>`).join("")}</div>
    ${bad.length ? `<div class="fwarn">⚠ Deck non valide : ${bad.map(esc).join(" ; ")}</div>` : ""}${ban.length ? `<div class="fwarn">⚠ Cartes bannies en Standard : ${ban.map(esc).join(", ")}</div>` : ""}
    <div class="fcols">
    ${tab("Légende", DK.legend ? [[DK.legend, 1]] : [])}${tab("Champion choisi", DK.champion ? [[DK.champion, 1]] : [])}
    ${tab("Unités", of(t => t === "Unit"))}${tab("Sorts", of(t => t === "Spell"))}${tab("Équipements", of(t => t === "Gear"))}${tab("Autres", of(t => !["Unit", "Spell", "Gear"].includes(t)))}
    ${tab("Battlefields", DK.battlefields.map(n => [n, 1]))}${tab("Runes", sorted(DK.runes).map(([r, q]) => [r + " Rune", q]))}${tab("Sideboard", sorted(DK.sideboard))}
    </div><div class="ftot">Deck principal (champion compris) : ${cnt(DK.main) + (DK.champion ? 1 : 0)} · Runes : ${cnt(DK.runes)} · Battlefields : ${DK.battlefields.length} · Sideboard : ${cnt(DK.sideboard)}</div></div>`;
}
const ficheVals = () => Object.fromEntries(FICHE_F.map(([k]) => [k, $("f_" + k) ? $("f_" + k).value : ""]));
async function ficheOpen() {
  await checkAsync(toEngine(DK));
  openModal(`<h3>Fiche à imprimer</h3><div class="small">Le format exigé par l'organisateur est à vérifier avant le tournoi. Ce que tu tapes ici n'est pas enregistré.</div>
    <div class="fform" id="ficheForm">${FICHE_F.map(([k, l]) => `<label>${l}<input id="f_${k}" autocomplete="off"></label>`).join("")}</div>
    <div id="fichePrev">${ficheHTML({})}</div><div class="big"><button class="main" id="fPrint">Imprimer</button></div>`);
  $("mbox").classList.add("wide");
  $("ficheForm").oninput = () => { $("fichePrev").innerHTML = ficheHTML(ficheVals()); };
  $("fPrint").onclick = () => window.print();
}
function fichePrintOff() { const e = $("printSheet"); if (e) e.remove(); document.body.classList.remove("printing"); }
window.addEventListener("beforeprint", () => {
  fichePrintOff(); if (!$("ficheForm")) return;
  const e = document.createElement("div"); e.id = "printSheet"; e.innerHTML = ficheHTML(ficheVals()); document.body.appendChild(e); document.body.classList.add("printing");
});
window.addEventListener("afterprint", fichePrintOff);

