import { existsSync } from "node:fs";
// Robot des bugs d'interface de la chasse du 2026-12-30 (numéros repris dans le nom de chaque contrôle) : Échap pendant une
// question, glisser refusé ou annulé, paiement avec un Gold, récapitulatif des combats, histoire de la partie avec un jeton,
// « Ne rien jouer » en anglais, « Précédent » du navigateur (menu, fiche, analyse, lien de room), tutoriel et en-tête au
// téléphone, bouton désactivé de l'éditeur, retour vers S'entraîner. Vrais clics, touchers simulés et « Précédent » du navigateur.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_bugs_table.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const URLT = `http://localhost:${PORT}/train.html`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];

async function page(lab, { w = 1400, h = 900, tel = false } = {}) {
  const ctx = await b.newContext(tel ? { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: w, height: h } });
  await ctx.addInitScript(() => { try { localStorage.setItem("rbt-autopass", "0"); } catch (e) {} });
  const pg = await ctx.newPage();
  pg.on("pageerror", e => errs.push(lab + " : " + e));
  const P = { pg, tel };
  P.ev = s => pg.evaluate(s);
  P.waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await P.ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error(lab + " attente : " + s); };
  P.libre = () => P.waitFor("!!(V && !working)");
  P.tap = async s => { const l = pg.locator(s).first(); if (tel) await l.tap(); else await l.click(); await pg.waitForTimeout(250); };
  P.shot = n => pg.screenshot({ path: `${OUT}/bugs-${n}.png` });
  P.ouvre = async (suite = "") => { await pg.goto(URLT + suite); await P.waitFor("(()=>{try{return READY&&!!CAT}catch(e){return false}})()"); await pg.waitForTimeout(300); };
  P.back = async () => { await pg.goBack({ timeout: 3000 }).catch(() => {}); await pg.waitForTimeout(500); };
  P.ou = async () => pg.url().startsWith(URLT) ? P.ev("({ menu: $('menu').hidden ? null : MENUV, modal: !$('modal').hidden, rp: !!RP })") : { quittee: pg.url() };
  P.pyExec = ops => P.ev(`pyExec(${JSON.stringify(JSON.stringify(ops))})`);
  P.pyGet = async n => JSON.parse(await P.ev(`pyGet('${n}').then(JSON.stringify)`));
  P.partie = async (garde = true) => {   // nouvelle partie (graine 4, tu commences)
    await P.ev("showMenu('main')");
    await P.tap("#menu [data-m=new]"); await P.waitFor("!!document.getElementById('bStart')");
    await P.ev("document.getElementById('sSeed').value='4'; document.getElementById('sFirst').value='0'"); await P.tap("#bStart");
    await P.waitFor("!!(V && !working && document.getElementById('bKeep'))");
    if (!garde) return;
    await P.tap("#bKeep");
    for (let i = 0; i < 200; i++) {
      await P.libre();
      if (await P.ev("!!V.ask")) { await P.ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
      if (await P.ev("!!(V.dec && V.dec.kind === 'main')")) return;
      await P.ev("(async()=>{ await pump(J(T.act(0))) })()");
    }
  };
  P.pose = async ops => { await P.pyExec([["hand_clear", "me"], ["hand_clear", "op"], ["kill_units", "me"], ["kill_units", "op"], ...ops, ["d_none"]]); await P.ev("(async()=>{ await pump(J(T.step())) })()"); await P.libre(); await pg.waitForTimeout(300); };
  P.glisse = async (de, vers) => {   // glisser à la souris, du centre d'un élément à un point d'un autre
    const a = await pg.locator(de).first().boundingBox(), z = await pg.locator(vers).first().boundingBox();
    await pg.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await pg.mouse.down();
    await pg.mouse.move(z.x + z.width - 12, z.y + z.height / 2, { steps: 12 }); await pg.mouse.up(); await pg.waitForTimeout(400);
  };
  return P;
}
const lit = "[...document.querySelectorAll('#board .drop-ok')].length";

