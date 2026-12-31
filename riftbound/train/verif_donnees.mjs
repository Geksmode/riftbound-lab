// Robot « données » (2026-12-21), sur la vraie page : brouillon du deck après rechargement, annulation d'une suppression,
// renommage, stockage plein (jamais de faux succès), limite de 60 parties (Bilan complet, sans double compte), sauvegarde
// complète et restauration par fusion. Joué à la souris (1400×900) puis au toucher simulé (393×851).
// Usage : (cd build && python3 -m http.server 8821 &) ; node verif_donnees.mjs <dossier des captures> [port]
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ouvrePlus } from "./robot_plus.mjs";
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8821";
mkdirSync(OUT, { recursive: true });
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];

async function run(tag, ctxOpts, touch) {
  const ctx = await b.newContext({ ...ctxOpts, acceptDownloads: true }), pg = await ctx.newPage();
  pg.on("pageerror", e => errs.push(tag + " : " + e));
  pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error(tag + " attente : " + s); };
  // téléphone : la liste du deck est repliée en bandeau, on la déplie avant d'y toucher
  const sheet = async s => { if (/^#dk(Name|Save|Del|Side|Vers|Print|Play|Hand|Un)/.test(s)) await ev("(()=>{const x=document.getElementById('dkSheet'); if (x && x.getBoundingClientRect().width && !x.closest('.open')) x.click()})()"); };
  const tap = async s => { await sheet(s); await ouvrePlus(pg, s, touch); return touch ? pg.tap(s) : pg.click(s); };
  const open = async (q = "") => { await pg.goto(`http://localhost:${PORT}/train.html${q}`); await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return !!b&&!b.disabled})()"); };
  const reload = async () => { await pg.reload(); await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return !!b&&!b.disabled})()"); };
  const editor = async () => { await tap("#rail [data-rail=mydecks]"); await tap("#menu [data-m=deck]"); await waitFor("!$('deckView').hidden && !!$('dkName')"); };
  const decks = () => ev("JSON.parse(localStorage.getItem('rbt-decks')||'{}')");
  const note = () => ev("($('aiLine').hidden ? '' : $('aiLine').textContent)");
  const save = async () => { await ev("toast('')"); await tap("#dkSave"); };
  const shot = n => pg.screenshot({ path: `${OUT}/donnees-${tag}-${n}.png` });
  const fits = sel => ev(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; })()`);

  await open();
  // ---------- enregistrer
  await editor();
  await pg.selectOption("#dkLoad", "akali-g2");
  await sheet("#dkName"); await pg.fill("#dkName", "Mon Akali");
  await save(); await waitFor("!$('aiLine').hidden && /Deck/.test($('aiLine').textContent)");
  ok(`${tag} : tout va bien → « Deck enregistré sur cet appareil. » (${await note()})`, (await note()) === "Deck enregistré sur cet appareil.");

  // ---------- brouillon
  const champ0 = (await decks())["mon-akali"].champion;
  await ev("(() => { const n = Object.keys(DK.main)[0]; DK.main[n]--; if (!DK.main[n]) delete DK.main[n]; dkRender(); })()");
  const edited = await ev("JSON.stringify(DK.main)"), savedMain = JSON.stringify((await decks())["mon-akali"].main);
  ok(`${tag} : une modification écrit le brouillon, pas le deck enregistré`, await ev("!!localStorage.getItem('rbt-draft')") && edited !== savedMain && !!champ0);
  await reload();
  ok(`${tag} : le menu signale le brouillon`, /brouillon/i.test(await ev("document.querySelector('#rail [data-rail=mydecks]').title")));
  await editor();
  ok(`${tag} : après rechargement, le brouillon est repris (« ● non enregistré », bandeau)`, (await ev("JSON.stringify(DK.main)")) === edited && await ev("!!$('dkDraftNote') && !$('dkUns').hidden"));
  ok(`${tag} : le deck enregistré n'a pas bougé`, JSON.stringify((await decks())["mon-akali"].main) === savedMain);
  await shot("brouillon");
  await reload(); await tap("#rail [data-rail=mydecks]"); await tap("#menu [data-edit='mon-akali']"); await waitFor("!$('deckView').hidden && !!$('dkName')");
  ok(`${tag} : « Mes decks → Modifier » sur ce deck reprend aussi le brouillon`, (await ev("JSON.stringify(DK.main)")) === edited);
  await tap("#dkDrop"); await pg.waitForTimeout(100);
  ok(`${tag} : « Jeter le brouillon » revient au deck enregistré`, (await ev("JSON.stringify(DK.main)")) === savedMain && await ev("!localStorage.getItem('rbt-draft') && !$('dkDraftNote') && $('dkUns').hidden"));
  await reload(); await editor();
  ok(`${tag} : brouillon jeté : il ne revient pas`, await ev("!$('dkDraftNote') && $('dkUns').hidden"));

  // ---------- supprimer puis annuler
  await pg.selectOption("#dkLoad", "my:mon-akali");
  await ev("(() => { const n = Object.keys(DK.main)[0]; DK.main[n]--; if (!DK.main[n]) delete DK.main[n]; dkRender(); })()");
  await save(); await waitFor("(JSON.parse(localStorage.getItem('rbt-dkhist'))['mon-akali']||[]).length === 2");
  await waitFor("/Deck enregistré/.test($('aiLine').textContent)");
  const before = (await decks())["mon-akali"], histBefore = await ev("localStorage.getItem('rbt-dkhist')");
  await tap("#dkDel"); await waitFor("!!$('undoBar') && !$('undoBar').hidden");
  ok(`${tag} : deck supprimé, barre « Annuler » visible à l'écran`, !(await decks())["mon-akali"] && await fits("#undoBar") && await fits("#undoGo"));
  await shot("annuler");
  await tap("#undoGo"); await waitFor("$('undoBar').hidden");
  ok(`${tag} : « Annuler » rend le deck et ses 2 versions, affiché dans l'éditeur`, JSON.stringify((await decks())["mon-akali"]) === JSON.stringify(before) && (await ev("localStorage.getItem('rbt-dkhist')")) === histBefore && await ev("$('dkName').value === 'Mon Akali' && $('dkUns').hidden"));

  // ---------- renommer / garder les deux
  await ev("localStorage.setItem('rbt-train', 'my:mon-akali'); localStorage.setItem('rbt-mine', 'my:mon-akali'); localStorage.setItem('rbt-plans-test', JSON.stringify({ 'mon-akali': 'plan' }))");
  await sheet("#dkName"); await pg.fill("#dkName", "Akali Heron"); await save(); await waitFor("!!$('dkRen')");
  ok(`${tag} : nom changé → la question est posée`, await ev("/Mon Akali.*Akali Heron/.test($('dkAskTxt').textContent)") && await fits("#dkBoth"));
  await shot("renommer");
  await tap("#dkRen"); await waitFor("/Deck enregistré/.test($('aiLine').textContent)");
  let ds = await decks();
  ok(`${tag} : renommer ne laisse pas de doublon`, Object.keys(ds).join() === "akali-heron");
  ok(`${tag} : versions, deck d'entraînement, dernier deck joué et données par deck suivent`, await ev("JSON.parse(localStorage.getItem('rbt-dkhist'))['akali-heron'].length === 2 && localStorage.getItem('rbt-train') === 'my:akali-heron' && localStorage.getItem('rbt-mine') === 'my:akali-heron' && JSON.parse(localStorage.getItem('rbt-plans-test'))['akali-heron'] === 'plan'"));
  ok(`${tag} : les parties jouées sous l'ancien nom comptent encore pour ce deck`, await ev("gameWith({ mine: JSON.stringify({ name: 'Mon Akali', legend: DK.legend }) }, 'my:akali-heron')"));
  await sheet("#dkName"); await pg.fill("#dkName", "Akali bis"); await save(); await waitFor("!!$('dkBoth')"); await tap("#dkBoth"); await waitFor("/Deck enregistré/.test($('aiLine').textContent)");
  ds = await decks();
  ok(`${tag} : « Garder les deux » : deux decks, le train ne bouge pas`, Object.keys(ds).sort().join() === "akali-bis,akali-heron" && !ds["akali-bis"].aka && await ev("localStorage.getItem('rbt-train') === 'my:akali-heron'"));

  // ---------- stockage plein
  await ev("window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException('plein', 'QuotaExceededError'); }");
  const rawBefore = await ev("localStorage.getItem('rbt-decks')");
  await sheet("#dkName"); await pg.fill("#dkName", "Deck impossible"); await save(); await waitFor("!!$('dkBoth')"); await tap("#dkRen"); await waitFor("!!$('dkFail')");
  ok(`${tag} : stockage plein → refus annoncé, aucun succès (${await note()})`, /pas enregistré/.test(await note()) && !/^Deck enregistré|gardé/.test(await note()));
  ok(`${tag} : rien n'a changé, le deck reste « non enregistré »`, (await ev("localStorage.getItem('rbt-decks')")) === rawBefore && await ev("!!MYDECKS['akali-bis'] && !MYDECKS['deck-impossible'] && DK.id === 'akali-bis' && !$('dkUns').hidden"));
  await shot("plein");
  ok(`${tag} : stockage plein → une partie déjà gardée n'est pas annoncée enregistrée`, await ev("(() => { const g = { id: 'p1', result: null, updated: 'x' }; Storage.prototype.setItem = window.__set; const a = localSave(g); Storage.prototype.setItem = function () { throw 1; }; const c = localSave({ ...g, updated: 'y' }); Storage.prototype.setItem = window.__set; localStorage.removeItem('rbt-games'); return a === true && c === false; })()"));
  await save(); await waitFor("!!$('dkRen')"); await tap("#dkAskNo");

  // ---------- limite de 60 parties
  await ev(`(() => { localSave.warned = false; const mine = JSON.stringify(toEngine(MYDECKS['akali-heron']));
    for (let i = 0; i < 65; i++) localSave({ id: 'g' + i, seed: i, moves: [['act', 0]], names: ['Akali', 'LeBlanc'], level: 6, lvs: 10, whoFirst: i % 2, mine, started: '2026-01-01T00:00:00Z', updated: '2026-01-01T00:' + String(i).padStart(2, '0') + ':00Z', result: { winner: i < 40 ? 0 : 1, pts: [8, 3], turn: 9, conceded: 1 }, log: ['x'] }); })()`);
  ok(`${tag} : 60 parties en détail, 5 résumés, avec un avertissement`, await ev("Object.keys(localGames()).length === 60 && Object.keys(localBilan()).length === 5 && localBilan().g0.result.conceded === 1 && localBilan().g0.mine.length < 200") && /résultat reste dans le Bilan/.test(await note()));
  await tap("#dkMenu"); await waitFor("!$('menu').hidden");
  await tap("#rail [data-rail=games]"); await tap("#menu [data-m=bilan]"); await waitFor("!!document.querySelector('#bilTot .bilrow')");
  const tot = () => ev("(() => { const d = document.querySelector('#bilTot .bilrow').dataset; return d.w + '-' + d.l; })()");
  ok(`${tag} : le Bilan compte les 65 parties (${await tot()})`, (await tot()) === "40-25");
  // réimporter par « Ouvrir un fichier » une partie résumée ne la retire pas du Bilan et ne la compte pas deux fois
  await ev("(async () => { await importGames(new File([JSON.stringify([{ id: 'g0', seed: 0, moves: [], names: ['Akali','LeBlanc'], updated: '2026-01-01T00:00:00Z', result: { winner: 0, pts: [8,3], turn: 9 } }])], 'p.json')); })()");
  await ev("bilanLoad()"); await pg.waitForTimeout(200);
  ok(`${tag} : partie résumée puis réimportée : toujours 65 au Bilan (${await tot()})`, (await tot()) === "40-25");
  await ev("menuRender('games')"); await waitFor("!!$('gamesLimit')");
  ok(`${tag} : « Mes parties » prévient que les plus anciennes ne se revoient plus`, /résultat seul/.test(await ev("$('gamesLimit').textContent")));

  // ---------- sauvegarde complète et restauration
  await ev("localStorage.setItem('rbt-puz', JSON.stringify({ g64: { n: 2, items: [{ k: 3, gap: -5, se: 1 }], done: { 3: 1 } } })); localStorage.setItem('rbt-cout', JSON.stringify(Object.fromEntries([['g64', 11], ['g0', 7]].map(([id, p]) => [id, { v: 6, ia: 10, eng: 'e1', at: '2026-01-01T00:00:00Z', nf: 0, n: 4, t: [[3, p]], r: [] }])))); menuRender('main')");
  await tap("#rail [data-rail=reglages]"); await tap("#menu [data-m=save]"); await waitFor("!!$('bBkSave')");
  ok(`${tag} : vue Sauvegarde accessible depuis le menu`, await fits("#bBkSave") && await fits("#bBkOpen"));
  const [dl] = await Promise.all([pg.waitForEvent("download"), tap("#bBkSave")]);
  const file = `${OUT}/donnees-${tag}-sauvegarde.json`; await dl.saveAs(file);
  const bk = JSON.parse(readFileSync(file, "utf8"));
  ok(`${tag} : un seul fichier, version et date, toutes les clés rbt-*`, bk.version === 1 && bk.kind === "sauvegarde" && !!bk.date && ["rbt-decks", "rbt-dkhist", "rbt-games", "rbt-bilan", "rbt-puz", "rbt-train", "rbt-plans-test"].every(k => k in bk.data) && !("rbt-duel" in bk.data));
  // appareil différent : un deck du même nom mais différent, une partie à lui
  await ev(`(() => { localStorage.clear(); const d = ${bk.data["rbt-decks"]}['akali-heron']; const n = Object.keys(d.main)[0]; d.main[n] = d.main[n] > 1 ? d.main[n] - 1 : 2; localStorage.setItem('rbt-decks', JSON.stringify({ 'akali-heron': d }));
    localStorage.setItem('rbt-train', 'my:akali-heron'); localStorage.setItem('rbt-cout', JSON.stringify({ g64: { v: 6, ia: 10, eng: 'e2', at: '2026-02-01T00:00:00Z', nf: 0, n: 5, t: [], r: [[4, 9]] } })); localSave({ id: 'ici', seed: 1, moves: [], names: ['Akali','Yi'], updated: '2026-06-01T00:00:00Z', result: { winner: 1, pts: [1,8], turn: 5 } }); })()`);
  await reload(); await tap("#rail [data-rail=reglages]"); await tap("#menu [data-m=save]"); await waitFor("!!$('bBkSave')");
  const local = (await decks())["akali-heron"];
  // fichiers refusés : rien n'est modifié
  const dump = () => ev("JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]))");
  const d0 = await dump();
  for (const [nm, txt] of [["texte", "bonjour"], ["partie", JSON.stringify([{ id: "a", moves: [], seed: 1 }])], ["abîmée", JSON.stringify({ ...bk, data: { ...bk.data, "rbt-games": "{oups" } })], ["clé étrangère", JSON.stringify({ ...bk, data: { autre: "1" } })]]) {
    writeFileSync(`${OUT}/mauvais.json`, txt); await ev("closeModal()");
    await pg.setInputFiles("#fBk", `${OUT}/mauvais.json`); await waitFor("!!$('bkErr')");
    ok(`${tag} : fichier refusé (${nm}) avec un message, rien de modifié`, /Rien n'est modifié/.test(await ev("$('bkErr').textContent")) && (await dump()) === d0);
  }
  await ev("closeModal()");
  await pg.setInputFiles("#fBk", file); await waitFor("!!$('bkGo')");
  const prev = await ev("$('bkList').textContent");
  ok(`${tag} : aperçu avant d'écrire (${prev.slice(0, 120)}…)`, /gardés tous les deux.*: 1/.test(prev) && /Parties ajoutées : 6[0-9]/.test(prev) && (await dump()) === d0);
  await shot("apercu");
  await tap("#bkGo"); await waitFor("$('modal').hidden && /restaurée/.test($('aiLine').textContent)");
  ds = await decks();
  ok(`${tag} : le deck d'ici n'est pas écrasé, celui du fichier est gardé à côté`, JSON.stringify(ds["akali-heron"]) === JSON.stringify(local) && !!ds["akali-heron-sauvegarde"] && !!ds["akali-bis"]);
  ok(`${tag} : versions, exercices, autres données suivent`, await ev("JSON.parse(localStorage.getItem('rbt-dkhist'))['akali-heron-sauvegarde'].length >= 2 && JSON.parse(localStorage.getItem('rbt-puz')).g64.done[3] === 1 && localStorage.getItem('rbt-train') === 'my:akali-heron' && JSON.parse(localStorage.getItem('rbt-plans-test'))['akali-heron-sauvegarde'] === 'plan'"));
  // g64 est là des deux côtés : le résumé d'ici reste entier, sans rien prendre à l'autre moteur ; g0 (résultat seul) arrive avec le sien
  ok(`${tag} : résumés de « Ce qui te coûte » restaurés, jamais mêlés`, bk.data["rbt-cout"].includes('"e1"') && await ev("(c => c.g64.eng === 'e2' && c.g64.t.length === 0 && c.g64.r[0][1] === 9 && c.g0.t[0][1] === 7 && Object.keys(c).length === 2)(JSON.parse(localStorage.getItem('rbt-cout')))"));
  ok(`${tag} : parties réunies sans mention « importée »`, await ev("Object.keys(localGames()).length === 60 && Object.values(localGames()).filter(g => g.imp).length <= 1 && !!localGames().ici && !localGames().g64.imp"));
  await ev("menuRender('bilan'); BILALL = true; bilanLoad()"); await waitFor("!!document.querySelector('#bilTot .bilrow')"); await pg.waitForTimeout(300);
  ok(`${tag} : après passage au Bilan, les résumés des parties présentes restent`, await ev("Object.keys(JSON.parse(localStorage.getItem('rbt-cout'))).sort().join()") === "g0,g64");
  ok(`${tag} : le Bilan compte les parties restaurées (65 + celle d'ici : ${await tot()})`, (await tot()) === "40-26");
  // une deuxième fois : rien à ajouter
  await ev("menuRender('save')"); await pg.setInputFiles("#fBk", file); await waitFor("!!$('bkList')");
  ok(`${tag} : restaurer deux fois n'ajoute rien`, await ev("!!$('bkNone') && !$('bkGo')"));
  await ev("closeModal()");
  // contenu hostile : aucun HTML n'entre dans la page
  const x = '<img src=x onerror="window.__xss=1">';
  writeFileSync(`${OUT}/hostile.json`, JSON.stringify({ app: "riftbound-lab", kind: "sauvegarde", version: 1, date: x, data: {
    "rbt-decks": JSON.stringify({ z: { id: x, name: x, legend: x, champion: x, main: { [x]: 2 }, runes: {}, battlefields: [x] } }),
    "rbt-games": JSON.stringify({ h: { id: "h", seed: x, moves: [], names: [x, x], updated: "2027-01-01", result: { winner: 0, pts: [1, 0], turn: 1 }, match: { mode: "bo3", game: x } } }),
    "rbt-puz": JSON.stringify({ h: { n: x, names: [x, x], items: [{ k: 1, t: x, gap: x }] } }) } }));
  await pg.setInputFiles("#fBk", `${OUT}/hostile.json`); await waitFor("!!$('bkGo')"); await tap("#bkGo"); await waitFor("$('modal').hidden");
  for (const v of ["mydecks", "games", "bilan", "puz", "main"]) { await ev(`menuRender('${v}')`); await pg.waitForTimeout(400); }
  await ev("menuRender('mydecks')"); await tap("#menu [data-edit^='img']"); await pg.waitForTimeout(500);
  ok(`${tag} : contenu hostile : rien n'est exécuté ni injecté`, await ev("!window.__xss && !document.querySelector('img[src=x]')"));
  // les mêmes pièges par les autres entrées : partie ouverte par un fichier ou un lien, état du match envoyé par l'hôte d'un duel
  const piege = JSON.stringify({ id: "piege", seed: 1, moves: [], mine: "akali", opp: "leblanc", names: ["A", "B"], result: { winner: 1, conceded: true, pts: [x, x], turn: 1 } });
  await ev(`importGames.last = null; importGames(new File([${JSON.stringify(piege)}], "piege.json"))`);
  ok(`${tag} : partie importée au score piégé : refusée`, await ev("!localGames().piege && importGames.last === null"));
  ok(`${tag} : partie saine : acceptée par le même contrôle`, await ev(`gameOK({ ...${piege}, result: { winner: 1, conceded: true, pts: [3, 8], turn: 9 } }) && !gameOK(${piege})`));
  ok(`${tag} : duel : mode, scores et noms piégés ramenés aux formes attendues`, await ev(`(() => { const d = duelNet({ mode: ${JSON.stringify(x)}, names: [${JSON.stringify(x)}, null], st: { wins: [${JSON.stringify(x)}, 1], seed: 5 }, decks: [], mid: 3 });
    return d.mode === "bo1" && d.st.wins.join() === "0,1" && d.st.seed === 5 && d.names.every(n => typeof n === "string" && n.length <= 24) && d.mid === "3"; })()`));
  // écran de sideboard d'un duel : le score contient le pseudo de l'adversaire
  await ev(`sbOpen({ deck: { legend: "Akali, Rogue Assassin", champion: "Akali, Deadly", main: ["Stalwart Poro"], sideboard: ["Pakaa Cub"] }, game: 2, score: "toi 1 – 0 <img src=x>", done: () => {} })`);
  ok(`${tag} : sideboard : pseudo piégé affiché en texte`, await ev("!document.querySelector('#mbox img[src=x]') && /<img src=x>/.test($('mbox').textContent)"));
  await ev("closeModal()");
  ok(`${tag} : partie aux coups illisibles : refusée`, await ev(`!gameOK({ ...${piege}, result: null, moves: [null] })`));
  await ctx.close();
}

