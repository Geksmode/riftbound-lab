import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
// Robot du moteur (2026-12-30) : 1. plantage du moteur (panique) : la partie se reprend sans recharger la page, sans le coup fautif, et jamais
// en boucle ; appels en attente rejetés ; langue gardée ; tutoriel, bac à sable, replay et duel : message, puis une nouvelle partie marche ;
// 2. réseaux de l'IA (niveaux 9 et 10, conseil) qui traînent ou manquent : un coup joué n'attend pas derrière le Conseil, une partie à reprendre
// dit la vraie raison et « Réessayer », un moteur neuf les reçoit sans les redemander. Le reste des téléchargements : verif_reseaux.mjs.
// Panique provoquée par une opération des robots (train_dbg.rs : contrôle du battlefield 99). Le robot sert build/ lui-même (compte et coupe).
// Usage : node verif_moteur.mjs <dossier des captures> (pas de port : il prend le sien)
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", BUILD = fileURLToPath(new URL("./build/", import.meta.url));
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };

// ---------- serveur : compte les demandes des réseaux, les coupe ou les retient
const octets = f => readFileSync(join(BUILD, f));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png", ".md": "text/plain; charset=utf-8" };
let vus = [], reseaux = "ok", retenus = [];
const srv = createServer((q, r) => {
  const p = decodeURIComponent(q.url.split("?")[0]).slice(1);
  if (/\.bin$/.test(p)) vus.push(p);
  const envoie = () => {
    let b; try { b = octets(p); } catch (e) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" }); r.end(b);
  };
  if (/\.bin$/.test(p) && reseaux === "panne") return r.destroy();
  if (/\.bin$/.test(p) && reseaux === "retenus") return retenus.push(envoie);
  envoie();
});
await new Promise(d => srv.listen(0, "127.0.0.1", d));
const URL0 = `http://localhost:${srv.address().port}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
const errs = [], PANNE = `'[["bf_ctrl",99,"me"]]'`;

async function onglet(ctx, url = URL0) {
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e))); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(50); } throw new Error("attente : " + s); };
  const pret = () => waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()");
  await pg.goto(url); await pret();
  const idle = () => waitFor("!!(V && !working)");
  const lance = async (seed, lvl) => {
    await ev("showMenu('main')"); await pg.click("#menu [data-m=new]"); await waitFor("!!$('bStart')"); await pg.click("#sBo1");
    await ev(`document.querySelector('.vopt').open = true; $('sSeed').value = '${seed}'; $('sFirst').value = '0'; $('sLvl').value = '${lvl}'`); await pg.click("#bStart");
  };
  const nouvelle = async (seed, lvl) => { await lance(seed, lvl); await waitFor(`!!(REC && !working && V && V.ask && REC.match.seed === ${seed} && !REC.moves.length)`); await ev("answer([])"); await idle(); };
  const jouer = async n => { for (let a = 0; a < n;) { await idle(); a += await ev(`(async()=>{ if (V.ask) { await answer(V.ask.kind === "mulligan" ? [] : 0); return 0; }
    const o = V.dec.options, p = o.find(x => x.k === "play") || o.find(x => x.k === "end" || x.k === "pass") || o[0]; await choose(p.i); return 1; })()`); } await idle(); };
  // le moteur plante pour de vrai quand la page appelle l'une de ces fonctions (tant que __tue le dit)
  const piege = () => ev(`(() => { const T0 = T; window.__tue = null; T = new Proxy({}, { get: (_, fn) => typeof fn !== "string" || fn === "then" ? undefined : (...a) => window.__tue && window.__tue(fn, a) ? engineCall({ fn, args: a, exec: ${PANNE} }) : T0[fn](...a) }); })(); 0`);
  return { pg, ev, waitFor, pret, idle, lance, nouvelle, jouer, piege };
}
const texte = P => P.ev("$('mortTxt') ? $('mortTxt').textContent : ''"), COUPS = "JSON.stringify(REC.moves.filter(m => m[0] !== 'hint'))";
const etape = async (n, f) => { try { await f(); } catch (e) { fails++; console.log(`ÉCHEC exception (${n}) : ${e && e.message}`); } };

// ---------- 1. plantages
for (const [w, h, mob, lang] of [[1400, 900, false, "fr"], [393, 851, true, "en"]]) await etape(`plantages ${w}`, async () => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, serviceWorkers: "block" }), P = await onglet(ctx, URL0 + "?lang=" + lang), { ev, waitFor, pg } = P;
  const N = `${w} px ${lang}`;
  await P.piege(); await P.nouvelle(21, 1); await P.jouer(2);
  const etat = "JSON.stringify([V.st, V.dec, V.ask, V.undo, LOG])";
  // panique hors d'un coup : la partie revient telle quelle
  const c0 = await ev(COUPS), v0 = await ev(etat);
  const rejet = await ev(`(async () => { const l = [pyExec(${PANNE}), T.cards(), T.flag(), T.ai_script()].map(p => p.then(() => "rendu", e => String(e.message))); return Promise.race([Promise.all(l), sleep(8000).then(() => ["oubliés"])]); })()`);
  ok(`${N} : panique : l'appel et les trois en attente sont rejetés, le texte de la panique est gardé (${rejet[0].slice(0, 90)})`, rejet.length === 4 && rejet.every(x => /s'est arrêté : panicked at .*\.rs:\d+/.test(x)));
  await waitFor("!!$('mortGo')"); const t1 = await texte(P);
  ok(`${N} : la table propose de reprendre (${t1})`, lang === "fr" ? /là où tu en étais/.test(t1) : /where you were/.test(t1));
  await pg.waitForTimeout(700); await pg.screenshot({ path: `${OUT}/moteur-reprise-${w}.png` });
  await pg.click("#mortGo"); await P.idle();
  ok(`${N} : même partie, même point, même langue`, await ev(COUPS) === c0 && await ev(etat) === v0);
  await P.jouer(1); ok(`${N} : un coup de plus se joue, sans recharger`, JSON.parse(await ev(COUPS)).length > JSON.parse(c0).length);
  // panique sur ton coup : il est retiré, un autre se joue
  const c1 = await ev(COUPS), v1 = await ev(etat);
  await ev("window.__tue = fn => fn === 'act'; (async () => choose(V.dec.options[0].i))(); 0"); await waitFor("!!$('mortGo')");
  const live = await ev("JSON.stringify(JSON.parse(localStorage.getItem('rbt-live')).moves.filter(m => m[0] !== 'hint'))");
  ok(`${N} : panique sur ton coup : il est retiré de la partie, copie de secours comprise (${await texte(P)})`, live === c1 && /juste avant ton dernier coup|right before your last move/.test(await texte(P)));
  await ev("window.__tue = null"); await pg.click("#mortGo"); await P.idle();
  ok(`${N} : reprise juste avant ce coup`, await ev(COUPS) === c1 && await ev(etat) === v1);
  // panique au tour de l'IA : ton dernier choix est retiré ; elle revient à chaque fois : une fenêtre par choix, jamais de boucle
  const n1 = JSON.parse(await ev(COUPS)).length;
  await ev(`window.__pas = 0; window.__tue = fn => fn === 'step' && ++window.__pas; 0`);
  for (let k = 0; k < 40 && !(await ev("!!$('mortGo')")); k++) { await ev("(async () => { if (V && !working) { const o = V.dec && V.dec.options; if (V.ask) await answer(0); else await choose((o.find(x => x.k === 'end' || x.k === 'pass') || o[0]).i); } })()"); await pg.waitForTimeout(150); }
  const pas = await ev("window.__pas"); await pg.waitForTimeout(1200);
  ok(`${N} : panique au tour de Sehuy : une seule fois, puis la fenêtre (${pas} appel)`, pas === 1 && await ev("window.__pas") === 1 && await ev("!!$('mortGo')"));
  await ev("window.__tue = null"); await pg.click("#mortGo"); await P.idle();
  ok(`${N} : reprise à une décision à toi`, await ev("!!(V.dec || V.ask)") && JSON.parse(await ev(COUPS)).length >= n1);
  // panique au tour de l'IA sans choix à retirer : le premier pas d'une partie
  await ev("window.__pas = 0; window.__tue = fn => fn === 'step' && ++window.__pas; 0"); await P.lance(22, 1); await waitFor("!!$('mortNew')"); await pg.waitForTimeout(800);
  ok(`${N} : rien à retirer : c'est dit, pas de reprise proposée (${await texte(P)})`, await ev("!$('mortGo') && window.__pas === 1") && /ne peut pas continuer|can't continue/.test(await texte(P)));
  await pg.screenshot({ path: `${OUT}/moteur-fin-${w}.png` });
  // panique répétée hors d'un coup : la partie n'est pas en cause, elle se reprend
  await ev("window.__tue = null"); await pg.click("#mortNew"); await waitFor("!!$('bStart')"); await ev("closeModal(true)"); await P.nouvelle(23, 1); await P.jouer(1);
  for (let i = 0; i < 12 && !(await ev("!!V.dec && V.dec.options.length > 1")); i++) await P.jouer(1);
  const c3 = await ev(COUPS), dits = [];
  for (let k = 0; k < 2; k++) { await ev(`pyExec(${PANNE}).catch(() => {}); 0`); await waitFor("!!$('mortMenu')"); dits.push(await texte(P)); if (await ev("!$('mortGo')")) break; await pg.click("#mortGo"); await P.idle(); }
  ok(`${N} : deux paniques hors d'un coup : la partie n'est pas en cause et se reprend (${dits[1]})`, dits.length === 2 && /pas en cause|not the cause/.test(dits[1]) && await ev("!!V && !working") && await ev(COUPS) === c3);
  await ev("window.__tue = fn => fn === 'hint'"); const con = [];
  for (let k = 0; k < 2; k++) { await ev("$('bHint').click()"); await waitFor("!!$('mortMenu')"); con.push(await texte(P)); if (await ev("!$('mortGo')")) break; if (k) await pg.screenshot({ path: `${OUT}/moteur-conseil-${w}.png` }); await pg.click("#mortGo"); await P.idle(); }
  ok(`${N} : deux plantages du Conseil : c'est lui qui est cité, jamais « ne peut pas continuer » (${con.join(" | ")})`, con.length === 2 && /Le Conseil a arrêté|The hint stopped/.test(con[0]) && /C'est le Conseil|It is the hint/.test(con[1]) && !con.some(x => /ne peut pas continuer|can't continue/.test(x)));
  await P.jouer(1); ok(`${N} : la partie continue sans Conseil`, JSON.parse(await ev(COUPS)).length > JSON.parse(c3).length);
  await ev("window.__tue = fn => fn === 'preview'; T.preview(null).catch(() => {}); 0"); await waitFor("!!$('mortGo')"); await ev("window.__tue = null"); await pg.click("#mortGo"); await P.idle();
  const pv = await ev("pvOn()"); await P.jouer(1); ok(`${N} : prévision de combat qui plante : éteinte jusqu'au prochain choix`, !pv && await ev("MORT === null"));
  // calculs longs, partie en cours sur la table : le plantage les arrête, et la fenêtre de reprise reste
  await ev("(() => { const g = JSON.parse(localStorage.getItem('rbt-live')), o = {}; for (const k of ['a', 'b', 'c']) o[k] = { ...g, id: k, result: { winner: 1, pts: g.pts, turn: g.turn, conceded: true } }; localStorage.setItem('rbt-games', JSON.stringify(o)); })()");
  const c4 = await ev(COUPS), garde = async (nom, fn, js) => {
    await ev(`window.__tue = fn => /${fn}/.test(fn)`); await ev(js); await waitFor("!!$('mortMenu')"); await ev("window.__tue = null"); await pg.waitForTimeout(2500);
    const r = await ev("[!!$('mortGo'), !$('modal').hidden, !!$('lotTxt') || !!$('pzTxt'), $('aiLine').hidden ? '' : $('aiLine').textContent]"); ok(`${N} : plantage pendant ${nom} : arrêté, « Reprendre la partie » reste (${r.join(" ")})`, r[0] && r[1] && !r[2] && !/Rejeu impossible|Could not replay/.test(r[3]));
    if (r[0]) await pg.click("#mortGo"); else await ev("resumeGame(JSON.parse(localStorage.getItem('rbt-live')))"); await P.idle(); await pg.waitForTimeout(600); ok(`${N} : ${nom} : la partie reprend au même point`, await ev(COUPS) === c4 && await ev("$('modal').hidden && !working"));
  };
  await ev("showMenu('bilan')"); await waitFor("!!$('coutGo')"); await garde("« Ce qui te coûte »", "replay_(turn|judge|ia)", "$('coutGo').click()");
  await garde("la recherche d'exercices", "replay_hint", "pzScan(JSON.parse(localStorage.getItem('rbt-games')).a); 0");
  await garde("les statistiques", "replay_load", "statsRejeu(JSON.parse(localStorage.getItem('rbt-games')).b); 0");
  // tutoriel, bac à sable, replay : message, puis une nouvelle partie
  await ev("tutoStart()"); await P.idle(); await ev(`pyExec(${PANNE}).catch(() => {}); 0`); await waitFor("!!$('mortEncore')");
  const tt = await texte(P); await pg.click("#mortEncore"); await P.idle(); ok(`${N} : tutoriel : c'est dit et il recommence (${tt})`, await ev("!!(TUTO && TUTO.meta === META)"));
  await ev("(async () => { const d = bacDecks()[0][1]; await bacStart({ v: 1, first: 0, seed: 3, ai: [null, 1], decks: [d, d], p: [{}, {}] }, null); })()"); await P.idle();
  ok(`${N} : bac à sable ouvert`, await ev("bacOn()"));
  await ev(`pyExec(${PANNE}).catch(() => {}); 0`); await waitFor("!!$('mortEncore')"); await pg.click("#mortEncore"); await P.idle(); ok(`${N} : bac à sable : recommencé à la même position`, await ev("bacOn() && V.st.t >= 1"));
  await ev("(async () => { const g = JSON.parse(localStorage.getItem('rbt-live')); await startReplay(g); })()"); await waitFor("!!(RP && RP.f)");
  await ev(`pyExec(${PANNE}).catch(() => {}); 0`); await waitFor("!RP && !$('menu').hidden"); ok(`${N} : replay : la table en sort (${(await ev("$('aiLine').textContent")).slice(0, 60)})`, await ev("!document.body.classList.contains('replay')"));
  await P.nouvelle(24, 1); await P.jouer(1); ok(`${N} : ensuite, une nouvelle partie se joue`, await ev("REC.match.seed === 24 && REC.moves.length > 1"));
  // duel : message seulement (duel simulé, sans deuxième joueur)
  await ev(`DU = duelNew("guest", "ABCDEF", "bo1", ["A", "B"], null); pyExec(${PANNE}).catch(() => {}); 0`); await waitFor("!!$('mortOk')");
  ok(`${N} : duel : message, sans reprise (${await texte(P)})`, await ev("!$('mortGo') && !$('mortEncore')"));
  await ctx.close();
});

