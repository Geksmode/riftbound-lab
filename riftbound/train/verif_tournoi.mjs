import { existsSync } from "node:fs";
import { ouvrePlus } from "./robot_plus.mjs";
// Robot « tournoi » (2026-12-21) : recherche tolérante, import (aperçu, rien remplacé si rien reconnu, aller-retour),
// Mes decks (dupliquer, tri, comparer, cartes bannies), plans de side (contrôle, liste changée, BO3), plans de jeu (menu
// et mulligan), fiche imprimable. Ordinateur 1400×900 (souris) puis téléphone 393×851 (toucher simulé). Sur ordinateur le
// plan de side est appliqué après une vraie manche 1 ; sur téléphone l'écran de sideboard est ouvert directement.
// Usage : (cd build && python3 -m http.server 8824 &) ; node verif_tournoi.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8824";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };

async function run(phone) {
  const tag = phone ? "393" : "1400";
  console.log(`\n=== ${tag} ${phone ? "(téléphone, toucher simulé)" : "(ordinateur, souris)"} ===`);
  const ctx = await b.newContext(phone ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s);
  // téléphone : la liste du deck est repliée en bandeau, on la déplie avant d'y toucher
  const sheet = async s => { if (/^#dk(Name|Save|Del|Side|Vers|Print|Play|Hand|Un)/.test(s)) await ev("(()=>{const x=document.getElementById('dkSheet'); if (x && x.getBoundingClientRect().width && !x.closest('.open')) x.click()})()"); };
  const tap = async s => { await sheet(s); await ouvrePlus(pg, s, phone); await pg.locator(s).first().scrollIntoViewIfNeeded(); return phone ? pg.tap(s) : pg.click(s); };
  const waitFor = async (s, ms = 45000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  const noHScroll = () => ev("document.documentElement.scrollWidth <= innerWidth + 1 && (document.getElementById('modal').hidden || $('mbox').scrollWidth <= $('mbox').clientWidth + 1)");
  const shot = n => pg.screenshot({ path: `${OUT}/${n}-${tag}.png` });
  const close = () => ev("closeModal()");
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await waitFor("(()=>{const x=document.querySelector('#menu .mitem[data-m=new]');return x&&!x.disabled&&!!CAT&&!CHKLATER})()", 90000);

  // ---------- recherche tolérante
  await tap("#rail [data-rail=mydecks]"); await tap("#menu [data-m=deck]"); await waitFor("!!document.getElementById('dkSave')");
  const search = async q => { await pg.fill("#dkQ", q); return ev("[...document.querySelectorAll('.dkgrid [data-add]')].map(x => x.dataset.add)"); };
  let r = await search("kaisa"); ok(`« kaisa » trouve les Kai'Sa (${r.slice(0, 2).join(" ; ")})`, r.length > 0 && r[0].startsWith("Kai'Sa"));
  r = await search("rek sai"); ok(`« rek sai » trouve Rek'Sai (${r[0]})`, r.length > 0 && /^Rek'[Ss]ai/.test(r[0]));
  r = await search("blitz impassive"); ok(`« blitz impassive » : ${r.join(" ; ")}`, r[0] === "Blitzcrank, Impassive");
  r = await search("gear kill"); ok(`« gear kill » : des cartes (${r.length})`, r.length > 0 && await ev(`CAT.by[${JSON.stringify(r[0])}] && [...document.querySelectorAll('.dkgrid [data-add]')].every(x => /kill/i.test(CAT.by[x.dataset.add].tx + x.dataset.add))`));
  r = await search("defy"); ok("« defy » : le nom exact en premier", r[0] === "Defy");
  await pg.fill("#dkQ", "");
  await ev("openFind()"); await waitFor("!!document.getElementById('fdQ')"); await pg.fill("#fdQ", "zhonyas");
  await waitFor("document.querySelectorAll('#fdRes [data-fd]').length > 0");
  ok("Ctrl+K « zhonyas » (sans apostrophe) trouve Zhonya's Hourglass", await ev("document.querySelector('#fdRes .nm').textContent === \"Zhonya's Hourglass\""));
  await close();

  // ---------- import
  await pg.selectOption("#dkLoad", "akali-g2");
  const before = await ev("dkSig(DK)");
  await tap("#dkImp"); await pg.fill("#dkTxt", "bonjour\nrien du tout"); await tap("#dkGo");
  ok("import sans aucune carte reconnue : pas de bouton « Remplacer », deck intact", await ev("!document.getElementById('impOk') && /Aucune carte/.test($('impSum').textContent)") && await ev("dkSig(DK)") === before);
  await pg.fill("#dkTxt", ""); await tap("#dkGo");
  ok("import vide : rien n'est remplacé", await ev("!document.getElementById('impOk')") && await ev("dkSig(DK)") === before);
  await pg.fill("#dkTxt", "Legend: Akali - Rogue Assassin\nChampion: Akali - Deadly Weapon\nMain Deck (40)\n3x Falling Star (OGN-001)\nZhonya’s Hourglass x2\n2 Discipline\nAkali\n1 Carte Inventée\nSB: 2 Defy\nSide Deck:\n1 Block\nSide:\n1 Back Off");
  await tap("#dkGo");
  ok("aperçu : 13 cartes reconnues, 2 lignes signalées (dont « Akali » ambigu), deck pas encore touché",
    await ev("/^13 cartes reconnues/.test($('impSum').querySelector('.t').textContent) && $('impMiss').querySelectorAll('div.small').length === 2 && /ambigu/.test($('impMiss').textContent) && /Carte Inventée/.test($('impMiss').textContent)") && await ev("dkSig(DK)") === before);
  await shot("import-apercu");
  await tap("#impOk");
  ok("remplacer : légende, champion, quantités et sideboard lus", await ev("DK.legend === 'Akali, Rogue Assassin' && DK.champion === 'Akali, Deadly Weapon' && DK.main['Falling Star'] === 3 && DK.main[\"Zhonya's Hourglass\"] === 2 && DK.sideboard.Defy === 2 && DK.sideboard.Block === 1 && DK.sideboard['Back Off'] === 1"));
  const rt = await ev("(() => { const bad = []; for (const p of CAT.presets) { const d = fromEngine(p.deck, p.name), x = importText(exportText(d)); if (x.miss.length || dkhSig(dkhBody(x.deck)) !== dkhSig(dkhBody(d))) bad.push(p.key); } return { n: CAT.presets.length, bad }; })()");
  ok(`export puis import : même deck (champion compris) pour les ${rt.n} decks de référence` + (rt.bad.length ? " ; différents : " + rt.bad.slice(0, 3).join(", ") : ""), rt.bad.length === 0);

  // ---------- Mes decks : deux decks, dupliquer, tri, comparaison, bannies
  await ev(`(() => { const d = fromEngine(CAT.presets.find(p => p.key === 'akali-g2').deck, 'Akali test'); d.updated = '2026-01-01T10:00:00Z';
    if (!cnt(d.sideboard)) d.sideboard = { Defy: 2, 'Long Sword': 2 };
    const z = { ...JSON.parse(JSON.stringify(d)), id: 'zed', name: 'Zed récent', updated: '2026-12-01T10:00:00Z' };
    MYDECKS = { [d.id]: d, zed: z }; persist(d.id, 'zed'); })()`);
  await ev("Promise.all(Object.values(MYDECKS).map(d => checkAsync(toEngine(d))))");
  await tap("#dkMenu"); if (await ev("MENUV !== 'main'")) await ev("menuRender('main')");
  await tap("#rail [data-rail=mydecks]");
  const order = () => ev("[...document.querySelectorAll('#menu [data-deck] .t')].map(x => x.textContent).join('|')");
  ok("tri par date : le plus récent d'abord", await order() === "Zed récent|Akali test");
  await pg.selectOption("#mdSort", "name");
  ok("tri par nom, gardé (rbt-decksort)", await order() === "Akali test|Zed récent" && await ev("localStorage.getItem('rbt-decksort') === 'name'"));
  ok("carte bannie signalée sur le deck", await ev("/Carte bannie : .*Zhonya/.test(document.querySelector('[data-deck=akali-test] .banx').textContent)"));
  await tap("[data-dup=akali-test]"); await waitFor("!!document.querySelector('[data-deck=akali-test-copie]')");
  ok("dupliquer : copie enregistrée, même liste", await ev("(() => { const a = JSON.parse(localStorage.getItem('rbt-decks')); return !!a['akali-test-copie'] && dkhSig(dkhBody(a['akali-test-copie'])) === dkhSig(dkhBody(a['akali-test'])); })()"));
  await ev("(() => { const d = MYDECKS['akali-test-copie']; d.main['Falling Star'] = (d.main['Falling Star'] || 0) - 1; d.main['Block'] = (d.main['Block'] || 0) + 2; persist(d.id); })()");
  await tap("[data-deck=akali-test] [data-cmp]"); await waitFor("!!document.getElementById('cmpA')");
  await pg.selectOption("#cmpB", "my:akali-test-copie");
  const cmp = await ev("document.querySelector('[data-zone=main]').innerText");
  ok(`comparer : +2 Block, −1 Falling Star (${cmp.replace(/\n/g, " ")})`, /\+2 Block/.test(cmp) && /−1 Falling Star/.test(cmp) && await ev("/Identique/.test(document.querySelector('[data-zone=runes]').textContent)"));
  ok("comparer : pas de défilement horizontal", await noHScroll());
  await shot("comparer"); await close(); await shot("mes-decks");
  ok("deck de référence banni marqué dans les listes (Akali G2)", await ev("/carte bannie/.test(presetLabel(CAT.presets.find(p => p.key === 'akali-g2')))"));

  // ---------- plans de side
  await tap("[data-deck=akali-test] [data-edit]"); await waitFor("!!document.getElementById('dkSide')");
  await tap("#dkSide"); await waitFor("!!document.getElementById('splLg')");
  await pg.selectOption("#splLg", "LeBlanc, Deceiver");
  const [o1, i1] = await ev("[document.querySelector('[data-spp=out]').dataset.n, document.querySelector('[data-spp=in]').dataset.n]");
  await tap(`[data-spp=out][data-n="${o1}"]`);
  await waitFor("/autant de chaque côté/.test($('splStat').textContent)");
  ok("plan déséquilibré : « Enregistrer » bloqué", await ev("$('splSave').disabled"));
  await tap(`[data-spp=in][data-n="${i1}"]`);
  await pg.fill("#splNote", "Tuer Karthus <b>à vue</b>");
  await waitFor("!$('splSave').disabled && /deck valide/.test($('splStat').textContent)");
  await tap("#splSave");
  ok("plan enregistré sous rbt-sideplans", await ev(`(() => { const p = JSON.parse(localStorage.getItem('rbt-sideplans'))['akali-test']['LeBlanc, Deceiver']; return p.out[${JSON.stringify(o1)}] === 1 && p.in[${JSON.stringify(i1)}] === 1; })()`));
  ok("plan de side : pas de défilement horizontal", await noHScroll());
  await shot("plan-side"); await close();
  await ev(`(() => { const d = MYDECKS['akali-test']; d.main['Block'] = (d.main['Block'] || 0) + 1; })()`);
  await ev("splOpen('LeBlanc, Deceiver')");
  ok("liste changée : plan signalé « à revoir »", await ev("!!document.getElementById('splStale')"));
  await close();
  await ev("(() => { const d = MYDECKS['akali-test']; d.main['Block']--; if (!d.main['Block']) delete d.main['Block']; persist(d.id); })()");

  // ---------- fiche imprimable
  await tap("#dkPrint"); await waitFor("!!document.getElementById('f_name')");
  await pg.fill("#f_name", "Joueur Essai"); await pg.fill("#f_event", "Showdown");
  ok("fiche : nom affiché, total 40, bannies signalées", await ev("/Joueur Essai/.test($('fichePrev').textContent) && /champion compris\\) : 40/.test($('fichePrev').textContent) && [...$('fichePrev').querySelectorAll('.fwarn')].some(x => /bannies.*Zhonya/.test(x.textContent))"));
  await shot("fiche");
  ok("fiche : rien de tapé n'est enregistré", await ev("!JSON.stringify(localStorage).includes('Joueur Essai')"));
  await ev("window.dispatchEvent(new Event('beforeprint'))"); await pg.emulateMedia({ media: "print" });
  ok("impression : seule la fiche est visible", await ev("getComputedStyle($('modal')).display === 'none' && getComputedStyle($('printSheet')).display === 'block' && /Joueur Essai/.test($('printSheet').textContent)"));
  await shot("impression");
  if (!phone) { const pdf = await pg.pdf({ format: "A4" }); ok(`impression A4 : PDF produit (${Math.round(pdf.length / 1024)} Ko)`, pdf.length > 5000); }
  await pg.emulateMedia({ media: "screen" }); await ev("window.dispatchEvent(new Event('afterprint'))");
  ok("après impression : page remise en état", await ev("!document.getElementById('printSheet') && !document.body.classList.contains('printing')"));
  await close();

  // ---------- plans de jeu (menu)
  await tap("#dkMenu"); if (await ev("MENUV !== 'main'")) await ev("menuRender('main')");
  await waitFor("!CHKLATER");   // decks vérifiés : le menu se redessine alors une fois, on attend avant de toucher
  const loaded = () => ev("performance.getEntriesByType('resource').filter(x => x.name.includes('/plans/')).length");
  ok("aucune fiche chargée avant d'ouvrir « Plans de jeu », sauf le guide d'Akali, lu par son éditeur de side", await ev("performance.getEntriesByType('resource').filter(x => x.name.includes('/plans/') && !x.name.includes('guide_akali')).length") === 0);
  await tap("#rail [data-rail=train]"); await tap("#menu [data-m=plans]"); await waitFor("!!document.querySelector('[data-plan=akali-guide]') && !!document.getElementById('planLg')");
  const legend = n => phone ? pg.selectOption("#planLg", n) : tap(`[data-gplg="${n}"]`);   // liste déroulante au téléphone, colonne d'images sur ordinateur
  await legend("Nasus, Curator of the Sands"); await waitFor("/Nasus/.test((document.querySelector('[data-plan=akali-guide] h4') || {}).textContent || '')");
  ok("guide Akali d'après ban ouvert en premier, un adversaire à la fois", await ev("document.querySelectorAll('[data-plan=akali-guide] h4').length === 1 && document.querySelectorAll('#planLg option').length === 20"));
  ok("guide en images : Defy → Bellows Breath, side −/+, source en bas", await ev("(() => { const g = document.querySelector('.gppair'), n = x => [...x.querySelectorAll('.gpi')].map(y => y.dataset.card).join(); const t = g.querySelectorAll('.gptiles'); return n(t[0]) === 'Defy' && /Bellows Breath/.test(n(t[1])) && !!document.querySelector('.gpt.add') && !!document.querySelector('.gpt.cut') && /2026-12-22/.test(document.querySelector('.gpfoot').textContent); })()"));
  ok("guide : toutes les cartes ont une image", await ev("[...document.querySelectorAll('#planDoc .gpi')].every(x => x.getAttribute('style') || x.firstElementChild)"));
  if (!phone) { const v = pg.locator("#planDoc .gpi:not([style*='atlas/'])").first(); await v.hover(); ok("guide : au survol, la vignette garde son cadrage", await v.evaluate(x => !document.getElementById("zoom").hidden && zoomOf === x && getComputedStyle(x).backgroundSize === "cover")); await pg.mouse.move(0, 0); }
  ok("guide : pas de défilement horizontal", await noHScroll()); await shot("plans-guide");
  await pg.selectOption("#planSel", "akali-yi"); await waitFor("!!document.querySelector('[data-plan=akali-yi]')");
  ok("fiche Master Yi : date, source, plan de jeu", await ev("/2026-10-04/.test(document.querySelector('.phead').textContent) && /Source/.test(document.querySelector('.phead').textContent) && /Plan de jeu/.test($('planDoc').textContent)"));
  await pg.selectOption("#planSel", "akali-leblanc"); await waitFor("!!document.querySelector('[data-plan=akali-leblanc]')");
  ok("fiche LeBlanc : chiffres marqués, sections périmées et carte bannie (Zhonya) signalées", await ev("!!document.querySelector('.pmk.old') && !!document.querySelector('.pold') && /Zhonya/.test(document.querySelector('.phead .banx').textContent) && [...document.querySelectorAll('.pmk.ban')].some(x => /Zhonya/.test(x.textContent))"));
  ok("fiche : pas de défilement horizontal de la page", await noHScroll());
  await shot("plans-leblanc");
  await pg.selectOption("#planSel", "legendes"); await waitFor("!!document.getElementById('planLg') && !!document.querySelector('[data-plan=legendes]')");
  await legend("Irelia, Blade Dancer"); await waitFor("/Irelia/.test((document.querySelector('[data-plan=legendes] h4') || {}).textContent || '')");
  ok("plans par légende : la fiche choisie seulement", await ev("document.querySelectorAll('[data-plan=legendes] h4').length === 1"));
  await close();

  // ---------- mes plans de jeu : créer, partir du guide, garder, renommer (relus au mulligan plus bas)
  await ev("Promise.all(Object.values(MYDECKS).map(d => checkAsync(toEngine(d))))"); await ev("menuRender('mydecks')");   // decks vérifiés d'avance : le menu ne se redessine pas sous le toucher
  await tap("[data-gpdeck=akali-test]"); await waitFor("!!document.getElementById('gpSeed')");
  await tap("#gpSeed"); await waitFor("!!document.querySelector('[data-gpslot=t1]')");
  const plan = lg => ev(`(() => { const p = (JSON.parse(localStorage.getItem('rbt-plans') || '{}')['akali-test'] || {}); return ${lg ? `(p.vs || {})[${JSON.stringify(lg)}]` : "p.gen"} || null; })()`);
  ok("partir du guide : mulligan et tour 2 remplis avec des cartes du deck", await ev("(() => { const g = gpGet('akali-test', ''), d = MYDECKS['akali-test']; return g.mull.c.length > 0 && g.t2.n.length > 0 && [...g.mull.c, ...g.back.c, ...g.t1.c].every(x => gpHas(d, x[0])); })()"));
  await legend("LeBlanc, Deceiver"); await waitFor("/LeBlanc/.test(document.querySelector('#planDoc h4').textContent)"); await tap("#gpEdit");
  await tap("[data-gpslot=garde]"); await tap("#gpPool [data-gpadd=Defy]"); await tap("[data-gpslot=contre]");
  ok("cartes adverses proposées : celles des listes de LeBlanc", await ev("(() => { const l = [...document.querySelectorAll('#gpPool [data-gpadd]')].map(x => x.dataset.gpadd); return l.length > 10 && l.includes('Karthus, Eternal') && l.every(n => CAT.presets.some(p => p.deck.legend === 'LeBlanc, Deceiver' && [p.deck.champion, ...p.deck.main, ...(p.deck.sideboard || []), ...p.deck.battlefields].includes(n))); })()"));
  await pg.fill("#gpQ", "deathgr"); await tap("#gpPool [data-gpadd=Deathgrip]"); await tap("#gpPickOff");
  await pg.fill('[data-gpt="contre|0"]', "à vue"); await pg.fill("[data-gpn=plan]", "Marquer vite <b>et tenir</b>");
  ok("plan enregistré à chaque frappe (rbt-plans)", JSON.stringify(await plan("LeBlanc, Deceiver")) === JSON.stringify({ plan: { c: [], n: "Marquer vite <b>et tenir</b>" }, garde: { c: [["Defy", ""]], n: "" }, contre: { c: [["Deathgrip", "à vue"]], n: "" } }));
  ok("mon plan : pas de défilement horizontal", await noHScroll()); await shot("mon-plan-edit");
  await tap("#gpEdit"); ok("mon plan lu : texte échappé, note sous la carte, side repris du plan de side", await ev("document.querySelector('.gplead').textContent === 'Marquer vite <b>et tenir</b>' && /à vue/.test(document.querySelector('.gpt.vs').textContent) && !!document.querySelector('.gpsw .gpt.add')"));
  await tap("#gpEdit"); await tap("#gpSide"); await waitFor("!!document.getElementById('splBack')"); await tap("#splBack");
  ok("plan de side et retour au plan de jeu", await ev("!!document.querySelector('[data-gpslot=garde]')")); await tap("#gpEdit"); await shot("mon-plan"); await close();
  ok("deck renommé : ses plans de jeu suivent", await ev("(() => { MYDECKS['akali-bis'] = MYDECKS['akali-test']; const a = MYDECKS['akali-test']; delete MYDECKS['akali-test']; gpMove('akali-test', 'akali-bis'); const o = gpAll(), good = !!o['akali-bis'] && !o['akali-test']; MYDECKS['akali-test'] = a; delete MYDECKS['akali-bis']; gpMove('akali-bis', 'akali-test'); return good && !!gpAll()['akali-test']; })()"));

  // ---------- BO3 : mulligan « Plan contre », puis sideboard « Appliquer mon plan »
  await ev("menuRender('main')"); await tap("[data-m=new]"); await waitFor("!!document.getElementById('bStart')");
  await ev(`(() => { store.set('rbt-mine', 'my:akali-test'); store.set('rbt-opp', 'leblanc-iq5'); closeModal(); return setupForm(); })()`);
  await waitFor("!!document.getElementById('bStart') && $('sMine').value === 'my:akali-test' && $('sOpp').value === 'leblanc-iq5'");
  await tap("#sBo3"); await ev("$('sSeed').value = '12'"); await tap("#bStart");
  await waitFor("!!document.getElementById('pNext')");
  await tap("[data-pbf]"); await tap("#pNext"); await waitFor("!!document.getElementById('bLaunch')");
  if (await ev("!!document.querySelector('[data-pf]')")) await tap('[data-pf="1"]');
  await tap("#bLaunch"); await waitFor("!!document.getElementById('bPlan')");
  ok("mulligan : bouton « Plan contre LeBlanc »", await ev("$('bPlan').textContent === 'Plan contre LeBlanc'"));
  await shot("mulligan");
  await tap("#bPlan"); await waitFor("!!document.querySelector('#planDoc [data-plan=legendes]')");
  ok("plan au mulligan : matchup Akali contre LeBlanc puis plan de la légende adverse", await ev("!!document.querySelector('[data-plan=akali-guide]') && !!document.querySelector('[data-plan=akali-leblanc]') && /LeBlanc, Deceiver/.test(document.querySelector('[data-plan=legendes]').textContent)"));
  ok("mon plan au mulligan, avant les guides", await ev("(() => { const s = document.querySelector('#planDoc section'); return s.dataset.plan === 'mine' && /Marquer vite/.test(s.textContent) && !s.querySelector('textarea'); })()"));
  await shot("mulligan-plan"); await close();
  ok("fiche fermée : le mulligan est toujours là", await ev("!!document.getElementById('bKeep')"));
  await tap("#bKeep"); await waitFor("!!(V && !working && !(V.ask && V.ask.kind === 'mulligan'))");
  if (!phone) {
    // manche 1 jouée pour de vrai : je passe tout, l'IA gagne
    for (let i = 0; i < 1500; i++) {
      await waitFor("!!(V && !working)");
      if (await ev("V.winner !== null && V.winner !== undefined")) break;
      if (await ev("!!V.ask")) { await ev("pump(J(T.answer(JSON.stringify(0))))"); continue; }
      if (await ev("!!V.dec")) { await ev("choose((V.dec.options.find(o => o.k === 'end' || o.k === 'pass') || V.dec.options[0]).i)"); continue; }
      await pg.waitForTimeout(50);
    }
    await waitFor("!!(MATCH && MATCH.cur && MATCH.cur.done)");
    await ev("matchPrep()");
  } else { await ev("(async () => { MATCH.nx = await J(T.match_next(JSON.stringify(MATCH.st), MATCH.mine, MATCH.opp)); MATCH.nx.game = 2; sbOpen(); })()"); }
  await waitFor("!!document.getElementById('sbPlan')");
  ok("sideboard : le plan contre LeBlanc et sa note (texte échappé)", await ev("/LeBlanc/.test($('sbPlanBox').textContent) && $('sbPlanNote').textContent === 'Tuer Karthus <b>à vue</b>'"));
  await tap("#sbPlan");
  ok("« Appliquer mon plan » : échanges posés, modifiables, valides", await ev(`SB.out[${JSON.stringify(o1)}] === 1 && SB.inn[${JSON.stringify(i1)}] === 1 && !$('sbOk').disabled`));
  ok("sideboard : pas de défilement horizontal", await noHScroll());
  await shot("sideboard-plan");
  await tap("#sbOk"); await waitFor("!document.getElementById('sbOk')");
  ok("échanges validés : le deck du match a la carte entrée", await ev(`JSON.parse(MATCH.mine).main.includes(${JSON.stringify(i1)}) && JSON.parse(MATCH.mine).sideboard.includes(${JSON.stringify(o1)})`));
  if (!phone) {   // manche 3 : le plan déjà appliqué n'est pas appliqué deux fois
    await ev("sbOpen({ deck: MATCH.deck, game: 3, score: '', done: () => {} })");
    await tap("#sbPlan");
    ok("plan déjà appliqué : aucun échange de plus", await ev("!cnt(SB.out) && !cnt(SB.inn)"));
  }
  ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
  await ctx.close();
}
for (const phone of [false, true]) {
  try { await run(phone); } catch (e) { fails++; console.log("ÉCHEC " + e.message.split("\n")[0]); }
}
await b.close();
console.log(fails ? `\n${fails} échec(s)` : "\nTout est OK");
process.exit(fails ? 1 : 0);
