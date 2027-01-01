import { existsSync, readFileSync } from "node:fs";
import { passeMain } from "./robot_plus.mjs";
// Robot du mode Tournoi (2026-12-22) : 3 à 9 BO3 à la suite, sans « Conseil », « Reprendre » limité au dernier coup, adversaires tirés selon la méta,
// guide avant et entre les manches ; temps de réflexion, bilan et historique des tournois (2026-12-29). Ordinateur 1400×900, téléphones 393×851 et 375×667 (toucher simulé), puis anglais.
// Les manches finissent par « Concéder » (vrai bouton) ; une ronde gagnée est obtenue en injectant le résultat.
// Usage : (cd build && python3 -m http.server 8825 &) ; node verif_rondes.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8825";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const okAll = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); }, ok = okAll;

// Deck d'essai : la liste publique de lovestorm (celle du guide), enregistrée comme un deck du joueur.
const RAW = {}; let sec = "";
for (const l of readFileSync(new URL("../decks/raw/akali_lovestorm_manila-showdown_6th.txt", import.meta.url), "utf8").split(/\r?\n/)) {
  const h = /^\[(\w+)\]$/.exec(l), c = /^(\d+) (.+)$/.exec(l);
  if (h) RAW[sec = h[1]] = {}; else if (c && sec) RAW[sec][c[2].trim()] = +c[1];
}
const ESSAI = { id: "essai", name: "deck essai", legend: Object.keys(RAW.legend)[0], champion: Object.keys(RAW.champion)[0], main: RAW.main, sideboard: RAW.sideboard,
  runes: { Fury: RAW.runes["Fury Rune"], Calm: RAW.runes["Calm Rune"] }, battlefields: Object.keys(RAW.battlefields), updated: "2026-12-22T08:00:00.000Z" };

