import { existsSync, readFileSync } from "node:fs";
// Robot du client (2026-12-26) : navigation commune, page Cartes, S'entraîner, Réglages.
// 1. Navigation (ordinateur, écran étroit, téléphone debout et couché ; français et anglais) : chaque entrée se clique pour de vrai, ouvre
//    son écran et s'allume ; rien ne déborde ni ne coupe ; cachée sur la table. Échap et « ← » remontent à l'écran parent.
// 2. Cartes : compte, recherche, domaines, type, coût, extension comparés au catalogue ; carte choisie à droite, flèches du clavier,
//    défilement jusqu'à la dernière ; au téléphone, la fiche s'ouvre.
// 3. Réglages : mêmes clés que le menu « ♪ » de la table, gardées après un rechargement ; version (CHANGELOG.md) et commit affichés.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_client.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", BASE = `http://localhost:${PORT}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [], PRET = "typeof READY !== 'undefined' && READY && !!CAT";
async function open(w, h, touch, lang = "fr") {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: !!touch, isMobile: !!touch }), pg = await ctx.newPage();
  pg.on("pageerror", e => errs.push(`${w} ${lang} : ${e}`));
  const ev = s => pg.evaluate(s), attends = s => pg.waitForFunction(s, null, { timeout: 60000 });
  await pg.goto(`${BASE}?lang=${lang}`); await attends(PRET); await attends("!document.querySelector('#rail button').disabled");
  return { pg, ev, attends, ctx, tap: s => touch ? pg.tap(s) : pg.click(s) };
}
const VUE = { train: "MENUV === 'train'", mydecks: "MENUV === 'mydecks'", cards: "MENUV === 'cards' && CF.res.length > 0", games: "MENUV === 'games' && $('gamesDrop')", reglages: "MENUV === 'reglages'", friend: "MENUV === 'friend'", new: "$('modal').dataset.page === 'new' && $('bStart')", main: "MENUV === 'main'" };
const JUGE = `(() => { const R = $('rail'), bs = [...R.querySelectorAll('button')].filter(e => e.offsetParent !== null && e.getBoundingClientRect().width), bad = [];
  for (const e of bs) { const r = e.getBoundingClientRect(), s = [...e.querySelectorAll('span')].find(x => x.offsetWidth); if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push('dehors ' + e.dataset.rail);
    if (s && s.getBoundingClientRect().width > r.width + 1) bad.push('coupé ' + e.dataset.rail); if (r.height < 44) bad.push('petit ' + e.dataset.rail); }
  const M = $('menu'); if (!M.hidden && M.scrollWidth > innerWidth) bad.push('défilement horizontal'); return bad; })()`;
await Promise.all([[1440, 810], [1100, 760], [390, 844, true], [329, 685, true], [844, 390, true]].flatMap(([w, h, t]) => ["fr", "en"].map(async lang => {
  const P = await open(w, h, t, lang), bad = [], T = `navigation ${lang} ${w}×${h}`;
  const bas = t && h > 520, ids = ["train", "mydecks", "cards", "games", "reglages", ...(bas ? [] : ["friend"]), "new"];
  for (const id of ids) {
    await P.tap(`#rail [data-rail=${id}]`);
    try { await P.pg.waitForFunction(VUE[id], null, { timeout: 15000 }); } catch (e) { bad.push("pas ouvert : " + id); continue; }
    if (!(await P.ev(`$('rail').querySelector('[aria-current]').dataset.rail === '${id}'`))) bad.push("pas allumé : " + id);
    if (!(bas && id === "new")) bad.push(...(await P.ev(JUGE)).map(x => id + " " + x));
  }
  if (!t) { await P.tap("#rail [data-rail=cards]"); await P.attends("$('modal').hidden && MENUV === 'cards'"); }   // quitter la sélection par la navigation
  ok(`${T} : chaque entrée ouvre son écran, rien ne dépasse ${bad.join(" ; ")}`, !bad.length);
  await P.ctx.close();
})));

const A = await open(1440, 810);
await A.pg.click("#rail [data-rail=train]"); await A.pg.click("#menu [data-m=help]"); await A.attends("MENUV === 'help'");
ok("Aide : rangée sous S'entraîner", await A.ev("$('rail').querySelector('[aria-current]').dataset.rail === 'train'"));
await A.pg.keyboard.press("Escape"); ok("Échap : retour à S'entraîner", await A.ev("MENUV === 'train'"));
await A.pg.click("#menu [data-m=help]"); await A.pg.click("#menu .mback"); ok("« ← S'entraîner » : même retour", await A.ev("MENUV === 'train'"));
await A.pg.click("#menu [data-m=bac]"); await A.attends("!$('modal').hidden"); ok("Bac à sable ouvert", await A.ev("/bac/i.test($('mbox').textContent.slice(0, 80))")); await A.ev("closeModal(); showMenu()");
await A.pg.click("#rail [data-rail=games]"); await A.pg.click(".ptabs [data-m=bilan]"); await A.attends("MENUV === 'bilan'"); await A.pg.click(".ptabs [data-m=games]"); ok("onglets Mes parties et Bilan", await A.ev("MENUV === 'games'"));

