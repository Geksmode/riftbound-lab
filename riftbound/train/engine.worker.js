// Moteur de la table dans un Web Worker : le moteur Rust compilé en WebAssembly (riftbound.wasm, crate rust/) tourne
// ici, hors du fil de la page. Une longue réflexion de l'IA ne gèle pas l'affichage.
// Protocole (messages) — inchangé depuis la version Pyodide :
//   page → worker : { init: { ver } }                         charge le module WebAssembly
//                   { id, fn, args }                          appelle train.<fn>(...args) (chaînes JSON en retour)
//                   { id, exec, get }                         robots de vérification : exec = liste d'opérations JSON
//                                                             (rust/src/train_dbg.rs) ; renvoie la valeur nommée get
//                   { id, pret: true }                        répond quand le réseau du conseil est là, sans faire attendre les messages suivants
//   worker → page : { ready: true } | { fatal: message } | { id, r } | { id, err } | { reseau: true / false } (début, fin d'un téléchargement)
//                   err avec mort : le moteur a planté, un moteur neuf et vide prend la suite ; err avec reseau : réseau pas téléchargé
// Réseaux de l'IA (niveaux 9 et 10, conseil, revue ; 4 Mo chacun) : pas dans le module. Quand il en manque un pour un appel, le moteur
// rend son adresse sans avoir rien fait ; on le télécharge, on le lui donne et on refait l'appel (rust/src/wasm.rs).
// Les messages sont traités un par un, dans l'ordre d'arrivée, téléchargement compris : même graine = même partie. L'état de la partie et le
// hasard restent dans le module entre deux appels.

const ENV = { env: { rb_random: () => Math.random() } };
let W = null, MOD = null, LANGUE = null;   // moteur en service (null : à recréer), module compilé, dernière langue demandée
const enc = new TextEncoder(), dec = new TextDecoder();

async function init({ ver }) {
  // Le module a la version du moteur en paramètre : sinon le navigateur peut garder l'ancien en cache. Pas le commit de la page : une
  // publication qui ne change pas le moteur ne le fait pas retélécharger (sw.js le garde sous la même adresse).
  const url = "riftbound.wasm?v=" + ver;
  let x;
  try {
    x = await WebAssembly.instantiateStreaming(fetch(url), ENV);
  } catch (e) {
    // serveur qui ne donne pas le type application/wasm : compilation depuis les octets ; copie gardée illisible : redemandée au serveur
    for (const cache of ["default", "reload"]) {
      const r = await fetch(url, { cache });
      if (!r.ok) throw new Error("riftbound.wasm : " + r.status);
      try { x = await WebAssembly.instantiate(await r.arrayBuffer(), ENV); break; }
      catch (err) { if (cache === "reload") throw err; }
    }
  }
  MOD = x.module; W = x.instance.exports;
}

// Après un plantage, l'état du module n'est plus sûr (emprunts jamais rendus) : un moteur neuf, dans la même langue.
function vivant() {
  if (W) return;
  W = new WebAssembly.Instance(MOD, ENV).exports;
  if (LANGUE) appel("set_lang", LANGUE);
}

function put(s) {
  const b = typeof s === "string" ? enc.encode(s) : s, p = W.rb_alloc(b.length);
  new Uint8Array(W.memory.buffer, p, b.length).set(b);
  return [p, b.length];
}

