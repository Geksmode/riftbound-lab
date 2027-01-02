// ------------------------------------------------------------ exercices tirés de tes parties (menu « Exercices », 2026-11-24)
// « Chercher des exercices » rejoue une partie enregistrée (train.replay_load) et demande le conseil de l'IA à chacune de
// tes décisions (train.replay_hint, l'IA la plus haute de la table : `ai::Juge::conseil`). Les décisions où ton coup était à PZ_MIN ou plus du coup
// préféré de l'IA deviennent des exercices (clé rbt-puz du navigateur). Jouer un exercice : même plateau, à l'étape de
// la décision ; ton coup n'est pas envoyé au moteur, il est comparé au conseil (réussi : meilleur coup, ou à moins de
// PZ_OK). L'avis de l'IA n'est pas une vérité : c'est dit sur la page.
// Le conseil est une simulation tirée au hasard : d'un calcul à l'autre le même coup bouge de plusieurs points (vu par
// verif_entrain.mjs : le « meilleur » coup d'un calcul à -4,7 au calcul suivant). Chaque décision est donc évaluée
// PZ_REP fois (pzEval) : écart moyen de chaque coup au coup préféré en moyenne, apparié calcul par calcul, ± erreur
// type. Un coup n'est dit moins bon que si l'écart dépasse PZ_OK et 2 erreurs types ; sinon on ne sait pas les départager.
const PZ_KEY = "rbt-puz", PZ_MIN = 3, PZ_OK = 2, PZ_REP = 8, PZ_CAP = 100;   // PZ_CAP : valeur donnée à « perd la partie »
function pzStore() { try { return JSON.parse(store.get(PZ_KEY) || "{}") || {}; } catch (e) { return {}; } }
function pzSave(all) { return stSet(PZ_KEY, JSON.stringify(all)); }
const pzLive = () => !!(RP && RP.pz && RP.pz.ans === null && RP.k === RP.pz.k);
const gapNum = x => x.lose || typeof x.gap !== "number" ? -1000 : x.gap;
// « -11.2 ± 1.6 » en points de chances (moyenne ± erreur type), ou « perd la partie » quand la majorité des calculs le disent. L'unité interne ne
// change pas (seuils, exercices gardés) : 10 y valent 9 points de chances, convertis ici quand le calcul n'a pas donné l'écart en chances (pt).
const gapPts = x => x * .9;
const gapTxt = x => { if (x.lose) return "perd la partie"; const p = typeof x.pt === "number", se = p ? x.pse : x.se; return `${(p ? x.pt * 100 : gapPts(x.gap)).toFixed(1).replace(/^-0\.0$/, "0.0")}${typeof se === "number" ? " ± " + (p ? se * 100 : gapPts(se)).toFixed(1) : ""}`; };
const pzWorse = o => !!o && o.gap < 0 && -o.gap > PZ_OK && (typeof o.se !== "number" || -o.gap >= 2 * o.se);
// i : coup joué, toujours noté même si l'IA ne le regarderait pas
const pzEval = (k, i = null) => hintEval(() => T.replay_hint(k, 99, i)).catch(e => { if (e.reseau || e.mort) throw e; return []; });
// Conseil moyenné : call() lance un calcul (train.hint ou train.replay_hint) ; sert aussi au bouton « Conseil » et à
// « Analyser ce coup » du replay (2026-11-24). Si tous les calculs échouent, l'erreur du moteur remonte.
// suivi(moyenne, n) après chaque calcul : `false` arrête là. Le meilleur est pris parmi les coups que l'IA regarderait elle-même (x.ia) :
// parmi des dizaines d'autres, le hasard en mettrait toujours un devant ; un tel coup ne passe devant que s'il gagne au
// moins PZ_MIN et 5 erreurs types (des dizaines de coups comparés : 2 ne suffiraient pas) ; sinon il finit à égalité.
async function hintEval(call, rep = PZ_REP, suivi = null) {
  const runs = []; let bad = null;
  await engineCall({ pret: true });   // pas encore téléchargé : on attend ici, pas dans la file du moteur, où un coup joué entre-temps attendrait derrière
  for (let j = 0; j < rep; j++) { let hs = []; try { hs = await J(call()); } catch (e) { if (e.mort) throw e; bad = e; hs = []; } if (hs.length) runs.push(hs); if (suivi && runs.length && suivi(() => hintMean(runs), j + 1) === false) break; }
  if (!runs.length) { if (bad) throw bad; return []; }
  return hintMean(runs);
}
function hintMean(runs) {
  const by = new Map();
  runs.forEach((hs, j) => hs.forEach(x => { const key = x.i === null || x.i === undefined ? "l:" + x.label : x.i;
    const o = by.get(key) || { i: x.i, label: x.label, ia: x.ia, v: [], nl: 0, p: [] };
    if (typeof x.p === "number") o.p[j] = x.p;
    o.v[j] = typeof x.gap === "number" ? Math.max(x.gap, -PZ_CAP) : -PZ_CAP; if (typeof x.gap !== "number") o.nl++;
    by.set(key, o); }));
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  const opts = [...by.values()].map(o => ({ ...o, n: o.v.filter(x => x !== undefined).length })).filter(o => o.n * 2 >= runs.length);   // coups évalués dans au moins la moitié des calculs
  for (const o of opts) o.m = mean(o.v.filter(x => x !== undefined));
  opts.sort((a, b) => b.m - a.m || String(a.i).localeCompare(String(b.i)));
  const ecart = (o, b, c = "v") => {
    const d = []; for (let j = 0; j < runs.length; j++) if (o[c][j] !== undefined && b[c][j] !== undefined) d.push(o[c][j] - b[c][j]);
    const m = d.length ? mean(d) : c === "v" ? o.m - b.m : null;
    return [m, d.length > 1 ? Math.sqrt(d.reduce((a, x) => a + (x - m) * (x - m), 0) / (d.length - 1) / d.length) : null];
  };
  const sien = opts.find(o => o.ia) || opts[0], net = o => { const [m, se] = ecart(o, sien); return se !== null && m >= PZ_MIN && m >= 5 * se; };
  const best = opts.find(o => !o.ia && net(o)) || sien;
  for (const o of opts) {
    const [m, se] = ecart(o, best);
    o.gap = o === best ? 0 : Math.min(0, m); o.lose = o.nl * 2 > o.n; o.se = o === best ? 0 : se;
    // le même écart en chances, pour l'affichage : un calcul « perd la partie » vaut PZ_CAP dans la note, jamais plus que tes chances ici
    const [c, cs] = ecart(o, best, "p"); o.pt = c === null ? null : o === best ? 0 : Math.min(0, c); o.pse = o === best ? 0 : cs;
  }
  opts.sort((a, b) => (b === best) - (a === best) || b.gap - a.gap);
  return opts.map(({ i, label, gap, se, lose, n, p, pt, pse }) => ({ i, label, gap, se, lose, n, p: p.length ? mean(p.filter(x => x !== undefined)) : null, pt, pse }));
}
const pzLab = s => String(s || "").replace(/^(Tu joues : |You play: )/, "");
// Essais datés (2026-12-21) : s.hist[k] = [[date, 1 réussi | 0 raté], …] ; s.done[k] = le DERNIER essai. Un exercice réussi puis
// raté est « à revoir ». Avant cette date, seul s.done existait : gardé comme premier essai sans date.
function pzTry(s, k, good) {
  s.done = s.done || {}; s.hist = s.hist || {};
  const h = s.hist[k] || (s.done[k] === 0 || s.done[k] === 1 ? [[null, s.done[k]]] : []);
  h.push([new Date().toISOString(), good ? 1 : 0]);
  s.hist[k] = h.slice(-30); s.done[k] = good ? 1 : 0;
}
function pzState(s, k) {   // [classe, texte, essais]
  const d = (s.done || {})[k], h = (s.hist || {})[k] || [];
  const tries = h.length ? h.slice(-5).map(([t, g]) => (g ? "✓" : "✗") + (t ? " " + fmtDate(t) : "")).join(", ") : "";
  return d === 1 ? ["fav", "réussi ✓", tries] : d === 0 ? ["def", h.some(x => x[1] === 1) ? "à revoir" : "à refaire", tries] : ["", "à faire", tries];
}
function pzList() {
  const ex = []; for (const [gid, s] of Object.entries(pzStore())) for (const it of s.items || []) ex.push({ gid, s, it, done: (s.done || {})[it.k] });
  return ex.sort((a, b) => gapNum(a.it) - gapNum(b.it) || String(a.gid).localeCompare(String(b.gid)) || a.it.k - b.it.k);
}
async function pzScan(g) {
  if (RP || working || !T) return;
  recKeep();
  let stop = false;
  const prog = (i, n, found) => { openModal(`<h3>Chercher des exercices</h3><div class="think"><i></i><span id="pzTxt">${n ? `Analyse de ta décision ${i} sur ${n}…` : "Le moteur rejoue la partie…"}</span></div>
    <div class="pzprog"><i style="width:${n ? Math.round(i / n * 100) : 0}%"></i></div><div class="small">Exercices trouvés : ${found}. Chaque décision est calculée ${PZ_REP} fois par l'IA de niveau ${LVL_MAX}.</div>
    <div class="prow"><button id="pzStop">Arrêter</button></div>`, false); $("pzStop").onclick = () => { stop = true; $("pzStop").disabled = true; }; };
  working = true; prog(0, 0, 0);
  const items = []; let n = 0, seen = 0, err = null, desync = null, mort = false;
  try {
    const r = await J(T.replay_load(JSON.stringify(g)));
    desync = r.desync;
    const mv = (g.moves || []).filter(m => m[0] === "act" || m[0] === "ans");
    const decs = r.mine.map((x, j) => ({ k: x[0], lab: x[1], mv: mv[j] })).filter(x => /^(Tu joues|You play)/.test(x.lab));
    n = decs.length;
    for (const d of decs) {
      if (stop) break;
      prog(seen + 1, n, items.length);
      const hs = await pzEval(d.k, d.mv && d.mv[0] === "act" ? d.mv[1] : null);
      seen++;
      if (hs.length < 2) continue;
      const lab = pzLab(d.lab);
      const me = hs.find(x => d.mv && d.mv[0] === "act" && x.i === d.mv[1]) || hs.find(x => normLab(x.label) === normLab(lab));
      if (!me || me === hs[0] || !pzWorse(me) || me.gap > -PZ_MIN) continue;
      items.push({ k: d.k, t: d.mv && d.mv[3] ? d.mv[3] : null, mi: me.i, mine: lab, best: hs[0].label, gap: +me.gap.toFixed(1), se: typeof me.se === "number" ? +me.se.toFixed(1) : null, lose: me.lose, pt: me.pt, pse: me.pse });
    }
  } catch (e) { err = errTxt(e); mort = e.mort; }
  if (!mort) try { await J(T.replay_exit()); } catch (e) {}   // moteur planté : rien à attendre, la fenêtre de reprise arrive juste après
  working = false; closeModal();
  if (V) decorate();
  if (err && !seen) { toast("Analyse impossible : " + err, "flash"); return; }
  const all = pzStore(), old = all[g.id] || {};
  all[g.id] = { at: new Date().toISOString(), ia: LVL_MAX, n: seen, total: n, part: stop || !!err || (desync !== null && desync !== undefined), names: g.names || null, date: g.updated || g.started || "", items, done: old.done || {}, hist: old.hist || {} };
  if (!pzSave(all)) toast("Stockage plein : les exercices ne sont pas enregistrés.");
  else toast(items.length ? `Exercices trouvés : ${items.length}.` : `Aucun écart net d'au moins ${rvNb(gapPts(PZ_MIN))} points de chances dans cette partie.`);
  if (MENUV === "puz" && !$("menu").hidden) pzLoad();
}
async function pzLoad() {
  const box = $("pzBox"); if (!box) return;
  const gs = await fetchGames();
  if (MENUV !== "puz" || !$("pzBox")) return;
  const all = pzStore(), have = new Set((gs || []).map(g => g.id)), ex = pzList(), dis = READY ? "" : " disabled";
  const nm = s => { const n = s.names || ["Toi", "IA"]; return `${esc(n[0])} contre ${esc(n[1])}`; };
  const todo = ex.filter(x => x.done !== 1).length;
  let h = `<div class="mcard small">Une position d'une de tes parties où ton coup était à ${rvNb(gapPts(PZ_MIN))} points de chances ou plus du coup préféré de l'IA. L'écart est la moyenne de ${PZ_REP} calculs de l'IA de niveau ${LVL_MAX}, ± erreur type. Réussi si tu trouves ce coup, ou un coup que la simulation n'en départage pas. L'IA peut se tromper.</div>`;
  h += `<div class="mcard" id="pzEx"><div class="t">${ex.length ? `Exercices : ${ex.length}, dont ${todo} à faire` : "Aucun exercice pour l'instant"}</div>${ex.length ? "" : `<div class="small">Lance « Chercher des exercices » sur une partie ci-dessous.</div>`}
    ${ex.map(x => `<div class="bilrow pzrow" data-gid="${esc(x.gid)}" data-k="${x.it.k}"><span class="bn">${nm(x.s)}${x.it.t ? `<span> · tour ${esc(x.it.t)}</span>` : ""}</span><span class="bs">écart ${esc(gapTxt(x.it))}</span><span class="bilv ${pzState(x.s, x.it.k)[0]}">${pzState(x.s, x.it.k)[1]}</span><button class="go" data-pzgo="${esc(x.gid)}|${x.it.k}"${have.has(x.gid) ? dis : " disabled"}>Jouer</button>${have.has(x.gid) ? `<button data-pzsh="${esc(x.gid)}|${x.it.k}" title="Partager cet exercice (lien)" aria-label="Partager cet exercice (lien)">Partager</button>` : ""}<span class="bilsub">${esc(fmtDate(x.s.date))}${have.has(x.gid) ? "" : `<span> · partie introuvable dans ce navigateur</span>`}${pzState(x.s, x.it.k)[2] ? `<span> · </span><span class="pztry">essais : ${esc(pzState(x.s, x.it.k)[2])}</span>` : ""}</span></div>`).join("")}</div>`;
  const cand = (gs || []).filter(g => !g.ex && !g.duel && g.kind !== "duel" && Array.isArray(g.moves) && g.moves.some(m => m[0] === "act"))
    .sort((a, b) => String(b.updated || b.started || "").localeCompare(String(a.updated || a.started || "")));
  const rows = cand.slice(0, 20).map(g => { const s = all[g.id], r = g.result, n = g.names || ["Toi", "IA"];
    const res = r ? (r.conceded ? "Concédée" : r.winner === 0 ? "Victoire" : r.winner === 1 ? "Défaite" : "Nulle") + " " + (r.pts || []).join("-") : "en cours";
    return `<div class="mcard row" data-pzg="${esc(g.id)}"><div class="grow"><div class="t">${esc(n[0])} contre ${esc(n[1])} · ${esc(res)}</div><div class="small">${esc(fmtDate(g.updated || g.started))}${s ? `<span> · ${s.n} décision${s.n > 1 ? "s" : ""} analysée${s.n > 1 ? "s" : ""}, exercices : ${s.items.length}</span>${s.part ? `<span> · analyse incomplète</span>` : ""}${s.ia ? "" : `<span> · ancien calcul, IA de niveau 8</span>`}` : ""}</div></div>
      <div class="acts"><button${s ? "" : ` class="go"`} data-pzscan="${esc(g.id)}"${dis}>${s ? "Refaire l'analyse" : "Chercher des exercices"}</button>${s ? `<button data-pzdel="${esc(g.id)}">Oublier</button>` : ""}</div></div>`; }).join("");
  h += `<h3 style="margin:6px 0 0;font-family:var(--f-display);font-weight:400">Tes parties</h3>` + (rows || `<div class="mcard" id="pzNoGame">${gs ? "Aucune partie enregistrée contre Sehuy pour l'instant : joue une partie, elle apparaîtra ici." : "Lecture des parties impossible pour l'instant."}</div>`);
  box.innerHTML = h;
  if (PZGO) { const el = [...box.querySelectorAll(".pzrow")].find(x => x.dataset.gid === PZGO) || [...box.querySelectorAll("[data-pzg]")].find(x => x.dataset.pzg === PZGO); PZGO = null; if (el) el.scrollIntoView({ block: "center" }); }
}
async function pzStart(gid, k) {
  const g = (window.__GAMES || []).find(x => x.id === gid), s = pzStore()[gid]; if (!g || !s || working) return;
  const it = (s.items || []).find(x => x.k === k); if (!it) return;
  if (RP) await exitReplay();
  await startReplay(g, { gid, k, it });
  if (RP && RP.pz && !RP.r.mine.some(x => x[0] === k)) { toast("Cet exercice ne correspond plus à la partie rejouée (moteur changé depuis) : refais l'analyse.", "flash"); await exitReplay(); }
}
// Exercice partagé (2026-12-10, comme les puzzles de Rift Duels) : le lien contient la partie (decks compris) et la
// décision ; celui qui l'ouvre rejoue la position, le verdict est recalculé chez lui (PZ_REP calculs, ± erreur type).
// Le coup préféré de l'IA n'est pas dans le lien.
function pzShare(gid, k) {
  const g = (window.__GAMES || []).find(x => x.id === gid), s = pzStore()[gid], it = s && (s.items || []).find(x => x.k === k);
  if (!g || !it) return;
  const gl = gameForLink(g);
  if (!gameLinkOK(gl)) { toast("Partage impossible : le deck de cette partie n'est plus dans tes decks.", "flash"); return; }
  const { best, ...it2 } = it;
  shareOpen("Partager cet exercice", "pz", { v: 1, g: gl, k, it: it2, names: s.names || g.names || null },
    () => downloadGames([gl], `partie-riftbound-donne-${g.seed}`.replace(/[^\w.-]+/g, "_")));
}
async function pzFromLink(o) {
  const num = x => typeof x === "number" && isFinite(x), txt = x => typeof x === "string" ? x.slice(0, 200) : "";
  if (!o || !num(o.k) || !o.it || o.it.k !== o.k || !num(o.it.gap) || !num(o.it.mi)) throw new Error("ce lien ne contient pas d'exercice");
  const g = await keepLinkedGame(o.g);
  const all = pzStore(), s = all[g.id] || { at: new Date().toISOString(), n: 0, total: 0, part: true, names: o.names || g.names || null, date: g.updated || g.started || "", items: [], done: {} };
  const it = o.it;
  if (!s.items.some(x => x.k === o.k)) s.items.push({ k: o.k, t: num(it.t) ? it.t : null, mi: it.mi, mine: txt(it.mine), gap: it.gap, se: num(it.se) ? it.se : null, lose: !!it.lose, shared: 1 });
  s.done = s.done || {}; all[g.id] = s; pzSave(all);
  await pzStart(g.id, o.k);
}
// Barre de l'exercice, à la place de la barre de lecture du replay.
function pzBar(v) {
  const pz = RP.pz, M = $("bMain"), I = $("turnInfo"), it = pz.it, live = pzLive();
  let bar = $("rpbar");
  if (!bar) { bar = document.createElement("div"); bar.id = "rpbar"; bar.className = "rpbar"; $("stack").before(bar); }
  bar.classList.add("pzbar"); bar.classList.remove("fold");
  const warn = RP.warn.length ? `<div class="small rpwarn">${esc(RP.warn.join(" · "))}</div>` : "";
  if (live) {
    if (MOBILE.matches && !LAND.matches) bar.innerHTML = `<div id="pzAsk"><b>Exercice.</b> <span>Joue ton coup.</span></div><div class="pzacts"><button data-pz="show">Réponse</button><button data-pz="quit" id="rpQuitPz">Quitter</button></div>${warn}`;
    else bar.innerHTML = `<div class="rplab moi" id="pzAsk"><b>Exercice.</b> Joue le coup que tu ferais ici. Il sera noté sans être joué.</div>
      <div class="small">Dans la partie, ton coup était à ${esc(gapTxt(it))} du coup préféré de l'IA.</div>${warn}
      <div class="pzacts"><button data-pz="show">Voir la réponse</button><button data-pz="quit" id="rpQuitPz">Quitter</button></div>`;
    return rpPlace();
  }
  I.innerHTML = `<b class="rpt">Exercice</b><span class="tn">tour ${v.st.t}</span>`;
  M.className = "endbtn"; M.disabled = !!RP.busy; M.textContent = "Exercice suivant"; M.onclick = () => pzClick("next");
  const res = pz.res;
  if (!res) { bar.innerHTML = `<div class="think" id="pzWait"><i></i>Analyse de ton coup…</div>`; return rpPlace(); }
  const hs = res.hs, me = res.me, best = hs[0], inGame = hs.find(x => it.mi !== null && it.mi !== undefined && x.i === it.mi) || hs.find(x => normLab(x.label) === normLab(it.mine));
  const good = !!me && !pzWorse(me);
  const verdict = pz.ans < 0 ? `<div class="pzv" id="pzV" data-ok="">La réponse de l'IA :</div>`
    : !me ? `<div class="pzv ko" id="pzV" data-ok="0">Ton coup (${esc(pz.lab)}) n'a pas été évalué par l'IA : trop de coups possibles ici.</div>`
    : me === best ? `<div class="pzv ok" id="pzV" data-ok="1">Réussi : c'est le coup préféré de l'IA.</div>`
    : good ? `<div class="pzv ok" id="pzV" data-ok="1">Réussi : la simulation ne départage pas ton coup du meilleur (écart ${esc(gapTxt(me))}).</div>`
    : `<div class="pzv ko" id="pzV" data-ok="0">L'IA préfère un autre coup. Le tien est à ${esc(gapTxt(me))}.</div>`;
  const shown = hs.slice(0, 5); for (const x of [me, inGame]) if (x && !shown.includes(x)) shown.push(x);
  const rows = shown.map(x => `<div class="hintrow ${x === best ? "best" : ""} ${x === me ? "mine" : ""}"><span>${esc(cap(x.label))}${x === me ? " <b>(ton choix)</b>" : ""}${x === inGame ? " <b>(joué dans la partie)</b>" : ""}</span><span class="v">${x === best ? "meilleur" : esc(gapTxt(x))}</span></div>`).join("");
  bar.innerHTML = `${verdict}<div class="pzacts"><button data-pz="retry">Réessayer</button><button data-pz="replay">Voir la suite de la partie</button><button data-pz="quit" id="rpQuitPz">Quitter</button></div><div class="rpmine">${rows || `<div class="small">Rien à conseiller ici (un seul coup possible).</div>`}
      <div class="small" style="color:var(--ink-3)">Moyenne de ${PZ_REP} calculs de l'IA de niveau ${LVL_MAX}, ± erreur type. Écart avec le coup préféré, en points de chances de gagner.</div><div class="small" style="color:var(--ink-3)">L'IA peut se tromper.</div></div>${warn}`;
  rpPlace();
}
async function pzAnswer(i) {
  const rp = RP, pz = rp.pz, k = pz.k;
  const o = i >= 0 && V && V.dec ? V.dec.options.find(x => x.i === i) : null;
  pz.ans = i; pz.lab = o ? o.label : ""; pz.res = null; rp.busy = true;
  sel = null; mode = null; toast(""); $("pop").hidden = true; setHandOpen(false); setBaseOpen(null);
  await rpGo(k);
  rp.pzh = rp.pzh || {};
  let hs = rp.pzh[k];
  if (!hs || (i >= 0 && !hs.some(x => x.i === i))) {
    try { hs = await pzEval(k, i >= 0 ? i : null); } catch (e) { rp.busy = false; pz.ans = null; toast("Analyse impossible : " + errTxt(e), "flash"); if (RP === rp) rpGo(k); return; }
    rp.pzh[k] = hs; }
  rp.busy = false;
  if (RP !== rp || rp.pz !== pz || pz.ans !== i) return;
  const me = i >= 0 ? hs.find(x => x.i === i) || hs.find(x => normLab(x.label) === normLab(pz.lab)) || null : null;
  pz.res = { hs, me };
  if (i >= 0 && me) { const all = pzStore(), s = all[pz.gid];   // coup non évalué : ni réussi ni raté
    if (s) { pzTry(s, k, !pzWorse(me)); if (!keyPut(PZ_KEY, all)) toast("Essai non enregistré (stockage plein ?).", "flash"); } }
  if (RP.k === k) rpCtrl(V);
}
async function pzClick(a) {
  if (!RP || !RP.pz || RP.busy) return;
  const pz = RP.pz;
  if (a === "show") return pzAnswer(-1);
  if (a === "retry") { pz.ans = null; pz.res = null; return rpGo(pz.k); }
  if (a === "replay") { RP.pz = null; const bar = $("rpbar"); if (bar) bar.classList.remove("pzbar"); return rpCtrl(V); }
  if (a === "quit") return exitReplay();
  if (a === "next") {
    const L = pzList().filter(x => x.done !== 1 && !(x.gid === pz.gid && x.it.k === pz.k)), nx = L.find(x => x.gid === pz.gid) || L.find(x => (window.__GAMES || []).some(g => g.id === x.gid));
    if (!nx) { await exitReplay(); toast("Plus d'exercice à faire : lance une analyse sur une autre partie."); return; }
    if (nx.gid === pz.gid) { RP.pz = { gid: nx.gid, k: nx.it.k, it: nx.it, ans: null }; return rpGo(nx.it.k); }
    await exitReplay(); return pzStart(nx.gid, nx.it.k);
  }
}

