import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
// Robot de la page « preuve » (2026-12-10, idée d'UltraRift). Les chiffres affichés sont recomptés ici, à part :
// 1. cartes : le total, les jouables et les bloquées affichés = ceux du catalogue que la table charge (même moteur) ;
// 2. parties de référence = lignes de rust/tests/data/golden.txt ; tests = « #[test] » du crate ; robots = ceux de
//    scripts/verifier.sh ; fuzz = RB_FUZZ par défaut × paquets ;
// 3. lien depuis le menu de la table, version anglaise, téléphone (393×851) sans défilement horizontal.
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_preuve.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0; const ok = (n, v) => { if (!v) fails++; console.log((v ? "OK   " : "ÉCHEC") + " " + n); };
const errs = [];
async function page(url, viewport = { width: 1400, height: 900 }, touch = false) {
  const pg = await (await b.newContext({ viewport, hasTouch: touch, isMobile: touch })).newPage();
  pg.on("pageerror", e => errs.push(String(e)));
  const ev = s => pg.evaluate(s);
  const waitFor = async (s, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(100); } throw new Error("attente : " + s); };
  await pg.goto(url); return { pg, ev, waitFor };
}
// comptes faits ici, sans la page
const golden = readFileSync(join(ROOT, "rust/tests/data/golden.txt"), "utf8").split("\n").filter(l => l.trim()).length;
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".rs") ? [join(d, e.name)] : []);
const tests = [...walk(join(ROOT, "rust/src")), ...readdirSync(join(ROOT, "rust/tests")).filter(f => f.endsWith(".rs")).map(f => join(ROOT, "rust/tests", f))]
  .reduce((a, f) => a + (readFileSync(f, "utf8").match(/#\[test\]/g) || []).length, 0);
const ver = readFileSync(join(ROOT, "scripts/verifier.sh"), "utf8");
const robots = new Set([...ver.match(/ROBOTS="([^"]+)"/s)[1].matchAll(/\w+:(verif_\w+):\d+/g)].map(m => m[1])).size;
const fuzz = +ver.match(/RB_FUZZ:-(\d+)/)[1] * (ver.match(/^MODULES="([^"]+)"/m)[1].split(/\s+/).length + 1);

// la table : catalogue de référence, puis le lien du menu
const T = await page(`http://localhost:${PORT}/train.html`);
await T.waitFor("typeof READY !== 'undefined' && READY && !!CAT");
const ref = await T.ev("({ t: CAT.cards.length, m: CAT.cards.filter(c => c.m).length })");
ok("menu : entrée « Ce que vérifie le moteur »", await T.ev("(menuRender('reglages'), !!document.querySelector('#menu [data-m=preuve]'))"));
await T.ev("menuRender('reglages'); document.querySelector('#menu [data-m=preuve]').click()");
await T.pg.waitForURL(/preuve\.html/);
const P = T;
await P.waitFor("!!window.__CARDS && !!window.__P");
const shown = await P.ev("({ c: window.__CARDS, big: [...document.querySelectorAll('#cards .big')].map(x => +x.textContent), g: +document.querySelector('#golden .big').textContent, t: +document.querySelector('#tests .big').textContent, r: +document.querySelector('#robots .big').textContent, f: +document.querySelector('#fuzz .big').textContent, rules: +document.querySelector('#rules .big').textContent })");
ok(`cartes : ${shown.big.join(" / ")} (jouables / bloquées / total) = catalogue de la table (${ref.m} / ${ref.t - ref.m} / ${ref.t})`, shown.big[0] === ref.m && shown.big[1] === ref.t - ref.m && shown.big[2] === ref.t);
ok(`cartes bloquées nommées : ${shown.c.blocked.length} ligne(s) (${shown.c.blocked.slice(0, 3).join(", ")})`, (await P.ev("document.querySelectorAll('#cards td.ko').length")) === shown.c.blocked.length);
ok(`parties de référence : ${shown.g} = lignes de golden.txt (${golden})`, shown.g === golden);
ok(`tests : ${shown.t} = #[test] comptés ici (${tests})`, shown.t === tests);
ok(`robots : ${shown.r} = robots de verifier.sh (${robots})`, shown.r === robots);
ok(`fuzz : ${shown.f} parties = RB_FUZZ × paquets (${fuzz})`, shown.f === fuzz);
ok(`règles citées : ${shown.rules} (> 0)`, shown.rules > 0);
ok("version : moteur et lien vers les vérifications du commit", /commit/.test(await P.ev("$('ver').textContent")));
ok("chaque section a sa commande", (await P.ev("document.querySelectorAll('pre').length")) >= 5);
await P.pg.screenshot({ path: OUT + "/preuve-1400.png", fullPage: true });
// anglais, téléphone
const E = await page(`http://localhost:${PORT}/preuve.html?lang=en`, { width: 393, height: 851 }, true);
await E.waitFor("!!window.__CARDS && !!window.__P");
ok(`anglais : « ${await E.ev("$('h1').textContent")} »`, /What the engine checks/.test(await E.ev("$('h1').textContent")) && /playable cards/.test(await E.ev("$('cards').textContent")));
ok("téléphone : pas de défilement horizontal", await E.ev("document.documentElement.scrollWidth <= innerWidth + 1"));
await E.pg.screenshot({ path: OUT + "/preuve-393-en.png" });
ok("aucune erreur JavaScript" + (errs.length ? " : " + errs.slice(0, 2).join(" / ") : ""), errs.length === 0);
await b.close();
process.exitCode = fails ? 1 : 0;
