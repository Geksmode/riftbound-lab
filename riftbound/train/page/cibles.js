// ------------------------------------------------------------ interactions : sélection, cibles, déplacements, flèches
// Une carte touchée ouvre un petit menu (jouer, Empower, Cibler…, Déplacer…). Les cibles se choisissent une à une puis
// « Valider la cible ». Un déplacement se prépare (unités + destination, par glisser ou toucher) puis se lance par bouton :
// rien n'est joué tant que le bouton n'est pas touché.
const S = x => x === null || x === undefined ? null : String(x);
const optsFor = src => { if (!V || !V.dec) return []; const s2 = S(ALIAS[src] ?? src); return V.dec.options.filter(o => S(o.src) === s2 || (o.us && o.us.map(String).includes(s2))); };
const ms = xs => { const m = new Map(); xs.forEach(x => m.set(String(x), (m.get(String(x)) || 0) + 1)); return m; };
function contains(big, small) { const B = ms(big); for (const [k, n] of ms(small)) if ((B.get(k) || 0) < n) return false; return true; }
function rest(big, small) { const B = ms(big); small.forEach(x => B.set(String(x), B.get(String(x)) - 1)); return [...B].filter(([, n]) => n > 0).map(([k]) => k); }
const sameSet = (a, b) => a.length === b.length && contains(a, b);
const hasT = o => (o.t1 || []).length > 0;
const hasMv = o => o.mover !== null && o.mover !== undefined;
const needs = o => hasT(o) || hasMv(o);   // coup qui demande de toucher des cartes (cibles, allié à déplacer…)
const locName = l => l === "base" || l === null || l === undefined ? "base" : (V.st.bfs[+l] || {}).n || l;
const unitEl = u => document.querySelector(`#board .bf [data-uid="${u}"], #board .zone [data-uid="${u}"]`);
const srcEl = u => document.querySelector(`#board [data-uid="${u}"]`);
const zoneEl = z => document.querySelector(`#board [data-drop="${z}"]`);
function uniq(m) { const seen = new Set(); return m.filter(o => { const k = JSON.stringify([o.k, o.label.replace(/(cible|target) .*/, ""), [...(o.t1 || [])].map(String).sort(), o.t2 || [], o.acc, o.rep, o.repc || "", o.var || "", S(o.show), S(o.loc)]); if (seen.has(k)) return false; seen.add(k); return true; }); }
function flash(msg) { SFX.play("nope"); toast(msg, "flash"); }
// Pourquoi une carte de ta main n'a aucun coup possible. Seul le timing est sûr côté page : par défaut une carte se joue
// seulement pendant ton tour, en état ouvert neutre (règle 310.1.a) ; Action et Reaction élargissent ce timing (806, 813).
// Sinon le moteur n'a trouvé aucun coup légal (coût, cible ou condition), sans dire lequel.
function whyNot(n) {
  const tx = (CARDS[n] || {}).tx || "", fast = /\[(Action|Reaction)\](?!\[>\])|\[Ambush\]/.test(tx);   // « [Action][>] » : capacité, pas le timing de la carte
  if (V && V.dec && V.dec.kind !== "main" && !fast) return `${n} ne se joue pas maintenant : hors de ton tour, pendant un showdown ou une chaîne, seules les cartes Action ou Reaction se jouent.`;
  return `${n} ne se joue pas maintenant : pas assez de ressources, aucune cible permise ou condition non remplie.`;
}
function reset() { sel = null; mode = null; }
function run(m) {
  m = uniq(m);
  if (!m.length) { flash("Ce coup n'est pas possible."); return; }
  if (m.length === 1) return pickI(m[0].i);
  mode = { type: "list", cands: m, ans: mode && mode.ans, back: mode && mode.ans ? (mode.back || mode) : undefined }; decorate();
}

