// ------------------------------------------------------------ revue de partie (2026-12-28) : graphique et explicative
// Deux vues : la partie (courbe de tes chances de gagner, moments clés, toutes tes décisions) et la décision (ton coup et celui
// de l'IA fléchés sur le plateau, chances avec leur marge, ce qui change entre les deux). Pour chaque décision (rvDecide) :
//   1. le conseil (train.replay_hint) classe tous les coups ; on garde ton coup et les RV_K premiers ;
//   2. le juge (train.replay_judge) les rejoue dans RV_N1 tirages neufs communs et désigne le coup préféré
//      (chances ramenées vers 50 % par `ai::PENTE_JUGE`, mesurée : la note brute de l'IA est trop tranchée) ;
//   3. si ce n'est pas le tien, les deux sont rejoués dans RV_N2 AUTRES tirages : seul ce dernier passage est affiché.
// Ainsi le coup choisi parce qu'il sortait premier n'est jamais noté sur les tirages qui l'ont fait choisir (règle 2). Un écart
// sous 2 erreurs types s'affiche « on ne sait pas ». Le « pourquoi » compte ce qui se passe dans ces rejeux, rien n'est inventé.
// Gardé dans ce navigateur (rbt-rev), par numéro de décision comme les notes. Fichier inliné par build.sh, style dans revue.css.
const REV_KEY = "rbt-rev", REV_MAX = 12, RV_K = 5, RV_N1 = 12, RV_N2 = 24, RV_CLE = .04, RV_MIN = .02;
const RV_C = [["point", "points"], ["battlefield", "battlefields"], ["unité", "unités"], ["Might", "Might"], ["carte en main", "cartes en main"]];
const RV_TIT = ["Points", "Battlefields", "Unités", "Might", "Cartes en main"], RV_POIDS = [1, 1, .35, .15, .25];
const rvNb = (x, d = 1) => (Math.abs(x) < .05 ? 0 : x).toLocaleString(I18N.lang, { maximumFractionDigits: d });
const rvPc = p => Math.round(p * 100) + (I18N.lang === "en" ? "%" : " %");
const rvActe = m => /^(Tu joues|You play)/.test(m[1]);
const rvDuo = a => Array.isArray(a) && a.length === 2 && a.every(Number.isFinite), rvDix = (a, f) => Array.isArray(a) && a.length === 10 && a.every(f);
const rvCoup = c => !!c && typeof c.l === "string" && rvDuo(c.p) && Array.isArray(c.s) && c.s.every(x => typeof x === "string") && Array.isArray(c.a) && c.a.every(x => Array.isArray(x) && typeof x[0] === "string" && Number.isInteger(x[1]))
  && [c.i, c.r, c.g, c.x].every(Number.isInteger) && rvDix(c.f, Number.isFinite) && rvDix(c.q, Number.isFinite);
// une revue restaurée depuis un fichier est une donnée non sûre : la forme est vérifiée avant l'affichage
const rvOk = r => !!r && Number.isInteger(r.mi) && Number.isInteger(r.n) && Number.isInteger(r.t) && rvCoup(r.me) && (r.ia === null || (rvCoup(r.ia) && rvDuo(r.d) && rvDix(r.df, rvDuo) && rvDix(r.dq, rvDuo))) && Array.isArray(r.alt) && r.alt.every(x => typeof x[0] === "string" && rvDuo(x[1]));

