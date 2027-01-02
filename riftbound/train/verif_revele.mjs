import { existsSync } from "node:fs";
// Robot de la main révélée (règle 424) dans la vraie table : Sabotage jouée au doigt, la main de l'adversaire
// s'affiche face visible pendant le choix de la carte à recycler, reste visible après, puis se recache quand on joue
// le coup suivant (« Terminer le tour »). La situation est posée dans le moteur (WebAssembly : opérations de rust/src/train_dbg.rs) au début d'un tour à moi.
// Puis l'attente « Continuer » (2027-01-02), parce que Sehuy rejouait 0,2 s après et recachait la main : Scuttle Crab meurt pendant le
// tour de Sehuy (position posée, ordinateur et téléphone 375 × 667 avec 10 cartes, anglais), Sehuy révèle MA main (aucune attente), concession
// pendant l'attente, et une vraie partie jouée depuis la donne, sans rien poser, puis revue avec « Revoir ».
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_revele.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", CARD = "Sabotage";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
const pg = await (await b.newContext({ viewport: { width: 1400, height: 900 } })).newPage();
const errs = []; pg.on("pageerror", e => errs.push(String(e)));
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const ev = s => pg.evaluate(s);
const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(150); } throw new Error("attente : " + s); };
const idle = () => waitFor("!!(V && !working)");
const py = code => ev(`pyExec(${JSON.stringify(code)})`);
const refresh = () => ev("(async()=>{ await pump(J(T.step())) })()");
async function start(seed) {
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  await pg.click("[data-m=new]"); await waitFor("!!document.getElementById('bStart')");
  await ev(`document.getElementById('sSeed').value='${seed}'; document.getElementById('sFirst').value='0'`); await pg.click("#bStart");
  for (let i = 0; i < 200; i++) {            // mulligan gardé, jusqu'à ma première décision du tour
    await idle();
    if (await ev("!!document.getElementById('bKeep')")) { await pg.click("#bKeep"); continue; }
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
    if (await ev("!!(V.dec && V.dec.kind === 'main')")) return;
    await ev("(async()=>{ await pump(J(T.act(0))) })()");
  }
  throw new Error("pas de décision principale");
}
const facedowns = () => py(JSON.stringify([{ as: "FD", op: ["facedowns"] }])).then(() => ev("pyGet('FD').then(JSON.stringify)"));
const SETUP = JSON.stringify([   // runes prêtes + 3 Body, Sabotage en main, main adverse : Discipline, Watchful Sentry, Falling Star
  ["runes_exh", "me", false], ["runes_add", "me", "Body", 3], { as: "SAB", op: ["card", "me", "Sabotage", "hand"] },
  ["hand_clear", "op"], ["card", "op", "Discipline", "hand"], ["card", "op", "Watchful Sentry", "hand"],
  ["card", "op", "Falling Star", "hand"], ["d_none"]]);
const shown = () => ev("document.querySelectorAll('#board .hand.top .card:not(.back)').length");
const label = () => ev("(document.querySelector('#board .hand.top .who-hand')||{}).innerText || ''");
await start(process.env.RB_SEED || "4");
await py(SETUP); await refresh(); await idle();
ok("avant l'effet : main adverse cachée", await shown() === 0);
const uid = String(await ev("pyGet('SAB')"));
await pg.click(`#board .hand [data-uid="${uid}"]`); await pg.waitForTimeout(300);
const pop = await ev("$('pop').hidden ? '' : $('pop').innerText");
await ev("(()=>{ const b = [...document.querySelectorAll('#pop button[data-i]')].find(b => /Jouer/.test(b.textContent)); if (b) b.click(); })()");
for (let i = 0; i < 20; i++) {                    // l'IA peut répondre : on passe jusqu'à la question de Sabotage
  await idle();
  if (await ev("!!(V.ask && /^pay_/.test(V.ask.kind))")) {   // quelle rune recycler (2026-11-06) : on touche une rune, Valider
    await pg.click(`#board [data-uid="${await ev("String(V.ask.uids.find(u => u !== null))")}"]`); await pg.waitForTimeout(200);
    await pg.click("#fOk"); await pg.waitForTimeout(300); continue;
  }
  if (await ev("!!V.ask")) break;
  if (await ev("!!(V.dec && V.dec.options.some(o => o.k === 'pass'))")) await pg.click("#bMain");
  else await pg.waitForTimeout(200);
}
ok(`Sabotage jouée au doigt (menu : ${JSON.stringify(pop.replace(/\n/g, " | "))}) : question « ${await ev("V.ask ? V.ask.title : ''")} »`, await ev("!!(V.ask && V.ask.kind === 'sabotage')"));
await pg.screenshot({ path: OUT + "/revele-pendant.png" });
ok(`pendant le choix : les 3 cartes de l'adversaire visibles (${await shown()}) et marquées « ${await label()} »`, await shown() === 3 && /révélée/.test(await label()));
await pg.click("#fbar [data-a]"); await pg.waitForTimeout(300); await idle();
await pg.screenshot({ path: OUT + "/revele-apres.png" });
ok(`effet résolu, focus pas encore passé : les 2 cartes restantes visibles (${await shown()})`, await shown() === 2 && await ev("!!(V.dec && V.dec.kind === 'main')"));
await pg.click("#bMain"); await pg.waitForTimeout(400); await idle();
ok(`coup suivant joué (Terminer le tour) : main adverse recachée (${await shown()} visible)`, await shown() === 0 && !/révélée/.test(await label()));
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);