// ---------- 7, 8, 9, 11 : ordinateur, français
{
  const P = await page("ordinateur");
  await P.ouvre(); await P.partie(false);
  const question = () => P.ev("!!(mode && mode.type === 'ask' && document.getElementById('bKeep') && !$('fbar').hidden)");
  await P.tap("#fbar [data-rd='0']");
  await P.pg.keyboard.press("Escape"); await P.pg.waitForTimeout(200);
  ok("7 : « Lire » puis Échap : la fiche se ferme, le mulligan reste", await P.ev("Z.hidden") && await question());
  await P.pg.keyboard.press("Escape"); await P.pg.waitForTimeout(200);
  ok("7 : un second Échap ne fait pas disparaître la question", await question());
  await P.pg.keyboard.press("j"); await P.pg.waitForTimeout(200); await P.pg.keyboard.press("Escape"); await P.pg.waitForTimeout(300);
  ok("7 : journal ouvert puis Échap : la question reste", await question());
  await P.shot("07-echap");

  await P.partie();
  await P.pose([["runes", "me", ["Calm", "Calm", "Calm", "Order", "Order", "Order"]], { as: "H", op: ["card", "me", "Stellacorn Herder", "hand"] },
    { as: "U", op: ["board", "me", "Mournful Witness", "base", true] }]);
  const H = await P.pyGet("H"), U = await P.pyGet("U");
  await P.glisse(`#board .half.p0 .hand [data-uid="${H}"]`, "#board [data-drop='0']");
  ok("8 : unité lâchée sur un battlefield interdit : « Ce coup n'est pas possible. » et plus rien d'allumé", /pas possible/.test(await P.ev("document.body.innerText")) && await P.ev(lit) === 0);
  await P.shot("08-glisser");
  const base = "#board .half.p0 [data-drop='base']";
  await P.glisse(`#board [data-uid="${U}"]`, base);
  ok("9 : unité reposée dans sa base : ni bulle de déplacement ni zone allumée", await P.ev("!mode && $('fbar').hidden") && await P.ev(lit) === 0);
  await P.shot("09-reposer");

  await P.pose([["runes", "me", ["Body", "Body", "Body"]], ["pool_e", "me", 0], { as: "SS", op: ["card", "me", "Staunch Survivor", "hand"] },
    { as: "GO", op: ["token", "me", "Gold", "base", true] }]);
  const GO = String(await P.pyGet("GO"));
  await P.ev("(async()=>{ await pump(J(T.act(V.dec.options.findIndex(o => o.k === 'play' && /Staunch Survivor/.test(o.label))))) })()");
  await P.waitFor("!!(V && !working && V.ask && V.ask.kind === 'pay_gold')");
  await P.pg.keyboard.press("Escape"); await P.pg.waitForTimeout(300);
  ok("7 : paiement : Échap ne répond pas, la question reste", await P.ev("!!(mode && mode.type === 'ask' && mode.pick === null && !$('fbar').hidden)"));
  await P.tap(`#board [data-uid="${GO}"]`); await P.waitFor("!!(V && !working)");
  ok("11 : Gold touché : il paie tout de suite", await P.ev(`!(V.ask && V.ask.kind === 'pay_gold') && !V.st.p[MEP].base.concat(V.st.p[MEP].gear).some(x => String(x.u) === '${GO}')`));
}

// ---------- 3 : un combat joué, récapitulatif dans les deux langues
for (const en of [false, true]) {
  const P = await page("combat " + (en ? "en" : "fr"));
  await P.ouvre(en ? "?lang=en" : ""); await P.partie();
  await P.pose([{ as: "A", op: ["board", "me", "Mournful Witness", "base", true] }, ["board", "op", "Magma Wurm", 0, true], ["bf_ctrl", 0, "op"]]);
  await P.ev("recapReset()");
  await P.ev("(async()=>{ await pump(J(T.act(V.dec.options.find(o => o.k === 'move' && String(o.loc) === '0').i))) })()"); await P.libre();
  for (let i = 0; i < 20 && await P.ev("!!(V.ask || (V.dec && V.dec.options.some(o => o.k === 'pass')))"); i++) {
    await P.ev("(async()=>{ await pump(J(V.ask ? T.answer(JSON.stringify(0)) : T.act(V.dec.options.find(o => o.k === 'pass').i))) })()"); await P.libre();
  }
  const r = await P.ev("RECAP.map(x => x.t)");
  ok(`3 : ${en ? "anglais" : "français"} : le combat et ses dégâts sont au récapitulatif (${JSON.stringify(r)})`,
    r.some(t => /^COMBAT (à|at) /.test(t)) && r.some(t => (en ? /^Combat damage: / : /^Dégâts de combat : /).test(t)));
}

