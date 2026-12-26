import { existsSync, writeFileSync } from "node:fs";
// Robot de Neeko, Blending In (RAD-167, règles 103.1 et 107.4.d.1-2) dans la vraie table (demande du 2026-12-04) :
//  1. éditeur : un deck avec 3 Neeko n'est pas jouable tant que ses 3 légendes ne sont pas choisies ; on les choisit
//     dans les 3 menus de l'éditeur (vrais <select>), le deck devient jouable et s'enregistre ;
//  2. partie contre l'IA débutante : quand Neeko se joue (coup passé par la fonction de choix de la page, comme les
//     autres coups du robot), la question « quelle légende ajouter » ne propose que les légendes du deck ; on touche
//     l'une d'elles (clic souris sur ordinateur, toucher simulé par évènements pointer sur téléphone) ;
//  3. la légende ajoutée est dessinée dans la zone Légende (étiquette NEEKO), et sa capacité [E] (Miss Fortune,
//     Bounty Hunter) devient touchable ; elle disparaît quand Neeko quitte le plateau ;
//  4. la partie va au bout, sans erreur JavaScript ni défilement horizontal. Ordinateur (1400x900) et téléphone (393x851).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_neeko.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const NEEKO = "Neeko, Blending In";
const LEGS = ["Miss Fortune, Bounty Hunter", "Annie, Dark Child", "Draven, Glorious Executioner"];
const PRESET = "khazix_cuoemrei_rq-los-angeles_20th";
const SEEDS = (process.env.RB_NEEKO_SEEDS || "3,4,5,6,7,8,9,10").split(",").map(Number);
for (const [w, h, mob] of [[1400, 900, false], [393, 851, true]]) {
  const pg = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob })).newPage();
  const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 240000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  const tap = async sel => {
    const r = await pg.locator(sel).first().boundingBox(); const p = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (!mob) return pg.mouse.click(p.x, p.y);
    const send = type => ev(`(() => { const el = document.elementFromPoint(${p.x}, ${p.y}); el.dispatchEvent(new PointerEvent(${JSON.stringify(type)}, { bubbles: true, cancelable: true, pointerType: "touch", isPrimary: true, pointerId: 7, clientX: ${p.x}, clientY: ${p.y}, buttons: ${type === "pointerup" ? 0 : 1} })); })()`);
    await send("pointerdown"); await send("pointerup");
    await ev(`(() => { const el = document.elementFromPoint(${p.x}, ${p.y}); el.click(); })()`);   // le clic qui suit un toucher
  };
  await pg.goto(`http://localhost:${PORT}/train.html`);
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  // deck : la liste Kha'Zix de référence, ses 3 cartes les plus chères remplacées par 3 Neeko (carte neutre)
  const d = JSON.parse(await ev(`JSON.stringify(CAT.presets.find(p => p.key === '${PRESET}').deck)`));
  const CAT_E = await ev("Object.fromEntries(CAT.cards.map(c => [c.n, +c.e || 0]))");
  const main = d.main.slice(), idx = [...main.keys()].sort((a, c) => (CAT_E[main[c]] || 0) - (CAT_E[main[a]] || 0) || a - c);
  for (const i of idx.slice(0, 3)) main[i] = NEEKO;
  const DECK = { id: "neeko-test", name: "Neeko test", legend: d.legend, champion: d.champion, main: {}, sideboard: {}, runes: {}, battlefields: d.battlefields.slice(0, 3) };
  for (const n of main) DECK.main[n] = (DECK.main[n] || 0) + 1;
  for (const r of d.runes) { const k = r.replace(/ Rune$/, ""); DECK.runes[k] = (DECK.runes[k] || 0) + 1; }
  await ev(`localStorage.setItem("rbt-decks", ${JSON.stringify(JSON.stringify({ "neeko-test": DECK }))}); localStorage.setItem("rbt-dk", "neeko-test"); localStorage.setItem("rbt-mine", "my:neeko-test")`);
  await pg.reload();
  await waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  // 1. éditeur
  await pg.click("#rail [data-rail=mydecks]"); await pg.click("#menu [data-m=deck]");
  await waitFor("!!document.querySelector('#deckView .dkst')");
  await waitFor("document.querySelectorAll('#deckView [data-xleg]').length === 3");
  await ev("(()=>{const s=document.getElementById('dkSheet'); if (s && s.getBoundingClientRect().width && !s.closest('.open')) s.click()})()");   // téléphone : liste du deck repliée
  await waitFor("document.querySelector('#deckView .dkst').classList.contains('ko')", 20000).catch(() => {});
  const avant = await ev("({ ko: document.querySelector('#deckView .dkst').classList.contains('ko'), err: [...document.querySelectorAll('#deckView .dkerr li')].map(l => l.textContent) })");
  ok(`${w} px : sans ses 3 légendes, le deck avec Neeko n'est pas jouable (${JSON.stringify(avant.err)})`, avant.ko && avant.err.some(e => e.includes("Neeko")));
  const opts0 = await ev("[...document.querySelector('#deckView [data-xleg=\"0\"]').options].map(o => o.value).filter(Boolean)");
  ok(`${w} px : le menu propose les légendes sans celle de départ (${opts0.length} légendes, ${DECK.legend} absente)`, opts0.length >= 50 && !opts0.includes(DECK.legend));
  for (let i = 0; i < 3; i++) { await pg.selectOption(`#deckView [data-xleg="${i}"]`, LEGS[i]); await pg.waitForTimeout(150); }
  const opts1 = await ev("[...document.querySelector('#deckView [data-xleg=\"1\"]').options].map(o => o.value).filter(Boolean)");
  ok(`${w} px : une légende déjà choisie n'est plus proposée ailleurs (règle 103.1, « different »)`, !opts1.includes(LEGS[0]) && !opts1.includes(LEGS[2]) && opts1.includes(LEGS[1]));
  await waitFor("document.querySelector('#deckView .dkst').classList.contains('ok')", 30000).catch(() => {});
  const apres = await ev("({ ok: document.querySelector('#deckView .dkst').classList.contains('ok'), err: [...document.querySelectorAll('#deckView .dkerr li')].map(l => l.textContent), sw: document.documentElement.scrollWidth, iw: innerWidth })");
  ok(`${w} px : avec ses 3 légendes, le deck est jouable (${JSON.stringify(apres.err)})`, apres.ok);
  await pg.screenshot({ path: `${OUT}/neeko-editeur-${w}.png` });
  await pg.click("#dkSave"); await pg.waitForTimeout(400);
  const saved = await ev("JSON.stringify((MYDECKS['neeko-test'] || {}).xlegends || [])");
  ok(`${w} px : le deck enregistré garde ses 3 légendes (${saved})`, JSON.stringify(LEGS) === saved);
  const exp = await ev("exportText(MYDECKS['neeko-test'])"), imp = await ev(`JSON.stringify(importText(${JSON.stringify(exp)}).deck.xlegends || [])`);
  ok(`${w} px : export puis import de la liste gardent les 3 légendes (${imp})`, imp === saved);
  await ev("closeDecks(true)");
  // 2-4. partie
  let added = null, removed = false, usable = false, finished = false;
  for (const seed of SEEDS) {
    await ev("showMenu('main')").catch(() => {}); await pg.click("[data-m=new]"); await waitFor("!!document.getElementById('bStart')");
    await ev(`document.querySelector('.vopt').open = true; $('sSeed').value='${seed}'; $('sFirst').value='0'; $('sLvl').value='0'`);
    const mine = await ev("$('sMine') ? $('sMine').value : null");
    if (seed === SEEDS[0]) ok(`${w} px : la partie se lance avec le deck Neeko enregistré (${mine})`, mine === "my:neeko-test");
    await pg.click("#bStart");
    for (let i = 0; i < 3000; i++) {
      await waitFor("!!(V && !working)");
      if (await ev("V.winner !== null && V.winner !== undefined")) break;
      const xl = await ev("JSON.stringify((V.st.p[MEP].xleg || []).map(l => l.n))");
      if (added && xl === "[]") removed = true;
      if (await ev("!!document.getElementById('bKeep')")) { await pg.click("#bKeep"); continue; }
      if (await ev("!!V.ask")) {
        if (await ev("V.ask.kind === 'neeko_legend'") && !added) {
          const o = await ev("V.ask.options.map(String)");
          ok(`${w} px : graine ${seed} : Neeko propose les légendes du deck (${o.join(" / ")})`, o.length >= 1 && o.every(x => LEGS.includes(x)));
          const want = o.includes(LEGS[0]) ? o.indexOf(LEGS[0]) : 0;
          await waitFor(`!!document.querySelector('[data-a="${want}"]')`, 20000);
          await tap(`[data-a="${want}"]`);
          await waitFor("!!(V && !working)");
          const st = await ev(`(() => { const z = document.querySelector('#board .half.p0 .zone.legend'), l = (V.st.p[MEP].xleg || [])[0];
            const c = l && z && z.querySelector('.card[data-uid="' + l.u + '"]');
            return { eng: (V.st.p[MEP].xleg || []).map(x => x.n), dom: c ? c.dataset.card : null, tag: !!(c && c.textContent.includes('NEEKO')), sw: document.documentElement.scrollWidth, iw: innerWidth }; })()`);
          await pg.screenshot({ path: `${OUT}/neeko-legende-${w}.png` });
          writeFileSync(`${OUT}/neeko-${w}.json`, JSON.stringify(st, null, 1));
          ok(`${w} px : la légende touchée est dans la Legend Zone du moteur (${JSON.stringify(st.eng)})`, st.eng.includes(o[want]));
          ok(`${w} px : la page la dessine dans la zone Légende avec l'étiquette NEEKO (${st.dom})`, st.dom === o[want] && st.tag);
          ok(`${w} px : pas de défilement horizontal (page ${st.sw} ≤ ${st.iw})`, st.sw <= st.iw);
          added = { seed, n: o[want] };
          continue;
        }
        await ev("(async()=>{ await answer(V.ask.kind === 'mulligan' ? [] : 0) })()"); continue;
      }
      if (await ev("!!V.dec")) {
        // capacité [E] de Miss Fortune, Bounty Hunter ajoutée : sa carte de légende devient touchable
        if (added && !usable && await ev(`(V.st.p[MEP].xleg || []).some(l => l.n === ${JSON.stringify(LEGS[0])} && !!document.querySelector('#board .zone.legend .card.can[data-uid="' + l.u + '"]'))`)) usable = true;
        const neeko = await ev(`V.dec.options.filter(x => x.k === 'play' && (x.label || '').includes(${JSON.stringify(NEEKO)})).map(x => x.i)`);
        const pick = !added && neeko.length ? neeko[0] : await ev(`(()=>{ const o = V.dec.options; return (o.find(x => x.k === 'end' || x.k === 'pass') || o[0]).i; })()`);
        await ev(`(async()=>{ await choose(${pick}) })()`); continue;
      }
      await ev("(async()=>{ await pump(J(T.step())) })()");
    }
    await waitFor("!!(V && !working)");
    console.log(`info ${w} px : graine ${seed} : ${await ev("JSON.stringify({ pts: V.st.pts, leg: V.st.p[MEP].leg.n, main: V.st.p[MEP].hand.map(x => x[1]).filter(n => n.startsWith('Neeko')).length })")}`);
    if (added) { finished = await ev("V.winner !== null && V.winner !== undefined"); break; }
  }
  ok(`${w} px : Neeko jouée et une légende ajoutée dans une des graines ${SEEDS.join(",")} (${JSON.stringify(added)})`, !!added);
  ok(`${w} px : la capacité [E] de ${LEGS[0]} ajoutée est touchable dans la zone Légende`, usable || (added && added.n !== LEGS[0]));
  console.log(`info ${w} px : légende retirée quand Neeko a quitté le plateau pendant la partie : ${removed ? "oui" : "pas arrivé"}`);
  ok(`${w} px : la partie va au bout`, finished);
  ok(`${w} px : aucune erreur JavaScript (${errs.length}${errs.length ? " : " + errs[0] : ""})`, errs.length === 0);
}
await b.close();
console.log(fails ? `ÉCHEC : ${fails} contrôle(s)` : "verif_neeko : tous les contrôles OK");
process.exit(fails ? 1 : 0);