// Deux coups peuvent avoir le même texte (Accelerate payé ou non) : on ajoute ce qui les distingue.
function rvLab(o, opts) {
  const en = I18N.lang === "en"; let l = o.label;
  if (o.k === "end") l = en ? "end the turn" : "finir le tour"; else if (o.k === "pass") l = en ? "pass" : "passer";
  return opts.some(x => x !== o && x.label === o.label) && (o.acc || o.xc) ? l + (o.acc ? (en ? ", paying Accelerate" : ", Accelerate payé") : `, ${o.xc}`) : l;
}
// Illustrations des cartes dont parle un coup, dans l'ordre de son texte (3 au plus) ; rien pour « finir le tour » ou « passer ».
function rvArt(l) {
  const vus = []; let t = l;
  for (const n of Object.keys(CARDS).sort((a, b) => b.length - a.length)) { const i = t.indexOf(n); if (i < 0) continue; t = t.replaceAll(n, "\u0000".repeat(n.length)); if (CARDS[n].t !== "Battlefield" && ATL[n]) vus.push([i, n]); }
  return `<span class="rvart">${vus.sort((a, b) => a[0] - b[0]).slice(0, 3).map(x => mini(x[1])).join("")}</span>`;
}
// Le jugement d'une décision ; null : un seul coup possible, ou rien à juger.
async function rvDecide(rp, k, solo) {
  const j = rpJ(k, rp), mv = rp.mv[j]; if (j < 0 || !mv || mv[0] !== "act") return null;
  const f = await J(T.replay_frame(k)), opts = (f.v.dec || {}).options || []; if (opts.length < 2 || !opts[mv[1]]) return null;
  const mi = mv[1], hs = await hintEval(() => T.replay_hint(k, 99), solo ? 3 : 1);
  const autres = [...new Set(hs.map(x => x.i))].filter(i => Number.isInteger(i) && i !== mi && opts[i]).slice(0, RV_K);
  if (!autres.length) return null;
  const gr = (rp.graine = (rp.graine || 0) + 2), A = await J(T.replay_judge(k, [mi, ...autres], RV_N1, gr)); if (!A) return null;
  const coup = c => { const o = opts[c.i], l = rvLab(o, opts); return { i: c.i, l, p: c.p, s: [l, ...c.suite.slice(1)], a: c.adv, r: c.rien, g: c.gagne, x: c.perdu, f: c.fin, q: c.rep }; };
  const tri = A.c.slice().sort((a, b) => b.p[0] - a.p[0]), ia = tri[0], base = { mi, eng: BUILD.engine, t: f.v.st.t, main: A.main, tour: A.tour, solo: solo ? 1 : 0 };
  const alt = l => l.slice(0, 4).map(c => [rvLab(opts[c.i], opts), c.p]);
  if (ia.i === mi || ia.p[0] - A.c[0].p[0] < 1e-9) return { ...base, n: A.n, me: coup(A.c[0]), ia: null, d: null, df: null, dq: null, alt: alt(tri.filter(c => c.i !== mi)) };
  const B = await J(T.replay_judge(k, [ia.i, mi], RV_N2, gr + 1)); if (!B) return null;
  const m = B.c[1];
  return { ...base, n: B.n, me: coup(m), ia: coup(B.c[0]), d: m.d.p, df: m.d.fin, dq: m.d.rep, alt: alt(tri.filter(c => c.i !== mi && c.i !== ia.i)) };
}
// best : ton coup est le préféré ; gap : écart net ; petit : net mais sous 2 points ; mieux : le tien passe devant ; eq : on ne sait pas
function rvV(r) {
  if (!r.ia) return "best";
  const [m, e] = r.d; if (Math.abs(m) < 2 * e || m === 0) return "eq";
  return m > 0 ? "mieux" : -m < RV_MIN ? "petit" : "gap";
}
const rvCle = r => rvV(r) === "gap" && -r.d[0] >= RV_CLE;
const rvPts = r => `${rvNb(Math.abs(r.d[0]) * 100)} ± ${rvNb(r.d[1] * 100)}`;
function rvVerdict(r) {
  const v = rvV(r);
  return v === "best" ? "C'est le coup préféré de l'IA." : v === "gap" ? `Écart net : ${rvPc(r.me.p[0])} de chances de gagner avec ton coup, ${rvPc(r.ia.p[0])} avec celui de l'IA.`
    : v === "petit" ? `Écart trop faible pour compter (${rvPts(r)} points).` : v === "mieux" ? `Ton coup fait mieux que celui que l'IA préférait (${rvPts(r)} points).`
    : `On ne sait pas : l'écart entre les deux coups (${rvPts(r)} points) est sous 2 erreurs types.`;
}
// Ce qui change entre les deux coups, du plus lourd au plus léger : [critère 0-4, camp 0 toi / 1 adverse, écart, en ta faveur ?, étape].
// Compté après la réponse ; à défaut d'écart net là, à la fin du tour. Seulement au-delà de 2 erreurs types.
function rvDiffs(r) {
  if (!r.ia) return [];
  const net = (l, st) => l.map(([m, e], i) => [i >> 1, i & 1, m, m > 0 === !(i & 1), st]).filter((x, i) => Math.abs(x[2]) >= .25 && Math.abs(x[2]) >= 2 * l[i][1]);
  const q = net(r.dq, 1), f = net(r.df, 0);
  return (q.length ? q : f).sort((a, b) => Math.abs(b[2]) * RV_POIDS[b[0]] - Math.abs(a[2]) * RV_POIDS[a[0]]);
}
const rvEtape = r => { const D = rvDiffs(r); return D.length ? D[0][4] : 1; };   // 1 : compté après la réponse, 0 : à la fin du tour
const rvQuand = r => !rvEtape(r) ? "À la fin du tour" : r.tour ? `Après la réponse de ${esc(foe())}` : "Après ton tour suivant";
const rvMin = p => p.replace(/^(Ton|Tu|Les|Aucun|Selon)\b/, x => x.toLowerCase());
function rvPhrases(r) {
  if (!r.ia) return [];
  if (rvV(r) === "eq") return ["Selon les tirages, l'un ou l'autre passe devant."];
  const o = [], n = r.n, A = foe();
  if (Math.abs(r.me.x - r.ia.x) * 5 >= n) o.push(`${A} gagne dans ${r.me.x} tirages sur ${n} après ton coup, dans ${r.ia.x} après celui de l'IA.`);
  if (Math.abs(r.me.g - r.ia.g) * 5 >= n) o.push(`Tu gagnes dans ${r.me.g} tirages sur ${n} après ton coup, dans ${r.ia.g} après celui de l'IA.`);
  const dit = ([c, camp, m]) => { const q = rvNb(Math.abs(m)), u = RV_C[c][(I18N.lang === "en" ? q !== "1" : Math.abs(m) >= 2) ? 1 : 0], s = m > 0 ? "de plus" : "de moins";
    return camp ? `Ton coup laisse à ${A} ${q} ${u} ${s}.` : `Ton coup te laisse ${q} ${u} ${s}.`; };
  const D = rvDiffs(r).filter(x => Math.abs(x[2]) * RV_POIDS[x[0]] >= .15), sens = r.d[0] > 0, pour = D.filter(x => x[3] === sens), contre = D.filter(x => x[3] !== sens);
  o.push(...pour.slice(0, 3 - Math.min(o.length, 1)).map(dit));
  if (contre.length && o.length) o.push(`En échange : ${rvMin(dit(contre[0]))}`);
  if (!o.length) o.push(contre.length || rvV(r) !== "gap" ? "Les deux coups mènent à des positions proches." : "Aucun critère simple n'explique cet écart : il vient de la valeur que l'IA donne aux cartes en jeu.");
  return o;
}

