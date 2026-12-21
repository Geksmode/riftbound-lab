import { existsSync } from "node:fs";
// Robot des liens de partage (2026-12-10, d'après UltraRift et Rift Duels) : tout le contenu est dans l'adresse (#…).
// 1. Deck : « Partager » dans l'éditeur → lien ; ouvert dans un autre navigateur (stockage vide) : l'éditeur s'ouvre
//    avec le même deck, rien n'est enregistré tant qu'on ne touche pas « Enregistrer » ; rouvert là où un deck du même
//    nom existe : nom « (lien) », aucun écrasement. Carte inconnue : signalée.
// 2. Replay : 🔗 de « Mes parties » → lien ; ouvert ailleurs : la partie est revue et ajoutée, « importée ».
//    Même lien venu d'un autre moteur : avertissement affiché, rejeu quand même.
// 3. Exercice : lien ouvert dans un navigateur qui n'a pas la partie : la position se joue (barre de l'exercice),
//    « Voir la réponse » donne le verdict de l'IA.
// 4. Lien trop long : la fenêtre propose le fichier.
// 5. Téléphone (393×851, toucher simulé) et anglais : lien de deck ouvert, texte traduit.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_liens.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];
const BASE = `http://localhost:${PORT}/train.html`;

async function open(url, viewport = { width: 1400, height: 900 }, touch = false) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e)));
  pg.on("dialog", d => d.dismiss());
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  await pg.goto(url);
  await waitFor("typeof READY !== 'undefined' && READY && !!CAT");
  return { ctx, pg, ev, waitFor };
}
const toastTxt = P => P.ev("(document.getElementById('aiLine') || {}).textContent || ''");

