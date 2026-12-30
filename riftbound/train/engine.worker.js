// Moteur de la table dans un Web Worker : le moteur Rust compilé en WebAssembly (riftbound.wasm, crate rust/) tourne
// ici, hors du fil de la page. Une longue réflexion de l'IA ne gèle pas l'affichage.
// Protocole (messages) — inchangé depuis la version Pyodide :
//   page → worker : { init: { ver } }                         charge le module WebAssembly
//                   { id, fn, args }                          appelle train.<fn>(...args) (chaînes JSON en retour)
//                   { id, exec, get }                         robots de vérification : exec = liste d'opérations JSON
//                                                             (rust/src/train_dbg.rs) ; renvoie la valeur nommée get
//   worker → page : { ready: true } | { fatal: message } | { id, r } | { id, err } | { reseau: true / false } (début, fin d'un téléchargement)
// Réseaux de l'IA (niveaux 9 et 10, conseil, revue ; 4 Mo chacun) : pas dans le module. Quand il en manque un pour un appel, le moteur
// rend son adresse sans avoir rien fait ; on le télécharge, on le lui donne et on refait l'appel (rust/src/wasm.rs).
// Les messages sont traités un par un, dans l'ordre d'arrivée, téléchargement compris : même graine = même partie. L'état de la partie et le
// hasard restent dans le module entre deux appels.

let W = null, BUF = null;
const enc = new TextEncoder(), dec = new TextDecoder();

async function init({ ver }) {
  // Le module a la version du moteur en paramètre : sinon le navigateur peut garder l'ancien en cache. Pas le commit de la page : une
  // publication qui ne change pas le moteur ne le fait pas retélécharger (sw.js le garde sous la même adresse).
  const env = { rb_random: () => Math.random() };
  const url = "riftbound.wasm?v=" + ver;
  let inst;
  try {
    ({ instance: inst } = await WebAssembly.instantiateStreaming(fetch(url), { env }));
  } catch (e) {
    // serveur qui ne donne pas le type application/wasm : compilation depuis les octets ; copie gardée illisible : redemandée au serveur
    for (const cache of ["default", "reload"]) {
      const r = await fetch(url, { cache });
      if (!r.ok) throw new Error("riftbound.wasm : " + r.status);
      try { ({ instance: inst } = await WebAssembly.instantiate(await r.arrayBuffer(), { env })); break; }
      catch (err) { if (cache === "reload") throw err; }
    }
  }
  W = inst.exports;
}

function put(s) {
  const b = enc.encode(s), p = W.rb_alloc(b.length);
  new Uint8Array(W.memory.buffer, p, b.length).set(b);
  return [p, b.length];
}

// Télécharge le réseau de l'IA à l'adresse `url` et le donne au moteur, qui contrôle que c'est le bon.
async function reseau(url) {
  self.postMessage({ reseau: true });
  try {
    let b = null, code = 0;
    // mauvais fichier gardé dans le navigateur (page de connexion d'un wifi…) : une seconde fois, sans passer par les copies gardées
    for (const cache of ["default", "reload"]) {
      b = null;
      try { const r = await fetch(url, { cache }); code = r.status; if (r.ok) b = new Uint8Array(await r.arrayBuffer()); } catch (e) {}
      if (!b) break;
      const p = W.rb_alloc(b.length);
      new Uint8Array(W.memory.buffer, p, b.length).set(b);
      if (W.rb_reseau(p, b.length)) return;
    }
    // absent ou différent : la table publiée n'est plus celle de cette page
    if (b || code === 404) throw new Error("La table a changé depuis l'ouverture de cette page : recharge-la.");
    throw new Error("Cette IA n'a pas pu se télécharger (4 Mo). Vérifie ta connexion ; les niveaux 1 à 8 jouent sans elle.");
  } finally { self.postMessage({ reseau: false }); }
}

// train.<fn>(...args) : texte de la réponse, ou exception avec le message d'erreur (dernière ligne : type et texte).
async function call(fn, args) {
  const [fp, fl] = put(fn), [ap, al] = put(JSON.stringify(args.map(a => a === undefined ? null : a)));
  let p;
  try { p = W.rb_call(fp, fl, ap, al); }
  catch (e) {
    const n = W.rb_panic_len();
    const msg = n ? dec.decode(new Uint8Array(W.memory.buffer, W.rb_panic(), n).slice()) : String(e && e.message || e);
    throw new Error("le moteur s'est arrêté : " + msg);
  }
  const n = W.rb_len(), bytes = new Uint8Array(W.memory.buffer, p, n + 1).slice();
  const s = dec.decode(bytes.subarray(1));
  if (bytes[0] === 2) { await reseau(s); return call(fn, args); }
  if (bytes[0] !== 0) throw new Error(s);
  return s;
}

const errMsg = e => String(e && e.message || e);

// Un message à la fois : pendant un téléchargement, les suivants attendent.
let file = Promise.resolve();
self.onmessage = e => { file = file.then(() => traite(e.data)); };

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
    self.postMessage({ id: m.id, err: errMsg(err) });
  }
}