// ---------- vue de la décision (colonne du replay)
const rvRec = (k, rp = RP) => { const j = rp ? rpJ(k, rp) : -1; return j >= 0 && rp.rv ? rp.rv[j] : null; };
function rvBarre(c, cls, nom) {
  const [m, e] = c.p, lo = Math.max(0, m - 2 * e) * 100, hi = Math.min(1, m + 2 * e) * 100;
  return `<div class="rvb ${cls}"><div class="rvbl">${rvArt(c.l)}<span><b><i class="rvk"></i>${nom}</b><span>${esc(cap(c.l))}</span></span></div>
    <div class="rvbt"><span class="rvbf" title="Chances de gagner : ${Math.round(lo)} à ${Math.round(hi)} %"><i style="width:${(m * 100).toFixed(1)}%"></i><u style="left:${lo.toFixed(1)}%;width:${(hi - lo).toFixed(1)}%"></u></span><strong>${rvPc(m)}</strong></div></div>`;
}
function rvPanel(k) {
  const r = rvRec(k); if (!r) return "";
  const v = rvV(r), A = foe(), fin = !rvEtape(r), a = fin ? r.me.f : r.me.q, b = r.ia ? (fin ? r.ia.f : r.ia.q) : null, net = new Set(rvDiffs(r).map(x => x[0] * 2 + x[1]));
  const lig = i => { const M = Math.max(a[i], b[i], .01);
    return `<tr class="${net.has(i) ? "net" : ""}"><th>${RV_TIT[i >> 1]}<small>${i & 1 ? esc(A) : "toi"}</small></th><td><i class="rvm" style="width:${(a[i] / M * 100).toFixed(0)}%"></i><i class="rvi" style="width:${(b[i] / M * 100).toFixed(0)}%"></i></td><td>${rvNb(a[i])}</td><td>${rvNb(b[i])}</td></tr>`; };
  const suite = (c, cls, nom) => `<div class="rvsu ${cls}"><b>${nom}</b><ol>${c.s.map((x, i) => `<li>${esc(cap(rvFin(x)))}</li>`).join("")}</ol>${r.tour ? (c.a.length ? `<div class="small"><span>Réponse la plus fréquente de ${esc(A)}</span></div><ul>${c.a.slice(0, 2).map(([l, q]) => `<li><span>${esc(cap(l))}</span> <span class="small">${q} tirages sur ${r.n}</span></li>`).join("")}</ul>` : `<div class="small">${c.r === r.n ? "Sehuy finit son tour sans rien jouer." : "Réponses trop variées pour en citer une."}</div>`) : ""}</div>`;
  const ord = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], sig = ord.filter(i => net.has(i)), reste = ord.filter(i => !net.has(i));
  const tab = l => `<table class="rvt"><thead><tr><th></th><th></th><th>Toi</th><th>IA</th></tr></thead><tbody>${l.map(lig).join("")}</tbody></table>`;
  const alt = r.alt.length ? `<div class="rvalt"><h4>Autres coups essayés</h4>${r.alt.map(([l, p]) => `<div class="hintrow"><span>${esc(cap(l))}</span><span class="v">${rvPc(p[0])}</span></div>`).join("")}</div>` : "";
  return `<div class="rvd ${v}" id="rvPanel"><div class="rvv" id="rpVerdict">${esc(rvVerdict(r))}</div>
    ${rvBarre(r.me, "me", "Ton coup")}${r.ia ? rvBarre(r.ia, "ia", "Coup de l'IA") : ""}
    ${r.ia ? `<div class="rvp"><h4><span>Pourquoi</span> <small>${rvQuand(r).toLowerCase().replace(foe().toLowerCase(), esc(foe()))}</small></h4>${rvPhrases(r).map(p => `<p>${esc(p)}</p>`).join("")}</div>
      ${sig.length ? `${tab(sig)}` : ""}` : ""}
    ${r.ia ? "" : alt}
    <details class="rvx"${RP.rvx ? " open" : ""}><summary>${r.ia ? "La suite jouée et les autres coups" : "La suite jouée"}</summary>
      ${suite(r.me, "me", "Après ton coup")}${r.ia ? suite(r.ia, "ia", "Après le coup de l'IA") : ""}
      ${r.ia && reste.length ? `<h4>Sans écart net</h4>${tab(reste)}` : ""}
      ${r.ia ? alt : ""}</details>
    <div class="small rvn"><span>Moyenne de ${r.n} tirages des cartes cachées, joués par l'IA de niveau 8 ; trait fin : marge à 95 %. L'IA peut se tromper.</span>${r.eng !== BUILD.engine ? ` <span>Analyse faite avec une version précédente du moteur.</span>` : ""}</div></div>`;
}
const rvFin = x => x === "termine son tour" ? "finir le tour" : x === "ends their turn" ? "end the turn" : x;
// Flèches des deux coups sur le plateau (appelé par drawArrows) : le tien en vert plein, celui de l'IA en violet pointillé.
function rvArrows() {
  if (!RP || RP.pz || RP.fk !== RP.k || (MOBILE.matches && !LAND.matches && !RP.fold)) return "";   // téléphone : le panneau cache le plateau, flèches une fois réduit
  const r = rvRec(RP.k), opts = (RP.f.v.dec || {}).options; if (!r || !opts) return "";
  const un = (i, cls, sens) => {
    const o = opts[i]; if (!o) return "";
    const P = (a, b) => { if (!a || !b || a === b) return ""; const [x1, y1] = centre(a), [x2, y2] = centre(b), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ex = x2 - dx / L * 12, ey = y2 - dy / L * 12, c = sens * Math.min(70, L / 4);
      return `<path class="rva ${cls}" d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${((x1 + ex) / 2 - dy / L * c).toFixed(1)},${((y1 + ey) / 2 + dx / L * c).toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}" marker-end="url(#ah${cls === "me" ? "A" : "R"})"/>`; };
    const z = o.loc !== null && o.loc !== undefined ? zoneEl(o.loc) : null;
    if (o.k === "move") return (o.us || [o.src]).map(u => P(unitEl(u), z)).join("");
    const s = srcEl(o.src), tg = [...(o.t1 || []), ...(o.t2 || [])].map(unitEl).filter(Boolean);
    return tg.map(t => P(s, t)).join("") + (tg.length ? (o.dst && z ? P(tg[0], z) : "") : P(s, z));
  };
  return un(r.me.i, "me", 1) + (r.ia ? un(r.ia.i, "ia", -1) : "");
}

