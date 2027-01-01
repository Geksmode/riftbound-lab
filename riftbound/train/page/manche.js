// Préparation d'une manche de BO3, en étapes comme RiftAtlas (demande du 2026-11-24) : sideboard (si permis), puis le
// battlefield (règles 113 et 486.5 : les battlefields sont mis de côté et choisis selon le mode), puis le tirage au sort ou
// le perdant de la manche précédente et qui commence (règle 115 : l'ordre des tours vient après ; 407 des règles de tournoi).
async function matchPrep() {
  if (!MATCH) return setupForm();
  if (MATCH.cur && MATCH.cur.rec) return;   // fin de manche pas encore enregistrée (matchFinish)
  let nx;
  // l'IA repart de son deck de la manche 1 (opp0) ; ses échanges (moteur : match_::sideboard_ia) ne valent que pour cette manche
  if (!MATCH.opp0) MATCH.opp0 = MATCH.opp;
  try { nx = await J(T.match_next(JSON.stringify(MATCH.st), MATCH.mine, MATCH.opp0)); }
  catch (err) { toast("Erreur du moteur : " + String(err.message || err).split("\n").filter(Boolean).slice(-1)[0], "flash"); return; }
  MATCH.nx = nx; if (!MATCH.sb[nx.game]) MATCH.sbDone = "";
  MATCH.opp = nx.ai_deck ? JSON.stringify(nx.ai_deck) : MATCH.opp0;
  MATCH.pick = { first: nx.chooser === 0 ? null : nx.first, bf: nx.allowed.length === 1 ? nx.allowed[0] : null };
  MATCH.pick.step = MATCH.pick.bf ? "first" : "bf";   // battlefield d'abord (113, 486.5), puis l'ordre des tours (115)
  // scènes de match (fx/tournoi*.js), une seule fois chacune : les légendes face à face avant la manche 1, le score avant les suivantes
  const fxd = fxMatch();
  if (nx.game === 1) { if (!MATCH.fxvs) { MATCH.fxvs = 1; FX.scene("vs", fxd); } }
  else if (MATCH.fxg !== nx.game) { MATCH.fxg = nx.game; FX.scene("manche", { ...fxd, game: nx.game, wins: MATCH.st.wins.slice() }); }
  if (nx.sideboard && !MATCH.sb[nx.game]) return sbOpen();
  prepRender();
}
// données communes des scènes : a = toi, b = l'IA ; ronde (à partir de 1) et n seulement en tournoi
const fxMatch = () => ({ a: MATCH.deck.legend, b: deckLegend(MATCH.ok), ronde: MATCH.tour ? MATCH.tour.k + 1 : 0, n: MATCH.tour ? MATCH.tour.n : 0, nb: RIVAL, adv: RIVAL, tete: tete(MATCH.lvl) });
// Plateau derrière la préparation quand aucune partie n'est affichée : légendes et Chosen Champions en place, rien d'autre (111 à 113).
function platVide(bf) {
  if (V) return;
  const D = [MATCH.deck, MATCH.nx.ai_deck || engineDeck(MATCH.ok)];
  PN = D.map(d => d.legend.split(",")[0]);
  const st = { v: 8, pts: [0, 0], bfs: [{ n: bf, u: [], c: null }], p: D.map(d => ({ hand: [], runes: [], base: [], gear: [], trash: [], champ: [d.champion], leg: { n: d.legend }, deck: d.main.length, rdeck: 12 })) }, no = new Set();
  $("board").innerHTML = `<div class="half p1 vide">${rowHTML(st, 1, no)}</div><div class="bfrow" style="--nb:2">${bf ? bfHTML(st, 0, no) : `<div class="bf"></div>`}<div class="bf"></div></div><div class="half p0 vide">${rowHTML(st, 0, no)}</div>`;
  renderTrack(st); fitBoard();
}
// Un battlefield à choisir : son illustration (celle du plateau), son nom et son effet, sans le cadre de la carte.
const bfTile = (b, on) => `<button data-pbf="${esc(b)}" aria-pressed="${on}"><span class="bfth" style="--art:url('${decor(b)}')"></span><b>${esc(b)}</b><span class="bftx">${esc(((cardInfo(b) || {}).tx || "").replace(/:rb_(\w+):/g, "[$1]"))}</span></button>`;
function prepRender() {
  const nx = MATCH.nx, P = MATCH.pick, st = MATCH.st;
  platVide(P.bf);
  const side = nx.sideboard ? `<button id="pSide" title="Modifier le sideboard" aria-label="Modifier le sideboard">Sideboard</button>` : "";
  const score = `<div class="mscore" id="pScore">Match : ${scoreTxt(st.wins)}${MATCH.sbDone ? ` · <span class="small">${esc(MATCH.sbDone)}</span>` : ""}${nx.ai_swaps ? ` · <span class="small" id="pAiSb">${esc(nx.ai_swaps > 1 ? `Sehuy a échangé ${nx.ai_swaps} cartes` : "Sehuy a échangé 1 carte")}</span>` : ""}</div>`, manche = `Manche ${nx.game} · BO3`;
  if (P.step === "bf") {
    const gone = st.bfs[0].filter(b => !nx.allowed.includes(b));
    tourModal(`<h3>Choisis ton battlefield</h3><div class="bfsub"><span>${manche}</span>${score}</div>${tourHead()}
      <div class="bfbig">${nx.allowed.map(b => bfTile(b, P.bf === b)).join("")}</div>
      ${gone.length ? `<div class="small rule" id="pGone">Déjà joué${gone.length > 1 ? "s" : ""} lors d'une manche gagnée par un joueur, retiré${gone.length > 1 ? "s" : ""} pour le reste du match (règle 486.5 ; après une nulle ils resservent, 486.5.a) : ${gone.map(esc).join(", ")}.</div>` : ""}
      <div class="small rule">Choix simultanés : Sehuy a choisi le sien sans voir le tien ; les deux sont révélés au lancement (règle 486.5).</div>
      <div class="big">${side}<button id="pRand">Au hasard</button><button class="main" id="pNext"${P.bf ? "" : " disabled"}>Continuer</button></div>`, prepRender);
    $("mbox").classList.add("bfpick");
    if ($("pSide")) $("pSide").onclick = () => sbOpen();
    $("mbox").querySelectorAll("[data-pbf]").forEach(b => b.onclick = () => { P.bf = b.dataset.pbf; prepRender(); });
    $("pRand").onclick = () => { P.bf = nx.allowed[Math.floor(Math.random() * nx.allowed.length)]; prepRender(); };
    $("pNext").onclick = () => { if (P.bf) { P.step = "first"; prepRender(); } };
    return;
  }
  let who;
  // tirage au sort (407.1) : la pièce montre nx.roll, déjà tiré par le moteur
  if (nx.game === 1 && !MATCH.fxcoin) { MATCH.fxcoin = 1; FX.scene("piece", { ...fxMatch(), win: nx.roll === 0 ? 0 : 1 }); }
  if (nx.game === 1) {
    who = `<div class="mres ${nx.roll === 0 ? "me" : "opp"}" id="pRoll">${nx.roll === 0 ? "Tu gagnes le tirage au sort." : "Sehuy gagne le tirage au sort."}</div>
      <div class="small rule">Règles 407.1-407.2 : le gagnant du tirage choisit de jouer en premier ou en second.</div>`;
  } else if (nx.chooser === 0) who = `<div class="mres">Tu as perdu la manche précédente : à toi de choisir.</div><div class="small rule">Règle 407.4 : le perdant de la manche précédente choisit.</div>`;
  else if (nx.chooser === 1) who = `<div class="mres">Sehuy a perdu la manche précédente : il choisit.</div><div class="small rule">Règle 407.4 : le perdant de la manche précédente choisit.</div>`;
  else who = `<div class="mres">Manche précédente nulle : même premier joueur.</div><div class="small rule">Règle 407.4 : après une nulle, le joueur qui a commencé recommence.</div>`;
  if (nx.chooser === 0) who += `<div class="prepq">Jouer en premier ou en second ?</div><div class="choices">
      <button data-pf="0" aria-pressed="${P.first === 0}">Jouer en premier</button><button data-pf="1" aria-pressed="${P.first === 1}">Jouer en second</button></div>`;
  else who += `<div class="prepdec" id="pDecision">${nx.chooser === 1 ? (nx.first === 1 ? "Sehuy choisit de jouer en premier." : "Sehuy choisit de jouer en second : tu commences.") : (nx.first === 0 ? "Tu commences." : "Sehuy commence.")}</div>`;
  const ready = P.first !== null && P.first !== undefined && P.bf;
  tourModal(`<h3>${manche}</h3>${tourHead()}${score}
    <ol class="psteps"><li class="done">Battlefield</li><li class="on">Qui commence</li></ol><section class="prep pbfdone"><span class="pbfth">${bfThumb(P.bf)}</span><div class="grow"><div class="grp">Ton battlefield</div><div id="pBf">${esc(P.bf)}</div></div>${nx.allowed.length > 1 ? `<button id="pBack">Changer</button>` : ""}</section>
    <section class="prep"><div class="grp">Qui commence</div>${who}</section>
    <div class="big">${side}<button class="main" id="bLaunch"${ready ? "" : " disabled"}>Lancer la manche ${nx.game}</button></div>`, prepRender);
  $("mbox").querySelectorAll("[data-pf]").forEach(b => b.onclick = () => { P.first = +b.dataset.pf; prepRender(); });
  if ($("pBack")) $("pBack").onclick = () => { P.step = "bf"; prepRender(); };
  if ($("pSide")) $("pSide").onclick = () => sbOpen();
  $("bLaunch").onclick = () => { if (!$("bLaunch").disabled) { closeModal(); launchGame(nx, P.bf, P.first); } };
}

// Sideboard entre deux manches : échanges 1 pour 1 (403.4), changement de Chosen Champion permis (601.1.c.4) : l'ancien
// va au sideboard ; si le nouveau vient du Main Deck, une carte de plus doit entrer pour garder sa taille (403.4.c).
let SB = null;
// ctx : deck de départ, manche, score affiché et suite (done(deck modifié ou null, résumé)) ; par défaut le match contre l'IA.
function sbOpen(ctx) {
  let x = null;
  if (!ctx) {
    // sbx : la liste d'avant les échanges de cette manche et ces échanges, gardés si la fenêtre se ferme ou si tu les modifies
    if (!MATCH.sbx || MATCH.sbx.game !== MATCH.nx.game) MATCH.sbx = { game: MATCH.nx.game, deck: MATCH.deck, mine: MATCH.mine };
    x = MATCH.sbx;
    ctx = { deck: x.deck, x, game: x.game, score: scoreTxt(MATCH.st.wins), done: (nd, txt) => {
      MATCH.deck = nd || x.deck; MATCH.mine = nd ? JSON.stringify(nd) : x.mine;
      if (!nd) x.out = x.inn = x.champ = null;
      MATCH.sb[x.game] = true; MATCH.sbDone = txt; matchSave(); prepRender(); } };
  }
  SB = { ctx, out: x && x.out || {}, inn: x && x.inn || {}, champ: x && x.champ || ctx.deck.champion, err: "" }; sbRender();
}
// aperçu du sideboard (grande carte) ; le survol ne change que lui, pas la fenêtre : un bouton sous la souris garde son clic
function sbPrevHTML(pv) {
  const pc = CAT.by[pv] || {};
  return `<div class="sbpimg" style="${artHD(pv)}"></div><div class="t">${esc(pv)}</div>
      <div class="small sbpi"><span>${[pc.s, pc.t].filter(Boolean).join(" ")}</span>${(pc.d || []).map(x => `<i class="rune" style="background:var(--${DOMC[x]})">${GLYPH[x]}</i>`).join("")}${pc.e !== "" && pc.e !== undefined ? `<span>coût ${pc.e}${+pc.p ? " + " + pc.p : ""}</span>` : ""}${pc.mi ? `<span>Might ${pc.mi}</span>` : ""}</div>`;
}
function sbRender() {
  if (SB.ctx.x) Object.assign(SB.ctx.x, { out: SB.out, inn: SB.inn, champ: SB.champ });
  const d = SB.ctx.deck, tally = xs => { const m = {}; for (const n of xs) m[n] = (m[n] || 0) + 1; return m; };
  const main = tally(d.main), side = tally(d.sideboard || []);
  const no = cnt(SB.out), ni = cnt(SB.inn);
  const lt = (CAT.by[d.legend] || {}).tg || [];
  // un champion du Main Deck exige une entrée de plus (403.4.c) : impossible sans sideboard
  const champs = [d.champion, ...[...new Set([...((d.sideboard || []).length ? d.main : []), ...(d.sideboard || [])])].filter(n => n !== d.champion && (c => c && c.t === "Unit" && c.s === "Champion" && c.tg.some(t => lt.includes(t)))(CAT.by[n]))];
  const C = n => CAT.by[n] || {};
  // une ligne : quantité restante, miniature, nom, coût ; − annule, la flèche fait sortir (→) ou entrer (←)
  const row = (n, q, k) => { const v = SB[k][n] || 0, c = C(n), a = esc(n);
    const undo = `<button class="u" data-sbm="${k}" data-n="${a}" aria-label="${k === "out" ? "Garder" : "Ne pas faire entrer"} ${a}"${v ? "" : " disabled"}>−</button>`;
    const go = `<button class="go" data-sbp="${k}" data-n="${a}" aria-label="${k === "out" ? "Sortir" : "Faire entrer"} ${a}" title="${k === "out" ? "Sortir vers le sideboard" : "Faire entrer dans le deck"}"${v < q ? "" : " disabled"}>${k === "out" ? "→" : "←"}</button>`;
    return `<div class="sbr ${v ? "on" : ""} ${SB.pv === n ? "pv" : ""}" data-pv="${a}">${k === "inn" ? go : ""}<span class="qb">×${q - v}</span>${thumb(n)}<span class="nm">${a}</span>${v ? `<i class="dl">${k === "out" ? "−" : "+"}${v}</i>` : ""}<span class="e">${c.e || ""}</span>${undo}${k === "out" ? go : ""}</div>`; };
  const sortN = o => Object.entries(o).sort((a, b) => ((+C(a[0]).e || 0) - (+C(b[0]).e || 0)) || a[0].localeCompare(b[0]));
  const chg = SB.champ !== d.champion;
  // nouveau champion pris dans le Main Deck (après échanges, comme le moteur) : il faut une entrée de plus
  const fromMain = chg && (main[SB.champ] || 0) - (SB.out[SB.champ] || 0) + (SB.inn[SB.champ] || 0) > 0;
  const need = no + (fromMain ? 1 : 0), bal = ni === need, changed = no || chg;
  const pv = SB.pv && (main[SB.pv] || side[SB.pv] || SB.pv === SB.champ) ? SB.pv : (sortN(side)[0] || sortN(main)[0] || [null])[0];
  const prev = pv ? `<aside class="sbp" id="sbPrev">${sbPrevHTML(pv)}</aside>` : "";
  tourModal(`<div class="sbhead"><h3>Sideboard</h3><span class="mscore">Manche ${esc(SB.ctx.game)} · Match : ${esc(SB.ctx.score)}</span></div>${tourHead()}
    ${champs.length > 1 ? `<label class="sbch" for="sbChamp">Chosen Champion (règle 601.1.c.4)<select id="sbChamp">${champs.map(n => `<option${n === SB.champ ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>` : `<div class="sbch1">Champion : <b>${esc(SB.champ)}</b></div>`}
    ${chg ? `<div class="small sbchx">${esc(d.champion)} va au sideboard ; ${esc(SB.champ)} vient du ${fromMain ? "Main Deck : fais entrer une carte de plus qu'il n'en sort (403.4.c)" : "sideboard"}.</div>` : ""}
    ${SB.err ? `<div class="small flash">${esc(SB.err)}</div>` : ""}
    ${splSbHTML()}
    <div class="sbcols"><div class="sbcol"><div class="grp">Main Deck<b>${d.main.length - no + ni - (fromMain ? 1 : 0)}/${d.main.length}</b></div>${sortN(main).map(([n, q]) => row(n, q, "out")).join("")}</div>
    <div class="sbcol"><div class="grp">Sideboard<b>${(d.sideboard || []).length - ni + no + (fromMain ? 1 : 0)}/${(d.sideboard || []).length}</b></div>${sortN(side).map(([n, q]) => row(n, q, "inn")).join("") || `<div class="small">Sideboard vide.</div>`}</div>${prev}</div>
    <div class="small rule">Échanges 1 pour 1 entre ton Main Deck et ton sideboard (règle 403.4) : → fait sortir une carte, ← en fait entrer une. Runes, légende et battlefields ne changent pas (403.4.b). Seul ce match est concerné : ton deck enregistré ne change pas (403.8).</div>
    <div class="sbbar"><div class="sbstat ${bal ? "ok" : "ko"}" id="sbStat">Sortent <b>${no}</b>${fromMain ? " + champion" : ""} · entrent <b>${ni}</b>${bal ? "" : fromMain ? ` : il en faut ${need} qui entrent (403.4.c)` : " : il en faut autant de chaque côté (403.4)"}</div>
    <div class="big"><button id="sbKeep">Garder le deck</button><button class="main" id="sbOk"${changed && bal ? "" : " disabled"}>Valider les échanges</button></div></div>`, sbRender);
  $("mbox").classList.add("wide", "sbbox");
  // aperçu : survol à la souris, toucher la ligne (hors boutons) sur téléphone
  $("mbox").querySelectorAll("[data-pv]").forEach(r => {
    const set = () => { if (SB.pv === r.dataset.pv) return; SB.pv = r.dataset.pv;
      $("mbox").querySelectorAll(".sbr.pv").forEach(x => x.classList.remove("pv")); r.classList.add("pv");
      const P = $("sbPrev"); if (P) P.innerHTML = sbPrevHTML(SB.pv); };
    if (HOVER) r.addEventListener("mouseenter", set);
    r.addEventListener("click", e => { if (!e.target.closest("button")) set(); });
  });
  $("mbox").querySelectorAll("[data-sbp],[data-sbm]").forEach(b => b.onclick = () => {
    const k = b.dataset.sbp || b.dataset.sbm, n = b.dataset.n, o = SB[k];
    o[n] = (o[n] || 0) + (b.dataset.sbp ? 1 : -1); if (o[n] <= 0) delete o[n];
    SB.err = ""; SB.pv = n; const y = $("mbox").scrollTop; sbRender(); $("mbox").scrollTop = y;
  });
  if ($("sbPlan")) $("sbPlan").onclick = () => splApply();
  if ($("sbChamp")) $("sbChamp").onchange = e => { SB.champ = e.target.value; sbRender(); };
  $("sbKeep").onclick = () => SB.ctx.done(null, "deck gardé");
  $("sbOk").onclick = async () => {
    const ex = o => Object.entries(o).flatMap(([n, q]) => Array(q).fill(n));
    try {
      const nd = await J(T.match_swap(JSON.stringify(d), JSON.stringify(ex(SB.out)), JSON.stringify(ex(SB.inn)), SB.champ !== d.champion ? SB.champ : null));
      const txt = `${ni} échange${ni > 1 ? "s" : ""}${SB.champ !== d.champion ? ", champion : " + SB.champ : ""}`;
      toast("Deck modifié pour ce match : " + txt + ".");
      SB.ctx.done(nd, txt);
    } catch (err) { SB.err = String(err.message || err).split("\n").filter(Boolean).slice(-1)[0]; sbRender(); }
  };
}

// Lance une manche : graine de la manche, ton battlefield, premier joueur ; celui de l'IA (nx.ai_bf) a été choisi avant.
async function launchGame(nx, bf, first) {
  const lvl = MATCH.lvl;
  GEN++;
  MEP = 0;
  working = true;   // l'ancien plateau ne se joue plus pendant que le moteur crée la partie
  const kept = recKeep();
  try { META = await J(T.new(nx.seed, bf || null, first === null || first === undefined ? null : +first, +lvl, MATCH.mine, MATCH.opp, nx.ai_bf)); }
  catch (err) { working = false; setupForm(String(err.message || err).split("\n").filter(Boolean).slice(-1)[0]); return; }
  PARTIES.set(META, artsPartie(MATCH.mk, MATCH.mine, MATCH.opp));
  PN = META.names;
  try { CARDS = await J(T.cards()); } catch (err) { working = false; throw err; }
  LOG = []; LOGSTACK = []; V = null; lastAI = null; toast(""); recapReset();
  TUNDO = false; TBASE = null; MATCH.cur = { game: nx.game, done: false, prev: null }; delete MATCH.old; matchSave();
  // bf et first enregistrés tels que joués : la partie se rejoue à l'identique avec obf (battlefield de l'IA).
  recStart(META, META.bf[0], String(META.first), lvl, MATCH.mine, MATCH.opp);
  FX.debut = !bo3();   // ouverture (fx/moments.js) au premier rendu ; en BO3, la scène « vs » a déjà présenté les légendes
  REC.mk = MATCH.mk;   // ton deck : retrouve l'art de chaque exemplaire à la reprise et au replay
  REC.ok = MATCH.ok;   // celui de Sehuy : « Revanche » après une reprise
  REC.obf = nx.ai_bf; REC.match = { id: MATCH.id, mode: MATCH.mode, game: nx.game, seed: MATCH.st.seed, ...(MATCH.tour ? { tour: MATCH.tour } : {}) };
  if (MATCH.tour) REC.think = tmsGet();
  $("gmeta").textContent = `Donne ${MATCH.st.seed}${bo3() ? " · BO3" : ""}${tourTag()} · ${PN[0]} contre ${PN[1]} · ${META.first === 0 ? "tu commences" : PN[1] + " commence"} · ${META.bf[0]} / ${META.bf[1]} · Sehuy, ${lvlName(lvl)}`;
  $("gres").hidden = true;
  matchChip();
  if (kept) toast(KEPT); else if (bo3()) toast(`Battlefields révélés : toi ${META.bf[0]} · ${RIVAL} ${META.bf[1]}`);
  if (bo3()) { const g = GEN; FX.scene("champs", { ...fxMatch(), bfa: META.bf[0], bfb: META.bf[1], first: META.first, game: nx.game }); await FX.idle(); if (g !== GEN) return; }   // battlefields révélés ensemble (486.5)
  await pump(J(T.step()));
}
function matchChip() {
  const c = $("gmatch"); if (!c) return;
  c.hidden = !bo3();
  if (!bo3()) return;
  const g = MATCH.cur ? MATCH.cur.game : 1;
  c.textContent = MATCH.st.over ? `Match ${MATCH.st.winner === 0 ? "gagné" : MATCH.st.winner === 1 ? "perdu" : "nul"} · ${scoreTxt(MATCH.st.wins)}` : `Manche ${g} · ${scoreTxt(MATCH.st.wins)}`;
}
// Fin d'une manche (appelée au rendu de fin de partie) : enregistre la manche dans l'état du match. La réponse du moteur
// arrive après le rendu : pendant l'attente (cur.rec), le bouton de fin reste éteint, puis la fin est redessinée.
async function matchFinish(v) {
  if (!MATCH || !MATCH.cur || MATCH.cur.done || MATCH.cur.rec) return;
  const cur = MATCH.cur, st0 = MATCH.st;
  cur.rec = true;
  let st;
  try { st = await J(T.match_record(JSON.stringify(st0), META.first, JSON.stringify(META.bf), v.winner === 0 || v.winner === 1 ? v.winner : -1)); }
  catch (err) { console.error(err); return; }
  finally { cur.rec = false; }
  if (MATCH.cur !== cur || !V || V.winner === null || V.winner === undefined) return;   // manche reprise ou quittée entre-temps
  cur.prev = st0; MATCH.st = st; cur.done = true; matchSave();
  if (REC && REC.match) { REC.match.wins = st.wins.slice(); if (REC.result) recSave(true); }
  matchChip();
  if (!RP) show(V);
}
// « Reprendre » après la fin d'une manche : la manche continue, elle sort du score du match.
function matchUndoFinish() { if (MATCH && MATCH.cur && MATCH.cur.done) { MATCH.st = MATCH.cur.prev; MATCH.cur.done = false; if (REC && REC.match) delete REC.match.wins; matchSave(); matchChip(); } }
const matchOverTxt = () => { const w = MATCH.st.wins, k = MATCH.st.winner; return k === 0 ? `Victoire du match ${w[0]}-${w[1]}` : k === 1 ? `Défaite du match ${w[0]}-${w[1]}` : `Match nul ${w[0]}-${w[1]}`; };

// Fait jouer l'IA pas à pas jusqu'à ce que ce soit à toi (ou fin de partie), avec une courte pause après chacun de ses coups.
// Le moteur répond de façon asynchrone (worker) et la page reste utilisable pendant que l'IA réfléchit : si une autre
// partie est lancée entre-temps (GEN change), cette boucle s'arrête sans rien dessiner.
let GEN = 0;
const pause = ms => sleep(SET.vit ? ms / 3 : ms);
// Main adverse révélée par mon effet : rien n'avance tant que je n'ai pas touché « Continuer » (working reste vrai, les coups d'un
// ami en duel attendent aussi). Une autre partie lancée ou une concession demandée lève l'attente.
async function voirMain(v, gen) {
  if (CONCEDING === gen || !mainAVoir(v)) return;
  MAINOUV = gen; MAINOUVT = Date.now();
  renderCtrl(v); decorate();
  while (MAINOUV === gen && gen === GEN && CONCEDING !== gen) await sleep(40);
  if (gen !== GEN) return;
  MAINOUV = -1; MAINVUE = mainRev(v);
  renderCtrl(v); decorate();
}
async function pump(v) {
  working = true;
  const gen = GEN;
  try {
    v = await v;   // pump(J(T.step())) : la réponse du worker arrive plus tard
    if (gen !== GEN) return;
    show(v);
    await voirMain(v, gen);
    if (gen !== GEN) return;
    for (;;) {
      while (v.busy && CONCEDING !== gen) {   // concession demandée : on s'arrête après le coup en cours
        await pause(v.ai ? 650 : (v.log.length ? 120 : 0));
        if (gen !== GEN) return;
        if (CONCEDING === gen) break;
        v = await thinking(J(T.step()));
        if (gen !== GEN) return;
        show(v);
        await voirMain(v, gen);
        if (gen !== GEN) return;
      }
      const au = CONCEDING === gen ? null : autoStep(v);
      if (!au) break;
      // le temps de voir ce qui est sur la chaîne avant qu'elle se résolve
      if (au === "pass") { await pause((v.st.chain || []).length ? 1100 : 500); if (gen !== GEN) return; if (CONCEDING === gen || autoStep(v) !== au) break; }
      v = await thinking(autoPlay(v, au));
      if (gen !== GEN) return;
      show(v);
      await voirMain(v, gen);
      if (gen !== GEN) return;
    }
    if (TBASE && strict() && v.dec && !v.ask) {
      const a = await TBASE, b = await J(T.flag());
      if (gen !== GEN) return;
      TUNDO = !!a && a.n === b.n;
    }
  } catch (err) {
    if (gen !== GEN) return;
    // coup refusé par le moteur : on le montre et on rend la main, la partie est intacte (« Reprendre » marche). Un plantage passe par moteurMort.
    console.error(err);
    working = false;
    toast("Erreur du moteur : " + String(err.message || err).split("\n").filter(Boolean).slice(-1)[0], "flash");
    if (V) show(V);
    return;
  }
  working = false;
  handT = Date.now();
  show(v);
  if (REC && !DU && !REC.result && REC.moves.length) recSave(false);   // coups de l'IA compris : une reprise n'a rien à recalculer
}

// Coups joués tout seuls (2026-12-21), contre l'IA seulement (jamais en duel, replay, exercice, tutoriel ou bac à sable) :
// « pass » : « Passer » est la SEULE option (réglage rbt-autopass) ; « rune » : le moteur demande quelle rune recycler et
// toutes les options sont identiques (même domaine, même état prête / épuisée : une rune n'a rien d'autre, pas de Gold).
const passOnly = v => !!(v && v.dec && !v.ask && v.dec.options.length === 1 && v.dec.options[0].k === "pass");
function autoStep(v) {
  if (DU || RP || bacOn() || (TUTO && TUTO.meta === META) || !REC || REC.result || !v || v.busy || v.wait) return null;
  if (v.winner !== null && v.winner !== undefined) return null;
  if (v.ask) return v.ask.kind === "pay_rune" && new Set(v.ask.options).size === 1 ? "rune" : null;
  if (!SET.autopass || !passOnly(v)) return null;
  return v.seen && v.seen.length && SEENX !== JSON.stringify(v.seen) ? null : "pass";   // cartes révélées : attendre « OK »
}
// Enregistré comme un coup normal (la partie se rejoue à l'identique) ; le 5e champ « auto » dit qu'il a été passé tout seul.
function autoPlay(v, au) {
  handT = Date.now();   // coup joué tout seul : temps de réflexion nul
  mode = null; sel = null;
  if (au === "rune") { recMove(["ans", 0, v.ask.kind + " : " + v.ask.options[0], v.st.t]); return J(T.answer("0")); }
  const o = v.dec.options[0];
  TBASE = null;   // passé tout seul : le coup d'avant ne se reprend plus en tournoi
  PASSE = true;
  LOGSTACK.push(LOG.length);
  SFX.play("pass");
  recMove(["act", o.i, o.label, v.st.t, "auto"]);
  recapAdd({ auto: true });
  return J(T.act(o.i));
}

