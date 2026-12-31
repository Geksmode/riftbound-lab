import { existsSync, readFileSync } from "node:fs";
// Robot des parcours (2026-12-30) : Revanche après une partie reprise, clavier (Espace et Entrée), double appui sur « Passer »,
// sideboard gardé et modifiable, plan de side parti du guide, mise à jour d'un deck à l'import ou par lien, tournoi à l'accueil,
// niveau propre au mode Tournoi et version PC, vitesse de Sehuy, puis les mesures du téléphone (360 × 740, français et anglais).
// Ordinateur (1400 × 900, clavier et clics) et téléphone (toucher simulé). Chaque partie a son navigateur isolé.
// Usage : (cd build && python3 -m http.server 8822 &) ; node verif_parcours.mjs <dossier des captures> [port] [parties, ex. revanche,side]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8822", SEUL = (process.argv[4] || "").split(",").filter(Boolean), URL0 = `http://localhost:${PORT}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };

async function page({ mob = false, lang = "", init = {} } = {}) {
  const ctx = await b.newContext(mob ? { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } });
  await ctx.addInitScript(x => { if (!sessionStorage.getItem("robot")) { sessionStorage.setItem("robot", "1"); for (const [k, v] of Object.entries(x)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } }, init);
  const P = { ctx, errs: [] };
  P.open = async () => { P.pg = await ctx.newPage(); P.pg.on("pageerror", e => P.errs.push(String(e))); P.pg.on("dialog", d => d.accept()); await P.pg.goto(URL0 + lang, { timeout: 120000 });
    await P.wait("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()"); };
  P.ev = s => P.pg.evaluate(s);
  P.wait = async (s, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await P.ev(s)) return; } catch (e) {} await P.pg.waitForTimeout(40); } throw new Error("attente : " + s); };
  P.tap = async sel => { const l = P.pg.locator(sel).first(); await l.waitFor({ timeout: 30000 }); await l.scrollIntoViewIfNeeded(); return mob ? l.tap() : l.click({ timeout: 30000 }); };
  P.vu = s => P.wait(s, 30000).then(() => true, () => false);   // l'état arrive-t-il ? jamais une durée fixe : la machine peut être chargée
  P.garde = async () => { await P.ev("recSave(true)"); await P.wait("(g => !!g && g.moves.length === REC.moves.length)(localGames()[REC.id])"); };   // partie rangée pour de bon
  // mise en page au repos : polices chargées, animations finies (sauf celles qui tournent sans fin)
  P.calme = () => P.ev("(async()=>{ const f = () => new Promise(r => requestAnimationFrame(() => r())); await document.fonts.ready; await f(); await Promise.all(document.getAnimations().filter(a => isFinite(a.effect.getComputedTiming().endTime)).map(a => a.finished.catch(() => 0))); await f(); })()");
  P.shot = n => P.pg.screenshot({ path: `${OUT}/${n}.png` });
  P.reload = async () => { await P.pg.close(); await P.open(); };
  P.idle = () => P.wait("!!(V && !working && !V.busy)");
  P.setup = async (mode = "#sBo1") => { await P.ev("closeModal(); showMenu('main')"); await P.tap("#menu [data-m=new]"); await P.wait("!!document.getElementById('bStart')"); await P.tap(mode); };
  P.bo1 = async (seed, lvl = 1, first = 0) => { await P.setup(); await P.ev(`document.querySelector('.vopt').open = true; $('sSeed').value = '${seed}'; $('sFirst').value = '${first}'; $('sLvl').value = '${lvl}'`); await P.tap("#bStart"); await P.wait(`!!(REC && !working && V && REC.match.seed === ${seed} && !REC.moves.length)`); };
  P.prep = async () => { await P.wait("!!document.querySelector('[data-pbf]')"); await P.tap("[data-pbf]"); await P.tap("#pNext"); await P.wait("!!$('bLaunch')"); if (await P.ev("!!document.querySelector('[data-pf]')")) await P.tap('[data-pf="0"]'); await P.tap("#bLaunch"); await P.wait("!!(REC && REC.match && V && !working && !REC.moves.length)"); };
  P.jouer = async n => { for (let a = 0; a < n;) { await P.idle(); if (await P.ev("V.winner != null")) return; a += await P.ev(`(async()=>{ if (V.ask) { await answer(V.ask.kind === "mulligan" ? [] : 0); return 0; } const o = V.dec.options, e = o.find(x => x.k === "end" || x.k === "pass"), p = o.find(x => x.k === "play"); await choose((p || e || o[0]).i); return 1; })()`); } await P.idle(); };
  P.principale = async () => { for (let i = 0; i < 200; i++) { await P.idle(); if (await P.ev("!V.ask && !!V.dec && V.dec.kind === 'main'")) return; await P.ev(`(async()=>{ if (V.ask) return answer(V.ask.kind === "mulligan" ? [] : 0); const o = V.dec.options; return choose((o.find(x => x.k === "end" || x.k === "pass") || o[0]).i); })()`); } throw new Error("pas de phase principale"); };
  P.concede = async () => { await P.ev("concede()"); await P.wait("!!(V && V.winner === 1 && !working && !(MATCH && MATCH.cur && MATCH.cur.rec) && (!bo3() || MATCH.cur.done))"); };
  await P.open();
  return P;
}
const YI = "CAT.presets.find(p => /^Master Yi/.test(p.deck.legend) && presetOK(p)).key";

