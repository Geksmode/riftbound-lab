// ------------------------------------------------------------ revue de partie : jugement d'un tour ou d'un coup, panneau du plateau
// Depuis le 2026-12-28 l'unité est le TOUR ENTIER (demande de l'utilisateur : des enchaînements, pas des instants) ; l'histoire de la
// partie est dans histoire.js. L'IA de la revue est toujours la plus haute de la table (LVL_MAX, décision de l'utilisateur, 2026-12-29). Un
// tour (rvJuge, train.replay_turn) : elle joue le tour à ta place, qu'elle fasse mieux ou non ; puis les deux tours (le tien avec tes réactions et tes
// réponses de la partie, vr = 1 ; à défaut, vr = 0, l'IA les choisit) sont rejoués dans RV_NT
// tirages et suivis jusqu'à trois tours plus loin. Une réponse pendant le tour de Sehuy, ou un coup demandé seul
// (rvDecide, train.replay_judge) suit la même méthode sur un seul coup. Aucune suite n'est
// choisie pour sa note dans ces tirages (règle 2) ; les chances sont étalonnées (`juge::PENTE_JUGE`). Sous 2 erreurs types : « on ne sait
// pas ». Le « pourquoi » compte ce qui se passe dans ces rejeux, rien n'est inventé. Gardé dans ce navigateur (rbt-rev), par numéro de
// décision comme les notes. Fichier inliné par build.sh, style dans revue.css.
const REV_KEY = "rbt-rev", REV_V = 7, REV_MAX = 12, RV_K = 5, RV_N1 = 12, RV_N2 = 24, RV_NT = 48, RV_CLE = .04, RV_MIN = .02;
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
const rvP = ({ k, src, us, loc, t1, t2, dst, mover }) => ({ k, src, us, loc, t1, t2, dst, mover });   // un coup sans son texte ; mover : l'unité alliée qu'un sort déplace (Shuriken Flip)
const rvPasOk = p => isObj(p) && (p.us === null || p.us === undefined || (Array.isArray(p.us) && p.us.every(Number.isInteger))) && ["t1", "t2"].every(x => !p[x] || (Array.isArray(p[x]) && p[x].length < 40)), rvTr = (a, f) => Array.isArray(a) && a.length === 4 && a.every(x => rvDix(x, f));
// « jouer autour » : {p, e, passe, c: [[carte, probabilité, copies non vues, copies du deck, baisse, coup, 0 pendant ton tour | 1 à son tour, casse]]}
const rvAuOk = a => isObj(a) && [a.p, a.e, a.passe].every(Number.isFinite) && Array.isArray(a.c) && a.c.length < 9 && a.c.every(x => Array.isArray(x) && x.length === 8 && typeof x[0] === "string" && typeof x[5] === "string" && [1, 2, 3, 4, 6, 7].every(i => Number.isFinite(x[i])));
const rvOkT = r => !!r && r.tt === 1 && isObj(r.adv) && [r.adv.main, r.adv.cachees].every(Number.isInteger) && rvAuOk((r.me || {}).au) && (r.ia === null || rvAuOk((r.ia || {}).au)) && Array.isArray(r.autres) && r.autres.every(x => Array.isArray(x) && Array.isArray(x[0]) && x[0].every(y => typeof y === "string") && Number.isFinite(x[1]) && rvAuOk(x[2])) && typeof r.sig === "string" && Number.isInteger(r.n) && Number.isInteger(r.t) && [r.me, r.ia].every((c, i) => (i && c === null) || (rvCoup(c) && Array.isArray(c.pas) && c.pas.every(rvPasOk) && rvTr(c.tr, Number.isFinite) && flOk(c.film))) && (r.ia === null || (rvDuo(r.d) && rvDuo(r.dl) && rvTr(r.dt, rvDuo)));

