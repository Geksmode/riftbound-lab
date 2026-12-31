let HANDOPEN = false;   // téléphone : main serrée ouverte en grand (handDense)
let BASEOPEN = null;    // téléphone : joueur dont la base serrée est ouverte en grand (baseDense), sinon null
let IMG = {}, ATL = {}, ALT = {}, CAT = null, CARDS = {}, T = null, V = null, META = null, sel = null, mode = null, ALIAS = {}, lastAI = null, drag = null, noClick = false, LOG = [], LOGSTACK = [], working = false, mullSel = new Set(), chainFocus = null;   // chainFocus : élément de la chaîne dont on montre les cibles (null : le haut)
const rep = { get cards() { return CARDS; } };
// Place locale (0 contre l'IA ; 0 = hôte, 1 = invité en duel) : le plateau se dessine toujours avec toi en bas.
// vp() donne la place « visuelle » (0 = toi, 1 = l'adversaire) qui sert aux couleurs et aux classes c0/c1, p0/p1.
let MEP = 0;
const vp = p => (p === 0 || p === 1) ? p ^ MEP : p;
const OPP = () => 1 - MEP;
// J lit la réponse JSON du moteur ; donné une promesse (appel au worker), il rend une promesse : await J(T.f(...)).
const J = s => s && typeof s.then === "function" ? s.then(JSON.parse) : JSON.parse(s);
// Moteur dans un Web Worker. T.f(...args) envoie l'appel train.f(...args) et rend une promesse de sa réponse (chaîne
// JSON) ; une erreur Python rejette la promesse avec son texte. Les appels passent un par un, dans l'ordre d'envoi.
// pyExec(code, nom) : pour les robots de vérification, exécute du Python dans le module train (et rend train.nom en JSON).
let ENGW = null, ENGN = 0, ENGDEP = null;   // ENGDEP : démarrage du moteur (promesse), attendu avant d'inscrire sw.js
const ENGQ = new Map();
function engineCall(msg) {
  return new Promise((res, rej) => { const id = ++ENGN; ENGQ.set(id, { res, rej, fn: msg.fn }); ENGW.postMessage(Object.assign({ id }, msg)); });
}
// Réseau de l'IA en route (niveaux 9 et 10, conseil, revue ; une fois par appareil) : dit pourquoi on attend, jusqu'à la fin du téléchargement.
function netCharge(on) {
  if (on) { toast("Téléchargement de l'IA (4 Mo), une seule fois…"); clearTimeout(toastT); TOASTNET = true; }
  else if (TOASTNET) toast("");
}
function engineStart(ver) {
  return new Promise((res, rej) => {
    ENGW = new Worker("engine.worker.js?v=" + ver);
    ENGW.onmessage = e => {
      const m = e.data;
      if (m.ready) return res(new Proxy({}, { get: (_, fn) => typeof fn !== "string" || fn === "then" ? undefined : (...args) => engineCall({ fn, args }) }));
      if (m.fatal) return rej(new Error(m.fatal));
      if (m.id === undefined) return netCharge(m.reseau);
      const q = ENGQ.get(m.id); if (!q) return;
      if (m.mort) return moteurMort(q.fn, Object.assign(new Error(m.err), { mort: true }));
      ENGQ.delete(m.id);
      if (m.err !== undefined) q.rej(Object.assign(new Error(m.err), { reseau: !!m.reseau })); else q.res(m.r);
    };
    ENGW.onerror = e => { e.preventDefault(); const err = new Error(e.message || "le moteur s'est arrêté"); rej(err); for (const q of ENGQ.values()) q.rej(err); ENGQ.clear(); };
    ENGW.postMessage({ init: { ver: BUILD.engine || ver } });
  });
}
// Plantage du moteur (panique) : le worker en a déjà créé un neuf, vide, dans la même langue. Les appels en attente échouent tous, les
// boucles en cours s'arrêtent (GEN), puis la table propose la suite. Le moteur est déterministe : ton dernier choix est retiré de la
// partie, sinon la reprise planterait au même endroit ; sans choix à retirer, on le dit et on s'arrête là (jamais de reprise en boucle).
let AVANT = null, MORT = null;   // partie juste avant ton dernier choix : { id, n coups, ai } ; dernier plantage depuis ton dernier choix : { id, fn }
function avantCoup() { AVANT = REC && { id: REC.id, n: REC.moves.length, ai: REC.ai }; MORT = null; }
function moteurMort(fn, err) {
  console.error(err);
  GEN++; working = false;
  for (const q of ENGQ.values()) q.rej(err);
  ENGQ.clear();
  setTimeout(() => moteurSuite(fn, err), 0);   // après le message de l'appelant, que cette fenêtre remplace ; un calcul long s'arrête sur err.mort
}
async function moteurSuite(fn, err) {
  const dit = (txt, boutons) => toast("") || openModal(`<h3>Le moteur s'est arrêté</h3><div class="mcard"><p id="mortTxt">${txt}</p><div class="small">Détail : <span data-raw>${esc(err.message.replace(/^le moteur s'est arrêté : /, ""))}</span></div></div><div class="big">${boutons}</div>`, false);
  const menu = `<button id="mortMenu">Retour au menu</button>`, auMenu = () => { $("mortMenu").onclick = () => { closeModal(); showMenu(); }; };
  if (DU) {
    dit(`Ce duel ne peut pas continuer sur cette page. ${DU.role === "guest" ? "Recharge-la pour revenir dans la room." : "Recharge-la, puis crée une nouvelle room."}`, `<button class="main" id="mortOk">Fermer</button>`);
    $("mortOk").onclick = () => closeModal(); return;
  }
  if (RP) { await exitReplay(); toast("Le moteur s'est arrêté, puis il a redémarré : relance le replay."); return; }
  const joue = ["act", "answer", "undo", "step"].includes(fn);
  if ((!V && !joue) || fn === "resume" || (REC && REC.result)) { if (fn === "resume") duelOffTable(); return; }   // aucune partie à sauver : l'appelant a montré l'erreur
  if (!REC) {   // tutoriel, bac à sable
    const again = bacOn() ? (s => () => bacStart(...s))([BAC.spec, BAC.puz]) : TUTO && TUTO.meta === META ? tutoStart : null;
    duelOffTable(); BAC = TUTO = null; tutoDraw();
    dit("Une erreur du moteur a coupé la partie. Il a redémarré, mais cette partie n'était pas enregistrée.", (again ? `<button class="main" id="mortEncore">Recommencer</button>` : "") + menu);
    auMenu(); if (again) $("mortEncore").onclick = () => { closeModal(); again(); }; return;
  }
  const coupe = joue && !!AVANT && AVANT.id === REC.id, fini = joue && !coupe, encore = !joue && !!MORT && MORT.id === REC.id && MORT.fn === fn;
  // place gardée par des lignes « hint », que le rejeu saute : la partie ne raccourcit pas, sinon le compte (serveur/comptes.mjs, avancement) la
  // prendrait pour celle d'un appareil en retard et garderait le coup fautif. Tableau modifié sur place : un enregistrement en route le suit
  if (coupe) { REC.moves.fill(["hint", 0, "plante"], AVANT.n); REC.ai = AVANT.ai; if (REC.tm) REC.tm.length = Math.min(REC.tm.length, AVANT.n); }
  AVANT = null; MORT = { id: REC.id, fn };
  recLive(); recSave(true, false);
  const g = { ...REC, mc: campsDe(LOG) };
  duelOffTable(); MATCH = null;
  if (fini) dit("Le moteur s'arrête toujours à cet endroit de la partie : elle ne peut pas continuer. Tu peux en lancer une autre.", `<button class="main" id="mortNew">Nouvelle partie</button>` + menu);
  else dit(coupe ? "Une erreur du moteur a coupé la partie. Il a redémarré : tu peux la reprendre juste avant ton dernier coup. Joue autre chose, sinon il s'arrêtera encore."
    : fn === "hint" ? (encore ? "C'est le Conseil qui arrête le moteur ici, pas ta partie. Reprends-la et joue ce coup sans le demander." : "Le Conseil a arrêté le moteur. Il a redémarré : tu peux reprendre la partie là où tu en étais.")
    : encore ? "Le moteur s'est encore arrêté, hors d'un coup. Ta partie n'est pas en cause : tu peux la reprendre là où tu en étais."
    : "Une erreur du moteur a coupé la partie. Il a redémarré : tu peux la reprendre là où tu en étais.", `<button class="main" id="mortGo">Reprendre la partie</button>` + menu);
  auMenu();
  if (fini) $("mortNew").onclick = () => { closeModal(); setupForm(); };
  else $("mortGo").onclick = () => resumeGame(g, coupe ? "Partie reprise juste avant ton dernier coup." : undefined);
}
const pyExec = (code, get) => engineCall({ exec: code, get: get || null }).then(JSON.parse);
const pyGet = name => pyExec("", name);

async function boot() {
  // Le moteur (Pyodide + train) tourne dans un Web Worker (engine.worker.js) : la réflexion de l'IA ne gèle plus la page.
  // Il démarre tout de suite ; les index d'images se chargent pendant ce temps.
  const ver = encodeURIComponent([BUILD.commit, BUILD.engine].filter(Boolean).join("-") || String(Date.now()));
  const eng = ENGDEP = engineStart(ver);
  eng.catch(() => {});
  [IMG, ATL, ALT] = await Promise.all(["img/index.json", "atlas/index.json", "alt/index.json"].map(u => fetch(u).then(r => r.json()).catch(() => ({}))));
  T = await eng;
  if (I18N.lang === "en") await T.set_lang("en");   // version anglaise : questions, coups et journal du moteur (engine/lang.py)
  // catalogue et verdicts des decks avant d'activer le menu : sinon il se redessine quand ils arrivent (worker), et un
  // toucher sur un bouton remplacé se perd
  try { await loadCatalog(); } catch (e) { console.error(e); }
  liveFlush().then(() => { if (MENUV === "main" && !$("menu").hidden && READY) dashGames(); });
  READY = true; menuRender(MENUV);
  duelAutoResume();
  linkOpen();
}