// ---------- courbe des chances
// Points : tes chances APRÈS ton coup, à chaque décision jugée. Aux moments clés, un trait monte jusqu'au coup de l'IA.
function rvPtsList(rp = RP) {
  return Object.entries(rp.rv || {}).map(([j, r]) => ({ j: +j, k: (rp.r.mine[j] || [])[0], r })).filter(x => x.k !== undefined).sort((a, b) => a.k - b.k);
}
const rvCles = L => L.filter(x => rvCle(x.r)).sort((a, b) => a.r.d[0] - b.r.d[0]).slice(0, 6).sort((a, b) => a.k - b.k);
function rvCourbe(w, h, mini) {
  const L = rvPtsList(), n = Math.max(1, RP.r.n - 1), g = mini ? 8 : 42, d = mini ? 8 : 14, ht = mini ? 5 : 26, b = mini ? 5 : 42, X = k => g + k / n * (w - g - d), Y = p => ht + (1 - p) * (h - ht - b);
  const pts = L.map(x => [X(x.k), Y(x.r.me.p[0])]), fini = RP.r.end && (RP.r.end.winner === 0 || RP.r.end.winner === 1) && !(RP.r.desync >= 0 && RP.r.desync !== null);
  if (fini && L.length && !RP.scan) pts.push([X(n), Y(RP.r.end.winner === 0 ? 1 : 0)]);
  const path = pts.map((p, i) => (i ? "L" : "M") + p.map(x => x.toFixed(1)).join(",")).join(""), mid = Y(.5), id = mini ? "m" : "g";
  const aire = pts.length > 1 ? `${path}L${pts[pts.length - 1][0].toFixed(1)},${mid}L${pts[0][0].toFixed(1)},${mid}Z` : "";
  let s = `<defs><clipPath id="rvh${id}"><rect x="0" y="0" width="${w}" height="${mid}"/></clipPath><clipPath id="rvb${id}"><rect x="0" y="${mid}" width="${w}" height="${h}"/></clipPath></defs>`;
  if (!mini) {
    for (const p of [0, .25, .75, 1]) s += `<line class="gr" x1="${g}" x2="${w - d}" y1="${Y(p)}" y2="${Y(p)}"/><text class="ax" x="${g - 8}" y="${Y(p) + 4}" text-anchor="end">${rvPc(p)}</text>`;
    let der = -99;
    for (const l of RP.r.log) { const m = /^(?:Tour|Turn) (\d+)/.exec(l[1]); if (!m) continue; const x = X(l[2]); if (x - der < 26) continue; der = x; s += `<line class="gt" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${ht}" y2="${h - b}"/><text class="ax" x="${(x + 3).toFixed(1)}" y="${h - b + 16}">${m[1]}</text>`; }
    s += `<text class="ax" x="${g - 8}" y="${h - b + 16}" text-anchor="end">Tour</text>`;
  }
  s += `<path class="ah" d="${aire}" clip-path="url(#rvh${id})"/><path class="ab" d="${aire}" clip-path="url(#rvb${id})"/><line class="ref" x1="${g}" x2="${w - d}" y1="${mid}" y2="${mid}"/>`;
  if (!mini) s += `<text class="ax" x="${g - 8}" y="${mid + 4}" text-anchor="end">${rvPc(.5)}</text>` + rvScores().map(([k, i]) => `<circle class="sc${i}" cx="${X(k).toFixed(1)}" cy="${i ? h - 9 : 11}" r="4.5"/>`).join("");
  s += `<path class="li" d="${path}"/>`;
  rvCles(L).forEach((x, i) => { const cx = X(x.k).toFixed(1), y1 = Y(x.r.ia.p[0]), y2 = Y(x.r.me.p[0]);
    s += `<line class="ch" x1="${cx}" x2="${cx}" y1="${y1.toFixed(1)}" y2="${y2.toFixed(1)}"/>` + (mini ? `<circle class="pi" cx="${cx}" cy="${y1.toFixed(1)}" r="2.5"/>` : `<circle class="pi" cx="${cx}" cy="${y1.toFixed(1)}" r="5"/><circle class="pm" cx="${cx}" cy="${y2.toFixed(1)}" r="5"/><text class="no" x="${cx}" y="${(y1 - 11).toFixed(1)}" text-anchor="middle">${i + 1}</text>`); });
  const cur = rvRec(RP.k);
  if (mini) s += `<line class="cu" x1="${X(RP.k).toFixed(1)}" x2="${X(RP.k).toFixed(1)}" y1="0" y2="${h}"/>${cur ? `<circle class="pm" cx="${X(RP.k).toFixed(1)}" cy="${Y(cur.me.p[0]).toFixed(1)}" r="4"/>` : ""}`;
  else s += `<g id="rvCross" visibility="hidden"><line class="cu" y1="${ht}" y2="${h - b}"/><circle class="pm" r="5.5"/></g>`;
  RP.rvg = mini ? RP.rvg : { X, Y, L };
  return `<svg class="rvc${mini ? " rvcm" : ""}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${mini ? "Tes chances de gagner au fil de la partie" : "Tes chances de gagner, décision par décision ; les valeurs sont dans la liste des décisions"}">${s}</svg>`;
}
// étapes où un point est marqué : [étape, camp]
const rvScores = () => RP.r.log.filter(l => LOG_PT.test(l[1])).map(l => { const t = l[1].trim(); const lui = PN[1].length > PN[0].length ? t.startsWith(PN[1] + " ") : !t.startsWith(PN[0] + " "); return [l[2], lui ? 1 : 0]; });   // « Akali (IA) » se teste avant « Akali »