// ---------- guide : chaque échange est possible avec la liste, et 1 pour 1 (403.4)
const G = readFileSync(new URL("../gameplans/guide_akali_chateauroux.md", import.meta.url), "utf8").split(/\n(?=## )/).filter(s => /\*\*Side\*\*/.test(s));
const bad = [];
for (const s of G) {
  const [ins, outs] = /\*\*Side\*\* : (.*)/.exec(s)[1].split(" / ");
  const read = (t, sg, pool) => { let n = 0; for (const m of t.matchAll(new RegExp("\\" + sg + "(\\d) ", "g"))) { const rest = t.slice(m.index + m[0].length), c = Object.keys(pool).find(x => rest.startsWith(x)); if (!c || pool[c] < +m[1]) bad.push(s.slice(3, 20) + " : " + sg + rest.slice(0, 20)); n += +m[1]; } return n; };
  if (read(ins, "+", ESSAI.sideboard) !== read(outs, "-", ESSAI.main)) bad.push(s.slice(3, 20) + " : pas 1 pour 1");
}
ok(`guide : 18 plans de side possibles avec la liste et 1 pour 1 (${G.length})${bad.length ? " ; " + bad.join(" | ") : ""}`, G.length === 18 && !bad.length);

async function run(W, H, touch, lang = "") {
  const tag = `${W}${lang}`, ok = (n, v) => okAll(`[${tag}] ${n}`, v); console.log(`\n=== ${W}×${H} ${touch ? "(téléphone, toucher simulé)" : "(ordinateur, souris)"} ${lang} ===`);
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: touch, hasTouch: touch });
  await passeMain(ctx);
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  // hasard figé : mêmes adversaires et mêmes donnes à chaque passage du robot
  await pg.addInitScript(s => { let x = s; Math.random = () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; }, W + H + lang.length);
  const ev = s => pg.evaluate(s);
  const tap = async s => { await pg.locator(s).first().scrollIntoViewIfNeeded(); return touch ? pg.tap(s) : pg.click(s); };
  const waitFor = async (s, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } await pg.screenshot({ path: `${OUT}/rondes-bloque-${tag}.png` }); throw new Error("attente : " + s); };
  const shot = n => pg.screenshot({ path: `${OUT}/rondes-${n}-${tag}.png` });
  const noH = () => ev("document.documentElement.scrollWidth <= innerWidth + 1 && $('mbox').scrollWidth <= $('mbox').clientWidth + 1");
  const FR = /[àâçéèêîôû«»]|\b(le|la|les|des|une|contre|ronde|manche|tournoi|jouer|perdue|gagnée)\b/i;
  const eng = async where => { if (!lang) return; const t = await ev("[...$('mbox').querySelectorAll('h3,button,.small,.mscore,.tourh,.tourl li span,.tourn span')].filter(x => !x.closest('.pdoc') && !x.closest('[hidden]')).map(x => x.innerText)");
    if (await ev("!!document.querySelector('.tourg, .tourh2')")) t.push(...await ev("[...$('mbox').querySelectorAll('.tourg > span, .toursum span, .tourh2 span, .tourc .t span, .bilsub span')].map(x => x.innerText)"));
    const f = t.filter(x => FR.test(x.replace(/deck essai/g, ""))); ok(`anglais, ${where}${f.length ? " : " + f.join(" | ").slice(0, 200) : ""}`, !f.length); };
  // 2 s avec un seul onglet, mais jusqu'à 27 s entre deux manches quand 12 onglets jouent à la fois (mesuré le 2026-12-31, pareil sur main 0.4.0) : 30 s ne suffisaient pas toujours
  const boot = async () => { await pg.goto(`http://localhost:${PORT}/train.html${lang ? "?lang=" + lang : ""}`, { timeout: 120000 }); await waitFor("(()=>{const x=document.querySelector('#menu .mitem[data-m=new]');return x&&!x.disabled&&!!CAT&&!CHKLATER})()"); };
  const T0 = () => ev("tourGet()");
  const setup = async () => { await ev("menuRender('main')"); await tap("[data-m=new]"); await waitFor("!!document.getElementById('bStart')"); };
  const launch = async g => {   // battlefield, premier joueur, lancement
    await waitFor("!!document.querySelector('[data-pbf], #bLaunch')");
    if (await ev("!!document.querySelector('[data-pbf]')")) { await tap("[data-pbf]"); await tap("#pNext"); }
    await waitFor("!!document.getElementById('bLaunch')"); if (await ev("!!document.querySelector('[data-pf]')")) await tap('[data-pf="0"]');
    await tap("#bLaunch"); await waitFor(`!!V && !working && REC && REC.match.game === ${g} && !!document.getElementById('bKeep')`);
  };
  const think = () => ev("REC.think");
  const concede = async () => { await ev("concedeAsk()"); await waitFor("!!document.getElementById('cYes')"); const t = await ev("$('mbox').innerText"); await tap("#cYes"); await waitFor("MATCH.cur.done && !working && V.conceded"); return t; };

  await boot(); await ev(`(async()=>{ MYDECKS['essai'] = ${JSON.stringify(ESSAI)}; persist('essai'); await checkAsync(toEngine(MYDECKS['essai'])); store.set('rbt-mine','my:essai'); store.set('rbt-nivt','1'); })()`);
  if (!lang && !touch) {
    ok("méta : 45 légendes, 1 177 listes, toutes avec un deck jouable", await ev("META_PARTS.parts.length === 45 && META_PARTS.parts.reduce((a, p) => a + p[1], 0) === 1177 && tourPool().length === 45"));
    ok("tirage au poids de la méta (1 177 valeurs régulières : chaque légende sort autant que ses listes)", await ev("(() => { const n = {}; for (let i = 0; i < 1177; i++) { const d = tourDraw(() => (i + .5) / 1177); n[d.lg] = (n[d.lg] || 0) + 1; } return META_PARTS.parts.every(([l, q]) => n[l] === q); })()"));
  }
  // ---------- écran de départ
  await setup(); await tap("#sTour");
  ok("écran : pas de légende marquée pour l'IA, ni de menu de deck", await ev("!document.querySelector('.vtile.cpu') && getComputedStyle($('sOpp')).display === 'none'"));
  ok("écran : 5 rondes par défaut, donne et options de BO1 cachées, pas de défilement horizontal", await ev("$('sTourNb').textContent === '5' && [...document.querySelectorAll('.notour, .bo1only')].every(x => x.hidden)") && await noH());
  await eng("écran de départ"); await shot("depart");
  for (let i = 0; i < 4; i++) if (!await ev("document.querySelector('[data-trn=\"-1\"]').disabled")) await tap('[data-trn="-1"]');
  ok("3 rondes au minimum", await ev("$('sTourNb').textContent === '3' && document.querySelector('[data-trn=\"-1\"]').disabled"));
  await ev("(() => { const x = $('bStart'); x.click(); x.click(); })()");   // double appui
  await waitFor("!!document.getElementById('tGuide')");
  let t = await T0(); const opp1 = t.r[0].ok, seed1 = t.r[0].seed;
  ok("double appui : un seul adversaire tiré, liste figée", t.r.length === 1 && t.n === 3 && JSON.parse(t.mine).name === "deck essai");
  await eng("préparation");
  ok("préparation : ronde et adversaire", await ev(`document.querySelector('.tourh').textContent.includes(${JSON.stringify(t.r[0].lg)})`) && await noH());
  await shot("preparation");
  await tap("#tGuide"); await waitFor("!!document.querySelector('[data-plan=akali-guide]')"); await eng("guide");
  ok("guide avant la manche 1, lisible sans défilement horizontal", await noH()); await shot("guide");
  await tap("#planBack"); ok("retour à la préparation", await ev("!!document.querySelector('[data-pbf]')"));
  await launch(1);
  // ---------- aides coupées pendant la manche
  ok("mulligan : pas de bouton « Plan contre »", await ev("!document.getElementById('bPlan')"));
  await tap("#bKeep"); await waitFor("!!(V && !working && (V.dec || V.ask) && !document.getElementById('bKeep'))");
  const n0 = await ev("REC.moves.length");
  ok("« Conseil » caché, « Reprendre » visible mais éteint (aucun coup joué), « Erreur de l'IA » gardé", await ev("!$('bUndo').hidden && $('bUndo').disabled && $('bHint').hidden && !$('bFlag').hidden && getComputedStyle($('bHint')).display === 'none'"));
  await pg.keyboard.press("Backspace"); await pg.keyboard.press("c"); await ev("$('bUndo').click(); $('bHint').click()"); await pg.waitForTimeout(500);
  ok("Retour arrière, C et clic forcé : rien ne se passe", await ev(`REC.moves.length === ${n0} && $('hpop').hidden && !working`));
  // temps de réflexion : compté quand c'est à toi, arrêté quand la table est cachée par le menu
  const k0 = await think(); await pg.waitForTimeout(2500); const k1 = await think();
  ok(`temps de réflexion : avance quand c'est à toi (${k0} puis ${k1} ms)`, k1 - k0 >= 1000 && k1 - k0 < 6000);
  ok("temps affiché face au repère (barre du haut, ordinateur ; caché sur téléphone)", await ev("/^\\d+:\\d\\d \\/ 30:00$/.test($('gtime').textContent) && !$('gtime').hidden") && await ev("$('gtime').getBoundingClientRect().width > 0") === !touch);
  await ev("showMenu()"); await pg.waitForTimeout(300); const k2 = await think(); await pg.waitForTimeout(2300);
  ok("temps de réflexion : arrêté pendant que le menu est ouvert", await think() === k2); await ev("hideMenu(); tourOpen()"); await pg.waitForTimeout(300); const k4 = await think(); await pg.waitForTimeout(2300);
  ok("temps de réflexion : arrêté sous une fenêtre ouverte", await think() === k4); await ev("closeModal()");
  await shot("partie");
  // « Reprendre » : le dernier coup seulement. On joue des coups jusqu'à en avoir deux de suite sans décision de l'IA (T.flag().n).
  let one = null, two = null, rule = true, prev = false;
  const snap = () => ev("JSON.stringify([V.st.p[0], V.st.bfs])"), aiN = async () => (await ev("J(T.flag())")).n;
  for (let i = 0; i < 80 && two === null; i++) {
    await waitFor("!!V && !working && (V.dec || V.ask || V.winner !== null)");
    if (await ev("V.winner !== null && V.winner !== undefined")) break;
    if (await ev("!!V.ask")) { await ev("answer(V.ask.kind === 'mulligan' ? [] : 0)"); prev = false; continue; }
    const [k, kind] = await ev("(() => { const o = V.dec.options, m = o.find(x => x.k === 'play') || o.find(x => x.k === 'move') || o.find(x => x.k === 'pass' || x.k === 'end') || o[0]; return [m.i, m.k]; })()");
    // h0 : états gardés par le moteur après la reprise (40 au plus, donc 39)
    const h0 = Math.min(39, await ev("V.undo")), sig = await snap(), a0 = await aiN(), n = await ev("REC.moves.length");
    await ev(`choose(${k})`); await waitFor("!!V && !working");
    if (await ev("!V.dec || !!V.ask")) { prev = false; continue; }
    const alone = await aiN() === a0 && await ev(`REC.moves.slice(${n} + 1).every(m => m[0] === "ans")`), on = await ev("!$('bUndo').disabled");
    if (on !== (alone && !["pass", "end"].includes(kind))) { rule = false; console.log(`       [${tag}] ${kind}, bouton ${on ? "allumé" : "éteint"}, décisions de l'IA ${await aiN() - a0}, coups notés ${await ev(`JSON.stringify(REC.moves.slice(${n}))`)}`); }
    if (!on) { prev = false; continue; }
    if (one === null) { await tap("#bUndo"); await waitFor("!working"); one = await ev(`V.undo === ${h0} && $('bUndo').disabled`) && await snap() === sig; prev = false; continue; }
    if (!prev) { prev = true; continue; }   // premier des deux coups : on le garde
    await tap("#bUndo"); await waitFor("!working"); const m = await ev("REC.moves.length");
    await ev("$('bUndo').click()"); await pg.keyboard.press("Backspace"); await pg.waitForTimeout(300);
    two = await ev(`V.undo === ${h0} && $('bUndo').disabled && REC.moves.length === ${m}`) && await snap() === sig;
  }
  ok("« Reprendre » annule le dernier coup, puis s'éteint", one);
  ok("deux coups de suite : le premier ne se reprend pas (clic forcé, Retour arrière)" + (two === null ? " : jamais deux coups de suite, rien de contrôlé" : ""), two);
  ok("bouton allumé seulement si l'IA n'a rien décidé depuis, jamais après « Passer » ou « Terminer le tour »", rule);
  if (await ev("V.winner !== null && V.winner !== undefined")) throw new Error("manche finie pendant l'essai de reprise");
  await ev("showMenu()"); await tap("#rail [data-rail=train]"); await tap("#menu [data-m=plans]"); await pg.waitForTimeout(200);
  ok("menu « Plans » refusé pendant la manche", await ev("!document.getElementById('planDoc')"));
  await ev("hideMenu()"); await ev("recSave(true)"); await pg.waitForTimeout(800); const k3 = await think();
  // ---------- rechargement en pleine manche
  await boot(); await setup();
  ok("après rechargement : « Voir le tournoi en cours »", await ev("$('sTourN').hidden && $('bStart').dataset.mode === 'tour'"));
  await tap("#bStart"); await waitFor("!!document.getElementById('tGo')"); await eng("tableau"); await shot("tableau");
  await tap("#tGo"); await waitFor("!!V && !working && !!REC && REC.match.tour && $('modal').hidden");
  t = await T0();
  ok("la manche reprend : même adversaire, même donne, aides toujours coupées", t.r.length === 1 && t.r[0].ok === opp1 && t.r[0].seed === seed1 && await ev(`REC.moves.length >= ${n0} && REC.match.seed === ${seed1} && $('bUndo').disabled && $('bHint').hidden`));
  ok(`temps de réflexion gardé après le rechargement (${k3} ms)`, k3 > 0 && await think() >= k3);
  ok("manche relancée depuis son début : le temps déjà pris est gardé", await ev("(() => { const [k, ms] = JSON.parse(localStorage.getItem('rbt-tourms')); return k === REC.match.id + '/1' && ms === tmsGet() && ms > 0; })()"));
  await ev("REC.think = 30 * 60000 - 400"); await waitFor("/30 min/.test($('aiLine').textContent)", 5000);
  ok("30 min dépassées : un avertissement, la manche continue", await ev("$('gtime').classList.contains('over') && V.winner === null"));
  // ---------- défaite 0-2 par concession
  const before = await ev("[localStorage.getItem('rbt-match'), localStorage.getItem('rbt-tour')]");
  const txt = await concede();
  ok("concéder : annoncé comme définitif", lang ? /final/.test(txt) : /définitif/.test(txt));
  ok("fin de manche 1 : pas de « Reprendre », ni « Trouver mes erreurs », ni « Nouveau match »", await ev("$('bUndo').hidden && !document.getElementById('bMistakes') && !document.getElementById('bAgain') && !!document.getElementById('bNextGame')"));
  ok("score de la ronde enregistré (0-1)", (await T0()).r[0].w.join("-") === "0-1");
  await pg.waitForTimeout(500);
  // téléphone : page fermée avant que la manche entre dans le score (le résultat n'est que dans la partie enregistrée)
  if (touch) { await ev("recSave(true)"); await pg.waitForTimeout(800); await ev(`localStorage.setItem('rbt-match', ${JSON.stringify(before[0])}); localStorage.setItem('rbt-tour', ${JSON.stringify(before[1])})`); }
  await boot(); await setup(); await tap("#bStart"); await tap("#tGo");   // rechargement entre deux manches
  await waitFor("!!document.getElementById('sbKeep')");
  ok("sideboard de la manche 2, avec le guide", await ev("!!document.getElementById('tGuide')") && await noH()); await eng("sideboard"); await shot("sideboard");
  await tap("#tGuide"); await waitFor("!!document.getElementById('planBack')"); await tap("#planBack"); ok("retour au sideboard", await ev("!!document.getElementById('sbKeep')"));
  await tap("#sbKeep"); await launch(2); await concede();
  t = await T0(); ok("ronde 1 perdue 0-2", t.r[0].res === "l" && t.r[0].w.join("-") === "0-2");
  ok("détail des manches : partie, premier joueur, points, moteur et temps" + (touch ? " (manche 1 relue dans la partie enregistrée)" : ""), t.r[0].g.length === 2 && t.r[0].g.every(m => m.id && m.w === 1 && [0, 1].includes(m.f) && m.pts.length === 2 && m.e && typeof m.ms === "number") && t.r[0].g[0].ms >= 30 * 60000 - 400 && t.r[0].g[1].ms < 60000);
  ok("fin du match : « Voir le tournoi », pas de « Revanche »", await ev("!!document.getElementById('bTour') && !document.getElementById('bRematch')"));
  ok("parties du tournoi : aucun conseil, jamais deux reprises de suite", await ev("(async () => { const gs = (await fetchGames()).filter(g => g.match && g.match.tour); return gs.length === 2 && gs.every(g => g.moves.every((m, i) => m[0] !== 'hint' && !(m[0] === 'undo' && i && g.moves[i - 1][0] === 'undo'))); })()"));
  // ---------- rondes 2 et 3 (résultats injectés), fin du tournoi
  for (const k of [2, 3]) {
    if (k === 2) {   // manche perdue : la revoir depuis le tournoi, puis y revenir
      await tap("#bTour"); await waitFor("document.querySelectorAll('.tourg [data-tgo=rp]').length === 2");
      ok("ronde perdue dépliée : « Revoir » et « Trouver mes erreurs » pour chaque manche", await ev("document.querySelector('.tourl details').open && document.querySelectorAll('.tourg [data-tgo=pz]').length === 2") && await noH()); await eng("ronde perdue"); await shot("ronde-perdue");
      ok("manche perdue lisible sur une ligne", await ev("(() => { const [a, b] = document.querySelectorAll('.tourg > span'); return getComputedStyle(a.parentNode).flexDirection === 'row' && Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 4; })()"));
      await tap(".tourg [data-tgo=rp]"); await waitFor("!!RP && !working && $('modal').hidden");
      ok("« Revoir » ouvre la manche 1", await ev(`RP.g.id === ${JSON.stringify(t.r[0].g[0].id)}`));
      await ev("$('rpQuit').click()"); await waitFor("!RP && !!document.getElementById('tGo')"); ok("quitter le replay ramène au tournoi", true);
    } else await ev("tourOpen()");
    await waitFor("!!document.getElementById('tGo')"); await ev("(() => { const x = $('tGo'); x.click(); x.click(); })()"); await waitFor("!!document.querySelector('[data-pbf]')");
    ok(`ronde ${k} : un seul nouvel adversaire`, (await T0()).r.length === k);
    for (const g of [1, 2]) { await launch(g); await ev("(async () => { V.winner = 0; await matchFinish(V); })()"); if (g === 1) { await ev("matchPrep()"); await waitFor("!!document.getElementById('sbKeep')"); await tap("#sbKeep"); } }
    ok(`ronde ${k} gagnée 2-0 (résultat injecté)`, (await T0()).r[k - 1].res === "w");
  }
  await ev("tourOpen()"); await waitFor("!!document.getElementById('tNew')");
  ok("tournoi fini : 3 rondes, plus rien à jouer", await ev("!document.getElementById('tGo') && document.querySelectorAll('.tourl li').length === 3") && await noH()); await eng("fin"); await shot("fin");
  ok("bilan de fin : manches et temps de réflexion", await ev("/30/.test($('tSum').textContent) && /4-2/.test($('tSum').textContent)"));
  await tap("#tHist"); await waitFor("!!document.querySelector('[data-tv]')");
  ok("historique : le tournoi fini, 2-1, et le cumul par légende", await ev("document.querySelectorAll('[data-tv]').length === 1 && document.querySelector('.tourh2 .tw').textContent === '2-1' && document.querySelectorAll('.tourc').length === 1 && document.querySelector('.tourc .bilrow').dataset.w === '2' && document.querySelector('.tourc .bilrow').dataset.l === '1' && $('mbox').querySelector('.tourc .t').textContent.includes(BUILD.engine.slice(0, 6))") && await noH()); await eng("historique"); await shot("historique");
  await tap("[data-tv]"); await waitFor("!!document.getElementById('tNew')");
  await tap("#tNew"); await waitFor("!!document.getElementById('bStart') && !$('sTourN').hidden");
  ok("écran de départ : lien « Mes tournois »", await ev("!$('sTourH').hidden") && await noH());
  // ---------- un BO3 normal garde ses aides ; abandon
  await tap("#bStart"); await waitFor("!!document.getElementById('tGuide')");
  if (!touch) { await launch(1); await tap("#bKeep"); await waitFor("!!(V && !working && (V.dec || V.ask) && !document.getElementById('bKeep'))"); await concede(); }   // abandon après une manche finie
  await ev("closeModal(true); tourOpen()"); await tap("#tStop"); await eng("abandon"); await tap("#tYes"); await waitFor("!!document.getElementById('bStart')");
  ok("abandon : plus de tournoi", await ev("!tourGet()"));
  ok(touch ? "abandon sans manche finie : rien de plus dans l'historique" : "abandon après une manche : gardé dans l'historique, marqué abandonné", await ev(touch ? "tourHistAll().length === 1" : "tourHistAll().length === 2 && tourHistAll()[0].stop === 1 && tourHistAll()[0].r[0].g.length === 1"));
  // historique : jamais deux versions de l'IA dans le même cumul ; une sauvegarde abîmée ne casse rien
  const keepH = await ev("localStorage.getItem('rbt-tours')");
  await ev(`(() => { const T = (id, e) => ({ id, at: '2026-12-29T10:00:00Z', name: 'x', lg: 'Akali, Rogue Assassin', lvl: '8', n: 3, r: [{ lg: 'Vex, Gloomist', w: [2, 0], res: 'w', g: [{ f: 0, w: 0, id: 'a', e, ms: null }, { f: 1, w: 0, id: 'b', e, ms: 5 }] }] });
    localStorage.setItem('rbt-tours', JSON.stringify({ a: T('a', 'aaaaaaaaaa'), b: T('b', 'bbbbbbbbbb'), c: T('c', 'bbbbbbbbbb'), d: 3, e: { id: 'e', r: 'x' }, f: { id: 'f', r: [{ w: 1 }] },
      g: { ...T('g', 'x'), r: [{ lg: 'x', w: [0, 0], res: 'w" onclick="alert(1)' }] }, h: { ...T('h', 'x'), lvl: '7', r: ['aaaaaaaaaa', 'bbbbbbbbbb'].map(e => ({ lg: 'Vex, Gloomist', w: [2, 1], res: 'w', g: [{ w: 0, e }, { w: -1, e: 'cccccccccc' }] })) } })); tourHist(); })()`);
  ok("cumul : ronde sur deux versions en comptes seuls, sans taux", await ev("(() => { const c = [...document.querySelectorAll('.tourc')].filter(x => !x.querySelector('.bilbar')); return c.length === 1 && c[0].querySelector('.bilrow').dataset.w === '2' && !/%/.test(c[0].textContent); })()"));
  await ev("tourView('h')"); ok("manche nulle comptée dans le bilan", await ev("/2-0-2/.test($('tSum').textContent)")); await ev("tourHist()");
  ok("cumul : une carte par version de l'IA (1 et 2 rondes), entrées abîmées ou piégées ignorées", await ev("document.querySelectorAll('[data-tv]').length === 4 && [...document.querySelectorAll('.tourc')].map(x => x.querySelector('.bilrow').dataset.w).sort().join() === '1,2,2'"));
  // tournoi en cours abîmé ; stockage plein ; abandonné puis restauré et fini
  ok("tournoi en cours abîmé : ignoré, l'écran de départ s'ouvre", await ev("(() => { localStorage.setItem('rbt-tour', JSON.stringify({ id: 'z', n: 3, r: [null] })); try { return !tourGet() && !tourOn() && (tourHistAll(), true); } finally { localStorage.removeItem('rbt-tour'); } })()"));
  ok("stockage plein : l'abandon ne supprime rien, un tournoi fini n'est pas remplacé", await ev(`(() => { const R = { lg: 'x', w: [2, 0], res: 'w' }, run = { id: 'p', n: 3, at: '1', lvl: '1', r: [R] }, fini = { ...run, id: 'q', r: [R, R, R] }, S = Storage.prototype.setItem;
    const full = f => { Storage.prototype.setItem = function (k, v) { if (k === 'rbt-tours') throw new Error('plein'); return S.call(this, k, v); }; try { f(); } finally { Storage.prototype.setItem = S; } };
    localStorage.setItem('rbt-tour', JSON.stringify(run)); full(() => { tourOpen(); $('tStop').click(); $('tYes').click(); }); const a = (tourGet() || {}).id === 'p';
    localStorage.setItem('rbt-tour', JSON.stringify(fini)); full(() => tourStart('my:essai', '1', 3)); const b = (tourGet() || {}).id === 'q';
    tourArchive({ ...run, id: 'q' }, true); tourFile(); const c = tourHistAll().find(t => t.id === 'q'), d = !c.stop && c.r.length === 3;
    localStorage.removeItem('rbt-tour'); return a && b && d; })()`));
  await ev(`localStorage.setItem('rbt-tours', ${JSON.stringify(keepH)}); closeModal(); showMenu('bilan')`); await waitFor("!!document.querySelector('#bilTour [data-bil=tour]')");
  await tap("#bilTour [data-bil=tour]"); ok("Bilan : « Mes tournois » ouvre l'historique", await ev("!!document.querySelector('[data-tv]')"));
  await ev("closeModal(); hideMenu(); setupForm()"); await waitFor("!!document.getElementById('sBo1')");
  await tap("#sBo1"); await tap("#bStart"); await waitFor("!!document.getElementById('bKeep')"); ok("BO1 ensuite : « Plan contre » revient", await ev("!!document.getElementById('bPlan')")); await tap("#bKeep"); await waitFor("!!(V && !working && (V.dec || V.ask) && !document.getElementById('bKeep'))");
  ok("BO1 ensuite : « Reprendre » et « Conseil » reviennent", await ev("!$('bUndo').hidden && !$('bHint').hidden"));
  ok(`aucune erreur JavaScript ${errs.join(" | ").slice(0, 300)}`, !errs.length);
  await ctx.close();
}
// les quatre parcours en même temps (contextes séparés) ; chaque ligne porte la largeur
await Promise.all([[1400, 900, false], [393, 851, true], [375, 667, true], [1400, 900, false, "en"]].map(a => run(...a).catch(e => ok(`parcours ${a.join(" ")} : ${String(e).slice(0, 400)}`, false))));
await b.close();
console.log(fails ? `\n${fails} ÉCHEC(S)` : "\nTOUT EST BON"); process.exit(fails ? 1 : 0);
