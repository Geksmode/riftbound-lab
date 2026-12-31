// Comptes de la table : login et mot de passe, sans email ; les decks, les parties et quelques réglages suivent le joueur d'un appareil à l'autre.
// Un seul processus Node, aucune dépendance (node:http, node:sqlite, node:crypto), une base SQLite dans un dossier à garder (volume).
// Doit être servi sous la MÊME adresse que la table, à /api/ : le cookie de session ne part pas ailleurs. Montage : serveur/README.md.
//
//   node comptes.mjs                    sert l'API (RB_PORT, défaut 8081 ; RB_DONNEES, défaut ./donnees)
//   node comptes.mjs --secours <login>  imprime un nouveau code de secours (joueur qui a perdu son mot de passe ET son code)
//   node comptes.mjs --sauvegarde <fichier>   copie complète de la base, serveur en marche ; « - » : sur la sortie standard (docker/DEPLOIEMENT.md)
//   node comptes.mjs --sante            code 0 si le serveur répond (HEALTHCHECK de l'image)
//
// Sécurité, choix faits :
//   - mots de passe et codes de secours hachés par scrypt, jamais écrits ni journalisés en clair ; sessions gardées par leur SHA-256 ;
//   - cookie HttpOnly, Secure, SameSite=Strict ; toute écriture exige l'en-tête X-RB et une origine égale à l'hôte (pas d'appel d'un autre site) ;
//   - essais limités par adresse et par login ; même réponse et même durée que le login existe ou non (sauf à l'inscription, par nature) ;
//   - mot de passe oublié = login + code de secours, décision de l'utilisateur (2026-12-30) : le login seul laisserait n'importe qui prendre le compte.
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { gzip } from "node:zlib";

const JOUR = 86400e3, DUREE = 90 * JOUR;
export const LIMITES = {
  corps: 3e6, // octets par requête : une longue partie avec son journal pèse quelques centaines de Ko
  compte: 60e6, // octets par compte
  documents: { games: 3000, decks: 300, cles: 30 },
  comptes: +(process.env.RB_MAX_COMPTES || 2000),
  essais: 10, // échecs par login et par fenêtre, puis attente ; par adresse : le triple
  inscriptions: 10, // comptes créés par adresse et par fenêtre
  fenetre: 15 * 60e3,
};
const LOGIN = /^[a-z0-9][a-z0-9_-]{2,19}$/, ID = /^[\w.-]{1,80}$/, COLS = ["games", "decks", "cles"];
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sans I, L, O, 0, 1

const hacheTexte = (t, sel) => new Promise((ok, ko) => scrypt(t, sel, 32, { N: 32768, r: 8, p: 1, maxmem: 64e6 }, (e, k) => (e ? ko(e) : ok(k))));
// un calcul prend environ 32 Mo et 100 ms : deux à la fois, les autres attendent, 50 en attente au plus
let actifs = 0; const attente = [];
async function scryptFile(t, sel) {
  if (actifs >= 2) { if (attente.length >= 50) throw new Refus(503, "occupe"); await new Promise((r) => attente.push(r)); } else actifs++;
  try { return await hacheTexte(t, sel); } finally { const s = attente.shift(); if (s) s(); else actifs--; }
}
const hache = async (t) => { const sel = randomBytes(16); return sel.toString("hex") + ":" + (await scryptFile(t, sel)).toString("hex"); };
async function verifie(t, h) { const [sel, k] = h.split(":").map((x) => Buffer.from(x, "hex")); return timingSafeEqual(await scryptFile(t, sel), k); }
const FAUX = "00".repeat(16) + ":" + "00".repeat(32); // login inconnu : même calcul, toujours faux
const sha = (t) => createHash("sha256").update(t).digest("hex");
// 16 signes tirés dans 31 : environ 79 bits
function nouveauCode() {
  let s = "";
  while (s.length < 16) for (const b of randomBytes(32)) if (b < 248 && s.length < 16) s += ALPHABET[b % 31];
  return s.match(/.{4}/g).join("-");
}
const lisCode = (c) => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Avancement d'une partie : ses coups ne font que s'ajouter (« Reprendre » en est un). Un vieil onglet resté ouvert ne remplace donc pas la suite jouée
// sur un autre appareil : finie avant en cours, puis le plus de coups.
const avancement = (g) => (g.result ? 1e6 : 0) + (Array.isArray(g.moves) ? Math.min(g.moves.length, 999999) : 0);

