import { execSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { passeMain } from "./robot_plus.mjs";
// Playwright : celui de l'environnement cloud Claude, sinon le paquet npm « playwright » (CI).
const LOCAL_PW = "/opt/node22/lib/node_modules/playwright/index.mjs", LOCAL_CHROME = "/opt/pw-browsers/chromium-1194/chrome-linux/chrome";
const { chromium } = await import(process.env.PW_MODULE || (existsSync(LOCAL_PW) ? LOCAL_PW : "playwright"));
// Robot du duel entre amis (relais WebSocket lancé ici, deux navigateurs) : hôte 1400×900 (souris), invité 360×740 (toucher).
// (a) room BO3 créée par l'hôte, code tapé par l'invité ; (b) préparation de la manche 1 par clics (premier joueur, battlefields
// simultanés) ; (c) manche jouée jusqu'au bout : la page qui a la main joue un coup au hasard par choose(i) / answer(x) (les
// fonctions de la page, qui envoient l'entrée), avec contrôle continu de la synchronisation (score, tour, plateau, mains,
// nombre d'entrées) et du message « En attente » chez l'autre ; (d) score du match identique, manche 2 avec un échange de
// sideboard chez l'invité, battlefields joués retirés ; (e) rechargement de l'invité en pleine manche 2 et reprise au même
// état que l'hôte ; (f) aucune erreur JS ; (g) coupures : coup perdu, coups manqués, relais relancé.
// Usage : (cd ../relais && npm ci) une fois ; (cd build && python3 -m http.server 8790 &) ; node verif_duel.mjs <dossier des captures> [port web]
// Table déjà servie avec son relais (docker compose, site en ligne) : RB_URL=http://localhost:8080/ node verif_duel.mjs <dossier>
// et RB_RELANCE="docker compose restart relais" pour y essayer aussi le redémarrage du relais.
const OUT = process.argv[2] || ".", PORT = process.argv[3] || "8790";
const { relais } = await import("../relais/serveur.mjs");
const RELAIS = { hote: "127.0.0.1", origines: [`http://localhost:${PORT}`] };
let S = await relais({ port: 0, ...RELAIS });   // le port change à chaque lancement ; la page est sur un autre : ?relais=
mkdirSync(OUT, { recursive: true });
const URL_ = process.env.RB_URL || `http://localhost:${PORT}/train.html?relais=127.0.0.1:${S.port}`;
// Coupe le lien d'une page avec le relais, et l'empêche de revenir jusqu'à RETABLIT.
const COUPE = `(() => { window.WS0 = window.WS0 || WebSocket; window.WebSocket = function () { const o = { readyState: 0, send() {}, close() {} }; setTimeout(() => o.onclose && o.onclose({ code: 1006 }), 50); return o; }; DU.lien.ws.close(); })()`;
const RETABLIT = "window.WebSocket = window.WS0; DU.lien.reveille(); 0";
const b = await chromium.launch({ ...(process.env.CHROME_PATH || existsSync(LOCAL_CHROME) ? { executablePath: process.env.CHROME_PATH || LOCAL_CHROME } : {}) });
let fails = 0, seed = +(process.env.RB_SEED || Date.now() % 100000);
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const ok = (n, v) => { console.log((v ? "OK   " : "ÉCHEC") + " " + n); if (!v) fails++; return v; };

async function page(W, H, mobile, name) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, isMobile: mobile, hasTouch: mobile });
  await passeMain(ctx);
  const pg = await ctx.newPage(); const P = { pg, name, mobile, errs: [] };
  // scènes de match affichées, avec leur texte
  await pg.addInitScript(() => { window.SCENES = []; new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(n => { if (n.classList && n.classList.contains("fxscene")) window.SCENES.push([n.className.split("fx-sc-")[1].split(" ")[0], n.textContent.replace(/\s+/g, " ")]); }))).observe(document, { childList: true, subtree: true }); });
  pg.on("pageerror", e => P.errs.push(String(e)));
  pg.on("console", m => { if (m.type() === "error" && !(P.tolere && /WebSocket/.test(m.text())) && !/favicon/.test(m.text() + ((m.location() || {}).url || ""))) P.errs.push("console: " + m.text()); });
  P.ev = s => pg.evaluate(s);
  P.tap = async sel => { await pg.locator(sel).first().scrollIntoViewIfNeeded(); return mobile ? pg.tap(sel) : pg.click(sel); };
  P.waitFor = async (s, ms = 180000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await P.ev(s)) return; } catch (e) {} await pg.waitForTimeout(120); } throw new Error(`${name} : attente de ${s}`); };
  P.shot = n => pg.screenshot({ path: `${OUT}/${n}-${name}.png` });
  P.noHScroll = () => P.ev("document.documentElement.scrollWidth <= innerWidth + 1");
  return P;
}
const H = await page(1400, 900, false, "hote"), G = await page(360, 740, true, "invite");
// État comparable des deux côtés (positions absolues : place 0 = hôte, 1 = invité). Au repos : ni coup en cours ni
// fin de manche en cours d'enregistrement (DU.recP : le score du match arrive du moteur juste après le rendu).
const STATE = `(() => { if (!V || !DU || !DU.game) return null; const st = V.st;
  return { idle: !working && !DU.recP, n: DU.game.inputs.length, g: DU.game.no, t: st.t, tp: st.tp, pts: st.pts, w: V.winner ?? null,
    bfs: st.bfs.map(b => b.n + ":" + (b.c ?? "-") + ":" + b.u.map(u => u.n + "/" + u.c + "/" + u.m + "/" + (u.d || 0)).sort().join(",")),
    base: st.p.map(p => p.base.map(u => u.n).sort().join(",")), hand: st.p.map(p => p.hand.length), deck: st.p.map(p => p.deck),
    trash: st.p.map(p => p.trash.join(",")), runes: st.p.map(p => p.runes.join(",")),
    dec: !!V.dec, ask: V.ask ? V.ask.kind : null, nopt: V.dec ? V.dec.options.length : V.ask ? V.ask.options.length : 0,
    wait: !!V.wait, waitTxt: (document.getElementById("waitTxt") || {}).textContent || "", score: DU.st.wins }; })()`;
