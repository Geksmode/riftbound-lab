// node --test serveur/comptes.test.mjs      (Node 22.13 ou plus)
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { LIMITES, application, ouvreBase, sauvegarde, secours } from "./comptes.mjs";

async function monte({ dossier = ":memory:", ...opt } = {}) {
  const db = ouvreBase(dossier); let t = 1e12; const horloge = { avance: (ms) => { t += ms; } };
  const s = application(db, { proxy: true, heure: () => t, ...opt }); await new Promise((r) => s.listen(0, "127.0.0.1", r));
  const u = `http://127.0.0.1:${s.address().port}`;
  // un navigateur : garde son cookie
  const joueur = (ip = "1.1.1.1") => {
    let c = ""; const f = async (m, chemin, corps, h = {}) => {
      const r = await fetch(u + chemin, { method: m, headers: { "x-forwarded-for": ip, ...(m !== "GET" && { "x-rb": "1" }), ...(c && { cookie: c }), ...h }, body: corps === undefined ? undefined : typeof corps === "string" ? corps : JSON.stringify(corps) });
      const k = r.headers.get("set-cookie"); if (k) { c = k.split(";")[0]; f.brut = k; if (/Max-Age=0/.test(k)) c = ""; }
      return { code: r.status, ...(await r.json().then((x) => (Array.isArray(x) ? { l: x } : x))) };
    }; f.cookie = () => c; f.pose = (x) => { c = x; }; return f;
  };
  return { db, joueur, horloge, fin: () => { s.closeAllConnections(); s.close(); db.close(); } };
}
const A = { login: "Thanh", mdp: "motdepasse1" };

test("inscription, session, déconnexion, connexion", async () => {
  const { joueur, fin, db } = await monte(), j = joueur();
  assert.deepEqual(await j("GET", "/api/moi"), { code: 200, comptes: 1, login: null, si: 1 });
  const r = await j("POST", "/api/inscription", A);
  assert.equal(r.code, 201); assert.equal(r.login, "thanh"); assert.match(r.secours, /^([A-HJKMNP-Z2-9]{4}-){3}[A-HJKMNP-Z2-9]{4}$/);
  assert.match(j.brut, /^__Host-rb=[\w-]{43}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=7776000$/);
  assert.equal((await j("GET", "/api/moi")).login, "thanh");
  assert.equal((await joueur()("POST", "/api/inscription", { login: "THANH", mdp: "autrechose" })).code, 409);
  const vieux = j.cookie(); await j("POST", "/api/deconnexion", {}); j.pose(vieux);
  assert.equal((await j("GET", "/api/moi")).login, null, "session fermée côté serveur, pas seulement le cookie");
  assert.equal((await j("POST", "/api/connexion", { ...A, login: " tHanh " })).code, 200);
  // rien en clair dans la base
  const tout = JSON.stringify([...db.prepare("SELECT * FROM comptes").all(), ...db.prepare("SELECT * FROM sessions").all()]);
  assert.ok(!tout.includes(A.mdp) && !tout.includes(j.cookie().split("=")[1])); fin();
});

test("logins et mots de passe refusés", async () => {
  const { joueur, fin } = await monte(), j = joueur();
  for (const login of ["ab", "a".repeat(21), "a b c", "é-tienne", "-abc", "<b>abc", ""]) assert.equal((await j("POST", "/api/inscription", { login, mdp: "motdepasse1" })).erreur, "login", login);
  for (const mdp of ["court12", "", null, 12345678, "x".repeat(201)]) assert.equal((await j("POST", "/api/inscription", { login: "abc", mdp })).erreur, "mdp");
  fin();
});

test("mot de passe oublié : login + code, jamais le login seul", async () => {
  const { joueur, fin, db } = await monte(), j = joueur(), tel = joueur();
  const inscrit = await fetchCode(j, A); await tel("POST", "/api/connexion", A);
  for (const code of [undefined, "", "AAAA-AAAA-AAAA-AAAA", null]) assert.equal((await joueur("9.9.9.9")("POST", "/api/oubli", { login: "thanh", mdp: "nouveaumdp", code })).erreur, "secours");
  const r = await fetchCode(joueur(), { login: "thanh", mdp: "nouveaumdp", code: inscrit.toLowerCase().replace(/-/g, " ") }, "/api/oubli");
  assert.notEqual(r, inscrit); assert.equal((await tel("GET", "/api/moi")).login, null, "les autres appareils sont déconnectés");
  assert.equal((await joueur()("POST", "/api/connexion", A)).code, 401); assert.equal((await joueur()("POST", "/api/connexion", { login: "thanh", mdp: "nouveaumdp" })).code, 200);
  assert.equal((await joueur()("POST", "/api/oubli", { login: "thanh", mdp: "encoreunautre", code: inscrit })).erreur, "secours", "l'ancien code ne sert plus");
  const c = await secours(db, "Thanh"); assert.match(c, /^([A-Z2-9]{4}-){3}[A-Z2-9]{4}$/); assert.equal(await secours(db, "personne"), null);
  assert.equal((await joueur()("POST", "/api/oubli", { login: "thanh", mdp: "encoreunautre", code: c })).login, "thanh"); fin();
});
async function fetchCode(j, corps, chemin = "/api/inscription") { return (await j("POST", chemin, corps)).secours; }

