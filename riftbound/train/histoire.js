// ------------------------------------------------------------ l'histoire de la partie (2026-12-28) : des enchaînements, pas des instants
// Demande de l'utilisateur : « ne pas se baser sur un instant mais sur un enchaînement d'instants ». Trois lectures d'une partie :
//   - les faits (rvFaits) : tour par tour, ce que chacun joue, prend, tient et perd. Lus dans le journal et les images du rejeu ;
//   - les phases (rvPhases) : la courbe de tes chances coupée là où elle change de sens ; chaque phase déroule ses tours ;
//   - les fils (rvFils) : un battlefield gardé plusieurs tours, et les points qui en sortent.
// Le jugement d'un tour (ta suite contre celle de l'IA) vient de revue.js. Fichier inliné par build.sh, style dans revue.css.
const RV_ZIG = .12;   // changement de sens de la courbe qui ouvre une nouvelle phase

// Faits de la partie, une fois par replay. T[i] : { t, qui, k0, k1 (dernière image avant le tour suivant), cartes: [toi, lui], va: [battlefields où
// il envoie des unités], pts: [[camp, "c" prise | "t" tenue | "o" autre, battlefield ou null]], morts: [toi, lui], pretes, ctrl, coups: [[image, coup]] }
const rvFaits = rp => rp.ftp || (rp.ftp = rvLire(rp));
async function rvLire(rp) {
  const n = rp.r.n, PN = rp.r.meta.names, st = [], dec = new Map(), aMoi = new Set(rp.r.mine.map(x => x[0]));
  for (let k = 0; k < n; k++) { const f = await J(T.replay_frame(k)); st.push({ st: f.v.st }); if (aMoi.has(k) && f.v.dec) dec.set(k, { kind: f.v.dec.kind, o: f.v.dec.options }); }
  // coups repris (« Reprendre ») : comme sansReprises, mais par numéro de décision
  // hors : ce qui a été joué puis repris, de l'image du premier coup repris (exclue) à celle de la décision rejouée. La partie n'est pas passée par là.
  const garde = [], hors = []; let j = -1, de = null;
  for (const m of rp.g.moves || []) { if (m[0] === "undo") { let q = garde.length - 1; while (q > 0 && garde[q][1] !== "act") q--; if (q >= 0) { de = Math.min(de ?? n, (rp.r.mine[garde[q][0]] || [n])[0]); garde.length = q; } }
    else if (m[0] === "act" || m[0] === "ans") { garde.push([++j, m[0], m[1]]); if (de !== null) hors.push([de, (rp.r.mine[j] || [n])[0]]); de = null; } }
  if (de !== null) hors.push([de, n]);
  const ordre = PN[1].length > PN[0].length ? [1, 0] : [0, 1], qui = s => ordre.find(i => s.startsWith(PN[i] + " ")), Tt = [];
  let c = null, m;
  for (const [, txt, k] of rp.r.log) {
    if (hors.some(([a, b]) => k > a && k <= b)) continue;
    const s = txt.trim();
    if ((m = /^(?:Tour|Turn) (\d+), /.exec(s))) { if (c) c.k1 = Math.max(c.k0, k - 1); c = { t: +m[1], qui: st[k].st.tp, k0: k, k1: n - 1, cartes: [[], []], va: [[], []], pts: [], morts: [0, 0], coups: [], reac: [], comb: new Set() }; Tt.push(c); continue; }
    if (!c) continue;
    if ((m = /^COMBAT (?:à|at) (.+), (?:attaquant|attacker) /.exec(s))) { c.comb.add(m[1]); continue; }
    if (/ (?:meurt|dies)$/.test(s) && k > 0) { const l = mortsCote(st[k - 1], st[k], [[1, s]])[0]; if (l[2] === 0 || l[2] === 1) c.morts[l[2]]++; continue; }
    const i = qui(s); if (i === undefined) continue; const r = s.slice(PN[i].length + 1);
    if ((m = /^\+(\d+) points? \((.+)\) → /.exec(r))) {
      const q = /^(?:conquête de|conquer) (.+)$/.exec(m[2]), t = /^(?:tenue de|hold) (.+)$/.exec(m[2]), nom = ((q || t || [])[1] || "").replace(/ \(.*$/, ""), g = q ? "c" : t ? "t" : "o";
      // deux battlefields du même nom : celui qu'il vient de prendre, ou un qu'il tient et pas encore compté
      const z = st[k].st.bfs.map((b, y) => [b, y]).filter(([b, y]) => b.n === nom && (g === "t" ? !c.pts.some(p => p[0] === i && p[1] === "t" && p[2] === y) : true)), pris = z.find(([b, y]) => b.c === i && (k === 0 || g === "t" || st[k - 1].st.bfs[y].c !== i)) || z[0];
      for (let x = +m[1]; x--;) c.pts.push([i, g, pris ? pris[1] : null]);
    } else if ((m = /^(?:joue|plays) (.+)$/.exec(r))) { if (!/^(an? .+ token|un jeton )/.test(m[1])) c.cartes[i].push(m[1].split(/ \(| — | depuis | from /)[0]); }
    else if ((m = /^(?:déplace|moves) .+ (?:vers|to) (.+)$/.exec(r))) { const z = st[Math.max(0, k - 1)].st.bfs.findIndex(b => b.n === m[1]); if (z >= 0) c.va[i].push(z); }
  }
  for (const t of Tt) t.ctrl = st[t.k1].st.bfs.map(b => b.c);
  const pr = (k, i) => st[k].st.p[i].runes.filter(r => !r.endsWith("x")).length;
  for (const t of Tt) { t.pos = flSt(st[t.k1].st); t.runes = [pr(t.k1, 0), pr(t.k1, 1)]; if (t.qui === 0) { t.pretes = t.runes[0]; t.main = st[t.k1].st.p[0].hand; } }
  for (const [d, sorte, i] of garde) {
    const k = (rp.r.mine[d] || [])[0], q = dec.get(k); if (sorte !== "act" || !q || !q.o || !q.o[i]) continue;
    const t = Tt.filter(x => x.k0 <= k).pop(); if (!t) continue;
    if (q.kind === "main" && t.qui === 0) { t.coups.push([k, i]); t.j = t.j === undefined ? d : t.j; t.choix = t.choix || q.o.length > 1; t.fini = q.o[i].k === "end"; const o = q.o[i];
      // vers : unités déplacées ou posées là ; vise : tout coup qui touche ce battlefield (effet compris), pour ne pas dire à tort « tu n'y vas pas »
      if (Number.isInteger(o.loc)) { (t.vise = t.vise || new Set()).add(o.loc); if (o.k === "move") (t.vers = t.vers || new Set()).add(o.loc); } }
    else { if (t.qui === 0 && q.o[i].k !== "pass") (t.moi = t.moi || []).push(rvNoms(q.o[i].label)[0] || q.o[i].label);   // tes réactions pendant ton tour : le jugement les laisse à l'IA
      if (q.o.length > 1) t.reac.push([k, d]); }
  }
  // runes en tout au début de ton tour, avant de payer (une rune recyclée quitte la table)
  for (const t of Tt) if (t.qui === 0) { const k = t.coups.length ? t.coups[0][0] : t.k0; t.nr = st[k].st.p[0].runes.length; t.adv = pr(k, 1); }   // t.adv : runes adverses prêtes, de quoi réagir
  const bfs = st[n - 1].st.bfs.map(b => b.n);
  rp.ft = { T: Tt, bfs0: bfs, bfs: bfs[0] === bfs[1] ? bfs.map((b, i) => b + (I18N.lang === "en" ? [" (left)", " (right)"][i] : [" (à gauche)", " (à droite)"][i])) : bfs, fin: st[n - 1].st.pts };
  rvTri(rp); return rp.ft;
}
// Ce que l'analyse doit juger, dans l'ordre : tes tours entiers (avec un vrai choix, menés à leur fin), et tes réponses hors de ces tours.
function rvTaches(rp) {
  const out = [], over = rp.r.end && rp.r.end.winner !== null && !(rp.g.result && rp.g.result.conceded);
  rp.ft.T.forEach((t, i) => { const der = i === rp.ft.T.length - 1;
    if (t.coups.length && t.choix && (t.fini || (der && over))) out.push({ j: t.j, k: t.coups[0][0], t });
    for (const [k, d] of t.reac) out.push({ j: d, k, t, reac: true }); });
  return out.sort((a, b) => a.k - b.k);
}
const rvTourDe = (k, rp = RP) => rp && rp.ft ? rp.ft.T.find(t => t.coups.some(c => c[0] === k)) || null : null;
const rvJugTour = (t, rp = RP) => t && rp.rt ? rp.rt[t.j] || null : null;

// Courbe par tour : { t, r, g (écart net qui tient au bout de la suite), av (tes chances avec la suite de l'IA si g), ap (après ton tour) }
const rvSuiteP = (rp = RP) => rp.ft.T.filter(t => t.qui === 0 && rvJugTour(t, rp)).map(t => { const r = rvJugTour(t, rp), g = rvTenu(r); return { t, r, av: g ? r.ia.p[0] : r.me.p[0], ap: r.me.p[0], g }; });
// Réponses au tour de Sehuy dont l'écart est net, au même seuil que les tours. `banc_revue` n'a mesuré que des tours entiers : la page le dit.
const RV_REP = "Coût pas vérifié en parties.";
const rvReacs = (t, rp = RP) => t.reac.map(([k, j]) => ({ k, r: rp.rv[j] })).filter(x => x.r && rvCle(x.r));

// Phases : « zigzag » sur la courbe. Une phase finit là où la courbe repart d'au moins `s` dans l'autre sens ; 4 mouvements au plus, coupés ensuite pour rester lisibles (rvCoupe).
const rvPentes = () => rvPhases(RP, false);   // sans la coupe : les grands mouvements
function rvPhases(rp = RP, coupe = true) {
  const S = rvSuiteP(rp); if (S.length < 2) return [];
  const P = [S[0].av, ...S.map(x => x.ap)]; let piv = [];
  for (let s = RV_ZIG; s < .6; s += .04) {
    piv = [0]; let bas = 0, haut = 0, sens = 0;
    for (let i = 1; i < P.length; i++) {
      if (P[i] > P[haut]) haut = i; if (P[i] < P[bas]) bas = i;
      if (sens >= 0 && P[haut] - P[i] >= s) { if (haut > piv[piv.length - 1]) piv.push(haut); sens = -1; bas = haut = i; }
      else if (sens <= 0 && P[i] - P[bas] >= s) { if (bas > piv[piv.length - 1]) piv.push(bas); sens = 1; bas = haut = i; }
    }
    const e = sens > 0 ? haut : sens < 0 ? bas : 0; if (e > piv[piv.length - 1]) piv.push(e);
    if (P.length - 1 > piv[piv.length - 1]) piv.push(P.length - 1);
    if (piv.length <= 5) break;
  }
  if (coupe) piv = rvCoupe(piv, rp, S);
  return piv.slice(1).map((b, q) => {
    const a = piv[q], X = S.slice(a, b), t0 = q ? X[0].t.t : 1, suiv = S[b], tours = rp.ft.T.filter(t => t.t >= t0 && (!suiv || t.t < suiv.t.t));
    const reacs = tours.flatMap(t => rvReacs(t, rp)), choix = X.filter(x => x.g).reduce((s, x) => s + x.r.d[0], 0) + reacs.reduce((s, x) => s + x.r.d[0], 0), pts = [0, 1].map(i => tours.reduce((s, t) => s + t.pts.filter(p => p[0] === i).length, 0));
    return { de: P[a], a: P[b], choix, reste: P[b] - P[a] - choix, tours, X, pts, t0, t1: tours[tours.length - 1].t, der: !suiv };
  });
}
// Une phase de plus de 3 de tes tours ne se lit plus : coupée en morceaux, de préférence là où un battlefield change de mains.
function rvCoupe(piv, rp, S) {
  const out = [0], change = i => { const T = rp.ft.T, a = T.find(t => t === S[i - 1].t), n = T[T.indexOf(a) + 1]; return !!n && n.ctrl.some((c, z) => c !== a.ctrl[z]); };
  for (const b of piv.slice(1)) {
    let a = out[out.length - 1];
    while (b - a > 3) { const m = b - a > 5 ? 3 : Math.ceil((b - a) / 2), q = [m, m - 1].find(x => x > 1 && change(a + x)) || m; a += q; out.push(a); }
    out.push(b);
  }
  return out;
}
// Ce qui change de mains pendant la phase, dans l'ordre
function rvPrises(p) {
  const F = RP.ft, A = foe(), o = [];
  for (const t of p.tours) { const i = F.T.indexOf(t); t.ctrl.forEach((c, z) => { const av = i ? F.T[i - 1].ctrl[z] : null; if (c !== av && (c === 0 || c === 1)) o.push(c ? `${A} prend ${F.bfs[z]} au tour ${t.t}.` : `Tu prends ${F.bfs[z]} au tour ${t.t}.`); }); }
  return o;
}
function rvTitre(p) {
  const d = p.a - p.de;
  return d <= -RV_ZIG ? "Tu décroches" : d >= RV_ZIG ? (p.de < .5 ? "Tu reviens" : "Tu prends l'avantage") : p.a >= .6 ? "Tu gardes l'avantage" : p.a <= .4 ? "Tu restes derrière" : "Partie équilibrée";
}
const rvTours = p => p.t0 === p.t1 ? `Tour ${p.t0}` : `Tours ${p.t0} à ${p.t1}`;
// D'où vient le mouvement : somme des écarts nets de tes tours, et le reste (cartes piochées, jeu de Sehuy)
function rvPart(p) {
  const d = Math.round((p.a - p.de) * 100), c = Math.round(p.choix * 100), A = foe();
  if (d <= -RV_ZIG * 100) return c > -4 ? `Aucun de tes tours n'est nettement en cause : la baisse vient du jeu de ${A} et des cartes.` : c <= d + 3 ? "Les écarts de tes tours suffisent à expliquer cette baisse." : `Sur ${-d} points perdus, environ ${-c} viennent de tes choix, le reste du jeu de ${A} et des cartes.`;
  if (d >= RV_ZIG * 100) return c > -4 ? `Tes tours sont bons : l'IA n'y trouve rien de nettement mieux.` : `Tu montes malgré environ ${-c} points laissés en route.`;
  return c > -4 ? "" : `Tes choix t'ont coûté environ ${-c} points ici.`;
}

// Fils : un battlefield gardé d'affilée par le même camp, et ce qu'il rapporte (2 points au moins)
function rvFils(rp = RP) {
  const F = rp.ft, out = [];
  F.bfs.forEach((nom, z) => { let c = null;
    F.T.forEach((t, i) => {
      if (c && t.ctrl[z] !== c.camp) { for (const p of t.pts) if (p[2] === z && p[0] === c.camp) { c.pts++; c.a = t.t; } c = null; }
      if (!c && (t.ctrl[z] === 0 || t.ctrl[z] === 1)) out.push(c = { z, nom, camp: t.ctrl[z], de: t.t, a: t.t, pts: 0, face: 0, att: [], libre: !t.comb.has(F.bfs0[z]) });
      if (!c) return;
      const n = t.pts.filter(p => p[2] === z && p[0] === c.camp).length; if (n) { c.pts += n; c.a = t.t; }
      if (t.qui !== c.camp && t.t > c.de) { c.face++; if (c.camp === 1 ? t.vise && t.vise.has(z) : t.va[1].includes(z)) c.att.push(t.t); }
    }); });
  return out.filter(f => f.pts >= 2).sort((a, b) => b.pts - a.pts || a.de - b.de);
}
function rvFil(f) {
  const A = foe(), o = [f.camp ? (f.libre ? `${A} prend ${f.nom} au tour ${f.de} sans combat et en tire ${f.pts} points jusqu'au tour ${f.a}.` : `${A} prend ${f.nom} au tour ${f.de} et en tire ${f.pts} points jusqu'au tour ${f.a}.`) : `Tu prends ${f.nom} au tour ${f.de} et en tires ${f.pts} points jusqu'au tour ${f.a}.`];
  if (f.camp && f.face > 1) o.push(!f.att.length ? `Pendant ce temps, tu n'y joues rien en ${f.face} tours.` : f.att.length < f.face ? (f.att.length > 1 ? `Pendant ce temps, tu y joues ${f.att.length} fois en ${f.face} tours.` : `Pendant ce temps, tu n'y joues qu'une fois en ${f.face} tours, au tour ${f.att[0]}.`) : `Tu y joues à chacun de tes ${f.face} tours, sans le reprendre.`);
  return o;
}
// Ce qui revient d'un tour coûteux à l'autre : comparé à la suite de l'IA, à la fin du tour. Dit seulement s'il revient au moins 2 fois.
function rvHabitudes(rp = RP) {
  const G = rvSuiteP(rp).filter(x => rvPese(x.r)); if (G.length < 2) return [];
  const N = f => G.filter(f).length, net = (x, i, s) => { const e = x.r.dt[0][i]; return Math.abs(e[0]) >= .75 && Math.abs(e[0]) >= 2 * e[1] && Math.sign(e[0]) === s; }, attaque = x => !!(x.t.vers && x.t.vers.size);
  const ouv = n => n === G.length ? `À chacun de tes ${n} tours coûteux` : `Dans ${n} de tes ${G.length} tours coûteux`;
  const L = [[N(x => net(x, 4, -1) && net(x, 8, 1)), n => `${ouv(n)}, l'IA posait plus d'unités que toi au lieu de garder ses cartes.`],
    [N(x => net(x, 2, -1)), n => `${ouv(n)}, l'IA prenait un battlefield que tu as laissé.`],
    [N(x => x.t.pretes >= 3), n => `${ouv(n)}, tu finis avec 3 runes prêtes ou plus, sans t'en servir pendant ton tour.`],
    [N(x => attaque(x) && net(x, 4, -1) && !net(x, 8, 1)), n => `${ouv(n)}, ton attaque te laisse moins d'unités que la suite de l'IA.`]];
  return L.filter(x => x[0] >= 2).sort((a, b) => b[0] - a[0]).slice(0, 2).map(([n, f]) => f(n));
}

// ---------- la courbe et les battlefields, sur les mêmes tours
function rvGraphe(w) {
  const F = RP.ft, N = F.T.length, S = rvSuiteP(), Ph = RP.scan ? [] : rvPhases(), g = 42, d = 12, h = MOBILE.matches ? 140 : 160, ht = 28, L = h + 16, HL = 36, H = L + F.bfs.length * HL + 24, cw = (w - g - d) / N;
  const X = i => g + (i + .5) * cw, x0 = i => g + i * cw, Y = p => ht + (1 - p) * (h - ht), idx = new Map(F.T.map((t, i) => [t.t, i])), end = RP.r.end || {};
  let s = "";
  if (!RP.scan) { const i = flI().i; s += `<rect class="sel" x="${x0(i)}" y="0" width="${cw}" height="${H}"/>`; }
  Ph.forEach((p, i) => { const a = idx.get(p.t0), b = idx.get(p.t1) + 1, dl = p.a - p.de; s += `<rect class="ph ${dl <= -RV_ZIG ? "b" : dl >= RV_ZIG ? "h" : ""}" x="${x0(a) + 1}" y="0" width="${(b - a) * cw - 2}" height="${H - 24}"/><text class="no" x="${x0(a) + 7}" y="17">${i + 1}</text>`; });
  for (const p of [0, .25, .75, 1]) s += `<line class="gr" x1="${g}" x2="${w - d}" y1="${Y(p)}" y2="${Y(p)}"/>` + (p === .25 || p === .75 ? "" : `<text class="ax" x="${g - 7}" y="${Y(p) + 4}" text-anchor="end">${rvPc(p)}</text>`);
  s += `<line class="ref" x1="${g}" x2="${w - d}" y1="${Y(.5)}" y2="${Y(.5)}"/><text class="ax" x="${g - 7}" y="${Y(.5) + 4}" text-anchor="end">${rvPc(.5)}</text>`;
  const pts = S.map(q => [X(idx.get(q.t.t)), Y(q.ap)]); if (S.length && !RP.scan && (end.winner === 0 || end.winner === 1) && N - 1 > idx.get(S[S.length - 1].t.t)) pts.push([X(N - 1), Y(end.winner ? 0 : 1)]);
  s += `<path class="li" d="${pts.map((p, i) => (i ? "L" : "M") + p.map(v => v.toFixed(1)).join(",")).join("")}"/>`;
  for (const q of S) { const x = X(idx.get(q.t.t)).toFixed(1); if (rvPese(q.r)) s += `<line class="ch" x1="${x}" x2="${x}" y1="${Y(q.av).toFixed(1)}" y2="${Y(q.ap).toFixed(1)}"/><circle class="pi" cx="${x}" cy="${Y(q.av).toFixed(1)}" r="5"/>`; s += `<circle class="pm" cx="${x}" cy="${Y(q.ap).toFixed(1)}" r="4.5"/>`; }
  F.bfs.forEach((n, z) => { const y = L + z * HL; s += `<text class="bf" x="${g}" y="${y + 9}">${esc(n)}</text><rect class="ln" x="${g}" y="${y + 15}" width="${w - g - d}" height="16"/>`;
    for (let i = 0; i < N;) { const c = F.T[i].ctrl[z]; let b = i + 1; while (b < N && F.T[b].ctrl[z] === c) b++; if (c === 0 || c === 1) s += `<rect class="c${c}" x="${x0(i) + 1}" y="${y + 15}" width="${(b - i) * cw - 2}" height="16" rx="3"/>`; i = b; }
    F.T.forEach((t, i) => { const q = t.pts.filter(p => p[2] === z); q.forEach((p, u) => { const x = X(i) + (u - (q.length - 1) / 2) * 20; s += `<rect class="c${p[0]}" x="${(x - 10).toFixed(1)}" y="${y + 15}" width="20" height="16" rx="3"/><text class="pt" x="${x.toFixed(1)}" y="${y + 27}" text-anchor="middle">+1</text>`; }); }); });
  F.T.forEach((t, i) => { s += `<text class="ax${t.qui ? " l" : ""}" x="${X(i)}" y="${H - 7}" text-anchor="middle">${t.t}</text>`; });
  s += `<text class="ax" x="${g - 7}" y="${H - 7}" text-anchor="end">Tour</text><g id="rvCross" visibility="hidden"><line class="cu" y1="${ht}" y2="${H - 24}"/></g>`;
  RP.rvg = { X, idx, S, cw, g };
  return `<svg class="rvc" viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" role="img" aria-label="Tes chances de gagner tour par tour, et qui tient chaque battlefield ; le détail est écrit dessous">${s}</svg>`;
}
// Petite courbe de la barre de lecture : même courbe, à l'échelle des étapes du replay
function rvMiniC(w, h) {
  const n = Math.max(1, RP.r.n - 1), S = rvSuiteP(), X = k => 8 + k / n * (w - 16), Y = p => 5 + (1 - p) * (h - 10);
  return `<svg class="rvc rvcm" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Tes chances de gagner au fil de la partie"><line class="ref" x1="8" x2="${w - 8}" y1="${Y(.5)}" y2="${Y(.5)}"/><path class="li" d="${S.map((q, i) => (i ? "L" : "M") + X(q.t.coups[0][0]).toFixed(1) + "," + Y(q.ap).toFixed(1)).join("")}"/>${S.filter(q => rvPese(q.r)).map(q => `<circle class="pi" cx="${X(q.t.coups[0][0]).toFixed(1)}" cy="${Y(q.av).toFixed(1)}" r="3"/>`).join("")}<line class="cu" x1="${X(RP.k).toFixed(1)}" x2="${X(RP.k).toFixed(1)}" y1="0" y2="${h}"/></svg>`;
}

// ---------- un tour dans une phase
const rvListe = l => compte(l).map(([n, k]) => n.split(",")[0] + (k > 1 ? " ×" + k : "")).join(", ");
// Ce qui s'est passé pendant un tour, en phrases courtes (texte déjà échappé)
function rvDit(t) {
  const m = t.qui === 0, A = esc(foe()), F = RP.ft, moi = t.cartes[t.qui], autre = t.cartes[1 - t.qui], vers = m ? [...(t.vers || [])] : [...new Set(t.va[1])], f = [];
  if (moi.length) f.push(m ? `Tu joues ${esc(rvListe(moi))}.` : `${A} joue ${esc(rvListe(moi))}.`);
  if (vers.length) f.push(m ? `Tu vas à ${esc(vers.map(z => F.bfs[z]).join(", "))}.` : `${A} va à ${esc(vers.map(z => F.bfs[z]).join(", "))}.`);
  if (!moi.length && !vers.length) f.push(m ? "Tu ne joues rien." : `${A} ne joue rien.`);
  if (m && t.pretes >= 2) f.push(`${t.pretes} runes prêtes à la fin.`);
  if (autre.length) f.push(m ? `${A} répond avec ${esc(rvListe(autre))}.` : `Tu réponds avec ${esc(rvListe(autre))}.`);
  if (t.morts[0]) f.push(t.morts[0] > 1 ? `Tu perds ${t.morts[0]} unités.` : "Tu perds une unité.");
  if (t.morts[1]) f.push(t.morts[1] > 1 ? `${A} perd ${t.morts[1]} unités.` : `${A} perd une unité.`);
  return f;
}
const rvPtsHTML = t => t.pts.length ? `<div class="rvpts">${t.pts.map(([i, g, z]) => `<span class="rvpt ${i ? "op" : "me"}"><b>+1</b> <span>${z === null ? "autre effet" : g === "t" ? `tient ${esc(RP.ft.bfs[z])}` : `prend ${esc(RP.ft.bfs[z])}`}</span></span>`).join("")}</div>` : "";
function rvLigne(t) {
  const m = t.qui === 0, moi = t.cartes[t.qui], q = rvJugTour(t), cher = q && rvPese(q);
  const re = rvReacs(t).map(x => `<div class="rvsi"><p><span>Pendant ce tour, tu choisis : ${esc(rvFin(x.r.me.l))}.</span> <span>L'IA : ${esc(rvFin(x.r.ia.l))}.</span></p><p><span>${rvPhrases(x.r).slice(0, 1).map(p => esc(p)).join("")}</span> <span>${RV_REP}</span></p>${rvBtn(x.k, x.r)}</div>`).join("");
  return `<li class="rvl ${m ? "me" : "op"}${cher ? " cher" : ""}"><span class="rvln">${t.t}</span><div><div class="rvlt"><span class="rvart">${[...new Set(moi)].filter(n => ATL[n]).slice(0, 5).map(n => mini(n)).join("")}</span><p>${rvDit(t).map(x => `<span>${x}</span>`).join(" ")}</p></div>${rvPtsHTML(t)}
    ${cher ? `<div class="rvsi"><div class="rvlt">${rvArt(q.ia.l)}<p><b>À la place, l'IA :</b> ${q.ia.s.map(x => `<span>${esc(rvFin(x))}</span>`).join(" → ")}</p></div><p class="rvpq"><span>${rvQuand(q)} :</span> ${rvPhrases(q).slice(0, 2).map((p, i) => `<span>${esc(i ? p : rvMin(p))}</span>`).join(" ")} <span>${rvTient(q)}</span></p>${rvBtn(t.coups[0][0], q)}</div>` : q && rvCle(q) ? `<p class="rvpq">Petit doute : l'IA préférait une autre suite, d'environ ${flPerte(q)} points. L'écart ne se voit plus nettement à la fin du tour ${t.t + 3}.</p>` : ""}${re}</div></li>`;
}
const rvBtn = (k, r) => `<button class="rvkey" data-rvk="${k}"><span class="rvkd"><b>${rvPc(r.me.p[0])}</b> <span>au lieu de ${rvPc(r.ia.p[0])}</span></span><span>Voir sur le plateau</span></button>`;

// ---------- vue de la partie (fenêtre)
function rvBref() {   // deux phrases : où la partie s'est jouée, et par quoi
  const P = rvPentes(), F = rvFils(), w = (RP.r.end || {}).winner, o = [], pire = P.filter(p => p.a - p.de <= -RV_ZIG).sort((a, b) => (a.a - a.de) - (b.a - b.de))[0], mieux = P.filter(p => p.a - p.de >= RV_ZIG).sort((a, b) => (b.a - b.de) - (a.a - a.de))[0], p = w === 0 ? mieux || pire : pire || mieux;
  if (p) o.push(p.a < p.de ? `La partie t'échappe entre le tour ${p.t0} et le tour ${p.t1} : tes chances passent de ${rvPc(p.de)} à ${rvPc(p.a)}.` : `Tu fais la différence entre le tour ${p.t0} et le tour ${p.t1} : tes chances passent de ${rvPc(p.de)} à ${rvPc(p.a)}.`);
  else if (P.length) o.push("Tes chances bougent peu : aucun tour ne fait basculer la partie à lui seul.");
  const f = F.find(x => x.camp === (w === 0 ? 0 : 1)); if (f) o.push(rvFil(f));
  return o;
}
async function rvOpen() {
  const rp = RP; if (!rp || rp.pz) return;
  rpStop();
  if (!rp.ft) { openModal(`<h3>Analyse de la partie</h3><div class="think"><i></i><span>Lecture de la partie…</span></div>`, false); await rvFaits(rp); if (RP !== rp) return; }
  const S = rp.scan, D = rvTaches(rp), vus = D.filter(x => rp.rvvu.has(x.j)).length, fait = vus >= D.length, r = rp.r.end || {}, w = r.winner, L = rvSuiteP(), P = S ? [] : rvPhases(), Hb = S ? [] : rvHabitudes(), Fi = S ? [] : rvFils().slice(0, 4);
  const bref = P.length ? rvBref() : [], FL = Fi.filter(f => !bref.some(b => Array.isArray(b) && b[0] === rvFil(f)[0]));
  const res = rp.g.result && rp.g.result.conceded ? "Partie concédée" : w === 0 ? "Victoire" : w === 1 ? "Défaite" : "Partie non finie", ouvert = P.length ? P.reduce((m, p, i) => p.choix < P[m].choix ? i : m, 0) : -1;
  // rejeu arrêté en route (moteur changé depuis) : dit d'abord, la suite ne porte que sur le début de la partie
  const coupe = rp.r.desync !== null && rp.r.desync !== undefined, tot = Math.max((rp.g.result || {}).turn || 0, rp.ft.T.length ? rp.ft.T[rp.ft.T.length - 1].t : 0), lu = rp.ft.T.length ? rp.ft.T[rp.ft.T.length - 1].t : 0;
  const avis = coupe ? `<p class="rvavis">Le moteur a changé depuis cette partie : le rejeu s'arrête au tour ${lu}${tot > lu ? ` sur ${tot}` : ""}. L'analyse ne porte que sur ce début.</p>` : !D.length ? `<p class="rvavis">Aucun de tes tours n'a laissé de vrai choix : rien à analyser.</p>` : "";
  openModal(`<h3>Analyse de la partie</h3><div class="rvsub"><span>${esc(PN[0])} contre ${esc(PN[1])}</span> · <b class="${w === 0 ? "me" : w === 1 ? "op" : ""}">${res} ${esc((r.pts || []).join("-"))}</b></div>
    ${avis}
    ${S ? `<div class="rvprog"><span id="rvTxt">Étape ${S.i} sur ${S.n}</span><div class="pzprog"><i style="width:${Math.round(S.i / Math.max(1, S.n) * 100)}%"></i></div><button id="rvStop"${S.stop ? " disabled" : ""}>Arrêter</button></div>` : ""}
    ${P.length ? `<div class="rvbref">${bref.map(p => `<p>${[p].flat().map(x => `<span>${esc(x)}</span>`).join(" ")}</p>`).join("")}</div>` : ""}
    <figure class="rvfig"><figcaption>Tes chances de gagner, et qui tient les battlefields</figcaption><div class="rvplot" id="rvPlot"></div>
      <div class="rvleg"><span><i class="l"></i>Tes chances après ton tour</span><span><i class="i"></i>Avec la suite de l'IA</span><span><i class="p0"></i>À toi</span><span><i class="p1"></i>À ${esc(foe())}</span></div></figure>
    ${S ? "" : `<div class="rvscene" id="rvScene" data-m=""></div>`}
    ${Hb.length || FL.length ? `<section class="rvret"><h4>À retenir</h4>${Hb.map(x => `<p>${esc(x)}</p>`).join("")}${FL.map(f => `<p>${rvFil(f).map(x => `<span>${esc(x)}</span>`).join(" ")}</p>`).join("")}</section>` : ""}
    ${P.length ? `<section class="rvfond"><h4 class="rvft">En profondeur</h4><div id="rvFond"></div></section>` : ""}
    ${P.length ? `<details class="rvtout" id="rvRecit"><summary>Le récit complet, phase par phase</summary><section class="rvphases" id="rvPhases">${P.map((p, i) => `<details class="rvph"${i === ouvert ? " open" : ""}><summary><span class="rvno">${i + 1}</span><span class="rvpt1"><b>${rvTitre(p)}</b><span>${rvTours(p)}</span></span><span class="rvpd"><b>${rvPc(p.de)} → ${rvPc(p.a)}</b><span>${p.pts[0]} point${p.pts[0] > 1 ? "s" : ""} pour toi, ${p.pts[1]} pour ${esc(foe())}</span></span></summary>
        ${rvPart(p) ? `<p class="rvpart">${esc(rvPart(p))}</p>` : ""}${rvPrises(p).length ? `<p class="rvpart rvpq">${rvPrises(p).map(x => `<span>${esc(x)}</span>`).join(" ")}</p>` : ""}<ol class="rvch">${p.tours.map(rvLigne).join("")}</ol></details>`).join("")}</section></details>` : ""}
    <div class="small">L'IA de niveau ${LVL_MAX}, la plus haute de la table, rejoue chacun de tes tours à ta place, puis suit ta suite et la sienne sur les trois tours d'après. Un tour n'est signalé que si l'écart tient sur ${RV_NT} tirages neufs, au-delà de 2 erreurs types. Chances entre deux joueurs de même force, à une dizaine de points près, sans regarder les cartes cachées ; tes vraies pioches comptent, la suivante comprise. L'IA peut se tromper : le coût d'un tour est juste en moyenne, pas à chaque fois.</div>
    ${S ? "" : `<div class="big">${fait ? "" : `<button class="main" id="rvRun">${vus ? "Finir l'analyse" : "Lancer l'analyse"}</button>`}<button id="rvVoir">Revoir la partie</button>${fait && L.length ? `<button id="rvRe">Refaire l'analyse</button>` : ""}</div>`}`, !S);
  $("mbox").classList.add("wide"); $("mbox").classList.add("rvbox");
  rvPlot(); rvFond(); flScene();
}
function rvFond() { const F = $("rvFond"); if (F) { const w = Math.max(260, F.clientWidth), c = MOBILE.matches ? w : (w - 28) / 2; F.innerHTML = flCascade(c) + flMain() + flForces(MOBILE.matches ? w : (w - 56) / 3); } }
// Pendant l'analyse : mise à jour sur place. Redessiner la fenêtre remplaçait « Arrêter » sous le doigt, et le clic se perdait.
function rvMaj(S) {
  if (!$("rvPlot") || !$("rvTxt")) return;
  $("rvTxt").textContent = `Étape ${S.i} sur ${S.n}`; document.querySelector(".rvprog .pzprog i").style.width = Math.round(S.i / S.n * 100) + "%"; rvPlot();
}
function rvPlot() { const P = $("rvPlot"); if (P && RP && RP.ft) P.innerHTML = rvGraphe(Math.max(260, P.clientWidth)) + `<div class="rvtip" id="rvTip" hidden></div>`; }
function rvCol(e) { const P = $("rvPlot"), G = RP && RP.rvg; if (!P || !G || !RP.ft || !$("rvScene")) return null; const i = Math.floor((e.clientX - P.getBoundingClientRect().left - G.g) / G.cw); return RP.ft.T[i] ? i : null; }
function rvSurvol(e) {   // bulle du tour sous la souris
  const P = $("rvPlot"), G = RP && RP.rvg; if (!P || !G || !RP.ft) return null;
  const i = rvCol(e), t = RP.ft.T[i], c = $("rvCross"), b = $("rvTip"); if (!t || !c || !b) return null;
  const q = rvJugTour(t), X = G.X(i); c.setAttribute("visibility", "visible"); for (const a of ["x1", "x2"]) c.querySelector("line").setAttribute(a, X);
  b.innerHTML = `<b>Tour ${t.t}</b> <span>${t.qui ? esc(foe()) : "toi"}</span>${q ? `<div><span>Tes chances après ton tour :</span> <b>${rvPc(q.me.p[0])}</b></div>${rvV(q) === "gap" ? `<div class="ia"><span>Avec la suite de l'IA :</span> <b>${rvPc(q.ia.p[0])}</b></div>` : ""}` : ""}<div>${esc(rvListe(t.cartes[t.qui]))}</div>`;
  b.hidden = false; b.style.left = Math.max(0, Math.min(P.clientWidth - b.offsetWidth, X > P.clientWidth / 2 ? X - b.offsetWidth - 12 : X + 12)) + "px"; b.style.top = "34px";
  return t;
}
document.addEventListener("pointermove", e => { if (e.target.closest && e.target.closest("#rvPlot")) rvSurvol(e); else if ($("rvTip") && !$("rvTip").hidden) { $("rvTip").hidden = true; $("rvCross").setAttribute("visibility", "hidden"); } });
addEventListener("resize", () => { if ($("rvPlot")) { rvPlot(); rvFond(); } });
