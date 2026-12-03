import { existsSync, mkdirSync } from "node:fs";
// Playwright : celui de l'environnement cloud Claude, sinon le paquet npm « playwright » (CI).
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
// Robot du relais TURN du duel (« Relais réseau » dans « Jouer avec un ami », docs/wiki/pages/duel.md) :
// (a) format refusé (ni https:// ni JSON) ; (b) JSON d'un relais injoignable : enregistré, test en échec avec un message
// clair en moins de 15 s ; (c) adresse https:// des identifiants (réponse simulée par Playwright) : téléchargée et ajoutée
// aux serveurs ICE de PeerJS, avec ceux de PeerJS ; (d) avec ce relais, room créée et rejointe, canal ouvert (liaison
// directe sur la même machine) ; (e) « Effacer » : plus de relais, PeerJS revient à sa configuration par défaut.
// Ne vérifie PAS un vrai relais (pas de serveur TURN dans le conteneur, réseau filtré) : à essayer sur deux téléphones.
// Usage : (cd build && python3 -m http.server 8790 &) ; peerjs --port 9123 --host 127.0.0.1 --path /myapp &
//         node verif_relais.mjs <dossier des captures> [port web] [port peer]
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8790", PEER = process.argv[4] || "9123";
mkdirSync(OUT, { recursive: true });
const URL_ = `http://localhost:${PORT}/train.html?peer=localhost:${PEER}`;
const b = await chromium.launch({ ...(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {}),
  args: ["--disable-features=WebRtcHideLocalIpsWithMdns"] });
let fails = 0;
const ok = (n, v) => { console.log((v ? "OK   " : "ÉCHEC") + " " + n); if (!v) fails++; return v; };
const CREDS = "https://relais.example/api/v1/turn/credentials?apiKey=test";
const DEAD = [{ urls: "turn:127.0.0.1:9?transport=tcp", username: "u", credential: "p" }];