const same = (a, b) => JSON.stringify({ ...a, idle: 0, dec: 0, ask: 0, nopt: 0, wait: 0, waitTxt: 0 }) === JSON.stringify({ ...b, idle: 0, dec: 0, ask: 0, nopt: 0, wait: 0, waitTxt: 0 });

async function settled() {   // les deux pages au repos, au même nombre d'entrées
  const t = Date.now();
  while (Date.now() - t < 60000) {
    const [a, c] = [await H.ev(STATE), await G.ev(STATE)];
    if (a && c && a.idle && c.idle && a.n === c.n && (a.w !== null || (!!(a.dec || a.ask) !== !!(c.dec || c.ask)))) return [a, c];
    await H.pg.waitForTimeout(60);
  }
  throw new Error("les deux pages ne se stabilisent pas : " + JSON.stringify([await H.ev(STATE), await G.ev(STATE)]));
}
// Joue jusqu'à la fin de la manche (ou max entrées) ; contrôle la synchro à chaque coup. Renvoie le nombre d'entrées.
// undo : nombre de « Reprendre » à essayer (Retour arrière chez l'hôte, bouton chez l'invité), tant que le joueur garde la main.
const UNDO = { done: 0, bad: 0, oppBlocked: 0, passBlocked: 0, passSeen: 0 };
async function play(max, label, undo = 0) {
  let n = 0, desync = 0, waitBad = 0, both = 0, checks = 0;
  for (;;) {
    const [a, c] = await settled();
    checks++;
    if (!same(a, c)) { desync++; if (desync < 3) console.log("  écart :", JSON.stringify(a), "\n         ", JSON.stringify(c)); }
    if (a.w !== null) break;
    if (n >= max) break;
    const [me, ot, st] = (a.dec || a.ask) ? [H, G, a] : [G, H, c];
    const other = me === H ? c : a;
    if ((a.dec || a.ask) && (c.dec || c.ask)) both++;
    if (!other.wait || !/En attente/.test(other.waitTxt)) waitBad++;
    if (st.ask) await me.ev(`(async()=>{ await answer(${st.ask === "mulligan" ? "[]" : rnd(st.nopt)}) })()`);
    else {
      const j = rnd(st.nopt), k = await me.ev(`V.dec.options[${j}].k`);
      await me.ev(`(async()=>{ await choose(V.dec.options[${j}].i) })()`);
      // la graine change à chaque lancement : on continue d'observer tant qu'aucun « Passer » / « Terminer le tour » n'a été
      // vu, sinon le contrôle ci-dessous dépend du hasard (CI du 2026-10-30 : 0/0 après les 6 reprises)
      if (UNDO.done < undo || (undo && UNDO.passSeen === 0)) {
        const [a2, c2] = await settled(), mine = me === H ? a2 : c2;
        const can = await me.ev("duelUndoIdx() >= 0 && !document.getElementById('bUndo').disabled");
        if (k === "pass" || k === "end") { UNDO.passSeen++; if (!can) UNDO.passBlocked++; }
        else if (mine.dec && !mine.wait) {
          if (!await ot.ev("document.getElementById('bUndo').disabled")) UNDO.bad++;   // l'autre n'a pas la main : bouton éteint
          else UNDO.oppBlocked++;
          if (!can) UNDO.bad++;
          else {
            if (me === H) await H.pg.keyboard.press("Backspace"); else await G.tap("#bUndo");
            const [a3, c3] = await settled();
            if (!same(a3, a) || !same(c3, c)) { UNDO.bad++; console.log("  reprise : état différent", JSON.stringify(a3), JSON.stringify(a)); }
            UNDO.done++; continue;
          }
        }
      }
    }
    n++;
    if (n % 100 === 0) console.log(`  ${label} : ${n} entrées, tour ${a.t}, points ${a.pts.join("-")}`);
  }
  ok(`${label} : ${checks} contrôles, mêmes score / tour / plateau / mains / défausses / runes des deux côtés`, desync === 0);
  ok(`${label} : à chaque coup un seul joueur a la main`, both === 0);
  ok(`${label} : l'autre page affiche « En attente de … » à chaque coup`, waitBad === 0);
  return n;
}
async function prep(game) {
  // le joueur qui choisit le premier joueur clique ; les battlefields sont choisis des deux côtés
  await H.waitFor("!!document.getElementById('pScore')"); await G.waitFor("!!document.getElementById('pScore')");
  const ch = await H.ev("DU.prep.chooser");
  ok(`manche ${game} : même préparation des deux côtés (choix par ${ch === 0 ? "l'hôte" : ch === 1 ? "l'invité" : "personne"})`, JSON.stringify(await H.ev("DU.prep.nx")) === JSON.stringify(await G.ev("DU.prep.nx")));
  await H.shot(`m${game}-prep`); await G.shot(`m${game}-prep`);
  if (ch === 0 || ch === 1) {
    const [C, O] = ch === 0 ? [H, G] : [G, H];
    ok(`manche ${game} : l'autre voit « … choisit qui commence »`, /choisit qui commence/.test(await O.ev("document.getElementById('pDecision').textContent")));
    await C.tap(game === 1 ? "[data-df=first]" : "[data-df=second]");
    await O.waitFor("DU.prep.first !== null");
    ok(`manche ${game} : choix du premier joueur reçu (${await O.ev("document.getElementById('pDecision').textContent")})`, (await O.ev("DU.prep.first")) === (await C.ev("DU.prep.first")));
  }
  // battlefields : l'hôte d'abord ; l'invité ne doit pas voir lequel avant d'avoir choisi le sien
  const hb = await H.ev("DU.prep.nx.allowed[0][0]");
  await H.tap("[data-dbf]"); await H.tap("#bDuelBf");
  await G.waitFor("!!DU.prep.bf[0]");
  const gTxt = await G.ev("document.getElementById('pOppBf').textContent");
  ok(`manche ${game} : l'invité sait que l'hôte a choisi, sans voir lequel (« ${gTxt.trim()} »)`, /a choisi/.test(gTxt) && !gTxt.includes(hb));
  const gone = await G.ev("(()=>{const e=document.getElementById('pGone');return e?e.textContent:''})()");
  const allowed = await G.ev("DU.prep.nx.allowed[1]");
  const pick = allowed[allowed.length - 1];
  await G.tap(`[data-dbf="${pick}"]`); await G.tap("#bDuelBf");
  await H.waitFor("DU.game && DU.game.no === " + game + " && V && !working", 60000); await G.waitFor("DU.game && DU.game.no === " + game + " && V && !working", 60000);
  const mh = await H.ev("JSON.stringify([META.bf, META.first, META.seed])"), mg = await G.ev("JSON.stringify([META.bf, META.first, META.seed])");
  ok(`manche ${game} : mêmes battlefields, premier joueur et graine (${mh})`, mh === mg && JSON.parse(mh)[0][0] === hb && JSON.parse(mh)[0][1] === pick);
  // scènes de match (fx/tournoi-*.js) : chacun les voit de son côté, la pièce désigne le même gagnant
  const [sh, sg] = [JSON.parse(await H.ev("JSON.stringify(window.SCENES || [])")), JSON.parse(await G.ev("JSON.stringify(window.SCENES || [])"))];
  const noms = l => l.map(x => x[0]).join(" "), attendu = game === 1 ? "vs piece champs" : "vs piece champs manche champs";
  ok(`manche ${game} : scènes vues des deux côtés (hôte : ${noms(sh)} ; invité : ${noms(sg)})`, noms(sh) === attendu && noms(sg) === attendu);
  if (game === 1) {
    const [ph, pg_] = [sh, sg].map(l => (l.find(x => x[0] === "piece") || ["", ""])[1]), hote = /Tu gagnes/.test(ph);
    ok(`manche 1 : la pièce désigne le même gagnant des deux côtés (hôte : ${ph} / invité : ${pg_})`, hote ? /Huy gagne/.test(pg_) : /Tu gagnes/.test(pg_) && /Ami gagne/.test(ph));
  }
  return gone;
}

