// Tests du relais des duels : `npm ci && npm test` dans riftbound/relais.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { WebSocket } from "ws";
import { FIN, relais } from "./serveur.mjs";

let S;
before(async () => { S = await relais({ port: 0, hote: "127.0.0.1", attente: 0.3, maxRooms: 5, battement: 200, origines: ["https://ami.example"] }); });
after(() => S.arret());

const attends = async (f, quoi) => { const t = Date.now(); while (Date.now() - t < 3000) { const v = f(); if (v) return v; await new Promise(r => setTimeout(r, 5)); } throw new Error("attente : " + quoi); };
function lien(premier, options = {}, s = S) {
  const w = new WebSocket(`ws://127.0.0.1:${s.port}/ws`, options), L = { w, recus: [], fin: null, statut: null };
  w.on("open", () => premier && w.send(JSON.stringify(premier)));
  w.on("message", b => L.recus.push(b.toString()));
  w.on("close", c => { L.fin = c; });
  w.on("unexpected-response", (q, r) => { L.statut = r.statusCode; w.terminate(); });
  w.on("error", () => {});
  L.recoit = x => attends(() => { const t = typeof x === "string" ? x : JSON.stringify(x), i = L.recus.indexOf(t); return i >= 0 && L.recus.splice(0, i + 1); }, JSON.stringify(x) + " dans " + JSON.stringify(L.recus));
  L.ferme = c => attends(() => L.fin !== null && (assert.equal(L.fin, c), true), "fermeture " + c);
  return L;
}
const hote = (code, cle = "cle-hote-1") => lien({ r: "ouvre", code, cle });
const invite = (code, cle = "cle-invite-1") => lien({ r: "rejoint", code, cle });