// ---------- 5 : « Ne rien jouer » en anglais (Fizz, deux sorts à la défausse)
{
  const P = await page("anglais fizz");
  await P.ouvre("?lang=en"); await P.partie();
  await P.pose([["runes", "me", ["Fury", "Calm", "Mind", "Body", "Chaos", "Order"].flatMap(d => [d, d, d])], { as: "FZ", op: ["card", "me", "Fizz, Trickster", "hand"] },
    ["card", "me", "Back Off", "trash"], ["card", "me", "Bellows Breath", "trash"], ["board", "me", "Soaring Scout", 1, true], ["bf_ctrl", 1, "me"]]);
  await P.tap(`#board [data-uid="${await P.pyGet("FZ")}"]`); await P.pg.locator("#pop button[data-i]").filter({ hasText: /base/i }).first().click();
  for (let i = 0; i < 30 && !(await P.ev("!!(V && !working && V.ask && V.ask.kind === 'fizz_pick')")); i++) {
    await P.libre();
    if (await P.ev("!!V.ask && V.ask.kind !== 'fizz_pick'")) await P.ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()");
    else if (await P.ev("!!(V.dec && V.dec.options.some(o => o.k === 'pass'))")) await P.ev("(async()=>{ await pump(J(T.act(V.dec.options.findIndex(o => o.k === 'pass')))) })()");
    await P.pg.waitForTimeout(200);
  }
  const bt = await P.ev("[...document.querySelectorAll('#fbar .prow button')].map(x => x.textContent)");
  ok(`5 : anglais : le bouton pour ne rien jouer dit « Play nothing » (${JSON.stringify(bt)})`, bt.includes("Play nothing") && !bt.includes("None"));
}

// ---------- 12, 13, 14, 4 : « Précédent » au téléphone (partie concédée puis analysée)
{
  const P = await page("precedent", { w: 360, h: 740, tel: true });
  await P.pg.goto("about:blank"); await P.ouvre();
  await P.tap("#rail [data-rail=reglages]"); await P.back();
  let o = await P.ou(); ok(`12 : Réglages puis Précédent : accueil (${JSON.stringify(o)})`, o.menu === "main");
  await P.tap("#rail [data-rail=train]"); await P.tap("#menu [data-m=help]"); await P.back();
  o = await P.ou(); const o1 = o.menu; await P.back(); o = await P.ou();
  ok(`12 : S'entraîner, Aide, Précédent deux fois : S'entraîner puis accueil (${o1}, ${JSON.stringify(o)})`, o1 === "train" && o.menu === "main");
  await P.ouvre();
  await P.tap("#rail [data-rail=cards]"); await P.waitFor("!!document.querySelector('#cGrid .ccard')");
  await P.tap("#cGrid .ccard"); await P.waitFor("!$('modal').hidden", 5000);
  await P.back(); o = await P.ou();
  ok(`14 : fiche ouverte puis Précédent : la fiche se ferme, on reste sur Cartes (${JSON.stringify(o)})`, o.menu === "cards" && !o.modal);
  await P.back(); o = await P.ou(); ok(`12 : depuis Cartes, Précédent : accueil (${JSON.stringify(o)})`, o.menu === "main");

  await P.ouvre(); await P.partie();
  await P.ev("concedeAsk()"); await P.tap("#cYes"); await P.waitFor("!!(V && !working && V.conceded)");
  await P.pg.waitForTimeout(500);
  await P.ev("showMenu('games')"); await P.pg.waitForTimeout(500);
  await P.ev("(async()=>{ rvPartie(await recGame()) })()");
  await P.waitFor("!!RP && !$('modal').hidden && $('modal').dataset.closable === '1'");
  await P.back(); o = await P.ou();
  ok(`13 : analyse ouverte puis Précédent : elle se ferme, le replay reste (${JSON.stringify(o)})`, o.rp === true && !o.modal);
  await P.back(); o = await P.ou();
  ok(`13 : le Précédent suivant quitte le replay sans quitter la table (${JSON.stringify(o)})`, o.rp === false && !o.quittee);
}
{
  const P = await page("histoire en", { w: 1200, h: 800 });
  await P.ouvre("?lang=en"); await P.partie();
  await P.ev("concedeAsk()"); await P.tap("#cYes"); await P.waitFor("!!(V && !working && V.conceded)"); await P.pg.waitForTimeout(500);
  await P.ev("(async()=>{ await startReplay(await recGame()) })()"); await P.waitFor("!!RP");
  const c = await P.ev("(async()=>{ const r = RP.r, l = r.log.find(x => /^Turn /.test(x[1])), add = s => [0, PN[0] + s, l[2]]; const T_ = await rvLire({ ...RP, r: { ...r, log: [l, add(' plays a Sprite token at base ready'), add(' plays Deathgrip')] } }); return T_.T[0].cartes[0]; })()");
  ok(`4 : anglais : un jeton n'est pas compté comme une carte jouée (${JSON.stringify(c)})`, JSON.stringify(c) === '["Deathgrip"]');
}

