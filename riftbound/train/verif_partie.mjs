import { existsSync } from "node:fs";
import { passeMain } from "./robot_plus.mjs";
// Robot du confort en partie (2026-12-21), ordinateur (1400x900, souris) et téléphone (393x851, toucher simulé) :
// message hors écran sans plateau, récapitulatif « Depuis ton dernier coup » (cartes consultables), « Passer » joué tout seul
// quand c'est le seul coup (et pas quand le réglage est coupé), « Reprendre » qui revient au dernier vrai choix, runes
// identiques réglées sans question (groupées sinon), unité qui ne sait que se déplacer, « Concéder » (BO1 et BO3, Mes
// parties, Bilan, annulation), écran de fin (revoir la partie sans écart, trouver mes erreurs, revanche), titre de question
// sans carte répétée et chaîne vidée à la fin.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_partie.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", URL0 = `http://localhost:${PORT}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };

async function session(w, h, mob) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob });
  await passeMain(ctx);
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(80); } throw new Error("attente : " + s); };
  const idle = () => waitFor("!!(V && !working)");
  const tap = async sel => { const l = pg.locator(sel).first(); if (mob) await l.tap(); else await l.click(); await pg.waitForTimeout(120); };
  const py = code => ev(`pyExec(${JSON.stringify(JSON.stringify(code))})`);
  const ready = () => waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  const newGame = async (seed, mode = "bo1") => {
    await ev("showMenu('main')"); await tap("[data-m=new]"); await waitFor("!!document.getElementById('bStart')");
    await ev(`document.getElementById('sSeed').value='${seed}'; document.getElementById('sFirst').value='0'; document.getElementById('sLvl').value='2'; document.querySelector('[data-mode=${mode}]').click()`);
    await tap("#bStart");
    if (mode === "bo3") {   // préparation de la manche : battlefield, qui commence, lancement
      await waitFor("!!document.getElementById('pRand')"); await tap("#pRand"); await tap("#pNext"); await waitFor("!!document.getElementById('bLaunch')");
      if (await ev("!!document.querySelector('[data-pf]')")) await tap("[data-pf='0']");
      await tap("#bLaunch");
    }
    await idle();
  };
  // joue « Terminer le tour » / réponses 0 jusqu'à ce que `until` soit vrai (les « Passer » seuls ne sont jamais touchés ici)
  const drive = async (until, max = 60) => {
    for (let i = 0; i < max; i++) {
      await idle();
      if (await ev(until)) return true;
      if (await ev("V.winner !== null")) return false;
      if (await ev("!!document.getElementById('bKeep')")) { await tap("#bKeep"); continue; }
      if (await ev("!!document.getElementById('bSeenOk')")) { await tap("#bSeenOk"); continue; }
      if (await ev("!!V.ask")) { await ev("answer(V.ask.kind === 'mulligan' ? [] : 0)"); continue; }
      await ev("(()=>{ const o = V.dec.options.find(x => x.k === 'end') || V.dec.options.find(x => x.k === 'pass') || V.dec.options[0]; choose(o.i); })()");
    }
    return false;
  };
  await pg.goto(URL0); await ready();
  return { pg, ctx, ev, waitFor, idle, tap, py, ready, newGame, drive, errs };
}
const passOnly = "!!(V && V.dec && !V.ask && V.dec.options.length === 1 && V.dec.options[0].k === 'pass')";
const autos = "REC.moves.filter(m => m[4] === 'auto').length";

