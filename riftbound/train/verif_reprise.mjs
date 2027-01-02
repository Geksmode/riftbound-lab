import { existsSync } from "node:fs";
// Robot de la reprise (2026-12-21) : dans la vraie table, une partie contre l'IA continuée après un onglet tué (sans pagehide),
// « Reprendre » et « Conseil » ensuite, suite dans le même enregistrement ; partie d'avant gardée quand on en lance une autre ;
// bouton Précédent du navigateur ; « Jouer d'ici » depuis un replay et retour au replay, hors Bilan, partie d'origine intacte ;
// match BO3 repris entre deux manches et en pleine manche 2 ; rejeu qui s'écarte : c'est dit et rien n'est repris.
// Ordinateur (1400x900, clics) et téléphone (393x851, toucher simulé).
// Usage : (cd build && python3 -m http.server 8822 &) ; node verif_reprise.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8822", URL0 = `http://localhost:${PORT}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
async function run(w, h, mob) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob });
  let pg; const errs = [];
  const open = async () => { pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e))); await pg.goto(URL0); await ready(); };
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(60); } throw new Error("attente : " + s); };
  const ready = () => waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()");
  const tap = async sel => { if (sel === "#rpFrom" && await ev("!!(RP && RP.fold)")) await ev("$('rpFold').click()");   // téléphone : replay replié d'office
    const l = pg.locator(sel).first(); await l.scrollIntoViewIfNeeded(); return mob ? l.tap() : l.click(); };
  const idle = () => waitFor("!!(V && !working)");
  // onglet tué : le stockage est figé à cet instant (rien de ce que la page écrirait en se fermant), puis la page est rouverte
  const kill = async () => {
    const s = await ev("JSON.stringify({ ...localStorage })"); await pg.close();
    const p2 = await ctx.newPage(); await p2.goto(URL0.replace("train.html", "img/index.json"));
    await p2.evaluate(x => { localStorage.clear(); for (const [k, v] of Object.entries(JSON.parse(x))) localStorage.setItem(k, v); }, s); await p2.close();
    await open();
  };
  const jouer = async n => {   // n décisions, comme un joueur (choose et answer de la page : elles enregistrent)
    for (let a = 0; a < n;) {
      await idle();
      if (await ev("V.winner !== null && V.winner !== undefined")) return;
      a += await ev(`(async()=>{ if (V.ask) { await answer(V.ask.kind === "mulligan" ? [0] : 0); return 0; }
        const o = V.dec.options, e = o.find(x => x.k === "end" || x.k === "pass"), p = o.find(x => x.k === "play"); await choose((p || e || o[0]).i); return 1; })()`);
    }
    await idle();
  };
  const nouvelle = async (seed, bo) => {
    await ev("showMenu('main')"); await tap("#menu [data-m=new]"); await waitFor("!!document.getElementById('bStart')");
    await tap(bo ? "#sBo3" : "#sBo1");
    await ev(`document.querySelector('.vopt').open = true; $('sSeed').value = '${seed}'; $('sFirst').value = '${bo ? "" : "0"}'; $('sLvl').value = '1'`);
    await tap("#bStart");
    if (bo) await prep(); else await waitFor(`!!(REC && !working && V && REC.match.seed === ${seed} && !REC.moves.length)`);
  };
  const prep = async () => {
    await waitFor("!!document.querySelector('[data-pbf]')"); await tap("[data-pbf]"); await tap("#pNext"); await waitFor("!!$('bLaunch')");
    if (await ev("!!document.querySelector('[data-pf]')")) await tap('[data-pf="0"]');
    await tap("#bLaunch"); await waitFor("!!(REC && REC.match && V && !working && !REC.moves.length)");
  };
  const vue = "JSON.stringify([V.st, V.dec, V.ask, V.undo, LOG, LOGSTACK, META])";
  await open();

  // ---------- onglet tué en pleine partie
  await nouvelle(21); await jouer(5);
  await ev("(async()=>{ $('bUndo').click(); while (working) await sleep(20); })()"); await jouer(3);
  const id1 = await ev("REC.id"), v1 = await ev(vue), n1 = await ev("REC.moves.length"), und = await ev("REC.moves.some(m => m[0] === 'undo')");
  await kill();
  await waitFor("!!document.querySelector('#dLast [data-rs]')");
  const carte = await ev("$('dLast').textContent");
  ok(`${w} px : après un onglet tué, l'accueil propose « Partie interrompue … Continuer » (${carte.slice(0, 60)})`, /Partie interrompue/.test(carte) && /Continuer/.test(carte));
  await pg.screenshot({ path: `${OUT}/reprise-accueil-${w}.png` });
  await tap("#dLast [data-rs]"); await waitFor("!!(REC && V && !working)");
  ok(`${w} px : même partie au même point (${n1} coups dont un repris) : plateau, coups possibles, journal`, und && await ev("REC.id") === id1 && await ev(vue) === v1);
  await pg.waitForTimeout(300); await pg.screenshot({ path: `${OUT}/reprise-table-${w}.png` });
  const t0 = await ev("[V.undo, LOG.length]");
  await tap("#bUndo"); await waitFor("REC.moves.at(-1)[0] === 'undo' && !working");
  ok(`${w} px : « Reprendre » après la reprise annule le dernier coup`, await ev(`V.undo === ${t0[0] - 1} && LOG.length < ${t0[1]} && !!V.dec`));
  for (let i = 0; i < 12 && !(await ev("!!V.dec && V.dec.options.length > 1")); i++) await jouer(1);
  await tap("#bHint"); await waitFor("document.querySelectorAll('#hpop .hintrow').length > 0");
  ok(`${w} px : « Conseil » répond après la reprise`, /meilleur/.test(await ev("$('hpop').textContent")));
  await tap("#hpop .hintrow.best"); await idle(); await ev("recSave(true)"); await pg.waitForTimeout(300);
  const g1 = await ev(`(gs => [gs.length, gs[0].id, gs[0].moves.length])(Object.values(localGames()))`);
  ok(`${w} px : la suite est dans le même enregistrement (${n1} → ${g1[2]} coups)`, g1[0] === 1 && g1[1] === id1 && g1[2] > n1);

  // ---------- bouton Précédent du navigateur
  await ev("window.__ici = 1"); await pg.goBack().catch(() => {}); await pg.waitForTimeout(300);
  ok(`${w} px : Précédent pendant une partie ramène au menu, sans quitter la page`, await ev("window.__ici === 1 && !$('menu').hidden && !!document.querySelector('#dLast [data-m=resume]')"));
  await tap("#dLast [data-m=resume]"); ok(`${w} px : la partie est toujours sur la table`, await ev(`$('menu').hidden && REC.id === '${id1}' && !!V`));

  // ---------- une autre partie : la première reste à continuer
  await nouvelle(22);
  ok(`${w} px : lancer une autre partie dit que la première est gardée`, await ev("!$('aiLine').hidden && /continuer ta partie d'avant/.test($('aiLine').textContent)"));
  await jouer(1); await ev("recSave(true)"); await pg.waitForTimeout(300);
  await ev("showMenu('games')"); await waitFor("!!document.querySelector('[data-rp]')");
  ok(`${w} px : « Mes parties » : ▶ Continuer sur les deux parties`, await ev("document.querySelectorAll('#menu [data-rs]').length") === 2);
  await pg.screenshot({ path: `${OUT}/reprise-parties-${w}.png` });

  // ---------- « Jouer d'ici »
  const orig = await ev(`JSON.stringify(localGames()['${id1}'])`), live = await ev("REC.id");
  await tap(`[data-rp="${id1}"]`); await waitFor("!!(RP && RP.shown === RP.k && $('rpFrom'))");
  const k = await ev("(async()=>{ for (const [j, l] of RP.r.mine.slice(2)) if (/^Tu joues/.test(l)) { await rpGo(j); if (RP.f.v.dec && RP.f.v.dec.options.length > 1) return j; } })()   /* un vrai choix : « Passer » seul est joué tout seul (rbt-autopass) */");
  const img = await ev("JSON.stringify([RP.f.v.st, RP.f.v.dec])");
  await pg.screenshot({ path: `${OUT}/reprise-replay-${w}.png` });
  await tap("#rpFrom"); await waitFor("!!(REC && REC.ex && V && !working && !RP)");
  ok(`${w} px : « Jouer d'ici » (étape ${k + 1}) : même position, à toi de décider, dit hors Bilan`, await ev("JSON.stringify([V.st, V.dec])") === img && await ev("/hors Bilan/.test($('aiLine').textContent)"));
  ok(`${w} px : main de l'IA toujours cachée`, await ev("V.st.p[1].hand.every(c => c[1] === '?')"));
  await pg.waitForTimeout(200); await pg.screenshot({ path: `${OUT}/reprise-exercice-${w}.png` });
  await jouer(2); await ev("recSave(true)"); await pg.waitForTimeout(300);
  const idx = await ev("REC.id");
  ok(`${w} px : la partie d'origine n'a pas changé, l'exercice est à part`, await ev(`JSON.stringify(localGames()['${id1}'])`) === orig && await ev(`!!localGames()['${idx}'].ex`) && idx !== id1 && idx !== live);
  const chip = await ev("(r => r.width > 0 && r.left >= 0 && r.right <= innerWidth && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === $('gex'))($('gex').getBoundingClientRect())");
  await tap("#gex"); await waitFor(`!!(RP && RP.shown === ${k})`);
  ok(`${w} px : ↩ Replay ramène au replay à la même étape`, chip && await ev(`RP.g.id === '${id1}' && RP.k === ${k}`));
  const kn = await ev("[...Array(RP.r.n).keys()].find(i => i > 0 && !RP.r.mine.some(x => x[0] === i) && RP.r.mine.some(x => x[0] > i))"), kd = await ev(`RP.r.mine.find(x => x[0] > ${kn})[0]`);
  await ev(`rpGo(${kn})`); await waitFor(`RP.shown === ${kn}`); await tap("#rpFrom");
  await waitFor(`!!(REC && REC.ex && REC.id !== '${idx}' && V && !working && !RP)`);   // le nouvel exercice : en quittant le replay, la table réaffiche l'ancien quelques ms
  ok(`${w} px : étape ${kn + 1} sans décision : reprise à la suivante (étape ${kd + 1}), et c'est dit`, await ev(`!!(V.dec || V.ask) && $('aiLine').textContent.includes('étape ${kd + 1}')`));
  await tap("#gex"); await waitFor("!!RP");
  await tap("#rpQuit"); await waitFor("!RP");
  // Bilan : l'exercice fini n'y entre pas (résultats posés à la main dans l'enregistrement, seul le compte est vérifié)
  await ev(`(()=>{ const a = localGames(); for (const i of ['${id1}', '${idx}']) a[i].result = { winner: 0, pts: [8, 3], turn: 9 }; store.set(LOCAL_GAMES, JSON.stringify(a)); BILALL = true; showMenu('bilan'); })()`);
  await waitFor("!!document.querySelector('#bilTot .bilrow')");
  ok(`${w} px : le Bilan ne compte pas l'exercice`, await ev("document.querySelector('#bilTot .bilrow').dataset.w") === "1");

  // ---------- BO3 : entre deux manches, puis en pleine manche 2
  await ev("store.set('rbt-mine', 'leblanc-iq5'); store.set('rbt-opp', 'akali-g2')");
  await nouvelle(12, true);
  for (let i = 0; i < 400 && !(await ev("V.winner !== null && V.winner !== undefined")); i++) await ev(`(async()=>{ if (V.ask) return answer(V.ask.kind === "mulligan" ? [] : 0); const o = V.dec.options; return choose((o.find(x => x.k === "end" || x.k === "pass") || o[0]).i); })()`).then(idle);
  await waitFor("!!(MATCH.cur && MATCH.cur.done)");
  const wins = await ev("MATCH.st.wins.join('-')"), bf1 = await ev("META.bf[0]");
  await kill(); await waitFor("!!document.querySelector('#dLast [data-rm]')");
  ok(`${w} px : BO3 arrêté entre deux manches : proposé à l'accueil avec le score ${wins}`, /Match interrompu/.test(await ev("$('dLast').textContent")) && (await ev("$('dLast').textContent")).includes(wins.replace("-", " – ")));
  await tap("#dLast [data-rm]"); await waitFor("!!$('sbKeep')");
  const [so, si] = await ev("[document.querySelector('[data-sbp=out]').dataset.n, document.querySelector('[data-sbp=inn]').dataset.n]");
  await tap(`[data-sbp="out"][data-n="${so}"]`); await tap(`[data-sbp="inn"][data-n="${si}"]`); await tap("#sbOk"); await waitFor("!!document.querySelector('[data-pbf]')");
  const deck2 = await ev("MATCH.mine");
  await kill(); await waitFor("!!document.querySelector('#dLast [data-rm]')"); await tap("#dLast [data-rm]"); await waitFor("!!document.querySelector('[data-pbf]')");
  ok(`${w} px : le sideboard fait avant le rechargement est gardé, le battlefield gagné reste retiré`, await ev("MATCH.mine") === deck2 && deck2.length > 10 && !(await ev("[...document.querySelectorAll('[data-pbf]')].map(x => x.dataset.pbf)")).includes(bf1));
  await prep(); await jouer(3);
  const v2 = await ev(vue), id2 = await ev("REC.id"), c2 = await ev("$('gmatch').textContent");
  await kill(); await waitFor("!!document.querySelector('#dLast [data-rs]')"); await tap("#dLast [data-rs]"); await waitFor("!!(REC && V && !working)");
  ok(`${w} px : manche 2 reprise au même point, même score (« ${c2} »), deck après sideboard`, await ev(vue) === v2 && await ev("REC.id") === id2 && await ev("$('gmatch').textContent") === c2 && /Manche 2/.test(c2) && await ev("REC.mine") === deck2 && await ev("MATCH.st.wins.join('-')") === wins);

  // ---------- rejeu qui s'écarte
  await ev("recSave(true)"); await pg.waitForTimeout(300);
  await ev(`(()=>{ const a = localGames(), m = a['${id2}'].moves.find(x => x[0] === 'act'); m[2] = 'Un coup de l\\'ancien moteur'; a['${id2}'].moves.push(['hint', 5]); store.set(LOCAL_GAMES, JSON.stringify(a)); })()`);
  const s = await ev(`localStorage.getItem(LOCAL_GAMES)`); await kill(); await ev(`(async()=>{ store.set(LOCAL_GAMES, ${JSON.stringify(s)}); await dashGames(); })()`);
  await tap("#dLast [data-rs]"); await waitFor("!!$('rsWhy')");
  ok(`${w} px : rejeu qui s'écarte : c'est dit, « Revoir » proposé, rien de repris (« ${(await ev("$('rsWhy').textContent")).slice(0, 70)} »)`, await ev("/s'écarte/.test($('rsWhy').textContent) && !!$('rsView') && !REC && !V"));
  await pg.screenshot({ path: `${OUT}/reprise-ecart-${w}.png` });
  ok(`${w} px : aucune erreur JS (${errs.join(" | ")})`, !errs.length);
  await ctx.close();
}
// les deux écrans en même temps (deux navigateurs isolés) : le robot reste court
await Promise.all([[1400, 900, false], [393, 851, true]].map(a => run(...a).catch(e => ok(`parcours ${a[0]} px : ${e.message}`, false))));
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout est OK");
process.exit(fails ? 1 : 0);