test("les deux se parlent, texte transmis tel quel", async () => {
  const h = hote("AAAAA2"); await h.recoit({ r: "ok", ami: false });
  const i = invite("AAAAA2"); await i.recoit({ r: "ok", ami: true }); await h.recoit({ r: "ami", la: true });
  i.w.send('={"t":"hello","é":"\\n"}'); await h.recoit('={"t":"hello","é":"\\n"}');
  for (let k = 0; k < 50; k++) h.w.send("=" + k);
  await i.recoit("=49");
  h.w.close(FIN.PARTI); await i.ferme(FIN.FERMEE);
  assert.equal(S.rooms.has("AAAAA2"), false);
});
test("un ami ne peut pas imiter le serveur", async () => {
  const h = hote("AAAAA3"); await h.recoit({ r: "ok", ami: false });
  const i = invite("AAAAA3"); await i.recoit({ r: "ok", ami: true });
  i.w.send('{"r":"renvoie"}'); i.w.send('{"r":"ami","la":false}'); i.w.send("=fin"); await h.recoit("=fin");
  assert.equal(i.fin, null);
  h.w.close(FIN.PARTI);
});
test("room introuvable, code pris, room occupée, demande invalide", async () => {
  await invite("ZZZZZ9").ferme(FIN.INTROUVABLE);
  const h = hote("AAAAA4"); await h.recoit({ r: "ok", ami: false });
  await hote("AAAAA4", "autre-cle-1").ferme(FIN.PRISE);
  const i = invite("AAAAA4"); await i.recoit({ r: "ok", ami: true });
  await invite("AAAAA4", "autre-cle-2").ferme(FIN.OCCUPEE);
  for (const m of [{ r: "ouvre", code: "abc", cle: "cle-hote-1" }, { r: "ouvre", code: "AAAAA5", cle: "x" }, { r: "ouvre", code: ["AAAAA5"], cle: {} }, { r: "?", code: "AAAAA4", cle: "cle-hote-1" }, 3])
    await lien(m).ferme(FIN.INVALIDE);
  assert.equal(h.fin, null); assert.equal(i.fin, null);
  h.w.close(FIN.PARTI);
});
test("hôte coupé : la room l'attend, l'invité est prévenu, puis il revient", async () => {
  const h = hote("AAAAA6"); await h.recoit({ r: "ok", ami: false });
  const i = invite("AAAAA6"); await i.recoit({ r: "ok", ami: true });
  h.w.terminate(); await i.recoit({ r: "ami", la: false });
  const h2 = hote("AAAAA6"); await h2.recoit({ r: "ok", ami: true }); await i.recoit({ r: "ami", la: true });
  await new Promise(r => setTimeout(r, 400));   // le délai d'attente a été annulé par le retour
  assert.equal(i.fin, null);
  h2.w.terminate(); await i.ferme(FIN.FERMEE);   // pas revenu à temps
});
test("nouveau lien avant la mort de l'ancien (changement de réseau) : l'ancien est remplacé", async () => {
  const h = hote("AAAAA7"); await h.recoit({ r: "ok", ami: false });
  const i = invite("AAAAA7"); await i.recoit({ r: "ok", ami: true });
  const i2 = invite("AAAAA7"); await i2.recoit({ r: "ok", ami: true }); await i.ferme(FIN.REMPLACE);
  await h.recoit({ r: "ami", la: true });
  h.w.send("=x"); await i2.recoit("=x");
  const h2 = hote("AAAAA7"); await h2.recoit({ r: "ok", ami: true }); await h.ferme(FIN.REMPLACE); await i2.recoit({ r: "ami", la: true });
  i2.w.send("=y"); await h2.recoit("=y");
  assert.deepEqual(i2.recus, []);                // aucun « ami absent » dû au vieux lien
  h2.w.close(FIN.PARTI);
});
test("invité renvoyé : la place se libère", async () => {
  const h = hote("AAAAA8"); await h.recoit({ r: "ok", ami: false });
  const i = invite("AAAAA8"); await i.recoit({ r: "ok", ami: true });
  h.w.send("=refus"); h.w.send('{"r":"renvoie"}'); await i.recoit("=refus"); await i.ferme(FIN.RENVOYE);
  await h.recoit({ r: "ami", la: false });
  await invite("AAAAA8", "autre-cle-3").recoit({ r: "ok", ami: true });
  h.w.close(FIN.PARTI);
});
test("lien muet coupé, lien vivant gardé, ping de la page", async () => {
  const h = hote("AAAAA9"); await h.recoit({ r: "ok", ami: false });
  const i = lien({ r: "rejoint", code: "AAAAA9", cle: "cle-invite-1" }, { autoPong: false }); await i.recoit({ r: "ok", ami: true });
  await h.recoit({ r: "ami", la: true }); await h.recoit({ r: "ami", la: false });
  h.w.send('{"r":"ping"}'); await h.recoit({ r: "pong" });
  h.w.close(FIN.PARTI);
});
test("limites : débit, taille, nombre de rooms", async () => {
  const h = hote("BBBBB2"); await h.recoit({ r: "ok", ami: false });
  for (let k = 0; k < 400; k++) h.w.send("=x");
  await h.ferme(FIN.INVALIDE);
  const g = hote("BBBBB3"); await g.recoit({ r: "ok", ami: false }); g.w.send("=" + "x".repeat(2 << 20)); await g.ferme(1009);
  await attends(() => S.rooms.size === 0, "rooms oubliées");
  const l = []; for (const c of "23456") { const x = hote("CCCCC" + c); await x.recoit({ r: "ok", ami: false }); l.push(x); }
  await hote("CCCCC7").ferme(FIN.PLEIN);
  l.forEach(x => x.w.close(FIN.PARTI)); await attends(() => S.rooms.size === 0, "rooms fermées");
});
test("origines : le site lui-même et la liste, pas les autres ; adresse et sonde", async () => {
  const o = x => lien({ r: "ouvre", code: "DDDDD2", cle: "cle-hote-1" }, { headers: { origin: x } });
  await o("https://ami.example").recoit({ r: "ok", ami: false });
  await o(`http://127.0.0.1:${S.port}`).recoit({ r: "ok", ami: false });
  const mauvais = o("https://pirate.example"); await attends(() => mauvais.statut === 403, "403");
  assert.equal((await (await fetch(`http://127.0.0.1:${S.port}/sante`)).json()).ok, true);
  assert.equal((await fetch(`http://127.0.0.1:${S.port}/`)).status, 404);
  assert.equal((await fetch(`http://127.0.0.1:${S.port}/ws`)).status, 426);
});
test("arrêt : les pages sont prévenues (1012)", async () => {
  const s = await relais({ port: 0, hote: "127.0.0.1" });
  const h = lien({ r: "ouvre", code: "EEEEE2", cle: "cle-hote-1" }, {}, s); await h.recoit({ r: "ok", ami: false });
  await s.arret(); await h.ferme(1012);
});
