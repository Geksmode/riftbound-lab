import { existsSync, readFileSync } from "node:fs";
// Robot des arts alternatifs et des jetons (demande de l'utilisateur, 2026-12-26) : chaque jeton du moteur a son image sur le plateau ;
// page Cartes, fiche et éditeur de deck : on choisit l'art d'une carte, il se voit partout (catalogue, deck, partie), survit au
// rechargement et se retire ; un choix inconnu est ignoré ; un battlefield change aussi le décor de sa zone.
// Un exemplaire à la fois (demande du 2026-12-28 : « le skin change pour tout le monde ») : dans l'éditeur, l'art choisi sur une image ne touche
// qu'elle et la suit ; en partie miroir, un seul des exemplaires en main le porte, jusque sur le plateau, après reprise et au replay ; jamais l'adversaire.
// Joué deux fois : ordinateur 1400×900 (souris) et téléphone 393×851 (toucher simulé).
// Usage : (cd build && python3 -m http.server 8771 &) ; node verif_arts.mjs <dossier des captures> [port]
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8771", AK = "Akali, Rogue Assassin", KDA = "kda-004-sig-005", OVN = "ven-189";
const JETONS = ["Recruit", "Mech", "Sand Soldier", "Tentacle", "Shadow Clone", "Sprite", "Bird", "Reflection"], OBJETS = ["Gold", "Bomb"];
const b = await chromium.launch(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {});
let fails = 0;
async function run(mob) {
  const T = mob ? "téléphone" : "ordinateur", errs = [], ok = (n, v) => { if (!v) fails++; console.log(`${v ? "OK   " : "ÉCHEC"} ${T} : ${n}`); };
  const pg = await (await b.newContext({ ...(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } }), deviceScaleFactor: 1, serviceWorkers: "block" })).newPage();
  pg.on("pageerror", e => errs.push(String(e))); pg.on("response", r => { if (r.status() >= 400 && /\/(alt|atlas|hd|decors)\//.test(r.url())) errs.push(r.status() + " " + r.url()); });
  const ev = s => pg.evaluate(s), clic = s => mob ? pg.tap(s) : pg.click(s);
  const wait = async (s, ms = 90000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await ev(s)) return; } catch (e) {} await pg.waitForTimeout(60); } throw new Error("attente : " + s); };
  const pret = () => wait("(()=>{const x=document.querySelector('#menu .mitem[data-m=new]');return x&&!x.disabled&&!!CAT&&!CHKLATER})()");
  const shot = n => pg.screenshot({ path: `${OUT}/arts-${n}-${mob ? "tel" : "ordi"}.png` });
  const fond = q => ev(`(() => { const e = document.querySelector(${JSON.stringify(q)}); return e ? getComputedStyle(e).backgroundImage : ""; })()`);
  await pg.addInitScript(() => { if (!localStorage.getItem("rbt-arts")) localStorage.setItem("rbt-arts", JSON.stringify({ "Falling Star": "nimporte/quoi", "Calm Rune": 3 })); });
  await pg.goto(`http://localhost:${PORT}/train.html`); await pret();
  ok("un choix enregistré inconnu est ignoré", await ev(`!altDe("Falling Star") && !altDe("Calm Rune") && art("Falling Star").includes("img/")`));
  const inc = await ev("Object.keys(ALT).filter(n => !IMG[n] && !ATL[n])"); ok(`toute carte à variantes est connue de la table (${await ev("Object.keys(ALT).length")}) ${inc.join(", ")}`, !inc.length);
  // page Cartes
  await ev("showMenu('cards')"); await wait("!!document.getElementById('cQ')"); await pg.fill("#cQ", AK);
  await wait(`document.querySelectorAll('[data-cc]').length === 1`); if (mob) await clic("[data-cc]");
  await wait("document.querySelectorAll('[data-artn]').length === 5"); ok("la fiche d'Akali propose l'art d'origine et 4 autres", true);
  await clic(`[data-artv="${KDA}"]`); await pg.waitForTimeout(400);
  ok("art K/DA choisi : catalogue et grande image changés", (await fond("[data-cc] span")).includes(KDA) && (await fond(mob ? ".csimg .zspr" : ".cbig")).includes(KDA) && await ev(`document.querySelector('[data-artv="${KDA}"]').getAttribute('aria-pressed') === 'true'`));
  if (mob) ok("le choix est sous le texte et l'image, visible sans défiler", await ev("(() => { const a = document.querySelector('.csheet .arts').getBoundingClientRect(), i = document.querySelector('.csheet .csimg').getBoundingClientRect(); return a.top >= i.bottom - 1 && a.top + 60 < innerHeight; })()"));
  ok("aucun débordement horizontal de la page", await ev("document.documentElement.scrollWidth <= innerWidth + 1"));
  await ev("Promise.all([...document.querySelectorAll('.artl .ai')].map(e => { const i = new Image(); i.src = /url\\(\"(.*?)\"/.exec(getComputedStyle(e).backgroundImage)[1]; return i.decode(); })).then(() => 1)"); await pg.waitForTimeout(200); await shot("fiche");
  // battlefield : la vignette de la page Cartes et le décor suivent
  if (mob) await ev("closeModal()"); await pg.fill("#cQ", "Packed Amphitheater"); await wait(`document.querySelector('[data-cc]').dataset.cc === "Packed Amphitheater"`); if (mob) await clic("[data-cc]");
  await wait(`document.querySelectorAll('[data-artn="Packed Amphitheater"]').length === 4`); await clic('[data-artv="rad-184"]'); await pg.waitForTimeout(400);
  ok("battlefield : illustration de la zone changée", (await fond("[data-cc] span")).includes("alt/rad-184-d.webp") && await ev(`decor("Packed Amphitheater") === "alt/rad-184-d.webp"`)); await shot("battlefield");
  // éditeur de deck : menu d'une image → fiche → overnumbered
  if (mob) await ev("closeModal()"); await clic("#rail [data-rail=mydecks]"); await clic("#menu [data-m=deck]"); await wait("!!document.getElementById('dkSave')"); await pg.selectOption("#dkLoad", "akali-g2"); await wait("!!document.getElementById('dkSideH')");
  if (await ev("(()=>{const s=document.getElementById('dkSheet');return !!s&&!!s.getBoundingClientRect().width&&!s.closest('.open')})()")) await clic("#dkSheet");
  await clic("#dkVImg"); await wait("!!document.querySelector('.dkv[data-vz=leg]')");
  ok("éditeur : la légende a l'art choisi", (await fond(".dkv[data-vz=leg] .dkimg")).includes(KDA));
  await clic(".dkv[data-vz=leg]"); await wait("!!document.querySelector('#dkPop [data-part]')"); await clic("#dkPop [data-part]"); await wait(`!!document.querySelector('.csheet [data-artv="${OVN}"]')`);
  await clic(`.csheet [data-artv="${OVN}"]`); await pg.waitForTimeout(400); ok("éditeur : « Changer l'illustration » pose l'overnumbered", (await fond(".dkv[data-vz=leg] .dkimg")).includes(OVN + ".webp")); await shot("editeur"); await ev("closeModal()");
  // rechargement, puis vraie partie : la légende du plateau
  await pg.reload(); await pret(); ok("choix gardé après rechargement", await ev(`altDe(${JSON.stringify(AK)}) === "alt/${OVN}.webp" && altDe("Packed Amphitheater") === "alt/rad-184.webp"`));
  await ev(`artChoisir("Calm Rune", "rad-r02a"); artChoisir("Recruit", "ogn-272"); store.set("rbt-mine", "akali-g2"); 0`);
  await ev("showMenu('main')"); await clic("[data-m=new]"); await wait("!!document.getElementById('bStart')"); await ev("$('sSeed').value = '4'; $('sFirst').value = '0'"); await clic("#bStart");
  for (let i = 0; i < 200; i++) {
    await wait("!!(V && !working)");
    if (await ev("!!document.getElementById('bKeep')")) { await pg.waitForTimeout(300); await ev("document.getElementById('bKeep').click()"); await pg.waitForTimeout(100); continue; }
    if (await ev("!!V.ask")) { await ev("(async()=>{ await pump(J(T.answer(JSON.stringify(0)))) })()"); continue; }
    if (await ev("!!(V.dec && V.dec.kind === 'main')")) break;
    await ev("(async()=>{ await pump(J(T.act(0))) })()");
  }
  ok("en partie : la légende a l'overnumbered", (await fond(`#board [data-card="${AK}"]`)).includes(OVN + ".webp"));
  ok("en partie : la rune Calm a l'art choisi", (await fond('#board .rune[data-card="Calm Rune"]')).includes("rad-r02a"));
  const pose = async l => { await ev(`pyExec(${JSON.stringify(JSON.stringify([...l.map((n, i) => ({ as: "J" + i, op: ["token", "me", n, "base", true] })), ["d_none"]]))})`); await ev("(async()=>{ await pump(J(T.step())) })()"); await wait("!!(V && !working)"); await pg.waitForTimeout(600); };
  await pose([...JETONS, ...OBJETS]);
  const sans = await ev(`${JSON.stringify([...JETONS, ...OBJETS])}.filter(n => { const e = document.querySelector('#board .half.p0 [data-card="' + n + '"]'); return !e || e.classList.contains("noimg") || getComputedStyle(e).backgroundImage === "none"; })`);
  ok(`les ${JETONS.length + OBJETS.length} jetons du moteur ont leur image sur le plateau ${sans.join(", ")}`, !sans.length);
  ok("un jeton prend aussi l'art choisi (Recruit)", (await fond('#board [data-card="Recruit"]')).includes("ogn-272")); await pg.waitForTimeout(1200); await shot("jetons");
  if (!mob) { await pg.click(`#board .half.p0 [data-card="${AK}"]`, { button: "right" }); await wait("!!document.querySelector('.csheet [data-artv=\"\"]')"); await pg.click('.csheet [data-artv=""]'); await pg.waitForTimeout(400);
    ok("clic droit en partie : retour à l'art d'origine, plateau à jour", (await fond(`#board .half.p0 [data-card="${AK}"]`)).includes("img/") && await ev(`!(${JSON.stringify(AK)} in JSON.parse(store.get("rbt-arts")))`)); }
  ok(`aucune erreur (${errs.slice(0, 3).join(" ; ")})`, !errs.length); await pg.context().close();
}
// Un seul exemplaire : deck miroir (le même des deux côtés), Kai'Sa ×3 dont une seule en alternative.
async function exemplaire(mob) {
  const T = (mob ? "téléphone" : "ordinateur") + ", exemplaire", errs = [], ok = (n, v) => { if (!v) fails++; console.log(`${v ? "OK   " : "ÉCHEC"} ${T} : ${n}`); }, K = "Kai'Sa, Survivor";
  const pg = await (await b.newContext({ ...(mob ? { viewport: { width: 393, height: 851 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } }), deviceScaleFactor: 1, serviceWorkers: "block" })).newPage();
  pg.on("pageerror", e => errs.push(String(e))); pg.on("dialog", d => d.accept());
  const ev = s => pg.evaluate(s), clic = s => mob ? pg.tap(s) : pg.click(s), wait = (s, ms = 60000) => pg.waitForFunction(s, null, { timeout: ms, polling: 60 });
  const pret = () => wait("(()=>{const x=document.querySelector('#menu .mitem[data-m=new]');return x&&!x.disabled&&!!CAT&&!CHKLATER})()");
  await pg.goto(`http://localhost:${PORT}/train.html`); await pret();
  const A = await ev(`ALT[${JSON.stringify(K)}][0][0]`);
  const tuiles = z => ev(`[...document.querySelectorAll('.dkv[data-vz=${z}]')].filter(e => e.dataset.vn === ${JSON.stringify(K)}).map(e => +getComputedStyle(e.querySelector('.dkimg')).backgroundImage.includes("alt/${A}.webp")).join("")`);
  const menu = async (z, i, bouton) => { await ev(`(() => { const e = [...document.querySelectorAll('.dkv[data-vz=${z}]')].filter(e => e.dataset.vn === ${JSON.stringify(K)})[${i}]; e.scrollIntoView({ block: "center" }); e.click(); })()`); await wait(`!!document.querySelector('#dkPop:not([hidden]) [${bouton}]')`); await clic(`#dkPop [${bouton}]`); await pg.waitForTimeout(120); };
  await clic("#rail [data-rail=mydecks]"); await clic("#menu [data-m=deck]"); await wait("!!document.getElementById('dkSave')"); await pg.selectOption("#dkLoad", "akali-g2"); await wait("!!document.getElementById('dkSideH')");
  if (await ev("(()=>{const s=document.getElementById('dkSheet');return !!s&&!!s.getBoundingClientRect().width&&!s.closest('.open')})()")) await clic("#dkSheet");
  await clic("#dkVImg"); await wait("!!document.querySelector('.dkv[data-vz=main]')");
  await menu("main", 1, "data-part"); await wait("!!document.querySelector('.csheet [data-artv]')");
  ok("la fiche dit « cet exemplaire »", await ev("document.querySelector('.csheet .arth').textContent === 'Illustration de cet exemplaire'"));
  await clic(`.csheet [data-artv="${A}"]`); await pg.waitForTimeout(200); await ev("closeModal()");
  ok(`éditeur : seule la 2e Kai'Sa change (${await tuiles("main")})`, await tuiles("main") === "010"); await pg.screenshot({ path: `${OUT}/arts-exemplaire-editeur-${mob ? "tel" : "ordi"}.png` });
  await menu("main", 0, "data-sub"); ok(`retirer la 1re : l'autre garde son art (${await tuiles("main")})`, await tuiles("main") === "10");
  await ev("closeDkPop()"); await menu("main", 0, "data-tside"); ok(`passée au sideboard, elle l'emporte (${await tuiles("main")} / ${await tuiles("side")})`, await tuiles("main") === "0" && await tuiles("side") === "1");
  await ev("closeDkPop()"); await menu("side", 0, "data-tmain"); await ev("closeDkPop()"); await menu("main", 0, "data-add"); await ev("closeDkPop()"); ok(`revenue au deck, plus une neuve (${await tuiles("main")})`, await tuiles("main") === "010");
  await ev("$('dkName').value = 'Essai arts'"); await ev("saveDeck()"); await wait("!!MYDECKS['essai-arts']"); await pg.reload(); await pret();
  ok("deck enregistré et page rechargée : choix gardé sous ce deck", await ev(`JSON.stringify(artsEx()["essai-arts"]) === ${JSON.stringify(JSON.stringify({ [K]: [null, A, null] }))} && !artsEx()[""]`));
  // donne où la main a la Kai'Sa alternative et une autre
  const seed = await ev(`(async () => { const d = deckArg("my:essai-arts"); for (let s = 1; s < 400; s++) { const st = await J(T.match_new("bo1", s, d, d)), nx = await J(T.match_next(JSON.stringify(st), d, d)); await J(T.new(nx.seed, nx.human_bf, 0, 1, d, d, nx.ai_bf)); await J(T.step());
    const v = await J(T.answer("[]")), m = artsPartie("my:essai-arts", d, d).m, k = v.st.p[0].hand.filter(x => x[1] === ${JSON.stringify(K)}).map(x => m.get(x[0]).k); if (k.length > 1 && k.includes(1)) return s; } return 0; })()`);
  await ev(`store.set("rbt-mine", "my:essai-arts"); store.set("rbt-opp", "my:essai-arts"); showMenu("main")`); await clic("[data-m=new]"); await wait("!!document.getElementById('bStart')"); await ev(`$('sSeed').value = '${seed}'; $('sFirst').value = '0'`); await clic("#bStart");
  await wait("!!(V && !working) && !!document.getElementById('bKeep')"); await pg.waitForTimeout(300); await ev("document.getElementById('bKeep').click()"); await wait("!!(V && !working && V.dec && V.dec.kind === 'main')");
  // art de chaque Kai'Sa d'un camp, par exemplaire : { place: 1 si alternative }
  const vues = q => ev(`JSON.stringify([...document.querySelectorAll('${q}')].filter(e => e.dataset.card === ${JSON.stringify(K)}).map(e => [e.dataset.ex, +getComputedStyle(e).backgroundImage.includes("alt/${A}.webp")]).sort())`).then(JSON.parse);
  const juste = l => l.length > 0 && l.every(([ex, a]) => a === (ex === "1|essai-arts" ? 1 : 0));
  const main = await vues("#board .half.p0 .hand [data-card]"); ok(`en main : une seule des Kai'Sa a l'art choisi (${JSON.stringify(main)})`, main.length > 1 && juste(main) && main.filter(x => x[1]).length === 1); await pg.screenshot({ path: `${OUT}/arts-exemplaire-main-${mob ? "tel" : "ordi"}.png` });
  // les deux Kai'Sa jouées pour de vrai, et une chez l'adversaire
  await ev(`pyExec(${JSON.stringify(JSON.stringify([["runes_add", "me", "Fury", 16], ["board", "op", K, "base"], ["d_none"]]))})`); await ev("(async()=>{ await pump(J(T.step())) })()"); await wait("!!(V && !working)");
  for (let i = 0; i < 30; i++) {
    const o = await ev(`(() => { if (V.ask) return "ask"; const h = V.st.p[0].hand.filter(x => x[1] === ${JSON.stringify(K)}).map(x => String(x[0])), o = V.dec && V.dec.options.find(o => o.k === "play" && h.includes(String(o.src))); return o ? o.i : null; })()`);
    if (o === null) break; await ev(o === "ask" ? "(async()=>{ await pump(J(T.answer('0'))) })()" : `choose(${o})`); await wait("!!(V && !working)"); await pg.waitForTimeout(100);
  }
  const jeu = () => vues("#board .half.p0 .zbase [data-card], #board .side:not(.top) [data-card]"), t = await jeu(); ok(`sur ton plateau : seul le bon exemplaire a l'art choisi (${JSON.stringify(t)})`, juste(t) && t.some(x => x[1]) && t.length === main.length);
  const adv = await vues("#board .half.p1 [data-card], #board .side.top [data-card]"); ok(`Kai'Sa adverse : dessin d'origine (${JSON.stringify(adv)})`, adv.length === 1 && adv[0][0] === "x" && !adv[0][1]);
  await pg.waitForTimeout(1200); await pg.screenshot({ path: `${OUT}/arts-exemplaire-plateau-${mob ? "tel" : "ordi"}.png` });
  if (!mob) {
    await pg.click(`#board .half.p1 [data-card="${K}"]`, { button: "right" }); await wait("!!document.querySelector('.csheet')"); ok("clic droit sur la carte adverse : aucun choix d'illustration", await ev("!document.querySelector('.csheet .arts')")); await ev("closeModal()");
    await pg.click(`#board .half.p0 .zbase [data-ex="1|essai-arts"]`, { button: "right" }); await wait("!!document.querySelector('.csheet [data-artv=\"\"]')"); await pg.click('.csheet [data-artv=""]'); await pg.waitForTimeout(300); await ev("closeModal()");
    ok("clic droit sur ton exemplaire : lui seul revient à l'origine", (await jeu()).every(x => !x[1]) && await ev(`artsEx()["essai-arts"][${JSON.stringify(K)}][1] === ""`));
  }
  // toutes tes cartes (page Cartes) : les tiennes changent, l'adversaire non, et les choix par exemplaire s'effacent
  await ev(`artChoisir(${JSON.stringify(K)}, "${A}")`); ok("choix pour toutes tes cartes : les tiennes changent, pas celle de l'adversaire", (await jeu()).every(x => x[1]) && !(await vues("#board .half.p1 [data-card], #board .side.top [data-card]"))[0][1] && await ev(`!artsEx()["essai-arts"][${JSON.stringify(K)}]`));
  // reprise et replay : partie sans mise en place, l'exemplaire est retrouvé par le deck enregistré dans la partie
  await ev(`artChoisir(${JSON.stringify(K)}, ""); artChoisir(${JSON.stringify(K)}, "${A}", "1|essai-arts")`); await ev("$('modal').hidden || closeModal()"); await ev("showMenu('main')"); await clic("[data-m=new]"); await wait("!!document.getElementById('bStart')"); await ev(`$('sSeed').value = '${seed}'; $('sFirst').value = '0'`); await clic("#bStart");
  await wait("!!(V && !working) && !!document.getElementById('bKeep')"); await pg.waitForTimeout(300); await ev("document.getElementById('bKeep').click()"); await wait("!!(V && !working && V.dec && V.dec.kind === 'main')");
  await ev("recSave(true)"); await pg.waitForTimeout(500); const id = await ev("REC.id"); await pg.reload(); await pret();
  await ev(`(async () => { const g = (await fetchGames()).find(g => g.id === "${id}"); await resumeGame(g); })()`); await wait("!!(V && !working && V.dec)");
  const rep = await vues("#board .half.p0 .hand [data-card]"); ok(`partie reprise après rechargement : même exemplaire (${JSON.stringify(rep)})`, JSON.stringify(rep) === JSON.stringify(main));
  await ev(`(async () => { const g = (await fetchGames()).find(g => g.id === "${id}"); await startReplay(g); })()`); await wait("!!(RP && RP.shown !== undefined)"); await ev("rpGo(RP.r.n - 1)"); await wait("RP.shown === RP.r.n - 1");
  const rpl = await vues("#board .half.p0 .hand [data-card]"); ok(`replay : même exemplaire (${JSON.stringify(rpl)})`, JSON.stringify(rpl) === JSON.stringify(main));
  ok(`aucune erreur (${errs.slice(0, 3).join(" ; ")})`, !errs.length); await pg.context().close();
}
// chaque jeton du moteur (rust/src/spec.rs) a une image dans atlas/index.json
const spec = readFileSync(new URL("../../rust/src/spec.rs", import.meta.url), "utf8"), noms = [...spec.slice(spec.indexOf("// jetons (règle 187)")).matchAll(/(?:insert\(\s*"|^\s*\(?")([A-Z][A-Za-z ]+)"(?:\.into\(\)|,\s*\d|,$)/gm)].map(m => m[1]).filter(n => n !== "Gear" && n !== "Unit");
const atl = JSON.parse(readFileSync(new URL("./atlas/index.json", import.meta.url), "utf8")), nus = [...new Set(noms)].filter(n => !atl[n]);
if (nus.length || new Set(noms).size < 8) fails++; console.log(`${nus.length || new Set(noms).size < 8 ? "ÉCHEC" : "OK   "} jetons déclarés par le moteur : ${[...new Set(noms)].join(", ")} ; sans image : ${nus.join(", ") || "aucun"}`);
await Promise.all([[run, false], [run, true], [exemplaire, false], [exemplaire, true]].map(([f, m]) => f(m).catch(e => { fails++; console.log(`ÉCHEC exception (${f.name}, ${m ? "téléphone" : "ordinateur"}) : ${e && e.message}`); })));
await b.close(); console.log(fails ? `${fails} échec(s)` : "tout est vert"); process.exitCode = fails ? 1 : 0;