for (const [w, h, mob] of [[1400, 900, false], [393, 851, true]]) {
  const T = `${w}x${h} :`;
  const S = await session(w, h, mob);
  const { pg, ev, waitFor, idle, tap, py, newGame, drive } = S;

  // ---------- message visible quand il n'y a pas de plateau
  await pg.goto(URL0 + "#deck=1abc"); await S.ready().catch(() => {});
  await waitFor("!$('aiLine').hidden");
  const tr = await ev("(()=>{ const r = $('aiLine').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()");
  ok(`${T} message sans plateau visible à l'écran (haut ${Math.round(tr[1])}, bas ${Math.round(tr[3])})`, tr[0] >= 0 && tr[1] >= 0 && tr[2] <= w && tr[3] <= h);
  await pg.goto(URL0); await S.ready();

  // ---------- passage tout seul, récapitulatif, Reprendre
  await newGame(4);
  ok(`${T} réglage « Passer tout seul » coché par défaut`, await ev("SET.autopass === true"));
  const got = await drive(`${autos} > 0 && !!V.dec && !(${passOnly})`);
  ok(`${T} « Passer » seul possible : joué tout seul (${await ev(autos)} fois), jamais laissé à toucher`, got && !(await ev(passOnly)));
  const rc = await ev("RECAP.map(r => r.k)");
  ok(`${T} récapitulatif : le passage et les coups de l'IA y sont (${rc.join(",")})`, rc.includes("auto") && rc.includes("ai"));
  if (mob) {
    ok(`${T} récapitulatif replié : bouton « IA : … » dans la barre du haut, plateau libre`, await ev("!$('recapChip').hidden && $('recapPop').hidden && $('recapChip').getBoundingClientRect().bottom <= 46"));
    await tap("#recapChip");
    ok(`${T} un toucher le déplie (${await ev("$('recapPop').querySelectorAll('li').length")} lignes)`, await ev("!$('recapPop').hidden && $('recapPop').querySelectorAll('li').length >= 2"));
  } else {
    ok(`${T} récapitulatif dans la colonne de la chaîne vide`, await ev("!!$('stack').querySelector('.rclist li.ai') && !(V.st.chain||[]).length"));
  }
  const nm = await ev("(()=>{ const x = [...document.querySelectorAll('.rcn')].pop(); return x ? [x.dataset.card, !!CARDS[x.dataset.card]] : null; })()");
  ok(`${T} carte nommée consultable dans le récapitulatif (${nm && nm[0]})`, !!nm && nm[1]);
  if (nm) { await ev("(()=>{ const x = [...document.querySelectorAll('.rcn')].pop(); x.scrollIntoView({ block: 'nearest' }); })()"); await tap(".rcn >> nth=-1"); ok(`${T} la toucher l'ouvre en grand`, await ev("!$('zoom').hidden")); await ev("$('zoom').hidden = true"); }
  await pg.screenshot({ path: `${OUT}/partie-recap-${w}.png` });
  if (mob) { await tap("#mTurn"); ok(`${T} toucher ailleurs le replie`, await ev("$('recapPop').hidden")); }
  const before = await ev("REC.moves.length");
  await tap("#bUndo"); await idle(); await pg.waitForTimeout(1800); await idle();
  ok(`${T} « Reprendre » revient à un vrai choix, sans repasser aussitôt`, !(await ev(passOnly)) && await ev(`!!V.dec && REC.moves.slice(${before}).every(m => m[0] === 'undo') && REC.moves.length > ${before}`));

  // ---------- réglage coupé : « Passer » reste à toucher
  await tap("#bSon"); await tap("#setPass"); await ev("sonPop(false)");
  ok(`${T} réglage coupé depuis le menu ♪ et gardé`, await ev("SET.autopass === false && localStorage.getItem('rbt-autopass') === '0'"));
  await newGame(4);
  const stop = await drive(passOnly);
  ok(`${T} réglage coupé : le bouton « Passer » attend (${await ev("$('bMain').textContent")})`, stop && await ev(`!$('bMain').disabled && ${autos} === 0`));
  await ev("SET.autopass = true; store.set('rbt-autopass', '1')");
  ok(`${T} jamais tout seul en replay, duel, tutoriel ou bac à sable`, await ev("(()=>{ const v = V, r = []; DU = {}; r.push(autoStep(v)); DU = null; RP = {}; r.push(autoStep(v)); RP = null; TUTO = { meta: META }; r.push(autoStep(v)); TUTO = null; BAC = { meta: META }; r.push(autoStep(v)); BAC = null; r.push(autoStep(v)); return r.join() === ',,,,pass'; })()"));

  // ---------- la partie avec passages et reprise se rejoue sans écart ; concéder ; écran de fin
  await ev("choose(V.dec.options[0].i)"); await idle();
  await drive(`!!V.dec && V.dec.kind === 'main' && V.st.t >= 3`);
  await tap("#bMenu"); await tap("[data-m=concede]");
  ok(`${T} « Concéder » demande une confirmation`, await ev("!!document.getElementById('cYes') && V.winner === null"));
  const pts = await ev("JSON.stringify(V.st.pts)");
  await tap("#cYes"); await waitFor("V.conceded === true");
  await pg.waitForTimeout(400);
  ok(`${T} défaite enregistrée avec les points réels et « conceded »`, await ev(`(()=>{ const g = localGames()[REC.id]; return g.result.conceded && g.result.winner === 1 && JSON.stringify(g.result.pts) === ${JSON.stringify(pts)}; })()`));
  ok(`${T} écran de fin : revanche, revoir, trouver mes erreurs, chaîne vide`, await ev("!!(document.getElementById('bRematch') && document.getElementById('bReview') && document.getElementById('bMistakes') && document.getElementById('bSame') && document.getElementById('bAgain')) && !$('stack').querySelector('.sitem')"));
  ok(`${T} écran de fin entier à l'écran`, await ev("(()=>{ const r = $('fbar').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()"));
  await pg.screenshot({ path: `${OUT}/partie-fin-${w}.png` });
  await tap("#bMenu"); await tap("#rail [data-rail=games]"); await waitFor("!!$('gamesBox').querySelector('.gbox, .mcard .t')");
  await waitFor("/Concédée/.test($('gamesBox').textContent)", 5000).catch(() => {});
  ok(`${T} « Mes parties » la montre « Concédée »`, await ev("/Concédée/.test($('gamesBox').textContent)"));
  await ev("BILALL = true; showMenu('bilan')"); await waitFor("!!document.querySelector('#bilTot .bilrow')");
  ok(`${T} le Bilan la compte comme une défaite`, await ev("+document.querySelector('#bilTot .bilrow').dataset.l >= 1"));
  await ev("hideMenu()");
  await tap("#bUndo"); await idle();
  ok(`${T} « Reprendre » annule la concession : partie en cours, résultat effacé`, await ev("V.winner === null && !!V.dec && REC.result === null"));
  await tap("#bMenu"); await tap("[data-m=concede]"); await tap("#cYes"); await waitFor("V.conceded === true");
  await tap("#bReview"); await waitFor("!!(RP && RP.shown === RP.k)");
  const warn = await ev("RP.warn.join(' / ')");
  ok(`${T} « Revoir la partie » : le rejeu suit passages et reprises sans écart (${warn || "aucun avertissement"})`, warn === "");
  await ev("rpGo(RP.r.n - 1)"); await waitFor("RP.shown === RP.r.n - 1");
  ok(`${T} fin du replay : « Partie concédée »`, await ev("/Partie concédée/.test($('rpbar').textContent)"));
  await tap("#rpQuit"); await idle();
  // « Arrêter » n'existe que pendant la recherche, parfois très courte : il est touché dès qu'il apparaît
  await ev("(() => { window.__arret = 0; new MutationObserver((m, o) => { const b = $('pzStop'); if (b) { o.disconnect(); window.__arret = 1; b.click(); } }).observe($('modal'), { childList: true, subtree: true }); })()");
  await tap("#bMistakes"); await waitFor("window.__arret === 1");
  ok(`${T} « Trouver mes erreurs » lance la recherche d'exercices sur cette partie`, await ev("MENUV === 'puz' && !$('menu').hidden"));
  await waitFor("!working && $('modal').hidden"); await ev("hideMenu()");
  const old = await ev("({ id: REC.id, seed: REC.seed, mine: REC.mine, opp: REC.opp, level: REC.level })");
  await tap("#bRematch"); await waitFor(`!!(V && !working && REC && REC.id !== ${JSON.stringify(old.id)})`);
  ok(`${T} « Revanche » : un toucher, mêmes decks et niveau, nouvelle donne`, await ev(`REC.mine === ${JSON.stringify(old.mine)} && REC.opp === ${JSON.stringify(old.opp)} && REC.level === ${old.level} && REC.seed !== ${old.seed} && V.winner === null`));

  // ---------- BO3 : concéder perd la manche, le match continue
  await newGame(7, "bo3"); await drive("!!V.dec", 6);
  await tap("#bMenu"); await tap("[data-m=concede]"); await tap("#cYes");
  await waitFor("V.conceded === true && !!document.getElementById('bNextGame')");
  ok(`${T} BO3 : manche perdue (${await ev("MATCH.st.wins.join('-')")}), « Manche suivante » proposée`, await ev("MATCH.st.wins.join() === '0,1' && !MATCH.st.over && !!document.getElementById('bReview')"));
  await tap("#bReview"); await waitFor("!!(RP && RP.shown === RP.k)"); await tap("#rpQuit"); await idle();
  ok(`${T} BO3 : après le replay, « Manche suivante » est toujours là`, await ev("!!document.getElementById('bNextGame') && MATCH.st.wins.join() === '0,1'"));
  await tap("#bUndo"); await idle();
  ok(`${T} BO3 : annuler la concession rend le score du match`, await ev("MATCH.st.wins.join() === '0,0' && V.winner === null"));

  // ---------- déplacer : une unité qui ne sait que se déplacer allume ses destinations au premier toucher
  await newGame(4); await drive("!!V.dec && V.dec.kind === 'main'");
  await py([["hand_clear", "me"], { as: "U", op: ["board", "me", "Stalwart Poro", "base", true] }, ["d_none"]]);
  await ev("(async()=>{ await pump(J(T.step())) })()"); await idle();
  const u = String(await ev("pyGet('U')"));
  await tap(`#board .zbase [data-uid="${u}"]`);
  ok(`${T} un toucher : déplacement préparé, destinations allumées, pas de menu`, await ev("!!mode && mode.type === 'move' && $('pop').hidden && !!document.querySelector('#board .drop-ok')"));
  // téléphone : la carte se lit d'un appui long (verif_doigt), et la destination touchée envoie la seule unité possible
  if (await ev("!!document.getElementById('fRead')")) { await tap("#fRead"); ok(`${T} « Lire la carte » reste possible`, await ev("!$('zoom').hidden && !!mode")); await ev("$('zoom').hidden = true"); }
  await ev("document.querySelector('#board .bf.drop-ok').click()");
  if (await ev("!working && !!document.getElementById('fOk')")) await tap("#fOk"); await idle();
  ok(`${T} déplacement lancé : l'unité est sur un champ de bataille`, await ev(`V.st.bfs.some(b => b.u.some(x => String(x.u) === '${u}'))`));

  // ---------- runes : identiques sans question, différentes groupées
  const pay = async exh => {
    await newGame(4); await drive("!!V.dec && V.dec.kind === 'main'");
    await py([["hand_clear", "me"], ["runes", "me", ["Body", "Body", "Body", "Body"], exh], ["pool_e", "me", 4], { as: "C", op: ["card", "me", "Staunch Survivor", "hand"] }, ["d_none"]]);
    await ev("(async()=>{ await pump(J(T.step())) })()"); await idle();
    const c = String(await ev("pyGet('C')"));
    const n = await ev("REC.moves.length");
    await ev(`choose(uniq(optsFor('${c}')).find(o => o.k === 'play').i)`); await idle();
    return ev(`({ ask: V.ask ? V.ask.kind : null, ans: REC.moves.slice(${n}).filter(m => m[0] === 'ans').length, btn: [...$('fbar').querySelectorAll('.payg button')].map(b => b.textContent), opts: V.ask ? V.ask.options.length : 0 })`);
  };
  const same = await pay([false, false, false, false]);
  ok(`${T} runes toutes identiques : aucune question (${same.ans} réponse(s) donnée(s) toute(s) seule(s))`, same.ask === null && same.ans >= 1);
  const diff = await pay([false, false, true, true]);
  ok(`${T} runes prêtes et épuisées : un bouton par sorte (${JSON.stringify(diff.btn)}, ${diff.opts} runes)`, diff.ask === "pay_rune" && diff.btn.length === 2 && diff.opts > 2);
  await pg.screenshot({ path: `${OUT}/partie-runes-${w}.png` });
  await ev("document.querySelector('#fbar .payg button').click()"); await idle();
  ok(`${T} un toucher sur le bouton répond`, await ev("!(V.ask && V.ask.kind === 'pay_rune' && V.ask.options.length === " + diff.opts + ")"));

  // ---------- titre de question sans carte répétée, chaîne vidée à la fin
  const tt = await ev("(()=>{ const m = mode; mode = { type: 'ask', pick: null, mull: new Set(), a: { kind: 'x', title: 'Akali, Deadly Weapon — Cible', item: 'Akali, Deadly Weapon', options: ['a', 'b'] } }; const h = askHTML(); mode = m; return h.split('Akali, Deadly Weapon').length - 1; })()");
  ok(`${T} question : le nom de la carte n'est écrit qu'une fois`, tt === 1);
  ok(`${T} partie finie : la chaîne ne montre plus de carte « se résout en premier »`, await ev("(()=>{ REC = null; MATCH = null; show({ ...V, winner: 1, conceded: false, dec: null, ask: null, log: [], st: { ...V.st, chain: [{ n: 'Defy', k: 'spell', c: 1, tg: [] }] } }); return !$('stack').querySelector('.sitem'); })()"));
  ok(`${T} aucune erreur JavaScript` + (S.errs.length ? " : " + S.errs.slice(0, 2).join(" / ") : ""), S.errs.length === 0);
  await S.ctx.close();
}
await b.close();
console.log(fails ? `${fails} échec(s)` : "tout est bon");
process.exitCode = fails ? 1 : 0;
