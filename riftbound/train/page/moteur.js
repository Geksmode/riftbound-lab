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
  return new Promise((res, rej) => { const id = ++ENGN; ENGQ.set(id, { res, rej }); ENGW.postMessage(Object.assign({ id }, msg)); });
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
      if (m.reseau !== undefined) return netCharge(m.reseau);
      const q = ENGQ.get(m.id); if (!q) return;
      ENGQ.delete(m.id);
      if (m.err !== undefined) q.rej(new Error(m.err)); else q.res(m.r);
    };
    ENGW.onerror = e => { e.preventDefault(); const err = new Error(e.message || "le moteur s'est arrêté"); rej(err); for (const q of ENGQ.values()) q.rej(err); ENGQ.clear(); };
    ENGW.postMessage({ init: { ver: BUILD.engine || ver } });
  });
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

