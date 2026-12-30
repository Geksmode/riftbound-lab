// ---------- préparation d'une manche (règles du match : 407, 485, 486, 403 ; les deux places sont humaines)
// Scènes du match (fx/tournoi*.js), comme contre l'IA : chacun les voit de son côté (a = toi, b = l'ami). Elles se jouent sur
// chaque appareil sans rien envoyer : les passer ou les avoir coupées ne change rien pour l'autre. Jamais à une reprise (duelResume).
const fxDuel = () => ({ a: DU.decks[DU.place].legend, b: DU.decks[1 - DU.place].legend, ronde: 0, n: 0, nb: oppName(), adv: oppName(), duel: true });
async function duelBegin() {
  sess.set("rbt-duel-mid", DU.mid || "");
  netChip();
  await duelPrepNew();
  FX.scene("vs", fxDuel()); FX.scene("piece", { ...fxDuel(), win: DU.prep.nx.roll === DU.place ? 0 : 1 });
  hideMenu(); closeModal();
  duelPrepUI(true);
}
async function duelPrepNew() {
  const nx = await J(T.match_duel_next(JSON.stringify(DU.st)));
  const P = { game: nx.game, nx, chooser: nx.chooser, first: nx.chooser === null || nx.chooser === undefined ? nx.first : null,
    bf: [null, null], pick: null, deck: [null, null], sb: [!nx.sideboard, !nx.sideboard], started: false };
  if (P.chooser === undefined) P.chooser = null;
  if (DU.mode === "bo1" && nx.bo1_bfs) P.bf = nx.bo1_bfs.slice();
  for (const p of [0, 1]) if (!P.bf[p] && nx.allowed[p].length === 1) P.bf[p] = nx.allowed[p][0];
  if (!nx.sideboard) P.deck = DU.decks.slice();
  DU.prep = P; DU.prepShown = false;
}
const prepOpen = () => DU && DU.prepShown && !$("modal").hidden;
function duelPrepRefresh() { if (prepOpen() && !DU.sbOpen) duelPrepUI(); }
function duelNextGame() {
  if (!DU || !DU.prep) return;
  const g = DU.prep.game;
  if (DU.fxg !== g) { DU.fxg = g; FX.scene("manche", { ...fxDuel(), game: g, wins: [DU.st.wins[DU.place], DU.st.wins[1 - DU.place]] }); }
  duelPrepUI(true);
}
// fin du match : la fiche du résultat, puis le menu
function duelOut() {
  if (!DU) return showMenu();   // duel déjà quitté : ce bouton de fin est resté sur l'ancienne table
  const w = DU.st.winner, me = DU.place;
  if (DU.mode === "bo3") FX.scene("ronde", { ...fxDuel(), res: w === me ? "w" : w === 1 - me ? "l" : "d", wins: [DU.st.wins[me], DU.st.wins[1 - me]] });
  duelLeave(); showMenu();
}
function duelPrepUI(force) {
  const P = DU && DU.prep; if (!P || P.started) return;
  if (!force && !prepOpen()) return;
  DU.prepShown = true;
  const me = DU.place, op = 1 - me, on = oppName(), nx = P.nx;
  if (!P.sb[me]) {   // sideboard d'abord (403 : permis à partir de la manche 2, sauf après une nulle)
    if (!DU.sbOpen) { DU.sbOpen = true; sbOpen({ deck: DU.decks[me], game: P.game, score: duelScore(), done: (nd, txt) => {
      const d = nd || DU.decks[me]; DU.sbOpen = false; P.deck[me] = d; P.sb[me] = true; DU.sbDone = txt;
      duelSend({ t: "deck", game: P.game, deck: d }); duelPrepUI(true); hostMaybeStart(); } }); }
    return;
  }
  let who;
  if (P.game === 1) who = `<div class="mres ${nx.roll === me ? "me" : "opp"}" id="pRoll">${nx.roll === me ? "Tu gagnes le tirage au sort." : esc(on) + " gagne le tirage au sort."}</div>
      <div class="small rule">Règles 407.1-407.2 : le gagnant du tirage choisit de jouer en premier ou en second.</div>`;
  else if (P.chooser === me) who = `<div class="mres">Tu as perdu la manche précédente : à toi de choisir.</div><div class="small rule">Règle 407.4 : le perdant de la manche précédente choisit.</div>`;
  else if (P.chooser === op) who = `<div class="mres">${esc(on)} a perdu la manche précédente : à lui de choisir.</div><div class="small rule">Règle 407.4 : le perdant de la manche précédente choisit.</div>`;
  else who = `<div class="mres">Manche précédente nulle : même premier joueur.</div><div class="small rule">Règle 407.4 : après une nulle, le joueur qui a commencé recommence.</div>`;
  if (P.first === null && P.chooser === me) who += `<div class="prepq">Jouer en premier ou en second ?</div><div class="choices">
      <button data-df="first">Jouer en premier</button><button data-df="second">Jouer en second</button></div>`;
  else if (P.first === null) who += `<div class="prepdec" id="pDecision"><span class="think"><i></i>${esc(on)} choisit qui commence…</span></div>`;
  else who += `<div class="prepdec" id="pDecision">${P.first === me ? "Tu commences." : esc(on) + " commence."}</div>`;
  let bfs;
  if (DU.mode === "bo1") bfs = `<div class="prepq">Tirés au hasard (règle 485.5)</div><div class="small" id="pBfs">Toi : <b>${esc(P.bf[me])}</b> · ${esc(on)} : <b>${esc(P.bf[op])}</b></div>`;
  else {
    const both = P.bf[0] && P.bf[1], gone = DU.st.bfs[me].filter(b => !nx.allowed[me].includes(b));
    bfs = P.bf[me] ? `<div class="prepq">Ton battlefield : <b id="pMyBf">${esc(P.bf[me])}</b></div>`
      : `<div class="prepq">Choisis ton battlefield</div><div class="choices bfch">${nx.allowed[me].map(b => `<button data-dbf="${esc(b)}" aria-pressed="${P.pick === b}">${bfThumb(b)}<span>${esc(b)}</span></button>`).join("")}</div>
        <div class="big"><button class="main" id="bDuelBf"${P.pick ? "" : " disabled"}>Valider mon battlefield</button></div>`;
    bfs += `<div class="small" id="pOppBf">${both ? `${esc(on)} : <b>${esc(P.bf[op])}</b>` : P.bf[op] ? `${esc(on)} a choisi son battlefield : il sera révélé quand vous aurez choisi tous les deux (règle 486.5).` : `<span class="think"><i></i>${esc(on)} choisit son battlefield…</span>`}</div>`;
    if (gone.length) bfs += `<div class="small rule" id="pGone">Déjà joué${gone.length > 1 ? "s" : ""} lors d'une manche gagnée, retiré${gone.length > 1 ? "s" : ""} pour le reste du match (règle 486.5) : ${gone.map(esc).join(", ")}.</div>`;
  }
  const waitSb = !P.sb[op] ? `<div class="small" id="pOppSb"><span class="think"><i></i>${esc(on)} fait son sideboard…</span></div>` : "";
  const ready = P.first !== null && P.bf[0] && P.bf[1] && P.sb[0] && P.sb[1];
  openModal(`<h3>Manche ${esc(P.game)} · ${esc(DU.mode.toUpperCase())} · duel</h3><div class="mscore" id="pScore">Match : ${esc(duelScore())}${DU.sbDone && P.game > 1 ? ` · <span class="small">${esc(DU.sbDone)}</span>` : ""}</div>
    <section class="prep"><div class="grp">Qui commence</div>${who}</section>
    <section class="prep"><div class="grp">Battlefield</div>${bfs}${waitSb}</section>
    <div class="mstat ok" id="pReady">${ready ? "Tout est choisi : la manche démarre…" : "La manche démarre dès que vous avez tous les deux choisi."}</div>
    <div class="big"><button id="bDuelQuit">Quitter le duel</button></div>`, false);
  $("mbox").querySelectorAll("[data-df]").forEach(b => b.onclick = () => {
    if (P.first !== null) return;
    P.first = b.dataset.df === "first" ? me : op;
    duelSend({ t: "first", game: P.game, v: P.first }); duelPrepUI(true); hostMaybeStart();
  });
  $("mbox").querySelectorAll("[data-dbf]").forEach(b => b.onclick = () => { P.pick = b.dataset.dbf; duelPrepUI(true); });
  if ($("bDuelBf")) $("bDuelBf").onclick = () => { if (!P.pick || P.bf[me]) return; P.bf[me] = P.pick; duelSend({ t: "bf", game: P.game, v: P.pick }); duelPrepUI(true); hostMaybeStart(); };
  $("bDuelQuit").onclick = () => { if (confirm("Quitter le duel ? Ton ami sera prévenu.")) { duelLeave(); closeModal(); showMenu(); } };
}
// L'hôte lance la manche dès que tout est choisi et envoie les arguments de duel_new.
async function hostMaybeStart() {
  const P = DU && DU.prep;
  if (!P || DU.role !== "host" || P.started) return;
  if (P.first === null || !P.bf[0] || !P.bf[1] || !P.sb[0] || !P.sb[1]) return;
  const args = [P.nx.seed, P.bf[0], P.bf[1], P.first, JSON.stringify(P.deck[0]), JSON.stringify(P.deck[1])];
  duelSend({ t: "start", game: P.game, args });
  await duelStartGame(args, P.game);
}