// Réseaux déjà reçus (adresse : octets), redonnés à un moteur neuf sans les redemander ; téléchargements en cours, jamais deux fois le même.
const RECUS = new Map(), COURS = new Map();
const donne = b => { vivant(); return W.rb_reseau(...put(b)); };
function reseau(url) {
  if (RECUS.has(url)) { donne(RECUS.get(url)); return; }
  if (!COURS.has(url)) COURS.set(url, telecharge(url).catch(e => { throw Object.assign(e, { reseau: true }); }).finally(() => COURS.delete(url)));
  return COURS.get(url);
}
// Télécharge le réseau de l'IA à l'adresse `url` et le donne au moteur, qui contrôle que c'est le bon.
async function telecharge(url) {
  self.postMessage({ reseau: true });
  try {
    let b = null, code = 0;
    // mauvais fichier gardé dans le navigateur (page de connexion d'un wifi…) : une seconde fois, sans passer par les copies gardées
    for (const cache of ["default", "reload"]) {
      b = null;
      try { const r = await fetch(url, { cache }); code = r.status; if (r.ok) b = new Uint8Array(await r.arrayBuffer()); } catch (e) {}
      if (!b) break;
      if (donne(b)) { RECUS.set(url, b); return; }
    }
    // absent ou différent : la table publiée n'est plus celle de cette page
    if (b || code === 404) throw new Error("La table a changé depuis l'ouverture de cette page : recharge-la.");
    throw new Error("Cette IA n'a pas pu se télécharger (4 Mo). Vérifie ta connexion ; les niveaux 1 à 8 jouent sans elle.");
  } finally { self.postMessage({ reseau: false }); }
}

// Un appel du moteur : [état, texte] (rust/src/wasm.rs). Arrêt brutal : le module est jeté, `vivant` en refera un.
function appel(fn, args) {
  vivant();
  let p;
  try { p = W.rb_call(...put(fn), ...put(JSON.stringify(args.map(a => a === undefined ? null : a)))); }
  catch (e) {
    const n = W.rb_panic_len();
    const msg = n ? dec.decode(new Uint8Array(W.memory.buffer, W.rb_panic(), n).slice()) : String(e && e.message || e);
    W = null;
    throw Object.assign(new Error("le moteur s'est arrêté : " + msg), { mort: true });
  }
  const n = W.rb_len(), bytes = new Uint8Array(W.memory.buffer, p, n + 1).slice();
  return [bytes[0], dec.decode(bytes.subarray(1))];
}

// train.<fn>(...args) : texte de la réponse, ou exception avec le message d'erreur (dernière ligne : type et texte).
async function call(fn, args) {
  if (fn === "set_lang") LANGUE = args;
  const [etat, s] = appel(fn, args);
  if (etat === 2) { await reseau(s); return call(fn, args); }
  if (etat !== 0) throw new Error(s);
  return s;
}

// Réseau du conseil et de la revue : « replay_hint » d'une étape qui n'existe pas ne calcule rien et ne touche à rien, mais dit s'il manque.
async function pret() { const [etat, s] = appel("replay_hint", [-1]); if (etat === 2) await reseau(s); }

const errMsg = e => String(e && e.message || e);

// Un message à la fois : pendant un téléchargement, les suivants attendent.
let file = Promise.resolve();
self.onmessage = e => {
  const m = e.data;
  if (m.pret) pret().then(() => self.postMessage({ id: m.id, r: "true" }), err => rate(m.id, err));   // hors de la file : un coup joué pendant le téléchargement n'attend pas
  else file = file.then(() => traite(m));
};
function rate(id, err) {
  if (err instanceof WebAssembly.RuntimeError) { W = null; err.mort = true; }   // mémoire refusée en donnant un réseau
  self.postMessage({ id, err: errMsg(err), mort: err.mort, reseau: err.reseau });
}

async function traite(m) {
  if (m.init) {
    try { await init(m.init); self.postMessage({ ready: true }); }
    catch (err) { self.postMessage({ fatal: errMsg(err) }); }
    return;
  }
  try {
    let r;
    if (m.exec !== undefined) {
      if (m.exec) await call("dbg", [m.exec]);
      r = m.get ? JSON.stringify(JSON.parse(await call("dbg", [JSON.stringify([{ as: "_get", op: ["get", m.get] }])]))._get ?? null) : "true";
    } else {
      r = await call(m.fn, m.args || []);
    }
    self.postMessage({ id: m.id, r });
  } catch (err) {
    rate(m.id, err);
  }
}