test("essais limités, par login et par adresse, même simultanés", async () => {
  const { joueur, fin, horloge } = await monte(); await joueur()("POST", "/api/inscription", A);
  const n = LIMITES.essais, tous = await Promise.all(Array.from({ length: n + 5 }, (_, i) => joueur("2.2.2." + i)("POST", "/api/connexion", { login: "thanh", mdp: "faux" + i })));
  assert.equal(tous.filter((r) => r.code === 401).length, n); assert.equal(tous.filter((r) => r.code === 429 && r.attente > 0).length, 5);
  assert.equal((await joueur("3.3.3.3")("POST", "/api/connexion", A)).code, 429, "le bon mot de passe attend aussi");
  horloge.avance(LIMITES.fenetre + 1); assert.equal((await joueur("3.3.3.3")("POST", "/api/connexion", A)).code, 200);
  const l = []; for (let i = 0; i < 3 * n + 2; i++) l.push((await joueur("4.4.4.4")("POST", "/api/connexion", { login: "inconnu" + i, mdp: "x" })).code);
  assert.deepEqual([l.filter((x) => x === 401).length, l.at(-1)], [3 * n, 429]);
  // adresse annoncée par le joueur : seule la dernière, posée par le mandataire, compte
  assert.equal((await joueur("8.8.8.8, 4.4.4.4")("POST", "/api/connexion", A)).code, 429); fin();
});

test("documents : chacun les siens, formes et tailles contrôlées", async () => {
  const { joueur, fin } = await monte(), a = joueur(), b = joueur(); await a("POST", "/api/inscription", A); await b("POST", "/api/inscription", { login: "ami", mdp: "motdepasse2" });
  assert.equal((await joueur()("GET", "/api/games")).code, 401); assert.equal((await joueur()("PUT", "/api/games/x", {})).code, 401);
  assert.equal((await a("PUT", "/api/decks/akali", { id: "akali", name: "Épée « 1 »" })).code, 200); await a("PUT", "/api/decks/akali", { id: "akali", name: "v2" }); await a("PUT", "/api/games/g.1-7", { id: "g.1-7" });
  await a("PUT", "/api/cles/rbt-arts", { v: "{}" });
  assert.deepEqual((await a("GET", "/api/decks")).l, [{ id: "akali", name: "v2" }]); assert.deepEqual((await b("GET", "/api/decks")).l, []);
  assert.deepEqual((await a("GET", "/api/cles")).l.map((x) => [x.id, x.v]), [["rbt-arts", { v: "{}" }]]);
  await b("DELETE", "/api/decks/akali"); assert.equal((await a("GET", "/api/decks")).l.length, 1, "un autre compte n'efface rien");
  for (const [u, corps] of [["/api/decks/" + encodeURIComponent("../x"), {}], ["/api/decks/a%2Fb", {}], ["/api/decks/x", "[1]"], ["/api/decks/x", "pas du json"], ["/api/decks/%E0%A4%A", {}]]) assert.equal((await a("PUT", u, corps)).code, 400, u);
  assert.equal((await a("PUT", "/api/autre/x", {})).code, 404); assert.equal((await a("POST", "/api/constructor", {})).code, 404);
  const g = await a("PUT", "/api/games/gros", { t: "x".repeat(LIMITES.corps) }).catch(() => ({ code: 413 })); assert.equal(g.code, 413);
  await a("DELETE", "/api/decks/akali"); assert.deepEqual((await a("GET", "/api/decks")).l, []); fin();
});

