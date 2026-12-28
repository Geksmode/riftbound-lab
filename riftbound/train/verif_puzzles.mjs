import { existsSync } from "node:fs";
// Robot de la page des puzzles (2026-12-18 : puzzles Akali contre Yi joués sur le moteur de la table, plus de moteur JS).
// 1. Plus d'entrée dans S'entraîner (2026-12-28), puzzles.html s'ouvre par son adresse ; 6 puzzles, chacun avec son lien #pos= vers la table,
//    solution et leçon repliées.
// 2. Chaque lien ouvre l'exercice dans la table : bac à sable, place jugée = joueur 1 (Akali) humain, Yi joué par l'IA,
//    battlefields et unités d'Akali posés comme écrit dans puzzles.json.
// 3. « Tuer avant le combat » joué de bout en bout au clic : Shuriken Flip sur le Pit Rookie en déplaçant Kai'Sa,
//    verdict de l'IA affiché, « Continuer », la partie va au bout du showdown : Akali contrôle Grove of the God-Willow.
// 4. Téléphone, toucher simulé (393×851) : page sans défilement horizontal, boutons de 44 px, un puzzle ouvert au toucher.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_puzzles.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", ROOT = `http://localhost:${PORT}/`;
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];
async function open(url, viewport = { width: 1400, height: 900 }, touch = false, table = true) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
  const pg = await ctx.newPage(); pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  await pg.goto(url);
  if (table) await waitFor("typeof READY !== 'undefined' && READY");
  return { pg, ev, waitFor, ctx };
}
const settle = P => P.waitFor("!!(V && !working && (V.dec || V.ask || (V.winner !== null && V.winner !== undefined)))", 300000);

// ---------------------------------------------------------------- 1. menu et page
const T = await open(ROOT + "train.html");
await T.ev("menuRender('train')");
ok("S'entraîner : ni Exercices ni Puzzles dans la liste", await T.ev("document.querySelectorAll('#menu .tligne').length > 0 && !document.querySelector('#menu [data-m=puz], #menu [data-m=puzzles]')"));
await T.pg.goto(ROOT + "puzzles.html");
await T.waitFor("document.querySelectorAll('section.pz').length > 0", 30000);
const PZ = await T.ev("PUZZLES");
const links = await T.ev("[...document.querySelectorAll('a.play')].map(a => a.href)");
ok(`puzzles.html : ${PZ.length} puzzles`, PZ.length === 6 && links.length === 6);
ok("chaque puzzle ouvre la table par un lien #pos=", links.every(h => /\/train\.html#pos=0[A-Za-z0-9_-]+$/.test(h)));
ok("solutions et leçons repliées", await T.ev("[...document.querySelectorAll('section.pz details')].every(d => !d.open)"));
await T.pg.screenshot({ path: OUT + "/puzzles-1400.png", fullPage: true });
await T.ctx.close();

// ---------------------------------------------------------------- 2. chaque position s'ouvre dans la table
for (const [k, p] of PZ.entries()) {
  const P = await open(links[k]);
  await settle(P);
  const st = await P.ev("({ on: bacOn(), puz: BAC && BAC.puz, me: V.me, ai: META.bac, bf: V.st.bfs.map(x => x.n), meta: $('gmeta').textContent, u0: [...V.st.p[0].base, ...V.st.bfs.flatMap(x => x.u)].filter(u => u.c === 0).map(u => u.n) })");
  const want = [...(p.position.p[0].base || []), ...(p.position.p[0].bfs || []).flat()];
  ok(`${p.id} : exercice ouvert (Akali humain jugée, Yi IA) — ${st.meta}`, st.on && st.puz === 0 && st.me === 0 && st.ai[0] === false && st.ai[1] === true && /^Exercice/.test(st.meta));
  ok(`${p.id} : battlefields ${st.bf.join(" / ")}, unités d'Akali ${st.u0.join(", ")}`,
    JSON.stringify(st.bf) === JSON.stringify(p.position.bf) && want.every(n => st.u0.includes(n)));
  if (p.id === "flip") {
    // ---------------------------------------------------------------- 3. solution jouée au clic
    const i = await P.ev(`(() => { const ks = V.st.p[0].base.find(u => u.n === "Kai'Sa, Survivor").u; const o = V.dec.options.find(o => o.label.includes("joue Shuriken Flip (cible Pit Rookie adverse, vers Grove") && o.mover === ks); return o ? o.i : -1; })()`);
    ok("flip : le coup de la solution est proposé (Shuriken Flip, Kai'Sa déplacée)", i >= 0);
    await P.ev(`choose(${i})`);
    await P.waitFor("!!document.getElementById('bacVerdict')", 400000);
    ok(`flip : verdict de l'IA « ${await P.ev("$('bacVerdict').textContent")} »`, (await P.ev("$('bacVerdict').textContent")).length > 10);
    await P.pg.screenshot({ path: OUT + "/puzzles-verdict.png" });
    await P.ev("$('bacCont').click()"); await settle(P);
    for (let n = 0; n < 40; n++) {
      if (await P.ev("!!V.ask")) { await P.ev("answer(Math.max(0, V.ask.options.findIndex(o => /Calm/.test(o))))"); await settle(P); continue; }
      const pass = await P.ev("(V.dec && V.dec.options.find(o => o.label === 'passe') || {}).i");
      if (pass === undefined) break;
      await P.ev(`choose(${pass})`); await settle(P);
    }
    ok(`flip : Akali contrôle Grove of the God-Willow, Kai'Sa dessus (${await P.ev("JSON.stringify(V.st.bfs[1].u.map(u => u.n))")})`,
      await P.ev("V.st.bfs[1].c === 0 && V.st.bfs[1].u.some(u => u.n === \"Kai'Sa, Survivor\" && u.c === 0)"));
    await P.pg.screenshot({ path: OUT + "/puzzles-flip-fin.png" });
  }
  await P.ctx.close();
}

// ---------------------------------------------------------------- 4. téléphone
{
  const M = await open(ROOT + "puzzles.html", { width: 393, height: 851 }, true, false);
  await M.waitFor("document.querySelectorAll('section.pz').length === 6", 30000);
  ok("téléphone : pas de défilement horizontal", await M.ev("document.documentElement.scrollWidth <= innerWidth + 1"));
  ok("téléphone : boutons « Jouer » de 44 px au moins", await M.ev("[...document.querySelectorAll('a.play')].every(a => a.getBoundingClientRect().height >= 44)"));
  await M.pg.screenshot({ path: OUT + "/puzzles-393.png" });
  await M.pg.tap("section.pz:nth-of-type(2) a.play");
  await M.pg.waitForURL(/train\.html/, { timeout: 30000 });
  await M.waitFor("typeof READY !== 'undefined' && READY");
  await settle(M);
  ok("téléphone : le puzzle 2 s'ouvre au toucher", await M.ev("bacOn() && BAC.puz === 0 && V.st.bfs[1].u.some(u => u.n === 'First Mate')"));
  await M.pg.screenshot({ path: OUT + "/puzzles-393-table.png" });
  await M.ctx.close();
}
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
