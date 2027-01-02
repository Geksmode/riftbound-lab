// Partie d'exercice (« Jouer d'ici ») : pastille de la barre du haut, pour revenir au replay à la même étape.
let EXB = null;   // replay d'origine, gardé pour le retour (une partie ouverte par lien peut manquer dans « Mes parties »)
function exChip() { $("gex").hidden = !(REC && REC.ex && !RP && !DU); }
$("gex").onclick = async () => {
  if (!REC || !REC.ex) return;
  if (working) { toast(prisTxt(), "flash"); return; }
  const x = REC.ex, g = EXB && EXB.id === x.gid ? EXB : ((await fetchGames()) || []).find(y => y.id === x.gid);
  if (!g) { toast("La partie d'origine n'est plus dans « Mes parties ».", "flash"); return; }
  recKeep();
  await startReplay(g);
  if (RP) rpGo(x.k);
};
// Bouton « Précédent » du navigateur (2026-12-21) : il ferme la fenêtre ouverte, sinon revient à l'écran parent, au lieu
// de quitter la page. Une entrée « garde » (rbt 1) est posée en quittant le menu, sur un sous-écran du menu et à
// l'ouverture d'une fenêtre ; l'entrée de la page elle-même est marquée rbt 0. Sans marque : lien collé dans l'adresse
// (seul le « # » change), pour hashchange.
function histGuard() { try { if (!(history.state && history.state.rbt)) history.pushState({ rbt: 1 }, "", location.href); } catch (e) {} }
function histBase() { try { if (!history.state) history.replaceState({ rbt: 0 }, ""); } catch (e) {} }
histBase();
addEventListener("popstate", async e => {
  if (!e.state || e.state.rbt) return;
  if (!$("modal").hidden) {   // la fenêtre du dessus d'abord, comme son ✕ ; sans ✕ : calcul ou choix à finir
    if ($("modal").dataset.closable) { const c = $("mClose"); if (c) c.click(); else closeModal(true); }
    histGuard(); return;
  }
  if (!$("menu").hidden) { if (MENUV !== "main") menuRender(parentOf(MENUV)); else history.back(); return; }
  // téléphone : « retour » ferme d'abord ce qui est ouvert sur la table (carte agrandie, main ou base en grand, sélection)
  if (MOBILE.matches && $("deckView").hidden && !RP && (!Z.hidden || HANDOPEN || BASEOPEN !== null || sel !== null || (mode && mode.type !== "ask" && !(mode.multi && !mode.P.length)))) {
    if (!Z.hidden) Z.hidden = true; else if (sel !== null || (mode && mode.type !== "ask" && !(mode.multi && !mode.P.length))) { if (mode && mode.ans) unpick(); else { reset(); decorate(); } } else { setHandOpen(false); setBaseOpen(null); }
    histGuard(); return;
  }
  if (!$("deckView").hidden) { $("dkMenu").click(); if (!$("deckView").hidden) histGuard(); return; }
  if (RP) { await exitReplay(); if ($("menu").hidden) histGuard(); return; }
  showMenu();
});

// Rune Pool (règle 429) : énergie et puissance gagnées mais pas encore dépensées. Typiquement : une rune prête épuisée
// pour 1 énergie juste avant d'être recyclée pour sa puissance (Punch First en début de tour) ; l'énergie reste jusqu'à la fin du tour.
function floatHTML(p) {
  const pp = Object.entries(p.pp || {}).filter(([, n]) => n > 0);
  if (!p.pe && !pp.length) return "";
  const pw = pp.map(([d, n]) => `<span class="fl-p"><i class="rune" style="background:var(--${DOMC[d] || "ink-2"})">${GLYPH[d] || "★"}</i>${n}</span>`).join("");
  return `<div class="floatpool" title="Rune Pool : ressources gagnées et pas encore dépensées. L'énergie d'une rune épuisée avant d'être recyclée reste utilisable jusqu'à la fin du tour.">
    ${p.pe ? `<span class="fl-e"><b>${p.pe}</b> <span class="fl-l">énergie flottante</span><span class="fl-c">Énergie</span></span>` : ""}${pw ? `<span class="fl-pw"><span class="fl-l">puissance flottante</span>${pw}</span>` : ""}</div>`;   // fl-l : libellé long (ordinateur), fl-c : court (téléphone)
}
function renderTrack(st) {
  const col = pid => { const xs = []; for (let k = 0; k <= st.v; k++) xs.push(k); if (pid === MEP) xs.reverse();
    return `<div class="trk p${vp(pid)}" title="${esc(PN[pid])} : ${st.pts[pid]} point${st.pts[pid] > 1 ? "s" : ""}">${xs.map(k => `<span class="${k === st.pts[pid] ? "on" : ""} ${k === st.v ? "goal" : ""}">${k}</span>`).join("")}</div>`; };
  $("track").innerHTML = col(OPP()) + col(MEP);
}