async function page(W, H, mobile, name) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mobile, hasTouch: mobile });
  const pg = await ctx.newPage(); const P = { pg, name, mobile, errs: [] };
  await pg.route("https://relais.example/**", r => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
    body: JSON.stringify([...DEAD, { urls: "turns:127.0.0.1:443?transport=tcp", username: "u", credential: "p" }]) }));
  pg.on("pageerror", e => P.errs.push(String(e)));
  pg.on("console", m => { if (m.type() === "error" && !/favicon/.test(m.text() + ((m.location() || {}).url || ""))) P.errs.push("console: " + m.text()); });
  P.ev = s => pg.evaluate(s);
  P.tap = async sel => { await pg.locator(sel).first().scrollIntoViewIfNeeded(); return mobile ? pg.tap(sel) : pg.click(sel); };
  P.waitFor = async (s, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await P.ev(s)) return; } catch (e) {} await pg.waitForTimeout(120); } throw new Error(`${name} : attente de ${s}`); };
  P.stat = () => P.ev("document.getElementById('relayStat').textContent");
  return P;
}
const H = await page(1400, 900, false, "hote"), G = await page(360, 740, true, "invite");
try {
  for (const P of [H, G]) { await P.pg.goto(URL_); await P.waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=friend]');return b&&!b.disabled})()", 180000); }
  await G.tap("[data-m=friend]");
  await G.tap("#relayBox summary");
  ok("invité : « Relais réseau » visible, sans défilement horizontal", await G.ev("!!document.getElementById('dRelay') && document.documentElement.scrollWidth <= innerWidth + 1"));
  // (a)
  await G.pg.fill("#dRelay", "n'importe quoi"); await G.tap("#bRelaySave");
  ok("(a) texte quelconque : « Format refusé », rien d'enregistré", /Format refusé/.test(await G.stat()) && !(await G.ev("relayGet()")));
  // (b)
  await G.pg.fill("#dRelay", JSON.stringify(DEAD)); const t0 = Date.now(); await G.tap("#bRelaySave");
  await G.waitFor("/test échoue|Relais OK/.test(document.getElementById('relayStat').textContent)", 20000);
  const sb = await G.stat();
  ok(`(b) relais injoignable : enregistré, test en échec en ${((Date.now() - t0) / 1000).toFixed(1)} s (« ${sb} »)`, /test échoue/.test(sb) && !!(await G.ev("relayGet()")) && Date.now() - t0 < 15000);
  await G.pg.screenshot({ path: `${OUT}/b-relais-echec-invite.png` });
  // (c)
  await G.pg.fill("#dRelay", CREDS); await G.tap("#bRelaySave");
  await G.waitFor("/test échoue|Relais OK/.test(document.getElementById('relayStat').textContent)", 20000);
  ok("(c) adresse https:// : téléchargée (le test échoue, relais factice)", /test échoue/.test(await G.stat()) && (await G.ev("relayGet()")) === CREDS);
  // (d) room avec ce relais chez l'invité seulement
  await H.tap("[data-m=friend]"); await H.pg.fill("#dName", "Huy"); await H.tap("#bCreate");
  await H.waitFor("!!document.getElementById('roomCode')", 30000);
  const code = (await H.ev("document.getElementById('roomCode').textContent")).trim();
  ok("(d) hôte sans relais : configuration PeerJS par défaut", await H.ev("!DU.peer.options.config.iceServers.some(s => /127\\.0\\.0\\.1/.test(String(s.urls)))"));
  await G.pg.fill("#dName", "Ami"); await G.pg.fill("#dCode", code); await G.tap("#bJoin");
  await G.waitFor("DU && DU.peer && DU.peer.open", 30000);
  const ice = await G.ev("DU.peer.options.config.iceServers.flatMap(s => [].concat(s.urls))");
  ok(`(d) invité : serveurs ICE = PeerJS + relais téléchargé (${ice.join(", ")})`, ice.includes("stun:stun.l.google.com:19302") && ice.includes("turn:eu-0.turn.peerjs.com:3478") && ice.includes("turns:127.0.0.1:443?transport=tcp"));
  ok("(d) journal : « relais : 2 serveur(s) ajouté(s) »", await G.ev("DIAG.some(l => /relais : 2 serveur\\(s\\) ajouté/.test(l))"));
  await H.waitFor("DIAG.some(l => /canal ouvert avec l'invité/.test(l))", 30000);
  await G.waitFor("DIAG.some(l => /canal ouvert, envoi du hello/.test(l))", 30000);
  ok("(d) canal ouvert des deux côtés avec le relais configuré", true);
  await H.waitFor("!!(DU && DU.st)", 30000);
  ok("(d) match préparé par l'hôte", true);
  // (e)
  await G.ev("duelLeave()"); await H.ev("duelLeave()");
  await G.pg.reload(); await G.waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=friend]');return b&&!b.disabled})()", 180000);
  await G.tap("[data-m=friend]");
  ok("(e) après rechargement : relais gardé sur l'appareil, affiché « (configuré) »", (await G.ev("document.getElementById('dRelay').value")) === CREDS && /configuré/.test(await G.ev("document.querySelector('#relayBox summary').textContent")));
  await G.tap("#relayBox summary"); await G.tap("#bRelayDel");
  ok("(e) « Effacer » : relais vidé", !(await G.ev("relayGet()")) && /Relais effacé/.test(await G.stat()));
  ok("(e) sans relais, peerOpts n'ajoute rien", await G.ev("peerOpts().then(o => !o.config)"));
  for (const P of [H, G]) ok(`${P.name} : aucune erreur JS (${P.errs.slice(0, 3).join(" | ")})`, P.errs.length === 0);
} catch (e) { ok("exception : " + e.message, false); }
await b.close();
console.log(fails ? `${fails} échec(s).` : "Tout est vert.");
process.exit(fails ? 1 : 0);