const DER = {};   // page de chaque partie, pour la capture d'un échec
const PARTIES = {
  async revanche() {
    const P = DER.revanche = await page(), { ev, wait, tap } = P;
    await ev(`store.set('rbt-mine', 'leblanc-iq5'); store.set('rbt-opp', ${YI})`);
    await P.bo1(31); await P.jouer(3); await P.garde();
    const av = await ev("[REC.mine, REC.opp, store.get('rbt-mine'), store.get('rbt-opp'), REC.id]");
    await P.reload(); await tap("#dLast [data-rs]"); await wait("!!(REC && V && !working)");
    await P.concede(); await tap("#bRematch"); await wait(`!!(REC && REC.id !== '${av[4]}' && V && !working)`);
    const ap = await ev("[REC.mine, REC.opp, store.get('rbt-mine'), store.get('rbt-opp')]");
    ok(`Revanche après un BO1 repris : mêmes decks (${av[2]} contre ${av[3]}), dernier matchup gardé (${ap.slice(2).join(", ")})`, JSON.stringify(ap) === JSON.stringify(av.slice(0, 4)));
    // partie d'avant ce changement : le deck de Sehuy n'y est pas ; « Affronter Sehuy » s'ouvre au lieu d'un matchup inventé
    await P.jouer(2); await P.garde();
    const id = await ev("REC.id"); await P.pg.close();
    { const p2 = await P.ctx.newPage(); await p2.goto(URL0.replace("train.html", "img/index.json")); await p2.evaluate(i => { const a = JSON.parse(localStorage.getItem("rbt-games")); delete a[i].ok; localStorage.setItem("rbt-games", JSON.stringify(a)); localStorage.removeItem("rbt-live"); }, id); await p2.close(); }
    await P.open(); await tap("#dLast [data-rs]"); await wait("!!(REC && V && !working)"); await P.concede(); await tap("#bRematch"); await P.vu("!!$('bStart')");
    ok("Revanche d'une partie sans le deck de Sehuy : « Affronter Sehuy » s'ouvre, dernier matchup intact", await ev(`!!$('bStart') && REC.id === '${id}' && store.get('rbt-mine') === 'leblanc-iq5' && store.get('rbt-opp') === ${YI}`));
    return P;
  },
  async clavier() {
    const P = DER.clavier = await page(), { ev, wait } = P, K = k => P.pg.keyboard.press(k);
    await P.bo1(4); await wait("!!$('bKeep')");
    await K("Enter"); ok("Entrée à la main de départ : la main est gardée", await P.vu("!$('bKeep')"));
    await P.principale();
    const voir = "(()=>{ V.seen = [{ t: 'Cartes révélées', cards: [V.st.p[0].leg.n] }]; SEENX = null; mode = null; decorate(); })()", pos = "JSON.stringify([V.st.t, V.dec, REC.moves.length])";   // un coup joué s'ajoute à REC.moves dans la touche même
    await ev(voir); await wait("!!$('bSeenOk')"); let p0 = await ev(pos);
    await K("Space"); const f1 = await P.vu("!$('bSeenOk')"); await P.idle();
    ok("Espace ferme d'abord les cartes révélées, sans finir le tour", f1 && await ev(pos) === p0);
    await ev(voir); await wait("!!$('bSeenOk')"); p0 = await ev(pos); await K("Enter"); const f2 = await P.vu("!$('bSeenOk')"); await P.idle();
    ok("Entrée valide aussi « OK »", f2 && await ev(pos) === p0);
    await P.pg.waitForTimeout(500); const n = await ev("REC.moves.length"); await K("Space");   // 500 ms au moins : passé le délai du double appui
    ok("Espace ensuite : le tour se termine", await P.vu(`REC.moves.length > ${n}`));
    await P.idle(); await P.concede(); const id = await ev("REC.id"); await P.pg.waitForTimeout(500); await K("Enter");
    ok("Entrée à l'écran de fin : le bouton principal (Revanche)", await P.vu(`REC.id !== '${id}' && !working`));
    await ev("openKeys()"); const t = await ev("$('mbox').textContent");
    ok("la liste des raccourcis dit ce que font Espace et Entrée", /cartes révélées/.test(t) && /main de départ/.test(t) && /écran de fin/.test(t));
    return P;
  },
  async passer() {
    const P = DER.passer = await page({ init: { "rbt-autopass": "0" } }), { ev, wait } = P, K = k => P.pg.keyboard.press(k);
    await P.bo1(4); let vu = false;
    // L'horloge de la page (Date.now) est tenue par le robot : elle n'avance que de ce qu'il dit, quelle que soit la charge de la machine.
    // Avancée de 10 s avant « Passer » : la garde ne tient que si la page note l'heure au moment où elle rend la main.
    await ev("(()=>{ window.__h = Date.now(); Date.now = () => __h; window.__e = 0; addEventListener('keydown', () => __e++); })()");
    const espace = async ms => { const e = await ev(`(__h += ${ms}, __e)`); await K("Space"); await wait(`__e > ${e}`); };   // rendue une fois la touche traitée
    for (let i = 0; i < 60 && !vu; i++) {
      await P.principale(); const t = await ev("V.st.t");
      if (!await ev("V.dec.options.some(o => o.k === 'play')")) { await ev("choose(V.dec.options.find(o => o.k === 'end').i)"); continue; }
      await ev("choose(V.dec.options.find(o => o.k === 'play').i)"); await P.idle();
      while (await ev("!!V.ask")) { await ev("answer(0)"); await P.idle(); }
      if (!await ev(`V.winner == null && V.st.t === ${t} && V.st.tp === MEP && $('bMain').textContent === 'Passer' && !$('bMain').disabled`)) continue;
      const p = await ev("REC.moves.length"); await espace(10000); await wait(`REC.moves.length > ${p}`); await P.idle();
      if (!await ev("$('bMain').textContent === 'Terminer le tour' && !$('bMain').disabled")) continue;
      const n = await ev("REC.moves.length"), suite = `REC.moves.length > ${n} || V.st.t !== ${t} || V.st.tp !== MEP`; vu = true;   // choose ajoute le coup dans la touche même
      const r0 = await ev("__h - handT"); await espace(399);
      ok(`double appui sur « Passer » (tour ${t}) : le tour continue, 399 ms après la main rendue`, r0 === 0 && !await ev(suite));
      await espace(1); ok("un appui après 400 ms termine le tour", await P.vu(suite));
    }
    ok("la situation « Passer » puis « Terminer le tour » a été jouée", vu);
    return P;
  },
  async sideboard() {
    const P = DER.sideboard = await page(), { ev, wait, tap } = P;
    await ev("store.set('rbt-mine', 'leblanc-iq5'); store.set('rbt-opp', 'akali-g2')");
    await P.setup("#sBo3"); await ev("$('sLvl').value = '1'"); await tap("#bStart"); await P.prep(); await P.jouer(1); await P.concede();
    await tap("#bNextGame"); await wait("!!$('sbKeep')");
    const [o1, o2, i1, i2] = await ev("[...[...document.querySelectorAll('[data-sbp=out]')].slice(0, 2), ...[...document.querySelectorAll('[data-sbp=inn]')].slice(0, 2)].map(x => x.dataset.n)");
    const clic = (k, n) => tap(`[data-sbp="${k}"][data-n="${n}"]`), etat = "JSON.stringify([SB.out, SB.inn])";
    await clic("out", o1); await clic("out", o2); await clic("inn", i1); await clic("inn", i2);
    const e0 = await ev(etat), d0 = await ev("MATCH.mine");
    await P.pg.keyboard.press("Escape"); await wait("$('modal').hidden"); await tap("#bNextGame"); await wait("!!$('sbKeep')");
    ok("sideboard fermé par Échap puis rouvert : les 2 échanges sont là", await ev(etat) === e0 && await ev("cnt(SB.out)") === 2);
    await tap("#sbOk"); await wait("!!document.querySelector('[data-pbf]')");
    ok("préparation : bouton « Modifier le sideboard »", await ev("!!$('pSide')")); await P.shot("sideboard-prep-1400");
    // rechargement entre les deux : les échanges validés se modifient toujours
    await P.reload(); await tap("#dLast [data-rm]"); await wait("!!document.querySelector('[data-pbf]')");
    await tap("#pSide"); await wait("!!$('sbKeep')");
    ok("« Modifier » après un rechargement : la liste d'avant et les 2 échanges", await ev(etat) === e0);
    await tap(`[data-sbm="out"][data-n="${o2}"]`); await tap(`[data-sbm="inn"][data-n="${i2}"]`); await tap("#sbOk"); await wait("!!document.querySelector('[data-pbf]')");
    const swap = await ev(`(async()=>{ const base = engineDeck('leblanc-iq5'), x = await J(T.match_swap(JSON.stringify(base), JSON.stringify([${JSON.stringify(o1)}]), JSON.stringify([${JSON.stringify(i1)}]), null)), s = d => JSON.stringify([d.main, d.sideboard].map(l => [...l].sort())); return s(x) === s(MATCH.deck) && s(x) === s(JSON.parse(MATCH.mine)); })()`);
    ok("un échange annulé puis validé : le deck a exactement l'échange restant", swap);
    await tap("#pSide"); await tap("#sbKeep"); await wait("!!document.querySelector('[data-pbf]')");
    ok("« Garder le deck » après « Modifier » : la liste d'avant revient", await ev("MATCH.mine") === d0);
    await P.prep(); ok("la manche 2 se lance", await ev("REC.match.game === 2"));
    return P;
  },
  async side() {
    const P = DER.side = await page(), { ev, wait, tap } = P;
    await ev(`(()=>{ const p = CAT.presets.find(x => x.key === 'akali_lovestorm_manila-showdown_6th'), d = fromEngine(p.deck, 'Akali Love'); d.id = slug(d.name); MYDECKS[d.id] = d; persist(d.id); })()`);
    const guide = await ev(`fetch('plans/guide_akali_chateauroux.md').then(r => r.text())`), R = {};
    for (const s of guide.split(/\n(?=## )/)) { const l = /\*\*Side\*\* : (.*)/.exec(s); if (l) R[s.slice(3, s.indexOf("\n")).trim()] = l[1]; }
    const att = t => { const o = { "+": {}, "-": {} }; for (const m of t.matchAll(/([+-])(\d+) ([^[(]*?)(?=\s*(?:\[|\(|, [+-]| \/ |\.|$))/g)) o[m[1]][m[3].trim()] = +m[2]; return o; };
    const bad = []; let n = 0;
    for (const [lg, txt] of Object.entries(R)) {
      await ev(`splOpen(CAT.legends.find(l => l.n.toLowerCase() === ${JSON.stringify(lg.toLowerCase())}).n, 'akali-love')`);
      await wait("!!$('splGuide') && !$('splGuide').hidden", 30000).catch(() => {});
      if (!await ev("!!$('splGuide') && !$('splGuide').hidden")) { bad.push(lg + " : pas de bouton"); break; }
      await tap("#splGuide"); await wait("/valide ✓|rouge|403/.test($('splStat').textContent)", 30000).catch(() => {});
      const a = att(txt), g = await ev("({ o: SPL.out, i: SPL.in, note: $('splNote').value, dep: $('splNote').scrollHeight - $('splNote').clientHeight, st: $('splStat').textContent, w: store.get('rbt-sideplans') })"), S = x => JSON.stringify(Object.entries(x).sort());
      if (S(g.o) !== S(a["-"]) || S(g.i) !== S(a["+"])) bad.push(`${lg} : ${JSON.stringify([g.o, g.i])}`);
      if (!/deck valide ✓/.test(g.st)) bad.push(`${lg} : ${g.st}`);
      if (!g.note.includes(txt)) bad.push(lg + " : texte du guide absent de la note"); if (g.dep > 0) bad.push(`${lg} : note coupée de ${g.dep} px`); if (g.w && g.w !== "{}") bad.push(lg + " : enregistré sans validation");
      if (!n) await P.shot("side-guide-1400"); n++;
    }
    ok(`« Partir du guide » : ${n} légendes, mêmes cartes que le guide, deck valide, marques et conditions dans la note, rien d'enregistré${bad.length ? " : " + bad.slice(0, 3).join(" | ") : ""}`, n === 18 && !bad.length);
    if (n) { await tap("#splSave"); await wait("!!store.get('rbt-sideplans')"); }
    // bouton absent : la page a fini de lire le guide (sa lecture part avant celle-ci) ; sans cette fonction, pas de bouton du tout
    const lu = lg => ev(`(async()=>{ if (typeof gpSideSeed === "function") await gpSideSeed(${JSON.stringify(lg)}); await sleep(0); })()`);
    await ev("splOpen(SPL.lg, 'akali-love')"); await lu(await ev("SPL.lg"));
    ok("plan enregistré : « Partir du guide » n'est plus proposé", n > 0 && await ev("!$('splGuide') || $('splGuide').hidden"));
    await ev("splOpen('Akali, Rogue Assassin', 'akali-love')"); await lu("Akali, Rogue Assassin");
    ok("légende absente du guide : pas de bouton", await ev("!$('splGuide') || $('splGuide').hidden"));
    return P;
  },
  async importe() {
    const P = DER.importe = await page(), { ev, wait, tap } = P;
    await ev(`(async()=>{ const p = CAT.presets.find(x => x.key === 'akali-g2'); DK = { ...blankDeck(), ...fromEngine(p.deck, 'Mon Akali'), id: '' }; dkMark(); hideMenu(); await openDecks(); await saveDeck();
      const d = MYDECKS['mon-akali'], o = Object.keys(d.main)[0], i = Object.keys(d.sideboard)[0]; store.set('rbt-sideplans', JSON.stringify({ 'mon-akali': { 'LeBlanc, Deceiver': { out: { [o]: 1 }, in: { [i]: 1 }, note: 'n', sig: splSig(d), t: '' } } })); })()`);
    const liste = await ev(`(()=>{ const d = JSON.parse(JSON.stringify(DK)), o = Object.keys(d.main).find(n => d.main[n] > 1), i = Object.keys(d.main).find(n => n !== o && d.main[n] < 3); d.main[o]--; d.main[i]++; window.__o = o; return exportText(d); })()`);
    await ev(`$('dkImp').click()`); await wait("!!$('dkTxt')"); await P.pg.fill("#dkTxt", liste); await tap("#dkGo"); await wait("!!$('impOk')"); await P.shot("import-maj-1400");
    const btn = await ev("!!$('impUp') && $('impUp').textContent"); ok(`import : bouton « ${btn} »`, /Mettre à jour « Mon Akali »/.test(btn || ""));
    if (btn) await tap("#impUp"); else await tap("#impOk");
    ok("rien n'est enregistré avant « Enregistrer »", await ev("dkDirty() && MYDECKS['mon-akali'].main[__o] > DK.main[__o]"));
    await tap("#dkSave"); await wait("!dkDirty()");
    ok("après « Enregistrer » : un seul deck, 2 versions, plan de side présent et « à revoir »", await ev(`Object.keys(MYDECKS).length === 1 && dkhAll()['mon-akali'].length === 2 && splAll()['mon-akali']['LeBlanc, Deceiver'].sig !== splSig(MYDECKS['mon-akali'])`));
    // le même deck reçu par lien
    const lien = async () => { const h = await ev(`(async()=>{ const d = JSON.parse(JSON.stringify(MYDECKS['mon-akali'])); d.main[__o]++; return "#deck=" + await packLink(deckLinkObj(d)); })()`); await ev("(()=>{ dkMark(); linkOpen.last = ''; })()"); await ev(`location.hash = ${JSON.stringify(h)}`); await wait("linkOpen.last === 'deck' && !$('deckView').hidden && !!DK"); return P.vu("!!$('lkUp') && !!$('lkNew')"); };
    const c = await lien(); ok("lien au nom déjà pris : mettre à jour ou garder les deux", c);
    if (c) { await tap("#lkNew"); ok("« Garder les deux » : le deck reçu porte un autre nom, rien d'écrasé", await ev("DK.name === 'Mon Akali (lien)' && !DK.id")); await lien(); await tap("#lkUp"); await tap("#dkSave"); await wait("!dkDirty()"); }
    ok("« Mettre à jour » par lien : un seul deck, 3 versions", await ev("Object.keys(MYDECKS).length === 1 && dkhAll()['mon-akali'].length === 3"));
    return P;
  },
  async tournoi() {
    const P = DER.tournoi = await page({ init: { "rbt-tourn": "3" } }), { ev, wait, tap } = P, lv = () => ev("$('sLvl').value + '/' + $('sLvlNo').textContent");
    await P.setup(); const n1 = await lv(); await tap("#sTour"); const n2 = await lv(); await tap("#sBo3"); const n3 = await lv();
    ok(`niveau par défaut : BO1 ${n1}, Tournoi ${n2}, BO3 ${n3}`, n1 === "6/6" && n2 === "10/10" && n3 === "6/6");
    await tap("#sTour"); await tap('[data-lvl="1"]'); await tap("#bStart"); await P.prep();
    ok("le niveau choisi en Tournoi est gardé à part", await ev("tourGet().lvl === '1' && store.get('rbt-nivt') === '1' && !store.get('rbt-niv')"));
    await P.jouer(1); await P.concede(); await ev("matchPrep()"); await wait("!!$('sbKeep') || !!document.querySelector('[data-pbf]')"); if (await ev("!!$('sbKeep')")) await tap("#sbKeep"); await P.prep(); await P.jouer(1); await P.concede();
    await wait("tourGet().r[0].res === 'l'");
    await ev("showMenu('main')"); await ev("dashGames()"); ok("ronde finie, table encore là : le tournoi est à l'accueil", /Ronde 2 sur 3 · 0-1/.test(await ev("$('dLast').textContent")));   // dashGames : accueil complet
    await P.reload(); await ev("dashGames()"); const c = await ev("$('dLast').textContent"); await P.shot("accueil-tournoi-1400");
    ok(`après un rechargement : « ${c.slice(0, 70)} »`, /Ronde 2 sur 3 · 0-1/.test(c));
    if (await ev("!!document.querySelector('#dLast [data-m=tour]')")) { await tap("#dLast [data-m=tour]"); await tap("#tGo"); await wait("!!document.querySelector('[data-pbf]')"); ok("deux clics lancent la ronde suivante", await ev("tourGet().r.length === 2 && MATCH.tour.k === 1")); }
    await P.reload(); await ev("store.set('rbt-nivt', '9')"); await P.setup("#sTour"); ok("tournoi en cours : son niveau est montré", await lv() === "1/1");
    // une partie BO1 interrompue plus récente reste proposée, le tournoi à côté
    await P.bo1(8); await P.jouer(2); await P.garde(); await P.reload(); await wait("!!document.querySelector('#dLast [data-rs]')");
    ok("partie interrompue plus récente : proposée d'abord, le tournoi à côté", await ev("!!document.querySelector('#dLast [data-m=tour]')")); await P.shot("accueil-tournoi-partie-1400");
    const sv = await ev(`(async()=>{ store.set('rbt-nivt', '9'); const o = await bkData(), d = o.data || o, x = bkParse(JSON.stringify(o)).data; localStorage.removeItem('rbt-nivt'); return [d['rbt-nivt'], (await bkPlan(x)).out['rbt-nivt']]; })()`);
    ok(`le niveau du tournoi est dans la sauvegarde et la restauration (${sv})`, sv[0] === "9" && sv[1] === "9");
    await ev("tourOpen()"); await tap("#tStop"); await tap("#tYes"); await wait("!tourGet()"); await ev("closeModal(); showMenu('main')"); await ev("dashGames()");
    ok("tournoi abandonné : plus rien à l'accueil", !/Tournoi/.test(await ev("$('dLast').textContent")));
    return P;
  },
  async pc() {   // le script ajouté par riftbound/pc/serveur.py, joué dans un vrai navigateur
    const js = /SCRIPT = """<script>\n([\s\S]*?)<\/script>/.exec(readFileSync(new URL("../pc/serveur.py", import.meta.url), "utf8"))[1];
    const P = DER.pc = await page(), { ev } = P, lance = async o => ev(`(()=>{ const o = ${JSON.stringify(o)}; if (o) { localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); } new Function(${JSON.stringify(js)})(); return localStorage.getItem("rbt-niv"); })()`);
    const a = await lance({}), b1 = await lance({ "rbt-mine": "x", "rbt-niv": "8" }); await ev("localStorage.setItem('rbt-niv', '8')"); const b2 = await lance(null), c = await lance({ "rbt-mine": "x", "rbt-niv": "5" });
    ok(`version PC : premier lancement ${a} ; installation au niveau 8 : ${b1} une fois, puis 8 rechoisi reste ${b2} ; niveau 5 reste ${c}`, a === "10" && b1 === "10" && b2 === "8" && c === "5");
    const d = await lance({}); await ev("localStorage.setItem('rbt-niv', '8')"); ok(`version PC : 8 choisi après le premier lancement (${d}) est respecté`, await lance(null) === "8");
    ok("site : aucun niveau imposé", await ev("!/pc-niv10/.test(document.documentElement.innerHTML)"));
    return P;
  },
  async vitesse() {
    const P = DER.vitesse = await page(), { ev, wait } = P, tour = async () => { await P.bo1(4, 1, 1); await wait("!!V.ask"); await ev("(()=>{ __p = []; })()"); await ev("answer([])"); await P.idle(); return ev("__p"); };
    // pauses demandées par la boucle de Sehuy (sleep, dans pump), pas la durée du tour : le temps de calcul dépend de la machine
    await ev(`(()=>{ const s = setTimeout; window.__p = []; window.setTimeout = (f, ms, ...a) => { if (/at sleep .*\\n\\s*at (pause .*\\n\\s*at )?(async )?pump /.test(new Error().stack)) __p.push(ms); return s(f, ms, ...a); }; })()`);
    const n = await tour(); await ev("showMenu('reglages')"); await wait("!!$('menu').querySelector('.regcols')");
    const la = await ev("!!$('menu').querySelector('#setVit')"); ok("réglage « Vitesse de Sehuy » dans les Réglages", la); await P.shot("reglages-1400");
    if (la) await P.pg.selectOption("#menu #setVit", "1");
    const r = await tour(), tot = l => Math.round(l.reduce((x, y) => x + y, 0));
    ok(`même tour de Sehuy, ${n.length} pauses : normale ${tot(n)} ms, rapide ${tot(r)} ms (trois fois moins, chacune)`, tot(n) > 0 && r.length === n.length && r.every((x, i) => Math.abs(x - n[i] / 3) < .01));
    await P.reload(); ok("la vitesse est gardée après un rechargement", await ev("SET.vit === true"));
    return P;
  },
};
// ---------- téléphone : tailles et textes, en français et en anglais
for (const en of [false, true]) PARTIES["telephone" + (en ? "-en" : "")] = async () => {
  const P = await page({ mob: true, lang: en ? "?lang=en" : "" }), { ev, wait, tap } = P, L = en ? "anglais" : "français", s = en ? "en" : "fr";
  await ev("showMenu('pick')"); await P.calme(); await P.shot(`pick-${s}-360`);
  const nm = await ev("[...document.querySelectorAll('.pick .vnm')].map(x => [x.textContent, x.scrollWidth - x.clientWidth])"), dbl = nm.filter((x, i) => nm.findIndex(y => y[0] === x[0]) !== i);
  ok(`${L} : aucune légende en double dans « Choisir mon deck » (${dbl.map(x => x[0]).join(", ") || "aucune"})`, nm.length > 10 && !dbl.length);
  const co = nm.filter(x => /^(Bladesman|Master)/.test(x[0])); ok(`${L} : leurs noms entiers (${co.map(x => x[0]).join(", ")})`, co.length === 2 && co.every(x => x[1] <= 0));
  await ev("showMenu('reglages')"); await P.calme(); await P.shot(`reglages-${s}-360`);
  const cur = await ev("[...$('menu').querySelectorAll('input[type=range]')].filter(x => x.offsetWidth).map(x => x.getBoundingClientRect().height)");
  ok(`${L} : curseurs des Réglages à 44 px (${cur})`, cur.length > 1 && cur.every(h => h >= 44));
  await P.setup(); await P.calme(); await P.shot(`affronter-${s}-360`);
  const x = await ev("(r => [Math.round(r.width), Math.round(r.height)])($('mClose').getBoundingClientRect())"); ok(`${L} : croix de fermeture ${x.join(" × ")} px`, x[0] >= 44 && x[1] >= 44);
  await tap(".vpad.p1 .vpart"); await wait("!!document.querySelector('.vs.choix')"); await P.calme(); await P.shot(`grille-${s}-360`);
  // largeur vraie du texte (Range) contre la place entre les marges : scrollWidth arrondit au pixel et cachait « Bladesm… »
  const large = "[...document.querySelectorAll('.vtile .vnm')].filter(x => x.getClientRects().length && /Yi|Bladesman|^Master$|Tempered/.test(x.textContent)).map(x => { const r = document.createRange(), c = getComputedStyle(x); r.selectNodeContents(x); return [x.textContent, r.getBoundingClientRect().width, x.getBoundingClientRect().width - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight), parseFloat(c.fontSize)]; })", dit = l => l.map(y => `${y[0]} ${y[1].toFixed(1)} / ${y[2].toFixed(1)}`).join(", ");
  await ev("document.fonts.ready.then(() => 0)"); const g = await ev(large);
  ok(`${L} : les deux Master Yi distincts et entiers dans la grille (${dit(g)})`, g.length === 2 && g[0][0] !== g[1][0] && g.every(y => y[1] <= y[2] && y[3] >= 9));
  const serres = []; for (let w = 329; w <= 412; w++) { await P.pg.setViewportSize({ width: w, height: 740 }); const q = await ev(large); if (q.length !== 2 || q.some(y => y[1] > y[2] || y[3] < 9)) serres.push(`${w} : ${dit(q)}`); }
  await P.pg.setViewportSize({ width: 360, height: 740 }); ok(`${L} : entiers à chaque largeur de 329 à 412 px, texte d'au moins 9 px (${serres.length} largeur(s) coupée(s) ${serres.slice(0, 3).join(" ; ")})`, !serres.length);
  await ev("closeModal()"); await P.bo1(7); await wait("!!$('bKeep')"); await P.calme(); await P.shot(`mulligan-${s}-360`);
  const h = await ev("[$('fbar').querySelector('.mtitre').getBoundingClientRect().top, $('fbar').getBoundingClientRect().top]"); ok(`${L} : titre de la main de départ visible (haut ${Math.round(h[0])}, scène ${Math.round(h[1])})`, h[0] >= h[1]);
  await P.jouer(2); await ev("RECAP = [{ k: 'ai', t: 'LeBlanc joue' }]; recapRender(V)");
  const barre = async (n, js) => { await ev(js); await P.calme(); await P.shot(`barre-${n}-${s}-360`);
    const m = await ev("[[...$('mTurn').children].map(x => [x.textContent, x.scrollWidth, x.clientWidth, Math.round(x.getBoundingClientRect().right)]), Math.round($('mTurn').getBoundingClientRect().right), !$('recapChip').hidden, document.querySelector('.topbar').scrollWidth <= document.querySelector('.topbar').clientWidth]");
    ok(`${L}, ${n} : tour et score entiers (${m[0].map(y => y.slice(0, 3).join(" ")).join(" · ")}), pastille ${m[2] ? "affichée" : "absente"}`, m[0].every(y => y[1] <= y[2] && y[3] <= m[1] + 1) && m[3]); };
  await barre("adverse", "mTurn({ ...V, st: { ...V.st, tp: 1, t: 12, pts: [7, 7] } })"); await barre("fin", "mTurn({ ...V, winner: 1 })");
  await P.pg.setViewportSize({ width: 329, height: 685 }); await barre("adverse-329", "mTurn({ ...V, st: { ...V.st, tp: 1, t: 12, pts: [7, 7] } })"); await P.pg.setViewportSize({ width: 360, height: 740 });
  await P.garde(); await ev("showMenu('games')"); await wait("!!document.querySelector('.gligne [data-rs]')"); await P.calme(); await P.shot(`parties-${s}-360`);
  const l = await ev("(()=>{ const t = document.querySelector('.gligne:has([data-rs]) .gvs .t'), r = document.createRange(); r.selectNodeContents(t); return [t.textContent, new Set([...r.getClientRects()].map(q => Math.round(q.top))).size, document.documentElement.scrollWidth <= innerWidth]; })()");
  ok(`${L} : « ${l[0]} » sur ${l[1]} ligne(s) dans la partie en cours`, l[1] <= 2 && l[2]);
  if (en) { const t = await ev("(()=>{ const d = document.createElement('div'); d.textContent = 'Partie non finie 0-4'; document.body.append(d); return new Promise(r => setTimeout(() => { const x = d.textContent; d.remove(); r(x); }, 300)); })()"); ok(`anglais : « Partie non finie 0-4 » devient « ${t} »`, t === "Unfinished game 0-4"); }
  return P;
};
// trois parties à la fois : le robot reste court
const file = Object.keys(PARTIES).filter(n => !SEUL.length || SEUL.includes(n));
await Promise.all([0, 1, 2].map(async () => { for (let n; (n = file.shift());) { try { const P = await PARTIES[n](); ok(`${n} : aucune erreur JavaScript ${P.errs.slice(0, 2).join(" | ")}`, !P.errs.length); await P.ctx.close(); } catch (e) { ok(`${n} : ${String(e.message).split("\n").slice(0, 6).join(" / ")} ${(String(e.stack).match(/verif_parcours\.mjs:\d+/g) || []).join(" ")}`, false); if (DER[n]) await DER[n].shot(`echec-${n}`).catch(() => {}); } } }));
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "tout est OK");
process.exit(fails ? 1 : 0);