// ---------- 40 : lien de room, changement de langue et lien collé
{
  const P = await page("room", { w: 393, h: 851, tel: true });
  await P.pg.goto("about:blank"); await P.ouvre("#room=K7QM2P");
  await P.tap("#rail [data-rail=main]").catch(async () => { await P.ev("menuRender('main')"); });
  await P.ev("menuRender('main')");
  await P.tap("#menu .mlang"); await P.pg.waitForTimeout(2500);
  const u = P.pg.url();
  ok(`40 : « English » depuis un lien de room : la table reste, en anglais, avec le code (${u})`, u.startsWith(URLT) && /lang=en/.test(u) && /#room=K7QM2P/.test(u) && await P.ev("document.documentElement.lang") === "en");
  await P.ouvre(); await P.pg.goto(URLT + "#room=AB2CD3"); await P.pg.waitForTimeout(800);
  const o = await P.ou(), code = o.quittee ? "" : await P.ev("$('dCode') ? $('dCode').value : ''");
  ok(`40 : lien de room collé sur l'accueil : écran « ami » avec le code (${JSON.stringify(o)}, ${code})`, o.menu === "friend" && code === "AB2CD3");
}

// ---------- 15, 16, 17 : téléphone
for (const [w, h] of [[360, 740], [393, 851]]) {
  const P = await page("tel " + w, { w, h, tel: true });
  await P.ouvre();
  const titre = () => P.ev("(() => { const b = $('mTurn').querySelector('b'); return [b.textContent, b.scrollWidth, b.clientWidth, document.documentElement.scrollWidth, [...document.querySelectorAll('.topbar button, .topbar .res')].filter(x => x.getClientRects().length).every(x => x.getBoundingClientRect().right <= innerWidth)]; })()");
  await P.tap("#rail [data-rail=train]"); await P.tap("#menu [data-m=learn]"); await P.tap("#tSkip");
  await P.waitFor("!!(V && !working && !$('coach').hidden)"); await P.pg.waitForTimeout(800);
  const vu = await P.ev("(() => { const z = document.querySelector('#board .bfrow'), r = z.getBoundingClientRect(), c = $('coach').getBoundingClientRect(), y = c.top > r.top + r.height / 2 ? r.top + r.height / 3 : Math.min(r.bottom - 6, Math.max(r.top + 6, c.bottom + 6)), e = document.elementFromPoint(r.left + r.width / 4, y); return [!!e && z.contains(e), e && (e.id || e.className)]; })()");
  ok(`15 : ${w} px : à l'étape 1 du tutoriel, les battlefields surlignés sont visibles (${JSON.stringify(vu)})`, vu[0]);
  await P.shot("15-tuto-" + w);
  let t = await titre();
  ok(`17 : ${w} px : en-tête du tutoriel entier (${JSON.stringify(t)})`, t[1] <= t[2] && t[3] <= w && t[4]);
  await P.tap("#cNext");
  ok(`15 : ${w} px : « Suivant » : la main de départ revient`, await P.ev("!!$('bKeep') && $('bKeep').getClientRects().length > 0"));

  await P.ouvre(); await P.partie();
  await P.ev("concedeAsk()"); await P.tap("#cYes"); await P.waitFor("!!(V && !working && V.conceded)"); await P.pg.waitForTimeout(500);
  t = await titre();
  ok(`17 : ${w} px : « Partie finie » entier, boutons à l'écran (${JSON.stringify(t)})`, t[0] === "Partie finie" && t[1] <= t[2] && t[3] <= w && t[4]);
  await P.shot("17-fin-" + w);

  await P.ev("showMenu('main'); hideMenu(); (async()=>{ await openDecks(); })()"); await P.waitFor("!!$('dkPlay')");
  await P.ev("$('dkPlay').disabled = true");
  const op = await P.ev("[getComputedStyle($('dkPlay')).opacity, getComputedStyle($('dkSave')).opacity]");
  ok(`16 : ${w} px : « Jouer ce deck » désactivé est grisé (${op})`, +op[0] < .7 && +op[1] === 1);
}

// ---------- 18 : ✕ et Échap ramènent à S'entraîner
{
  const P = await page("retour");
  await P.ouvre();
  for (const [m, nom] of [["plans", "Plans de jeu"], ["bac", "Bac à sable"], ["learn", "Tutoriel"]]) for (const geste of ["✕", "Échap", "Précédent"]) {
    await P.ev("showMenu('main'); menuRender('train')");
    await P.tap(`#menu [data-m=${m}]`); await P.waitFor("!$('modal').hidden && !!$('mClose')");
    if (geste === "✕") await P.tap("#mClose"); else if (geste === "Échap") await P.pg.keyboard.press("Escape"); else await P.back();
    await P.pg.waitForTimeout(300);
    const o = await P.ou();
    ok(`18 : ${nom} fermé par ${geste} : retour à S'entraîner (${JSON.stringify(o)})`, o.menu === "train" && !o.modal);
  }
}

ok(`aucune erreur JS (${errs.join(" | ")})`, !errs.length);
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exit(fails ? 1 : 0);
