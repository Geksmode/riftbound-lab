const TRANK = c => c.t === "Legend" ? 0 : c.t === "Unit" ? (c.s === "Champion" ? 1 : 2) : c.t === "Spell" ? 3 : c.t === "Gear" ? 4 : c.t === "Battlefield" ? 5 : 6;
// Recherche et filtres du catalogue (F : q, dom, type, set, cost, only), communs à l'éditeur et à la page Cartes.
function catFilter(F, sort, plus = () => true) {
  const q = sNorm(F.q);
  return CAT.cards.filter(c => {
    if (F.only && !c.m) return false;
    if (F.type === "Champion" ? !(c.t === "Unit" && c.s === "Champion") : F.type && c.t !== F.type) return false;
    if (F.set && c.set !== F.set) return false;
    if (F.cost !== "" && (c.e === "" || c.e === undefined || ["Legend", "Battlefield", "Rune"].includes(c.t) || (F.cost === "7" ? +c.e < 7 : +c.e !== +F.cost))) return false;
    if (F.dom.length && !c.d.some(d => F.dom.includes(d))) return false;
    if (!plus(c)) return false;
    if (q && sRank(c, q) === 9) return false;
    return true;
  }).sort(dkOrder(q, sort));
}
function dkFiltered() {
  const id = ident();
  return catFilter(DKF, DKF.sort, c => {
    if (DKF.mine && DK.legend && !["Legend", "Battlefield"].includes(c.t) && c.d.length && !c.d.every(d => d === "Colorless" || id.includes(d))) return false;   // Neutral (103.2.b.5)
    return !(DKF.mine && DK.legend && c.s === "Signature" && !c.tg.some(t => ltags().includes(t)));
  });
}
// Tris du catalogue (comme Rift Atlas : nom, coût, Might, domaine) ; par défaut : type, puis coût, puis nom.
const DKSORT = (() => {
  const e = c => +c.e || 0, mi = c => c.mi === "" || c.mi === undefined || c.mi === null ? -1 : +c.mi, nm = (a, b) => a.n.localeCompare(b.n);
  return { "": (a, b) => (TRANK(a) - TRANK(b)) || (e(a) - e(b)) || nm(a, b), n: nm, e: (a, b) => (e(a) - e(b)) || nm(a, b),
    mi: (a, b) => (mi(b) - mi(a)) || nm(a, b), d: (a, b) => (a.d.join("/") || "~").localeCompare(b.d.join("/") || "~") || (e(a) - e(b)) || nm(a, b) };
})();
// Avec une recherche : le nom exact d'abord ; avec le tri par défaut, puis les noms qui commencent par elle ou la contiennent.
function dkOrder(q, sort) {
  const by = DKSORT[sort] || DKSORT[""];
  if (!q) return by;
  const r = c => Math.min(sRank(c, q), sort ? 1 : 3);
  return (a, b) => (r(a) - r(b)) || by(a, b);
}
function dkCard(c) {
  const n = copies(c.n) + (DK.legend === c.n ? 1 : 0) + (DK.battlefields.includes(c.n) ? 1 : 0) + (c.t === "Rune" ? DK.runes[c.d[0]] || 0 : 0);
  return `<button class="dkc ${c.m ? "" : "todo"} ${c.ban ? "ban" : ""}" data-add="${esc(c.n)}" data-card="${esc(c.n)}" title="${esc(c.n)}${c.m ? "" : " (pas encore modélisée)"}">
    <span class="dkimg${c.t === "Battlefield" ? " lieu" : ""}" style="${c.t === "Battlefield" ? `background-image:url('${decor(c.n)}')` : art(c.n)}"></span>${c.t === "Battlefield" ? `<span class="dkln">${esc(c.n)}</span>` : ""}${n ? `<b class="dkn">${n}</b>` : ""}${c.m ? "" : `<i class="dktodo">à modéliser</i>`}${c.ban ? `<i class="dkban">bannie</i>` : ""}</button>`;
}
// Exemplaires d'une carte du deck ouvert, dans l'ordre des places : champion choisi, deck principal, sideboard.
const exZones = n => [DK.champion === n ? 1 : 0, DK.main[n] || 0, (DK.sideboard || {})[n] || 0], EXZ = ["champ", "main", "side"];
const somme = l => l.reduce((a, x) => a + x, 0);
const exDk = (n, z, i = 0) => EXZ.includes(z) ? somme(exZones(n).slice(0, EXZ.indexOf(z))) + i + "|" + (DK.id || "") : undefined;
// Joue f (retirer, ajouter, changer de zone) : l'exemplaire qui bouge garde son art et les autres le leur. P : image touchée (dkPop), sinon le dernier.
function exSuit(f, P) {
  const id = DK.id || "", L = artsEx()[id]; if (!L) return f();
  const D = JSON.parse(JSON.stringify(L)), N = Object.keys(D).filter(n => Array.isArray(D[n])), av = N.map(exZones); f();
  N.forEach((n, j) => {
    const a = av[j], b = exZones(n), l = D[n], de = b.findIndex((q, z) => q < a[z]), vers = b.findIndex((q, z) => q > a[z]); let x = null;
    if (de < 0 && vers < 0) return;
    while (l.length < somme(a)) l.push(null);
    if (de >= 0) x = l.splice(somme(a.slice(0, de)) + (P && P.n === n && P.z === EXZ[de] ? P.i : a[de] - 1), 1)[0];
    if (vers >= 0) l.splice(somme(b.slice(0, vers + 1)) - 1, 0, x);
  });
  if (JSON.stringify(D) === JSON.stringify(L)) return;
  stSet("rbt-arts-ex", JSON.stringify({ ...artsEx(), [id]: D })); dkRender();
}
function dkList() {
  // ligne d'un seul exemplaire : son art ; de plusieurs : celui de toutes tes cartes de ce nom (un exemplaire précis se choisit dans la vue Images)
  const row = (n, q, extra = "", z) => { const c = CAT.by[n] || {}, ex = q === 1 ? exDk(n, z) : undefined; return `<div class="dkr ${c.m ? "" : "todo"}" data-card="${esc(n)}"${exAttr(ex)}>${thumb(n, artEx(n, ex))}<span class="q">${q}</span><span class="nm">${esc(n)}${c.m ? "" : " <i>à modéliser</i>"}</span><span class="e">${c.e || ""}${+c.p ? "+" + c.p : ""}</span>${extra}</div>`; };
  const pm = n => `<button data-tside="${esc(n)}" aria-label="Passer ${esc(n)} au sideboard" title="Passer un exemplaire au sideboard">⇄</button><button data-sub="${esc(n)}" aria-label="Retirer ${esc(n)}">−</button><button data-add="${esc(n)}" aria-label="Ajouter ${esc(n)}">+</button>`;
  const sb = DK.sideboard || {}, nsb = cnt(sb);
  // Groupes du deck principal : par type (défaut), par coût en énergie ou par domaine (comme Rift Atlas).
  const groups = {}, gl = { Unit: "Unités", Spell: "Sorts", Gear: "Équipements", Other: "Autres" };
  const gkey = c => DKG === "e" ? (c.e === "" || c.e === undefined ? "?" : +c.e >= 7 ? "7" : String(+c.e)) : DKG === "dom" ? ((c.d || []).join(" / ") || "-") : (gl[c.t] && c.t !== "Other" ? c.t : "Other");
  for (const [n, q] of Object.entries(DK.main)) { const k = gkey(CAT.by[n] || {}); (groups[k] = groups[k] || []).push([n, q]); }
  const gorder = DKG === "e" ? ["0", "1", "2", "3", "4", "5", "6", "7", "?"] : DKG === "dom" ? Object.keys(groups).sort((a, b) => (a === "-") - (b === "-") || (a.includes("/") - b.includes("/")) || a.localeCompare(b)) : ["Unit", "Spell", "Gear", "Other"];
  const gname = k => DKG === "e" ? (k === "?" ? "Sans coût" : "Énergie " + (k === "7" ? "7+" : k)) : DKG === "dom" ? (k === "-" ? "Sans domaine" : k) : gl[k];
  let h = `<div class="dkh">Légende</div>${DK.legend ? row(DK.legend, "", `<button data-unleg="1" aria-label="Retirer la légende">−</button>`) : `<div class="small">Touche une légende dans la liste.</div>`}`;
  h += `<div class="dkh">Champion choisi</div>${DK.champion ? row(DK.champion, 1, `<button data-sub="${esc(DK.champion)}" aria-label="Retirer">−</button>`, "champ") : `<div class="small">${DK.legend ? "Touche une unité Champion de ta légende." : "Choisis d'abord la légende."}</div>`}`;
  h += `<div class="dkh">Deck principal <b>${cnt(DK.main) + (DK.champion ? 1 : 0)}</b>/40</div>`;
  for (const k of gorder) {
    const g = (groups[k] || []).sort((a, b) => ((+CAT.by[a[0]].e || 0) - (+CAT.by[b[0]].e || 0)) || a[0].localeCompare(b[0]));
    if (g.length) h += `<div class="dkg">${gname(k)} (${g.reduce((a, x) => a + x[1], 0)})</div>` + g.map(([n, q]) => row(n, q, (canChamp(CAT.by[n]) ? `<button data-champ="${esc(n)}" title="En faire le champion choisi">★</button>` : "") + pm(n), "main")).join("");
  }
  const sg = Object.entries(sb).sort((a, b) => ((+(CAT.by[a[0]] || {}).e || 0) - (+(CAT.by[b[0]] || {}).e || 0)) || a[0].localeCompare(b[0]));
  h += `<div class="dkh" id="dkSideH">Sideboard <b>${nsb}</b>/10</div>` + (sg.length ? sg.map(([n, q]) => row(n, q, `<button data-tmain="${esc(n)}" aria-label="Passer ${esc(n)} au deck principal" title="Passer un exemplaire au deck principal">⇄</button><button data-ssub="${esc(n)}" aria-label="Retirer ${esc(n)} du sideboard">−</button><button data-sadd="${esc(n)}" aria-label="Ajouter ${esc(n)} au sideboard">+</button>`, "side")).join("")
    : `<div class="small">Vide. Choisis « Ajouter au : Sideboard » au-dessus de la liste, ou touche ⇄ sur une carte du deck.</div>`)
    + `<div class="small dkhelp">Entre les manches d'un BO3 : échanges 1 pour 1 avec le deck (règle 403.4). 10 cartes au plus, 3 exemplaires deck + sideboard (601.1.c).</div>`;
  h += dkRunes();
  h += `<div class="dkh">Battlefields <b>${DK.battlefields.length}</b>/3</div>` + (DK.battlefields.map(n => row(n, "", `<button data-add="${esc(n)}" aria-label="Retirer">−</button>`)).join("") || `<div class="small">Touche 3 battlefields dans la liste.</div>`);
  return h;
}
function dkRunes() {
  return `<div class="dkh">Runes <b>${cnt(DK.runes)}</b>/12</div><div class="dkrunes">${(ident().length ? ident() : RUNES).map(d => `<span class="rn"><i class="rune" style="background:var(--${DOMC[d]})">${GLYPH[d]}</i>${d} <button data-rsub="${d}" aria-label="Retirer une rune ${d}">−</button><b>${DK.runes[d] || 0}</b><button data-radd="${d}" aria-label="Ajouter une rune ${d}">+</button></span>`).join("")}</div>`;
}
// Vue « Images » : chaque exemplaire est une image (comme une decklist étalée), rangées par coût puis type puis nom.
// Toucher une image ouvre un petit menu (dkPop) qui réutilise les mêmes boutons que la liste (data-sub, data-tside…).
function dkVisual() {
  const C = n => CAT.by[n] || {};
  const ord = (a, b) => ((+C(a[0]).e || 0) - (+C(b[0]).e || 0)) || (TRANK(C(a[0])) - TRANK(C(b[0]))) || a[0].localeCompare(b[0]);
  const tile = (n, z, cls = "", i = 0) => { const c = C(n), ex = exDk(n, z, i); return `<button class="dkv ${cls} ${c.m ? "" : "todo"}" data-vz="${z}" data-vn="${esc(n)}" data-card="${esc(n)}"${exAttr(ex)} title="${esc(n)}${c.m ? "" : " (pas encore modélisée)"}" aria-label="${esc(n)}"><span class="dkimg${z === "bf" ? " lieu" : ""}" style="${z === "bf" ? `background-image:url('${decor(n, artEx(n, ex))}')` : art(n, artEx(n, ex))}"></span>${z === "bf" ? `<span class="dkln">${esc(n)}</span>` : ""}${z === "champ" ? `<i class="dkchamp">Champion</i>` : ""}${c.m ? "" : `<i class="dktodo">à modéliser</i>`}</button>`; };
  const many = (o, z) => Object.entries(o).sort(ord).map(([n, q]) => Array.from({ length: q }, (_, i) => tile(n, z, "", i)).join("")).join("");
  let h = `<div class="dkh">Légende</div>${DK.legend ? `<div class="dkvg">${tile(DK.legend, "leg")}</div>` : `<div class="small">Touche une légende dans la liste.</div>`}`;
  h += `<div class="dkh">Deck principal <b>${cnt(DK.main) + (DK.champion ? 1 : 0)}</b>/40</div>`;
  const body = (DK.champion ? tile(DK.champion, "champ", "champ") : "") + many(DK.main, "main");
  h += body ? `<div class="dkvg">${body}</div>` : `<div class="small">${DK.legend ? "Touche une unité Champion de ta légende." : "Choisis d'abord la légende."}</div>`;
  const sb = DK.sideboard || {};
  h += `<div class="dkh" id="dkSideH">Sideboard <b>${cnt(sb)}</b>/10</div>` + (cnt(sb) ? `<div class="dkvg">${many(sb, "side")}</div>`
    : `<div class="small">Vide. Choisis « Ajouter au : Sideboard » au-dessus de la liste, ou touche ⇄ sur une carte du deck.</div>`);
  h += `<div class="dkh">Battlefields <b>${DK.battlefields.length}</b>/3</div>` + (DK.battlefields.length ? `<div class="dkvg">${DK.battlefields.map(n => tile(n, "bf")).join("")}</div>` : `<div class="small">Touche 3 battlefields dans la liste.</div>`);
  return h + dkRunes();
}
// Vue « Stats » (inspirée de l'onglet Stats de RiftAtlas) : énergie et Might moyennes, courbe d'énergie par type, puissance
// demandée par domaine face aux runes, Might des unités. Deck principal = 40 cartes, Chosen Champion compris (103.2).
function dkStats() {
  const L = []; for (const [n, q] of Object.entries(DK.main)) for (let i = 0; i < q; i++) L.push([n, false]);
  if (DK.champion) L.push([DK.champion, true]);
  if (!L.length) return `<div class="small">Ajoute des cartes au deck principal pour voir ses statistiques.</div>`;
  const C = n => CAT.by[n] || {}, num = v => (v === "" || v === undefined || v === null) ? null : +v;
  const kind = c => c.t === "Unit" ? "u" : c.t === "Spell" ? "s" : c.t === "Gear" ? "g" : "o";
  const en = L.map(([n]) => num(C(n).e)).filter(v => v !== null), units = L.filter(([n]) => C(n).t === "Unit");
  const mi = units.map(([n]) => num(C(n).mi)).filter(v => v !== null);
  const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : "–";
  const pw = L.filter(([n]) => +C(n).p > 0);
  const tile = (v, t, id) => `<div class="sttile"${id ? ` id="${id}"` : ""}><b>${v}</b><span>${t}</span></div>`;
  let h = `<div class="sttiles">${tile(L.length, "cartes")}${tile(avg(en), "énergie moyenne", "stAvgE")}${tile(avg(mi), "Might moyenne", "stAvgM")}${tile(pw.length, "cartes à puissance")}</div>`;
  // courbe d'énergie : une colonne par coût, empilée par type, le champion en pointillé
  const maxE = Math.max(7, ...en), cols = [];
  for (let e = 0; e <= maxE; e++) {
    const at = L.filter(([n]) => (num(C(n).e) ?? 0) === e), seg = { u: 0, s: 0, g: 0, o: 0 }; let ch = 0;
    for (const [n, isC] of at) { if (isC) ch++; else seg[kind(C(n))]++; }
    cols.push({ e, n: at.length, seg, ch });
  }
  const top = Math.max(1, ...cols.map(c => c.n));
  h += `<div class="stgrid"><section><div class="dkh">Courbe d'énergie</div><div class="stleg"><i class="u"></i>Unités ${L.filter(([n, c]) => !c && kind(C(n)) === "u").length}<i class="s"></i>Sorts ${L.filter(([n]) => kind(C(n)) === "s").length}<i class="g"></i>Équipements ${L.filter(([n]) => kind(C(n)) === "g").length}<i class="ch"></i>Champion</div>
    <div class="stcurve" id="stCurve">${cols.map(c => `<div class="stcol${c.n ? " pick" : ""}${STSEL && STSEL.w === "e" && STSEL.v === c.e ? " on" : ""}" data-e="${c.e}" data-n="${c.n}"${c.n ? ` role="button" tabindex="0" aria-pressed="${!!(STSEL && STSEL.w === "e" && STSEL.v === c.e)}"` : ""} title="${c.n} carte${c.n > 1 ? "s" : ""} à ${c.e} énergie"><span class="stn">${c.n || ""}</span><div class="stbar" style="height:calc((100% - 34px) * ${c.n / top})">${c.ch ? `<i class="ch" style="flex:${c.ch}"></i>` : ""}${["g", "s", "u", "o"].filter(k => c.seg[k]).map(k => `<i class="${k}" style="flex:${c.seg[k]}"></i>`).join("")}</div><span class="ste">${c.e}</span></div>`).join("")}</div></section>`;
  // puissance demandée par domaine (symboles de coût en puissance) face aux runes du deck
  const doms = ident().length ? ident() : [...new Set(L.flatMap(([n]) => C(n).d || []))].filter(d => RUNES.includes(d));
  const byD = {}, row = k => byD[k] || (byD[k] = { cards: 0, pow: 0 });
  for (const [n] of L) { const c = C(n), ds = (c.d || []).filter(d => RUNES.includes(d)); if (!ds.length) continue;
    const k = ds.length > 1 ? ds.join("/") : ds[0], r = row(k); r.cards++; r.pow += +c.p || 0; }
  const totP = Object.values(byD).reduce((a, r) => a + r.pow, 0), totR = cnt(DK.runes);
  const bar = parts => `<div class="stpbar">${parts.filter(x => x[1] > 0).map(([d, v, t]) => `<span class="${d.includes("/") ? "mix" : ""}" style="flex:${v};${d.includes("/") ? `--a:var(--${DOMC[d.split("/")[0]]});--b:var(--${DOMC[d.split("/")[1]]})` : `background:var(--${DOMC[d]})`}" title="${esc(d)} : ${v}">${Math.round(v / t * 100)} %</span>`).join("") || `<span class="none">aucune</span>`}</div>`;
  const keys = [...doms.filter(d => byD[d] || DK.runes[d]), ...Object.keys(byD).filter(k => k.includes("/"))];
  h += `<section><div class="dkh">Puissance et runes</div><div class="stpow" id="stPow"><span class="lb">Puissance</span>${bar(keys.map(k => [k, (byD[k] || {}).pow || 0, totP]))}
    <span class="lb">Runes</span>${bar(doms.map(d => [d, DK.runes[d] || 0, totR]))}</div>
    <table class="sttab"><thead><tr><th></th><th>Cartes</th><th>Puissance</th><th>Runes</th></tr></thead><tbody>${keys.map(k => `<tr><td>${k.split("/").map(d => `<i class="rune" style="background:var(--${DOMC[d]})">${GLYPH[d]}</i>`).join("")} ${esc(k)}</td><td>${(byD[k] || {}).cards || 0}</td><td>${(byD[k] || {}).pow || 0}</td><td>${k.includes("/") ? "–" : DK.runes[k] || 0}</td></tr>`).join("")}</tbody></table>
    <div class="small">Coût en puissance : ${[1, 2, 3, 4].map(p => [p, pw.filter(([n]) => +C(n).p === p).length]).filter(x => x[1]).map(([p, k]) => `${k} carte${k > 1 ? "s" : ""} à ${p}`).join(" · ") || "aucune carte"}.</div></section>`;
  // Might des unités
  if (mi.length) {
    const lo = Math.min(...mi), hi = Math.max(...mi), mc = []; for (let m = lo; m <= hi; m++) mc.push([m, mi.filter(v => v === m).length]);
    const t2 = Math.max(...mc.map(x => x[1]));
    h += `<section><div class="dkh">Might des unités</div><div class="stcurve mi" id="stMight">${mc.map(([m, k]) => `<div class="stcol${k ? " pick" : ""}${STSEL && STSEL.w === "m" && STSEL.v === m ? " on" : ""}" data-m="${m}" data-n="${k}"${k ? ` role="button" tabindex="0" aria-pressed="${!!(STSEL && STSEL.w === "m" && STSEL.v === m)}"` : ""}><span class="stn">${k || ""}</span><div class="stbar" style="height:calc((100% - 34px) * ${k / t2})"><i class="u" style="flex:1"></i></div><span class="ste">${m}</span></div>`).join("")}</div></section>`;
  }
  h += `</div>`;
  // Colonne touchée (comme Rift Atlas : « select a column to list its cards and the chance to draw one in your opening
  // hand ») : ses cartes, et la chance exacte d'en avoir au moins une (mêmes colonnes que « Tester la main » : htProb).
  if (STSEL) {
    const inSel = n => STSEL.w === "e" ? (num(C(n).e) ?? 0) === STSEL.v : C(n).t === "Unit" && num(C(n).mi) === STSEL.v;
    const names = Object.keys(DK.main).filter(n => DK.main[n] > 0 && inSel(n)).sort((a, b) => a.localeCompare(b));
    const k = names.reduce((a, n) => a + DK.main[n], 0), N = cnt(DK.main), champ = !!DK.champion && inSel(DK.champion);
    const pct = x => (x * 100).toFixed(x > .9995 ? 0 : 1).replace(".", ",") + "\u00a0%";
    h += `<section class="stsel" id="stSel" data-k="${k}" data-n="${N}"><div class="dkh">${STSEL.w === "e" ? `Cartes à ${STSEL.v} énergie` : `Unités de Might ${STSEL.v}`} <button id="stSelX" aria-label="Fermer le détail de la colonne">✕</button></div>
      <div class="stsell">${names.map(n => `<div class="dkrow" data-card="${esc(n)}" tabindex="0">${thumb(n)}<span class="nm">${esc(n)}</span><b>×${DK.main[n]}</b></div>`).join("")}${champ ? `<div class="dkrow" data-card="${esc(DK.champion)}" tabindex="0">${thumb(DK.champion)}<span class="nm">${esc(DK.champion)}</span><b>champion</b></div>` : ""}</div>
      ${k && N >= 4 ? `<table class="sttab httab" id="stSelTab"><thead><tr><th></th><th>Ex.</th><th>Main de départ</th><th>Avec mulligan de 2</th><th>À ton tour 2</th><th>À ton tour 4</th></tr></thead><tbody><tr class="grp"><td>Au moins une de ces cartes</td><td>${k}</td>${HT_SEEN.map(x => `<td>${pct(htProb(k, x, N))}</td>`).join("")}</tr></tbody></table>
      <div class="small">Calcul exact sur les ${N} cartes du deck${champ ? " ; le champion choisi commence dans sa zone, il n'est pas compté" : ""}. Mêmes colonnes que « Tester la main » (4, 6, 8 et 10 cartes vues).</div>` : ""}</section>`;
  }
  return h;
}
let STSEL = null;   // colonne choisie dans la vue Stats : { w: "e" (énergie) ou "m" (Might), v: valeur }
document.addEventListener("click", e => {
  if (e.target.closest("#stSelX")) { STSEL = null; dkRender(); return; }
  const c = e.target.closest("#stCurve .stcol.pick, #stMight .stcol.pick"); if (!c) return;
  const w = c.dataset.e !== undefined ? "e" : "m", v = +(w === "e" ? c.dataset.e : c.dataset.m);
  STSEL = STSEL && STSEL.w === w && STSEL.v === v ? null : { w, v }; dkRender();
  const s = $("stSel"); if (s) s.scrollIntoView({ block: "nearest" });
});
document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches(".stcol.pick")) { e.preventDefault(); e.target.click(); } });
function dkTiles(p) { return [...$("deckView").querySelectorAll(".dkv")].filter(x => x.dataset.vz === p.z && x.dataset.vn === p.n); }
function closeDkPop() { DKPOP = null; const P = $("dkPop"); if (P) P.hidden = true; document.querySelectorAll("#deckView .dkv.on").forEach(x => x.classList.remove("on")); }
function dkPop() {
  const P = $("dkPop"); if (!P) return;
  document.querySelectorAll("#deckView .dkv.on").forEach(x => x.classList.remove("on"));
  const L = DKPOP ? dkTiles(DKPOP) : []; if (!L.length) { DKPOP = null; P.hidden = true; return; }
  const el = L[Math.min(DKPOP.i, L.length - 1)], n = DKPOP.n, a = esc(n), c = CAT.by[n] || {};
  el.classList.add("on");
  const b = (attr, txt) => `<button ${attr}="${a}">${txt}</button>`;
  const z = DKPOP.z, acts = z === "leg" ? [`<button data-unleg="1">− Retirer la légende</button>`]
    : z === "bf" ? [b("data-add", "− Retirer")]
    : z === "side" ? [b("data-ssub", "− Retirer du sideboard"), b("data-sadd", "+ Ajouter au sideboard"), b("data-tmain", "⇄ Passer au deck principal")]
    : [b("data-sub", "− Retirer"), b("data-add", "+ Ajouter"), ...(z === "main" ? [b("data-tside", "⇄ Passer au sideboard")] : []), ...(z === "main" && canChamp(c) ? [b("data-champ", "★ En faire le champion choisi")] : [])];
  P.innerHTML = `<div class="t">${a}</div>${acts.join("")}<button data-pzoom="1">Voir la carte</button>${(ALT[n] || []).length ? `<button data-part="1">Changer l'illustration</button>` : ""}<button data-pclose="1">Fermer</button>`;
  P.hidden = false;
  const r = el.getBoundingClientRect(), w = P.offsetWidth, hh = P.offsetHeight;
  let x = r.left + r.width / 2 - w / 2; x = Math.max(8, Math.min(innerWidth - w - 8, x));
  let y = r.bottom + 6; if (y + hh > innerHeight - 8) y = r.top - hh - 6; if (y < 8) y = Math.max(8, innerHeight - hh - 8);
  P.style.left = x + "px"; P.style.top = y + "px";
}
// Verdict du moteur arrivé après le rendu (worker) : on ne met à jour que l'état, les erreurs et « Jouer ce deck », sans
// redessiner l'éditeur (un toucher en cours sur un bouton remplacé serait perdu).
function dkVerdict() {
  const x = toEngine(DK), e = CHK.get(JSON.stringify(x)); if (!e) return;
  DKERR = e;
  const ok = !blocking(e), V_ = $("deckView"), st = V_.querySelector(".dkst"), ul = V_.querySelector(".dkerr"), pl = $("dkPlay");
  if (st) { st.className = "dkst " + (ok ? "ok" : "ko"); st.textContent = ok ? "Deck jouable ✓" : "Pas encore jouable"; }
  if (ul) { ul.innerHTML = e.map(t => `<li>${esc(t)}</li>`).join(""); ul.hidden = !e.length; }
  if (pl) pl.disabled = !ok;
  const sh = $("dkSheet"); if (sh) { sh.className = "dksheet " + (ok ? "ok" : "ko"); sh.innerHTML = dkSheetHTML(ok); }
}
// Téléphone : filtres repliés (bouton avec le nombre de filtres actifs) et liste du deck réduite à un bandeau.
let DKFOPEN = false, DKSHEET = false;
const dkNFilters = () => [DKF.type, DKF.set, DKF.cost !== "", DKF.only, !DKF.mine].filter(Boolean).length + DKF.dom.length;
const dkSheetHTML = ok => `<span>Mon deck · ${cnt(DK.main) + (DK.champion ? 1 : 0)}/40${dkDirty() ? " ●" : ""}</span><span>${ok ? "jouable ✓" : "pas encore jouable"} ${DKSHEET ? "▾" : "▴"}</span>`;
function dkRender() {
  const V_ = $("deckView");
  if (V_.hidden) return;
  dkDraftSync();
  Z.hidden = true;
  const sc = V_.querySelector(".dkcat"), st0 = sc ? sc.scrollTop : 0, sd = V_.querySelector(".dkdeck"), st1 = sd ? sd.scrollTop : 0;
  { const x = toEngine(DK), e = checkCached(x);   // pas encore vérifié : on garde l'ancien verdict et on redessine au retour
    if (e) DKERR = e; else checkAsync(x).then(() => { if (!$("deckView").hidden && JSON.stringify(toEngine(DK)) === JSON.stringify(x)) dkVerdict(); }); }
  const sets = [...new Set(CAT.cards.map(c => c.set))].sort();
  const res = dkFiltered(), shown = res.slice(0, DKF.lim);
  const nm = Object.values(MYDECKS).sort((a, b) => a.name.localeCompare(b.name));
  const ok = !DKERR.some(e => !e.startsWith("⚠"));
  V_.innerHTML = `<div class="dkbar"><button id="dkMenu" aria-label="Retour à Mes decks">←<span> Decks</span></button><h2>Éditeur de deck</h2>
      <select id="dkLoad" aria-label="Ouvrir un deck"><option value="">Ouvrir…</option><optgroup label="Mes decks">${nm.map(d => `<option value="my:${esc(d.id)}">${esc(d.name)}</option>`).join("")}</optgroup><optgroup label="Copier un deck de référence">${CAT.presets.map(p => `<option value="${esc(p.key)}">${esc(p.name)}${p.ban && p.ban.length ? " ⚠ " + I18N.t("carte bannie") : ""}</option>`).join("")}</optgroup></select>
      <button id="dkNew">Nouveau</button>${plus(`<button id="dkImp">Importer</button><button id="dkExp">Exporter</button><button id="dkShare">Partager</button>`)}</div>
    <div class="dkbody">
      <section class="dkcat">
        <div class="dkf${DKFOPEN ? " open" : ""}">
          <input id="dkQ" type="search" placeholder="Chercher (nom, texte, tag, mot-clé)" value="${esc(DKF.q)}">
          <button class="dkft" id="dkFT" aria-expanded="${DKFOPEN}">Filtres${dkNFilters() ? ` <b>${dkNFilters()}</b>` : ""}</button>
          <select id="dkType"><option value="">Tous les types</option>${[["Legend", "Légendes"], ["Champion", "Champions"], ["Unit", "Unités"], ["Spell", "Sorts"], ["Gear", "Équipements"], ["Battlefield", "Battlefields"], ["Rune", "Runes"]].map(([v, l]) => `<option value="${v}"${DKF.type === v ? " selected" : ""}>${l}</option>`).join("")}</select>
          <select id="dkSet"><option value="">Toutes les extensions</option>${sets.map(x => `<option${DKF.set === x ? " selected" : ""}>${x}</option>`).join("")}</select>
          <select id="dkCost" aria-label="Coût en énergie"><option value="">Tous les coûts</option>${["0", "1", "2", "3", "4", "5", "6", "7"].map(v => `<option value="${v}"${DKF.cost === v ? " selected" : ""}>Coût ${v === "7" ? "7+" : v}</option>`).join("")}</select>
          <select id="dkSort" aria-label="Trier les cartes">${[["", "Tri : type"], ["n", "Tri : nom"], ["e", "Tri : coût"], ["mi", "Tri : Might"], ["d", "Tri : domaine"]].map(([v, l]) => `<option value="${v}"${DKF.sort === v ? " selected" : ""}>${l}</option>`).join("")}</select>
          <div class="dkdom">${RUNES.map(d => `<button class="dd ${DKF.dom.includes(d) ? "on" : ""}" data-dom="${d}" aria-pressed="${DKF.dom.includes(d)}" style="--c:var(--${DOMC[d]})">${d}</button>`).join("")}</div>
          <label class="ck"><input type="checkbox" id="dkMine"${DKF.mine ? " checked" : ""}> Domaines de ma légende</label>
          <label class="ck"><input type="checkbox" id="dkOnly"${DKF.only ? " checked" : ""}> Jouables seulement</label>
        </div>
        <div class="dkto" role="group" aria-label="Ajouter au"><span>Ajouter au :</span><button id="dkToMain" aria-pressed="${DKF.to !== "side"}">Deck</button><button id="dkToSide" aria-pressed="${DKF.to === "side"}">Sideboard <b>${cnt(DK.sideboard || {})}</b>/10</button></div>
        <div class="small">${res.length} carte${res.length > 1 ? "s" : ""}. Touche une carte pour l'ajouter ${DKF.to === "side" ? "au <b>sideboard</b> (légendes, runes et battlefields vont toujours au deck)" : "au deck"} ; les cartes grisées ne sont pas encore modélisées.</div>
        <div class="dkgrid">${shown.map(dkCard).join("")}</div>
        ${res.length > shown.length ? `<button id="dkMore">Afficher ${Math.min(120, res.length - shown.length)} de plus</button>` : ""}
      </section>
      <aside class="dkdeck${DKSHEET ? " open" : ""}">
        <button class="dksheet ${ok ? "ok" : "ko"}" id="dkSheet" aria-expanded="${DKSHEET}">${dkSheetHTML(ok)}</button>
        <input id="dkName" placeholder="Nom du deck" value="${esc(DK.name)}">
        <div class="dkst ${ok ? "ok" : "ko"}">${ok ? "Deck jouable ✓" : "Pas encore jouable"}</div>
        <ul class="dkerr"${DKERR.length ? "" : " hidden"}>${DKERR.map(e => `<li>${esc(e)}</li>`).join("")}</ul>
        ${dkNoteHTML()}${dkNeekoHTML()}
        <div class="dkact"><button class="main" id="dkSave">Enregistrer</button><button id="dkPlay"${ok ? "" : " disabled"}>Jouer ce deck</button>${plus(`<button id="dkHand">Tester la main</button><button id="dkPrint">Fiche à imprimer</button>${DK.id && MYDECKS[DK.id] ? `<button id="dkPlanJ">Plan de jeu</button><button id="dkSide">Plans de side</button><button id="dkVers">Versions</button>` : ""}${DK.id && MYDECKS[DK.id] ? `<button id="dkDel">Supprimer</button>` : ""}`)}<span class="dkunsaved" id="dkUns"${dkDirty() ? "" : " hidden"}>● non enregistré</span></div>
        <div class="dkvw" role="group" aria-label="Affichage du deck"><button id="dkVList" aria-pressed="${DKV === "list"}">Liste</button><button id="dkVImg" aria-pressed="${DKV === "img"}">Images</button><button id="dkVStat" aria-pressed="${DKV === "stats"}">Stats</button>${DKV === "img" ? `<button id="dkCatT" aria-pressed="${!DKCAT}">${DKCAT ? "Masquer le catalogue" : "Afficher le catalogue"}</button>` : ""}${DKV === "list" ? `<select id="dkGrp" aria-label="Grouper le deck">${[["type", "Groupes : type"], ["e", "Groupes : énergie"], ["dom", "Groupes : domaine"]].map(([v, l]) => `<option value="${v}"${DKG === v ? " selected" : ""}>${l}</option>`).join("")}</select>` : ""}</div>
        <div class="dklist">${DKV === "img" ? dkVisual() : DKV === "stats" ? dkStats() : dkList()}</div>
      </aside>
    </div><div class="dkpop" id="dkPop" hidden role="menu"></div>`;
  V_.classList.toggle("dkimgmode", DKV === "img"); V_.classList.toggle("dkstatmode", DKV === "stats"); V_.classList.toggle("dknocat", DKV === "img" && !DKCAT);
  V_.querySelector(".dkcat").scrollTop = st0; V_.querySelector(".dkdeck").scrollTop = st1;
  V_.querySelector(".dkcat").addEventListener("scroll", () => { Z.hidden = true; }, { passive: true });
  // le menu d'une image se ferme quand l'utilisateur fait défiler (molette, doigt), pas quand le redessin replace le défilement
  for (const ty of ["wheel", "touchmove"]) V_.querySelector(".dkdeck").addEventListener(ty, () => { if (DKPOP) { Z.hidden = true; closeDkPop(); } }, { passive: true });
  if (DKPOP) dkPop();
  $("dkHand").onclick = () => htOpen();
  $("dkFT").onclick = () => { DKFOPEN = !DKFOPEN; dkRender(); };
  $("dkSheet").onclick = () => { DKSHEET = !DKSHEET; DKPOP = null; dkRender(); };
  for (const el of V_.querySelectorAll("[data-xleg]")) el.onchange = e => { const i = +el.dataset.xleg, x = [...(DK.xlegends || ["", "", ""])]; while (x.length < 3) x.push(""); x[i] = e.target.value; DK.xlegends = x; dkRender(); };
  if ($("dkVers")) $("dkVers").onclick = () => dkhOpen();
  $("dkVList").onclick = () => { DKV = "list"; store.set("rbt-dkview", DKV); DKPOP = null; dkRender(); };
  $("dkVImg").onclick = () => { DKV = "img"; store.set("rbt-dkview", DKV); dkRender(); };
  $("dkVStat").onclick = () => { DKV = "stats"; store.set("rbt-dkview", DKV); DKPOP = null; dkRender(); };
  if ($("dkCatT")) $("dkCatT").onclick = () => { DKCAT = !DKCAT; store.set("rbt-dkcat", DKCAT ? "1" : "0"); dkRender(); };
  const q = $("dkQ"); q.oninput = () => { DKF.q = q.value; DKF.lim = 120; const pos = q.selectionStart; dkRender(); const q2 = $("dkQ"); q2.focus(); q2.setSelectionRange(pos, pos); };
  $("dkType").onchange = e => { DKF.type = e.target.value; DKF.lim = 120; dkRender(); };
  $("dkSet").onchange = e => { DKF.set = e.target.value; DKF.lim = 120; dkRender(); };
  $("dkCost").onchange = e => { DKF.cost = e.target.value; DKF.lim = 120; dkRender(); };
  $("dkSort").onchange = e => { DKF.sort = e.target.value; DKF.lim = 120; dkRender(); };
  if ($("dkGrp")) $("dkGrp").onchange = e => { DKG = e.target.value; store.set("rbt-dkgroup", DKG); dkRender(); };
  $("dkMine").onchange = e => { DKF.mine = e.target.checked; dkRender(); };
  $("dkOnly").onchange = e => { DKF.only = e.target.checked; dkRender(); };
  if ($("dkDrop")) $("dkDrop").onclick = dkDiscard;
  $("dkName").oninput = e => { DK.name = e.target.value; dkDraftSync(); const u = $("dkUns"); if (u) u.hidden = !dkDirty(); };
  $("dkToMain").onclick = () => { DKF.to = "main"; dkRender(); };
  $("dkToSide").onclick = () => { DKF.to = "side"; dkRender(); };
  if ($("dkMore")) $("dkMore").onclick = () => { DKF.lim += 120; dkRender(); };
  $("dkMenu").onclick = () => closeDecks(true);
  $("dkNew").onclick = () => { if (!dkLose()) return; DK = blankDeck(); dkMark(); dkRender(); };
  $("dkSave").onclick = saveDeck;
  if ($("dkDel")) $("dkDel").onclick = deleteDeck;
  $("dkPlay").onclick = async () => { if (!(await saveDeck())) return; store.set("rbt-mine", "my:" + DK.id); closeDecks(); setupForm(); };
  $("dkLoad").onchange = e => {
    const v = e.target.value; if (!v) return;
    if (!dkLose()) { e.target.value = ""; return; }
    if (v.startsWith("my:")) { DK = JSON.parse(JSON.stringify(MYDECKS[v.slice(3)])); if (!DK.sideboard) DK.sideboard = {}; }
    else { const p = CAT.presets.find(x => x.key === v); DK = fromEngine(p.deck, p.name + " (copie)"); DK.id = ""; }
    dkMark(); dkRender();
  };
  $("dkExp").onclick = () => {
    const txt = exportText(DK);
    openModal(`<h3>Exporter « ${esc(DK.name || "deck")} »</h3><textarea id="dkTxt" class="dktxt" readonly>${esc(txt)}</textarea><div class="big"><button class="main" id="dkCopy">Copier</button></div>`);
    $("dkCopy").onclick = () => { const t = $("dkTxt"); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => toast("Copié."), () => { document.execCommand && document.execCommand("copy"); toast("Copié."); }); };
  };
  $("dkShare").onclick = () => shareOpen(`Partager « ${DK.name || "deck"} »`, "deck", deckLinkObj(DK));
  $("dkImp").onclick = () => { if (dkLose()) impOpen(); };
  if ($("dkPlanJ")) $("dkPlanJ").onclick = () => plansOpen("my:" + DK.id);
  if ($("dkSide")) $("dkSide").onclick = () => splOpen();
  $("dkPrint").onclick = () => ficheOpen();
}
// Neeko, Blending In (règle 103.1) : « If Neeko is in your deck, choose 3 different legends in addition to your
// starting legend. » Le choix se fait à la construction du deck : 3 menus, sans la légende de départ ni de doublon.
const NEEKO = "Neeko, Blending In";
const hasNeeko = d => !!((d.main || {})[NEEKO] || (d.sideboard || {})[NEEKO] || d.champion === NEEKO);
function dkNeekoHTML() {
  if (!hasNeeko(DK)) return "";
  const x = [...(DK.xlegends || [])]; while (x.length < 3) x.push("");
  const legs = CAT.cards.filter(c => c.t === "Legend").map(c => c.n).sort();
  const sel = i => `<select data-xleg="${i}" aria-label="Légende ${i + 1} de Neeko"><option value="">Légende ${i + 1}…</option>${legs.filter(n => n !== DK.legend && (n === x[i] || !x.includes(n))).map(n => `<option${n === x[i] ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
  return `<div class="dkneeko"><b>Neeko : 3 légendes en plus</b><div class="small">Choisies à la construction du deck (règle 103.1). Quand tu joues Neeko, tu en ajoutes une à ta Legend Zone tant qu'elle reste en jeu.</div>${[0, 1, 2].map(sel).join("")}</div>`;
}
function exportText(d) {
  const L = [];
  if (d.legend) L.push("Légende :", "1 " + d.legend);
  if ((d.xlegends || []).filter(Boolean).length) { L.push("Légendes de Neeko :"); for (const n of d.xlegends.filter(Boolean)) L.push("1 " + n); }
  L.push("Champion :"); if (d.champion) L.push("1 " + d.champion);   // en-tête même vide : à l'import, rien n'est deviné
  L.push("Deck principal :"); for (const [n, q] of Object.entries(d.main).sort()) L.push(q + " " + n);
  L.push("Battlefields :"); for (const b of d.battlefields) L.push("1 " + b);
  if (cnt(d.sideboard)) { L.push("Sideboard :"); for (const [n, q] of Object.entries(d.sideboard).sort()) L.push(q + " " + n); }
  L.push("Runes :"); for (const [r, q] of Object.entries(d.runes)) if (q) L.push(q + " " + r + " Rune");
  return L.join("\n");
}
// Import tolérant : apostrophes, tirets, accents, code d'extension « (OGN-001) », « SB: », en-têtes avec nombre, « 3x »,
// « x3 ». Un nom inconnu ou ambigu est signalé (miss : { line, why }), jamais deviné. n = nombre de cartes reconnues.
const IMP_HEAD = [["legend", /^(l[ée]gendes?|legends?)$/i], ["champ", /^(chosen champion|champion( choisi)?)$/i], ["neeko", /^(l[ée]gendes? de neeko|neeko legends?)$/i],
  ["side", /^(side\s*-?\s*board|side\s*deck|side|sb|r[ée]serve)$/i], ["bf", /^battlefields?$/i], ["runes", /^(runes?( deck)?)$/i],
  ["", /^(main(\s*deck)?|deck( principal)?|units?|unit[ée]s|spells?|sorts|gears?|[ée]quipements?|cards|cartes|others?|autres)$/i]];
const impHead = t => IMP_HEAD.find(h => h[1].test(t));
function importText(txt) {
  const by = {}; for (const c of CAT.cards) (by[sNorm(c.n)] = by[sNorm(c.n)] || []).push(c);
  const d = blankDeck(); d.name = "Deck importé"; const miss = [], champs = [];
  let sec = "", sawChamp = false, total = 0;
  for (const raw of txt.split(/\r?\n/)) {
    let line = raw.trim().replace(/^[-•*]\s+/, ""); if (!line || /^(#|\/\/)/.test(line)) continue;
    let here = null;
    const head = line.replace(/\s*[([]\s*\d+\s*(cards?|cartes?)?\s*[)\]]/i, "").replace(/\s*:\s*$/, "").trim(), H = impHead(head);
    if (H) { sec = H[0]; if (sec === "champ") sawChamp = true; continue; }
    const inl = /^([^:\d][^:]*?)\s*(?:\(\d+\))?\s*:\s*(.+)$/.exec(line);
    if (inl && impHead(inl[1])) { here = impHead(inl[1])[0]; if (here === "champ") sawChamp = true; line = inl[2]; }
    else if (/:$/.test(line)) { sec = ""; continue; }
    const s = here === null ? sec : here;
    let q = 1, n = line, m;
    n = n.replace(/\s*[([]\s*[A-Z]{2,5}\s*[-·#•]?\s*\d{1,4}[a-z*]?(\s*\/\s*\d+)?\s*[)\]](\s*#?\d+[a-z]?)?/i, "").replace(/\s+[A-Z]{3}-\d{2,4}[a-z]?$/, "").trim();
    if ((m = /^(\d+)\s*[x×]?\s+(.+)$/i.exec(n)) || (m = /^[x×]\s*(\d+)\s+(.+)$/i.exec(n))) { q = +m[1]; n = m[2]; }
    else if ((m = /^(.+?)\s+(?:[x×]\s*(\d+)|(\d+)\s*[x×])$/i.exec(n))) { n = m[1]; q = +(m[2] || m[3]); }
    const key = sNorm(n);
    const hit = by[key] || by[key + " rune"] || [];
    if (hit.length !== 1) {
      const near = hit.length ? hit : key ? CAT.cards.filter(c => sNorm(c.n).startsWith(key + " ")) : [];
      miss.push({ line: raw.trim(), why: near.length ? "ambigu : " + near.slice(0, 4).map(c => c.n).join(" / ") : "carte inconnue" }); continue;
    }
    if (!q || q > 40) { miss.push({ line: raw.trim(), why: "quantité impossible" }); continue; }
    const c = hit[0]; total += q;
    // la première légende est celle de départ ; les suivantes (ou la section « Légendes de Neeko ») : règle 103.1
    if (c.t === "Legend") { if (s === "neeko" || d.legend) { d.xlegends = [...(d.xlegends || []), c.n]; } else d.legend = c.n; }
    else if (c.t === "Battlefield") { if (!d.battlefields.includes(c.n) && d.battlefields.length < 3) d.battlefields.push(c.n); else { total -= q; miss.push({ line: raw.trim(), why: "battlefield en trop ou en double" }); } }
    else if (c.t === "Rune") d.runes[c.d[0]] = (d.runes[c.d[0]] || 0) + q;
    else if (s === "side") d.sideboard[c.n] = (d.sideboard[c.n] || 0) + q;
    else if (s === "champ" && !d.champion) { d.champion = c.n; if (q > 1) d.main[c.n] = (d.main[c.n] || 0) + q - 1; }
    else { d.main[c.n] = (d.main[c.n] || 0) + q; if (c.s === "Champion") champs.push(c.n); }
  }
  // sans section « Champion » : seulement s'il n'y a qu'un champion possible dans le deck principal
  if (!d.champion && d.legend && !sawChamp) {
    const lt = (CAT.by[d.legend] || {}).tg || [];
    const cs = [...new Set(champs.filter(n => CAT.by[n].tg.some(t => lt.includes(t))))];
    if (cs.length === 1) { d.champion = cs[0]; d.main[cs[0]]--; if (!d.main[cs[0]]) delete d.main[cs[0]]; }
  }
  return { deck: d, miss, n: total };
}
// Nouvelle liste d'un deck enregistré : même nom, mêmes plans de side ; « Enregistrer » range l'ancienne dans « Versions ».
function dkMaj(x, d) {
  DK = JSON.parse(JSON.stringify(d)); if (!DK.sideboard) DK.sideboard = {}; dkMark();
  DK = { ...x, id: d.id, name: d.name }; dkDraftSync(); dkRender();
  toast("Nouvelle liste chargée : touche « Enregistrer » pour mettre le deck à jour.");
}
// Aperçu avant de remplacer le deck de l'éditeur ; rien n'est remplacé si aucune carte n'est reconnue.
function impOpen(text = "") {
  openModal(`<h3>Importer un deck</h3><div class="small">Colle une liste, une ligne par carte : « 3 Nom de la carte ». Les runes s'écrivent « 6 Fury Rune ». La légende, les battlefields et le champion sont reconnus tout seuls.</div><textarea id="dkTxt" class="dktxt" placeholder="1 Akali, Rogue Assassin&#10;1 Akali, Deadly Weapon&#10;3 Falling Star&#10;…">${esc(text)}</textarea><div id="impPrev"></div><div class="big"><button class="main" id="dkGo">Voir l'aperçu</button></div>`);
  $("dkTxt").oninput = () => { $("impPrev").innerHTML = ""; };
  $("dkGo").onclick = () => {
    const r = importText($("dkTxt").value), x = r.deck;
    const maj = MYDECKS[DK.id] && MYDECKS[DK.id].legend === x.legend ? MYDECKS[DK.id] : null;   // nouvelle liste du deck ouvert
    const list = r.miss.length ? `<div class="mcard warn" id="impMiss"><div class="t">Lignes non reconnues (${r.miss.length})</div>${r.miss.map(m => `<div class="small">${esc(m.line)} <i>${esc(m.why)}</i></div>`).join("")}</div>` : "";
    $("impPrev").innerHTML = (r.n ? `<div class="mcard" id="impSum"><div class="t">${r.n} carte${r.n > 1 ? "s" : ""} reconnue${r.n > 1 ? "s" : ""}</div>
        <div class="small">Légende : ${esc(x.legend || "aucune")} · Champion : ${esc(x.champion || "aucun")}</div>
        <div class="small">Deck principal ${cnt(x.main) + (x.champion ? 1 : 0)}/40 · sideboard ${cnt(x.sideboard)} · runes ${cnt(x.runes)}/12 · battlefields ${x.battlefields.length}/3</div></div>`
      : `<div class="mcard warn" id="impSum">Aucune carte reconnue : ton deck n'est pas touché.</div>`)
      + list + (r.n ? `<div class="big">${maj ? `<button class="main" id="impUp">Mettre à jour « ${esc(maj.name)} »</button>` : ""}<button${maj ? "" : ` class="main"`} id="impOk">Remplacer le deck de l'éditeur</button></div>` : "");
    if ($("impUp")) $("impUp").onclick = () => { closeModal(); dkMaj(x, maj); };
    if ($("impOk")) $("impOk").onclick = () => { closeModal(); DK = x; dkRender(); toast("Deck importé."); };
    $("impPrev").scrollIntoView({ block: "nearest" });
  };
}
document.addEventListener("click", e => {
  if ($("deckView").hidden) return;
  const v = e.target.closest("#deckView .dkv");
  if (v) { const p = { n: v.dataset.vn, z: v.dataset.vz }; p.i = dkTiles(p).indexOf(v); if (!HOVER) Z.hidden = true; DKPOP = p; SFX.play("tick"); return dkPop(); }
  if (e.target.closest("#dkPop [data-pclose]")) { Z.hidden = true; return closeDkPop(); }
  if (e.target.closest("#dkPop [data-pzoom]")) { const L = DKPOP ? dkTiles(DKPOP) : []; if (L.length) showZoom(L[Math.min(DKPOP.i, L.length - 1)]); return; }
  if (e.target.closest("#dkPop [data-part]")) { const p = DKPOP, L = p ? dkTiles(p) : [], el = L[Math.min(p ? p.i : 0, L.length - 1)]; closeDkPop(); if (el) openCard(p.n, el.dataset.ex); return; }
  if (DKPOP && !e.target.closest("#dkPop")) closeDkPop();
  const t = e.target.closest("[data-add],[data-sub],[data-champ],[data-radd],[data-rsub],[data-dom],[data-unleg],[data-sadd],[data-ssub],[data-tside],[data-tmain]");
  if (!t || !$("deckView").contains(t)) return;
  const suit = f => exSuit(f, t.closest("#dkPop") && DKPOP ? { ...DKPOP, i: Math.min(DKPOP.i, dkTiles(DKPOP).length - 1) } : null);
  if (t.dataset.add) suit(() => addCard(t.dataset.add, !!t.closest(".dkgrid")));
  else if (t.dataset.sadd) suit(() => sideAdd(t.dataset.sadd));
  else if (t.dataset.ssub) suit(() => sideSub(t.dataset.ssub));
  else if (t.dataset.tside) suit(() => toSide(t.dataset.tside));
  else if (t.dataset.tmain) suit(() => toMain(t.dataset.tmain));
  else if (t.dataset.sub) suit(() => subCard(t.dataset.sub));
  else if (t.dataset.champ) suit(() => makeChamp(t.dataset.champ));
  else if (t.dataset.radd) { if (cnt(DK.runes) >= 12) return toast("Déjà 12 runes."); DK.runes[t.dataset.radd] = (DK.runes[t.dataset.radd] || 0) + 1; dkRender(); }
  else if (t.dataset.rsub) { if (DK.runes[t.dataset.rsub]) DK.runes[t.dataset.rsub]--; dkRender(); }
  else if (t.dataset.unleg) { DK.legend = ""; dkRender(); }
  else if (t.dataset.dom) { const d = t.dataset.dom; DKF.dom = DKF.dom.includes(d) ? DKF.dom.filter(x => x !== d) : [...DKF.dom, d]; DKF.lim = 120; dkRender(); }
});
$("bDecks").onclick = () => { if (T && !working) openDecks(); };