class Refus extends Error { constructor(code, raison, plus) { super(raison); this.code = code; this.plus = plus; } }

const BASE = "comptes.sqlite";
export function ouvreBase(dossier) {
  if (dossier !== ":memory:") mkdirSync(dossier, { recursive: true });
  const db = new DatabaseSync(dossier === ":memory:" ? dossier : join(dossier, BASE));
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS comptes (id INTEGER PRIMARY KEY, login TEXT NOT NULL UNIQUE, mdp TEXT NOT NULL, code TEXT NOT NULL, cree INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (jeton TEXT PRIMARY KEY, compte INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE, fin INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS documents (compte INTEGER NOT NULL REFERENCES comptes(id) ON DELETE CASCADE, col TEXT NOT NULL, id TEXT NOT NULL,
      corps TEXT NOT NULL, taille INTEGER NOT NULL, modif INTEGER NOT NULL, rang INTEGER NOT NULL, PRIMARY KEY (compte, col, id)) WITHOUT ROWID;`);
  return db;
}

// `proxy` : un serveur mandataire est devant, l'adresse du joueur est la dernière de X-Forwarded-For. `heure` : pour les tests.
export function application(db, { proxy = false, heure = Date.now } = {}) {
  const q = (s) => db.prepare(s);
  const S = {
    parLogin: q("SELECT * FROM comptes WHERE login = ?"), parId: q("SELECT * FROM comptes WHERE id = ?"), nombre: q("SELECT count(*) n FROM comptes"),
    cree: q("INSERT INTO comptes (login, mdp, code, cree) VALUES (?, ?, ?, ?)"), secrets: q("UPDATE comptes SET mdp = ?, code = ? WHERE id = ?"),
    mdp: q("UPDATE comptes SET mdp = ? WHERE id = ?"), supprime: q("DELETE FROM comptes WHERE id = ?"),
    ouvre: q("INSERT INTO sessions VALUES (?, ?, ?)"), session: q("SELECT * FROM sessions WHERE jeton = ? AND fin > ?"), prolonge: q("UPDATE sessions SET fin = ? WHERE jeton = ?"),
    ferme: q("DELETE FROM sessions WHERE jeton = ?"), fermeTout: q("DELETE FROM sessions WHERE compte = ?"), perimees: q("DELETE FROM sessions WHERE fin <= ?"),
    liste: q("SELECT id, corps, modif FROM documents WHERE compte = ? AND col = ?"), un: q("SELECT taille, rang, modif FROM documents WHERE compte = ? AND col = ? AND id = ?"),
    total: q("SELECT coalesce(sum(taille), 0) t FROM documents WHERE compte = ?"), combien: q("SELECT count(*) n FROM documents WHERE compte = ? AND col = ?"),
    ecrit: q(`INSERT INTO documents VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO UPDATE SET corps = excluded.corps, taille = excluded.taille, modif = excluded.modif, rang = excluded.rang`),
    efface: q("DELETE FROM documents WHERE compte = ? AND col = ? AND id = ?"),
  };
  // compteurs en mémoire : { clé : [début de la fenêtre, nombre] }
  const compteurs = new Map();
  const compte = (cle, max, ajoute = 0) => {
    const t = heure(); let c = compteurs.get(cle);
    if (!c || t - c[0] > LIMITES.fenetre) c = [t, 0];
    if (c[1] >= max) throw new Refus(429, "trop", { attente: Math.ceil((c[0] + LIMITES.fenetre - t) / 1000) });
    if (ajoute) { c[1] += ajoute; compteurs.set(cle, c); if (compteurs.size > 20000) for (const [k, v] of compteurs) if (t - v[0] > LIMITES.fenetre) compteurs.delete(k); }
  };
  const adresse = (r) => (proxy && String(r.headers["x-forwarded-for"] || "").split(",").pop().trim()) || r.socket.remoteAddress || "?";
  const jeton = (r) => (/(?:^|;\s*)(?:__Host-)?rb=([A-Za-z0-9_-]{43})(?:;|$)/.exec(r.headers.cookie || "") || [])[1];
  const cookie = (v, age) => `__Host-rb=${v}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${age}`;
  const session = (r) => {
    const j = jeton(r); if (!j) return null;
    const s = S.session.get(sha(j), heure()); if (!s) return null;
    if (s.fin - heure() < DUREE - JOUR) S.prolonge.run(heure() + DUREE, s.jeton);
    return S.parId.get(s.compte);
  };
  const connecte = (c) => { const j = randomBytes(32).toString("base64url"); S.perimees.run(heure()); S.ouvre.run(sha(j), c, heure() + DUREE); return { "Set-Cookie": cookie(j, DUREE / 1000) }; };
  const exige = (r) => session(r) || (() => { throw new Refus(401, "session"); })();
  const lisLogin = (b) => { const l = String(b.login || "").trim().toLowerCase(); if (!LOGIN.test(l)) throw new Refus(400, "login"); return l; };
  const lisMdp = (m) => { if (typeof m !== "string" || [...m].length < 8 || m.length > 200) throw new Refus(400, "mdp"); return m.normalize("NFC"); };
  // `essaie` : vérifie un secret en comptant les échecs, par login et par adresse
  async function essaie(r, login, champ, secret) {
    const cl = "l:" + login, ca = "a:" + adresse(r);
    compte(cl, LIMITES.essais, 1); compte(ca, 3 * LIMITES.essais, 1); // compté avant le calcul : des essais simultanés ne passent pas
    const c = S.parLogin.get(login), bon = await verifie(secret, c ? c[champ] : FAUX);
    if (!c || !bon) throw new Refus(401, champ === "code" ? "secours" : "identifiants");
    compteurs.delete(cl); const a = compteurs.get(ca); if (a) a[1]--;
    return c;
  }

  const actions = {
    async inscription(r, b) {
      const l = lisLogin(b), m = lisMdp(b.mdp), ca = "i:" + adresse(r);
      compte(ca, LIMITES.inscriptions);
      if (S.parLogin.get(l)) throw new Refus(409, "pris");
      if (S.nombre.get().n >= LIMITES.comptes) throw new Refus(503, "plein");
      const code = nouveauCode(), [hm, hc] = [await hache(m), await hache(lisCode(code))];
      let id; try { id = S.cree.run(l, hm, hc, heure()).lastInsertRowid; } catch (e) { throw new Refus(409, "pris"); } // pris pendant le calcul
      compte(ca, Infinity, 1);
      return [201, { login: l, secours: code }, connecte(id)];
    },
    async connexion(r, b) {
      const l = lisLogin(b), c = await essaie(r, l, "mdp", String(b.mdp || "").slice(0, 200).normalize("NFC"));
      return [200, { login: c.login }, connecte(c.id)];
    },
    async deconnexion(r) { const j = jeton(r); if (j) S.ferme.run(sha(j)); return [200, {}, { "Set-Cookie": cookie("", 0) }]; },
    // mot de passe oublié : login + code de secours ; le code sert une fois, un neuf le remplace, les autres appareils sont déconnectés
    async oubli(r, b) {
      const l = lisLogin(b), m = lisMdp(b.mdp), c = await essaie(r, l, "code", lisCode(b.code));
      const code = nouveauCode(); S.secrets.run(await hache(m), await hache(lisCode(code)), c.id); S.fermeTout.run(c.id);
      return [200, { login: c.login, secours: code }, connecte(c.id)];
    },
    async mdp(r, b) {
      const c = exige(r), m = lisMdp(b.mdp); await essaie(r, c.login, "mdp", String(b.ancien || "").normalize("NFC"));
      S.mdp.run(await hache(m), c.id); S.fermeTout.run(c.id);
      return [200, {}, connecte(c.id)];
    },
    async supprimer(r, b) {
      const c = exige(r); await essaie(r, c.login, "mdp", String(b.mdp || "").normalize("NFC")); S.supprime.run(c.id);
      return [200, {}, { "Set-Cookie": cookie("", 0) }];
    },
  };

  const lisCorps = (r) => new Promise((ok, ko) => {
    if (+r.headers["content-length"] > LIMITES.corps) return ko(new Refus(413, "taille"));
    let n = 0; const l = [];
    r.on("data", (d) => { n += d.length; if (n > LIMITES.corps) { ko(new Refus(413, "taille")); r.destroy(); } else l.push(d); });
    r.on("end", () => { try { const o = JSON.parse(Buffer.concat(l).toString("utf8")); if (!o || typeof o !== "object" || Array.isArray(o)) throw 0; ok(o); } catch (e) { ko(new Refus(400, "json")); } });
    r.on("error", ko);
  });

  async function traite(r) {
    const chemin = r.url.split("?")[0];
    if (chemin === "/api/sante") return [200, { ok: 1 }];
    if (r.method === "GET" && chemin === "/api/moi") { const c = session(r); return [200, { comptes: 1, login: c ? c.login : null, si: 1 }]; }   // si : ce serveur lit « ?si= »
    if (r.method !== "GET") {
      // un autre site ne peut ni poser cet en-tête ni se donner cette origine
      const o = r.headers.origin; let h = null; try { h = o && new URL(o).host; } catch (e) {}
      if (r.headers["x-rb"] !== "1" || (o && h !== r.headers.host)) throw new Refus(403, "origine");
    }
    const a = /^\/api\/([a-z]+)$/.exec(chemin), d = /^\/api\/(games|decks|cles)\/([^/]{1,240})$/.exec(chemin);
    if (r.method === "POST" && a && Object.hasOwn(actions, a[1])) return actions[a[1]](r, await lisCorps(r));
    if (r.method === "GET" && a && COLS.includes(a[1])) {
      const c = exige(r); return [200, "[" + S.liste.all(c.id, a[1]).map((x) => (a[1] === "cles" ? `{"id":${JSON.stringify(x.id)},"modif":${x.modif},"v":${x.corps}}` : x.corps)).join(",") + "]"];
    }
    if (d) {
      const c = exige(r), col = d[1]; let id = ""; try { id = decodeURIComponent(d[2]); } catch (e) {}
      if (!ID.test(id)) throw new Refus(400, "id");
      if (r.method === "DELETE") { S.efface.run(c.id, col, id); return [200, {}]; }
      if (r.method === "PUT") {
        const o = await lisCorps(r), s = JSON.stringify(o), rang = col === "games" ? avancement(o) : 0, n = Buffer.byteLength(s), la = S.un.get(c.id, col, id);
        // « ?si=<modif> » : n'écrire que par-dessus la version que l'appareil a lue (0 : aucune) ; sinon il relit et réunit (page/compte.js)
        const si = new URLSearchParams(r.url.split("?")[1]).get("si"); if (si !== null && +si !== (la ? la.modif : 0)) throw new Refus(409, "change");
        if (la && rang < la.rang) throw new Refus(409, "avance");
        if (!la && S.combien.get(c.id, col).n >= LIMITES.documents[col]) throw new Refus(507, "plein");
        if (S.total.get(c.id).t - (la ? la.taille : 0) + n > LIMITES.compte) throw new Refus(507, "plein");
        const t = Math.max(heure(), la ? la.modif + 1 : 0); S.ecrit.run(c.id, col, id, s, n, t, rang); return [200, { modif: t }];
      }
    }
    throw new Refus(404, "inconnu");
  }

  return createServer({ requestTimeout: 30e3, headersTimeout: 10e3 }, async (r, a) => {
    let code, corps, plus = {};
    try { [code, corps, plus = {}] = await traite(r); } catch (e) {
      if (e instanceof Refus) { code = e.code; corps = { erreur: e.message, ...e.plus }; } else { console.error(new Date(heure()).toISOString(), r.method, r.url.split("?")[0].split("/").slice(0, 3).join("/"), e); code = 500; corps = { erreur: "serveur" }; }
    }
    if (a.destroyed) return;
    let s = Buffer.from(typeof corps === "string" ? corps : JSON.stringify(corps));
    if (s.length > 2000 && /\bgzip\b/.test(r.headers["accept-encoding"] || "")) { s = await new Promise((ok) => gzip(s, (e, z) => ok(e ? s : z))); if (s[0] === 0x1f) plus = { ...plus, "Content-Encoding": "gzip" }; }
    a.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Content-Length": s.length, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...plus });
    a.end(r.method === "HEAD" ? undefined : s);
  });
}

// nouveau code de secours pour un joueur qui a tout perdu (à donner de la main à la main) ; null : login inconnu
export async function secours(db, login) {
  const c = db.prepare("SELECT id FROM comptes WHERE login = ?").get(String(login).trim().toLowerCase()); if (!c) return null;
  const code = nouveauCode(); db.prepare("UPDATE comptes SET code = ? WHERE id = ?").run(await hache(lisCode(code)), c.id); return code;
}

// Copie de la base pendant que le serveur écrit : VACUUM INTO lit un seul instant, journal WAL compris, sans bloquer les écritures. Relue avant d'être
// annoncée, elle ne prend son nom qu'à la fin : une copie interrompue garde « .partiel ». Rend le nombre de comptes. Lisible par son seul propriétaire.
export function sauvegarde(dossier, fichier) {
  if (!existsSync(join(dossier, BASE))) throw new Error(`pas de base de comptes dans ${dossier}`);
  if (existsSync(fichier)) throw new Error(`${fichier} existe déjà : choisis un autre nom`);
  const partiel = fichier + ".partiel"; rmSync(partiel, { force: true }); writeFileSync(partiel, "", { mode: 0o600, flag: "wx" });
  try {
    const db = new DatabaseSync(join(dossier, BASE)); try { db.exec("PRAGMA busy_timeout = 5000"); db.prepare("VACUUM INTO ?").run(partiel); } finally { db.close(); }
    const copie = new DatabaseSync(partiel, { readOnly: true }); let n;
    try { const v = copie.prepare("PRAGMA integrity_check").get().integrity_check; if (v !== "ok") throw new Error("copie abîmée : " + v); n = copie.prepare("SELECT count(*) n FROM comptes").get().n; } finally { copie.close(); }
    renameSync(partiel, fichier); return n;
  } catch (e) { rmSync(partiel, { force: true }); throw e; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = +(process.env.RB_PORT || 8081), dossier = process.env.RB_DONNEES || "./donnees", [cmd, arg] = process.argv.slice(2);
  if (cmd === "--sante") {
    fetch(`http://127.0.0.1:${port}/api/sante`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1));
  } else if (cmd === "--secours") {
    const code = arg ? await secours(ouvreBase(dossier), arg) : null;
    console.log(code ? `Nouveau code de secours de ${arg} : ${code}` : "Login inconnu."); process.exit(code ? 0 : 1);
  } else if (cmd === "--sauvegarde") {
    // « - » : la copie passe par le dossier des données, seul endroit où le conteneur peut écrire, puis en est retirée
    const sortie = arg === "-", f = sortie ? join(dossier, `sauvegarde-${randomBytes(6).toString("hex")}`) : arg;
    try {
      if (!arg) throw new Error("il manque le fichier : --sauvegarde <fichier>, ou « - » pour la sortie standard");
      const n = sauvegarde(dossier, f); if (sortie) await pipeline(createReadStream(f), process.stdout);
      console.error(`Sauvegarde faite et relue : ${n} compte(s)${sortie ? "" : `, dans ${f}`}. Elle contient les empreintes des mots de passe : garde-la à l'abri.`);
    } catch (e) { console.error("Sauvegarde ratée : " + e.message); process.exitCode = 1; } finally { if (sortie) rmSync(f, { force: true }); }
  } else {
    const db = ouvreBase(dossier), srv = application(db, { proxy: process.env.RB_PROXY !== "0" });
    srv.listen(port, () => console.log(`comptes : port ${port}, données dans ${dossier}`));
    for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => { srv.close(() => { db.close(); process.exit(0); }); srv.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); });
  }
}