// ---------------------------------------------------------------- 1. deck
const A = await open(BASE);
await A.ev(`(async () => { hideMenu(); const p = CAT.presets.find(x => x.deck && x.deck.legend); DK = fromEngine(p.deck, "Deck du robot"); DK.id = ""; dkMark(); await openDecks(); })()`);
await A.waitFor("!$('deckView').hidden && !!$('dkShare')");
const want = await A.ev("JSON.stringify({ l: DK.legend, c: DK.champion, m: DK.main, s: DK.sideboard, b: DK.battlefields, r: DK.runes })");
await A.ev("$('dkShare').click()"); await A.waitFor("!!$('shTxt') && /#deck=/.test($('shTxt').value)");
const deckUrl = await A.ev("$('shTxt').value");
ok(`lien de deck : ${deckUrl.length} caractères, bouton « Copier le lien »`, deckUrl.length < 8000 && await A.ev("!!$('shCopy') && !$('shFile')"));
{
  const B = await open(deckUrl);
  await B.waitFor("!$('deckView').hidden && DK && DK.legend");
  const got = await B.ev("JSON.stringify({ l: DK.legend, c: DK.champion, m: DK.main, s: DK.sideboard, b: DK.battlefields, r: DK.runes })");
  ok("autre navigateur : l'éditeur s'ouvre avec exactement le même deck", got === want);
  ok("rien n'est enregistré avant « Enregistrer »", await B.ev("Object.keys(MYDECKS).length === 0"));
  ok("l'adresse ne garde plus le lien (pas de réouverture au rechargement)", await B.ev("!location.hash"));
  await B.pg.screenshot({ path: OUT + "/liens-deck.png" });
  await B.ev("$('dkSave').click()"); await B.waitFor("Object.keys(MYDECKS).length === 1");
  ok("« Enregistrer » garde le deck « Deck du robot »", await B.ev("Object.values(MYDECKS)[0].name === 'Deck du robot'"));
  // même lien rouvert dans ce navigateur : un deck du même nom existe → « (lien) », rien d'écrasé
  await B.pg.goto(deckUrl); await B.waitFor("READY && !$('deckView').hidden && DK && DK.legend");
  ok(`rouvert : nom « ${await B.ev("DK.name")} », l'ancien deck reste seul enregistré`, await B.ev("DK.name === 'Deck du robot (lien)' && Object.keys(MYDECKS).length === 1"));
  // enregistrer sous le nom existant : question posée, refusée → rien d'écrasé
  await B.ev("$('dkName').value = 'Deck du robot'; DK.name = 'Deck du robot'; DK.main = {}; $('dkSave').click()"); await B.pg.waitForTimeout(500);
  ok("enregistrer sous un nom pris : question refusée, l'ancien deck n'est pas écrasé", await B.ev("Object.keys(Object.values(MYDECKS)[0].main).length > 0"));
  // deck modifié dans l'éditeur ouvert, puis un lien arrive : question (refusée ici), le deck en cours reste
  await B.pg.goto(deckUrl); await B.pg.waitForTimeout(800);
  ok("lien reçu pendant une modification : question refusée, le deck en cours reste", await B.ev("DK.name === 'Deck du robot' && Object.keys(DK.main).length === 0"));
  await B.ev("closeDecks(); dkMark()");   // modification abandonnée : sinon le lien suivant demande avant de la remplacer (brouillon, 2026-12-21)
  // carte inconnue
  const bad = await B.ev(`packLink({ v: 1, n: "Mauvais", l: DK.legend, m: { "Carte Qui N'Existe Pas": 3 }, s: {}, b: [], r: {} })`);
  await B.pg.goto(BASE + "#deck=" + bad); await B.waitFor("READY && !$('deckView').hidden && DK && DK.name.startsWith('Mauvais')");
  await B.pg.waitForTimeout(300);
  ok(`carte inconnue signalée (« ${await toastTxt(B)} »)`, /Carte Qui N'Existe Pas/.test(await toastTxt(B)));
  ok("carte inconnue retirée du deck reçu", await B.ev("!(\"Carte Qui N'Existe Pas\" in DK.main)"));
  // carte bloquée (non modélisée), si le catalogue en a une : l'éditeur la signale comme d'habitude
  const blk = await B.ev("(CAT.cards.find(c => c.todo && !['Legend','Battlefield','Rune'].includes(c.t)) || {}).n || ''");
  if (blk) {
    const bl = await B.ev(`packLink({ v: 1, n: "Bloqué", l: ${JSON.stringify(JSON.parse(want).l)}, m: { ${JSON.stringify(blk)}: 1 }, s: {}, b: [], r: {} })`);
    await B.pg.goto(BASE + "#deck=" + bl); await B.waitFor("READY && !$('deckView').hidden && DK && DK.name.startsWith('Bloqué')");
    ok(`carte bloquée (${blk}) : deck non jouable`, await B.ev("!deckOK(DK)"));
  } else ok("aucune carte bloquée dans le catalogue (contrôle sans objet)", true);
  // lien abîmé
  await B.pg.goto(BASE + "#deck=1AAAA"); await B.waitFor("READY"); await B.pg.waitForTimeout(500);
  ok(`lien abîmé : message, pas d'erreur (« ${await toastTxt(B)} »)`, /Lien illisible/.test(await toastTxt(B)));
  await B.ctx.close();
}

// ---------------------------------------------------------------- 2. replay (partie jouée par A, quelques coups)
await A.ev("closeDecks(); showMenu('main')");
await A.ev("document.querySelector('[data-m=new]').click()"); await A.waitFor("!!document.getElementById('bStart')");
await A.ev("document.getElementById('sSeed').value='7'; document.getElementById('sFirst').value='0'; document.getElementById('bStart').click()");
// coups joués par les fonctions de la page (enregistrés dans la partie comme ceux d'un joueur) ; au moins 2 cartes jouées
for (let i = 0, plays = 0; i < 300 && plays < 2; i++) {
  await A.waitFor("!!(V && !working)");
  if (await A.ev("!!document.getElementById('bKeep')")) { await A.ev("document.getElementById('bKeep').click()"); continue; }
  if (await A.ev("!!V.ask")) { await A.ev("answer(0)"); await A.pg.waitForTimeout(150); continue; }
  if (await A.ev("!!V.dec")) {
    const j = await A.ev("(() => { const o = V.dec.options.find(o => o.k === 'play' && !(o.t1 || []).length); return o ? o.i : V.dec.options[0].i; })()");
    if (await A.ev(`V.dec.options.find(o => o.i === ${j}).k === 'play'`)) plays++;
    await A.ev(`choose(${j})`); await A.pg.waitForTimeout(150); continue;
  }
  await A.pg.waitForTimeout(200);
}
await A.ev("recSave(true)"); await A.pg.waitForTimeout(1500);
await A.ev("showMenu('games')"); await A.waitFor("!!document.querySelector('#gamesBox [data-sh]')");
const gid = await A.ev("document.querySelector('#gamesBox [data-sh]').dataset.sh");
await A.ev("document.querySelector('#gamesBox [data-sh]').click()"); await A.waitFor("!!$('shTxt') && /#replay=/.test($('shTxt').value)");
const rpUrl = await A.ev("$('shTxt').value");
ok(`lien de partie : ${rpUrl.length} caractères`, rpUrl.length > 50);
await A.ev("closeModal(true)");
{
  const B = await open(rpUrl);
  await B.waitFor("!!RP && RP.shown !== undefined", 240000);
  ok("autre navigateur : la partie se revoit (replay ouvert)", await B.ev("!!RP && RP.r.n > 1"));
  ok("aucun avertissement de moteur (même moteur)", await B.ev("RP.warn.length === 0"));
  await B.pg.screenshot({ path: OUT + "/liens-replay.png" });
  const listed = await B.ev(`(window.__GAMES || []).find(g => g.id === ${JSON.stringify(gid)})`);
  ok("la partie est ajoutée à « Mes parties », marquée importée", !!listed && listed.imp === 1);
  // même partie, moteur différent : avertissement, rejeu quand même
  const o = await B.ev(`unpackLink(${JSON.stringify(rpUrl.split("#replay=")[1])})`);
  o.engine = "moteur-ancien"; o.id = o.id + "-x";
  const other = await B.ev(`packLink(${JSON.stringify(o)})`);
  await B.ev("exitReplay()"); await B.pg.goto(BASE + "#replay=" + other);
  await B.waitFor("READY && !!RP && RP.shown !== undefined", 240000);
  ok(`autre moteur : avertissement (« ${await B.ev("RP.warn.join(' / ')")} ») et rejeu quand même`, await B.ev("RP.warn.some(w => /moteur différent/.test(w)) && RP.r.n > 1"));
  // ---------------------------------------------------------------- 3. exercice ouvert sans la partie (navigateur C, vide)
  const k = await B.ev("(RP.r.mine.find(x => /^(Tu joues|You play)/.test(x[1])) || [null])[0]");
  const lab = await B.ev(`(RP.r.mine.find(x => x[0] === ${k}) || [0, ''])[1]`);
  const pzc = await B.ev(`packLink({ v: 1, g: ${JSON.stringify({ ...o, engine: undefined, id: o.id + "-pz" })}, k: ${k}, it: { k: ${k}, t: null, mi: 0, mine: ${JSON.stringify(lab)}.replace(/^Tu joues : /, ''), gap: -5.2, se: 1.1, lose: false } })`);
  const pzBad = await B.ev(`packLink({ v: 1, g: ${JSON.stringify({ ...o, engine: undefined, id: o.id + "-pzb" })}, k: ${k}, it: { k: ${k}, mine: 'x' } })`);
  // coup du joueur abîmé (indice hors des choix) : le rejeu s'arrête à cette décision et le dit
  {
    const t = JSON.parse(JSON.stringify(o)); t.id = o.id + "-d"; t.engine = undefined;
    const j = t.moves.findIndex(m => m[0] === "act"); t.moves[j][1] = 999;
    const tl = await B.ev(`packLink(${JSON.stringify(t)})`);
    await B.ev("exitReplay()"); await B.pg.goto(BASE + "#replay=" + tl);
    await B.waitFor("READY && !!RP && RP.shown !== undefined", 240000);
    ok(`coup abîmé : « ${await B.ev("RP.warn.join(' / ')")} »`, await B.ev("RP.warn.some(w => /s'arrête à ta décision/.test(w))"));
  }
  await B.ctx.close();
  // exercice mal formé (sans écart chiffré) : refusé, la liste des exercices reste lisible
  {
    const D = await open(BASE + "#pz=" + pzBad); await D.waitFor("READY"); await D.pg.waitForTimeout(800);
    ok(`exercice mal formé refusé (« ${await toastTxt(D)} »)`, /exercice/.test(await toastTxt(D)) && await D.ev("Object.values(pzStore()).every(s => s.items.every(x => typeof x.gap === 'number'))"));
    await D.ctx.close();
  }
  const C = await open(BASE + "#pz=" + pzc);
  await C.waitFor("!!RP && !!RP.pz && RP.shown === RP.pz.k && !!document.getElementById('pzAsk')", 240000);
  ok("exercice ouvert sans la partie dans ce navigateur : la position se joue", await C.ev("pzLive() && !!V.dec"));
  ok("l'exercice est rangé dans « Exercices » (partie ajoutée)", await C.ev(`Object.keys(pzStore()).length === 1 && (window.__GAMES || []).length === 1`));
  await C.pg.screenshot({ path: OUT + "/liens-exercice.png" });
  await C.ev("pzClick('show')"); await C.waitFor("!!document.getElementById('pzV')", 240000);
  ok("« Voir la réponse » : la réponse de l'IA s'affiche", await C.ev("/réponse de l'IA/.test($('pzV').textContent) && document.querySelectorAll('#rpbar .hintrow').length > 0"));
  // bouton 🔗 de la liste des exercices
  await C.ev("exitReplay()"); await C.ev("showMenu('puz')"); await C.waitFor("!!document.querySelector('#pzBox [data-pzsh]')");
  await C.ev("document.querySelector('#pzBox [data-pzsh]').click()"); await C.waitFor("!!$('shTxt') && /#pz=/.test($('shTxt').value)");
  ok("🔗 d'un exercice : lien #pz= proposé", true);
  await C.ctx.close();
}
// ---------------------------------------------------------------- 4. lien trop long : fichier proposé
await A.ev(`shareOpen("Test", "replay", { id: "x", moves: [], seed: 1, pad: Array.from({ length: 4000 }, (_, i) => Math.random().toString(36)).join("") }, () => { window.__dl = 1; })`);
await A.waitFor("!!$('shTxt')");
ok("lien trop long : « Télécharger le fichier » proposé", await A.ev("!!$('shFile') && $('shTxt').value.length > LINK_MAX"));
await A.ev("$('shFile').click()");
ok("le bouton fichier lance le téléchargement", await A.ev("window.__dl === 1"));
await A.ctx.close();
// ---------------------------------------------------------------- 5. téléphone + anglais
{
  const enUrl = deckUrl.replace("train.html#", "train.html?lang=en#");
  const M = await open(enUrl, { width: 393, height: 851 }, true);
  await M.waitFor("!$('deckView').hidden && DK && DK.legend");
  await M.pg.waitForTimeout(400);
  const t = await toastTxt(M);
  ok(`téléphone, anglais : deck ouvert, message traduit (« ${t} »)`, /Deck received by link/.test(t));
  ok("bouton « Share » dans l'éditeur", /Share/.test(await M.ev("$('dkShare').textContent")));
  await M.pg.screenshot({ path: OUT + "/liens-tel-en.png" });
  await M.ctx.close();
}
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
