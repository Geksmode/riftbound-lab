// Relais des duels entre amis : deux navigateurs dans une room (code de 6 caractères), chacun reçoit ce que l'autre envoie.
// Le serveur ne connaît ni les règles ni les cartes : la partie tourne dans les deux pages (src.html, « duel entre amis »).
// Rien n'est écrit sur disque ; un redémarrage ne perd rien, l'hôte rouvre sa room avec sa clé.
//
// Protocole (texte, WebSocket /ws) :
//   client → serveur   {"r":"ouvre","code","cle"}     hôte : crée sa room, ou y revient (même clé)
//                      {"r":"rejoint","code","cle"}   invité : entre, ou revient (même clé)
//                      {"r":"renvoie"}                hôte : fait sortir l'invité (après un refus)
//                      {"r":"ping"}                   réponse {"r":"pong"} : la page sait que le lien vit
//                      "=<texte>"                     transmis tel quel à l'autre
//   serveur → client   {"r":"ok","ami":bool}          entré ; ami : l'autre est-il là ?
//                      {"r":"ami","la":bool}          l'autre arrive (ou revient) / son lien est coupé
//                      "=<texte>"                     message de l'autre
//   fermetures (code)  voir FIN ; le client ferme avec 4000 pour partir pour de bon (l'hôte ferme alors la room).
// Un message pour un ami absent est perdu : à son retour, les deux pages comparent leurs coups (duelResume).
//
// Variables : PORT (8081), HOTE (0.0.0.0), ORIGINES (sites autorisés en plus du sien, séparés par des virgules ; « * » : tous),
//             ATTENTE_S (secondes gardées à une room dont l'hôte est coupé : 600), MAX_ROOMS (500).
// GET /sante : {"ok":true,"rooms":n} (sonde de Docker).
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";

export const FIN = { PARTI: 4000, REMPLACE: 4001, INTROUVABLE: 4002, RENVOYE: 4003, FERMEE: 4004, PRISE: 4005, OCCUPEE: 4006, PLEIN: 4007, INVALIDE: 4008 };
const CODE = /^[A-HJKMNP-Z2-9]{6}$/, CLE = /^[\w-]{8,80}$/;
const MAX_MESSAGE = 1 << 20;      // la reprise d'une longue partie (tous les coups, les deux decks) reste loin de 1 Mo
const MAX_RETARD = 4 << 20;       // octets en attente vers un ami trop lent
const DEBIT = 30, RAFALE = 200;   // messages par seconde et par joueur

