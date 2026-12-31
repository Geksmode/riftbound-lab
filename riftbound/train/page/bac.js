// ------------------------------------------------------------ bac à sable (2026-12-10, idée d'UltraRift)
// Une position posée à la main (moteur : train::bac_new, qui vérifie tout et refuse une position impossible) : chaque
// camp Humain ou IA, les deux mains visibles. Le plateau est vu du côté de la place humaine qui décide (le moteur la
// donne : v.me) : « Reprendre », « Conseil » et le jeu en un clic sont ceux de ce joueur. Rien n'est enregistré dans
// « Mes parties » (ni bilan ni exercices). Lien #pos= : la position ; avec un camp à faire jouer, c'est un exercice :
// le premier coup de ce camp reçoit le verdict de l'IA (moyenne de PZ_REP calculs, ± erreur type).
let BAC = null;   // { meta, spec, puz: place jugée ou null, judged }
const bacOn = () => !!(BAC && BAC.meta === META && !RP && !DU);
const BAC_DOMS = ["Body", "Calm", "Chaos", "Fury", "Mind", "Order"];
const BAC_ZONES = [["hand", "Main"], ["top", "Dessus du deck (la 1re ligne est sur le dessus)"], ["base", "Base (unités, équipements)"], ["bf0", "Battlefield 1 (unités)"], ["bf1", "Battlefield 2 (unités)"], ["trash", "Défausse"]];
// decks proposés : decks de référence jouables, puis tes decks jouables ; valeur = deck complet pour le moteur (JSON)
function bacDecks() {
  const out = [];
  for (const p of (CAT ? CAT.presets : [])) if (presetOK(p)) out.push([presetLabel(p), JSON.stringify(p.deck)]);
  for (const d of Object.values(MYDECKS)) if (deckOK(d)) { try { out.push([d.name, JSON.stringify(toEngine(d))]); } catch (e) {} }
  return out;
}
// « 2 Nom » ou « 2x Nom » : deux fois la carte ; une ligne (ou une virgule) par carte
// une virgule sépare deux cartes, sauf si elle fait partie d'un nom du catalogue (« Irelia, Fervent ») : le nom connu le plus long gagne
const bacList = s => String(s || "").split(/[\n;]+/).flatMap(l => {
  const w = l.split(",").map(x => x.trim()).filter(Boolean), out = [];
  while (w.length) {
    const lit = k => { const x = w.slice(0, k).join(", "), m = x.match(/^(\d+)\s*x?\s+(.+)$/i); return m ? [Math.min(+m[1], 40), m[2].trim()] : [1, x]; };
    let k = w.length; while (k > 1 && !(CAT && CAT.by[lit(k)[1]])) k--;
    const [q, n] = lit(k); out.push(...Array(q).fill(n)); w.splice(0, k);
  }
  return out;
});
const bacTxt = a => { const out = []; for (const n of a || []) { const l = out[out.length - 1]; if (l && l[1] === n) l[0]++; else out.push([1, n]); } return out.map(([q, n]) => (q > 1 ? q + " " : "") + n).join("\n"); };
function bacForm(spec) {
  const s = spec || { first: 0, seed: null, ai: [null, 6], decks: [], p: [{}, {}] };
  bacForm.bf = Array.isArray(s.bf) ? s.bf : null;   // battlefields d'une position reçue (puzzle) : gardés, le formulaire ne les montre pas
  const decks = bacDecks();
  const opt = (v, t, on) => `<option value="${esc(v)}"${on ? " selected" : ""}>${esc(t)}</option>`;
  const side = k => {
    const p = (s.p || [])[k] || {}, ai = (s.ai || [])[k], dk = (s.decks || [])[k];
    const known = decks.some(d => d[1] === dk), lst = known || !dk ? decks : [["Deck reçu", dk], ...decks];
    const runes = ex => BAC_DOMS.map(d => { const n = (p.runes || []).filter(r => r[0] === d && !!r[1] === ex).length; return n ? d + " " + n : ""; }).filter(Boolean).join(", ");
    const zone = z => z.startsWith("bf") ? ((p.bfs || [])[+z.slice(2)] || []) : (p[z] || []);
    return `<fieldset class="bacside"><legend>Joueur ${k + 1}</legend>
      <label>Joué par <select id="bacAi${k}">${opt("", "Humain", ai === null || ai === undefined)}${LVL_NAMES.slice(1).map((_, i) => i + 1).map(l => opt(l, "IA niveau " + l, +ai === l)).join("")}</select></label>
      <label>Deck <select id="bacDk${k}">${lst.map(([t, v], i) => opt(v, t, dk ? v === dk : i === k)).join("")}</select></label>
      ${BAC_ZONES.map(([z, t]) => `<label>${t}<textarea id="bac_${z}${k}" rows="2" placeholder="${esc(window.I18N ? I18N.t("un nom par ligne, « 2 Nom » pour deux") : "un nom par ligne, « 2 Nom » pour deux")}">${esc(bacTxt(zone(z)))}</textarea></label>`).join("")}
      <label>Runes prêtes <input id="bacRr${k}" value="${esc(runes(false))}" placeholder="ex. Fury 3, Body 2"></label>
      <label>Runes épuisées <input id="bacRx${k}" value="${esc(runes(true))}" placeholder="ex. Fury 1"></label>
      <label>Points <input id="bacPts${k}" type="number" min="0" max="7" value="${+p.pts || 0}"></label></fieldset>`;
  };
  openModal(`<h3>Bac à sable</h3><div class="small">Pose une position, puis joue-la : seul (les deux camps) ou contre l'IA. Les deux mains restent visibles. Le joueur actif commence en phase principale. Seules les cartes modélisées se posent.</div>
    <div class="bacgrid">${side(0)}${side(1)}</div>
    <div class="bacrow"><label>Joueur actif <select id="bacFirst">${opt(0, "Joueur 1", +s.first !== 1)}${opt(1, "Joueur 2", +s.first === 1)}</select></label>
      <label>Donne (graine) <input id="bacSeed" type="number" value="${s.seed === null || s.seed === undefined ? "" : +s.seed}" placeholder="au hasard"></label></div>
    <div class="bacerr" id="bacErr" role="alert"></div>
    <div class="big"><button class="main" id="bacGo">Jouer cette position</button><button id="bacShare">Partager cette position</button><button id="bacPuz">En faire un exercice</button></div>`);
  $("mbox").classList.add("wide");
  $("bacGo").onclick = () => { const sp = bacRead(); if (sp) bacStart(sp, null); };
  $("bacShare").onclick = () => { const sp = bacRead(); if (sp) shareOpen("Partager cette position", "pos", { v: 1, s: sp, z: null }); };
  $("bacPuz").onclick = () => { const sp = bacRead(); if (!sp) return;
    // exercice : le joueur actif est jugé ; il doit être humain, l'autre camp joué par l'IA (niveau 6 s'il était humain)
    const z = sp.first; sp.ai[z] = null; if (sp.ai[1 - z] === null) sp.ai[1 - z] = 6;
    shareOpen("Partager cet exercice", "pos", { v: 1, s: sp, z }); };
}
function bacErr(t) { const e = $("bacErr"); if (e) e.textContent = t; }
// formulaire → position pour le moteur ; les noms sont vérifiés ici (et de nouveau par le moteur)
function bacRead() {
  const bad = [], sp = { v: 1, first: +$("bacFirst").value, seed: $("bacSeed").value === "" ? null : +$("bacSeed").value, ai: [], decks: [], p: [] };
  for (const k of [0, 1]) {
    sp.ai.push($("bacAi" + k).value === "" ? null : +$("bacAi" + k).value);
    sp.decks.push($("bacDk" + k).value);
    const p = {}; for (const [z] of BAC_ZONES) p[z] = bacList($("bac_" + z + k).value);
    for (const [z] of BAC_ZONES) for (const n of p[z]) { const c = CAT && CAT.by[n]; if (!c) bad.push(`${n} (carte inconnue)`); else if (!c.m) bad.push(`${n} (carte bloquée)`); }
    const runes = (id, ex) => String($(id).value || "").split(/[,;]+/).map(x => x.trim()).filter(Boolean).flatMap(x => { const m = x.match(/^([A-Za-z]+)\s*(\d+)?$/); const d = m && BAC_DOMS.find(y => y.toLowerCase() === m[1].toLowerCase()); if (!d) { bad.push(`${x} (rune)`); return []; } return Array(Math.min(+(m[2] || 1), 12)).fill([d, ex]); });
    sp.p.push({ hand: p.hand, top: p.top, base: p.base, trash: p.trash, bfs: [p.bf0, p.bf1], runes: [...runes("bacRr" + k, false), ...runes("bacRx" + k, true)], pts: +$("bacPts" + k).value || 0 });
  }
  if (bad.length) { bacErr("À corriger : " + bad.slice(0, 5).join(", ") + (bad.length > 5 ? "…" : "")); return null; }
  if (bacForm.bf) sp.bf = bacForm.bf;   // le moteur prend le premier battlefield du deck si celui-ci n'y est pas
  return sp;
}
async function bacStart(spec, puz) {
  if (!T || working) return;
  if (DU) { bacErr("Quitte d'abord le duel en cours."); toast("Quitte d'abord le duel en cours.", "flash"); return; }
  if (RP) await exitReplay();
  const kept = recKeep();
  GEN++; working = true;
  let meta;
  try { meta = await J(T.bac_new(JSON.stringify(spec))); }
  catch (err) { working = false; const t = errTxt(err); if ($("bacErr")) bacErr(t); else toast("Position refusée : " + t, "flash"); return; }
  closeModal(); hideMenu();
  REC = null; MATCH = null; TUTO = null; META = meta; MEP = meta.me; RECAP = [];
  BAC = { meta, spec, puz, judged: false };
  PN = META.names;
  try { CARDS = await J(T.cards()); } catch (err) { working = false; throw err; }
  LOG = []; LOGSTACK = []; V = null; lastAI = null; toast("");
  const who = k => esc(PN[k]) + (meta.bac[k] ? ` (IA ${spec.ai[k]})` : "");
  $("gmeta").textContent = `${puz === null ? "Bac à sable" : "Exercice"} · ${PN[0]} contre ${PN[1]} · ${META.bf[0]} / ${META.bf[1]}`;
  $("gres").hidden = true; matchChip();
  if (kept) toast(KEPT);
  if (puz !== null) toast(`Exercice : trouve le meilleur coup pour ${PN[puz]}. Ton premier coup reçoit le verdict de l'IA.`);
  await pump(J(T.step()));
}
// exercice : le premier coup de la place jugée est évalué (sans être joué), puis Réessayer ou Continuer
async function bacJudge(i) {
  const o = V.dec.options.find(x => x.i === i), v0 = V;
  openModal(`<h3>Exercice</h3><div class="think"><i></i>Analyse de ton coup (${PZ_REP} calculs)…</div>`, false);
  working = true;
  let hs = [], pb = "";
  try { hs = await hintEval(() => T.hint(99, i)); } catch (err) { if (err.reseau) pb = errTxt(err); }
  working = false;
  if (V !== v0) return closeModal();
  const me = hs.find(x => x.i === i), best = hs[0];
  const verdict = pb ? pb : !hs.length ? "Pas de verdict : un seul coup possible ici, ou le calcul a échoué."
    : !me ? "Ce coup n'a pas été évalué assez souvent pour un verdict."
    : me === best ? "Meilleur coup selon l'IA."
    : `Ton coup est à ${gapTxt(me)} du coup préféré de l'IA : ${pzLab(best.label)}.` + (!me.lose && typeof me.se === "number" && -me.gap < 2 * me.se ? " L'écart est sous 2 erreurs types : les deux coups ne sont pas départagés." : "");
  openModal(`<h3>Exercice</h3><div class="mcard"><div class="small">Ton coup : ${esc(o ? pzLab(o.label) : "")}</div><p id="bacVerdict">${esc(verdict)}</p></div>
    <div class="small" style="color:var(--ink-3)">Moyenne de ${PZ_REP} calculs de l'IA de niveau ${LVL_MAX}, ± erreur type. Écart en points de chances de gagner.</div>
    <div class="big"><button class="main" id="bacRetry">Réessayer</button><button id="bacCont">Continuer la partie</button></div>`, false);
  $("bacRetry").onclick = () => { closeModal(); bacStart(BAC.spec, BAC.puz); };
  $("bacCont").onclick = () => { closeModal(); BAC.judged = true; choose(i); };
}
// lien #pos= : la position s'ouvre dans le formulaire ; un exercice (z) se lance directement
async function bacFromLink(o) {
  if (!o || !o.s || !Array.isArray(o.s.p)) throw new Error("ce lien ne contient pas de position");
  if (!CAT) await loadCatalog();
  if (DU) throw new Error("quitte d'abord le duel en cours");
  const z = o.z === 0 || o.z === 1 ? o.z : null;
  if (z !== null) return bacStart(o.s, z);
  hideMenu(); bacForm(o.s);
}