// cartes
await A.pg.click("#rail [data-rail=cards]"); await A.attends(VUE.cards);
const n = () => A.ev("CF.res.length"), cat = f => A.ev(`CAT.cards.filter(c => ${f}).length`), dit = () => A.ev("parseInt($('cN').textContent)");
ok(`toutes les cartes du catalogue (${await n()})`, await n() === await cat("true") && await dit() === await n());
await A.pg.click("[data-cdom=Fury]"); ok("domaine Fury", await n() === await cat("c.d.includes('Fury')"));
await A.pg.click("[data-cdom=Calm]"); ok("Fury ou Calm", await n() === await cat("c.d.includes('Fury') || c.d.includes('Calm')"));
await A.pg.click("[data-cdom=Fury]"); await A.pg.click("[data-cdom=Calm]");
await A.pg.selectOption("#cType", "Spell"); await A.pg.selectOption("#cCost", "2"); await A.pg.selectOption("#cSet", "RAD");
ok("type, coût et extension ensemble", await n() > 0 && await n() === await cat("c.t === 'Spell' && c.e !== '' && +c.e === 2 && c.set === 'RAD'"));
await A.pg.fill("#cQ", "zzzz"); ok("recherche sans réponse : proposée à effacer", await n() === 0 && await A.ev("!!document.querySelector('[data-cfx]') && $('cSide').innerHTML === ''"));
await A.pg.click("[data-cfx]"); ok("filtres effacés", await n() === await cat("true"));
// texte des cartes (2027-01-02) : à gauche de l'image, en icônes, et pas un mot de perdu sur tout le catalogue
{ const r = await A.ev(`(() => { const d = document.createElement('div'), nu = s => s.toLowerCase().replace(/[^a-z0-9+'-]/g, '').replace(/and/g, ''), bad = []; let n = 0, ic = 0;
    for (const c of CAT.cards) { if (!c.tx) continue; n++; d.innerHTML = cardText(c.tx); for (const x of d.querySelectorAll('[role=img]')) { ic++; x.replaceWith(' ' + x.getAttribute('aria-label') + ' '); } for (const x of d.querySelectorAll('.im')) x.append(' might');
      if (nu(c.tx.replace(/\\[>+\\]/g, '')) !== nu(d.textContent.replace(/›/g, '')) || !cardText(c.tx, true).replace(/<[^>]+>/g, '').trim()) bad.push(c.n); } return { n, ic, bad: bad.slice(0, 5), k: bad.length }; })()`);
  ok("texte des cartes : " + r.n + " cartes, " + r.ic + " icônes, aucun mot perdu (" + r.bad.join(", ") + ")", r.n > 900 && r.ic > 500 && r.k === 0);
  ok("page Cartes : le texte est à gauche de l'image, pas dessous", await A.ev("(() => { const t = $('cSide').querySelector('.ctxt').getBoundingClientRect(), i = $('cSide').querySelector('.cbig').getBoundingClientRect(); return t.right <= i.left + 1 && Math.abs(t.top - i.top) < 40; })()")); }