// Deux coups peuvent avoir le même texte (Accelerate payé ou non) : on ajoute ce qui les distingue.
function rvLab(o, opts) {
  const en = I18N.lang === "en"; let l = o.label;
  if (o.k === "end") l = en ? "end the turn" : "finir le tour"; else if (o.k === "pass") l = en ? "pass" : "passer";
  return opts.some(x => x !== o && x.label === o.label) && (o.acc || o.xc) ? l + (o.acc ? (en ? ", paying Accelerate" : ", Accelerate payé") : `, ${o.xc}`) : l;
}
// Illustrations des cartes dont parle un coup, dans l'ordre de son texte (3 au plus) ; rien pour « finir le tour » ou « passer ».
function rvNoms(l) {
  const vus = []; let t = l;
  for (const n of Object.keys(CARDS).sort((a, b) => b.length - a.length)) { const i = t.indexOf(n); if (i < 0) continue; t = t.replaceAll(n, "\u0000".repeat(n.length)); if (CARDS[n].t !== "Battlefield" && ATL[n]) vus.push([i, n]); }
  return vus.sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
const rvArt = l => `<span class="rvart">${rvNoms(l).slice(0, 3).map(n => mini(n)).join("")}</span>`;
// Le jugement d'une décision ; null : un seul coup possible, ou rien à juger.
async function rvDecide(rp, k, solo) {
  const j = rpJ(k, rp), mv = rp.mv[j]; if (j < 0 || !mv || mv[0] !== "act") return null;
  const f = await J(T.replay_frame(k)), opts = (f.v.dec || {}).options || []; if (opts.length < 2 || !opts[mv[1]]) return null;
  // le premier : ce que jouerait l'IA la plus haute de la table ; les suivants : ses autres préférés
  const mi = mv[1], L = ((await J(T.replay_ia(k, RV_K + 1))) || {}).i || [], autres = L.filter(i => i !== mi && opts[i]).slice(0, RV_K);
  if (!L.length) return null;
  const gr = (rp.graine = (rp.graine || 0) + 2), A = await J(T.replay_judge(k, [mi, ...autres], RV_N1, gr)); if (!A) return null;
  const coup = c => { const o = opts[c.i], l = rvLab(o, opts); return { i: c.i, l, p: c.p, s: [l, ...c.suite.slice(1)], a: c.adv, r: c.rien, g: c.gagne, x: c.perdu, f: c.fin, q: c.rep }; };
  const tri = A.c.slice().sort((a, b) => b.p[0] - a.p[0]), base = { mi, eng: BUILD.engine, t: f.v.st.t, main: A.main, tour: A.tour, solo: solo ? 1 : 0 };
  const alt = l => l.slice(0, 4).map(c => [rvLab(opts[c.i], opts), c.p]);
  if (L[0] === mi) return { ...base, n: A.n, me: coup(A.c[0]), ia: null, d: null, df: null, dq: null, alt: alt(tri.filter(c => c.i !== mi)) };
  const B = await J(T.replay_judge(k, [L[0], mi], RV_N2, gr + 1)); if (!B) return null;
  const m = B.c[1];
  return { ...base, n: B.n, me: coup(m), ia: coup(B.c[0]), d: m.d.p, df: m.d.fin, dq: m.d.rep, alt: alt(tri.filter(c => c.i !== mi && c.i !== L[0])) };
}
// Le jugement d'un tour entier ; null : rien à juger.
async function rvJuge(rp, t) {
  const gr = (rp.graine = (rp.graine || 0) + 1), x = await J(T.replay_turn(t.coups[0][0], t.coups, RV_NT, gr)); if (!x) return null;
  const c = q => ({ i: 0, l: q.suite.join(", "), p: q.p, s: q.suite, a: q.adv, r: q.rien, g: q.gagne, x: q.perdu, f: q.fin, q: q.rep, tr: q.traj, film: q.film.map(e => e.pas ? { ...e, pas: e.pas.map(rvP) } : e), au: q.autour,
    pas: q.pas.map(rvP) });
  return { tt: 1, vr: x.vrai ? 1 : 0, sig: rvSig(t), eng: BUILD.engine, t: t.t, n: x.n, main: true, tour: true, me: c(x.moi), ia: x.meme ? null : c(x.ia), d: x.meme ? null : x.moi.d.p, dl: x.meme ? null : x.moi.dloin, dt: x.meme ? null : x.moi.dtraj, mx: x.moi.mieux, ch: x.moi.change, co: x.moi.cout, autres: x.autres, adv: x.adv, alt: [] };
}
const rvSig = t => t.coups.map(c => c[1]).join();
// best : ton coup est le préféré ; nul : même résultat dans tous les tirages ; gap : écart net ; petit : net mais sous 2 points ; mieux : le tien passe devant ; eq : on ne sait pas
function rvV(r) {
  if (!r.ia) return "best";
  const [m, e] = r.d; if (m === 0 && e === 0) return "nul"; if (Math.abs(m) < 2 * e || m === 0) return "eq";
  return m > 0 ? "mieux" : -m < RV_MIN ? "petit" : "gap";
}
const rvCle = r => rvV(r) === "gap" && -r.d[0] >= RV_CLE;
// Un écart de tour ne compte que s'il tient au bout de la suite (trois tours plus loin) : un retard rattrapé n'a pas pesé sur la partie.
const rvTenu = r => rvV(r) === "gap" && (!r.tt || (r.dl[0] <= -RV_MIN && -r.dl[0] >= 2 * r.dl[1]));
const rvPese = r => rvCle(r) && rvTenu(r);
const rvPts = r => `${rvNb(Math.abs(r.d[0]) * 100)} ± ${rvNb(r.d[1] * 100)}`;
function rvVerdict(r) {
  const v = rvV(r);
  if (v === "nul") return r.tt ? `Même résultat avec les deux tours, sur ${r.n} tirages.` : `Même résultat avec les deux coups, sur ${r.n} tirages.`;
  if (r.tt) return v === "best" ? `L'IA de niveau ${LVL_MAX} aurait joué le même tour.` : v === "gap" ? `Écart net de ${rvPts(r)} points : ${rvPc(r.me.p[0])} de chances de gagner avec ton tour, ${rvPc(r.ia.p[0])} avec celui de l'IA.`
    : v === "petit" ? `Écart trop faible pour compter (${rvPts(r)} points).` : v === "mieux" ? `Ton tour fait mieux que celui que l'IA préférait (${rvPts(r)} points).` : `On ne sait pas : l'écart entre les deux tours (${rvPts(r)} points) est sous 2 erreurs types.`;
  return v === "best" ? `L'IA de niveau ${LVL_MAX} aurait joué le même coup.` : v === "gap" ? `Écart net de ${rvPts(r)} points : ${rvPc(r.me.p[0])} de chances de gagner avec ton coup, ${rvPc(r.ia.p[0])} avec celui de l'IA.`
    : v === "petit" ? `Écart trop faible pour compter (${rvPts(r)} points).` : v === "mieux" ? `Ton coup fait mieux que celui que l'IA préférait (${rvPts(r)} points).`
    : `On ne sait pas : l'écart entre les deux coups (${rvPts(r)} points) est sous 2 erreurs types.`;
}
// Sous le verdict d'un tour : dans combien de tirages il fait mieux, et ce que vaut l'annonce d'après `banc_revue` (docs/wiki/pages/revue.md). Le coût
// d'un tour signalé y est juste en moyenne, celui d'un écart passager non ; les autres écarts n'y sont pas mesurés à part.
function rvPrudence(r) {
  const v = rvV(r), o = [], n = r.n; if (!r.tt || v === "best" || v === "nul") return o;
  if (Array.isArray(r.mx) && r.mx.length === 2 && r.mx.every(x => Number.isInteger(x) && x >= 0 && x <= n)) { const [x, y] = r.mx; o.push(x > 1 ? `Ton tour fait mieux dans ${x} tirages sur ${n}.` : x ? `Ton tour fait mieux dans 1 tirage sur ${n}.` : `Ton tour ne fait mieux dans aucun des ${n} tirages.`); if (y) o.push(`Égalité : ${y} sur ${n}.`); }
  if (v !== "eq") o.push(rvPese(r) ? "Juste en moyenne ; sur un tour précis, l'erreur peut dépasser 10 points." : v === "gap" && !rvTenu(r) ? "Écart passager : on ne sait pas s'il coûte des victoires." : "Sur un tour précis, l'erreur peut dépasser 10 points.");
  return o;
}
const rvPrud = r => { const l = rvPrudence(r); return l.length ? `<p class="small rvpr">${l.map(x => `<span>${esc(x)}</span>`).join(" ")}</p>` : ""; };
// « Ce que ça change » (train.replay_turn, `change`) : faits comptés dans plus de la moitié des tirages d'écart, [étape, "b" battlefield tenu | "u" unité
// partie, camp, nom, place | exemplaires, fois avec ton tour, fois avec celui de l'IA], le plus grand écart d'abord. Trois au plus dans le sens du
// verdict, les battlefields d'abord, puis le plus fort qui va dans l'autre sens. Rend [fait, contraire ?].
const rvFaitOk = f => Array.isArray(f) && f.length === 7 && (f[0] === 0 || f[0] === 1) && (f[1] === "b" || f[1] === "u") && (f[2] === 0 || f[2] === 1) && typeof f[3] === "string" && [4, 5, 6].every(i => Number.isInteger(f[i]) && f[i] >= 0);
function rvChange(r) {
  const L = r.ia && Array.isArray(r.ch) && r.ch.length < 99 && r.ch.every(rvFaitOk) ? r.ch : []; if (!L.length) return [];
  const bon = f => f[5] > f[6] === (f[1] === "b" ? !f[2] : !!f[2]), T = L.slice().sort((a, b) => (a[1] === "u") - (b[1] === "u") || b[0] - a[0]);
  const sens = ["gap", "petit", "mieux"].includes(rvV(r)) ? r.d[0] > 0 : bon(L[0]), contre = L.find(f => bon(f) !== sens);
  return [...T.filter(f => bon(f) === sens).slice(0, 3).map(f => [f, false]), ...(contre ? [[contre, true]] : [])];
}
function rvFait([, sorte, camp, nom, k, a, b]) {
  const A = foe(), z = (RP.ft && RP.ft.bfs[k]) || nom, q = `${a} fois avec ton tour, ${b} fois avec celui de l'IA.`;
  return sorte === "b" ? (camp ? `${A} tient ${z} : ${q}` : `Tu tiens ${z} : ${q}`)
    : k > 1 ? (camp ? `Une des unités ${nom} de ${A} n'est plus sur le plateau : ${q}` : `Une de tes unités ${nom} n'est plus sur le plateau : ${q}`) : camp ? `L'unité ${nom} de ${A} n'est plus sur le plateau : ${q}` : `Ton unité ${nom} n'est plus sur le plateau : ${q}`;
}
const rvFaitsHTML = r => { const L = rvChange(r); return [1, 0].map(e => { const l = L.filter(x => x[0][0] === e); return l.length ? `<div class="rvcc"><b>${esc(e ? `Ce que ça change après la réponse de ${foe()}, sur ${r.n} tirages` : `Ce que ça change au début du tour de ${foe()}, sur ${r.n} tirages`)}</b>${l.map(([f, inv]) => `<p>${inv ? "<i>À l'inverse</i> " : ""}<span>${esc(rvFait(f))}</span></p>`).join("")}</div>` : ""; }).join(""); };
// « Le coup qui coûte » (train.replay_turn, `cout`) d'un tour signalé : {i : rang dans ta suite, moi, ia : les deux coups, d : [écart, erreur type]}, ou null
const rvCout = r => { const c = r.co; return r.ia && rvPese(r) && isObj(c) && Number.isInteger(c.i) && c.i >= 0 && typeof c.moi === "string" && typeof c.ia === "string" && rvDuo(c.d) ? c : null; };
const rvCoutHTML = r => { const c = rvCout(r); return c ? `<p class="rvco"><b>Le coup qui coûte :</b> <span>${esc(rvFin(c.moi))}</span>. <span>À cet endroit, l'IA joue :</span> <span>${esc(rvFin(c.ia))}</span>. <span>Si elle finit aussi ton tour : ${rvNb(c.d[0] * 100)} ± ${rvNb(c.d[1] * 100)} points de mieux.</span></p>` : ""; };
const RV_COUT = "Le coup qui coûte";
// Ce qui change entre les deux, du plus lourd au plus léger : [critère 0-4, camp 0 toi / 1 adverse, écart, en ta faveur ?, étape]. Un tour se
// regarde d'abord au bout de la suite (étape 3), puis après la réponse (1), puis à la fin du tour (0). Au-delà de 2 erreurs types.
function rvDiffs(r) {
  if (!r.ia) return [];
  const net = (l, st) => l.map(([m, e], i) => [i >> 1, i & 1, m, m > 0 === !(i & 1), st]).filter((x, i) => Math.abs(x[2]) >= .25 && Math.abs(x[2]) >= 2 * l[i][1] && Math.abs(x[2]) * RV_POIDS[x[0]] >= .15);
  const E = r.tt ? [[r.dt[3], 3], [r.dt[1], 1], [r.dt[0], 0]] : [[r.dq, 1], [r.df, 0]], sens = r.d[0] > 0;
  // la première étape où quelque chose va dans le sens de l'écart ; à défaut, la première où quelque chose change
  const D = E.map(([l, st]) => net(l, st)), q = D.find(l => l.some(x => x[3] === sens)) || D.find(l => l.length) || [];
  return q.sort((a, b) => Math.abs(b[2]) * RV_POIDS[b[0]] - Math.abs(a[2]) * RV_POIDS[a[0]]);
}
const rvEtape = r => { const D = rvDiffs(r); return D.length ? D[0][4] : 1; };
const rvQuand = r => { const e = rvEtape(r); return e === 3 ? `À la fin du tour ${r.t + 3}` : !e ? "À la fin du tour" : r.tour ? `Après la réponse de ${esc(foe())}` : "Après ton tour suivant"; };
// L'écart d'un tour tient-il au bout de la suite ?
function rvTient(r) {
  if (!r.tt || !r.ia) return "";
  const [m, e] = r.dl, net = Math.abs(m) >= 2 * e && Math.abs(m) >= RV_MIN;
  return net && m < 0 ? `L'écart se voit encore à la fin du tour ${r.t + 3}, avec tes vraies pioches.` : net ? `À la fin du tour ${r.t + 3}, ta suite repasse devant.` : `À la fin du tour ${r.t + 3}, l'écart ne se voit plus nettement.`;
}
const rvMin = p => p.replace(/^(Ton|Tu|Les|Aucun|Selon)\b/, x => x.toLowerCase());
function rvPhrases(r) {
  if (!r.ia) return [];
  if (rvV(r) === "nul") return ["Aucun tirage ne les départage."];
  if (rvV(r) === "eq") return ["Selon les tirages, l'un ou l'autre passe devant."];
  const o = [], n = r.n, A = foe(), Q = r.tt ? "tour" : "coup";
  const D = rvDiffs(r), sens = r.d[0] > 0, bout = r.tt && rvEtape(r) === 3;
  // parties finies avant ou pendant la réponse adverse : dites seulement si elles vont dans le sens de l'écart, et à la bonne étape
  if (!bout && Math.abs(r.me.x - r.ia.x) * 5 >= n && r.me.x < r.ia.x === sens) o.push(`${A} gagne dans ${r.me.x} tirages sur ${n} après ton ${Q}, dans ${r.ia.x} après celui de l'IA.`);
  if (!bout && Math.abs(r.me.g - r.ia.g) * 5 >= n && r.me.g > r.ia.g === sens) o.push(`Tu gagnes dans ${r.me.g} tirages sur ${n} après ton ${Q}, dans ${r.ia.g} après celui de l'IA.`);
  const dit = ([c, camp, m]) => { const q = rvNb(Math.abs(m)), u = RV_C[c][(I18N.lang === "en" ? q !== "1" : Math.abs(m) >= 2) ? 1 : 0], s = m > 0 ? "de plus" : "de moins";
    return camp ? `Ton ${Q} laisse à ${A} ${q} ${u} ${s}.` : `Ton ${Q} te laisse ${q} ${u} ${s}.`; };
  const pour = D.filter(x => x[3] === sens), contre = D.filter(x => x[3] !== sens);
  o.push(...pour.slice(0, 3 - Math.min(o.length, 1)).map(dit));
  if (contre.length && o.length) o.push(`En échange : ${rvMin(dit(contre[0]))}`);
  if (!o.length) o.push(contre.length || rvV(r) !== "gap" ? "Les deux mènent à des positions proches." : "Aucun critère simple ne montre cet écart : c'est l'estimation de l'IA sur l'ensemble de la position.");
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
  return `<div class="rvd ${v}" id="rvPanel">${rvTourDe(k) ? `<h4>Ce coup seul</h4>` : ""}<div class="rvv" id="rpVerdict">${esc(rvVerdict(r))}</div>
    ${rvBarre(r.me, "me", "Ton coup")}${r.ia ? rvBarre(r.ia, "ia", "Coup de l'IA") : ""}
    ${r.ia ? `<div class="rvp"><h4><span>Pourquoi</span> <small>${rvQuand(r).toLowerCase().replace(foe().toLowerCase(), esc(foe()))}</small></h4>${rvPhrases(r).map(p => `<p>${esc(p)}</p>`).join("")}</div>
      ${sig.length ? `${tab(sig)}` : ""}` : ""}
    ${r.ia ? "" : alt}
    <details class="rvx"${RP.rvx ? " open" : ""}><summary>${r.ia ? "La suite jouée et les autres coups" : "La suite jouée"}</summary>
      ${suite(r.me, "me", "Après ton coup")}${r.ia ? suite(r.ia, "ia", "Après le coup de l'IA") : ""}
      ${r.ia && reste.length ? `<h4>Sans écart net</h4>${tab(reste)}` : ""}
      ${r.ia ? alt : ""}</details>
    <div class="small rvn"><span>Moyenne de ${r.n} tirages des cartes cachées, joués par l'IA de niveau ${LVL_MAX} ; trait fin : marge due aux cartes cachées. L'IA peut se tromper.</span>${r.eng !== BUILD.engine ? ` <span>Analyse faite avec une version précédente du moteur.</span>` : ""}</div></div>`;
}
const rvFin = x => x === "termine son tour" ? "finir le tour" : x === "ends their turn" ? "end the turn" : x;
// Panneau d'un tour : les deux suites pas à pas, ce que chacune donne jusqu'à trois tours plus loin, et pourquoi. L'écran partagé (duo.js)
// montre déjà le verdict, les chances et les coups : quand il est ouvert, le panneau ne les répète pas.
function rvTraj(r) {
  const w = 300, h = 58, g = 6, d = 44, X = i => g + i * (w - g - d) / 3;
  return [["Avance en points", 0], ["Avance en battlefields", 2], ["Avance en unités", 4]].map(([nom, c]) => {
    const s = q => q.tr.map(e => e[c] - e[c + 1]), a = s(r.me), b = s(r.ia), lo = Math.min(0, ...a, ...b), hi = Math.max(0, ...a, ...b), k = Math.max(1, hi - lo), Y = v => 7 + (1 - (v - lo) / k) * (h - 16), P = v => v.map((x, i) => (i ? "L" : "M") + X(i).toFixed(1) + "," + Y(x).toFixed(1)).join(""), sg = v => (v > .05 ? "+" : "") + rvNb(v);
    let ya = Y(a[3]), yb = Y(b[3]); if (Math.abs(ya - yb) < 13) { const m = Math.min(h - 13, Math.max(13, (ya + yb) / 2)), u = a[3] >= b[3] ? -1 : 1; ya = m + u * 6.5; yb = m - u * 6.5; }
    return `<div class="rvtj"><b>${nom}</b><svg class="rvc" viewBox="0 0 ${w} ${h}" role="img" aria-label="${nom}"><line class="ref" x1="${g}" x2="${w - d}" y1="${Y(0)}" y2="${Y(0)}"/><path class="li ia" d="${P(b)}"/><path class="li" d="${P(a)}"/><circle class="pi" cx="${X(3)}" cy="${Y(b[3]).toFixed(1)}" r="4"/><circle class="pm" cx="${X(3)}" cy="${Y(a[3]).toFixed(1)}" r="4"/><text x="${w - d + 9}" y="${ya + 4}">${sg(a[3])}</text><text class="ia" x="${w - d + 9}" y="${yb + 4}">${sg(b[3])}</text></svg></div>`; }).join("")
    + `<div class="rvtx">${[0, 1, 2, 3].map(i => `<span>Tour ${r.t + i}</span>`).join("")}</div>`;
}
function rvPanelTour(k) {
  const t = rvTourDe(k), r = rvJugTour(t); if (!r) return "";
  const v = rvV(r), ici = t.coups.findIndex(c => c[0] === k), cout = rvCout(r), pas = (c, cls, nom, cur) => `<div class="rvsu ${cls}"><b>${nom}</b><ol>${c.s.map((x, i) => `<li${i === cur ? ' class="ici"' : ""}><span>${esc(cap(rvFin(x)))}</span>${cout && cls === "me" && i === cout.i && x === cout.moi ? ` <em class="rvcm">${RV_COUT}</em>` : ""}</li>`).join("")}</ol></div>`;
  return `<div class="rvd ${v}" id="rvTour"><h4><span>Ton tour ${r.t}, en entier</span></h4>${duoTour() ? "" : `<div class="rvv">${esc(rvVerdict(r))}</div>${rvPrud(r)}${rvCoutHTML(r)}${rvFaitsHTML(r)}
    ${!r.ia ? "" : duoPret(t) ? `<button id="duoOui">Comparer les deux tours</button>` : ici ? "" : `<div class="rvre"><p>Relance l'analyse pour voir les deux tours coup par coup.</p><button id="rvRe"${RP.busy ? " disabled" : ""}>Refaire l'analyse</button></div>`}
    ${rvBarre({ ...r.me, l: "" }, "me", "Ton tour")}${r.ia ? rvBarre({ ...r.ia, l: "" }, "ia", "Le tour de l'IA") : ""}
    ${duoAussi(t)}<div class="rvpas">${pas({ s: r.me.s.slice(0, t.coups.length) }, "me", "Ce que tu as joué", r.me.s.length >= t.coups.length ? ici : -1)}${r.ia ? pas(r.ia, "ia", `Ce que l'IA de niveau ${LVL_MAX} aurait joué`, -1) : ""}</div>`}
    ${r.ia ? `<div class="rvp"><h4><span>Où ça mène</span> <small>${rvQuand(r).replace(/^./, x => x.toLowerCase())}</small></h4>${rvPhrases(r).map(p => `<p>${esc(p)}</p>`).join("")}<p>${rvTient(r)}</p></div>${rvTraj(r)}` : ""}
    <div class="small rvn"><span>Moyenne de ${r.n} tirages des cartes cachées ; après le tour, l'IA joue les deux camps.</span>${duoTour() ? "" : ` <span>Trait fin : marge due aux cartes cachées.</span>`}${r.eng !== BUILD.engine ? ` <span>Analyse faite avec une version précédente du moteur.</span>` : ""}</div></div>`;
}
// Flèches sur le plateau (appelé par drawArrows) : le coup que tu joues à cette étape, en vert plein. Un coup analysé seul montre aussi celui de
// l'IA, en violet pointillé. Les deux tours entiers ne se dessinent plus ici (illisible, retour de l'utilisateur) : voir duo.js.
function rvArrows() {
  if (!RP || RP.pz || RP.fk !== RP.k || !RP.f || (MOBILE.matches && !LAND.matches && !RP.fold)) return "";   // téléphone : le panneau cache le plateau, flèches une fois réduit
  const un = (o, cls, sens) => {
    if (!o) return "";
    const P = (a, b) => { if (!a || !b || a === b) return ""; const [x1, y1] = centre(a), [x2, y2] = centre(b), dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ex = x2 - dx / L * 12, ey = y2 - dy / L * 12, c = sens * Math.min(70, L / 4), qx = (x1 + ex) / 2 - dy / L * c, qy = (y1 + ey) / 2 + dx / L * c;
      return `<path class="rva ${cls}" d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${qx.toFixed(1)},${qy.toFixed(1)} ${ex.toFixed(1)},${ey.toFixed(1)}" marker-end="url(#ah${cls === "me" ? "A" : "R"})"/>`; };
    const z = o.loc !== null && o.loc !== undefined ? zoneEl(o.loc) : null;
    if (o.k === "move") return (o.us || [o.src]).map(u => P(unitEl(u), z)).join("");
    const s = o.src === null || o.src === undefined ? null : srcEl(o.src), tg = [...(o.t1 || []), ...(o.t2 || [])].map(unitEl).filter(Boolean);
    const mv = o.mover === null || o.mover === undefined ? null : unitEl(o.mover); if (mv) return tg.map(t => P(s, t)).join("") + P(mv, z);   // Shuriken Flip : c'est l'unité alliée qui bouge
    return tg.map(t => P(s, t)).join("") + (tg.length ? (o.dst && z ? P(tg[0], z) : "") : P(s, z));
  };
  const r = rvRec(RP.k), opts = (RP.f.v.dec || {}).options || [];
  if (r) return un(opts[r.me.i], "me", 1) + (r.ia ? un(opts[r.ia.i], "ia", -1) : "");
  const t = rvTourDe(RP.k), q = rvJugTour(t); if (!q) return "";
  return un(q.me.pas[t.coups.findIndex(c => c[0] === RP.k)], "me", 1);
}

// Repères de la frise du replay : tes tours à écart net, tes réponses, et les coups analysés à la demande
function rvReperes() {
  const o = [];
  if (RP.ft) for (const t of RP.ft.T) { const r = rvJugTour(t); if (r && rvPese(r)) o.push({ k: t.coups[0][0], t: `Tour ${r.t} : ${rvMin(rvVerdict(r))}` }); }
  for (const [j, r] of Object.entries(RP.rv)) if (RP.r.mine[j] && (r.solo || rvCle(r))) o.push({ k: RP.r.mine[j][0], t: rvVerdict(r) });
  return o;
}

// Une étape de l'analyse (rvTaches) : un tour entier, ou une réponse
async function rvUne(rp, x) { const r = x.reac ? await rvDecide(rp, x.k, false) : await rvJuge(rp, x.t); if (r) (x.reac ? rp.rv : rp.rt)[x.j] = r; rp.rvvu.add(x.j); }
async function rvScan(refaire) {
  const rp = RP; if (!rp || rp.busy || rp.scan || rp.pz) return;
  rp.busy = true; await rvFaits(rp); if (RP !== rp) return;
  if (refaire) { rp.rv = {}; rp.rt = {}; rp.rvvu = new Set(); }
  const D = rvTaches(rp), S = rp.scan = { i: 0, n: D.length, stop: false }; let err = null;
  await rvOpen();
  for (const x of D) {
    if (S.stop || RP !== rp) break;
    S.i++; if (rp.rvvu.has(x.j)) continue;
    try { await rvUne(rp, x); } catch (e) { err = e; console.error(e); break; }
    if (RP === rp) rvMaj(S);
  }
  rp.scan = null; rp.busy = false; rp.fl = undefined;   // la scène s'ouvre sur le premier tour coûteux
  if (RP !== rp) return;
  rvSave(rp);
  if (err) toast("Analyse arrêtée : " + errTxt(err), "flash");
  if ($("rvPlot")) await rvOpen();
  rpCtrl(V);
}
async function rvOne(k) {   // « Analyser ce coup »
  const rp = RP; rp.busy = true; rpCtrl(V);
  try { const r = await rvDecide(rp, k, true), j = rpJ(k, rp); if (r) rp.rv[j] = r; else (rp.rvnul = rp.rvnul || new Set()).add(k); if (r && !r.main) rp.rvvu.add(j); rvSave(rp); }
  catch (e) { if (RP === rp) toast("Analyse impossible : " + errTxt(e), "flash"); }
  rp.busy = false; if (RP === rp) { rpCtrl(V); drawArrows(); }
}
function rvSave(rp) {
  const c = coutDe(rp), a = !c || coutGarde(rp.g.id, c), b = rvEcrit(rp);   // le résumé pour le Bilan d'abord : il pèse cent fois moins que l'analyse
  if (!a) toast(b ? "Stockage plein : cette partie n'est pas comptée dans « Ce qui te coûte »." : "Stockage plein : ni l'analyse, ni son résumé pour le Bilan ne sont gardés.", "flash");
  else if (!b) toast("Analyse affichée, mais pas gardée (stockage plein ?).", "flash");
}
function rvEcrit(rp) {
  const all = keyRead(REV_KEY); all[rp.g.id] = { v: REV_V, at: new Date().toISOString(), vu: [...rp.rvvu], d: rp.rv, tt: rp.rt };
  const ids = Object.keys(all).sort((x, y) => String(all[y].at || "").localeCompare(String(all[x].at || "")));
  for (const id of ids.slice(REV_MAX)) delete all[id];
  return keyPut(REV_KEY, all);
}
// Un coup ou un tour qui a changé (partie reprise) n'est pas affiché. Les revues sans film (avant la version 3), aux pioches inventées (3) sans « jouer autour » (4) jugées par le niveau 8 (5) ou où l'IA choisissait tes réactions (6) sont à refaire :
// rien n'en est gardé, pour ne pas mêler deux juges.
function rvLoad(rp = RP) {
  const s = keyRead(REV_KEY)[rp.g.id] || {}, d = isObj(s.d) ? s.d : {}, tt = isObj(s.tt) ? s.tt : {}; rp.rv = {}; rp.rt = {}; rp.rvvu = new Set();
  for (const [j, r] of Object.entries(d)) { const m = rp.mv[j]; if (rp.r.mine[j] && m && m[0] === "act" && rvOk(r) && r.mi === m[1] && s.v === REV_V) { rp.rv[j] = r; if (r.main === false) rp.rvvu.add(+j); } }
  if (s.v !== REV_V) return;   // avant : pas de film, des pioches inventées, pas de « jouer autour », l'ancien juge ou tes réactions choisies par l'IA ; l'analyse est à relancer
  for (const [j, r] of Object.entries(tt)) if (rp.r.mine[j] && rvOkT(r)) rp.rt[j] = r;
  for (const j of Array.isArray(s.vu) ? s.vu : []) if (Number.isInteger(j) && !d[j] && !tt[j]) rp.rvvu.add(j);
  if (Object.keys(rp.rt).length) rvFaits(rp).then(() => { if (RP === rp && V && rp.f && !rp.scan) { rpCtrl(V); drawArrows(); } }).catch(e => console.error(e));
}
// après la lecture des faits : un tour gardé n'est repris que si ses coups sont toujours les mêmes
function rvTri(rp) { for (const [j, r] of Object.entries(rp.rt)) { const t = rp.ft.T.find(x => x.j === +j); if (t && rvSig(t) === r.sig && t.coups.length === r.me.pas.length) rp.rvvu.add(+j); else delete rp.rt[j]; } }
// Bloc du haut de la barre de lecture : la petite courbe, ou l'invitation à analyser.
const rvPrete = () => !!RP.ft && rvSuiteP().length > 1;
const rvTete = () => RP.g.duel || !RP.r.mine.some(rvActe) ? "" : rvPrete()
  ? `<div class="rvmini" id="rvMini"></div><button id="rvVue">L'histoire de la partie</button>` : `<button class="go" id="rvGo"${RP.busy ? " disabled" : ""}>Analyser la partie</button>`;
function rvMini() { const m = $("rvMini"); if (m && RP) m.innerHTML = rvMiniC(Math.max(120, m.clientWidth), 54); }
async function rvPartie(g) { await startReplay(g); const rp = RP; if (!rp || rp.g !== g) return; await rvOpen(); if (RP === rp && !Object.keys(rp.rt).length) rvScan(); }
document.addEventListener("click", e => {
  const d = e.target.closest("[data-rv]");
  if (d && !d.disabled) { const g = (window.__GAMES || []).find(x => x.id === d.dataset.rv); if (g && !working) { plusClose(); rvPartie(g); } return; }
  if (!RP) return;
  const t = e.target.closest("#rvGo,#rvVue,#rvRun,#rvRe,#rvStop,#rvVoir,[data-rvk],#rvPlot,#rvMini,.rvx > summary"); if (!t) return;
  if (t.matches(".rvx > summary")) { RP.rvx = !t.parentElement.open; return; }
  if (t.id === "rvStop") { if (RP.scan) RP.scan.stop = true; t.disabled = true; return; }
  if (RP.scan) return;
  if (t.id === "rvGo") return void rvScan();
  if (t.id === "rvVue") return void rvOpen();
  if (t.id === "rvRun") return void rvScan();
  if (t.id === "rvRe") return void rvScan(true);
  if (t.id === "rvMini") { const r = t.getBoundingClientRect(); return rpGo(Math.round((e.clientX - r.left - 8) / (r.width - 16) * (RP.r.n - 1))); }
  if (t.id === "rvPlot") { const x = rvCol(e); if (x !== null) { flStop(); flVa(x); } return; }   // la courbe pilote la scène
  const k = t.id === "rvVoir" ? RP.k : t.dataset.rvk !== undefined ? +t.dataset.rvk : null;
  if (k === null || k === undefined) return;
  const T = rvTourDe(k); if (T && RP.duoNon && T.coups[0][0] === k) RP.duoNon.delete(T.j);   // « Voir les deux tours » les rouvre
  closeModal(); rpGo(k);
});

// ------------------------------------------------------------ « Ce qui te coûte » (menu « Bilan », 2026-12-30) : les tours signalés de toutes tes
// parties analysées. À la fin d'une analyse, un résumé court par partie est gardé à part (rbt-cout), au-delà des REV_MAX analyses complètes :
// { v, ia, eng : juge et moteur de l'analyse, jamais mêlés | at | nf : 1 si le rejeu s'écarte de la partie, alors pas comptée | n : tours jugés |
//   t : [[tour, points perdus]], comme affichés par l'analyse | r : pareil pour tes réponses, dont le coût n'est pas vérifié }.
// Toujours tous les champs : une restauration complète un objet champ par champ, et mêlerait sinon deux analyses.
const COUT_KEY = "rbt-cout", COUT_MIN = 5;   // sous COUT_MIN parties, l'erreur type ne veut encore rien dire
let COUTJ = null, COUTL = [];   // juge montré s'il y en a plusieurs ; parties affichées qui restent à analyser
const coutOk = c => isObj(c) && [c.v, c.ia, c.nf, c.n].every(Number.isInteger) && typeof c.eng === "string" && typeof c.at === "string" && [c.t, c.r].every(l => Array.isArray(l) && l.length < 200 && l.every(x => Array.isArray(x) && x.length === 2 && x.every(y => Number.isInteger(y) && y >= 0) && x[0] > 0));
const rvFidele = ({ r, g }) => (r.desync === null || r.desync === undefined) && (r.same || !!(g.result && g.result.conceded && String(r.end.pts) === String(g.result.pts)));
function coutDe(rp) {   // null : rien à garder (partie que le Bilan ne compte pas, analyse incomplète ou faite par deux moteurs)
  if (!gameSummary(rp.g)) return null;
  const c = { v: REV_V, ia: LVL_MAX, eng: String(BUILD.engine), at: new Date().toISOString(), nf: 0, n: 0, t: [], r: [] };
  if (!rvFidele(rp)) return { ...c, nf: 1 };
  if (!rp.ft) return null;
  const D = rvTaches(rp), E = [...new Set(D.map(x => (x.reac ? rp.rv : rp.rt)[x.j]).filter(Boolean).map(r => String(r.eng)))];
  if (E.length > 1 || D.some(x => !rp.rvvu.has(x.j))) return null;
  const S = rvSuiteP(rp);
  return { ...c, eng: E[0] || c.eng, n: S.length, t: S.filter(q => rvPese(q.r)).map(q => [q.t.t, flPerte(q.r)]), r: rp.ft.T.flatMap(t => rvReacs(t, rp).map(x => [t.t, flPerte(x.r)])) };
}
function coutGarde(id, c) {
  const all = keyRead(COUT_KEY); if (c.nf && coutOk(all[id]) && !all[id].nf) return true;   // déjà comptée quand le moteur la rejouait encore
  all[id] = c; return keyPut(COUT_KEY, all);
}
function coutPurge(gs) { const all = keyRead(COUT_KEY), la = new Set(gs.map(g => g.id)), x = Object.keys(all).filter(id => !la.has(id)); if (x.length) { for (const id of x) delete all[id]; keyPut(COUT_KEY, all); } }   // partie effacée : son résumé aussi
const coutMoy = l => { const n = l.length, m = l.reduce((s, x) => s + x, 0) / n; return [m, n > 1 ? Math.sqrt(l.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1) / n) : 0]; };
// l : points perdus, partie par partie. Moyenne ± erreur type entre parties, ou « on ne sait pas » sous 2 erreurs types (règle 2)
function coutTxt(l, sur = "") { const [m, s] = coutMoy(l); return l.length < COUT_MIN || (m > 0 && m < 2 * s) ? "on ne sait pas" : m > 0 ? `${rvNb(m)} ± ${rvNb(s)} par partie${sur}` : "aucun tour coûteux"; }
const coutPts = n => n > 1 ? `${n} points` : `${n} point`, coutPar = n => n > 1 ? `${n} parties` : `${n} partie`;
function coutBloc(nom, l, sur, ouvert) {   // un adversaire : son total, puis tour par tour (le tien et celui de Sehuy ensemble, pour ne pas dépendre de qui commence)
  const som = a => a.reduce((s, x) => s + x[1], 0), P = l.map(c => som(c.t)), tot = P.reduce((s, x) => s + x, 0), k = l.reduce((s, c) => s + c.t.length, 0), R = new Map();
  l.forEach((c, i) => { for (const [t, p] of c.t) { const r = Math.ceil(t / 2); if (!R.has(r)) R.set(r, l.map(() => 0)); R.get(r)[i] += p; } });
  const T_ = [...R].sort((a, b) => a[0] - b[0]).map(([r, x]) => [r, x, x.reduce((s, y) => s + y, 0)]), max = Math.max(1, ...T_.map(x => x[2]));
  return `<details class="coutd" data-k="${esc(nom)}" data-n="${l.length}" data-pts="${tot}"${ouvert ? " open" : ""}><summary><span class="bn">${esc(nom)}</span><span class="bs">${coutPar(l.length)} · ${coutPts(tot)}</span>${sur ? `<span class="bilv">${coutTxt(P)}</span>` : ""}<span class="bilsub">Tours coûteux : ${k} sur ${l.reduce((s, c) => s + c.n, 0)} jugés</span></summary>
    ${T_.map(([r, x, p]) => `<div class="coutr" data-r="${r}" data-pts="${p}"><span>Tours ${2 * r - 1} et ${2 * r}</span><i><b style="width:${(p / max * 100).toFixed(1)}%"></b></i><span class="bs">${coutPts(p)} en ${coutPar(x.filter(Boolean).length)}</span>${sur ? `<span class="bilv">${coutTxt(x, `, sur ${l.length} parties`)}</span>` : ""}</div>`).join("")}</details>`;
}
// gs : les parties que le Bilan affiche ; sur : un seul niveau et une seule version de Sehuy, sinon des comptes sans verdict
function coutHTML(gs, sur) {
  const C = keyRead(COUT_KEY), vu = gs.filter(g => coutOk(C[g.id])), reste = gs.filter(g => !coutOk(C[g.id])), bons = vu.map(g => [g, C[g.id]]).filter(([, c]) => !c.nf && c.n), nf = vu.filter(g => C[g.id].nf).length, vide = vu.length - nf - bons.length;
  COUTL = reste.filter(g => Array.isArray(g.moves)).sort((a, b) => String(b.updated || b.started || "").localeCompare(String(a.updated || a.started || "")));
  const cle = c => `${c.v}|${c.ia}|${c.eng}`, J_ = compte(bons.map(([, c]) => c).sort((a, b) => b.at.localeCompare(a.at)).map(cle)), j = J_.some(x => x[0] === COUTJ) ? COUTJ : (J_[0] || [])[0], P = bons.filter(([, c]) => cle(c) === j), adv = new Map();
  for (const [g, c] of P) { const n = String((g.names || [])[1] || "?"); adv.set(n, [...(adv.get(n) || []), c]); }
  const som = l => l.reduce((s, c) => s + c.t.reduce((x, y) => x + y[1], 0), 0), A = [...adv].sort((a, b) => som(b[1]) - som(a[1]) || a[0].localeCompare(b[0])), rep = P.flatMap(([, c]) => c.r);
  return `<div class="mcard" id="bilCout"><div class="t">Ce qui te coûte</div>
    <div class="small">Points de chances perdus sur tes tours où l'IA la plus haute fait nettement mieux que toi.</div>
    ${J_.length > 1 ? `<div class="htrow" role="group" aria-label="Version de l'analyse">${J_.map(([k, n]) => `<button data-coutj="${esc(k)}" aria-pressed="${k === j}">Analyse ${esc(k.split("|")[2].slice(0, 6))} (${n})</button>`).join("")}</div><div class="small">Deux versions du moteur ne se mêlent pas : choisis celle à regarder.</div>` : ""}
    ${P.length ? (A.length > 1 ? coutBloc("Toutes ces parties", P.map(x => x[1]), sur, true) : "") + A.map(([n, l]) => coutBloc(n, l, sur, A.length < 2)).join("") : `<div class="small" id="coutNon">Aucune partie analysée ici pour l'instant.</div>`}
    ${rep.length ? `<div class="small" id="coutRep">Tes réponses pendant les tours de Sehuy, à part : ${coutPts(rep.reduce((s, x) => s + x[1], 0))} en ${rep.length}. Coût pas vérifié en parties.</div>` : ""}
    <div class="small" id="coutEtat">${[P.length ? (sur ? `± : erreur type entre parties. Sous 2 erreurs types, ou sous ${COUT_MIN} parties, on ne sait pas. L'IA peut se tromper.` : "Niveaux ou versions de Sehuy mêlés : des comptes, sans verdict.") : "", nf ? `Pas comptées, le rejeu ne finit pas comme la partie : ${nf}.` : "", vide ? `Sans tour à juger : ${vide}.` : "", reste.length - COUTL.length ? `Trop anciennes pour être analysées, le détail n'est plus gardé : ${reste.length - COUTL.length}.` : ""].filter(Boolean).map(x => `<span>${x}</span>`).join(" ")}</div>
    ${COUTL.length ? `<div class="acts"><button id="coutGo"${READY ? "" : " disabled"}>Analyser les parties pas encore vues (${COUTL.length})</button></div>` : ""}</div>`;
}
// Les parties pas encore vues, une à la fois, sans quitter le Bilan. Une analyse déjà commencée par ce moteur est finie, pas refaite ; l'analyse
// complète n'est gardée que s'il reste de la place : elle ne chasse jamais une de celles que tu as ouvertes.
async function coutLot() {
  if (RP || working || !T || !COUTL.length) return;
  const L = COUTL.slice(); let stop = false, n = 0, ko = 0, plein = false, mort = false, sans = "";
  recKeep(); working = true;
  openModal(`<h3>Ce qui te coûte</h3><div class="think"><i></i><span id="lotTxt"></span></div><div class="pzprog"><i id="lotBar" style="width:0"></i></div>
    <div class="small">Quelques secondes à une minute par partie. Ce qui est fini est gardé.</div><div class="prow"><button id="lotStop">Arrêter</button></div>`, false);
  $("lotStop").onclick = () => { stop = true; $("lotStop").disabled = true; };
  for (const [i, g] of L.entries()) {
    if (stop || plein) break;
    const dit = f => { if (!$("lotTxt")) return; $("lotTxt").textContent = `Partie ${i + 1} sur ${L.length} : ${(g.names || []).join(" contre ")}`; $("lotBar").style.width = Math.round((i + f) / L.length * 100) + "%"; };
    dit(0);
    try {
      const rp = { g, mv: rpMoves(g), r: await J(T.replay_load(JSON.stringify(g))) };
      if (rvFidele(rp)) {
        rvLoad(rp); await rvFaits(rp);
        if ([...Object.values(rp.rt), ...Object.values(rp.rv)].some(r => r.eng !== BUILD.engine)) { rp.rt = {}; rp.rv = {}; rp.rvvu = new Set(); }
        const D = rvTaches(rp);
        for (const [k, x] of D.entries()) { if (stop) break; if (!rp.rvvu.has(x.j)) await rvUne(rp, x); dit((k + 1) / D.length); }
        const R = keyRead(REV_KEY); if (rp.rvvu.size && (R[g.id] || Object.keys(R).length < REV_MAX)) rvEcrit(rp);
      }
      const c = coutDe(rp); if (c) { if (!coutGarde(g.id, c)) plein = true; else if (!c.nf) n++; }
    } catch (e) { console.error(e); if (e.mort) { mort = true; break; } if (e.reseau) { sans = errTxt(e); stop = true; } else ko++; }   // moteur planté : le lot s'arrête, sa fenêtre laisse la place à la reprise
    try { await J(T.replay_exit()); } catch (e) {}
  }
  working = false; closeModal(); if (V) decorate();
  toast(mort ? `Le moteur s'est arrêté, l'analyse aussi. Parties analysées : ${n}.` : sans ? "Analyse impossible : " + sans : plein ? "Stockage plein : analyse arrêtée, la dernière partie n'est pas comptée." : ko ? `Parties analysées : ${n}. Rejeu impossible : ${ko}.` : `Parties analysées : ${n}.`, mort || sans || plein || ko ? "flash" : "");
  if (MENUV === "bilan" && !$("menu").hidden) bilanLoad();
}
$("menu").addEventListener("click", e => { const t = e.target.closest("[data-coutj],#coutGo"); if (!t || t.disabled) return; if (t.id === "coutGo") return void coutLot(); COUTJ = t.dataset.coutj; bilanLoad(); });