// ---------- vue de la partie (fenêtre)
function rvEtat() { const D = RP.r.mine.filter(rvActe); return { D, faits: rvPtsList().length, vus: RP.rvvu ? RP.rvvu.size : 0 }; }
const rvKeys = (L, C, S) => !L.length ? "" : `<h4>${C.length ? "Les moments qui ont pesé" : S ? "Recherche des moments qui ont pesé…" : "Aucun écart net d'au moins 4 points"}</h4>${C.map((x, i) => `<button class="rvkey" data-rvk="${x.k}"><span class="rvno">${i + 1}</span><span class="rvkt"><b>Tour ${x.r.t}</b><span class="rvkc"><span class="me">${rvArt(x.r.me.l)}<span>${esc(cap(x.r.me.l))}</span></span><span class="ia">${rvArt(x.r.ia.l)}<span>${esc(cap(x.r.ia.l))}</span></span></span><span class="small rvpq"><span>${rvQuand(x.r)} :</span> ${rvPhrases(x.r).slice(0, 2).map((p, i) => `<span>${esc(i ? p : rvMin(p))}</span>`).join(" ")}</span></span><span class="rvkd"><b>${rvPc(x.r.me.p[0])}</b><span>au lieu de ${rvPc(x.r.ia.p[0])}</span></span></button>`).join("")}`;
function rvOpen() {
  if (!RP || RP.pz) return;
  rpStop();
  const S = RP.scan, L = rvPtsList(), C = rvCles(L), { D, vus } = rvEtat(), r = RP.r.end || {}, fait = vus >= D.length, w = r.winner;
  const nb = v => L.filter(x => rvV(x.r) === v).length, score = (r.pts || []).join("-");
  const res = RP.g.result && RP.g.result.conceded ? "Partie concédée" : w === 0 ? "Victoire" : w === 1 ? "Défaite" : "Partie non finie";
  openModal(`<h3>Analyse de la partie</h3><div class="rvsub"><span>${esc(PN[0])} contre ${esc(PN[1])}</span> · <b class="${w === 0 ? "me" : w === 1 ? "op" : ""}">${res} ${esc(score)}</b></div>
    ${S ? `<div class="rvprog"><span id="rvTxt">${S.n ? `Ta décision ${S.i} sur ${S.n}` : "Préparation…"}</span><div class="pzprog"><i style="width:${S.n ? Math.round(S.i / S.n * 100) : 0}%"></i></div><button id="rvStop"${S.stop ? " disabled" : ""}>Arrêter</button></div>` : ""}
    <figure class="rvfig"><figcaption>Tes chances de gagner après chacun de tes coups</figcaption><div class="rvplot" id="rvPlot"></div>
      <div class="rvleg"><span><i class="l"></i>Tes chances</span><span><i class="i"></i>Avec le coup de l'IA</span><span><i class="p0"></i>Tu marques un point</span><span><i class="p1"></i>${esc(foe())} marque un point</span></div></figure>
    <section class="rvkeys" id="rvKeys">${rvKeys(L, C, S)}</section>
    ${L.length && !S ? `<details class="rvtout"><summary>Toutes tes décisions (${L.length})</summary><div class="rvsum small"><span>Coup préféré de l'IA : ${nb("best") + nb("mieux")}</span><span>Non départagés ou écart minime : ${nb("eq") + nb("petit")}</span><span>Écart net : ${nb("gap")}</span></div>
      <table class="rvtab"><thead><tr><th>Tour</th><th>Ton coup</th><th>Chances</th><th>Écart</th></tr></thead><tbody>${L.map(x => `<tr><td>${x.r.t}</td><td><button data-rvk="${x.k}">${esc(cap(x.r.me.l))}</button></td><td>${rvPc(x.r.me.p[0])}</td><td>${{ best: "préféré de l'IA", mieux: "mieux que l'IA", eq: "non départagé", petit: "minime" }[rvV(x.r)] || `−${rvPts(x.r)}`}</td></tr>`).join("")}</tbody></table></details>` : ""}
    <div class="small">Estimation de l'IA de niveau 8 entre deux joueurs de même force, à une dizaine de points près, sans regarder les cartes cachées. Un coup n'est signalé que si l'écart tient sur ${RV_N2} tirages neufs, au-delà de 2 erreurs types. L'IA peut se tromper.</div>
    ${S ? "" : `<div class="big">${fait ? "" : `<button class="main" id="rvRun">${vus ? "Finir l'analyse" : "Lancer l'analyse"}</button>`}<button id="rvVoir">${C.length ? "Voir sur le plateau" : "Revoir la partie"}</button>${fait && L.length ? `<button id="rvRe">Refaire l'analyse</button>` : ""}</div>${vus ? "" : `<div class="small">Environ une minute pour une longue partie, sans quitter cette page.</div>`}`}`, !S);
  $("mbox").classList.add("wide"); $("mbox").classList.add("rvbox");
  rvPlot();
}
// Pendant l'analyse : mise à jour sur place. Redessiner la fenêtre remplaçait « Arrêter » sous le doigt, et le clic se perdait.
function rvMaj(S) {
  if (!$("rvPlot")) return;
  const L = rvPtsList(); $("rvTxt").textContent = `Ta décision ${S.i} sur ${S.n}`; document.querySelector(".rvprog .pzprog i").style.width = Math.round(S.i / S.n * 100) + "%";
  $("rvKeys").innerHTML = rvKeys(L, rvCles(L), S); rvPlot();
}
function rvPlot() {
  const P = $("rvPlot"); if (!P || !RP) return;
  const w = Math.max(260, P.clientWidth), h = MOBILE.matches ? 210 : 280;
  P.innerHTML = rvCourbe(w, h) + `<div class="rvtip" id="rvTip" hidden></div>`;
}
function rvSurvol(e) {
  const P = $("rvPlot"), G = RP && RP.rvg; if (!P || !G || !G.L.length) return null;
  const x = e.clientX - P.getBoundingClientRect().left; let m = G.L[0];
  for (const q of G.L) if (Math.abs(G.X(q.k) - x) < Math.abs(G.X(m.k) - x)) m = q;
  const X = G.X(m.k), Y = G.Y(m.r.me.p[0]), c = $("rvCross"), t = $("rvTip"); if (!c || !t) return m;
  c.setAttribute("visibility", "visible"); c.querySelector("line").setAttribute("x1", X); c.querySelector("line").setAttribute("x2", X); c.querySelector("circle").setAttribute("cx", X); c.querySelector("circle").setAttribute("cy", Y);
  t.innerHTML = `<b>${rvPc(m.r.me.p[0])}</b> <span>Tour ${m.r.t}</span><div>${esc(cap(m.r.me.l))}</div>${rvV(m.r) === "gap" ? `<div class="ia"><span>IA : ${esc(cap(m.r.ia.l))}</span> <b>${rvPc(m.r.ia.p[0])}</b></div>` : ""}`;
  t.hidden = false; const tw = t.offsetWidth; t.style.left = Math.max(0, Math.min(P.clientWidth - tw, X > P.clientWidth / 2 ? X - tw - 12 : X + 12)) + "px"; t.style.top = Math.max(0, Y > P.clientHeight / 2 ? Y - t.offsetHeight - 12 : Y + 12) + "px";
  return m;
}
document.addEventListener("pointermove", e => { if (e.target.closest && e.target.closest("#rvPlot")) rvSurvol(e); else if ($("rvTip") && !$("rvTip").hidden) { $("rvTip").hidden = true; $("rvCross").setAttribute("visibility", "hidden"); } });
addEventListener("resize", () => { if ($("rvPlot")) rvPlot(); });

