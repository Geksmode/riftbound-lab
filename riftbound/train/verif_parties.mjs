import { existsSync, readFileSync } from "node:fs";
import { ouvrePlus } from "./robot_plus.mjs";
// Robot de « Mes parties » : résumé et statistiques d'un match (parties.js, 2026-12-28), ordinateur et téléphone (toucher simulé).
// 1. Partie jouée ici puis concédée : statistiques gardées sans le journal, points égaux au score, ligne et détail lisibles.
// 2. La même, importée sans ses statistiques : « Les calculer » la rejoue (coup repris compris) et retrouve les mêmes chiffres. Une vraie
//    partie de l'utilisateur jouée avec un ancien moteur (riftbound/train/games/games) finit autrement : aucun chiffre n'est donné.
// 3. Statistiques abîmées ou piégées dans un fichier importé : ignorées, rien n'entre dans la page. Rien ne déborde.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_parties.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const VRAIE = JSON.parse(readFileSync(new URL("games/games/mvs86066-4496342.json", import.meta.url), "utf8"));
async function run(mob) {
  const T = mob ? "téléphone" : "ordinateur", ctx = await b.newContext(mob ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 810 } }), pg = await ctx.newPage();
  const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  const ev = (s, a) => pg.evaluate(s, a), wait = s => pg.waitForFunction(s, null, { timeout: 45000 });
  const tap = async s => { await ouvrePlus(pg, s, mob); return mob ? pg.tap(s) : pg.click(s); };
  await pg.goto(`http://localhost:${PORT}/train.html?lang=fr`); await wait("READY && !!CAT");
  // 1. partie jouée
  await tap("#menu [data-m=new]"); await wait("!!document.getElementById('bStart')"); await ev("$('sSeed').value = '7'; $('sFirst').value = '0'; $('sLvl').value = '1'"); await tap("#bStart");
  await wait("!!document.getElementById('bKeep')"); await tap("#bKeep");
  for (let k = 0; k < 24; k++) { if (k === 6) { await wait("!!(V && !working) && !$('bUndo').disabled"); await tap("#bUndo"); }
    await wait("!!(V && !working)"); if (await ev("V.winner !== null && V.winner !== undefined || V.st.t > 7")) break;
    if (await ev("!!V.ask")) await ev("answer(0)");
    else await ev("(() => { const o = V.dec.options, f = k => o.find(x => x.k === k); return choose((f('move') || f('play') || f('pass') || f('end') || o[0]).i); })()"); }
  await wait("!!(V && !working)"); const direct = await ev("({ pts: V.st.pts, t: V.st.t, morts: LOG.filter(l => / meurt$/.test(l[1])).length, sans: LOG.filter(l => / meurt$/.test(l[1]) && l.length < 3).length })");
  await ev("(async () => { REC.result = { winner: 1, pts: V.st.pts, turn: V.st.t, conceded: true }; recDuree(); REC.st = recStats(); recSave(true); })()");
  await wait("Object.values(localGames()).some(g => g.result)");   // la partie finie : une sauvegarde automatique en cours de partie a pu passer avant (CI du 2026-12-28)
  const g1 = await ev("Object.values(localGames())[0]"), P = (s, i) => s.pt.filter(p => p[1] === i).length;
  ok(`${T} : partie jouée : statistiques gardées, sans le journal, points égaux au score ${JSON.stringify(direct)}`, !g1.log && !!g1.st && P(g1.st, 0) === direct.pts[0] && P(g1.st, 1) === direct.pts[1] && g1.st.to.length === direct.t && g1.st.j[0].length > 0 && g1.st.d > 0);
  // 2. la même sans ses statistiques, puis une vraie partie d'un ancien moteur
  const { log, ...old } = VRAIE, nue = JSON.parse(JSON.stringify({ ...g1, id: "sans-stats", du: 0 })); delete nue.st; await ev("showMenu('games')"); await wait("!!$('fImpGames')");
  const importe = g => pg.setInputFiles("#fImpGames", { name: "p.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(g)) });
  await importe([nue, old]); await wait(`!!document.querySelector('[data-gd="${nue.id}"]') && !!document.querySelector('[data-gd="${old.id}"]')`);
  await tap(`[data-gd="${nue.id}"]`); ok(`${T} : partie d'avant : proposée au calcul, aucun chiffre inventé`, await ev(`!!document.querySelector('[data-gcalc="${nue.id}"]') && !document.querySelector('[data-partie="${nue.id}"] .gcmp')`));
  await tap(`[data-gcalc="${nue.id}"]`); await wait(`!!document.querySelector('[data-partie="${nue.id}"] .gcmp')`);
  const st2 = await ev(`localGames()['${nue.id}'].st`), z = s => JSON.stringify([s.j, s.pi, s.co, s.pe, s.pt, s.to]), rep = nue.moves.filter(m => m[0] === "undo").length;
  ok(`${T} : rejeu (${rep} coup repris) : mêmes chiffres que pendant la partie, unités perdues ${st2.pe}`, rep > 0 && z(st2) === z(g1.st));
  await tap(`[data-gd="${old.id}"]`); await tap(`[data-gcalc="${old.id}"]`); await wait(`/indisponibles/.test(document.querySelector('[data-partie="${old.id}"] .gdet').textContent)`);
  ok(`${T} : partie d'un ancien moteur, rejeu différent : dit indisponible, aucun chiffre`, await ev(`!document.querySelector('[data-partie="${old.id}"] .gcmp') && !localGames()['${old.id}'].st`)); await tap(`[data-gd="${old.id}"]`);
  const large = () => ev("(() => { const M = $('menu'); return M.scrollWidth <= innerWidth && [...M.querySelectorAll('.gligne *')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1); }); })()");
  await pg.waitForTimeout(300); ok(`${T} : ligne ouverte : frise de ${nue.result.turn} tours, rien ne déborde`, await ev(`document.querySelectorAll('[data-partie="${nue.id}"] .gn').length`) === nue.result.turn && await large());
  await ev(`document.querySelector('[data-partie="${nue.id}"]').scrollIntoView()`); await pg.screenshot({ path: `${OUT}/parties-${mob ? "tel" : "ordi"}.png` });
  if (!mob) { await pg.hover(`[data-gd="${nue.id}"]`); await pg.waitForTimeout(200); const fd = await ev(`getComputedStyle(document.querySelector('[data-gd="${nue.id}"]')).backgroundColor`);
    ok(`${T} : ligne survolée : le fond reste sombre, le texte lisible (${fd})`, /^rgba\(.*, 0(\.[01]\d*)?\)$/.test(fd)); }
  await tap(`[data-partie="${nue.id}"] [data-gcarte] >> nth=0`); await wait("!$('modal').hidden"); ok(`${T} : carte jouée touchée : sa fiche`, await ev("!!$('mbox').querySelector('.csheet')")); await ev("closeModal()");
  await tap(`[data-gd="${nue.id}"]`); ok(`${T} : la ligne se referme`, await ev(`document.querySelector('[data-partie="${nue.id}"] .gdet').hidden`));
  ok(`${T} : invité d'un duel : ses pioches comptées à sa place`, await ev("JSON.stringify(matchStats([[1, 'Tu pioches Defy'], [1, 'Akali pioche une carte'], [1, 'Tu pioches Defy']], ['Akali', 'LeBlanc'], typeDe, 1).pi)") === "[1,2]");
  // 3. données piégées
  const x = "<img src=x onerror=window.PIEGE=1>", st = st2;
  await importe([{ ...nue, id: "piege1", names: [x, x], st: { ...st, j: [[x], [x]], pt: [[1, 0, "c", x]] } }, { ...nue, id: "piege2", st: { ...st, pt: [[1, 5, "c", "x"]] } }, { ...nue, id: "piege3", st: { v: 1, j: 3 } }]);
  await pg.waitForTimeout(600); for (const id of ["piege1", "piege2", "piege3"]) if (await ev(`!!document.querySelector('[data-gd="${id}"]')`)) await tap(`[data-gd="${id}"]`);
  await pg.waitForTimeout(300); ok(`${T} : statistiques piégées ou abîmées : rien ne s'exécute, forme fausse ignorée`, await ev("!window.PIEGE && !$('menu').querySelector('.gligne img') && !!document.querySelector('[data-gcalc=\"piege2\"]') && !!document.querySelector('[data-gcalc=\"piege3\"]')"));
  ok(`${T} : aucune erreur (${errs.slice(0, 2).join(" ; ")})`, !errs.length); await ctx.close();
}
const R = await Promise.allSettled([run(false), run(true)]); for (const r of R) if (r.status === "rejected") { fails++; console.log("ÉCHEC exception : " + r.reason.message); }
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exit(fails ? 1 : 0);