test("une partie moins avancée ne remplace pas la plus avancée", async () => {
  const { joueur, fin } = await monte(), a = joueur(); await a("POST", "/api/inscription", A); const g = (n, plus) => ({ id: "g", moves: Array.from({ length: n }, () => ["act", 0]), ...plus });
  assert.equal((await a("PUT", "/api/games/g", g(5))).code, 200); assert.equal((await a("PUT", "/api/games/g", g(4))).erreur, "avance"); assert.equal((await a("PUT", "/api/games/g", g(5, { turn: 3 }))).code, 200);
  assert.equal((await a("PUT", "/api/games/g", g(5, { result: { winner: 0 } }))).code, 200); assert.equal((await a("PUT", "/api/games/g", g(9))).code, 409, "finie : une copie en cours ne la rouvre pas");
  assert.deepEqual((await a("GET", "/api/games")).l[0].result, { winner: 0 }); fin();
});

test("« ?si= » : écrire seulement par-dessus la version lue", async () => {
  const { joueur, fin } = await monte(), a = joueur(), u = "/api/cles/rbt-notes"; await a("POST", "/api/inscription", A); const v = async () => (await a("GET", "/api/cles")).l.map((x) => x.v.v).join();
  const m1 = (await a("PUT", u + "?si=0", { v: "1" })).modif; assert.equal((await a("PUT", u + "?si=0", { v: "x" })).erreur, "change", "déjà là");
  const m2 = (await a("PUT", u + "?si=" + m1, { v: "2" })).modif; assert.ok(m2 > m1, "deux écritures dans la même milliseconde : deux versions");
  const r = await a("PUT", u + "?si=" + m1, { v: "x" }); assert.deepEqual([r.code, r.erreur], [409, "change"]); assert.equal(await v(), "2");
  assert.equal((await a("PUT", u + "?si=n'importe", { v: "x" })).code, 409); assert.equal((await a("PUT", u, { v: "3" })).code, 200, "page 0.3.0, sans « si » : comme avant"); assert.equal(await v(), "3");
  const [x, y] = await Promise.all(["4", "5"].map((w) => a("GET", "/api/cles").then((l) => a("PUT", u + "?si=" + l.l[0].modif, { v: w })))); assert.ok(x.code === 200 || y.code === 200); fin();
});

test("place limitée par compte", async () => {
  const { joueur, fin } = await monte(), a = joueur(); await a("POST", "/api/inscription", A); const garde = LIMITES.compte; LIMITES.compte = 1000;
  try { assert.equal((await a("PUT", "/api/games/a", { t: "x".repeat(700) })).code, 200); assert.equal((await a("PUT", "/api/games/b", { t: "x".repeat(700) })).erreur, "plein"); assert.equal((await a("PUT", "/api/games/a", { t: "y".repeat(800) })).code, 200, "remplacer ne compte pas deux fois"); } finally { LIMITES.compte = garde; } fin();
});

test("un autre site ne peut rien écrire", async () => {
  const { joueur, fin } = await monte(), a = joueur(); await a("POST", "/api/inscription", A);
  assert.equal((await a("PUT", "/api/decks/x", {}, { "x-rb": "" })).code, 403); assert.equal((await a("PUT", "/api/decks/x", {}, { origin: "https://mechant.example" })).code, 403); assert.equal((await a("POST", "/api/connexion", A, { origin: "null" })).code, 403);
  fin();
});

test("changer de mot de passe, supprimer le compte", async () => {
  const { joueur, fin, db } = await monte(), a = joueur(), tel = joueur(); await a("POST", "/api/inscription", A); await tel("POST", "/api/connexion", A); await a("PUT", "/api/decks/x", { id: "x" });
  assert.equal((await a("POST", "/api/mdp", { ancien: "faux", mdp: "nouveaumdp" })).code, 401); assert.equal((await a("POST", "/api/mdp", { ancien: A.mdp, mdp: "nouveaumdp" })).code, 200);
  assert.equal((await a("GET", "/api/moi")).login, "thanh"); assert.equal((await tel("GET", "/api/moi")).login, null);
  assert.equal((await a("POST", "/api/supprimer", { mdp: A.mdp })).code, 401); assert.equal((await a("POST", "/api/supprimer", { mdp: "nouveaumdp" })).code, 200);
  for (const t of ["comptes", "sessions", "documents"]) assert.equal(db.prepare(`SELECT count(*) n FROM ${t}`).get().n, 0, t); fin();
});

test("session : prolongée quand elle sert, périmée après 90 jours sans visite", async () => {
  const { joueur, fin, horloge } = await monte(), a = joueur(); await a("POST", "/api/inscription", A);
  horloge.avance(80 * 86400e3); assert.equal((await a("GET", "/api/moi")).login, "thanh"); horloge.avance(80 * 86400e3); assert.equal((await a("GET", "/api/moi")).login, "thanh");
  horloge.avance(91 * 86400e3); assert.equal((await a("GET", "/api/moi")).login, null); fin();
});