async function rvScan(refaire) {
  const rp = RP; if (!rp || rp.busy || rp.scan || rp.pz) return;
  if (refaire) { rp.rv = {}; rp.rvvu = new Set(); }
  const D = rp.r.mine.filter(rvActe), S = rp.scan = { i: 0, n: D.length, stop: false }; rp.busy = true; let err = null;
  rvOpen();
  for (const [k] of D) {
    if (S.stop || RP !== rp) break;
    S.i++; const j = rpJ(k, rp); if (rp.rvvu.has(j)) continue;
    try { const r = await rvDecide(rp, k, false); if (r) rp.rv[j] = r; rp.rvvu.add(j); } catch (e) { err = e; console.error(e); break; }
    if (RP === rp) rvMaj(S);
  }
  rp.scan = null; rp.busy = false;
  if (RP !== rp) return;
  rvSave(rp);
  if (err) toast("Analyse arrêtée : " + errTxt(err), "flash");
  if ($("rvPlot")) rvOpen();
  rpCtrl(V);
}
async function rvOne(k) {   // « Analyser ce coup »
  const rp = RP; rp.busy = true; rpCtrl(V);
  try { const r = await rvDecide(rp, k, true), j = rpJ(k, rp); if (r) rp.rv[j] = r; else (rp.rvnul = rp.rvnul || new Set()).add(k); rp.rvvu.add(j); rvSave(rp); }
  catch (e) { if (RP === rp) toast("Analyse impossible : " + errTxt(e), "flash"); }
  rp.busy = false; if (RP === rp) { rpCtrl(V); drawArrows(); }
}
function rvSave(rp) {
  const all = keyRead(REV_KEY); all[rp.g.id] = { at: new Date().toISOString(), vu: [...rp.rvvu], d: rp.rv };
  const ids = Object.keys(all).sort((x, y) => String(all[y].at || "").localeCompare(String(all[x].at || "")));
  for (const id of ids.slice(REV_MAX)) delete all[id];
  if (!keyPut(REV_KEY, all)) toast("Analyse affichée, mais pas gardée (stockage plein ?).", "flash");
}
function rvLoad() {   // une décision dont le coup a changé (partie reprise) n'est pas affichée
  const s = keyRead(REV_KEY)[RP.g.id] || {}; RP.rv = {}; RP.rvvu = new Set();
  for (const [j, r] of Object.entries(isObj(s.d) ? s.d : {})) { const m = RP.mv[j]; if (RP.r.mine[j] && m && m[0] === "act" && rvOk(r) && r.mi === m[1]) { RP.rv[j] = r; RP.rvvu.add(+j); } }
  for (const j of Array.isArray(s.vu) ? s.vu : []) if (Number.isInteger(j) && !(isObj(s.d) && s.d[j])) RP.rvvu.add(j);
}
// Bloc du haut de la barre de lecture : la petite courbe, ou l'invitation à analyser.
const rvTete = () => RP.g.duel || !RP.r.mine.some(rvActe) ? "" : Object.keys(RP.rv).length > 1
  ? `<div class="rvmini" id="rvMini"></div><button id="rvVue">Vue d'ensemble</button>` : `<button class="go" id="rvGo"${RP.busy ? " disabled" : ""}>Analyser la partie</button>`;
