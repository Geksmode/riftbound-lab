import { existsSync } from "node:fs";
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
// Robot du sideboard de l'IA (match_::sideboard_ia) : BO3 Akali contre Ornn, manche 1 enregistrée comme gagnée, écran de la
// manche 2 (« Sehuy a échangé N cartes »), puis manche 2 lancée avec le deck échangé, et retour au deck de départ en manche 3.
// Usage : comme verif_match.mjs.
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771";
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0;
const ok = (n, v) => { console.log((v ? "OK   " : "ÉCHEC") + " " + n); if (!v) fails++; };
const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errs = [];
pg.on("pageerror", e => errs.push(String(e)));
const ev = s => pg.evaluate(s);
const attend = s => pg.waitForFunction(s, null, { timeout: 120000 });
await pg.goto(`http://localhost:${PORT}/train.html`);
await attend("(()=>{const b=document.querySelector('#menu .mitem[data-m=deck]');return b&&!b.disabled&&!!CAT&&!CHKLATER})()");
const AK = "akali_lovestorm_manila-showdown_6th", OR = "ornn_pow-kapi_budapest-showdown_1st";
// manche 1 enregistrée par le moteur, sans la jouer ; puis le vrai écran de préparation
await ev(`(async()=>{ const st=await J(T.match_new('bo3',12,${JSON.stringify(AK)},${JSON.stringify(OR)}));
  const n1=await J(T.match_next(JSON.stringify(st),${JSON.stringify(AK)},${JSON.stringify(OR)}));
  window.__n1=n1; const bf=[n1.allowed[0], n1.ai_bf||n1.opp_bf||n1.allowed[0]];
  const s2=await J(T.match_record(JSON.stringify(st),0,JSON.stringify(bf),0));
  MATCH={id:'t',mode:'bo3',st:s2,mine:${JSON.stringify(AK)},opp:${JSON.stringify(OR)},mk:${JSON.stringify(AK)},ok:${JSON.stringify(OR)},lvl:'1',deck:engineDeck(${JSON.stringify(AK)}),sb:{2:true},cur:null};
  await matchPrep(); })()`);
ok("manche 1 : l'IA ne sideboarde pas", await ev("!window.__n1.ai_swaps"));
const n = await ev("MATCH.nx.ai_swaps || 0"), txt = await ev("(document.getElementById('pAiSb')||{}).textContent||''");
ok(`manche 2 : l'IA échange des cartes (${n})`, n > 0);
ok(`manche 2 : l'écran le dit (« ${txt} »)`, txt.includes(String(n)));
const taille = await ev("(d=>{const n=x=>Array.isArray(x)?x.length:Object.values(x).reduce((a,y)=>a+y,0);return [n(d.main),n(d.sideboard)]})(JSON.parse(MATCH.opp))").catch(e => String(e));
ok(`manche 2 : tailles du deck et du sideboard de l'IA gardées (${taille})`, Array.isArray(taille) && [39, 40].includes(taille[0]) && taille[1] <= 10);
await pg.screenshot({ path: `${OUT}/sideboard-ia.png` });
await ev("(()=>{const x=document.querySelector('[data-pbf]'); if(x) x.click();})()");
await ev("(()=>{const x=document.getElementById('pNext'); if(x) x.click();})()");
await attend("!!document.getElementById('bLaunch')");
await ev("(()=>{const x=document.querySelector('[data-pf=\"0\"]'); if(x) x.click();})()");
await ev("document.getElementById('bLaunch').click()");
await attend("V && META && REC && REC.match && REC.match.game===2").then(() => ok("manche 2 lancée contre le deck échangé", true), () => ok("manche 2 lancée contre le deck échangé", false));
ok("le deck de départ de l'IA est gardé pour la manche 3", await ev(`MATCH.opp0 === ${JSON.stringify(OR)}`));
ok(`aucune erreur JavaScript ${errs.join(" | ").slice(0, 300)}`, errs.length === 0);
await b.close();
console.log(fails ? `\n${fails} échec(s)` : "\nTout est vert.");
process.exit(fails ? 1 : 0);
