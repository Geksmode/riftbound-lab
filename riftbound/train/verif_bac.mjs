import { existsSync } from "node:fs";
// Robot du bac à sable (2026-12-10, idée d'UltraRift ; moteur train::bac_new).
// 1. Ordinateur, souris (1400×900) : menu « Bac à sable », formulaire rempli, position refusée (deux camps sur un
//    battlefield : message avec la règle), puis position jouée : mains, unités, points posés ; les deux mains visibles ;
//    une carte jouée au clic puis « Reprendre ».
// 2. Deux humains : fin du tour du joueur 1, le plateau passe du côté du joueur 2 (place qui décide).
// 3. Joueur 2 joué par l'IA : fin du tour, l'IA joue, la main revient au joueur 1.
// 4. Rien dans « Mes parties ».
// 5. « Partager cette position » : le lien rouvre le formulaire rempli dans un autre navigateur.
// 6. Exercice (lien #pos= avec un camp jugé) : le premier coup reçoit le verdict, sans être joué ; « Réessayer ».
// 7. Téléphone, toucher simulé (393×851), anglais : formulaire lisible sans défilement horizontal, position lancée.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_bac.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", BASE = `http://localhost:${PORT}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];
async function open(url, viewport = { width: 1400, height: 900 }, touch = false) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  await pg.goto(url); await waitFor("typeof READY !== 'undefined' && READY");
  return { pg, ev, waitFor, ctx };
}
const toastTxt = P => P.ev("(document.getElementById('aiLine') || {}).textContent || ''");
const names = (P, k) => P.ev(`V.st.p[${k}].hand.map(h => h[1])`);
const settle = P => P.waitFor("!!(V && !working && (V.dec || V.ask))");
// formulaire : camp k, zone z ← texte
const fill = (P, vals) => P.ev(`(() => { const v = ${JSON.stringify(vals)}; for (const [id, x] of Object.entries(v)) { const e = document.getElementById(id); e.value = x; } })()`);
const POS = { bac_hand0: "2 Stalwart Poro", bac_top0: "Sunlit Guardian", bac_bf00: "Stalwart Poro", bacRr0: "Body 3", bacPts0: "3",
  bac_hand1: "Stalwart Poro", bac_bf11: "Stalwart Poro", bacRr1: "Mind 2", bacPts1: "5", bacSeed: "11", bacFirst: "0" };

