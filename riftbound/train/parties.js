// ------------------------------------------------------------ « Mes parties » : résumé et statistiques d'une partie (2026-12-28)
// Demande de l'utilisateur, capture d'op.gg : une ligne par match, qui s'ouvre sur ses statistiques. Tout est compté dans le journal
// du moteur (LOG, texte français ou anglais), rien n'est estimé. Hors claude.ai le journal n'est pas gardé avec la partie : le
// résumé (champ « st ») est calculé à la fin de la partie ; une partie plus ancienne le retrouve par le rejeu, à la demande.
// st = { v, j: cartes jouées [les tiennes…] par joueur, pi: pioches, co: combats attaqués, pe: unités perdues (null : on ne sait
// pas), pt: [tour, joueur, "c" conquête | "t" tenue | "o" autre, battlefield], to: joueur actif de chaque tour, d: durée jouée (ms) }
const ST_V = 1;
// typ(nom) : type de la carte (« Unit », « Gear »…), undefined si elle n'est pas au catalogue (jeton)
function matchStats(log, names, typ, moi = 0) {   // moi : ta place (1 pour l'invité d'un duel), « Tu pioches … »
  const st = { v: ST_V, j: [[], []], pi: [0, 0], co: [0, 0], pe: [0, 0], pt: [], to: [] }, own = {}, morts = [];
  const ordre = names[1].length > names[0].length ? [1, 0] : [0, 1];   // « Akali (IA) » se teste avant « Akali »
  const qui = s => ordre.find(i => s.startsWith(names[i] + " ")), a = (n, i) => (own[n] = own[n] || new Set()).add(i);
  let tour = 0, m;
  for (const [, t, camp] of log) {
    const s = t.trim();
    if ((m = /^(?:Tour|Turn) (\d+), (?:à )?(.+?) (?:de jouer|to play) \(/.exec(s))) { tour = +m[1]; st.to[tour - 1] = names.indexOf(m[2]); continue; }
    if (/^(Tu pioches|You draw) /.test(s)) { st.pi[moi]++; continue; }
    if ((m = /^COMBAT (?:à|at) .+, (?:attaquant|attacker) (.+)$/.exec(s))) { const i = names.indexOf(m[1]); if (i >= 0) st.co[i]++; continue; }
    if ((m = /^(.+) (?:meurt|dies)$/.exec(s))) { morts.push([m[1], camp]); continue; }
    if ((m = /^(?:Reflet de|Reflection of) (.+?) (?:à|at) /.exec(s))) { a(m[1], 0); a(m[1], 1); continue; }   // copie : même nom des deux côtés, on ne tranche pas
    if ((m = /^P([01]) plays an? (.+?) token/.exec(s))) { a(m[2], +m[1]); own[m[2]].jeton = true; continue; }
    const i = qui(s); if (i === undefined) continue;
    const r = s.slice(names[i].length + 1);
    if ((m = /^\+(\d+) points? \((.+)\) → /.exec(r))) { const w = m[2], c = /^(?:conquête de|conquer) (.+)$/.exec(w), t = /^(?:tenue de|hold) (.+)$/.exec(w);
      for (let k = +m[1]; k--;) st.pt.push([tour, i, c ? "c" : t ? "t" : "o", ((c || t || [])[1] || w).replace(/ \(.*$/, "")]); }
    else if ((m = /^(?:plays an? (.+?) token|joue un jeton (.+?) à )/.exec(r))) { m[1] = m[1] || m[2]; a(m[1], i); own[m[1]].jeton = true; }
    else if ((m = /^(?:joue|plays) (.+)$/.exec(r))) { const n = m[1].split(/ \(| — | depuis | from /)[0]; st.j[i].push(n); a(n, i); }
    else if (/^(pioche|draws) /.test(r) && !/dernier point|final point|last point/.test(r)) st.pi[i]++;
  }
  // le camp est donné par le plateau (mortsCote) quand on l'a ; sinon, une mort est attribuée au seul joueur qui a joué cette carte ; si les deux l'ont jouée, ou si on ignore d'où elle vient : null
  for (const [n, camp] of morts) {
    const o = own[n], t = typ(n); if (t && t !== "Unit") continue;
    if (camp === 0 || camp === 1) { st.pe[camp]++; continue; }
    if (!o || o.size !== 1) { st.pe = [null, null]; break; }
    st.pe[[...o][0]]++;
  }
  return st;
}
// Côté de chaque unité morte pendant une étape : les unités de ce nom présentes avant (vue a) et absentes après (vue b), par
// contrôleur. Lève le doute quand les deux camps ont une carte du même nom (reflets de LeBlanc, miroir). lines : [retrait, texte].
function mortsCote(a, b, lines) {
  if (!a || !a.st || !b || !b.st || !lines.some(l => /^\s*.+ (?:meurt|dies)$/.test(l[1]))) return lines;
  const vus = st => { const o = []; st.p.forEach((p, i) => (p.base || []).forEach(x => o.push([String(x.u), x.n, i]))); st.bfs.forEach(z => z.u.forEach(x => o.push([String(x.u), x.n, x.c]))); return o; };
  const apres = new Set(vus(b.st).map(x => x[0])), perdu = {};
  for (const [u, n, c] of vus(a.st)) if (!apres.has(u)) (perdu[n] = perdu[n] || []).push(c);
  const nom = l => (/^\s*(.+) (?:meurt|dies)$/.exec(l[1]) || [])[1], nb = {};
  for (const l of lines) { const n = nom(l); if (n) nb[n] = (nb[n] || 0) + 1; }
  return lines.map(l => { const n = nom(l), p = n && perdu[n]; if (!p || !p.length) return l;
    if (new Set(p).size > 1 && p.length !== nb[n]) return l;   // deux camps, et pas autant de morts que de disparues : on ne tranche pas
    return [l[0], l[1], p.length > 1 && p.length === nb[n] ? p.shift() : p[0]]; });
}
// Camps des unités mortes, dans l'ordre du journal : gardés avec la partie (« mc »), rendus au journal quand elle est reprise.
const estMort = l => /^\s*.+ (?:meurt|dies)$/.test(l[1]), campsDe = log => log.filter(estMort).map(l => l.length > 2 ? l[2] : null);
function campsRendre(log, mc) { let k = 0; return Array.isArray(mc) ? log.map(l => { if (!estMort(l)) return l; const c = mc[k++]; return c === 0 || c === 1 ? [l[0], l[1], c] : l; }) : log; }
const typeDe = n => { const c = (CAT && CAT.by[n]) || CARDS[n]; return c ? c.t : undefined; };
const recStats = () => { try { const st = matchStats(LOG, REC.names, typeDe, REC.duel ? REC.duel.me : 0); if (REC.du) st.d = Math.round(REC.du); return st; } catch (e) { return null; } };
// Temps passé à jouer : entre deux coups, plus de 10 minutes d'attente ne comptent pas (partie laissée ouverte).
let recVu = 0;
function recDuree(debut) { const n = Date.now(); if (!debut && REC && REC.du !== undefined && n - recVu < 6e5) REC.du += n - recVu; recVu = n; }
// Résumé lisible ? Une partie importée ou reçue par un lien est une donnée non sûre : la forme est vérifiée avant l'affichage.
function stDe(g) {
  const s = g.st, nb = x => Number.isInteger(x) && x >= 0 && x < 1e4, duo = (a, f) => Array.isArray(a) && a.length === 2 && a.every(f), tx = x => typeof x === "string" && x.length < 90;
  if (s && s.v === ST_V && duo(s.j, l => Array.isArray(l) && l.length < 300 && l.every(tx)) && duo(s.pi, nb) && duo(s.co, nb) && duo(s.pe, x => x === null || nb(x)) && Array.isArray(s.to) && s.to.length < 200
    && Array.isArray(s.pt) && s.pt.length < 100 && s.pt.every(p => Array.isArray(p) && nb(p[0]) && (p[1] === 0 || p[1] === 1) && ["c", "t", "o"].includes(p[2]) && tx(p[3])) && (s.d === undefined || nb(Math.round(s.d / 1000)))) return s;
  if (Array.isArray(g.log) && g.log.length && g.log.every(l => typeof l === "string") && Array.isArray(g.names)) { try { return matchStats(g.log.map(l => [0, l]), g.names, typeDe, g.duel ? g.duel.me : 0); } catch (e) {} }   // claude.ai et version PC : le journal est là
  return null;
}
const legDe = x => { const l = CAT && CAT.legends.find(q => q.n === x || q.n.split(",")[0] === String(x).replace(/ \((IA|AI)\)$/, "")); return l ? l.n : null; };
const mini = (n, k) => `<i class="mini${k > 1 ? " xn" : ""}" style="${tileArt(n)}"${k > 1 ? ` data-x="×${k}"` : ""}></i>`;
const compte = l => [...l.reduce((m, n) => m.set(n, (m.get(n) || 0) + 1), new Map())];
function depuis(iso) {
  const s = (Date.now() - new Date(iso)) / 1000; if (!isFinite(s)) return "";
  const f = new Intl.RelativeTimeFormat(I18N.lang, { numeric: "auto" }), [v, u] = s < 3600 ? [s / 60, "minute"] : s < 86400 ? [s / 3600, "hour"] : s < 86400 * 45 ? [s / 86400, "day"] : [s / 2629800, "month"];
  return f.format(-Math.max(1, Math.round(v)), u);
}
// Une ligne de « Mes parties ». acts : boutons déjà prêts (continuer, revoir, « ⋯ »).
function partieHTML(g, acts) {
  const r = g.result, me = g.duel ? g.duel.me : 0, op = 1 - me, n = g.names || ["Toi", "IA"], st = r || Array.isArray(g.log) ? stDe(g) : null, pts = (r && r.pts) || g.pts || [];
  const res = !r ? "En cours" : r.conceded ? "Concédée" : r.winner === me ? "Victoire" : r.winner === op ? "Défaite" : "Nulle", cl = !r ? "" : r.winner === me ? "vic" : r.winner === op ? "def" : "";
  const c = (i, k) => st.pt.filter(p => p[1] === i && p[2] === k).length, por = x => { const l = legDe(x); return `<i style="${l ? tileArt(l) : ""}"></i>`; };
  const cartes = st ? compte(st.j[me]).filter(([x]) => imgDe(x) || ATL[x]) : [], ouvert = GDET.has(g.id);
  return `<div class="mcard gligne ${cl}" data-partie="${esc(g.id)}"><button class="gmain" data-gd="${esc(g.id)}" aria-expanded="${ouvert}">
      <span class="gtete"><b class="gres">${esc(res)}</b><span>${g.duel ? "Duel" : g.match && g.match.mode === "bo3" ? `BO3 manche ${esc(g.match.game)}` : "BO1"}</span><span>${esc(depuis(g.updated || g.started))}</span></span>
      <span class="gduo" aria-hidden="true">${por(n[me])}${por(n[op])}</span>
      <span class="gvs"><b class="gscore">${esc(pts[me] ?? 0)} – ${esc(pts[op] ?? 0)}</b><span class="t">${esc(n[me])} contre ${esc(n[op])}</span></span>
      <span class="gcle">${st ? `<span>Conquêtes ${c(me, "c")} · Tenues ${c(me, "t")}</span><span>Cartes jouées : ${st.j[me].length}</span>${st.pe[0] === null ? "" : `<span>Unités tuées ${st.pe[op]} · perdues ${st.pe[me]}</span>`}` : ""}</span>
      <span class="gcartes" aria-hidden="true">${cartes.slice(0, 8).map(([x, k]) => mini(x, k)).join("")}</span>
      <span class="gchev" aria-hidden="true"></span></button>
    <div class="acts">${acts}</div>
    <div class="ginfo small">${esc(fmtDate(g.updated || g.started))} · donne ${esc(g.seed)} · tour ${esc(r ? r.turn : g.turn || "?")} · ${g.duel ? "duel, room " + esc(g.duel.room) : "IA " + lvlName(lvlOf(g))}${g.imp ? `<span class="imp"> · importée</span>` : ""}${g.ex ? `<span class="imp ex"> · exercice, hors Bilan</span>` : ""}${gameMarksHTML(g)}</div>
    <div class="gdet"${ouvert ? "" : " hidden"}>${ouvert ? partieDet(g) : ""}</div></div>`;
}
const GDET = new Set(), GNON = new Set();   // parties ouvertes ; parties dont le rejeu diverge (gardées tant que la page l'est)
function partieDet(g) {
  const st = stDe(g), me = g.duel ? g.duel.me : 0, op = 1 - me, n = g.names || ["Toi", "IA"], r = g.result;
  if (!st && GNON.has(g.id)) return `<div class="gvide">Statistiques indisponibles : le moteur a changé depuis, le rejeu ne finit pas pareil.</div>`;
  if (!st) return `<div class="gvide"><span>Cette partie date d'avant les statistiques.</span>${r && !g.duel && Array.isArray(g.moves) ? ` <button data-gcalc="${esc(g.id)}">Les calculer</button><span class="small">Le moteur rejoue la partie : de quelques secondes à une minute.</span>` : ""}</div>`;
  const nT = Math.max(st.to.length, ...st.pt.map(p => p[0]), 1), T_ = [...Array(nT).keys()].map(i => i + 1), quoi = { c: "conquête", t: "tenue", o: "autre" };
  const rang = i => `<span class="gq ${i === me ? "me" : "op"}">${esc(n[i])}</span>${T_.map(t => `<span class="gt${st.to[t - 1] === i ? " actif" : ""}">${st.pt.filter(p => p[0] === t && p[1] === i).map(p => `<i class="${p[2]}" title="Tour ${t} : ${quoi[p[2]]}, ${esc(p[3])}"></i>`).join("")}</span>`).join("")}`;
  const nb = (i, k) => st.pt.filter(p => p[1] === i && p[2] === k).length, pts = (r && r.pts) || [], reste = i => pts.length ? Math.max(0, pts[i] - nb(i, "c") - nb(i, "t")) : nb(i, "o");
  const lig = (lab, a, b) => a === null ? "" : `<div class="gcmp"><b>${a}</b><span>${lab}</span><b>${b}</b><i class="gbar"><i style="flex:${a}"></i><i style="flex:${b}"></i></i></div>`;
  const jeu = i => `<section><h4 class="${i === me ? "me" : "op"}">${i === me ? "Tes cartes jouées" : `Cartes jouées par ${esc(n[i])}`}</h4><div class="gjeu">${compte(st.j[i]).map(([x, k]) => `<button data-gcarte="${esc(x)}" title="${esc(x)}" aria-label="${esc(x)}">${mini(x, k)}</button>`).join("") || `<span class="small">Aucune.</span>`}</div></section>`;
  return `<section class="gtours"><h4>Points, tour par tour</h4><div class="gfrise" style="--n:${nT}"><span></span>${T_.map(t => `<span class="gn">${t}</span>`).join("")}${rang(me)}${rang(op)}</div>
      <div class="gleg small"><span><i class="c"></i>Conquête</span><span><i class="t"></i>Tenue</span>${nb(0, "o") + nb(1, "o") ? `<span><i class="o"></i>Autre</span>` : ""}${st.d ? `<span>Temps de jeu : ${Math.max(1, Math.round(st.d / 6e4))} min</span>` : ""}</div></section>
    <section class="gcmps"><h4><span class="me">${esc(n[me])}</span><span class="op">${esc(n[op])}</span></h4>${lig("Points de conquête", nb(me, "c"), nb(op, "c"))}${lig("Points de tenue", nb(me, "t"), nb(op, "t"))}${reste(me) + reste(op) ? lig("Autres points", reste(me), reste(op)) : ""}${lig("Combats lancés", st.co[me], st.co[op])}${lig("Unités tuées", st.pe[op], st.pe[me])}${lig("Cartes jouées", st.j[me].length, st.j[op].length)}${lig("Cartes piochées", st.pi[me], st.pi[op])}
      ${st.pe[0] === null ? `<div class="small">Unités tuées : on ne sait pas, les deux camps avaient des unités du même nom.</div>` : ""}</section>
    ${jeu(me)}${jeu(op)}`;
}
$("menu").addEventListener("click", e => {
  const t = e.target.closest("[data-gd],[data-gcalc],[data-gcarte]"); if (!t || t.disabled) return;
  if (t.dataset.gcarte) return openCard(t.dataset.gcarte);
  const id = t.dataset.gd || t.dataset.gcalc, g = (window.__GAMES || []).find(x => x.id === id), L = t.closest(".gligne"); if (!g || !L) return;
  if (t.dataset.gcalc) return statsRejeu(g);
  const on = !GDET.has(id), d = L.querySelector(".gdet"); GDET[on ? "add" : "delete"](id);
  t.setAttribute("aria-expanded", on); d.innerHTML = on ? partieDet(g) : ""; d.hidden = !on;
  if (on && !sobre()) d.animate([{ opacity: 0, transform: "translateY(-6px)" }, { opacity: 1, transform: "none" }], { duration: 160, easing: "ease-out" });
});
// Coups gardés après les « Reprendre » : le rejeu suit la partie telle qu'elle a fini, chaque coup repris disparaît avec ses réponses.
function sansReprises(moves) {
  const o = [];
  for (const m of moves) { if (m[0] === "undo") { let k = o.length - 1; while (k > 0 && o[k][0] !== "act") k--; if (k >= 0) o.length = k; } else if (m[0] === "act" || m[0] === "ans") o.push(m); }
  return o;
}
// Partie d'avant les statistiques : rejouée une fois par le moteur, gardée seulement si la fin est exactement la même.
async function statsRejeu(g) {
  if (RP || working || !T) return;
  recKeep(); working = true; let mort = false;
  openModal(`<h3>Statistiques de la partie</h3><div class="think"><i></i><span>Le moteur rejoue la partie…</span></div>`, false);
  let st = null;
  try {
    const r = await J(T.replay_load(JSON.stringify({ ...g, moves: sansReprises(g.moves) })));
    if ((r.desync === null || r.desync === undefined) && (r.same || (g.result.conceded && String(r.end.pts) === String(g.result.pts)))) {
      const par = new Map(); for (const l of r.log) { if (!par.has(l[2])) par.set(l[2], []); par.get(l[2]).push([l[0], l[1]]); }
      const log = [];
      for (const [k, l] of par) log.push(...(k > 0 && l.some(x => / (meurt|dies)$/.test(x[1])) ? mortsCote((await J(T.replay_frame(k - 1))).v, (await J(T.replay_frame(k))).v, l) : l));
      st = matchStats(log, r.meta.names, typeDe);
      if (g.result.pts.some((p, i) => p < st.pt.filter(x => x[1] === i).length)) st = null;
    }
  } catch (e) { console.error(e); mort = e.mort; }
  if (!mort) try { await J(T.replay_exit()); } catch (e) {}
  working = false; closeModal(); if (V) decorate();
  if (mort) return;   // rien de su sur cette partie : elle reste à calculer
  GDET.add(g.id); if (!st) { GNON.add(g.id); if (MENUV === "games" && !$("menu").hidden) loadGames(); return; }
  g.st = st; const db = await dbh();
  if (db) { try { await db.collection("games").doc(g.id).set(g); } catch (e) {} } else localSave(g);
  if (MENUV === "games" && !$("menu").hidden) loadGames();
}
