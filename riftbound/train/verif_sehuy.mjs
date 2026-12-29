import { existsSync } from "node:fs";
// Robot « Sehuy » (2026-12-24, docs/wiki/pages/sehuy.md) : l'ours est l'adversaire contre l'IA. Menu (sur la neige de l'estampe, ou dans « Jouer » s'il n'y a pas la place),
// choix du niveau (scène), partie (portrait et nom, humeur quand il réfléchit, journal), fin (portrait yeux clos s'il perd), et partout où il n'a
// rien à faire : tutoriel, bac à sable. Cas piège : la légende Vi, dont la carte porte le même nom que le joueur dans le journal.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_sehuy.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
async function run(mob) {
  const T = mob ? "téléphone" : "ordinateur", errs = [];
  const pg = await (await b.newContext({ ...(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } }), serviceWorkers: "block" })).newPage();
  pg.on("pageerror", e => errs.push(String(e))); pg.on("response", r => { if (r.status() >= 400 && /sehuy/.test(r.url())) errs.push(r.status() + " " + r.url()); });
  const ev = s => pg.evaluate(s), tap = s => mob ? pg.tap(s) : pg.click(s);
  const wait = async (s, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(40); } throw new Error("attente : " + s); };
  const pret = () => wait("(()=>{const x=document.querySelector('#menu .mitem[data-m=new]');return x&&!x.disabled&&!!CAT&&!CHKLATER})()", 90000);
  await pg.goto(`http://localhost:${PORT}/train.html`); await pret();
  ok(`${T} : les 70 dessins se chargent`, await ev(`Promise.all([1,2,3,4,5,6,7,8,9,10].flatMap(n => ["calme", "pense", "clos", "estampe", "menu", "scene", "tete"].map(h => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth > 100); i.onerror = () => r(false); i.src = tete(n, h); })))).then(l => l.length === 70 && l.every(Boolean))`));
  // menu : sur la crête (calque aux dimensions de l'estampe, même cadrage) s'il y a la place, sinon dans « Jouer » ; jamais sous un texte ou un bouton
  for (const [w, h] of mob ? [[393, 851], [329, 685], [851, 393]] : [[1920, 1080], [1400, 900], [1366, 768], [1200, 850], [1000, 900], [2560, 1080]]) {
    await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(120);
    const m = await ev(`(() => { const f = document.querySelector(".accfond"), c = getComputedStyle(f), la = /sehuy-6-menu/.test(c.backgroundImage), t = document.querySelector(".sgo"), tv = t.getClientRects().length > 0;
      // le grand ours occupe x 462-868, y 538-742 dans l'estampe de 1200 x 770, cadrée « right bottom / cover »
      const k = Math.max(innerWidth / 1200, innerHeight / 770), X = innerWidth - 1200 * k, Y = innerHeight - 770 * k, o = { l: X + 462 * k, r: X + 868 * k, t: Y + 538 * k, b: Y + 742 * k };
      const gene = la ? [...document.querySelectorAll(".accin h1, .accin button, .accin h2, .accin h3, .accin .small, .accin .dtag")].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.right > o.l && r.left < o.r && r.bottom > o.t && r.top < o.b; }).map(e => e.textContent.trim().slice(0, 20)) : [];
      const b = t.parentElement.getBoundingClientRect(), q = t.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(t.parentElement.firstChild); const x = g.getBoundingClientRect();
      return { la, tv, deux: (c.backgroundSize.match(/cover/g) || []).length, gene, tete: !tv || (q.right <= b.right && q.top >= b.top - 1 && x.right <= q.left + 14), larg: document.documentElement.scrollWidth <= innerWidth + 1 }; })()`);
    ok(`${T} ${w}×${h} : menu : Sehuy ${m.la ? "sur la crête" : "dans « Jouer »"}, un seul des deux, sans gêner (${m.gene.join(", ") || "rien dessus"})`, m.la !== m.tv && (!m.la || m.deux === 2) && !m.gene.length && m.tete && m.larg);
  }
  await pg.setViewportSize(mob ? { width: 393, height: 851 } : { width: 1400, height: 900 });
  await tap("[data-m=new]"); await wait("!!document.getElementById('bStart')");
  const src = () => ev("$('sTete').getAttribute('src')");
  for (let k = 0; k < 4; k++) await ev("document.querySelector('[data-lvs=\"1\"]').click()"); ok(`${T} : niveau 10 : la scène suit (${await src()})`, /sehuy-10-scene/.test(await src()));
  for (let k = 0; k < 9; k++) await ev("document.querySelector('[data-lvs=\"-1\"]').click()"); ok(`${T} : niveau 1 : l'ourson (${await src()})`, /sehuy-1-scene/.test(await src()));
  const r = await ev("(() => { const a = $('sTete').getBoundingClientRect(), s = $('sOpp').getBoundingClientRect(), v = document.querySelector('.vlvl').getBoundingClientRect(), x = q => !(a.right <= q.left || a.left >= q.right || a.bottom <= q.top || a.top >= q.bottom); return a.width > 40 && !x(s) && !x(v); })()"); ok(`${T} : le portrait ne couvre ni le deck ni le niveau`, r);
  // partie contre Vi, niveau 1
  await ev("(() => { const o = [...$('sOpp').options]; })(); document.querySelector('.vpad.cpu').click()"); await ev("[...document.querySelectorAll('.vtile')].find(x => /^Vi,/.test(x.dataset.leg)).click()");
  await ev("$('sSeed').value = '11'; $('sFirst').value = '1'"); await tap("#bStart"); await wait("!!document.getElementById('bKeep')");
  const nom = () => ev("document.querySelector('#board .half.p1 .who').innerText.replace(/\\s+/g, ' ')");
  ok(`${T} : en partie : « ${await nom()} »`, /Sehuy/.test(await nom()) && await ev("document.querySelector('#board .half.p1 .who small').textContent === 'joue Vi'") && /niveau 1/.test(await ev("$('gmeta').textContent")));
  await ev("window.HUM = new Set(); new MutationObserver(() => { const i = document.querySelector('#board .half.p1 img.sehuy'); if (i) HUM.add(i.getAttribute('src').replace(/.*-|\\.webp/g, '') + (V.busy ? '/busy' : '')); }).observe($('board'), { childList: true }); 0");
  await tap("#bKeep");
  for (let k = 0; k < 26; k++) { await wait("!!(V && !working)"); if (await ev("V.winner !== null && V.winner !== undefined")) break;
    if (await ev("!!V.ask")) await ev("(async () => { await pump(J(T.answer('0'))); })()"); else await ev("(async () => { const o = V.dec.options, f = k => o.findIndex(x => x.k === k); await pump(J(T.act(f('play') >= 0 ? f('play') : Math.max(0, o.findIndex(x => x.k === 'pass' || x.k === 'end'))))); })()"); }
  const H = await ev("[...HUM].sort().join(' ')"); ok(`${T} : il réfléchit quand l'IA joue, jamais à ton tour (${H})`, /pense\/busy/.test(H) && !/(^| )pense( |$)|calme\/busy/.test(H));
  const L = await ev("[...document.querySelectorAll('.log div')].map(x => x.textContent)"), qui = L.filter(t => /Sehuy/.test(t));
  ok(`${T} : journal : Sehuy joue, prend, commence son tour (${qui.length} lignes ; « ${qui.find(t => / joue /.test(t)) || "" } »)`, qui.some(t => /^Sehuy joue /.test(t)) && qui.some(t => /^Tour \d+, à Sehuy de jouer/.test(t)) && !L.some(t => /^Vi (joue|prend|pioche)|à Vi de jouer/.test(t)));
  const D = JSON.parse(await ev(`JSON.stringify(["Vi joue Vi, Peacekeeper — à la base", "Vi meurt", "Déclenchement sur la chaîne : Vi", "Vi va de la base à X", "Vi est étourdi(e)", "COMBAT à X, attaquant Vi", "Tour 4, à Vi de jouer (score 1-2)", "Vi, Peacekeeper subit 2 dégât(s)", "VICTOIRE de Vi", "Vi +1 point (tenue de X) → 3"].map(dire))`));
  ok(`${T} : la carte Vi reste la carte Vi`, JSON.stringify(D) === JSON.stringify(["Sehuy joue Vi, Peacekeeper — à la base", "Vi meurt", "Déclenchement sur la chaîne : Vi", "Vi va de la base à X", "Vi est étourdi(e)", "COMBAT à X, attaquant Sehuy", "Tour 4, à Sehuy de jouer (score 1-2)", "Vi, Peacekeeper subit 2 dégât(s)", "VICTOIRE de Sehuy", "Sehuy +1 point (tenue de X) → 3"]));
  ok(`${T} : la partie enregistrée garde les légendes (${await ev("REC.names.join(' / ')")})`, await ev("REC.names[1] === 'Vi'"));
  await pg.screenshot({ path: `${OUT}/sehuy-partie-${mob ? "tel" : "ordi"}.png` });
  // fin : il ferme les yeux s'il perd, pas s'il gagne
  const fin = await ev("(async () => { await new Promise(r => setTimeout(r, 50)); const v = structuredClone(V), o = []; for (const w of [0, 1]) { const x = structuredClone(v); x.winner = w; x.dec = null; x.ask = null; x.busy = false; x.log = []; working = false; show(x); o.push(document.querySelector('#fbar img.sehuy')?.getAttribute('src') || '-'); } return o; })()");
  ok(`${T} : fin : yeux clos s'il perd, ouverts s'il gagne (${fin.join(", ")})`, /-clos/.test(fin[0]) && /-calme/.test(fin[1]));
  // ailleurs : ni au tutoriel, ni au bac à sable
  await pg.reload(); await pret(); await ev("tutoStart(); 0"); await wait("!!(TUTO && TUTO.meta === META && V && document.querySelector('#board .half.p1 .who'))");
  ok(`${T} : tutoriel : l'adversaire reste Darius (${await nom()})`, /Darius/.test(await nom()) && !(await ev("!!document.querySelector('#board img.sehuy')")) && await ev("!rival()"));
  ok(`${T} : aucune erreur (${errs.slice(0, 2).join(" ; ")})`, !errs.length);
}
try { await Promise.all([run(false), run(true)]); } catch (e) { fails++; console.log("ÉCHEC exception : " + (e && e.message)); }
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exitCode = fails ? 1 : 0;