// ---------------------------------------------------------------- 1. formulaire et position jouée
const A = await open(BASE);
await A.ev("menuRender('train'); document.querySelector('#menu [data-m=bac]').click()");
await A.waitFor("!!document.getElementById('bacGo')");
ok("menu « Bac à sable » : le formulaire s'ouvre", true);
await fill(A, { ...POS, bacAi1: "", bac_bf01: "Stalwart Poro" });   // les deux camps sur le battlefield 1
await A.ev("$('bacGo').click()"); await A.waitFor("!!$('bacErr') && $('bacErr').textContent.length > 0 && !working");
ok(`deux camps sur un battlefield : refusé (« ${(await A.ev("$('bacErr').textContent")).slice(0, 90)}… »)`, /190\.3\.a/.test(await A.ev("$('bacErr').textContent")));
await fill(A, { bac_bf01: "", bac_hand0: "2 Stalwart Poro, Carte Qui N'Existe Pas" });
await A.ev("$('bacGo').click()"); await A.pg.waitForTimeout(200);
ok("carte inconnue : signalée avant le moteur", /Carte Qui N'Existe Pas/.test(await A.ev("$('bacErr').textContent")));
ok("noms à virgule reconnus, séparés par des virgules ou des lignes", await A.ev(`JSON.stringify(bacList("2 Irelia, Fervent, Stalwart Poro, Kai'Sa, Survivor\\nAkali, Silent; Pit Rookie"))`) === JSON.stringify(["Irelia, Fervent", "Irelia, Fervent", "Stalwart Poro", "Kai'Sa, Survivor", "Akali, Silent", "Pit Rookie"]));
await fill(A, { bac_hand0: "Irelia, Fervent", bac_base0: "Akali, Silent" });
await A.ev("$('bacGo').click()"); await settle(A);
ok("position avec des noms à virgule posée depuis le formulaire", JSON.stringify(await names(A, 0)) === '["Irelia, Fervent"]' && await A.ev("V.st.p[0].base.some(u => u.n === 'Akali, Silent')"));
await A.ev("showMenu('main'); menuRender('train'); document.querySelector('#menu [data-m=bac]').click()"); await A.waitFor("!!document.getElementById('bacGo')");
await fill(A, { ...POS, bacAi1: "", bac_base0: "" });
await A.ev("$('bacGo').click()"); await settle(A);
ok(`position posée : main du joueur 1 ${JSON.stringify(await names(A, 0))}`, JSON.stringify(await names(A, 0)) === '["Stalwart Poro","Stalwart Poro"]');
ok("main du joueur 2 visible (pas de dos de carte)", JSON.stringify(await names(A, 1)) === '["Stalwart Poro"]' && await A.ev("document.querySelectorAll('#board .hand.top .card.back, #board .hand.top [data-back]').length === 0"));
ok("points posés (3 et 5)", await A.ev("V.st.pts[0] === 3 && V.st.pts[1] === 5"));
ok("unités posées sur chaque battlefield", await A.ev("V.st.bfs[0].u.some(u => u.c === 0 && u.n === 'Stalwart Poro') && V.st.bfs[1].u.some(u => u.c === 1)"));
ok("joueur 1 en phase principale, plateau de son côté", await A.ev("V.dec && V.dec.kind === 'main' && V.me === 0 && MEP === 0"));
await A.pg.screenshot({ path: OUT + "/bac-1400.png" });
// une carte jouée au clic (jouer en un clic), puis Reprendre
const u = await A.ev("String(V.st.p[0].hand[0][0])");
await A.ev(`document.querySelector('#board [data-uid="${u}"]').click()`); await A.pg.waitForTimeout(300);
if (await A.ev("!$('pop').hidden")) await A.ev("$('pop').querySelector('button[data-i]').click()");
await settle(A);
ok("carte jouée : plus que 1 carte en main", (await names(A, 0)).length === 1);
await A.ev("$('bUndo').click()"); await settle(A);
ok("« Reprendre » : la carte revient en main", (await names(A, 0)).length === 2);
// ---------------------------------------------------------------- 2. deux humains : la place qui décide change
for (let i = 0; i < 40 && (await A.ev("V.me")) === 0; i++) {
  await settle(A);
  if (await A.ev("!!V.ask")) { await A.ev("answer(0)"); continue; }
  await A.ev("choose((V.dec.options.find(o => o.k === 'end') || V.dec.options.find(o => o.k === 'pass') || V.dec.options[0]).i)");
}
await settle(A);
ok(`fin du tour : le plateau passe au joueur 2 (MEP ${await A.ev("MEP")})`, await A.ev("V.me === 1 && MEP === 1"));
ok("4. rien dans « Mes parties »", await A.ev("!REC && !(window.__GAMES || []).length"));
// ---------------------------------------------------------------- 3. joueur 2 joué par l'IA
await A.ev("showMenu('main'); menuRender('train'); document.querySelector('#menu [data-m=bac]').click()"); await A.waitFor("!!document.getElementById('bacGo')");
await fill(A, { ...POS, bacAi1: "1" });
await A.ev("$('bacGo').click()"); await settle(A);
const t0 = await A.ev("V.st.t");
for (let i = 0; i < 60 && (await A.ev("V.st.t")) === t0; i++) {
  await settle(A);
  if (await A.ev("!!V.ask")) { await A.ev("answer(0)"); continue; }
  await A.ev("choose((V.dec.options.find(o => o.k === 'end') || V.dec.options.find(o => o.k === 'pass') || V.dec.options[0]).i)");
}
await A.waitFor("!!(V && !working && (V.dec || V.ask || V.winner !== null))", 240000);
ok(`IA niveau 1 : elle joue son tour, la main revient au joueur 1 (tour ${await A.ev("V.st.t")})`, await A.ev("V.me === 0 && MEP === 0 && V.st.t > " + t0));
// ---------------------------------------------------------------- 5. partager la position
await A.ev("showMenu('main'); menuRender('train'); document.querySelector('#menu [data-m=bac]').click()"); await A.waitFor("!!document.getElementById('bacShare')");
ok("le formulaire reprend la position en cours", (await A.ev("$('bac_hand0').value")) === "2 Stalwart Poro");
await A.ev("$('bacShare').click()"); await A.waitFor("!!$('shTxt') && /#pos=/.test($('shTxt').value)");
const url = await A.ev("$('shTxt').value");
ok(`lien de position : ${url.length} caractères`, url.length < 8000);
await A.ev("closeModal()");
{
  const B = await open(url);
  await B.waitFor("!!document.getElementById('bacGo')");
  ok("autre navigateur : le formulaire s'ouvre avec la position", (await B.ev("$('bac_hand0').value")) === "2 Stalwart Poro" && (await B.ev("$('bacPts1').value")) === "5");
  await B.ctx.close();
}
// ---------------------------------------------------------------- 6. exercice
await A.ev("showMenu('main'); menuRender('train'); document.querySelector('#menu [data-m=bac]').click()"); await A.waitFor("!!document.getElementById('bacPuz')");
await A.ev("$('bacPuz').click()"); await A.waitFor("!!$('shTxt') && /#pos=/.test($('shTxt').value)");
const pz = await A.ev("$('shTxt').value");
{
  const C = await open(pz);
  await settle(C);
  ok("exercice : la position se lance, joueur 1 humain, joueur 2 IA", await C.ev("bacOn() && BAC.puz === 0 && V.me === 0 && META.bac[1] === true"));
  await C.ev("choose(V.dec.options.find(o => o.k === 'play').i)");
  await C.waitFor("!!document.getElementById('bacVerdict')", 300000);
  ok(`verdict : « ${await C.ev("$('bacVerdict').textContent")} »`, (await C.ev("$('bacVerdict').textContent")).length > 10);
  ok("le coup jugé n'est pas joué", (await names(C, 0)).length === 2);
  await C.pg.screenshot({ path: OUT + "/bac-exercice.png" });
  await C.ev("$('bacRetry').click()"); await settle(C);
  ok("« Réessayer » : même position, verdict de nouveau attendu", await C.ev("BAC.judged === false && V.st.p[0].hand.length === 2"));
  await C.ctx.close();
}
await A.ctx.close();
// ---------------------------------------------------------------- 7. téléphone, anglais
{
  const M = await open(BASE + "?lang=en", { width: 393, height: 851 }, true);
  await M.ev("menuRender('train'); document.querySelector('#menu [data-m=bac]').click()"); await M.waitFor("!!document.getElementById('bacGo')");
  ok(`téléphone, anglais : « ${await M.ev("$('bacGo').textContent")} »`, /Play this position/.test(await M.ev("$('bacGo').textContent")) && /Sandbox/.test(await M.ev("$('mbox').textContent")));
  ok("formulaire sans défilement horizontal", await M.ev("$('mbox').scrollWidth <= $('mbox').clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1"));
  await M.pg.screenshot({ path: OUT + "/bac-393-en.png" });
  await fill(M, POS);
  await M.pg.tap("#bacGo"); await settle(M);
  ok("position lancée au toucher", JSON.stringify(await names(M, 0)) === '["Stalwart Poro","Stalwart Poro"]');
  await M.pg.screenshot({ path: OUT + "/bac-393-jeu.png" });
  await M.ctx.close();
}
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