try {
  await H.pg.goto(URL_); await G.pg.goto(URL_);
  for (const P of [H, G]) await P.waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()");
  // ---------- (a) room BO3
  await H.tap("[data-m=friend]"); await H.pg.fill("#dName", "Huy"); await H.pg.selectOption("#dDeck", "akali-g2");
  await H.tap("#dBo3"); await H.tap("#bCreate");
  await H.waitFor("!!document.getElementById('roomCode')", 30000);
  const code = (await H.ev("document.getElementById('roomCode').textContent")).trim();
  ok(`hôte : room ouverte, code « ${code} » (6 caractères sans I, L, O, 0, 1)`, /^[A-HJKMNP-Z2-9]{6}$/.test(code));
  ok("hôte : lien de la room avec #room=CODE", (await H.ev("document.getElementById('roomLink').value")).endsWith("#room=" + code));
  await H.shot("a-room");
  await G.tap("[data-m=friend]"); await G.pg.fill("#dName", "Ami"); await G.pg.selectOption("#dDeck", "leblanc-iq5");
  await G.pg.fill("#dCode", code.toLowerCase());
  ok("invité : écran « Jouer avec un ami » sans défilement horizontal", await G.noHScroll());
  const btn = await G.ev("(()=>{const r=document.getElementById('bJoin').getBoundingClientRect();return Math.min(r.width,r.height)})()");
  ok(`invité : bouton Rejoindre assez grand pour le doigt (${btn} px)`, btn >= 44);
  await G.shot("a-rejoindre");
  await G.pg.fill("#dCode", "ZZZZZ9"); await G.tap("#bJoin"); await G.waitFor("/introuvable/.test(document.getElementById('duelStat').textContent)", 20000);
  ok("invité : mauvais code, « introuvable » et retour à l'écran", await G.ev("!DU && !!document.getElementById('bJoin').offsetParent"));
  await G.pg.fill("#dCode", code.toLowerCase());
  // l'hôte est parti envoyer le code dans une autre application : son téléphone a coupé le lien
  await H.ev(COUPE); await G.pg.waitForTimeout(300); await G.tap("#bJoin");
  await G.waitFor("/l'hôte n'est pas là/.test(document.getElementById('duelStat').textContent)", 20000);
  ok("hôte absent au moment où l'invité rejoint : l'invité attend dans la room", await G.ev("!!DU && !DU.st"));
  await H.ev(RETABLIT);
  // ---------- (b) manche 1
  await prep(1);
  ok("noms : hôte « Huy », invité « Ami » des deux côtés", JSON.stringify(await H.ev("PN")) === JSON.stringify(["Huy", "Ami"]) && JSON.stringify(await G.ev("PN")) === JSON.stringify(["Huy", "Ami"]));
  ok("invité : sa main en bas (« Ta main »), celle de l'hôte cachée en haut", await G.ev("document.querySelector('#board .half.p0 .who-hand').textContent.startsWith('Ta main') && document.querySelectorAll('#board .hand.top .card.back').length === V.st.p[0].hand.length"));
  ok("en duel : pas de « Conseil », « Reprendre » affiché mais éteint au début", await H.ev("!document.getElementById('bUndo').hidden && document.getElementById('bUndo').disabled && document.getElementById('bHint').hidden") && await G.ev("!document.getElementById('bUndo').hidden && document.getElementById('bUndo').disabled && document.getElementById('bHint').hidden"));
  {   // page modifiée : celle qui attend envoie un coup à la place de l'autre (audit de sécurité du 2026-12-28)
    const [a, c] = await settled();
    const [me, ot, st] = (a.dec || a.ask) ? [H, G, a] : [G, H, c];
    await ot.ev(`DU.conn.send({ t: "in", g: DU.game.no, n: DU.game.inputs.length, op: ${JSON.stringify(st.ask ? "ans" : "act")}, v: ${st.ask ? "[]" : 0}, k: "" })`);
    await new Promise(r => setTimeout(r, 1500));
    const [a2, c2] = await settled();
    ok("coup envoyé par l'ami quand ce n'est pas à lui de jouer : refusé, partie inchangée des deux côtés",
      same(a2, a) && same(c2, c) && /coup de l'ami refusé/.test(await me.ev("DIAG.join('\\n')")));
  }
  await H.shot("b-manche1-debut"); await G.shot("b-manche1-debut");
  // ---------- (c) manche 1 jusqu'au bout
  const n1 = await play(6000, "manche 1", 6);
  ok(`« Reprendre » en duel : ${UNDO.done} coups repris (Retour arrière chez l'hôte, bouton chez l'invité), même état qu'avant des deux côtés`, UNDO.done >= 4 && UNDO.bad === 0);
  ok(`« Reprendre » éteint chez l'adversaire (${UNDO.oppBlocked} fois) et après « Passer » / « Terminer le tour » (${UNDO.passBlocked}/${UNDO.passSeen})`, UNDO.oppBlocked >= 4 && UNDO.passBlocked === UNDO.passSeen && UNDO.passSeen > 0);
  const [e1, e2] = [await H.ev(STATE), await G.ev(STATE)];
  ok(`manche 1 terminée des deux côtés après ${n1} entrées (gagnant : place ${e1.w}, points ${e1.pts.join("-")})`, e1.w !== null && e1.w === e2.w);
  // ---------- (d) score du match
  await H.waitFor("!!document.getElementById('fScore')"); await G.waitFor("!!document.getElementById('fScore')");
  const sh = await H.ev("JSON.stringify(DU.st.wins)"), sg = await G.ev("JSON.stringify(DU.st.wins)");
  ok(`fin de manche 1 : même score de match (${sh})`, sh === sg && sh !== "[0,0]");
  ok(`fin de manche 1 : texte du score chez l'invité (« ${await G.ev("document.getElementById('fScore').textContent")} »)`, /Match : toi \d – \d Huy/.test(await G.ev("document.getElementById('fScore').textContent")));
  ok("fin de manche 1 : manche enregistrée dans ce navigateur (kind duel, entrées des deux places)", await G.ev("(()=>{const g=Object.values(JSON.parse(localStorage.getItem('rbt-games')||'{}')).find(x=>x.kind==='duel'&&x.match&&x.match.game===1);return !!g && g.inputs.length===" + n1 + " && new Set(g.inputs.map(x=>x[2])).size===2 && g.result && g.args.length===6})()"));
  await H.shot("d-fin-manche1"); await G.shot("d-fin-manche1");
  // manche 2 : chacun touche « Manche suivante » ; l'hôte garde son deck, l'invité échange une carte
  await H.tap("#bNextGame"); await G.tap("#bNextGame");
  await H.waitFor("!!document.getElementById('sbKeep')"); await G.waitFor("!!document.getElementById('sbKeep')");
  ok("manche 2 : écran de sideboard des deux côtés (403)", true);
  await G.shot("d-sideboard");
  await G.ev(COUPE); await H.waitFor("!DU.conn", 20000);   // l'invité est coupé pendant que les deux font leur sideboard
  await H.tap("#sbKeep");
  const outN = await G.ev("document.querySelector('[data-sbp=out]').dataset.n"), inN = await G.ev("document.querySelector('[data-sbp=inn]').dataset.n");
  await G.tap(`[data-sbp=out][data-n="${outN}"]`); await G.tap(`[data-sbp=inn][data-n="${inN}"]`);
  ok("manche 2 : sideboard encore ouvert chez l'invité coupé", await G.ev("!!DU.sbOpen && !DU.conn"));
  await G.tap("#sbOk"); await G.ev(RETABLIT);
  await G.waitFor("!!document.getElementById('pScore')");
  await H.waitFor("!!DU.prep.deck[1]", 30000).catch(() => {});   // le deck de l'invité peut arriver après son propre écran
  const sbOK = await H.ev(`(()=>{const d=DU.prep.deck[1]; return !!d && d.main.filter(x=>x===${JSON.stringify(inN)}).length === DU.decks[1].main.filter(x=>x===${JSON.stringify(inN)}).length + 1})()`);
  ok(`manche 2 : l'hôte a reçu le deck de l'invité (− ${outN}, + ${inN})`, sbOK);
  const winner1 = e1.w;
  const gone = await prep(2);
  const goneOk = winner1 === 0 || winner1 === 1 ? /retiré/.test(gone) : true;
  ok(`manche 2 : battlefield joué en manche 1 retiré (${gone || "manche nulle : rien de retiré"})`, goneOk);
  ok("manche 2 : deck de l'invité modifié dans les arguments de duel_new", await H.ev(`JSON.parse(DU.game.args[5]).main.includes(${JSON.stringify(inN)})`) && await G.ev(`JSON.parse(DU.game.args[5]).main.includes(${JSON.stringify(inN)})`));
  const n2 = await play(30, "manche 2 (début)");
  await H.shot("d-manche2"); await G.shot("d-manche2");
  // ---------- (e) rechargement de l'invité en pleine manche 2
  const before = await H.ev(STATE);
  await G.pg.reload();
  await G.waitFor("DU && DU.game && DU.game.no === 2 && V && !working && DU.game.inputs.length === " + before.n, 240000);
  const after = await G.ev(STATE);
  ok(`rechargement de l'invité : même état que l'hôte (${before.n} entrées rejouées, tour ${after.t})`, same(before, after));
  ok("rechargement : l'invité est de nouveau connecté", await G.ev("!!(DU.conn && DU.conn.open)") && await H.ev("!!(DU.conn && DU.conn.open)"));
  ok("rechargement : aucune scène de match rejouée", await G.ev("window.SCENES.length === 0"));
  await G.shot("e-reprise");
  await play(25, "manche 2 (après reprise)");
  await H.shot("e-apres-reprise"); await G.shot("e-apres-reprise");
  ok("pas de défilement horizontal (hôte et invité)", await H.noHScroll() && await G.noHScroll());
  // ---------- (g) coupures du lien avec le relais (l'invité est au téléphone : écran verrouillé, réseau qui change)
  const annonces = P => P.ev("window.DITS = []; new MutationObserver(() => window.DITS.push(document.getElementById('aiLine').textContent)).observe(document.getElementById('aiLine'), { childList: true, subtree: true, characterData: true }); 0");
  await annonces(H); await annonces(G);
  const PASSE = "(async()=>{ await choose((V.dec.options.find(o => o.k === 'end' || o.k === 'pass') || V.dec.options[0]).i) })()";
  const repond = (P, ask) => P.ev(`(async()=>{ await answer(${ask === "mulligan" ? "[]" : 0}) })()`);
  const main = async P => {   // jusqu'à ce que P ait un coup à jouer
    for (let i = 0; i < 80; i++) {
      const [a, c] = await settled(), st = P === H ? a : c;
      if (st.dec) return [a, c];
      if (a.w !== null) break;
      if (a.ask) await repond(H, a.ask); else if (c.ask) await repond(G, c.ask); else await (P === H ? G : H).ev(PASSE);
    }
    throw new Error(`${P.name} n'a jamais la main`);
  };
  const enLigne = "!!(DU.conn && DU.conn.open)", refaites = P => P.ev("window.DITS.filter(t => /Partie reprise :/.test(t)).length");
  const retour = async () => { await H.waitFor(enLigne, 30000); await G.waitFor(enLigne, 30000); return settled(); };
  const [h0, g0] = await main(G);
  await G.ev(COUPE); await H.waitFor("!DU.conn", 20000);
  await G.ev(PASSE);
  const dit = await G.ev("document.getElementById('aiLine').textContent");
  ok(`45 coup pendant la coupure : refusé (« ${dit} »)`, /attends que le duel reprenne/.test(dit) && await G.ev("DU.game.inputs.length") === g0.n);
  ok(`pastilles pendant la coupure (invité : « ${await G.ev("document.getElementById('netChip').textContent")} », hôte : « ${await H.ev("document.getElementById('netChip').textContent")} »)`,
    /Déconnecté/.test(await G.ev("document.getElementById('netChip').textContent")) && await H.ev("document.getElementById('netChip').textContent") === "Ami déconnecté");
  await G.ev(RETABLIT);
  const [h1, g1] = await retour();
  ok("45 le duel revient tout seul : même état des deux côtés, l'invité peut rejouer son coup", same(h1, h0) && same(g1, g0) && g1.dec);
  // coup de l'invité avalé par un lien déjà mort : renvoyé au retour
  await G.ev("DU.lien.ws.send = () => {}; 0"); await G.ev(PASSE); await G.waitFor("!working");
  const nG = await G.ev("DU.game.inputs.length");
  ok("coup envoyé sur un lien mort : l'hôte ne l'a pas", nG > h1.n && await H.ev("DU.game.inputs.length") === h1.n);
  await G.ev("DU.lien.ws.close(); 0");
  const [h2, g2] = await retour();
  ok(`coup perdu renvoyé au retour (${h2.n} entrées des deux côtés)`, h2.n >= nG && same(h2, g2));
  // l'hôte joue pendant que l'invité est coupé : l'invité rattrape
  const [h3] = await main(H);
  await G.ev(COUPE); await H.waitFor("!DU.conn", 20000);
  await H.ev(PASSE); await H.waitFor("!working && DU.game.inputs.length > " + h3.n);
  await G.ev(RETABLIT);
  const [h4, g4] = await retour();
  ok(`coups de l'hôte joués pendant la coupure : rattrapés (${h3.n} → ${h4.n} entrées)`, h4.n > h3.n && same(h4, g4));
  // l'hôte est coupé à son tour, puis le relais redémarre (mise à jour du serveur)
  await H.ev(COUPE); await G.waitFor("!DU.conn", 20000); await H.ev(RETABLIT);
  const [h5, g5] = await retour();
  ok("coupure de l'hôte : même état au retour", same(h5, g5) && same(h5, h4));
  if (!process.env.RB_URL || process.env.RB_RELANCE) {
    H.tolere = G.tolere = true;
    if (process.env.RB_URL) execSync(process.env.RB_RELANCE, { stdio: "ignore" });
    else { await S.arret(); await H.waitFor("!DU.conn"); await G.waitFor("!DU.conn"); await new Promise(r => setTimeout(r, 1500)); S = await relais({ port: S.port, ...RELAIS }); }
    const [h6, g6] = await retour(); H.tolere = G.tolere = false;
    ok("relais relancé : l'hôte rouvre la room, le duel continue", same(h6, g6) && same(h6, h5) && (!!process.env.RB_URL || S.rooms.size === 1));
  }
  ok("ces coupures n'ont jamais obligé à rejouer toute la partie", await refaites(G) === 0);
  await play(12, "manche 2 (après les coupures)");
  // ---------- (h) chasse aux bugs du 2026-12-30 : 41 lancer une partie contre l'IA, 44 message
  const [, gq] = await settled();
  // 41 : la même question que « Quitter le duel » ; « Annuler » garde le duel
  const lance = async accepte => {
    let q = "";
    G.pg.once("dialog", d => { q = d.message(); return accepte ? d.accept() : d.dismiss(); });
    await G.ev("store.set('rbt-mode', 'bo3'); setupForm()");
    await G.pg.waitForTimeout(800);   // la fenêtre se redessine quand les verdicts des decks arrivent
    await G.waitFor("(()=>{const b=document.getElementById('bStart');return !!(b && b.offsetParent)})()", 20000)
      .catch(async e => { console.log("  bStart :", JSON.stringify(await G.ev("({ b: !!document.getElementById('bStart'), modal: document.getElementById('modal').hidden, h: (document.querySelector('#mbox h3')||{}).textContent, du: !!DU, w: working, dits: window.DITS.slice(-4) })"))); await G.shot("g-sans-bouton"); throw e; });
    await G.tap("#bStart"); await G.pg.waitForTimeout(1500);
    return q;
  };
  let q = await lance(false);
  ok(`41 partie contre l'IA en plein duel : la question est posée (« ${q} »)`, /Quitter le duel/.test(q));
  await G.ev("closeModal(true); hideMenu()");
  ok("41 « Annuler » : le duel continue des deux côtés", await G.ev("!!(DU && DU.conn && DU.conn.open && V)") && await H.ev("!!(DU.conn && DU.conn.open)") && same((await settled())[1], gq));
  q = await lance(true);
  await G.waitFor("!!(MATCH && MATCH.nx) && !working", 60000);
  await G.ev("closeModal(true)");
  await G.pg.waitForTimeout(500);
  const mort = await G.ev("({ du: !!DU, v: !!V, main: document.querySelectorAll('#board .hand .card').length, joue: !document.getElementById('bMain').disabled, menu: !document.getElementById('menu').hidden, concede: !!document.querySelector('#menu [data-m=concede]') })");
  ok(`41 duel quitté puis préparation fermée : aucun plateau mort (${JSON.stringify(mort)})`, !mort.du && !mort.v && !mort.main && !mort.joue && mort.menu && !mort.concede);
  await G.shot("g-duel-quitte");
  const recu = await H.ev("window.DITS.filter(Boolean)");
  ok(`44 l'hôte lit « a quitté le duel », pas « s'est déconnecté » (${JSON.stringify(recu.slice(-3))})`, /a quitté le duel/.test(recu[recu.length - 1] || "") && !recu.some(t => /Ami s'est déconnecté/.test(t) && recu.indexOf(t) > recu.findIndex(x => /a quitté le duel/.test(x))));
} catch (e) { ok("déroulé complet : " + e.message, false); await H.shot("erreur").catch(() => {}); await G.shot("erreur").catch(() => {}); }
// ---------- (i) main révélée par l'effet de l'hôte (Scuttle Crab) : elle reste chez lui jusqu'à « Continuer », même si l'ami joue.
// Un duel neuf en BO1 : la manche 2 ci-dessus peut finir à tout moment.
let H2, G2;
try {
  H2 = await page(1400, 900, false, "hote-i"); G2 = await page(360, 740, true, "invite-i");
  const TROIS = ["Discipline", "Watchful Sentry", "Falling Star"], DEUX = [H2, G2];
  await Promise.all(DEUX.map(async P => { await P.pg.goto(URL_); await P.waitFor("(()=>{const b=document.querySelector('#menu .mitem[data-m=new]');return b&&!b.disabled})()"); await P.tap("[data-m=friend]"); }));
  await H2.pg.fill("#dName", "Huy"); await H2.pg.selectOption("#dDeck", "akali-g2"); await H2.tap("#dBo1"); await H2.tap("#bCreate");
  await H2.waitFor("!!document.getElementById('roomCode')", 30000);
  await G2.pg.fill("#dName", "Ami"); await G2.pg.selectOption("#dDeck", "leblanc-iq5");
  await G2.pg.fill("#dCode", (await H2.ev("document.getElementById('roomCode').textContent")).trim()); await G2.tap("#bJoin");
  await Promise.all(DEUX.map(P => P.waitFor("!!document.getElementById('pScore')", 60000)));
  await (await H2.ev("DU.prep.chooser") === 0 ? H2 : G2).tap("[data-df=first]");
  await Promise.all(DEUX.map(P => P.waitFor("!!(DU.game && V && !working)", 60000)));
  await H2.ev("window.GARDE_MAIN = true; 0");
  const PASSER = "void (V.ask ? answer(V.ask.kind === 'mulligan' ? [] : 0) : choose((V.dec.options.find(o => o.k === 'end' || o.k === 'pass') || V.dec.options[0]).i)); 0";
  const LIBRE = "!!(V && !working && (V.dec || V.ask))", TOUR = "!!(V && !working && V.dec && V.dec.kind === 'main' && V.st.tp === MEP && !(V.st.chain || []).length)";
  // au tour de l'ami, chaîne vide : après la résolution, c'est encore à lui de jouer
  for (let i = 0; i < 400 && !await G2.ev(TOUR); i++) { for (const P of DEUX) if (!await G2.ev(TOUR) && await P.ev(LIBRE)) await P.ev(PASSER); await H2.pg.waitForTimeout(60); }
  for (let t = Date.now(); Date.now() - t < 20000 && await H2.ev("DU.game.inputs.length") !== await G2.ev("DU.game.inputs.length");) await H2.pg.waitForTimeout(60);
  await H2.waitFor("!working && V.wait === 'adversaire'", 20000);
  for (const [P, lui, moi] of [[H2, "op", "me"], [G2, "me", "op"]])   // même position posée dans les deux moteurs
    await P.ev(`pyExec(${JSON.stringify(JSON.stringify([["hand_clear", lui], ...TROIS.map(n => ["card", lui, n, "hand"]), ["board", moi, "Scuttle Crab", "base", true], ["kill_units", moi], ["d_none"]]))})`);
  await Promise.all(DEUX.map(P => P.ev("void pump(J(T.step())); 0")));
  for (let i = 0; i < 100 && !await H2.ev("mainOuverte()"); i++) {   // chacun passe la priorité jusqu'à la résolution
    for (const P of DEUX) if (await P.ev("!!(V && !working && V.dec && (V.st.chain || []).length)")) await P.ev(PASSER);
    await H2.pg.waitForTimeout(100);
  }
  const vues = await H2.ev("[...document.querySelectorAll('#fbar .seenc .card')].map(c => c.dataset.card).sort()"), n0 = await H2.ev("DU.game.inputs.length");
  ok(`main révélée en duel : montrée à l'hôte (${vues}), pas d'attente chez l'ami`, JSON.stringify(vues) === JSON.stringify([...TROIS].sort()) && await G2.ev("!mainOuverte()"));
  await G2.waitFor(TOUR, 20000); await G2.ev(PASSER); await H2.pg.waitForTimeout(1500);
  ok("main révélée en duel : l'ami joue, la main reste affichée et son coup attend", await H2.ev("mainOuverte()") && await H2.ev("DU.game.inputs.length") === n0 && await G2.ev("DU.game.inputs.length") > n0);
  await H2.shot("i-main-revelee"); await H2.tap("#bMainVue");
  await H2.waitFor(`!mainOuverte() && !working && DU.game.inputs.length === ${await G2.ev("DU.game.inputs.length")}`, 20000); await G2.waitFor("!working", 20000);
  ok("main révélée en duel : « Continuer », le coup de l'ami est joué, même état des deux côtés", same(await H2.ev(STATE), await G2.ev(STATE)));
} catch (e) { ok("main révélée en duel : " + e.message, false); for (const P of [H2, G2]) if (P) await P.shot("erreur-i").catch(() => {}); }
// ---------- (f) erreurs JS
for (const P of [H, G, H2, G2].filter(Boolean)) ok(`${P.name} : aucune erreur JS${P.errs.length ? " (" + P.errs.slice(0, 3).join(" | ") + ")" : ""}`, P.errs.length === 0);
await b.close(); await S.arret();
console.log(fails ? `\n${fails} échec(s)` : "\nTout est vert.");
process.exit(fails ? 1 : 0);