// ---------- manche
// L'appelant tient working à vrai : les entrées de l'adversaire attendent que la manche soit créée dans le moteur.
async function duelEngine(args, game) {
  MEP = DU.place; GEN++;
  if (DU.prep) DU.prep.started = true;   // avant toute attente : hostMaybeStart ne lance pas la manche deux fois
  DU.game = { no: game, args, inputs: [], done: false };
  META = await J(T.duel_new(args[0], args[1], args[2], args[3], args[4], args[5], MEP, DU.names.slice()));
  PARTIES.set(META, artsPartie(store.get("rbt-duel-deck"), args[4], args[5]));
  if (REC && recT) recSave(true);
  PN = META.names; CARDS = await J(T.cards());
  LOG = []; LOGSTACK = []; V = null; lastAI = null; sel = null; mode = null; toast("");
  DU.decks = [J(args[4]), J(args[5])];
  DU.prepShown = false; DU.sbOpen = false;
  // une manche = un enregistrement (id stable : le rechargement de l'invité réécrit le même)
  REC = { id: `${DU.mid}-g${game}-p${MEP}`, ver: PAGE_VER, kind: "duel", duel: { room: DU.code, me: MEP, names: PN.slice() }, args, inputs: [],
    seed: META.seed, names: PN.slice(), bfs: META.bf, whoFirst: META.first, started: new Date().toISOString(), result: null,
    match: { id: DU.mid, mode: DU.mode, game, seed: DU.st.seed }, commit: BUILD.commit, engine: BUILD.engine };
  chip("");
  closeModal(); hideMenu();
  $("gmeta").textContent = `Duel · room ${DU.code} · ${DU.mode.toUpperCase()} · ${PN[MEP]} contre ${PN[OPP()]} · ${META.first === MEP ? "tu commences" : PN[OPP()] + " commence"} · ${META.bf[MEP]} / ${META.bf[OPP()]}`;
  $("gres").hidden = true;
  duelChip(); netChip();
}
function duelChip() {
  const c = $("gmatch"); if (!c || !DU) return;
  c.hidden = false;
  c.textContent = DU.st.over ? `Match ${DU.st.winner === MEP ? "gagné" : DU.st.winner === OPP() ? "perdu" : "nul"} · ${duelScore()}` : `Manche ${DU.game ? DU.game.no : 1} · ${duelScore()}`;
}
async function duelStartGame(args, game) {
  while (working) await sleep(25);
  working = true;
  try { await duelEngine(args, game); }
  catch (err) { working = false; console.error(err); toast("Erreur du moteur : " + errTxt(err), "flash"); return; }
  toast(`Battlefields révélés : toi ${META.bf[MEP]} · ${PN[OPP()]} ${META.bf[OPP()]}`);
  // battlefields révélés ensemble ; working reste vrai : les coups de l'ami, s'il a passé la scène, attendent (duelHandle)
  const d = DU, gen = GEN;
  FX.scene("champs", { ...fxDuel(), bfa: META.bf[MEP], bfb: META.bf[OPP()], first: META.first === MEP ? 0 : 1, game });
  await FX.idle();
  if (gen !== GEN) return;
  if (DU !== d) { working = false; return; }   // duel quitté pendant la scène
  await pump(J(T.step()));
}
// Invité coupé de l'hôte : rien ne se joue, le coup serait effacé au retour (l'hôte renvoie ses entrées).
function duelCoupe() {
  if (!DU || DU.role !== "guest" || (DU.conn && DU.conn.open)) return false;
  toast("Connexion perdue : attends que le duel reprenne.", "flash"); return true;
}
// Entrée du joueur local : numérotée, envoyée, puis appliquée par choose / answer.
function duelLocal(op, v, label, k) {
  const g = DU.game; if (!g) return;
  const n = g.inputs.length;
  g.inputs.push([op, v, MEP, k || ""]);
  duelSend({ t: "in", g: g.no, n, op, v, k: k || "" });
  if (REC && REC.inputs) { REC.inputs.push([op, v, MEP, label, V ? V.st.t : 0]); recSave(false); }
}
// Entrée de l'adversaire : même fonction du moteur, même valeur, même ordre.
async function duelApply(op, v, k) {
  const g = DU.game;
  g.inputs.push([op, v, OPP(), k || ""]);
  if (op === "act") LOGSTACK.push(LOG.length);
  if (REC && REC.inputs) { REC.inputs.push([op, v, OPP(), "", V ? V.st.t : 0]); recSave(false); }
  sel = null; mode = null; lastAI = null; $("pop").hidden = true;
  working = true;
  await pump(J(op === "act" ? T.act(v) : T.answer(JSON.stringify(v))));
}
// « Reprendre » en duel (règle de table) : le joueur peut annuler son dernier coup tant qu'il n'a pas passé le focus,
// c'est-à-dire tant que l'adversaire n'a rien joué depuis et que la décision est encore la sienne. Jamais un « Passer »
// ni un « Terminer le tour ». Rend l'indice de l'entrée à retirer (avec les réponses qui l'ont suivie), ou -1.
// who = place du joueur qui reprend : MEP pour soi ; l'autre place pour vérifier une annulation reçue (sans la main).
function duelUndoIdx(who = MEP) {
  const g = DU && DU.game;
  if (!g || g.done || !V || (V.winner !== null && V.winner !== undefined)) return -1;
  if (who === MEP && (working || !V.dec || V.wait || V.ask || V.busy)) return -1;
  for (let j = g.inputs.length - 1; j >= 0; j--) {
    const [op, , pl, k] = g.inputs[j];
    if (pl !== who) return -1;                           // l'adversaire a joué depuis : le focus est passé
    if (op === "act") return k && k !== "pass" && k !== "end" ? j : -1;
  }
  return -1;
}
function duelUndo() {
  const j = duelUndoIdx(); if (j < 0 || duelCoupe()) return;
  duelSend({ t: "undo", g: DU.game.no, n: j });
  duelUndoApply(j, "Coup repris.");
}
async function duelUndoApply(j, msg) {
  const g = DU.game;
  g.inputs.length = j;
  if (REC && REC.inputs) { REC.inputs.length = Math.min(REC.inputs.length, j); recSave(false); }
  fxRun.skip = true;
  const n = LOGSTACK.length ? LOGSTACK.pop() : LOG.length;
  LOG = LOG.slice(0, n);
  working = true;
  let v;
  try { v = await J(T.undo()); } catch (err) { working = false; console.error(err); toast("Reprise impossible : " + errTxt(err), "flash"); return; }
  working = false;
  v.log = []; addLog([]); toast(msg);
  sel = null; mode = null; lastAI = null; $("pop").hidden = true; show(v);
}
// Retour de l'invité après une coupure : il compare ses coups à ceux de l'hôte. Ceux de l'hôte qui lui manquent sont joués,
// les siens qui se sont perdus sont renvoyés ; faux si les deux parties ne se suivent pas (il faut alors tout refaire).
async function duelRattrape(m) {
  if (!DU.st || String(m.mid) !== DU.mid) return false;
  const g = DU.game, h = m.game, debut = (a, b) => a.length <= b.length && JSON.stringify(a) === JSON.stringify(b.slice(0, a.length));
  if (h) {
    if (!g || g.no !== h.no || !V || !Array.isArray(h.inputs)) return false;
    const eux = h.inputs.slice(g.inputs.length), nous = g.inputs.slice(h.inputs.length);
    if (debut(g.inputs, h.inputs) && eux.every(x => x[2] === OPP())) {
      for (const [op, v, , k] of eux) {
        while (working) await sleep(25);
        if (!V || V.wait !== "adversaire") return false;   // même contrôle que pour un coup reçu en direct
        await duelApply(op, v, k);
      }
      if (DU && DU.recP) await DU.recP;
    } else if (debut(h.inputs, g.inputs) && nous.every(x => x[2] === MEP)) {
      nous.forEach(([op, v, , k], i) => DU.lien.send({ t: "in", g: g.no, n: h.inputs.length + i, op, v, k }));
    } else return false;
  } else if (g || !DU.prep) return false;
  const P = DU && DU.prep, hp = m.prep;
  if (P && hp && hp.game === P.game && !P.started) {   // choix de l'hôte faits pendant la coupure
    if (P.first === null && (hp.first === 0 || hp.first === 1)) P.first = hp.first;
    if (!P.bf[0]) P.bf[0] = hp.bf[0];
    if (!P.sb[0] && hp.sb[0]) { P.sb[0] = true; P.deck[0] = hp.deck[0]; }
    duelPrepRefresh();
  }
  return true;
}
// Nos choix de préparation, renvoyés après une coupure (l'hôte ignore ceux qu'il a déjà).
function duelChoix() {
  const P = DU && DU.prep, me = DU && DU.place;
  if (!P || P.started) return;
  if (P.chooser === me && P.first !== null) duelSend({ t: "first", game: P.game, v: P.first });
  if (P.bf[me]) duelSend({ t: "bf", game: P.game, v: P.bf[me] });
  if (P.nx.sideboard && P.sb[me]) duelSend({ t: "deck", game: P.game, deck: P.deck[me] });
}
// Rechargement de l'invité : on refait la manche avec les arguments et toutes les entrées gardés par l'hôte.
async function duelResume(m) {
  if (await duelRattrape(m)) return;
  Object.assign(DU, duelNet(m), { prep: m.prep ? { ...m.prep, game: +m.prep.game || 1 } : m.prep });
  sess.set("rbt-duel-mid", DU.mid || "");
  if (DU.st.over) { duelLeave(); showMenu(); toast("Ce match est terminé."); return; }
  if (!m.game || m.game.fini) {
    DU.game = null; hideMenu(); closeModal();
    if (DU.prep) { DU.prep.started = false; DU.sbOpen = false; duelPrepUI(true); }
    return;
  }
  while (working) await sleep(25);
  working = true;
  try {
    await duelEngine(m.game.args, m.game.no);
    const run = async v => { v = await v; addLog(v.log || []); v.log = []; while (v.busy) { v = await J(T.step()); addLog(v.log || []); v.log = []; } return v; };
    let v = await run(J(T.step()));
    for (const [op, x, pl, k] of m.game.inputs) {
      if (op === "act") LOGSTACK.push(LOG.length);
      v = await run(J(op === "act" ? T.act(x) : T.answer(JSON.stringify(x))));
      DU.game.inputs.push([op, x, pl, k || ""]); REC.inputs.push([op, x, pl, "", v.st.t]);
    }
    working = false;
    show(v);
    toast(`Partie reprise : ${m.game.inputs.length} coups rejoués.`);
  } catch (err) { working = false; console.error(err); toast("Reprise impossible : " + errTxt(err), "flash"); }
}
// Fin de manche : score du match des deux côtés (match_record), puis préparation de la suivante.
function duelCtrlEnd(v) {
  const M = $("bMain"), I = $("turnInfo"), w = v.winner === MEP, l = v.winner === OPP();
  const g = DU.game;
  if (g && !g.done) { g.done = true; DU.recP = duelRecord(v, g); }
  if (DU.recP) { M.disabled = true; M.textContent = "…"; return; }   // la réponse du moteur redessine la fin
  duelChip();
  I.innerHTML = `<b class="${w ? "me" : "opp"}">${w ? "Victoire !" : l ? "Défaite" : "Partie nulle"}</b> ${v.st.pts[MEP]}-${v.st.pts[OPP()]}<span class="tn">Match : ${esc(duelScore())}</span>`;
  $("gres").hidden = false; $("gres").className = "res " + (w ? "w" : "l"); $("gres").textContent = `${w ? "Victoire" : l ? "Défaite" : "Nulle"} ${v.st.pts[MEP]}-${v.st.pts[OPP()]}`;
  M.disabled = false;
  if (!DU.st.over) { M.textContent = "Manche suivante"; M.onclick = () => duelNextGame(); }
  else { M.textContent = "Retour au menu"; M.onclick = duelOut; }
}
// Enregistre la manche finie dans le match (réponse du moteur plus tard), prépare la suivante, puis redessine la fin.
// Les messages de l'adversaire attendent DU.recP (duelHandle) : un choix pour la manche suivante n'est pas perdu.
async function duelRecord(v, g) {
  const d = DU;
  try { d.st = await J(T.match_record(JSON.stringify(d.st), META.first, JSON.stringify(META.bf), v.winner === 0 || v.winner === 1 ? v.winner : -1)); }
  catch (err) { console.error(err); toast("Erreur du moteur : " + errTxt(err), "flash"); }
  try {
    if (REC && REC.match) REC.match.wins = d.st.wins.slice();
    recFinish(v);
    if (!d.st.over) await duelPrepNew(); else d.prep = null;
  } finally { d.recP = null; }
  if (DU === d && V && !RP) show(V);
}
const duelOverTxt = () => { const w = DU.st.wins, k = DU.st.winner, s = `${w[MEP]}-${w[OPP()]}`; return k === MEP ? `Victoire du match ${s}` : k === OPP() ? `Défaite du match ${s}` : `Match nul ${s}`; };
function duelEndHTML() {
  const w = V.winner === MEP, l = V.winner === OPP();
  const head = `<span class="ft big ${w ? "me" : "opp"}">${w ? "Victoire !" : l ? "Défaite" : "Partie nulle"} ${V.st.pts[MEP]}-${V.st.pts[OPP()]}</span>`;
  if (!DU.st.over) return head + `<span class="ft" id="fScore">Manche ${DU.game ? esc(DU.game.no) : ""} terminée · Match : ${esc(duelScore())}</span>
    <div class="prow"><button class="go" id="bNextGame">Manche suivante</button></div>`;
  return head + `<span class="ft big ${DU.st.winner === MEP ? "me" : "opp"}" id="fScore">${duelOverTxt()}</span><div class="prow"><button class="go" id="bDuelMenu">Retour au menu</button></div>`;
}
addEventListener("pagehide", e => { if (!DU || DU.role !== "host") return; duelSend({ t: "bye" }); if (!e.persisted && DU.lien) DU.lien.stop(); });

