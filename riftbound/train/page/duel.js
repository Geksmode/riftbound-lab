// ------------------------------------------------------------ duel entre amis (relais WebSocket ; moteur : train.duel_new, match_duel_next)
// Chaque navigateur fait tourner toute la partie ; seules les entrées (act / answer) passent par le réseau, numérotées et
// appliquées dans le même ordre des deux côtés (le moteur est déterministe). L'hôte (place 0) crée le match et garde les
// arguments et les entrées de la manche : l'invité qui recharge sa page les reçoit ({t:"resume"}) et rejoue tout.
// Le relais (riftbound/relais/serveur.mjs) transmet les messages sans les lire. Protocole et décisions : docs/wiki/pages/duel.md.
const CODE_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";   // sans I, L, O, 0, 1 (ambigus à l'oral et à l'écrit)
let DU = null, DMODE = store.get("rbt-duel-mode") === "bo1" ? "bo1" : "bo3";
const sess = { get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }, del(k) { try { sessionStorage.removeItem(k); } catch (e) {} } };
const RELAIS = "wss://rift-observatory.public.bruhie.re/ws";
// Le relais est servi avec la table (/ws). GitHub Pages et la version PC n'en ont pas : elles prennent celui du serveur.
function relaisURL() {
  const m = /[?&]relais=([^&#]+)/.exec(location.search), l = m ? decodeURIComponent(m[1]) : "";
  // relais local des robots seulement : un lien piégé enverrait sinon la partie (sans TLS) chez un inconnu
  if (/^(localhost|127\.0\.0\.1):\d+$/.test(l)) return `ws://${l}/ws`;
  if (window.RB_PC || !/^https?:$/.test(location.protocol) || /\.github\.io$/.test(location.hostname)) return RELAIS;
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
}
const newCle = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, "0")).join("");
// Codes de fermeture du relais (FIN dans serveur.mjs) ; 0 = relais jamais joint.
const RFIN = { PARTI: 4000, REMPLACE: 4001, INTROUVABLE: 4002, RENVOYE: 4003, FERMEE: 4004, PRISE: 4005, OCCUPEE: 4006, PLEIN: 4007 };
// Lien avec le relais. Après une coupure (réseau, téléphone verrouillé, relais relancé) il se rouvre seul, jusqu'à stop().
// on.entre(premiere) : dans la room ; on.ami(la) : l'autre arrive ou revient (à chaque fois) / n'est plus joignable ;
// on.recu(message) ; on.fin(code) : fermé pour de bon.
function relaisLien(premier, on) {
  const L = { ws: null, entre: false, open: false, fini: false };   // open : l'autre est joignable
  let essais = 0, connu = false, coupure = 0, minuteur = null;   // connu : déjà entré une fois
  const finir = () => { L.fini = true; clearTimeout(minuteur); clearInterval(coeur); removeEventListener("online", L.reveille); document.removeEventListener("visibilitychange", visible); };
  const ami = la => { const avant = L.open; L.open = la; if (la || avant) on.ami(la); };
  let demande = false;   // refusé avant d'entrer : le login du serveur a peut-être expiré ; si c'est lui, son bandeau s'affiche (compte.js)
  const perdu = code => {
    if (!(code >= 4000) && !demande && relaisURL().includes(`//${location.host}/`)) { demande = true; cptApi("GET", "moi").catch(() => {}); }
    if (L.entre) coupure = Date.now();
    L.ws = null; L.entre = false; ami(false);
    if (L.fini) return;
    const revenir = connu && Date.now() - coupure < 60000;            // relais relancé : la room revient avec l'hôte
    if ((code >= 4000 && code < 5000 && !(code === RFIN.INTROUVABLE && revenir)) || (!connu && ++essais >= 3)) { finir(); return on.fin(code >= 4000 ? code : 0); }
    minuteur = setTimeout(ouvre, Math.min(10000, 400 * 2 ** (connu ? essais++ : essais)));
  };
  // lien sans réponse : on n'attend pas que le navigateur s'en aperçoive (plusieurs minutes parfois)
  const lache = ws => { if (L.ws !== ws) return; L.ws = null; try { ws.close(); } catch (e) {} perdu(0); };
  function ouvre() {
    clearTimeout(minuteur);
    if (L.fini || L.ws) return;
    let ws; try { ws = new WebSocket(relaisURL()); } catch (e) { finir(); return on.fin(0); }
    L.ws = ws; ws.vu = 0;
    setTimeout(() => { if (!ws.vu) lache(ws); }, 10000);
    ws.onopen = () => ws.send(JSON.stringify(premier));
    ws.onclose = e => { if (L.ws === ws) perdu(e.code); };
    ws.onmessage = e => {
      if (L.ws !== ws || typeof e.data !== "string") return;
      ws.vu = Date.now();
      let m; try { m = JSON.parse(e.data[0] === "=" ? e.data.slice(1) : e.data); } catch (x) { return; }
      if (e.data[0] === "=") return on.recu(m);
      if (m.r === "ok") { const premiere = !connu; L.entre = connu = true; essais = 0; demande = false; on.entre(premiere); if (m.ami) ami(true); }
      else if (m.r === "ami") ami(!!m.la);
    };
  }
  const sonde = ms => { const ws = L.ws, t = Date.now(); if (!ws || ws.readyState !== 1) return; ws.send('{"r":"ping"}'); setTimeout(() => { if (ws.vu < t) lache(ws); }, ms); };
  const coeur = setInterval(() => sonde(10000), 15000);
  L.reveille = () => { if (L.fini) return; if (L.ws) sonde(4000); else ouvre(); };   // retour sur la page, réseau revenu
  const visible = () => { if (!document.hidden) L.reveille(); };
  addEventListener("online", L.reveille); document.addEventListener("visibilitychange", visible);
  L.send = m => { if (!L.entre) return false; L.ws.send("=" + JSON.stringify(m)); return true; };
  L.renvoie = () => { if (L.entre) L.ws.send('{"r":"renvoie"}'); };     // fait sortir l'invité refusé
  L.stop = () => { if (L.fini) return; finir(); const ws = L.ws; L.ws = null; L.entre = L.open = false; if (ws) try { ws.close(RFIN.PARTI); } catch (e) {} };
  ouvre();
  return L;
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
// DU.lien : lien avec le relais ; DU.conn : ce même lien une fois l'ami présent et à jour, sinon null.
function duelSend(m) { try { if (DU && DU.conn && DU.conn.open) return DU.conn.send(m); } catch (e) { console.warn(e); } return false; }
function duelStat(txt, cls = "") { if (DU) DU.stat = [txt, cls]; const e = $("duelStat"); if (e) { e.className = "mstat " + cls; e.textContent = txt; } }
function netChip() {
  const c = $("netChip"); if (!c) return;
  c.hidden = !DU || !DU.st;
  if (c.hidden) return;
  const on = DU.conn && DU.conn.open;
  c.className = "savechip netchip " + (on ? "ok" : "off");
  c.textContent = on ? `En ligne · room ${DU.code}` : DU.lien && DU.lien.entre ? `${oppName()} déconnecté` : "Déconnecté · toucher pour revenir";
}
$("netChip").onclick = () => { if (!DU || (DU.conn && DU.conn.open)) return; if (DU.lien && !DU.lien.fini) DU.lien.reveille(); else if (DU.role === "guest") duelJoin(DU.code, DU.names[1], DU.myDeck, DU.token); };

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
    <div class="small rule">Vos coups passent par le serveur de la table, qui n'enregistre rien. La main adverse n'est pas affichée, mais un curieux peut la lire dans la console du navigateur. Il vous faut la même version de la table. Règles du match : 485 (BO1), 486 (BO3), 403 (sideboard).</div></div>`;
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
    duelJoin(code, me.name, me.deck, newCle());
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
  if (d.lien) d.lien.stop();   // après « bye » : la fermeture attend l'envoi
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
const duelNew = (role, code, mode, names, deck) => ({ role, place: role === "host" ? 0 : 1, code, mode, names, myDeck: deck, decks: [null, null], st: null, prep: null, game: null, q: Promise.resolve(), lien: null, conn: null, token: null, stat: null });

// ---------- hôte : création de la room, poignée de main
async function duelCreate() {
  const me = await friendMe(); if (!me) return;
  duelLeave();
  DU = duelNew("host", newCode(), DMODE, [me.name, null], me.deck);
  duelStat("Ouverture de la room…");
  DU.cle = newCle();
  hostRoom(0);
}
function hostRoom(tries) {
  const d = DU;
  const menu = () => { if (MENUV === "friend" && !$("menu").hidden) menuRender("friend"); };
  const L = d.lien = relaisLien({ r: "ouvre", code: d.code, cle: d.cle }, {
    entre(premiere) { if (DU !== d) return; diag("hôte : " + (premiere ? `room ouverte (${d.code})` : "de retour dans la room")); netChip(); if (!d.st) { duelStat("Room ouverte : en attente de ton ami…", "ok"); if (premiere) menu(); } },
    ami(la) {
      if (DU !== d) return;
      diag("hôte : " + (la ? "l'invité est là" : L.entre ? "l'invité n'est plus là" : "lien avec le serveur coupé"));
      if (!d.st) duelStat(la ? "Ton ami se connecte…" : "Room ouverte : en attente de ton ami…", "ok");
      if (!la) duelLost(d);
    },
    recu: m => { if (DU === d) duelRecv(m, L); },
    fin(code) {
      if (DU !== d) return;
      diag("hôte : fin du lien (" + code + ")");
      if (code === RFIN.PRISE && !d.st && tries < 4) { d.code = newCode(); return hostRoom(tries + 1); }
      const why = duelFinTxt(code, d.code);
      if (d.st) { toast(why, "flash"); return netChip(); }
      DU = null; menu(); duelStat(why, "err");
    },
  });
}
const duelFinTxt = (code, room) => code === 0 ? CPTPORTE ? "Le login du serveur a expiré : reconnecte-toi au serveur, puis recommence." : "Le serveur des duels ne répond pas. Vérifie ta connexion et recommence."
  : code === RFIN.INTROUVABLE ? `Room ${room} introuvable : vérifie le code ; l'hôte doit garder sa page ouverte.`
  : code === RFIN.OCCUPEE ? "Cette room est déjà occupée." : code === RFIN.FERMEE ? "La room est fermée : l'hôte n'est pas revenu."
  : code === RFIN.REMPLACE ? "Ce duel continue dans un autre onglet."
  : code === RFIN.PLEIN ? "Trop de duels en cours sur le serveur : réessaie plus tard." : "Erreur de connexion (" + code + ").";
async function duelHello(m, c) {
  const refuse = why => { diag("hôte : refus : " + why); c.send({ t: "refuse", why }); c.renvoie(); };
  if (DU.st) {   // match en cours : seul l'invité d'origine revient (même jeton), et reprend où il en était
    if (m.token !== DU.token) return refuse("Cette room est déjà occupée.");
    DU.conn = c; netChip();
    if (DU.perdu) toast(oppName() + " est revenu : reprise de la partie.");
    DU.perdu = DU.bye = false;
    c.send(duelResumeMsg()); return;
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
  game: DU.game ? { no: DU.game.no, args: DU.game.args, inputs: DU.game.inputs, fini: DU.game.done } : null });

// ---------- invité : rejoindre (aussi après un rechargement : même jeton, gardé dans la session de l'onglet)
function duelJoin(code, name, deck, token) {
  const back = DU && DU.role === "guest" && DU.token === token ? DU : null;
  if (DU && !back) duelLeave();
  if (back && back.lien) back.lien.stop();
  const d = back || duelNew("guest", code, null, [null, name], deck);
  d.token = token; DU = d;
  sess.set("rbt-duel", JSON.stringify({ code, name, deck, token }));
  duelStat(`Connexion à la room ${code}…`);
  const L = d.lien = relaisLien({ r: "rejoint", code, cle: token }, {
    entre() { if (DU !== d) return; diag("invité : entré dans la room " + code); netChip(); if (!d.st) duelStat("Room trouvée, mais l'hôte n'est pas là pour l'instant : la partie commence dès qu'il revient sur sa page.", "ok"); },
    ami(la) {
      if (DU !== d) return;
      diag("invité : " + (la ? "l'hôte est là, envoi du hello" : L.entre ? "l'hôte n'est plus là" : "lien avec le serveur coupé"));
      if (!la) return duelLost(d);
      // à chaque retour de l'un ou de l'autre : l'hôte répond « match » ou « resume », et le duel reprend à ce moment-là
      d.conn = null;
      L.send({ t: "hello", name, deck, token, commit: BUILD.commit, engine: BUILD.engine });
      if (d.st) return;
      duelStat("Connecté : l'hôte prépare le match…", "ok");
      setTimeout(() => { if (DU === d && !d.st && L.open) { diag("invité : l'hôte ne répond pas"); duelStat("L'hôte ne répond pas. Ouvre « Journal de connexion », touche « Copier le diagnostic » et envoie-le avec ton signalement.", "err"); } }, 20000);
    },
    recu: m => { if (DU === d) duelRecv(m, L); },
    fin(code) {   // après les messages déjà reçus : « refuse » et « bye » disent mieux pourquoi
      d.q = d.q.then(() => {
        if (DU !== d) return;
        diag("invité : fin du lien (" + code + ")");
        const why = duelFinTxt(code, code === RFIN.INTROUVABLE ? d.code : "");
        if (!d.bye) { duelStat(why, "err"); toast(why, "flash"); }
        if (!d.st) { DU = null; sess.del("rbt-duel"); }
        netChip();
      });
    },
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
// L'ami n'est plus joignable (lui ou nous) : dit seulement si cela dure, une coupure brève se répare seule.
function duelLost(d) {
  const avant = d.conn; d.conn = null; netChip();
  if (!avant) return;
  setTimeout(() => {
    if (DU !== d || d.conn || d.bye) return;
    d.perdu = true;
    toast(!d.lien.entre ? "Connexion perdue : elle revient toute seule dès que le réseau le permet."
      : d.role === "host" ? `${oppName()} s'est déconnecté : la room reste ouverte, la partie reprend à son retour.`
      : "L'hôte s'est déconnecté : la partie reprend à son retour.", "flash");
  }, 3000);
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
    case "refuse": duelStat(m.why || "Refusé par l'hôte.", "err"); toast(m.why || "Refusé par l'hôte.", "flash"); { const d = DU; DU = null; sess.del("rbt-duel"); d.lien.stop(); } showMenu("friend"); duelStat(m.why || "Refusé par l'hôte.", "err"); return;
    case "match": if (DU.role !== "guest") return; Object.assign(DU, duelNet(m)); DU.conn = c; await duelBegin(); return;
    case "resume": if (DU.role === "guest") { await duelResume(m); if (DU) { DU.conn = c.open ? c : null; DU.perdu = DU.bye = false; duelStat("Reconnecté.", "ok"); netChip(); duelChoix(); } } return;
    case "sync": if (DU.role === "host") duelSend(duelResumeMsg()); return;
    case "bye": { toast(`${oppName()} a quitté le duel.`, "flash"); DU.conn = null; DU.bye = true; netChip(); return; }   // bye : la coupure qui suit ne dit pas « déconnecté »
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