// Double appui sur « Passer » (2026-12-30) : juste après un « Passer », le même bouton devient « Terminer le tour » ; un appui dans
// les DBL ms qui suivent le moment où la main t'est rendue (handT) est ignoré.
const DBL = 400;
let PASSE = false;   // ton dernier coup était « Passer » (à la main ou tout seul)
const KIND = { main: "phase principale", priority: "réaction", focus: "showdown" };
// Colonne de droite du plateau : état du tour, gros bouton (fin de tour / passer), conseil, reprendre.
function renderCtrl(v) {
  const M = $("bMain"), I = $("turnInfo");
  mTurn(v);
  $("hpop").hidden = true; $("fpop").hidden = true; exChip();
  $("bFlag").hidden = !!DU || !!RP;   // pas d'IA en duel ; en replay, rien à enregistrer
  $("bFlag").disabled = working || !REC || !lastAIlab;
  if (RP && !pzLive()) return rpCtrl(v);
  $("bUndo").disabled = working || !(DU ? duelUndoIdx() >= 0 : strict() ? tourUndo() : v.undo);
  $("bHint").disabled = working || !v.dec;
  $("bHint").hidden = !!DU || !!RP || strict();   // en duel : pas de conseil ; « Reprendre » seulement tant que tu as la main (duelUndoIdx)
  $("bUndo").hidden = !!RP || (strict() && v.winner !== null && v.winner !== undefined);   // tournoi : manche finie = définitive
  M.className = "endbtn"; M.onclick = null;
  if (v.winner !== null && v.winner !== undefined) {
    if (DU) return duelCtrlEnd(v);
    const w = v.winner === 0;
    matchFinish(v);
    recFinish(v);
    I.innerHTML = `<b class="${w ? "me" : "opp"}">${v.conceded ? "Concédée" : w ? "Victoire !" : v.winner === 1 ? "Défaite" : "Partie nulle"}</b> ${v.st.pts[0]}-${v.st.pts[1]}`;
    $("gres").hidden = false; $("gres").className = "res " + (w ? "w" : "l"); $("gres").textContent = `${w ? "Victoire" : "Défaite"} ${v.st.pts[0]}-${v.st.pts[1]}`;
    M.disabled = !!(MATCH && MATCH.cur && MATCH.cur.rec); M.id = "bMain";
    if (bo3() && !MATCH.st.over) { I.innerHTML += `<span class="tn">Match : ${scoreTxt(MATCH.st.wins)}</span>`; M.textContent = "Manche suivante"; M.onclick = () => matchPrep(); }
    else if (bo3()) { const mw = MATCH.st.winner === 0; I.innerHTML += `<span class="tn">${matchOverTxt()}</span>`; $("gres").className = "res " + (mw ? "w" : "l"); $("gres").textContent = matchOverTxt(); if (MATCH.tour) { M.textContent = "Voir le tournoi"; M.onclick = () => tourOpen(); } else { M.textContent = "Nouveau match"; M.onclick = () => setupForm(); } }
    else { M.textContent = "Nouvelle partie"; M.onclick = () => setupForm(); }
    return;
  }
  if (mainOuverte()) {   // main adverse révélée par mon effet : la partie attend « Continuer », dans la bulle
    I.innerHTML = `<b class="me">À toi</b><span class="tn">main révélée</span>`;
    M.textContent = "Regarde sa main"; M.disabled = true; return;
  }
  if (v.busy) {
    I.innerHTML = `<span class="think"><i></i>${esc(foe())} joue…<span id="thinkSec"></span></span><span class="tn">tour ${v.st.t}</span>`;
    M.textContent = "Attends ton tour"; M.disabled = true; return;
  }
  if (v.wait) {   // duel : décision ou question de l'adversaire
    I.innerHTML = `<span class="think" id="waitTxt"><i></i>En attente de ${esc(PN[OPP()])}…</span><span class="tn">tour ${v.st.t}</span>`;
    M.textContent = "Tour de " + PN[OPP()]; M.disabled = true; return;
  }
  if (v.ask) {
    I.innerHTML = `<b class="me">À toi</b><span class="tn">choix en cours</span>`;
    M.textContent = "Réponds au choix"; M.disabled = true; return;
  }
  const d = v.dec, ops = d.options;
  I.innerHTML = `<b class="me">À toi</b><span class="tn">tour ${v.st.t} · ${KIND[d.kind] || d.kind}</span>`;
  const o = ops.find(x => x.k === "end") || ops.find(x => x.k === "pass");
  if (!o) { M.textContent = "—"; M.disabled = true; return; }
  M.textContent = o.k === "end" ? "Terminer le tour" : "Passer";
  M.classList.toggle("pass", o.k === "pass");
  M.disabled = working; M.onclick = () => { if (o.k === "end" && PASSE && Date.now() - handT < DBL) return; choose(o.i); };
  if (working && autoStep(v) === "pass") I.innerHTML = `<b class="me">Rien à jouer</b><span class="tn">tu passes tout seul…</span>`;
  if (RP) pzBar(v);
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

async function choose(i) {
  if (RP) { if (pzLive() && !working && V && V.dec) pzAnswer(i); return; }   // replay : lecture seule ; exercice : le coup est noté, pas joué
  if (working || !V || !V.dec || duelCoupe()) return;
  if (bacOn() && BAC.puz !== null && !BAC.judged && V.me === BAC.puz) { sel = null; mode = null; $("pop").hidden = true; return bacJudge(i); }   // exercice du bac à sable : verdict d'abord
  sel = null; mode = null; lastAI = null; toast(""); setHandOpen(false); setBaseOpen(null);
  recapReset();
  LOGSTACK.push(LOG.length);
  const o = V.dec.options.find(x => x.i === i);
  PASSE = !!o && o.k === "pass";
  TUNDO = false; TBASE = strict() && o && o.k !== "pass" && o.k !== "end" ? J(T.flag()).catch(() => null) : null;
  SFX.play(o && { play: "play", hide: "hide", act: "act", move: "move", end: "end", pass: "pass" }[o.k] || "click");
  if (DU) duelLocal("act", i, o ? o.label : "", o ? o.k : ""); else { avantCoup(); recMove(["act", i, o ? o.label : "", V.st.t]); }
  working = true;
  await pump(J(T.act(i)));
}

let hintNow = null;   // conseil en cours de calcul
// ta chance de gagner après le meilleur coup, moyenne des mêmes calculs que les écarts (champ « p » de train.hint)
const chancesIci = hs => hs.length && typeof hs[0].p === "number" ? `<div class="small" id="hintP">Tes chances ici : ${rvPc(hs[0].p)}</div>` : "";
$("bHint").onclick = async e => {
  e.stopPropagation();
  if (strict()) return;
  const P = $("hpop");
  if (!P.hidden) { P.hidden = true; return; }
  P.innerHTML = `<div class="pt">Conseil de l'IA</div><div class="think"><i style="background:var(--akali)"></i>Calcul…</div>`;
  P.hidden = false; placeHint();
  recMove(["hint", 5]);
  const v0 = V, moi = hintNow = {}, t0 = Date.now(), quitte = () => V !== v0 || P.hidden || hintNow !== moi;
  // position chargée : un calcul peut prendre 2 s. La moyenne provisoire s'affiche dès le premier, sans bouton (l'ordre peut encore
  // changer sous le doigt) ; bulle fermée ou coup joué : on arrête, le moteur est rendu à la partie
  const suivi = (moy, j) => {
    if (quitte()) return false;
    if (j < PZ_REP && Date.now() - t0 > 400) {
      P.innerHTML = `<div class="pt">Conseil de l'IA</div>` + chancesIci(moy()) + moy().slice(0, 5).map((x, k) => `<div class="hintpre"><span>${esc(cap(x.label))}</span><span class="v">${k ? esc(gapTxt(x)) : "meilleur"}</span></div>`).join("") +
        `<div class="think"><i style="background:var(--akali)"></i>Provisoire : calcul ${j} sur ${PZ_REP}…</div>`;
      placeHint();
    }
    return true;
  };
  let hs;
  try { hs = (await hintEval(() => quitte() ? "[]" : T.hint(99), PZ_REP, suivi)).slice(0, 5); } catch (err) { console.error(err); P.hidden = true; toast("Conseil impossible : " + errTxt(err), "flash"); return; }
  if (hintNow !== moi) return;   // un autre conseil a été demandé depuis
  if (quitte()) { P.hidden = true; return; }   // un coup joué pendant le calcul : le conseil ne vaut plus
  P.innerHTML = `<div class="pt">Conseil de l'IA</div>` + (hs.length ? chancesIci(hs) + hs.map((x, j) => `<button class="hintrow ${j ? "" : "best"}" data-i="${x.i}"><span>${esc(cap(x.label))}</span><span class="v">${j ? esc(gapTxt(x)) : "meilleur"}</span></button>`).join("") : `<div class="small">Rien à conseiller ici.</div>`) +
    `<div class="small" style="color:var(--ink-3)">Moyenne de ${PZ_REP} calculs de l'IA de niveau ${LVL_MAX}, ± erreur type : sous 2 erreurs types, deux coups ne sont pas départagés. Écart en points de chances de gagner. Touche une ligne pour la jouer.</div>`;
  placeHint();
};
function placeHint(P = $("hpop"), btn = $("bHint")) {
  const r = btn.getBoundingClientRect(), w = P.offsetWidth, h = P.offsetHeight;
  let x = r.left - w - 10; if (x < 8) x = Math.max(8, Math.min(innerWidth - w - 8, r.left));
  let y = Math.max(8, Math.min(innerHeight - h - 8, r.top - 20));
  if (x === r.left || innerWidth <= 820) y = Math.max(8, r.top - h - 10);
  P.style.left = x + "px"; P.style.top = y + "px";
}
$("hpop").addEventListener("click", e => { e.stopPropagation(); const b = e.target.closest("[data-i]"); if (b) { $("hpop").hidden = true; choose(+b.dataset.i); } });

// « Erreur de l'IA » (2026-10-28) : le joueur marque le dernier coup de l'IA, avec une raison courte. La marque
// ["flag", raison, tour, indice du coup dans le script de l'IA, texte du coup, précision] va dans la partie ;
// engine/banc/humain.py rejoue ces positions pour vérifier qu'une IA corrigée y joue autre chose. « Autre erreur » demande
// une précision écrite (demande de l'utilisateur : sinon on ne sait pas quelle erreur c'est).
const FLAGS = [["cible", "Mauvaise cible"], ["moment", "Mauvais moment"], ["inutile", "Coup inutile"], ["autre", "Autre erreur"]];
let flagNow = null;   // coup que la bulle « Erreur de l'IA » va marquer (train.flag : dernier vrai choix de l'IA)
$("bFlag").onclick = async e => {
  e.stopPropagation();
  const P = $("fpop");
  if (!P.hidden) { P.hidden = true; return; }
  $("hpop").hidden = true;
  const rec = REC;
  try { flagNow = await J(T.flag()); } catch (err) { console.error(err); toast("Marque impossible : " + errTxt(err), "flash"); return; }
  if (REC !== rec) return;
  if (flagNow.step === null || flagNow.step === undefined) { toast("Pas de coup de Sehuy à marquer", "flash"); return; }
  P.innerHTML = `<div class="pt">Erreur de Sehuy</div><div class="small">${esc(foe() + " " + (flagNow.label || ""))}</div>` +
    FLAGS.map(([k, t]) => `<button class="hintrow" data-f="${k}"><span>${t}</span></button>`).join("") +
    `<div class="flnote" hidden><input id="flNote" maxlength="200" placeholder="Quelle erreur ? (ex. il devait attaquer)" aria-label="Quelle erreur ?"><button id="flOk" data-fok="1">Valider</button></div>` +
    `<div class="small" style="color:var(--ink-3)">Le coup est gardé avec la partie, pour tester Sehuy une fois corrigé sur cette position.</div>`;
  P.hidden = false; placeHint(P, $("bFlag"));
};
$("fpop").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "flNote") { e.preventDefault(); $("flOk").click(); } });
$("fpop").addEventListener("click", async e => {
  e.stopPropagation();
  if (e.target.closest("[data-f=autre]")) {           // « Autre erreur » : la précision d'abord
    const nb = $("fpop").querySelector(".flnote"); nb.hidden = false; $("flNote").focus(); placeHint($("fpop"), $("bFlag")); return;
  }
  const ok = e.target.closest("[data-fok]");
  const b = ok ? { dataset: { f: "autre" } } : e.target.closest("[data-f]");
  if (!b || !REC) return;
  const note = ok ? $("flNote").value.trim() : "";
  if (ok && !note) { $("flNote").focus(); toast("Écris quelle erreur", "flash"); return; }
  $("fpop").hidden = true;
  const f = flagNow, lab = f && f.label;
  if (!f || f.step === null || f.step === undefined) return;
  if ((REC.moves || []).some(m => m[0] === "flag" && m[3] === f.step)) { toast("Ce coup est déjà marqué", "flash"); return; }
  recMove(["flag", b.dataset.f, V ? V.st.t : 0, f.step, lab, note]);
  SFX.play("click"); toast("Coup de Sehuy marqué ✓", "flash");
  renderCtrl(V);
});