await run("ordi", { viewport: { width: 1400, height: 900 } }, false);
await run("tel", { viewport: { width: 393, height: 851 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, true);

// version anglaise de la vue Sauvegarde et de l'aperçu
{
  const pg = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
  pg.on("pageerror", e => errs.push("en : " + e));
  await pg.goto(`http://localhost:${PORT}/train.html?lang=en`);
  await pg.waitForFunction(() => { const b = document.querySelector("#menu .mitem[data-m=new]"); return b && !b.disabled; }, null, { timeout: 120000 });
  await pg.click("#rail [data-rail=reglages]"); await pg.click("#menu [data-m=save]"); await pg.waitForTimeout(300);
  const t1 = await pg.evaluate(() => $("menu").innerText);
  await pg.setInputFiles("#fBk", `${OUT}/donnees-ordi-sauvegarde.json`); await pg.waitForSelector("#bkList");
  const t2 = await pg.evaluate(() => $("mbox").innerText);
  const fr = /Sauvegarde|Télécharger|Restaurer|ajoutés|Parties|Dans le fichier|écrasé/;
  ok(`anglais : sauvegarde et aperçu traduits`, /Back up everything/.test(t1) && /In the file/.test(t2) && !fr.test(t1) && !fr.test(t2.replace(/\(sauvegarde\)/g, "")));
}
ok("aucune erreur de page" + (errs.length ? " : " + errs.join(" | ") : ""), !errs.length);
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout passe");
process.exit(fails ? 1 : 0);