// ---------- cibles
// direct : capacité lancée par « Utiliser » ; toucher sa dernière cible la lance, sans « Valider » (« Reprendre » l'annule).
function startTarget(cands, P = [], direct = false) {
  const src = sel; setHandOpen(false);
  cands = cands.filter(needs);
  if (!cands.length) return;
  // « Choose a battlefield you control and a unit… » (Resonating Strike) : le battlefield se choisit d'abord, comme sur la
  // carte, puis seules les unités permises pour ce battlefield sont proposées.
  if (!P.length && bfFirst(cands)) { mode = { type: "bf", src, cands, direct }; return decorate(); }
  mode = { type: "target", src, cands, P: [], skip: false, M: null, D: null, X: null, direct };
  P.forEach(u => addTarget(u, true));
  if (P.length && MOBILE.matches && complet()) return run(exactT());
  decorate();
}
// Téléphone : la dernière cible (ou la destination) touchée joue le coup, sans « Valider » : « Reprendre » l'annule (2027-01-02).
const complet = () => mvMode() ? tPhase() === "done" && exactT().length > 0 : !exhPhase() && !targetable().size && exactT().length > 0;
function destTap(z) { mode.D = z; if (MOBILE.matches && complet()) return run(exactT()); decorate(); }
// Vrai choix de battlefield : une même cible existe avec plusieurs battlefields (sinon le battlefield découle de la cible).
function bfFirst(cands) {
  if (!cands.every(o => o.bfc && hasT(o))) return false;
  const by = {}; cands.forEach(o => { const k = JSON.stringify(o.t1.map(String).sort()); (by[k] = by[k] || new Set()).add(S(o.loc)); });
  return Object.values(by).some(z => z.size > 1);
}
const bfSet = () => new Set(mode.cands.map(o => S(o.loc)));
function pickBf(z) { const m = mode; SFX.play("target"); sel = m.src; mode = null; startTarget(m.cands.filter(o => S(o.loc) === z).map(o => ({ ...o, bfc: false })), [], m.direct); }
const targetable = () => { const u = new Set(); mode.cands.filter(o => contains(o.t1, mode.P)).forEach(o => rest(o.t1, mode.P).forEach(x => u.add(x))); return u; };
function addTarget(u, quiet) {
  u = String(u);
  if (!targetable().has(u)) { if (!quiet) flash("Cette unité n'est pas une cible possible."); return; }
  mode.P.push(u);
  if (quiet) return;
  SFX.play("target");
  if ((mode.direct && !mvMode() || MOBILE.matches) && complet()) return run(exactT());
  decorate();
}
// Équipement attaché : seule une bande dépasse de l'unité. Toucher l'unité (ou y lâcher la carte) choisit donc son équipement
// quand elle n'est pas elle-même un choix possible et qu'un seul de ses équipements l'est ; sinon la bulle les liste.
function gearVia(el, ok) {
  if (!el || !el.dataset.uid || ok(el.dataset.uid)) return el;
  const gs = heldGear(el).filter(x => x.dataset.uid && ok(x.dataset.uid));
  return gs.length === 1 ? gs[0] : el;
}
// Téléphone : les cartes à toucher sont petites ou cachées sous la bulle (ta base) ; la bulle liste donc les choix
// possibles de l'étape en cours en grandes cartes, avec leur camp et leur emplacement.
function pickInfo(uid) {
  const el = srcEl(uid); if (!el) return { n: "?", w: "" };
  const mine = el.classList.contains("c0") || !!el.closest(".half.p0"), bf = el.closest(".bf"), zone = el.closest(".zone");
  const where = bf ? (bf.querySelector(".bname") || {}).textContent || "" : zone && zone.dataset.drop === "base" ? "base" : zone ? (zone.querySelector(".label") || {}).textContent || "" : "";
  if (el.classList.contains("behind")) {   // équipement attaché : dire qui le porte
    const u = el.parentNode.querySelector(":scope > .card:not(.behind)");
    return { n: el.dataset.card || "?", dn: 0, w: (mine ? "à toi" : "adverse") + " · porté par " + u.title, held: true };
  }
  const dn = el.querySelector(":scope > .dupn");   // homonymes en jeu : même numéro que sur le plateau
  return { n: el.dataset.card || "?", dn: dn ? +dn.textContent.slice(1) : 0, w: (mine ? "à toi" : "adverse") + (where ? " · " + where : "") };
}
function pickStrip(items, always) {   // items : [{key, uid?, label?, on}] ; always : aussi sur ordinateur (d'office pour un équipement attaché)
  always = always || items.some(it => it.uid !== undefined && pickInfo(it.uid).held);
  // téléphone : on touche la carte sur le plateau ; la liste ne sert que pour une carte qu'on n'y voit pas bien (base serrée, hors du plateau)
  const loin = it => { if (it.uid === undefined) return false; const el = srcEl(it.uid); return !el || !!el.closest(".hand, .zone.legend") || baseDense(el.closest(".zbase")); };
  if (!items.length || !always && !(MOBILE.matches && items.some(loin))) return "";
  return `<div class="pick-strip">${items.map(it => {
    if (it.uid === undefined) return `<button class="pk zonepk ${it.on ? "on" : ""}" data-pk="${esc(it.key)}">${esc(it.label)}</button>`;
    const inf = pickInfo(it.uid);
    return `<button class="pk ${it.on ? "on" : ""}" data-pk="${esc(it.key)}" aria-pressed="${!!it.on}">${card(inf.n, { raw: true, dn: inf.dn })}<span class="pkn">${esc(inf.n)}${inf.dn ? " #" + inf.dn : ""}</span><span class="pkw${inf.held ? " held" : ""}">${esc(inf.w)}</span></button>`;
  }).join("")}</div>`;
}
function targetItems() {
  const ph = tPhase();
  if (ph === "t1") return [...new Set([...mode.P, ...targetable()])].map(u => ({ key: "u:" + u, uid: u, on: mode.P.includes(u) }));
  if (ph === "mover") return [...moverSet()].map(u => ({ key: "u:" + u, uid: u, on: mode.M === u }));
  if (ph === "dest" || ph === "done") return [...destSet()].map(z => ({ key: "z:" + z, label: cap(locName(z)), on: mode.D === z }));
  if (ph === "exh") return [...exhVals()].map(u => u === "" ? { key: "x:", label: "Payer " + exhCost(), on: mode.X === "" } : { key: "x:" + u, uid: u, on: mode.X === u });
  return [];
}
function targetTap(uid, zone) {   // même logique que toucher la carte ou la zone sur le plateau
  const ph = tPhase(), drop = id => { mode.P.splice(mode.P.lastIndexOf(id), 1); mode.M = mode.D = mode.X = null; mode.skip = false; decorate(); };
  if (uid && mode.M !== null && uid === mode.M) { mode.M = mode.D = null; return decorate(); }
  if (ph === "mover" && uid && moverSet().has(uid)) { mode.M = uid; return decorate(); }
  if ((ph === "dest" || ph === "done") && zone && destSet().has(zone)) return destTap(zone);
  if (uid && ph === "t1" && mode.P.includes(uid)) return drop(uid);
  if (uid && ph === "t1" && targetable().has(uid)) return addTarget(uid);
  if (uid && mode.P.includes(uid)) return drop(uid);
}
// Sorts « cible puis déplacement » (Shuriken Flip) : 1) l'ennemi (ou aucun), 2) l'allié à déplacer, 3) la zone d'arrivée.
const mvMode = () => mode.cands.some(hasMv);
const maxT = () => Math.max(...mode.cands.map(o => o.t1.length));
const matchT = () => mode.cands.filter(o => o.t1.length === mode.P.length && contains(o.t1, mode.P));
// Coût « épuise une unité alliée » (Equip de Blade of the Exile) : une fois la cible choisie, on touche l'unité à épuiser
// (plateau ou liste de cartes dans la bulle), ou on paie le coût normal ("" = variante sans unité épuisée).
const exhKey = o => o.exh === null || o.exh === undefined ? "" : String(o.exh);
const exhVals = () => new Set(matchT().map(exhKey));
const exhPhase = () => mode.cands.some(o => exhKey(o) !== "") && matchT().length > 0 && (mode.P.length >= maxT() || !targetable().size) && exhVals().size > 1;
function exhCost() { const o = matchT().find(x => exhKey(x) === ""), m = o && /\(([^,)]*)/.exec(o.label); return m ? m[1] : "le coût normal"; }
function tPhase() {
  if (!mvMode()) return exhPhase() ? "exh" : "t1";
  if (!mode.skip && mode.P.length < maxT() && targetable().size) return "t1";
  if (mode.M === null) return "mover";
  if (mode.D === null) return "dest";
  return "done";
}
const moverSet = () => new Set(matchT().filter(hasMv).map(o => S(o.mover)));
const destSet = () => new Set(matchT().filter(o => S(o.mover) === mode.M).map(o => S(o.loc)));
// L'ordre où l'on touche les cibles est celui du texte de la carte (Deathgrip : la première meurt, la seconde gagne son might).
const ordreT = xs => { const p = mode.P.join(), q = xs.filter(o => o.t1.map(String).join() === p); return q.length ? q : xs; };
const ordreCompte = () => { const vus = new Map(); return mode.cands.some(o => { const t = (o.t1 || []).map(String), k = [...t].sort().join(), a = vus.get(k); vus.set(k, t.join()); return a !== undefined && a !== t.join(); }); };
const exactT = () => ordreT(mvMode() ? matchT().filter(o => S(o.mover) === mode.M && S(o.loc) === mode.D)
  : exhPhase() ? matchT().filter(o => mode.X !== null && exhKey(o) === mode.X) : matchT());
