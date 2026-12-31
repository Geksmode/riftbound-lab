// ------------------------------------------------------------ plans de jeu en images, et tes propres plans
// Une fiche = des blocs (cartes et texte). Le même rendu sert au guide d'Akali (gpGuideVs, gpGuideGen : le texte du dépôt
// est découpé à l'affichage, jamais réécrit) et aux plans du joueur, gardés dans ce navigateur :
// rbt-plans = { id du deck: { gen: fiche, vs: { légende: fiche } } }, fiche = { bloc: { c: [[carte, note]], n: texte } }.
// Les échanges de sideboard restent dans rbt-sideplans (splOpen) : la fiche les montre, elle ne les recopie pas.
const GP_MAX = 8, GP_ARROW = `<svg class="gparr" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>`;
const gpUniq = l => [...new Set(l)];
let GPNAMES = null; const GPRE = new Map();
// Cartes citées dans un texte, dans l'ordre : le nom entier d'abord (« Vex, Apathetic »), puis les noms courts de « alias ».
// Rend le texte où chaque nom est remplacé par une marque \u0001n\u0001, et la liste des cartes.
function gpScan(txt, alias = {}) {
  if (!CAT) return { t: txt, c: [], raw: [] };
  if (!GPNAMES) GPNAMES = CAT.cards.filter(c => !["Legend", "Rune"].includes(c.t)).map(c => c.n);
  const k = Object.keys(alias).sort().join("|");
  if (!GPRE.has(k)) GPRE.set(k, new RegExp("(^|[^A-Za-zÀ-ÿ])(" + [...GPNAMES, ...Object.keys(alias)].sort((a, b) => b.length - a.length).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")(?![A-Za-zÀ-ÿ])", "g"));
  const c = [], raw = [];
  const t = txt.replace(GPRE.get(k), (_, a, n) => { c.push(alias[n] || n); raw.push(n); return `${a}\u0001${c.length - 1}\u0001`; });
  return { t, c, raw };
}
const gpIdx = s => [...s.matchAll(/\u0001(\d+)\u0001/g)].map(m => +m[1]);
const GP_MK = /\[(vu|déduit|ses parties|guide)(?![A-Za-zÀ-ÿ])([^\]]*)\]/g, gpNoMk = s => s.replace(GP_MK, "").trim();
// Marque de preuve d'un conseil : [vu ID, …], [déduit], [ses parties]. Un identifiant de vidéo devient un lien.
function gpMark(k, rest) {
  let n = 0;
  const r = esc(rest.replace(/^[\s,]+/, "")).replace(/(^|[^\w-])([\w-]{11})(?![\w-])/g, (m, a, id) => /[A-Z0-9]/.test(id) && /[a-z]/.test(id) ? `${a}<a href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener noreferrer">vidéo ${++n}</a>` : m);
  return `<span class="gps ${k === "vu" ? "vu" : k === "ses parties" ? "moi" : ""}">${k === "ses parties" ? "tes parties" : k}${r ? (k === "vu" ? " " : ", ") + r : ""}</span>`;
}
// Texte d'un conseil : cartes citées lisibles au survol, coûts et marques de preuve mis en forme. Tout est échappé.
function gpText(txt, alias) {
  const mk = [], s = gpScan(txt.replace(GP_MK, (_, k, r) => `\u0002${mk.push(gpMark(k, r)) - 1}\u0002`), alias);
  return mdInline(s.t).replace(/(^|[^\w])(\d+E(?:\/\d+P)?)(?!\w)/g, `$1<span class="gpc">$2</span>`)
    .replace(/\u0001(\d+)\u0001/g, (_, i) => `<b class="gpn" data-card="${esc(s.c[i])}">${esc(s.raw[i])}</b>`).replace(/\u0002(\d+)\u0002/g, (_, i) => mk[i]);
}
const gpUp = s => s.replace(/^\s*[a-zà-ÿ]/, x => x.toUpperCase());
const gpP = (txt, alias) => txt ? `<p class="gptx">${gpText(gpUp(txt), alias)}</p>` : "";
// nom d'une légende tel que le catalogue l'écrit (« Rek'Sai » dans les notes, « Rek'sai » sur la carte)
const gpCanon = n => { const x = n && CAT && CAT.legends.find(l => l.n.toLowerCase() === n.toLowerCase()); return x ? x.n : ""; };
// Une carte : l'image (touche ou survol : la carte en grand), son nom, son coût et une note courte (HTML déjà échappé).
function gpTile(n, o = {}) {
  const c = cardInfo(n) || {}, bf = c.t === "Battlefield", cost = bf || c.e === "" || c.e == null ? "" : c.e + "E" + (+c.p ? "/" + c.p + "P" : "");
  return `<figure class="gpt${bf ? " gpbf" : ""}${o.cls ? " " + o.cls : ""}"><button type="button" class="gpi" data-card="${esc(n)}" aria-label="${esc(n)}" style="${bf && !imgDe(n) ? "" : art(n)}">${bf && !imgDe(n) && ATL[n] ? `<span class="bfrot" style="${art(n)}"></span>` : ""}</button>${o.q ? `<span class="gpq">${o.q}</span>` : ""}${o.btn || ""}
    <figcaption><b>${esc(n)}</b>${cost ? ` <span class="gpc">${cost}</span>` : ""}${c.ban ? ` <i class="banx">bannie</i>` : ""}${o.note ? `<span class="gpnote">${o.note}</span>` : ""}</figcaption></figure>`;
}
const gpTiles = (l, cls = "") => l.length ? `<div class="gptiles ${cls}">${l.join("")}</div>` : "";
const gpK = (title, body, cls = "") => body ? `<section class="gpk ${cls}"><h5>${title}</h5>${body}</section>` : "";
const gpLeg = lg => CAT && CAT.by[lg] ? `<button type="button" class="gpi gpleg" data-card="${esc(lg)}" aria-label="${esc(lg)}" style="${artHD(lg)}"></button>` : "";
const gpHero = (lg, title, body) => `<div class="gphero">${gpLeg(lg)}<div><h4>${title}</h4>${body}</div></div>`;
// Fiche contre une légende : son jeu, ton jeu, le side. b : { plan, respecte, tue, gagne, garde, mull, piege, side } en HTML.
const gpVsHTML = (lg, b, extra = "") => {
  const col = (cls, t, h) => h ? `<div><h5 class="gph ${cls}">${t}</h5>${h}</div>` : "";
  const cols = col("opp", "Son jeu", gpK("À respecter", b.respecte) + gpK("À tuer d'abord", b.tue) + gpK("Comment ce deck gagne", b.gagne)) + col("me", "Ton jeu", gpK("Mulligan", b.mull) + gpK("À garder en main", b.garde) + gpK("Piège à éviter", b.piege));
  return `<div class="gpv">${gpHero(lg, esc(lg), (b.plan || "") + extra)}${cols ? `<div class="gpcols">${cols}</div>` : ""}${gpK("Sideboard", b.side, "gpsw")}</div>`;
};
const gpSwap = (out, inn) => `<div class="gppair">${gpTiles(out, "sm")}${GP_ARROW}${gpTiles(inn, "sm")}</div>`;