await A.pg.fill("#cQ", "called shot"); ok("recherche : Called Shot choisie, texte, mots-clés et ban", await A.ev("CF.sel === 'Called Shot' && /^Called Shot/.test($('cSide').querySelector('h2').textContent) && [...document.querySelectorAll('.crule .kwd')].map(x => x.textContent).join() === 'Action,Repeat' && document.querySelectorAll('.crule p').length === 3 && !!document.querySelector('.cban')"));
await A.pg.waitForTimeout(700); await A.pg.screenshot({ path: `${OUT}/cartes-recherche.png` });
await A.pg.fill("#cQ", ""); await A.pg.click("#cGrid .ccard >> nth=0"); const c0 = await A.ev("cardsIdx()");
await A.pg.keyboard.press("ArrowRight"); await A.pg.keyboard.press("ArrowDown"); const col = await A.ev("getComputedStyle($('cGrid')).gridTemplateColumns.split(' ').length");
ok(`flèches : droite puis bas (${col} colonnes)`, await A.ev("cardsIdx()") === c0 + 1 + col);
await A.pg.click("[data-cnav='1']"); ok("bouton suivant", await A.ev("cardsIdx()") === c0 + 2 + col);
for (let i = 0; i < 40 && await A.ev("CF.lim < CF.res.length"); i++) { await A.ev("$('cGrid').scrollTop = 1e6"); await A.pg.waitForTimeout(60); }
await A.ev("$('cGrid').scrollTop = 1e6"); ok("défilement jusqu'à la dernière carte", await A.ev("$('cGrid').children.length === CF.res.length"));
const visee = await A.ev("(() => { const g = $('cGrid').getBoundingClientRect(), e = [...$('cGrid').children].reverse().find(x => { const r = x.getBoundingClientRect(); return r.top > g.top + 60 && r.bottom < innerHeight - 60; }), r = e.getBoundingClientRect(); return { n: e.dataset.cc, x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()");
await A.pg.mouse.click(visee.x, visee.y); ok(`clic sur la feuille inclinée : la bonne carte (${visee.n})`, await A.ev("CF.sel") === visee.n);
await A.pg.selectOption("#cType", "Battlefield"); await A.pg.waitForTimeout(500); ok("battlefield : illustration en paysage", await A.ev("(() => { const e = $('cSide').querySelector('.cbig'); return e.offsetWidth > e.offsetHeight && /decors/.test(getComputedStyle(e).backgroundImage); })()"));
const serre = () => A.ev("(() => { const E = [...$('cGrid').children], c = getComputedStyle($('cGrid')).gridTemplateColumns.split(' ').length; return E.filter((e, i) => E[i + c] && e.offsetTop + e.offsetHeight > E[i + c].offsetTop).length; })()");
ok("battlefields : aucune rangée ne recouvre la suivante", await serre() === 0);
await A.pg.screenshot({ path: `${OUT}/cartes-battlefield.png` });
await A.pg.selectOption("#cType", ""); ok("tout le catalogue : aucune rangée ne recouvre la suivante", await serre() === 0);
const sans = await A.ev("CAT.cards.filter(c => !art(c.n)).map(c => c.n)"); ok(`chaque carte a son image ${sans.join(", ")}`, !sans.length);

// réglages
const ver = (readFileSync(new URL("../../CHANGELOG.md", import.meta.url), "utf8").match(/^## \[(\d+\.\d+\.\d+)\]/m) || [])[1];   // absente avant la première version
await A.pg.click("#rail [data-rail=reglages]"); ok(`réglages : version affichée (${ver || "aucune"}) et commit`, await A.ev(`!!BUILD.commit && $('menu').querySelector('.regbas').textContent.includes(${JSON.stringify("Version" + (ver ? ver + " · " : ""))} + BUILD.commit)`));
await A.pg.click("#menu #setMight"); await A.pg.click("#menu #setMus"); await A.pg.click("#menu [data-pk]:nth-child(2)");
await A.ev("(() => { const r = $('menu').querySelector('#sonVol'); r.value = 35; r.dispatchEvent(new Event('input', { bubbles: true })); })()");
const pk = await A.ev("SFX.pack"); ok("réglages : ambiance choisie, volume affiché", await A.ev("$('menu').querySelector('[data-pk][aria-pressed=true]').dataset.pk") === pk && await A.ev("$('menu').querySelector('#sonVolN').textContent === '35'"));
await A.pg.reload(); await A.attends(PRET);
ok("réglages gardés après rechargement", await A.ev(`!SET.might && !MUS.on && SFX.vol === 35 && SFX.pack === ${JSON.stringify(pk)}`));
await A.ev("hideMenu()"); ok("navigation cachée sur la table", await A.ev("getComputedStyle($('rail')).display === 'none'"));
await A.pg.click("#bSon"); ok("menu ♪ de la table : mêmes réglages", await A.ev("!$('sonPop').hidden && !$('sonPop').querySelector('#setMight').checked && $('sonPop').querySelectorAll('.pt').length === 3"));
await A.pg.click("#sonPop #setMight"); ok("menu ♪ : le réglage change", await A.ev("SET.might"));

const M = await open(390, 844, true);
await M.tap("#rail [data-rail=cards]"); await M.attends(VUE.cards); await M.tap("#cGrid .ccard >> nth=4");
ok("téléphone : toucher une carte ouvre sa fiche", await M.ev("!$('modal').hidden && $('mbox').querySelector('.csheet').dataset.sheet === CF.sel"));
await M.ev("closeModal()"); await M.ev("$('menu').scrollTop = 1e6"); await M.pg.waitForTimeout(300); ok("téléphone : la suite des cartes se charge en défilant", await M.ev("$('cGrid').children.length > CF_PAS"));
ok("aucune erreur JS", !errs.length); if (errs.length) console.log(errs);
await b.close();
console.log(fails ? `${fails} ÉCHEC(S)` : "client : tout est bon");
process.exit(fails ? 1 : 0);