const cname = u => { const x = srcEl(u); return x && x.dataset.card ? x.dataset.card : "?"; };

// ---------- déplacements
function moveDests(units) { const z = new Set(); for (const u of units) for (const o of optsFor(u)) if (o.k === "move" && contains(o.us, units)) z.add(String(o.loc)); return z; }
function moveOpt() { if (!mode || mode.type !== "move" || mode.dest === null) return null; return V.dec.options.find(o => o.k === "move" && String(o.loc) === mode.dest && sameSet(o.us.map(String), mode.units)) || null; }
function startMove(u, dest = null) {
  if (mode && mode.type === "move") { if (!mode.units.includes(u)) mode.units.push(u); if (dest !== null) mode.dest = dest; }
  else mode = { type: "move", units: [u], dest };
  sel = null; decorate();
}
// Autres unités qui peuvent partir avec celles déjà choisies (vers la destination choisie, s'il y en a une).
const ajoutables = () => [...new Set(V.dec.options.filter(o => o.k === "move").flatMap(o => o.us.map(String)))].filter(u => !mode.units.includes(u) && (z => mode.dest === null ? z.size > 0 : z.has(mode.dest))(moveDests([...mode.units, u])));
function moveAll() { for (let a = ajoutables(); a.length; a = ajoutables()) mode.units.push(a[0]); SFX.play("tick"); decorate(); }
// Téléphone : destination touchée. Seule unité possible et personne en face : elle part. Sinon la barre demande de lancer ; retoucher la destination lance aussi
// (pas un double toucher, et jamais un combat : son bouton seulement). prudent : on a touché une de ses unités dans la zone, rien ne part tout seul.
let destT = 0;
function moveTap(z, prudent) {
  const again = mode.dest === z && Date.now() - destT > 500; if (mode.dest !== z) destT = Date.now(); mode.dest = z; SFX.play("target");
  const o = moveOpt(), libre = z === "base" || !V.st.bfs[+z].u.some(u => u.c !== MEP);
  if (o && libre && (again || !prudent && !ajoutables().length)) return choose(o.i);
  decorate();
}
const canMove = u => optsFor(u).some(o => o.k === "move");
// « Déplacer » est tout ce que sait faire cette unité : la toucher allume directement ses destinations (la carte se lit
// au clic droit ou avec « Lire la carte » dans la bulle).
const moveOnly = u => { const o = optsFor(u); return o.length > 0 && o.every(x => x.k === "move"); };