// ---------- attente « Continuer » : chaque cas dans sa page
async function page({ w = 1400, h = 900, doigt = false, lang = "" } = {}) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, hasTouch: doigt, isMobile: doigt })).newPage();
  const P = { p, errs: [], ev: s => p.evaluate(s), tap: s => doigt ? p.tap(s) : p.click(s) };
  p.on("pageerror", e => P.errs.push(String(e)));
  P.att = async (s, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await P.ev(s)) return true; } catch (e) {} await p.waitForTimeout(60); } throw new Error("attente : " + s); };
  P.py = ops => P.ev(`pyExec(${JSON.stringify(JSON.stringify(ops))})`);
  P.debut = async seed => {
    await p.goto(`http://localhost:${PORT}/train.html${lang}`); await P.att("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled&&!!CAT})()");
    await P.ev("store.set('rbt-mine', 'akali-g2'); store.set('rbt-opp', 'leblanc-iq5'); 0");
    await P.tap("[data-m=new]"); await P.att("!!document.getElementById('bStart')");
    await P.ev(`document.querySelector('.vopt').open = true; $('sSeed').value = '${seed}'; $('sFirst').value = '0'; $('sLvl').value = '1'; 0`); await P.tap("#bStart");
    await P.att("!!document.getElementById('bKeep') && !working"); await P.tap("#bKeep"); await P.att("!!(V && !working && !(V.ask && V.ask.kind === 'mulligan'))");
  };
  // tour de Sehuy, à lui de décider : le crabe de `qui` meurt, puis la table reprend la main
  P.crabe = async (qui, main) => {
    await P.ev("(async()=>{ let v = V; for (let i = 0; i < 300 && !(v.st.tp === 1 && v.busy && v.st.p[1].runes.length); i++) v = await J(v.ask ? T.answer('0') : v.dec ? T.act((v.dec.options.find(o => o.k === 'end' || o.k === 'pass') || v.dec.options[0]).i) : T.step()); return v.st.tp === 1 && !!v.busy; })()");
    await P.py([["hand_clear", "op"], ...main.map(n => ["card", "op", n, "hand"]), ["board", qui, "Scuttle Crab", "base", true], ["kill_units", qui], ["d_none"]]);
    await P.ev("void pump(J(T.step())); 0");
  };
  P.ouverte = () => P.ev("mainOuverte() && !!$('bMainVue')");
  P.cartes = () => P.ev("[...document.querySelectorAll('#fbar .seenc .card')].map(c => c.dataset.card)");
  // tout ce qui bougerait si la partie avançait : vue, journal, journal de l'IA, coups enregistrés
  P.etat = () => P.ev("J(T.flag()).then(f => JSON.stringify([f.n, LOG.length, V.st, REC && REC.moves.length]))");
  return P;
}
const TROIS = ["Discipline", "Watchful Sentry", "Falling Star"], egal = (x, y) => JSON.stringify([...x].sort()) === JSON.stringify([...y].sort());
async function ordinateur() {
  const P = await page(), { ev, att, p } = P;
  await P.debut(4); await P.crabe("me", TROIS);
  await att("mainOuverte()", 30000); await p.keyboard.press("Space");
  ok("Scuttle Crab : un appui sur Espace à l'instant où la main s'ouvre ne la ferme pas", await P.ouverte());
  const e0 = await P.etat(); await p.waitForTimeout(3000);
  ok(`Scuttle Crab, tour de Sehuy : 3 s après, la main est toujours là (${await P.cartes()}) et rien n'a avancé`, await P.ouverte() && egal(await P.cartes(), TROIS) && await P.etat() === e0 && await shownIn(P) === 3);
  ok("pendant l'attente : ni coup, ni « Reprendre », ni gros bouton", await ev("$('bMain').disabled && $('bUndo').disabled"));
  await p.screenshot({ path: OUT + "/revele-attente.png" });
  await p.click("#bMainVue"); await att("!mainOuverte() && !V.st.p[1].rv", 30000);
  ok(`« Continuer » : Sehuy joue la suite, main recachée (${await shownIn(P)} visible)`, await shownIn(P) === 0 && await P.etat() !== e0);
  await att("!!(V && !working && (V.dec || V.ask))"); ok("la partie revient à moi", true);
  await P.crabe("op", TROIS); let vu = false, arret = false;   // l'inverse : l'effet de Sehuy révèle ma main
  for (let t = Date.now(); Date.now() - t < 20000 && !(vu && await ev("!working"));) { const [a, o] = await ev("[!!V.st.p[0].rv || LOG.some(l => /Akali révèle sa main/.test(l[1])), mainOuverte()]"); vu = vu || a; arret = arret || o; await p.waitForTimeout(25); }
  ok("effet de Sehuy qui révèle MA main : aucune attente, la partie continue", vu && !arret && await ev("!working"));
  return P;
}
const shownIn = P => P.ev("document.querySelectorAll('#board .hand.top .card:not(.back)').length");
async function telephone() {
  const P = await page({ w: 375, h: 667, doigt: true, lang: "?lang=en" }), { ev, att, p } = P, DIX = [...TROIS, ...TROIS, ...TROIS, "Sabotage"];
  await P.debut(4); await P.crabe("me", DIX); await att("mainOuverte()", 30000); await p.waitForTimeout(600);
  // les illustrations arrivent vraiment : une main révélée aux cartes vides ne se lit pas
  const img = await ev(`(async () => { const t0 = performance.now(), us = [...new Set([...document.querySelectorAll('#fbar .seenc .card')].map(c => (getComputedStyle(c).backgroundImage.match(/url\\("([^"]+)"\\)/) || [])[1]))];
    const r = await Promise.all(us.map(u => u ? new Promise(k => { const i = new Image(); i.onload = () => k(i.naturalWidth > 50); i.onerror = () => k(false); i.src = u; }) : false)); return { n: us.length, ok: r.every(Boolean), ms: Math.round(performance.now() - t0) }; })()`);
  ok(`téléphone : les ${img.n} illustrations de la main sont chargées (${img.ms} ms)`, img.n === 4 && img.ok); await p.waitForTimeout(200);
  const g = await ev("(()=>{ const r = $('fbar').getBoundingClientRect(), k = $('bMainVue').getBoundingClientRect(), c = [...document.querySelectorAll('#fbar .seenc .card')].map(x => x.getBoundingClientRect()); return { bulle: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, cartes: c.every(x => x.top >= r.top && x.bottom <= k.top + 1), n: c.length, h: Math.round(k.height), dessus: document.elementFromPoint(k.left + k.width / 2, k.top + k.height / 2) === $('bMainVue'), t: $('fbar').innerText.replace(/\\s*\\n\\s*/g, ' | ') }; })()");
  await p.screenshot({ path: OUT + "/revele-attente-tel.png" });
  ok(`téléphone 375 × 667, 10 cartes, anglais : tout tient à l'écran (${JSON.stringify(g)})`, g.bulle && g.cartes && g.n === 10 && g.dessus && /^Your effect reveals Sehuy's hand \(10\)\./.test(g.t) && /Continue/.test(g.t));
  await p.tap("#bMainVue"); await att("!mainOuverte() && !V.st.p[1].rv", 30000); ok("téléphone : « Continue » au doigt, la partie reprend", true);
  return P;
}
async function concession() {
  const P = await page(), { ev, att, p } = P;
  await P.debut(4); await P.crabe("me", TROIS); await att("mainOuverte()", 30000);
  await ev("void concede(); 0"); ok("concéder pendant l'attente : la partie se termine", await att("!!(V && V.winner === 1 && !working && !mainOuverte())", 15000));
  await P.debut(4); await P.crabe("me", TROIS); await att("mainOuverte()", 30000);
  await ev("showMenu('main')"); await P.tap("[data-m=new]"); await att("!!document.getElementById('bStart')"); await P.tap("#bStart");
  ok("nouvelle partie lancée pendant l'attente : elle démarre, sans bulle restée", await att("!!document.getElementById('bKeep') && !working && !mainOuverte() && !$('bMainVue')", 60000));
  return P;
}
// Vraie partie, rien de posé : je joue Scuttle Crab dès que possible et je l'envoie au combat ; donnes essayées l'une après l'autre
// (un changement de l'IA peut en rendre une muette) jusqu'à l'attente.
async function vraie() {
  const P = await page(), { ev, att, p } = P; let trouve = 0;
  for (const seed of (process.env.RB_GRAINES || "2,4,14,61,62,76,40,60,90,3").split(",")) {
    await P.debut(seed); await ev("SET.vit = true; 0");
    for (let n = 0; n < 60; n++) {
      await att("mainOuverte() || !!(V && !working)");
      if (await P.ouverte()) { trouve = seed; break; }
      if (await ev("V.winner !== null && V.winner !== undefined || V.st.t > 8")) break;
      await ev(`(() => { const o = V.dec && V.dec.options, c = o && o.filter(x => /Scuttle Crab/.test(x.label || ""));
        if (V.ask) return void answer(0);
        const x = c.find(x => x.k === "play") || c.find(x => x.k === "move" && /vers (?!la base)/.test(x.label)) || o.find(x => x.k === "end") || o.find(x => x.k === "pass") || o[0]; void choose(x.i); })()`);
    }
    if (trouve) break;
    await ev("void concede(); 0"); await att("V.winner === 1 && !working");
  }
  ok(`vraie partie (donne ${trouve}), rien de posé : Scuttle Crab meurt, tour ${await ev("V.st.t")}, main de Sehuy montrée (${await P.cartes()})`, !!trouve && (await P.cartes()).length > 0);
  const e0 = await P.etat(), n0 = await ev("REC.moves.length"); await p.waitForTimeout(2500); await p.screenshot({ path: OUT + "/revele-vraie-partie.png" });
  ok("vraie partie : toujours affichée 2,5 s après, rien n'a avancé", await P.ouverte() && await P.etat() === e0);
  await p.keyboard.press("Enter"); await att("!mainOuverte()", 5000);
  await att("!!(V && !working)"); ok("vraie partie : Entrée ferme, la partie continue, l'attente n'est pas enregistrée comme un coup", await ev(`REC.moves.slice(${n0}).every(m => m[4] === "auto")`));
  for (let n = 0; n < 6 && await ev("!(V.winner !== null && V.winner !== undefined)"); n++) { await ev("void (V.ask ? answer(0) : choose((V.dec.options.find(o => o.k === 'end' || o.k === 'pass') || V.dec.options[0]).i)); 0"); await att("mainOuverte() || !!(V && !working)"); if (await P.ouverte()) { await p.waitForTimeout(450); await p.click("#bMainVue"); await att("!!(V && !working)"); } }
  const fin = await ev("JSON.stringify([V.st.t, V.st.pts])");
  await ev("recGame().then(g => startReplay(g)); 0"); await att("!!(RP && RP.r)", 120000);
  ok(`« Revoir » rejoue la partie jusqu'au même état (${fin})`, await ev("RP.r.desync == null && !mainOuverte() && !$('bMainVue')") && await ev("J(T.replay_frame(RP.r.n - 1)).then(f => JSON.stringify([f.v.st.t, f.v.st.pts]))") === fin);
  return P;
}
for (const P of await Promise.all([ordinateur(), telephone(), concession(), vraie()].map((x, i) => x.catch(e => { ok(`cas ${i + 1} : ${e.message}`, false); return { errs: [] }; }))))
  for (const e of P.errs) ok("erreur JavaScript : " + e, false);
await b.close();
process.exitCode = fails ? 1 : 0;