async function answer(x) {
  if (working || duelCoupe()) return;
  const a = V && V.ask;
  const lab = a ? a.kind + " : " + (Array.isArray(x) ? x.map(k => a.options[k]).join(", ") : a.options[x]) : "";
  SFX.play("click");
  recapReset();
  if (DU) duelLocal("ans", x, lab); else { avantCoup(); recMove(["ans", x, lab, V ? V.st.t : 0]); }
  working = true; mode = null;
  await pump(J(T.answer(JSON.stringify(x))));
}

$("bUndo").onclick = async () => {
  if (DU) return duelUndo();
  if (strict() && !tourUndo()) return;
  TUNDO = false; TBASE = null;
  if (!working && V && V.conceded) return unconcede();
  if (working || !V || !V.undo) return;
  working = true; avantCoup();
  let v, n = LOG.length;
  try {
    // « Passer » seul possible : ce n'était pas un choix (il a pu être joué tout seul), on remonte jusqu'au dernier vrai choix
    do {
      v = await J(T.undo());
      n = LOGSTACK.length ? LOGSTACK.pop() : n;
      recMove(["undo"]);
    } while (SET.autopass && !bacOn() && !(TUTO && TUTO.meta === META) && v.undo && passOnly(v));
  } catch (err) { working = false; console.error(err); toast("Reprise impossible : " + errTxt(err), "flash"); return; }
  working = false;
  fxRun.skip = true;   // reprendre un coup : pas d'animation à rebours
  LOG = LOG.slice(0, n);
  SFX.play("undo");
  handT = Date.now();
  recapReset();
  if (REC && REC.result) { REC.result = null; recLive(); }   // reprendre un coup après la fin : la partie continue
  matchUndoFinish();
  v.log = []; addLog([]); toast("Coup repris.");
  sel = null; mode = null; show(v);
};
$("bNew").onclick = async () => { if (!working && T) { if (RP) await exitReplay(); setupForm(); } };
$("bMenu").onclick = () => showMenu();


