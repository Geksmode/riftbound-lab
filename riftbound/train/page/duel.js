// ------------------------------------------------------------ duel entre amis (PeerJS ; moteur : train.duel_new, match_duel_next)
// Chaque navigateur fait tourner toute la partie ; seules les entrées (act / answer) passent par le réseau, numérotées et
// appliquées dans le même ordre des deux côtés (le moteur est déterministe). L'hôte (place 0) crée le match et garde les
// arguments et les entrées de la manche : l'invité qui recharge sa page les reçoit ({t:"resume"}) et rejoue tout.
// Protocole et décisions : docs/wiki/pages/duel.md.
const CODE_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // sans I, L, O, 0, 1 (ambigus à l'oral et à l'écrit)
let DU = null, DMODE = store.get("rbt-duel-mode") === "bo1" ? "bo1" : "bo3";
const sess = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }, del(k) { try { sessionStorage.removeItem(k); } catch (e) {} } };
function peerOpts() {
  const m = /[?&]peer=([^&#]+)/.exec(location.search);
  if (!m) return { debug: 0 };   // serveur public de mise en relation 0.peerjs.com
  const [host, port] = decodeURIComponent(m[1]).split(":");
  // serveur local des robots seulement : un lien piégé enverrait sinon la mise en relation (sans TLS) chez un inconnu
  if (!["localhost", "127.0.0.1"].includes(host)) return { debug: 0 };
  return { host, port: +port || 9000, path: "/myapp", secure: false, debug: 0 };
}
const newCode = () => Array.from({ length: 6 }, () => CODE_ABC[Math.floor(Math.random() * CODE_ABC.length)]).join("");
const cleanCode = s => { const t = String(s || "").trim(), m = /room=([A-Za-z0-9]+)/i.exec(t); return (m ? m[1] : t).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6); };
const errTxt = err => String(err && err.message || err).split("\n").filter(Boolean).slice(-1)[0];
const oppName = () => (DU && DU.names[1 - DU.place]) || "ton ami";
const duelScore = () => `toi ${DU.st.wins[DU.place]} – ${DU.st.wins[1 - DU.place]} ${oppName()}`;
const roomLink = code => linkBase() + "#room=" + code;
// Journal de connexion (affiché dans « Jouer avec un ami », copiable pour diagnostiquer un blocage réel)
const DIAG = [];
function diag(t) {
  DIAG.push(new Date().toLocaleTimeString() + " " + t); if (DIAG.length > 80) DIAG.shift();
  const e = $("duelDiag"); if (e) e.textContent = DIAG.join("\n");
}
function diagText() {
  return ["Riftbound LAB · duel · " + new Date().toISOString(), "page : " + location.href.split("#")[0], "build : " + JSON.stringify(BUILD),
    "navigateur : " + navigator.userAgent, "rôle : " + (DU ? DU.role + " · room " + DU.code : "aucun"), ...DIAG].join("\n");
}
function duelSend(m) { try { if (DU && DU.conn && DU.conn.open) { DU.conn.send(m); return true; } } catch (e) { console.warn(e); } return false; }
function duelStat(txt, cls = "") { if (DU) DU.stat = [txt, cls]; const e = $("duelStat"); if (e) { e.className = "mstat " + cls; e.textContent = txt; } }
function netChip() {
  const c = $("netChip"); if (!c) return;
  c.hidden = !DU || !DU.st;
  if (c.hidden) return;
  const on = DU.conn && DU.conn.open;
  c.className = "savechip netchip " + (on ? "ok" : "off");
  c.textContent = on ? `En ligne · room ${DU.code}` : (DU.role === "guest" ? "Déconnecté · toucher pour revenir" : `${oppName()} déconnecté`);
}
$("netChip").onclick = () => { if (DU && DU.role === "guest" && !(DU.conn && DU.conn.open)) duelJoin(DU.code, DU.names[1], DU.myDeck, DU.token); };

// ---------- écran « Jouer avec un ami » (menu)
function friendHTML(back) {
  const dk = store.get("rbt-duel-deck") || store.get("rbt-mine") || "akali-g2";
  const hc = /[#&]room=([A-Za-z0-9]+)/i.exec(location.hash), code = hc ? cleanCode(hc[1]) : "";
  const room = DU && DU.role === "host" && !DU.st ? `<div class="mcard roombox" id="roomBox"><div class="t">Room ${DU.mode.toUpperCase()} ouverte</div>
      <div class="roomcode" id="roomCode" aria-label="Code de la room">${DU.code}</div>
      <input class="roomlink" id="roomLink" readonly value="${esc(roomLink(DU.code))}" aria-label="Lien de la room">
      <div class="acts"><button class="go" id="bCopy">Copier le lien</button><button id="bCloseRoom">Fermer la room</button></div>
      <div class="small">Donne ce code (ou le lien) à ton ami : la partie commence dès qu'il rejoint. Garde cette page ouverte.</div></div>` : "";
  const st = DU && DU.stat ? DU.stat : ["", ""];
  return `<div class="menuin msub">${back}<h2>Jouer avec un ami</h2>
    <div class="mcard"><label class="fl" for="dName">Ton pseudo<input id="dName" maxlength="20" autocomplete="nickname" value="${esc(store.get("rbt-pseudo") || "")}" placeholder="ex. Huy"></label>
      <label class="fl" for="dDeck">Ton deck<select id="dDeck">${deckOptions(dk)}</select></label></div>
    ${room}
    <div class="mstat ${st[1]}" id="duelStat" aria-live="polite">${esc(st[0])}</div>
    <details class="small diag"><summary>Journal de connexion</summary><pre id="duelDiag">${esc(DIAG.join("\n"))}</pre>
      <button id="bDiag">Copier le diagnostic</button></details>
    <div class="fgrid"${room ? " hidden" : ""}>
      <div class="mcard"><div class="t">Créer une room</div>
        <div class="seg" role="radiogroup" aria-label="Format du match"><button role="radio" id="dBo1" data-dmode="bo1" aria-checked="${DMODE === "bo1"}">BO1<small>une manche</small></button><button role="radio" id="dBo3" data-dmode="bo3" aria-checked="${DMODE === "bo3"}">BO3<small>2 manches gagnantes</small></button></div>
        <button class="go" id="bCreate">Créer une room</button></div>
      <div class="mcard"><div class="t">Rejoindre une room</div>
        <label class="fl" for="dCode">Code de la room (ou lien)<input id="dCode" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="200" placeholder="ex. K7QM2P" value="${esc(code)}"></label>
        <button class="go" id="bJoin">Rejoindre</button></div></div>
    <div class="small rule">Vos deux navigateurs se connectent directement. La main adverse n'est pas affichée, mais un curieux peut la lire dans la console du navigateur. Il vous faut la même version de la table. Règles du match : 485 (BO1), 486 (BO3), 403 (sideboard).</div></div>`;
}
function friendWire() {
  if (!CAT && T) { loadCatalog().then(() => { if (MENUV === "friend" && !$("menu").hidden) { const v = $("dName") && $("dName").value, c = $("dCode") && $("dCode").value; menuRender("friend"); if (v && $("dName")) $("dName").value = v; if (c && $("dCode")) $("dCode").value = c; } }); }
  const bd = $("bDiag");
  if (bd) bd.onclick = () => { const t = diagText(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast("Diagnostic copié."), () => { const pre = $("duelDiag"); if (pre) { pre.textContent = t; const r = document.createRange(); r.selectNodeContents(pre); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } toast("Copie refusée : le texte est sélectionné, copie-le à la main."); }); };
  const nm = $("dName"), dk = $("dDeck");
  if (dk && dk.selectedOptions[0] && dk.selectedOptions[0].disabled) dk.value = "akali-g2";
  if (nm) nm.onchange = () => store.set("rbt-pseudo", nm.value.trim());
  if (dk) dk.onchange = () => store.set("rbt-duel-deck", dk.value);
  document.querySelectorAll("[data-dmode]").forEach(b => b.onclick = () => { DMODE = b.dataset.dmode; store.set("rbt-duel-mode", DMODE); document.querySelectorAll("[data-dmode]").forEach(x => x.setAttribute("aria-checked", x.dataset.dmode === DMODE)); });
  if ($("bCreate")) $("bCreate").onclick = duelCreate;
  if ($("bJoin")) $("bJoin").onclick = async () => {
    const code = cleanCode($("dCode").value), me = await friendMe(); if (!me) return;
    if (code.length !== 6) return duelStat("Le code fait 6 caractères.", "err");
    duelJoin(code, me.name, me.deck, Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  };
  if ($("bCopy")) $("bCopy").onclick = () => {
    const l = roomLink(DU.code), done = () => toast("Lien copié : " + l);
    (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(l) : Promise.reject()).then(done)
      .catch(() => { const i = $("roomLink"); i.focus(); i.select(); try { document.execCommand("copy"); done(); } catch (e) { toast("Copie impossible : sélectionne le lien et copie-le."); } });
  };
  if ($("bCloseRoom")) $("bCloseRoom").onclick = () => { duelLeave(); menuRender("friend"); };
}
// Pseudo et deck du joueur local ; null (avec un message) si le deck n'est pas jouable.
async function friendMe() {
  if (!READY) { duelStat("Le moteur se charge encore…"); return null; }
  await loadCatalog();
  const name = ($("dName").value.trim() || "Joueur").slice(0, 20), key = $("dDeck").value, deck = engineDeck(key);
  store.set("rbt-pseudo", name); store.set("rbt-duel-deck", key);
  if (!deck) { duelStat("Choisis un deck.", "err"); return null; }
  const errs = (await J(T.check(JSON.stringify(deck)))).filter(e => !e.startsWith("⚠"));
  if (errs.length) { duelStat("Deck pas jouable : " + errs.join(" ; "), "err"); return null; }
  return { name, deck };
}
function duelLeave() {
  if (!DU) return;
  duelSend({ t: "bye" });
  const d = DU; DU = null; MEP = 0;
  if (!d.st || !d.st.over) { FX.sceneStop(); if (d.game) duelOffTable(); }
  setTimeout(() => { try { d.peer && d.peer.destroy(); } catch (e) {} }, 200);
  sess.del("rbt-duel"); netChip();
}
// Duel quitté en plein match : son plateau quitte la table (il ne pourrait plus être joué).
function duelOffTable() {
  if (REC && recT) recSave(true, false);
  GEN++; working = false; REC = null; V = null; LOG = []; LOGSTACK = []; lastAI = null; sel = null; mode = null;
  recapReset(); setHandOpen(false); setBaseOpen(null); addLog([]);
  for (const id of ["board", "stack", "track", "turnInfo"]) $(id).innerHTML = "";
  for (const id of ["mTurn", "gres", "gmatch", "fbar", "pop"]) $(id).hidden = true;
  for (const id of ["bMain", "bHint", "bUndo", "bFlag"]) $(id).disabled = true;
  $("bMain").textContent = "…"; $("gmeta").textContent = "Choisis ton deck et celui de Sehuy, puis joue.";
}
// Avant de lancer autre chose pendant un duel : même question que « Quitter le duel ». Faux : on reste dans le duel.
function duelQuit() {
  if (DU && DU.st && !DU.st.over && !confirm("Quitter le duel ? Ton ami sera prévenu.")) return false;
  duelLeave(); return true;
}
const duelNew = (role, code, mode, names, deck) => ({ role, place: role === "host" ? 0 : 1, code, mode, names, myDeck: deck, decks: [null, null], st: null, prep: null, game: null, q: Promise.resolve(), conn: null, peer: null, token: null, stat: null });

// ---------- hôte : création de la room, poignée de main
async function duelCreate() {
  const me = await friendMe(); if (!me) return;
  if (typeof Peer === "undefined") return duelStat("La connexion entre joueurs n'a pas pu se charger. Recharge la page.", "err");
  duelLeave();
  DU = duelNew("host", newCode(), DMODE, [me.name, null], me.deck);
  duelStat("Ouverture de la room…");
  hostPeer(0);
}
function hostPeer(tries) {
  const d = DU, p = new Peer("rbl-" + d.code, peerOpts()); d.peer = p;
  p.on("open", id => { if (DU !== d) return; diag("hôte : room ouverte (" + id + ")"); duelStat("Room ouverte : en attente de ton ami…", "ok"); if (MENUV === "friend" && !$("menu").hidden) menuRender("friend"); });
  p.on("connection", c => {
    if (DU !== d) return c.close();
    diag("hôte : connexion entrante (encodage " + c.serialization + ")");
    if (!d.st) duelStat("Ton ami se connecte…", "ok");
    c.on("open", () => diag("hôte : canal ouvert avec l'invité"));
    c.on("iceStateChanged", st => diag("hôte : réseau direct (ICE) : " + st));
    c.on("error", e => diag("hôte : erreur du canal : " + errTxt(e)));
    c.on("data", m => duelRecv(m, c));
    c.on("close", () => { diag("hôte : canal fermé"); if (DU === d && d.conn === c) { d.conn = null; duelLost(); } });
  });
  p.on("disconnected", () => { if (DU === d && !p.destroyed) try { p.reconnect(); } catch (e) {} });
  p.on("error", e => {
    if (DU !== d) return;
    diag("hôte : erreur PeerJS " + (e.type || errTxt(e)));
    if (e.type === "unavailable-id" && tries < 4) { p.destroy(); d.code = newCode(); return hostPeer(tries + 1); }
    duelStat("Erreur de connexion (" + (e.type || errTxt(e)) + "). Vérifie ta connexion et recommence.", "err");
    if (!d.st) { DU = null; try { p.destroy(); } catch (x) {} if (MENUV === "friend") menuRender("friend"); }
  });
}
async function duelHello(m, c) {
  const refuse = why => { diag("hôte : refus : " + why); try { c.send({ t: "refuse", why }); } catch (e) {} setTimeout(() => c.close(), 300); };
  if (DU.st) {   // match en cours : seul l'invité d'origine revient (même jeton), et reprend où il en était
    if (m.token !== DU.token) return refuse("Cette room est déjà occupée.");
    if (DU.conn && DU.conn !== c) try { DU.conn.close(); } catch (e) {}
    DU.conn = c; netChip();
    toast(oppName() + " est revenu : reprise de la partie.");
    return c.send(duelResumeMsg());
  }
  if (m.commit !== BUILD.commit || m.engine !== BUILD.engine)
    return refuse(`Versions différentes de la table (toi ${m.commit || "?"}, hôte ${BUILD.commit || "?"}) : rechargez tous les deux la page.`);
  let errs;
  try { errs = (await J(T.check(JSON.stringify(m.deck)))).filter(e => !e.startsWith("⚠")); } catch (e) { errs = [errTxt(e)]; }
  if (errs.length) return refuse("Deck refusé : " + errs.join(" ; "));
  const nm = String(m.name || "Invité").slice(0, 20);
  DU.conn = c; DU.token = m.token; DU.names = [DU.names[0], nm === DU.names[0] ? nm + " (2)" : nm]; DU.decks = [DU.myDeck, m.deck];
  DU.st = await J(T.match_new(DU.mode, null, JSON.stringify(DU.decks[0]), JSON.stringify(DU.decks[1])));
  DU.mid = Date.now().toString(36) + "-d" + DU.st.seed;
  c.send({ t: "match", st: DU.st, decks: DU.decks, names: DU.names, mode: DU.mode, mid: DU.mid, code: DU.code });
  diag("hôte : match envoyé à " + nm);
  await duelBegin();
}
const duelResumeMsg = () => ({ t: "resume", st: DU.st, decks: DU.decks, names: DU.names, mode: DU.mode, mid: DU.mid, code: DU.code, prep: DU.prep,
  game: DU.game && !DU.game.done ? { no: DU.game.no, args: DU.game.args, inputs: DU.game.inputs } : null });

// ---------- invité : rejoindre (aussi après un rechargement : même jeton, gardé dans la session de l'onglet)
function duelJoin(code, name, deck, token) {
  if (typeof Peer === "undefined") return duelStat("La connexion entre joueurs n'a pas pu se charger. Recharge la page.", "err");
  const back = DU && DU.role === "guest" && DU.token === token ? DU : null;
  if (DU && !back) duelLeave();
  if (back) { try { back.peer && back.peer.destroy(); } catch (e) {} }
  const d = back || duelNew("guest", code, null, [null, name], deck);
  d.token = token; DU = d;
  sess.set("rbt-duel", JSON.stringify({ code, name, deck, token }));
  duelStat(`Connexion à la room ${code}…`);
  const p = new Peer(peerOpts()); d.peer = p;
  p.on("open", () => {
    if (DU !== d) return;
    diag("invité : connecté au serveur, appel de la room " + code);
    // encodage JSON : l'encodage binaire par défaut de PeerJS pose des problèmes entre navigateurs (Safari / iOS)
    const c = p.connect("rbl-" + code, { reliable: true, serialization: "json" });
    c.on("error", e => diag("invité : erreur du canal : " + errTxt(e)));
    c.on("iceStateChanged", st => diag("invité : réseau direct (ICE) : " + st));
    // L'hôte a reçu l'appel mais le canal direct ne s'ouvre pas : réseaux qui bloquent WebRTC (NAT des réseaux mobiles,
    // Wi-Fi d'entreprise) et relais TURN public de PeerJS indisponible. On le dit au lieu de rester sur « Connexion… ».
    setTimeout(() => {
      if (DU !== d || d.conn === c || d.st) return;
      diag("invité : canal direct toujours fermé après 20 s");
      duelStat("La room est trouvée mais vos deux appareils n'arrivent pas à se relier directement (réseau qui bloque la connexion directe). "
        + "Essayez tous les deux sur le même Wi-Fi, ou l'un en partage de connexion de l'autre, puis « Rejoindre » à nouveau.", "err");
    }, 20000);
    c.on("open", () => {
      if (DU !== d) return; d.conn = c; netChip(); diag("invité : canal ouvert, envoi du hello");
      const hello = { t: "hello", name, deck, token, commit: BUILD.commit, engine: BUILD.engine };
      c.send(hello); duelStat("Connecté : l'hôte prépare le match…", "ok");
      let tries = 0;   // pas de réponse de l'hôte : on renvoie le hello (l'hôte le traite une seule fois, puis « resume »)
      const retry = () => {
        if (DU !== d || d.st || d.conn !== c) return;
        if (++tries > 3) { diag("invité : l'hôte ne répond pas"); return duelStat("L'hôte ne répond pas. Ouvre « Journal de connexion », touche « Copier le diagnostic » et envoie-le avec ton signalement.", "err"); }
        diag("invité : pas de réponse de l'hôte, nouvel envoi du hello (" + tries + ")"); try { c.send(hello); } catch (e) { diag("invité : envoi impossible : " + errTxt(e)); }
        setTimeout(retry, 6000);
      };
      setTimeout(retry, 6000);
    });
    c.on("data", m => duelRecv(m, c));
    c.on("close", () => { if (DU === d && d.conn === c) { d.conn = null; duelLost(); } });
  });
  p.on("error", e => {
    if (DU !== d) return;
    diag("invité : erreur PeerJS " + (e.type || errTxt(e)));
    const why = e.type === "peer-unavailable" ? `Room ${code} introuvable : vérifie le code ; l'hôte doit garder sa page ouverte.` : "Erreur de connexion (" + (e.type || errTxt(e)) + ").";
    duelStat(why, "err"); toast(why, "flash");
    if (!d.st) { DU = null; sess.del("rbt-duel"); try { p.destroy(); } catch (x) {} }
    netChip();
  });
}
async function duelAutoResume() {
  let s = null; try { s = JSON.parse(sess.get("rbt-duel") || "null"); } catch (e) {}
  if (!s || !s.code || DU) return;
  await loadCatalog();
  showMenu("friend");
  duelJoin(s.code, s.name, s.deck, s.token);
  duelStat(`Reconnexion à la room ${s.code}…`);
}
function duelLost() {
  netChip();
  if (!DU) return;
  if (DU.role === "host") toast(`${oppName()} s'est déconnecté : la room reste ouverte, il peut recharger sa page pour revenir.`, "flash");
  else toast("Connexion perdue avec l'hôte. Touche « Déconnecté » en haut pour revenir.", "flash");
}

// ---------- messages : traités un par un, dans l'ordre d'arrivée (une entrée attend la fin de la précédente)
function duelRecv(m, c) {
  if (!DU || !m || typeof m !== "object") return;
  const d = DU;
  if (["hello", "match", "refuse", "resume", "sync"].includes(m.t)) diag((d.role === "host" ? "hôte" : "invité") + " : reçu « " + m.t + " »");
  d.q = d.q.then(() => DU === d ? duelHandle(m, c) : null).catch(err => { console.error(err); diag("erreur : " + errTxt(err)); toast("Erreur du duel : " + errTxt(err), "flash"); });
}
// état du match envoyé par l'hôte : seules les formes attendues entrent dans la page (mode, scores et noms y sont affichés)
const duelNet = m => ({ st: { ...m.st, wins: [0, 1].map(k => +((m.st || {}).wins || [])[k] || 0) }, decks: m.decks, mode: m.mode === "bo3" ? "bo3" : "bo1",
  names: [0, 1].map(k => String((m.names || [])[k] || "Joueur").slice(0, 24)), mid: String(m.mid || "").slice(0, 60) });
async function duelHandle(m, c) {
  if (DU.recP) await DU.recP;
  const P = DU.prep, other = 1 - DU.place, here = P && m.game === P.game;
  switch (m.t) {
    case "hello": if (DU.role === "host") await duelHello(m, c); return;
    case "refuse": duelStat(m.why || "Refusé par l'hôte.", "err"); toast(m.why || "Refusé par l'hôte.", "flash"); { const d = DU; DU = null; sess.del("rbt-duel"); setTimeout(() => d.peer && d.peer.destroy(), 300); } showMenu("friend"); duelStat(m.why || "Refusé par l'hôte.", "err"); return;
    case "match": if (DU.role !== "guest") return; Object.assign(DU, duelNet(m)); await duelBegin(); return;
    case "resume": if (DU.role === "guest") await duelResume(m); return;
    case "sync": if (DU.role === "host") duelSend(duelResumeMsg()); return;
    case "bye": { toast(`${oppName()} a quitté le duel.`, "flash"); const k = DU.conn; DU.conn = null; if (k) try { k.close(); } catch (e) {} netChip(); return; }   // conn vidée avant : « close » ne dit pas « déconnecté »
    case "first": if (here && P.chooser === other && P.first === null && (m.v === 0 || m.v === 1)) { P.first = +m.v; duelPrepRefresh(); await hostMaybeStart(); } return;
    case "bf": if (here && !P.bf[other]) { P.bf[other] = m.v; duelPrepRefresh(); await hostMaybeStart(); } return;
    case "deck": if (here && !P.sb[other]) { P.deck[other] = m.deck; P.sb[other] = true; duelPrepRefresh(); await hostMaybeStart(); } return;
    case "start": if (DU.role === "guest" && P && m.game === P.game && !P.started) await duelStartGame(m.args, m.game); return;
    case "in": {
      while (working) await sleep(25);
      const g = DU.game;
      if (!g || g.no !== m.g || g.done || !Number.isInteger(m.n) || (m.op !== "act" && m.op !== "ans")) return;
      if (m.n < g.inputs.length) return;                 // déjà appliquée (renvoi après reconnexion)
      // le moteur applique un coup à la décision en cours, quel que soit son joueur : sans ce contrôle, une page modifiée jouerait nos coups
      if (m.n === g.inputs.length && !(V && V.wait === "adversaire")) { diag("coup de l'ami refusé : ce n'est pas à lui de jouer"); return; }
      if (m.n > g.inputs.length) {                       // une entrée manque : on redemande tout à l'hôte
        if (DU.role === "guest") duelSend({ t: "sync" }); else toast("Désynchronisation détectée : l'invité doit recharger sa page.", "flash");
        return;
      }
      await duelApply(m.op, m.v, m.k);
      return;
    }
    case "undo": {
      while (working) await sleep(25);
      const g = DU.game;
      if (!g || g.no !== m.g || g.done) return;
      if (duelUndoIdx(other) !== m.n) {                  // l'annulation ne correspond pas à nos entrées
        if (DU.role === "guest") duelSend({ t: "sync" }); else toast("Désynchronisation détectée : l'invité doit recharger sa page.", "flash");
        return;
      }
      await duelUndoApply(m.n, `${oppName()} reprend son dernier coup.`);
      return;
    }
  }
}