export function relais({ port = 8081, hote = "0.0.0.0", origines = [], attente = 600, maxRooms = 500, battement = 25000 } = {}) {
  const rooms = new Map();        // code → { cle, h, i, cleI, fin } (h, i : sockets de l'hôte et de l'invité)
  const http = createServer((q, s) => {
    const ok = q.method === "GET" && q.url === "/sante";
    // /ws sans « Upgrade » : un proxy a retiré l'en-tête ; 426 le dit à qui installe le serveur
    s.writeHead(ok ? 200 : q.url.split("?")[0] === "/ws" ? 426 : 404, { "content-type": "application/json" }).end(ok ? JSON.stringify({ ok: true, rooms: rooms.size }) : "{}");
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE, perMessageDeflate: false });

  const permise = q => {          // une page d'un autre site ne se sert pas de ce relais
    const o = q.headers.origin;
    if (!o || origines.includes("*") || origines.includes(o)) return true;
    try { return new URL(o).host === q.headers.host; } catch { return false; }
  };
  http.on("upgrade", (q, s, tete) => {
    const non = t => s.end(`HTTP/1.1 ${t}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    s.on("error", () => {});
    if (q.url.split("?")[0] !== "/ws") return non("404 Not Found");
    if (!permise(q)) return non("403 Forbidden");
    if (wss.clients.size >= maxRooms * 3) return non("503 Service Unavailable");
    wss.handleUpgrade(q, s, tete, w => wss.emit("connection", w));
  });

  const dit = (w, m) => { if (w && w.readyState === 1) w.send(JSON.stringify(m)); };
  const ferme = (code, r) => {    // la room disparaît ; l'invité encore là l'apprend
    if (rooms.get(code) !== r) return;
    rooms.delete(code); clearTimeout(r.fin);
    if (r.i) r.i.close(FIN.FERMEE, "room fermee");
  };

  function entre(w, m) {          // premier message : ouvrir ou rejoindre
    const { r: quoi, code, cle } = m;
    if (!CODE.test(code) || !CLE.test(cle)) return w.close(FIN.INVALIDE, "demande invalide");
    let r = rooms.get(code);
    if (quoi === "ouvre") {
      if (r && r.cle !== cle) return w.close(FIN.PRISE, "code deja pris");
      if (!r) {
        if (rooms.size >= maxRooms) return w.close(FIN.PLEIN, "serveur plein");
        rooms.set(code, r = { cle, h: null, i: null, cleI: null, fin: null });
      }
      clearTimeout(r.fin);
      const avant = r.h; r.h = w;
      if (avant) avant.close(FIN.REMPLACE, "remplace");
    } else if (quoi === "rejoint") {
      if (!r) return w.close(FIN.INTROUVABLE, "room introuvable");
      if (r.i && r.cleI !== cle) return w.close(FIN.OCCUPEE, "room occupee");
      const avant = r.i; r.i = w; r.cleI = cle;
      if (avant) avant.close(FIN.REMPLACE, "remplace");
    } else return w.close(FIN.INVALIDE, "demande invalide");
    w.room = r; w.code = code; w.hote = quoi === "ouvre";
    const ami = w.hote ? r.i : r.h;
    dit(w, { r: "ok", ami: !!ami });
    dit(ami, { r: "ami", la: true });
  }

  function sort(w, code) {        // lien fermé : départ volontaire (4000) ou coupure
    const r = w.room;
    if (!r || (w.hote ? r.h : r.i) !== w) return;   // déjà remplacé par son nouveau lien
    if (w.hote) r.h = null; else r.i = null;
    if (w.hote && code === FIN.PARTI) return ferme(w.code, r);
    dit(w.hote ? r.i : r.h, { r: "ami", la: false });
    if (w.hote) r.fin = setTimeout(() => ferme(w.code, r), attente * 1000);
  }

  wss.on("connection", w => {
    w.vivant = true; w.jetons = RAFALE; w.t = Date.now();
    const presse = setTimeout(() => { if (!w.room) w.close(FIN.INVALIDE, "rien demande"); }, 10000);
    w.on("pong", () => { w.vivant = true; });
    w.on("error", () => {});      // « close » suit toujours
    w.on("close", code => { clearTimeout(presse); sort(w, code); });
    w.on("message", (brut, binaire) => {
      const t = Date.now();
      w.vivant = true;
      w.jetons = Math.min(RAFALE, w.jetons + (t - w.t) / 1000 * DEBIT) - 1; w.t = t;
      if (binaire || w.jetons < 0) return w.close(FIN.INVALIDE, "trop de messages");
      const texte = brut.toString(), r = w.room;
      if (texte[0] === "=") {
        const ami = r && (w.hote ? (r.h === w ? r.i : null) : (r.i === w ? r.h : null));
        if (!ami || ami.readyState !== 1) return;
        if (ami.bufferedAmount > MAX_RETARD) return ami.terminate();
        return ami.send(texte);
      }
      let m; try { m = JSON.parse(texte); } catch { m = null; }
      if (!m || typeof m !== "object") return w.close(FIN.INVALIDE, "message illisible");
      if (m.r === "ping") return dit(w, { r: "pong" });
      if (!r) return entre(w, m);
      if (m.r === "renvoie" && w.hote && r.h === w && r.i) r.i.close(FIN.RENVOYE, "renvoye");
    });
  });
  // Lien mort sans fermeture (téléphone hors réseau) : coupé au deuxième battement sans réponse. Les pings empêchent aussi
  // les proxys de fermer une partie où personne ne joue pendant une minute.
  const coeur = setInterval(() => { for (const w of wss.clients) { if (!w.vivant) w.terminate(); else { w.vivant = false; w.ping(); } } }, battement);

  return new Promise((ok, ko) => {
    http.once("error", ko);
    http.listen(port, hote, () => ok({
      port: http.address().port, rooms,
      arret: () => new Promise(fini => {   // 1012 « redémarrage » : les pages se reconnectent seules
        clearInterval(coeur);
        for (const r of rooms.values()) clearTimeout(r.fin);
        rooms.clear();
        for (const w of wss.clients) { w.room = null; w.close(1012, "redemarrage"); }
        http.close(fini);
        setTimeout(() => { for (const w of wss.clients) w.terminate(); http.closeAllConnections(); }, 1000).unref();
      }),
    }));
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const E = process.env;
  const s = await relais({ port: +(E.PORT || 8081), hote: E.HOTE || "0.0.0.0", attente: +(E.ATTENTE_S || 600), maxRooms: +(E.MAX_ROOMS || 500),
    origines: (E.ORIGINES || "").split(",").map(x => x.trim().replace(/\/$/, "")).filter(Boolean) });
  console.log(`relais des duels : port ${s.port}, WebSocket /ws, sonde /sante`);
  for (const sig of ["SIGTERM", "SIGINT"]) process.once(sig, async () => { await s.arret(); process.exit(0); });
}