function rvMini() { const m = $("rvMini"); if (m && RP) m.innerHTML = rvCourbe(Math.max(120, m.clientWidth), 54, true); }
async function rvPartie(g) { await startReplay(g); if (RP && RP.g === g) { rvOpen(); if (!RP.rvvu.size) rvScan(); } }
document.addEventListener("click", e => {
  const d = e.target.closest("[data-rv]");
  if (d && !d.disabled) { const g = (window.__GAMES || []).find(x => x.id === d.dataset.rv); if (g && !working) { plusClose(); rvPartie(g); } return; }
  if (!RP) return;
  const t = e.target.closest("#rvGo,#rvVue,#rvRun,#rvRe,#rvStop,#rvVoir,[data-rvk],#rvPlot,#rvMini,.rvx > summary"); if (!t) return;
  if (t.matches(".rvx > summary")) { RP.rvx = !t.parentElement.open; return; }
  if (t.id === "rvStop") { if (RP.scan) RP.scan.stop = true; t.disabled = true; return; }
  if (RP.scan) return;
  if (t.id === "rvGo") { rvOpen(); return void rvScan(); }
  if (t.id === "rvVue") return rvOpen();
  if (t.id === "rvRun") return void rvScan();
  if (t.id === "rvRe") return void rvScan(true);
  if (t.id === "rvMini") { const r = t.getBoundingClientRect(); return rpGo(Math.round((e.clientX - r.left - 8) / (r.width - 16) * (RP.r.n - 1))); }
  const C = rvCles(rvPtsList()), k = t.id === "rvVoir" ? (C.length ? C[0].k : RP.k) : t.dataset.rvk !== undefined ? +t.dataset.rvk : e.pointerType === "touch" ? null : (rvSurvol(e) || {}).k;
  if (k === null || k === undefined) return;
  closeModal(); rpGo(k);
});