// ---------- 2. réseaux de l'IA qui traînent ou manquent
await etape("réseaux", async () => {
  vus = []; const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: "block" }), P = await onglet(ctx), { ev, waitFor, pg } = P;
  await P.lance(32, 10); await waitFor("!!(REC && REC.match.seed === 32 && V && V.ask)");
  await ev("answer([])"); await P.idle(); await P.jouer(1); for (let i = 0; i < 12 && !(await ev("!!V.dec && V.dec.options.length > 1")); i++) await P.jouer(1);
  await ev(`pyExec(${PANNE}).catch(() => {}); 0`); await waitFor("!!$('mortGo')"); await pg.click("#mortGo"); await P.idle();
  await ev("$('bHint').click()"); await waitFor("document.querySelectorAll('#hpop .hintrow').length > 0"); ok(`niveau 10 après un plantage : la partie et Conseil reprennent, le réseau n'est pas redemandé (${vus.length} demande)`, vus.length === 1 && await ev("REC.level === 10 && !!V.dec"));
  await ctx.close();
  // Conseil demandé trop tôt au niveau 1 : le coup joué ensuite n'attend pas derrière lui
  reseaux = "retenus"; retenus = []; const c1 = await b.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: "block" }), H = await onglet(c1);
  await H.nouvelle(35, 1); for (let i = 0; i < 12 && !(await H.ev("!!V.dec && V.dec.options.length > 1")); i++) await H.jouer(1);
  await H.ev("$('bHint').click()"); await H.waitFor("/Téléchargement de l'IA/.test($('aiLine').textContent) && !$('aiLine').hidden"); await H.pg.waitForTimeout(5600);
  ok("Conseil demandé trop tôt : l'attente reste affichée", await H.ev("!$('aiLine').hidden && /Téléchargement de l'IA/.test($('aiLine').textContent)"));
  const t0 = Date.now(); await Promise.race([H.jouer(1), H.pg.waitForTimeout(20000)]); const ms = Date.now() - t0;
  ok(`Conseil en attente au niveau 1 : le coup se joue tout de suite (${ms} ms)`, ms < 15000); reseaux = "ok"; for (const f of retenus) f();
  await H.idle(); for (let i = 0; i < 12 && !(await H.ev("!!V.dec && V.dec.options.length > 1")); i++) await H.jouer(1);
  await H.ev("$('hpop').hidden = true; $('bHint').click()"); await H.waitFor("document.querySelectorAll('#hpop .hintrow').length > 0"); ok("réseau arrivé : Conseil répond", true); await c1.close();
  reseaux = "panne"; vus = [];
  const c2 = await b.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: "block" }), Q = await onglet(c2);
  await Q.nouvelle(33, 6); await Q.jouer(1); for (let i = 0; i < 12 && !(await Q.ev("!!V.dec && V.dec.options.length > 1")); i++) await Q.jouer(1);
  await Q.ev("$('bHint').click()"); await Q.waitFor("$('hpop').hidden && /Conseil impossible/.test($('aiLine').textContent)");
  ok(`réseau coupé : Conseil le dit (${await Q.ev("$('aiLine').textContent")})`, await Q.ev("/n'a pas pu se télécharger/.test($('aiLine').textContent)"));
  await Q.jouer(1); ok("réseau coupé : la partie de niveau 6 continue", await Q.ev("!!V && !working"));
  await c2.close(); reseaux = "ok";
  // partie de niveau 10 à reprendre sans réseau : la vraie raison et « Réessayer », jamais « Rejouer cette manche » ; seule, puis en tournoi
  for (const tour of [false, true]) {
    const c3 = await b.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: "block" }), R = await onglet(c3), n = tour ? "tournoi" : "partie seule";
    if (tour) {
      await R.ev("tourStart('akali-g2', '10', 3)"); await R.waitFor("!!document.querySelector('[data-pbf]')"); await R.pg.click("[data-pbf]"); await R.pg.click("#pNext"); await R.waitFor("!!$('bLaunch')");
      if (await R.ev("!!document.querySelector('[data-pf]')")) await R.pg.click('[data-pf="0"]'); await R.pg.click("#bLaunch"); await R.waitFor("!!(REC && REC.match && REC.match.tour && V && !working && V.ask)"); await R.ev("answer([])"); await R.idle();
    } else await R.nouvelle(36, 10);
    await R.jouer(1); await R.ev("recSave(true)"); await R.pg.waitForTimeout(500); const avant = await R.ev(COUPS), score = await R.ev("JSON.stringify(MATCH.st)");
    reseaux = "panne"; await R.pg.reload(); await R.pret();
    const reprend = async () => { if (tour) { await R.ev("tourOpen()"); await R.pg.click("#tGo"); } else { await R.waitFor("!!document.querySelector('#dLast [data-rs]')"); await R.pg.click("#dLast [data-rs]"); } };
    await reprend(); await R.waitFor("!!$('rsWhy')", 90000); const pq = await R.ev("$('rsWhy').textContent");
    ok(`${n} de niveau 10 sans réseau : la vraie raison, « Réessayer », pas « Rejouer cette manche » (${pq})`, /n'a pas pu se télécharger/.test(pq) && await R.ev("!!$('rsRetry') && !$('rsAgain')")); await R.pg.screenshot({ path: `${OUT}/moteur-reprise-sans-reseau-${tour ? "tournoi" : "seule"}.png` });
    if (!(await R.ev("!!$('rsRetry')"))) { await c3.close(); reseaux = "ok"; continue; }
    await R.pg.click("#rsRetry"); await R.waitFor("!!$('rsRetry') && !working"); ok(`${n} : « Réessayer » sans réseau redonne la même fenêtre`, await R.ev("!!$('rsWhy')"));
    reseaux = "ok"; await R.pg.click("#rsRetry"); await R.idle(); ok(`${n} : réseau revenu, « Réessayer » reprend la partie au même point`, await R.ev(COUPS) === avant && await R.ev("JSON.stringify(MATCH.st)") === score && await R.ev(`strict() === ${tour}`));
    await R.jouer(1); ok(`${n} : elle continue`, await R.ev("!!V && !working")); await c3.close();
  }
  // en anglais : « Analyser ce coup » sans réseau
  reseaux = "panne"; const c4 = await b.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: "block" }), E = await onglet(c4, URL0 + "?lang=en");
  await E.nouvelle(37, 1); await E.jouer(3); await E.ev("(async () => { await startReplay(JSON.parse(localStorage.getItem('rbt-live'))); })()"); await E.waitFor("!!(RP && RP.f)");
  await E.ev("(async () => { for (const m of RP.r.mine) { await rpGo(m[0]); const o = RP.f.v.dec && RP.f.v.dec.options; if ($('rpAn') && o && o.length > 1) return; } })()"); await E.pg.click("#rpAn"); await E.waitFor("/fail|impossible/i.test($('aiLine').textContent)");
  const an = await E.ev("$('aiLine').textContent"); ok(`anglais : analyse sans réseau, message traduit (${an})`, /^Analysis failed: This AI couldn't be downloaded/.test(an)); await c4.close(); reseaux = "ok";
});

ok(`aucune erreur JavaScript (${errs.slice(0, 3).join(" ; ")})`, !errs.length);
await b.close(); srv.close();
console.log(fails ? `ÉCHEC : ${fails} contrôle(s)` : "verif_moteur : tous les contrôles OK");
process.exit(fails ? 1 : 0);