// ---- guide d'Akali : « - **Titre** : texte » → blocs
function gpItems(t) {
  const it = [], more = [];
  for (const l of t.split("\n").slice(1)) { const m = /^(?:- |\d+\. )\*\*(.+?)\*\*\s*:\s*(.*)$/.exec(l); if (m) it.push([m[1], m[2]]); else if (l.trim()) more.push(l.trim()); }
  return { it, more, o: Object.fromEntries(it) };
}
// « Carte (note), carte (note) » → [[carte, note]], ou null si le texte dit autre chose
function gpSegs(txt, alias) {
  const s = gpScan(gpNoMk(txt).replace(/\.$/, ""), alias), out = []; let d = 0, cur = "";
  for (const ch of s.t + ",") { if (ch === "," && !d) { out.push(cur); cur = ""; } else { d += ch === "(" ? 1 : ch === ")" ? -1 : 0; cur += ch; } }
  const un = x => x.replace(/\u0001(\d+)\u0001/g, (_, i) => s.raw[i]);
  const l = out.map(x => /^\s*\u0001(\d+)\u0001\s*(?:\(([\s\S]*)\))?\s*$/.exec(x));
  return l.length && l.every(Boolean) ? l.map(m => [s.c[m[1]], un(m[2] || "").replace(/^\d+E(?:\/\d+P)?\s*[:,]?\s*/, "")]) : null;
}
// « Defy pour X ou Y. » → { me: [Defy], vs: [X, Y] } ; rest : les phrases qui disent plus que la paire, gardées en texte
function gpPairs(txt, alias) {
  const s = gpScan(txt, alias), T_ = "\u0001\\d+\u0001", un = x => x.replace(/\u0001(\d+)\u0001/g, (_, i) => s.raw[i]);
  const ph = s.t.match(/[^.]+(?:\.|$)(?:\s*\[[^\]]*\])*\s*/g) || [];
  if (ph.join("") !== s.t) return { pairs: [], rest: txt };
  const pairs = [], rest = [], names = l => gpUniq(l.map(i => s.c[i]));
  for (const p of ph) {
    const q = gpNoMk(p).replace(/\.$/, ""); let m, x = null;
    if ((m = new RegExp(`^(${T_}(?: ou ${T_})*) (?:pour|répond à|n'a que) ([\\s\\S]+)$`).exec(q))) x = { me: names(gpIdx(m[1])), vs: names(gpIdx(m[2])), clean: !m[2].replace(new RegExp(T_, "g"), "").replace(/\(\d+E(?:\/\d+P)?\)/g, "").replace(/ou|et|,|\s/g, "") };
    else if ((m = new RegExp(`^(${T_}(?: et ${T_})*)[^:]* : [^\\u0001]*(?:il faut|seulement) (${T_})$`).exec(q))) x = { me: names(gpIdx(m[2])), vs: names(gpIdx(m[1])), clean: false };
    if (x && x.vs.length) pairs.push({ ...x, mk: x.clean ? (p.match(GP_MK) || []).join(" ") : "" });
    if (!x || !x.vs.length || !x.clean) rest.push(un(p).trim());
  }
  return { pairs, rest: rest.join(" ") };
}
const GP_AL = { Akali: "Akali, Deadly Weapon", Jhin: "Jhin, Murderous Artist", Cull: "Cull the Weak" };   // noms courts du guide d'Akali
// noms courts d'une fiche : « Karthus » après « Karthus, Eternal ». Le nom de la légende adverse désigne la légende, sauf dans « Garde » et « Tue d'abord ».
function gpAlias(t, lg) {
  const all = { ...GP_AL }; for (const n of gpScan(gpNoMk(t)).c) { const s = n.split(", ")[0]; if (s !== n && !all[s]) all[s] = n; }
  const al = { ...all }; delete al[lg.split(",")[0]];
  return { al, all };
}
// cartes de « Tue d'abord », sans celles qui servent à les tuer
const gpKill = (x, all) => { const s = gpScan(gpNoMk(x).replace(/;[\s\S]*| : une [\s\S]*| : le tir[\s\S]*/, "").replace(/\. [\s\S]*/, ""), all); return gpUniq(gpIdx(s.t.replace(/avec \u0001\d+\u0001/g, "")).map(i => s.c[i])); };
const GP_SIDE = /([+-])(\d+) \u0001(\d+)\u0001(?:\s*\(([^)]*)\))?(?:\s*(\[[^\]]*\]))?(?=\s*[,/.])/g;
// Ligne « Side » du guide d'Akali contre une légende, pour l'éditeur : { out, in, note : la ligne telle quelle, marques et conditions comprises }, ou null.
async function gpSideSeed(lg) {
  const t = (planSections(await planText(planP("akali-guide"))).find(x => x[0].toLowerCase() === lg.toLowerCase()) || [])[1], x = t && gpItems(t).o.Side; if (!x) return null;
  const s = gpScan(x, gpAlias(t, lg).al), r = { out: {}, in: {}, note: "Guide : " + x };
  for (const m of s.t.matchAll(GP_SIDE)) { const o = m[1] === "+" ? r.in : r.out, n = s.c[m[3]]; o[n] = (o[n] || 0) + +m[2]; }
  return cnt(r.out) || cnt(r.in) ? r : null;
}
function gpSideGuide(x, al) {
  const s = gpScan(x, al), out = [], inn = [], src = [], un = y => y.replace(/\u0001(\d+)\u0001/g, (_, i) => s.raw[i]);
  const left = s.t.replace(GP_SIDE, (_, sg, q, i, note, mk) => {
    (sg === "+" ? inn : out).push(gpTile(s.c[i], { q: (sg === "+" ? "+" : "−") + q, cls: sg === "+" ? "add" : "cut", note: note && gpText(un(note), al) })); if (mk) src.push(`${s.raw[i]} ${mk}`); return ""; });
  const rest = un(left).replace(/^[\s,/.]+|[,/](?=[\s,/.]*(?:\[|$))/g, "").replace(/^[\s.]+/, "").trim();
  return !out.length && !inn.length ? gpP(x, al) : gpSwap(out, inn) + gpP([...src, rest].filter(Boolean).join(" · "), al);
}
function gpGuideVs(lg, t) {
  const { o, more } = gpItems(t), { al, all } = gpAlias(t, lg), b = {};
  const cite = (x, a) => gpTiles(gpUniq(gpScan(gpNoMk(x), a).c).slice(0, 4).map(n => gpTile(n)), "sm");
  if (o.Plan) b.plan = `<p class="gplead">${gpText(gpUp(o.Plan), al)}</p>${cite(o.Plan, al)}`;
  if (o.Respecte) { const s = gpSegs(o.Respecte, al); b.respecte = s ? gpTiles(s.map(([n, x]) => gpTile(n, { note: x && gpText(x, al) }))) + gpP((o.Respecte.match(GP_MK) || []).join(" ")) : cite(o.Respecte, al) + gpP(o.Respecte, al); }
  if (o["Tue d'abord"]) { const l = gpKill(o["Tue d'abord"], all), nb = / puis /.test(o["Tue d'abord"]) && l.length > 1; b.tue = gpTiles(l.map((n, i) => gpTile(n, { q: nb ? i + 1 : "" }))) + gpP(o["Tue d'abord"], all); }
  if (o.Gagne) b.gagne = cite(o.Gagne, al) + gpP(o.Gagne, al);
  if (o.Garde) { const g = gpPairs(o.Garde, all); b.garde = g.pairs.map(p => `<div class="gppair">${gpTiles(p.me.map(n => gpTile(n)))}${GP_ARROW}${gpTiles(p.vs.map(n => gpTile(n, { cls: "vs" })))}</div>${gpP(p.mk)}`).join("") + gpP(g.rest, all); }
  if (o["Piège"]) b.piege = cite(o["Piège"], al) + gpP(o["Piège"], al);
  if (o.Side) b.side = gpSideGuide(o.Side, al);
  return gpVsHTML(lg, b, more.map(x => gpP(x, al)).join(""));
}
// « Usage général » : les tours en frise, puis les règles, chacune avec ses cartes
function gpGuideGen(t) {
  const { it, more } = gpItems(t), al = { ...GP_AL, "Kai'Sa": "Kai'Sa, Survivor" }, step = x => /^(Mulligan|Tour \d)/.test(x);
  const line = it.filter(x => step(x[0])).map(([k, x]) => { const no = k === "Mulligan" ? new Set(gpScan((gpNoMk(x).match(/Renvoie[^.]*/) || [""])[0], al).c) : new Set();
    return `<section class="gpst"><h5>${esc(k)}</h5>${gpTiles(gpUniq(gpScan(gpNoMk(x), al).c).map(n => gpTile(n, no.has(n) ? { cls: "cut", note: "à renvoyer" } : {})), "sm")}${gpP(x, al)}</section>`; });
  const rules = it.filter(x => !step(x[0])).map(([k, x]) => { const own = gpScan(k, al).c, l = gpUniq(own.length ? own : gpScan(gpNoMk(x), al).c).slice(0, 3);
    return `<section class="gprule"><div class="gptiles xs">${l.map(n => gpTile(n)).join("")}</div><div><h5>${gpText(k, al)}</h5>${gpP(x, al)}</div></section>`; });
  return `<div class="gpv"><h4>Usage général</h4>${more.map(x => gpP(x, al)).join("")}<div class="gpline">${line.join("")}</div><div class="gprules">${rules.join("")}</div></div>`;
}
// « Plans par légende » : la légende, ses cartes à garder et ses cartes clés en images, puis le texte entier
function gpLegend(lg, t) {
  const get = re => gpUniq(gpScan((re.exec(t) || ["", ""])[1]).c), im = l => l.map(n => gpTile(n));
  const RK = /\*\*Mulligan, à garder\*\* : (.*)/, RC = /\*\*Cartes clés\*\* : (.*)/, keep = get(RK), key = get(RC);
  // une ligne qui n'est qu'une liste de cartes est déjà en images : elle ne se répète pas dans le texte
  const dup = l => { const on = RK.test(l) ? keep : RC.test(l) ? key : null, x = on && gpScan(l.replace(/.*?\*\* : /, "")); return !!x && x.c.every(n => on.includes(n)) && !x.t.replace(/\u0001\d+\u0001|[\s,.]/g, ""); };
  return `<div class="gpv">${gpHero(lg, esc(lg), gpK("À garder au mulligan", gpTiles(im(keep.length ? keep : get(/garde : ([^;\n]*)/)), "sm")))}${gpK("Cartes clés", gpTiles(im(key.length ? key : get(/clés : ([^\n]*)/))))}</div>${planMD(t.split("\n").slice(1).filter(l => !dup(l)).join("\n"))}`;
}
const gpStrip = t => { const l = gpUniq(gpScan(t).c); return l.length > 1 ? gpTiles(l.slice(0, 8).map(n => gpTile(n)), "sm") : ""; };
const planImg = (p, t) => !!CAT && /^## /.test(t) && (p.id === "akali-guide" || p.id === "legendes");   // fiche rendue en images : sa source passe en bas
function planBody(p, t) {
  const nm = (/^## (.*)/.exec(t) || ["", ""])[1].trim(), leg = gpCanon(nm);
  if (planImg(p, t)) {
    if (nm === "Usage général") return gpGuideGen(t);
    if (leg) return p.id === "legendes" ? gpLegend(leg, t) : gpGuideVs(leg, t);
  }
  return planMD(t, p.stale, true);
}

// ---- tes plans
const gpAll = () => { const o = jsonObj(store.get("rbt-plans")); return isObj(o) ? o : {}; };
const GP_GEN = ["mull", "back", "t1", "t2", "t3", "t4", "win", "regle"], GP_VS = ["plan", "respecte", "tue", "gagne", "mull", "garde", "contre", "piege"];
const GP_OPP = ["respecte", "tue", "gagne", "contre"];   // blocs qui parlent des cartes adverses
const gpBlk = x => ({ c: (isObj(x) && Array.isArray(x.c) ? x.c : []).filter(y => Array.isArray(y) && typeof y[0] === "string").map(y => [y[0], typeof y[1] === "string" ? y[1] : ""]).slice(0, GP_MAX), n: isObj(x) && typeof x.n === "string" ? x.n : "" });
function gpGet(id, lg) { const d = isObj(gpAll()[id]) ? gpAll()[id] : {}, s = lg ? (isObj(d.vs) ? d.vs : {})[lg] : d.gen; return Object.fromEntries((lg ? GP_VS : GP_GEN).map(k => [k, gpBlk((s || {})[k])])); }
const gpEmpty = s => !Object.values(s).some(b => b.c.length || b.n.trim());
const gpDone = id => { const d = gpAll()[id]; return isObj(d) && isObj(d.vs) ? Object.keys(d.vs).filter(l => !gpEmpty(gpGet(id, l))) : []; };
function gpPut(id, lg, s) {
  const all = gpAll(), d = isObj(all[id]) ? all[id] : {}, keep = gpEmpty(s) ? undefined : Object.fromEntries(Object.entries(s).filter(([, b]) => b.c.length || b.n.trim()));
  if (lg) { d.vs = isObj(d.vs) ? d.vs : {}; if (keep) d.vs[lg] = keep; else delete d.vs[lg]; } else if (keep) d.gen = keep; else delete d.gen;
  if (d.gen || (d.vs && Object.keys(d.vs).length)) all[id] = d; else delete all[id];
  return stSet("rbt-plans", JSON.stringify(all));
}
function gpMove(oldId, id) {   // deck renommé : ses plans le suivent, comme les plans de side
  if (!oldId || oldId === id) return;
  const all = gpAll(), a = all[oldId], b = all[id] || {}; if (!isObj(a)) return;
  const c = JSON.parse(JSON.stringify(a));
  all[id] = { ...c, ...b, vs: { ...(c.vs || {}), ...(b.vs || {}) } };
  if (!MYDECKS[oldId]) delete all[oldId];
  stSet("rbt-plans", JSON.stringify(all));
}
const gpHas = (d, n) => n === d.champion || (d.main || {})[n] > 0 || (d.sideboard || {})[n] > 0 || (d.battlefields || []).includes(n);
let GP = null;   // plan ouvert : { id, lg, s (fiche), edit, pick (bloc qui reçoit les cartes), q, ok }
const gpView = (d, k, b, cls) => gpTiles(b.c.map(([n, t], i) => gpTile(n, { cls: k === "back" ? "cut" : k === "contre" ? "vs" : "", q: k === "tue" && b.c.length > 1 ? i + 1 : "",
  note: (t ? `<span data-raw>${esc(t)}</span>` : k === "back" ? "à renvoyer" : "") + (!GP_OPP.includes(k) && !gpHas(d, n) ? ` <i class="banx">plus dans ce deck</i>` : "") })), cls);
function gpEditB(d, k, b, ph) {
  const t = b.c.map(([n, x], i) => gpTile(n, { q: k === "tue" ? i + 1 : "", btn: `<button type="button" class="gpx" data-gpdel="${k}|${i}" aria-label="Retirer ${esc(n)}">✕</button>`,
    note: `<input data-gpt="${k}|${i}" value="${esc(x)}" maxlength="80" placeholder="note" aria-label="Note sur ${esc(n)}">` + (!GP_OPP.includes(k) && !gpHas(d, n) ? ` <i class="banx">plus dans ce deck</i>` : "") }));
  const add = b.c.length < GP_MAX ? `<button type="button" class="gpadd" data-gpslot="${k}" aria-pressed="${GP.pick === k}">${GP.pick === k ? "Choisis en bas" : "Ajouter une carte"}</button>` : "";
  return `<div class="gptiles sm">${t.join("")}${add}</div>${ph ? `<textarea data-gpn="${k}" maxlength="1200" placeholder="${esc(I18N.t(ph))}" aria-label="${esc(I18N.t(ph))}">${esc(b.n)}</textarea>` : ""}`;
}
function gpSideMine(id, lg, edit) {
  const pl = (splAll()[id] || {})[lg], l = (o, sg) => Object.entries(o || {}).map(([n, q]) => gpTile(n, { q: sg + q, cls: sg === "+" ? "add" : "cut" }));
  return (pl ? (cnt(pl.out) ? gpSwap(l(pl.out, "−"), l(pl.in, "+")) : "") + (pl.note ? `<p class="gptx" data-raw>${esc(pl.note)}</p>` : "") + (pl.sig !== splSig(MYDECKS[id]) ? `<div class="small banx">La liste a changé depuis ce plan : à revoir.</div>` : "") : "")
    + (edit ? `<div class="big gpacts"><button type="button" id="gpSide">${pl ? "Modifier le plan de side" : "Préparer le plan de side"}</button></div>` : "");
}
// Une fiche du joueur, lue (mulligan, « Voir ») ou modifiée sur place : mêmes blocs, mêmes places.
function gpMineHTML(id, lg, s, edit) {
  const d = MYDECKS[id], tx = b => gpP(b.n), v = (k, ph, cls = "") => edit ? gpEditB(d, k, s[k], ph) : gpView(d, k, s[k], cls) + tx(s[k]);
  if (lg) {
    const pair = edit ? `${v("garde", "Quand la jouer, quand la garder")}<div class="gpsub">Contre quelles cartes ?</div>${v("contre", "")}`
      : (s.garde.c.length && s.contre.c.length ? `<div class="gppair">${gpView(d, "garde", s.garde)}${GP_ARROW}${gpView(d, "contre", s.contre)}</div>` : gpView(d, "garde", s.garde) + gpView(d, "contre", s.contre)) + tx(s.garde);
    return gpVsHTML(lg, { plan: edit ? v("plan", "Ton plan en une ou deux phrases") : (s.plan.n ? `<p class="gplead">${gpText(s.plan.n)}</p>` : "") + gpView(d, "plan", s.plan, "sm"),
      respecte: v("respecte", "Ce qui peut te faire perdre"), tue: v("tue", "Dans quel ordre, et avec quoi"), gagne: v("gagne", "Son plan, tour par tour"),
      mull: v("mull", "Ce que tu cherches dans ce matchup", "sm"), garde: pair, piege: v("piege", "L'erreur à ne pas refaire", "sm"), side: gpSideMine(id, lg, edit) });
  }
  const st = (t, h) => h ? `<section class="gpst"><h5>${t}</h5>${h}</section>` : "";
  const mull = edit ? `<div class="gpsub">À garder</div>${v("mull", "Ce que tu cherches")}<div class="gpsub">À renvoyer</div>${v("back", "")}` : gpView(d, "mull", s.mull, "sm") + gpView(d, "back", s.back, "sm") + tx(s.mull);
  return `<div class="gpv">${gpHero(d.legend, "Usage général", edit ? gpK("Comment je gagne", v("win", "Ton plan en une ou deux phrases")) : (s.win.n ? `<p class="gplead">${gpText(s.win.n)}</p>` : "") + gpView(d, "win", s.win, "sm"))}
    <div class="gpline">${st("Mulligan", mull)}${st("Tour 1", v("t1", "Premier choix, puis repli", "sm"))}${st("Tour 2", v("t2", "Premier choix, puis repli", "sm"))}${st("Tour 3", v("t3", "Premier choix, puis repli", "sm"))}${st("Tour 4 et après", v("t4", "Comment finir", "sm"))}</div>
    ${gpK("À ne pas oublier", v("regle", "Tes règles, tes erreurs habituelles", "sm"))}</div>`;
}
// Cartes proposées : ton deck, ou les listes connues de la légende adverse (les plus jouées d'abord). La recherche ouvre tout.
function gpPool() {
  if (GP.q.trim()) { const q = sNorm(GP.q); return CAT.cards.filter(c => c.t !== "Rune" && c.t !== "Legend").map(c => [sRank(c, q), c]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].n.localeCompare(b[1].n)).slice(0, 40).map(x => x[1].n); }
  const en = n => +(CAT.by[n] || {}).e || 0;
  if (GP.lg && GP_OPP.includes(GP.pick)) {
    const m = new Map(); for (const p of CAT.presets) if (p.deck.legend === GP.lg) for (const n of new Set([p.deck.champion, ...p.deck.main, ...(p.deck.sideboard || []), ...p.deck.battlefields])) if (n) m.set(n, (m.get(n) || 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1] || en(a[0]) - en(b[0]) || a[0].localeCompare(b[0])).map(x => x[0]);
  }
  const d = MYDECKS[GP.id];
  return gpUniq([d.champion, ...Object.keys(d.main || {}), ...Object.keys(d.sideboard || {})]).filter(n => n && gpHas(d, n)).sort((a, b) => en(a) - en(b) || a.localeCompare(b)).concat(d.battlefields || []);
}
const gpPoolHTML = () => { const on = new Set(GP.s[GP.pick].c.map(x => x[0])); return gpPool().map(n => { const bf = (CAT.by[n] || {}).t === "Battlefield";
  return `<button type="button" class="gpi${bf ? " gpbf" : ""}" data-gpadd="${esc(n)}" data-card="${esc(n)}" aria-pressed="${on.has(n)}" aria-label="${esc(n)}" style="${bf && !imgDe(n) ? "" : art(n)}">${bf && !imgDe(n) && ATL[n] ? `<span class="bfrot" style="${art(n)}"></span>` : ""}</button>`; }).join("") || `<div class="small">${GP.q.trim() ? "Aucune carte ne correspond." : "Aucune liste connue pour cette légende : cherche la carte par son nom."}</div>`; };
const GP_NM = { mull: "Mulligan, à garder", back: "Mulligan, à renvoyer", t1: "Tour 1", t2: "Tour 2", t3: "Tour 3", t4: "Tour 4 et après", win: "Comment je gagne", regle: "À ne pas oublier", plan: "Ton plan", respecte: "À respecter", tue: "À tuer d'abord", gagne: "Comment ce deck gagne", garde: "À garder en main", contre: "Contre quelles cartes ?", piege: "Piège à éviter" };
const gpTray = () => GP.edit && GP.pick ? `<div class="gptray"><div class="gptrh"><b>${GP_NM[GP.pick]}</b><input id="gpQ" type="search" value="${esc(GP.q)}" placeholder="Chercher dans toutes les cartes" aria-label="Chercher dans toutes les cartes" autocomplete="off"><button type="button" id="gpPickOff">Terminé</button></div><div class="gppool" id="gpPool">${gpPoolHTML()}</div></div>` : "";
// Point de départ tiré des fiches du dépôt : le guide pour Akali, sinon les fiches par légende. null : rien d'utile.
async function gpSeed(d, lg) {
  const s = {}, put = (k, c, n = "") => { s[k] = { c: c.map(x => Array.isArray(x) ? x : [x, ""]).filter(x => GP_OPP.includes(k) || gpHas(d, x[0])).slice(0, GP_MAX), n: gpUp(n).slice(0, 1200) }; };
  const sect = async (id, n) => (planSections(await planText(planP(id))).find(x => x[0].toLowerCase() === n.toLowerCase()) || [])[1];
  const g = /^Akali,/.test(d.legend) && await sect("akali-guide", lg || "Usage général");
  if (g && lg) {
    const { o } = gpItems(g), { al, all } = gpAlias(g, lg), pr = gpPairs(o.Garde || "", all), seg = gpSegs(o.Respecte || "", al);
    put("plan", [], o.Plan); put("respecte", seg || gpUniq(gpScan(gpNoMk(o.Respecte || ""), al).c), seg ? "" : o.Respecte); put("tue", gpKill(o["Tue d'abord"] || "", all), o["Tue d'abord"]); put("gagne", [], o.Gagne);
    put("garde", gpUniq(pr.pairs.flatMap(p => p.me)), o.Garde); put("contre", gpUniq(pr.pairs.flatMap(p => p.vs))); put("piege", [], o["Piège"]);
  } else if (g) {
    const { it, o } = gpItems(g), al = { ...GP_AL, "Kai'Sa": "Kai'Sa, Survivor" }, cs = x => gpUniq(gpScan(gpNoMk(x || ""), al).c), back = cs((/Renvoie[^.]*/.exec(o.Mulligan) || [""])[0]);
    put("mull", cs(o.Mulligan).filter(n => !back.includes(n)), o.Mulligan); put("back", back); for (const i of [1, 2, 3]) put("t" + i, cs(o["Tour " + i]), o["Tour " + i]);
    put("regle", [], it.filter(x => /^(À 7 points|Avant d'entrer|Rentrer|Ne pas rentrer)/.test(x[0])).map(x => x[0] + " : " + x[1]).join("\n"));
  } else {
    const t = await sect("legendes", lg || d.legend); if (!t) return null;
    const get = re => gpUniq(gpScan((re.exec(t) || ["", ""])[1]).c), key = get(/\*\*Cartes clés\*\* : (.*)/), cles = key.length ? key : get(/clés : ([^\n]*)/), keep = get(/\*\*Mulligan, à garder\*\* : (.*)/);
    const txt = ((/\*\*Plan\*\* : (.*)/.exec(t) || /Résumé : (.*)/.exec(t) || ["", ""])[1]).slice(0, 1100); const n = txt && txt + " [guide]";
    if (lg) { put("respecte", cles); put("gagne", [], n); } else { put("win", cles, n); put("mull", keep.length ? keep : get(/garde : ([^;\n]*)/)); }
  }
  return gpEmpty({ ...s }) ? null : Object.fromEntries((lg ? GP_VS : GP_GEN).map(k => [k, gpBlk(s[k])]));
}
const gpDecks = () => Object.values(MYDECKS).filter(d => d.legend).sort((a, b) => a.name.localeCompare(b.name));
// Fenêtre commune : choix de la fiche en haut, légendes à gauche (une liste déroulante sur téléphone), la fiche à droite.
function gpShell(id, groups, lg, doc, tray = "") {
  const nav = $("gpNav"), y = nav ? nav.scrollTop : 0, my = $("mbox").scrollTop, same = !!nav && nav.dataset.id === id, all = groups.flatMap(g => g[1]);
  const mine = gpDecks(), nm = n => n || "Usage général";
  openModal(`<h3>Plans de jeu</h3><div class="gptop"><label class="splsel">Fiche <select id="planSel">${mine.length ? `<optgroup label="Mes plans">${mine.map(d => `<option value="my:${esc(d.id)}"${id === "my:" + d.id ? " selected" : ""}>${esc(d.name)}</option>`).join("")}</optgroup>` : ""}<optgroup label="Guides et notes">${PLANS.map(x => `<option value="${x.id}"${x.id === id ? " selected" : ""}>${esc(x.t)}</option>`).join("")}</optgroup></select></label>
    ${all.length ? `<label class="splsel gpsel">Légende <select id="planLg">${groups.map(([t, l]) => (t ? `<optgroup label="${t}">` : "") + l.map(n => `<option value="${esc(n)}"${n === lg ? " selected" : ""}>${esc(nm(n))}</option>`).join("") + (t ? "</optgroup>" : "")).join("")}</select></label>` : ""}${id.startsWith("my:") ? "" : `<div class="big gpacts"><button type="button" id="gpMine">Écrire mon plan</button></div>`}</div>
    <div class="gpmain${all.length ? "" : " solo"}">${all.length ? `<nav class="gpnav" id="gpNav" data-id="${esc(id)}" aria-label="Légendes">${groups.map(([t, l]) => (t && l.length ? `<div class="gpgrp">${t}</div>` : "") + l.map(n => { const [a, b] = nm(n).split(", "); return `<button type="button" data-gplg="${esc(n)}"${n === lg ? ` aria-current="true"` : ""}>${gpCanon(n) ? thumb(gpCanon(n)) : ""}<span><b>${esc(a)}</b>${b ? `<small>${esc(b)}</small>` : ""}</span></button>`; }).join("")).join("")}</nav>` : ""}
    <div class="pdoc" id="planDoc">${doc}</div></div>${tray}`);
  $("mbox").classList.add("wide", "gpbox");
  $("planSel").onchange = e => plansOpen(e.target.value);
  if ($("planLg")) $("planLg").onchange = e => plansOpen(id, e.target.value);
  if ($("gpMine")) $("gpMine").onclick = () => {   // depuis un guide : le deck choisi pour jouer, sinon le premier enregistré, contre la même légende
    const k = String(store.get("rbt-mine") || "").slice(3), d = mine.find(x => x.id === k) || mine[0];
    if (!d) return toast("Aucun deck enregistré : crée d'abord ton deck dans « Decks ».", "flash");
    plansOpen("my:" + d.id, gpCanon(lg || ""));
  };
  const nv = $("gpNav");
  if (nv) { if (same) nv.scrollTop = y; nv.onclick = e => { const b = e.target.closest("[data-gplg]"); if (b) plansOpen(id, b.dataset.gplg); };
    const c = nv.querySelector("[aria-current]"); if (c && (c.offsetTop < nv.scrollTop || c.offsetTop + c.offsetHeight > nv.scrollTop + nv.clientHeight)) nv.scrollTop = c.offsetTop - 60; }
  return my;
}
function gpMineOpen(id, lg = "", edit) {
  const d = MYDECKS[id]; if (!d) return;
  if (lg && !CAT.by[lg]) lg = "";
  const s = gpGet(id, lg);
  GP = { id, lg, s, edit: edit === undefined ? false : edit, pick: null, q: "", ok: true };
  ++PLANSEQ; gpRender(true);
}
function gpRender(top) {
  const d = MYDECKS[GP.id], done = gpDone(GP.id), empty = gpEmpty(GP.s), side = GP.lg && (splAll()[GP.id] || {})[GP.lg];
  const meta = META_PARTS.parts.map(x => x[0]).filter(n => CAT.by[n]), rest = CAT.legends.map(l => l.n).sort(), other = gpUniq([...meta, ...rest]).filter(n => !done.includes(n));
  const act = document.activeElement, key = act && ["gpslot", "gpadd", "gpdel"].map(k => act.dataset && act.dataset[k] !== undefined ? `[data-${k}="${CSS.escape(act.dataset[k])}"]` : "").find(Boolean);
  const py = $("gpPool") ? $("gpPool").scrollTop : 0;
  const bar = `<div class="big gpacts">${empty && !GP.edit ? `<button type="button" class="main" id="gpEdit">Écrire ce plan</button>` : GP.edit ? `<button type="button" class="main" id="gpEdit">Voir le résultat</button>` : `<button type="button" id="gpEdit">Modifier</button>`}${empty ? `<button type="button" id="gpSeed">Partir du guide</button>` : `<button type="button" id="gpWipe">Effacer cette fiche</button>`}<span class="small" id="gpSt" role="status"></span></div>`;
  const doc = `<section data-plan="mine">${empty && !GP.edit ? `<div class="gpv">${gpHero(GP.lg || d.legend, esc(GP.lg || "Usage général"), `<p class="gplead">${GP.lg ? "Pas encore de plan contre cette légende." : "Pas encore de plan pour ce deck."}</p><p class="gptx">Choisis tes cartes en images et ajoute une phrase par bloc. Tu retrouveras ce plan au mulligan.</p>${bar}`)}${side ? gpK("Sideboard", gpSideMine(GP.id, GP.lg, false), "gpsw") : ""}</div>` : bar + gpMineHTML(GP.id, GP.lg, GP.s, GP.edit)}</section>`;
  const my = gpShell("my:" + GP.id, [["", [""]], ["Avec un plan", done.sort()], ["Autres légendes", other]], GP.lg, doc, gpTray());
  $("mbox").scrollTop = top ? 0 : my;
  if ($("gpPool")) {   // l'emplacement qui reçoit les cartes reste visible au-dessus du sélecteur
    $("gpPool").scrollTop = py;
    const e = $("mbox").querySelector(`[data-gpslot="${GP.pick}"]`), over = e ? e.getBoundingClientRect().bottom + 12 - $("mbox").querySelector(".gptray").getBoundingClientRect().top : 0;
    if (over > 0) $("mbox").scrollTop += over;
  }
  const f = key && $("mbox").querySelector(key); if (f) f.focus({ preventScroll: true });
  gpWire();
}
function gpSaved() {
  GP.ok = gpPut(GP.id, GP.lg, GP.s);
  if ($("gpSt")) { $("gpSt").textContent = GP.ok ? "Enregistré sur cet appareil." : "NON enregistré : le stockage du navigateur refuse l'écriture."; $("gpSt").classList.toggle("banx", !GP.ok); }
}
function gpWire() {
  const M = $("mbox"), S_ = GP;
  $("gpEdit").onclick = () => { GP.edit = !GP.edit; GP.pick = null; gpRender(true); };
  if ($("gpWipe")) $("gpWipe").onclick = () => { if (!confirm("Effacer cette fiche ?")) return; const old = GP.s, { id, lg } = GP; GP.s = Object.fromEntries(Object.keys(old).map(k => [k, gpBlk()]));
    if (!gpPut(id, lg, GP.s)) { GP.s = old; return toast("Écriture impossible : rien n'est supprimé.", "flash"); } GP.edit = false; GP.pick = null; gpRender(true); };
  if ($("gpSeed")) $("gpSeed").onclick = async () => {
    let s; try { s = await gpSeed(MYDECKS[S_.id], S_.lg); } catch (e) { return toast("Impossible de charger la fiche : vérifie ta connexion et réessaie.", "flash"); }
    if (GP !== S_ || !$("gpSeed")) return;
    if (!s) return toast("Aucun guide pour cette légende : écris ton plan à partir de zéro.", "flash");
    GP.s = s; GP.edit = true; gpRender(true); gpSaved();
  };
  if ($("gpSide")) $("gpSide").onclick = () => { const { id, lg } = GP; splOpen(lg, id, () => gpMineOpen(id, lg, true)); };
  if ($("gpPickOff")) $("gpPickOff").onclick = () => { GP.pick = null; GP.q = ""; gpRender(); };
  if ($("gpQ")) $("gpQ").oninput = e => { GP.q = e.target.value; $("gpPool").innerHTML = gpPoolHTML(); $("gpPool").scrollTop = 0; };
  $("planDoc").oninput = e => {
    const t = e.target.dataset; if (t.gpn) GP.s[t.gpn].n = e.target.value; else if (t.gpt) { const [k, i] = t.gpt.split("|"); GP.s[k].c[+i][1] = e.target.value; } else return;
    gpSaved();
  };
  for (const root of [$("planDoc"), M.querySelector(".gptray")]) if (root) root.onclick = e => {
    const b = e.target.closest("[data-gpslot],[data-gpdel],[data-gpadd]"); if (!b) return;
    if (b.dataset.gpslot) { GP.pick = GP.pick === b.dataset.gpslot ? null : b.dataset.gpslot; GP.q = ""; return gpRender(); }
    if (b.dataset.gpdel) { const [k, i] = b.dataset.gpdel.split("|"); GP.s[k].c.splice(+i, 1); }
    else { const l = GP.s[GP.pick].c, i = l.findIndex(x => x[0] === b.dataset.gpadd); if (i >= 0) l.splice(i, 1); else if (l.length < GP_MAX) l.push([b.dataset.gpadd, ""]); else return toast(`${GP_MAX} cartes au plus par bloc.`, "flash"); }
    e.stopPropagation(); Z.hidden = true; gpRender(); gpSaved();
  };
}
// Mon deck dans la partie, le match ou le duel en cours, s'il est enregistré ici.
function gpMyId() {
  let id = "";
  if (DU && DU.decks) id = slug((DU.decks[DU.place] || {}).name || ""); else if (MATCH && String(MATCH.mk).startsWith("my:")) id = MATCH.mk.slice(3);
  return MYDECKS[id] ? id : "";
}
function gpMineRead(id, lg) {
  if (!id) return "";
  const v = gpGet(id, lg), g = gpGet(id, ""), side = (splAll()[id] || {})[lg];
  const h = (gpEmpty(v) && !side ? "" : gpMineHTML(id, lg, v, false)) + (gpEmpty(g) ? "" : gpMineHTML(id, "", g, false));
  return h ? `<section data-plan="mine"><div class="phead"><div class="t">Mon plan : ${esc(MYDECKS[id].name)}</div></div>${h}</section>` : "";
}

