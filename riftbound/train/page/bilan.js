// ------------------------------------------------------------ bilan par matchup (menu « Bilan », 2026-11-24)
// Parties finies contre l'IA (chaque manche d'un BO3 compte pour une partie ; pas les duels). Pour chaque groupe :
// victoires, défaites, taux et intervalle de Wilson à 95 % (environ 2 écarts-types). Si l'intervalle contient 50 %,
// on ne sait pas : c'est écrit tel quel, sans pourcentage mis en avant.
let BILALL = false, BILPER = 0, BILVER = null;   // BILPER : période en jours (0 : tout), 2026-12-21
// BILVER : « moteur|niveau » de Sehuy regardé ; null : celui de ta dernière partie ; "" : tout. Deux niveaux ou deux versions ne se regroupent
// pas (20-2 au niveau 6 et 1-5 au niveau 10 donnaient « favorable ») : quand tout est affiché, des comptes, sans intervalle ni verdict.
const verDe = g => `${g.engine || "?"}|${lvlOf(g)}`;
function wilson(w, n) {
  if (!n) return null;
  const z = 1.96, p = w / n, d = 1 + z * z / n, c = (p + z * z / (2 * n)) / d, h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}
function bilanGroups(gs, key) {
  const m = new Map();
  for (const g of gs) { const k = key(g); if (k === null || k === undefined || k === "") continue;
    const r = m.get(k) || { k, w: 0, l: 0, d: 0, dp: 0, np: 0 };
    if (g.result.winner === 0) r.w++; else if (g.result.winner === 1) r.l++; else r.d++;
    const p = g.result.pts; if (Array.isArray(p) && p.length === 2) { r.dp += p[0] - p[1]; r.np++; }
    m.set(k, r); }
  return [...m.values()];
}
function bilanRow(r, label, sur = true) {
  if (!sur) return `<div class="bilrow" data-k="${esc(r.k)}" data-w="${r.w}" data-l="${r.l}"><span class="bn" title="${esc(label)}">${esc(label)}</span><span class="bs">${r.w} V · ${r.l} D${r.d ? ` · ${r.d} N` : ""}</span></div>`;
  const n = r.w + r.l, ci = wilson(r.w, n), pc = x => Math.round(x * 100);
  const v = !ci ? ["", "–"] : ci[0] > .5 ? ["fav", "favorable"] : ci[1] < .5 ? ["def", "défavorable"] : ["", "on ne sait pas"];
  const avg = r.np ? r.dp / r.np : null;
  return `<div class="bilrow" data-k="${esc(r.k)}" data-w="${r.w}" data-l="${r.l}" data-lo="${ci ? pc(ci[0]) : ""}" data-hi="${ci ? pc(ci[1]) : ""}"><span class="bn" title="${esc(label)}">${esc(label)}</span><span class="bs">${r.w} V · ${r.l} D${r.d ? ` · ${r.d} N` : ""}</span>
    <span class="bilbar" aria-hidden="true">${ci ? `<i style="left:${pc(ci[0])}%;right:${100 - pc(ci[1])}%"></i><b style="left:${pc(r.w / n)}%"></b>` : ""}</span><span class="bilv ${v[0]}">${v[1]}</span>
    <span class="bilsub">${ci ? `<span>${pc(r.w / n)} % de victoires, entre ${pc(ci[0])} % et ${pc(ci[1])} %</span>` : `<span>pas de partie décidée</span>`}${avg !== null ? `<span> · écart de points moyen ${(avg > 0 ? "+" : "") + avg.toFixed(1)}</span>` : ""}</span></div>`;
}
const engName = k => { const [e, l] = k.split("|"); return `Sehuy, ${lvlName(+l)} · ${e === "?" ? "version inconnue" : "version " + e.slice(0, 6) + (e === BUILD.engine ? " (actuelle)" : "")}`; };
async function bilanLoad() {
  const box = $("bilBox"); if (!box) return;
  let gs0 = await fetchGames(); if (gs0) gs0 = withSummaries(gs0);
  if (MENUV !== "bilan" || !$("bilBox")) return;
  if (!gs0) { box.innerHTML = `<div class="mcard warn">Lecture des parties impossible pour l'instant.</div>`; return; }
  if (!CPT || !CPT.login || CPTGAMES) coutPurge(gs0);   // compte sans réponse du serveur : la liste d'ici est incomplète, rien ne s'efface
  const since = BILPER ? new Date(Date.now() - BILPER * 864e5).toISOString() : "";
  const k = trainKey(), fin = gs0.filter(g => g.result && !g.duel && g.kind !== "duel" && !g.imp && !g.ex && String(g.started || g.updated || "") >= since);
  const mine = k ? fin.filter(g => gameWith(g, k)) : [];
  const useAll = BILALL || !k; let gs = useAll ? fin : mine;
  const nt = tourHistAll().length;
  const sw = (nt ? `<div class="mcard row" id="bilTour"><div class="grow"><div class="t">Mes tournois</div><div class="small">Tournois finis ou abandonnés : ${nt}</div></div><button data-bil="tour">Voir</button></div>` : "") + (k ? `<div class="htrow" role="group" aria-label="Parties comptées"><button data-bil="deck" aria-pressed="${!useAll}">Mon deck d'entraînement (${mine.length})</button><button data-bil="all" aria-pressed="${useAll}">Tous les decks (${fin.length})</button></div>` : "") + `<div class="htrow" role="group" aria-label="Période">${[[7, "7 jours"], [30, "30 jours"], [0, "Tout"]].map(([d, t]) => `<button data-bilp="${d}" aria-pressed="${BILPER === d}">${t}</button>`).join("")}</div>`;
  if (!gs.length) { box.innerHTML = sw + `<div class="mcard" id="bilNone">${BILPER ? "Aucune partie finie sur cette période." : useAll ? "Pas encore de partie finie." : "Pas encore de partie finie avec ce deck."} Le bilan se remplit dès ta première partie terminée contre Sehuy.</div>`; return; }
  const sec = (t, id, rows) => `<div class="mcard" id="${id}"><div class="t">${t}</div>${rows.join("")}</div>`;
  const by = r => r.w + r.l + r.d;
  // une ligne par moteur (l'IA d'un même niveau change avec lui) : les chiffres de deux versions ne se regroupent pas
  const eng = bilanGroups(gs, verDe), last = {};
  for (const g of gs) { const e = verDe(g), d = String(g.started || g.updated || ""); if (!last[e] || d > last[e]) last[e] = d; }
  eng.sort((a, b) => last[b.k].localeCompare(last[a.k]));
  const ver = BILVER === "" && eng.length > 1 ? "" : (eng.find(e => e.k === BILVER) || eng[0]).k, sur = ver !== "";
  const fv = eng.length > 1 ? `<div class="htrow"><select data-bilv aria-label="Niveau et version de Sehuy">${eng.map(e => `<option value="${esc(e.k)}"${e.k === ver ? " selected" : ""}>${esc(engName(e.k))} : ${coutPar(by(e))}</option>`).join("")}<option value=""${sur ? "" : " selected"}>Tout : des comptes, sans verdict</option></select></div>` : `<div class="small" id="bilVer">${esc(engName(ver))}</div>`;
  if (sur) gs = gs.filter(g => verDe(g) === ver);
  const tot = bilanGroups(gs, () => "tot")[0];
  const opp = bilanGroups(gs, g => (g.names || [])[1]).sort((a, b) => by(b) - by(a) || String(a.k).localeCompare(String(b.k)));
  const lvl = bilanGroups(gs, g => lvlOf(g)).sort((a, b) => a.k - b.k);
  const fst = bilanGroups(gs, g => g.whoFirst === 0 || g.whoFirst === 1 ? g.whoFirst : null).sort((a, b) => a.k - b.k);
  box.innerHTML = sw + fv + sec("Ensemble", "bilTot", [bilanRow(tot, useAll ? "Toutes les parties" : trainName(k), sur)])
    + sec("Par légende adverse", "bilOpp", opp.map(r => bilanRow(r, r.k, sur)))
    + coutHTML(gs, sur)
    + (sur ? "" : sec("Par niveau de Sehuy", "bilLvl", lvl.map(r => bilanRow(r, "Sehuy, " + lvlName(r.k), sur)))
      + sec("Par version de Sehuy", "bilEng", eng.map(r => bilanRow(r, engName(r.k), sur))))
    + (fst.length ? sec("Selon qui commence", "bilFst", fst.map(r => bilanRow(r, r.k === 0 ? "Tu commences" : "Sehuy commence", sur))) : "")
    + (!sur ? `<div class="mcard small">Parties finies contre Sehuy, sans les duels. Une manche de BO3 compte pour une partie. Plusieurs niveaux ou versions de Sehuy sont mêlés : choisis-en un pour voir ce que valent ces résultats.</div>` : `<div class="mcard small">Parties finies contre Sehuy, sans les duels. Une manche de BO3 compte pour une partie. Barre : intervalle à 95 % du taux de victoire ; trait doré : taux observé ; trait fin : 50 %. Si la barre touche 50 %, on ne sait pas encore si le matchup est favorable.</div>`);
}