test("sauvegarde pendant que le serveur écrit : complète, d'un seul instant, relue par un serveur neuf", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rb-sauve-")), dossier = join(dir, "donnees"), { joueur, fin, db } = await monte({ dossier }), a = joueur();
  const commande = (...args) => new Promise((ok) => execFile(process.execPath, ["--disable-warning=ExperimentalWarning", fileURLToPath(new URL("./comptes.mjs", import.meta.url)), ...args],
    { env: { ...process.env, RB_DONNEES: dossier, RB_PORT: "0" }, encoding: "buffer", maxBuffer: 1e9, timeout: 20e3 }, (e, out, err) => ok({ code: e ? e.code ?? "arrêté" : 0, out, err: String(err) })));
  try {
    await a("POST", "/api/inscription", A); await a("PUT", "/api/decks/avant", { id: "avant", name: "Épée" });
    const id = db.prepare("SELECT id FROM comptes").get().id, ecrit = db.prepare("INSERT OR REPLACE INTO documents VALUES (?, 'games', ?, ?, 1, 1, 0)");
    for (let i = 0; i < 300; i++) ecrit.run(id, "lourd" + i, JSON.stringify({ t: "x".repeat(200000) })); // 60 Mo : la copie dure assez pour être dérangée
    // deux documents changés dans la même transaction, sans arrêt : une copie prise entre les deux se verrait
    let n = 0; const paire = () => { n++; db.exec("BEGIN"); for (const x of ["p1", "p2"]) ecrit.run(id, x, `{"n":${n}}`); db.exec("COMMIT"); };
    const pendant = async (p) => { let la = true; p.finally(() => { la = false; }); const n0 = n; while (la) { paire(); await new Promise((r) => setTimeout(r, 1)); } return [await p, n - n0]; };
    paire(); const f = join(dir, "copie.sqlite"), [r, ecritures] = await pendant(commande("--sauvegarde", f));
    assert.equal(r.code, 0, r.err); assert.match(r.err, /1 compte\(s\)/); assert.ok(ecritures > 5, `${ecritures} écritures pendant la sauvegarde`);
    if (process.platform !== "win32") assert.equal(statSync(f).mode & 0o777, 0o600, "lisible par son seul propriétaire");
    const relit = async (fichier) => {   // restauration : la copie devient la base d'un serveur neuf
      const neuf = mkdtempSync(join(dir, "neuf-")); copyFileSync(fichier, join(neuf, "comptes.sqlite")); const s = await monte({ dossier: neuf }), j = s.joueur();
      assert.equal(s.db.prepare("PRAGMA integrity_check").get().integrity_check, "ok"); assert.equal((await j("POST", "/api/connexion", A)).login, "thanh"); assert.deepEqual((await j("GET", "/api/decks")).l, [{ id: "avant", name: "Épée" }]);
      const g = Object.fromEntries(s.db.prepare("SELECT id, corps FROM documents WHERE col = 'games'").all().map((x) => [x.id, JSON.parse(x.corps)])); s.fin();
      assert.equal(Object.keys(g).length, 302); assert.ok(Object.values(g).every((x) => x.n || x.t.length === 200000)); assert.equal(g.p1.n, g.p2.n, "un seul instant"); assert.ok(g.p1.n >= 1 && g.p1.n <= n);
    };
    await relit(f);
    // sortie standard : la même chose, sans rien laisser dans le dossier des données
    const [o] = await pendant(commande("--sauvegarde", "-")), g = join(dir, "sortie.sqlite"); assert.equal(o.code, 0, o.err); writeFileSync(g, o.out); await relit(g);
    assert.deepEqual(readdirSync(dossier).filter((x) => !x.startsWith("comptes.sqlite")), []);
    // refus : jamais par-dessus un fichier, ni sans nom, ni d'une base absente (et rien n'est créé)
    const avant = statSync(f).size; assert.equal((await commande("--sauvegarde", f)).code, 1); assert.equal(statSync(f).size, avant); assert.equal((await commande("--sauvegarde")).code, 1);
    mkdirSync(join(dir, "vide")); assert.throws(() => sauvegarde(join(dir, "vide"), join(dir, "x")), /pas de base/); assert.deepEqual(readdirSync(join(dir, "vide")), []);
  } finally { fin(); rmSync(dir, { recursive: true, force: true }); }
});