// Jouer en un clic (comme Rift Duels, réglage « Affichage », rbt-one) : une carte de ta main qui n'a qu'un seul coup
// possible (jouer à un seul endroit, sans cible, sans Accelerate ni Repeat ni Show Off à choisir, pas de déplacement) se joue
// au premier toucher. Le paiement reste celui du moteur : s'il y a plusieurs runes possibles, il pose sa question comme avant.
// Un clic de travers se rattrape avec « Reprendre mon coup ».
function oneClick(src) {
  if (!SET.one || !V || !V.dec) return null;
  const el = srcEl(src); if (!el || !el.closest(".hand")) return null;
  if (canMove(src)) return null;
  const ops = uniq(optsFor(src));
  if (ops.length !== 1) return null;
  const o = ops[0];
  // coût en puissance : le moteur demande quelle rune recycler dès que plusieurs peuvent payer (game_costs, pay_rune) ;
  // contrat 2026-12-10 : une carte avec choix de rune garde le menu. Catalogue absent : menu, par prudence.
  const h = V.st.p.flatMap(p => p.hand || []).find(x => String(x[0]) === String(src)), c = h && CAT && CAT.by[h[1]];
  if (!c || +c.p > 0) return null;
  // jouée depuis la défausse (Flow) ou les cartes bannies : menu, pour voir d'où elle part
  return o.k === "play" && !needs(o) && o.show === undefined && !o.acc && !o.rep && !o.xc && o.from_ !== "trash" && o.from_ !== "banish" ? o : null;
}
