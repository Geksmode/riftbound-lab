// ---------- menu d'une carte
// Nom d'une capacité, en tête du libellé du moteur : « Retreat : Akali… » en français, « Retreat: Akali… » en anglais.
const abName = o => o.label.split(/ ?: /)[0];
const ouJouer = o => o.loc === null || o.loc === undefined ? "Jouer" : `Jouer → ${locName(o.loc)}`;   // un sort ne se joue nulle part
let popLists = {};   // menu de la carte → variantes à choisir dans la bulle ([Show Off])
function popHTML(sel0 = sel) {
  const sel = sel0; popLists = {};
  const ops = optsFor(sel).filter(o => o.k !== "move" || false);
  const name = (srcEl(sel) || {}).dataset ? srcEl(sel).dataset.card : "";
  let h = `<div class="pt">${esc(name || "Carte")}</div>`;
  const groups = new Map();
  for (const o of ops) {
    if (needs(o)) {
      const k = o.k === "act" ? abName(o) : "Jouer";
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(o);
    }
  }
  // capacité à cible : un seul bouton « Utiliser », la cible se touche ensuite (son nom seulement s'il y en a plusieurs)
  const acts = new Set(ops.filter(o => o.k === "act").map(abName));
  for (const k of groups.keys()) h += `<button class="tg" data-tg="${esc(k)}">${k === "Jouer" ? "Cibler" : acts.size > 1 ? `Utiliser : ${esc(k)}` : "Utiliser"}</button>`;
  const plain = uniq(ops.filter(o => !needs(o))), shown = new Set();
  for (const o of plain) {
    if (shown.has(o.i)) continue;
    let t = o.label;
    const sib = o.k === "play" ? plain.filter(x => x.k === "play" && S(x.loc) === S(o.loc) && x.from_ === o.from_) : [o];
    if (o.k === "play" && sib.length > 1 || o.k === "play" && o.show !== undefined) {
      // plusieurs façons de jouer la carte au même endroit : une ligne de titre puis Accelerate / Normal (ou Repeat)
      h += `<div class="pg">${esc(ouJouer(o))}${o.from_ === "trash" ? " (Flow)" : o.from_ === "banish" ? " (bannie)" : ""}</div>`;
      if (sib.some(x => x.show !== undefined)) {
        // [Show Off] : le choix se fait sur les images des cartes montrables, dans la bulle (showHTML)
        sib.forEach(x => shown.add(x.i)); popLists[o.i] = sib;
        h += `<button data-sl="${o.i}">${esc(ouJouer(o))}${o.from_ === "trash" ? " (Flow)" : o.from_ === "banish" ? " (bannie)" : ""} : Show Off…</button>`;
        continue;
      }
      for (const x of sib.sort((a, b) => (b.acc ? 1 : 0) - (a.acc ? 1 : 0) || (b.rep ? 1 : 0) - (a.rep ? 1 : 0))) {
        shown.add(x.i);
        h += `<button class="${x.acc ? "acc" : ""}" data-i="${x.i}">${esc([x.var ? cap(x.var) : "", x.xc ? cap(x.xc) : "", x.acc ? accTxt(x) : "", x.rep ? repTxt(x) : ""].filter(Boolean).join(" · ") || (sib.some(y => y.xc) ? "Sans coût supplémentaire" : "Normal"))}</button>`;
      }
      continue;
    }
    if (o.k === "play") t = `${ouJouer(o)}${o.var ? " : " + o.var : ""}${o.acc ? " (Accelerate)" : ""}${o.rep ? ` (Repeat${o.rep > 1 ? " ×" + o.rep : ""})` : ""}${o.from_ === "trash" ? " (Flow)" : o.from_ === "banish" ? " (bannie)" : ""}`;
    if (o.k === "hide") t = `Cacher → ${locName(o.loc)}`;
    if (o.k === "act") t = o.label.replace(/^(.+?) ?: [^(]*\(/, "$1 (");
    h += `<button data-i="${o.i}">${esc(cap(t))}</button>`;
  }
  if (canMove(sel)) h += `<button data-mv="1">Déplacer… (puis choisir la destination)</button>`;
  h += `<button data-read="1">Lire la carte</button>`;
  return h + (MOBILE.matches ? `<button data-x="1" aria-label="Annuler">✕</button>` : "");
}
function placePop() {
  const P = $("pop"), el = srcEl(sel);
  if (!el) { P.hidden = true; return; }
  P.hidden = false;
  if (MOBILE.matches) { P.style.left = P.style.top = ""; return; }   // téléphone : une ligne à la place de la barre de commande (telephone.css)
  const r = el.getBoundingClientRect(), w = P.offsetWidth, h = P.offsetHeight;
  let x = r.left + r.width / 2 - w / 2; x = Math.max(8, Math.min(innerWidth - w - 8, x));
  let y = r.top - h - 10; if (y < 8) y = Math.min(innerHeight - h - 8, r.bottom + 10);
  P.style.left = x + "px"; P.style.top = y + "px";
}
$("pop").addEventListener("click", e => {
  e.stopPropagation();
  const b = e.target.closest("button"); if (b) popClick(b);
});
function popClick(b) {
  if (b.dataset.x) { sel = null; return decorate(); }
  if (b.dataset.i) { $("pop").hidden = true; return choose(+b.dataset.i); }
  if (b.dataset.tg) { const k = b.dataset.tg; const xs = optsFor(sel).filter(o => needs(o) && (o.k === "act" ? abName(o) === k : k === "Jouer")); return startTarget(xs, [], xs.every(o => o.k === "act")); }
  if (b.dataset.mv) return startMove(sel);
  if (b.dataset.sl) { $("pop").hidden = true; mode = { type: "list", cands: popLists[b.dataset.sl] }; return decorate(); }
  if (b.dataset.read) { const el = srcEl(sel); if (el) showZoom(el); }
}

// ---------- bulle de décision au milieu du plateau (cibles, déplacement, précision, choix pendant un effet)
const nm = s => String(s).replace(/ #\d+.*$| adverse.*$| \(.*\)$/, "");
const exVue = n => V && V.st.p[OPP()].rv ? "x" : exSans(n);   // cartes montrées : celles de l'adversaire quand sa main est révélée, sinon les tiennes
function askHTML() {
  const a = mode.a;
  const who = a.item ? `<b>${esc(a.item)}</b> · ` : "";
  const whoT = a.item && String(a.title).includes(a.item) ? "" : who;   // le titre nomme déjà la carte
  if (a.kind === "mulligan") {
    const n = mode.mull.size;
    // « Lire » sous chaque carte : toucher la carte la met de côté, il faut donc un autre geste pour lire son texte
    const moi = META && META.first === MEP;
    return `<h2 class="mtitre">Ta main de départ</h2>${META ? `<div class="mq"><b>${moi ? "Tu commences." : esc(foe()) + " commence."}</b> <span>${esc(PN[MEP])} contre ${esc(PN[OPP()])}</span> <span>${esc(META.bf[0])} / ${esc(META.bf[1])}</span></div>` : ""}<span class="ft">Mulligan : touche jusqu'à 2 cartes à remettre.</span><div class="mull mm">${a.options.map((c, i) => `<div class="mc"><button data-m="${i}" aria-pressed="${mode.mull.has(i)}" title="${esc(c)}">${card(c, { raw: true, p: 0, cost: true, ex: exSans(c) })}</button><button class="rd" data-rd="${i}" title="Lire la carte">Lire</button></div>`).join("")}</div>
      <div class="prow"><button class="go" id="bKeep">${n ? `Remettre ${n} carte${n > 1 ? "s" : ""}` : "Garder ma main"}</button>${planBtn()}</div>`;
  }
  if (a.show && a.show.length && a.pick && !playPicks(a).length) {
    // Cartes regardées ou révélées par l'effet (Baited Hook, Called Shot, Rift Herald… 2026-11-06) : toutes en grand ;
    // celles qu'on peut prendre se touchent, les autres sont grisées ; les choix sans carte (« aucun ») en boutons.
    const loose = a.options.map((o, i) => i).filter(i => !a.pick.includes(i));
    const none = o => o === "None" || o === "aucun" || o === "none";
    return `<span class="ft">${whoT}${esc(a.title)}</span><span class="ft sub">${esc(a.seenT || "")}${a.pick.some(i => i >= 0) ? " · touche la carte à prendre" : ""}</span>
      <div class="mull seen pk">${a.show.map((n, i) => a.pick[i] >= 0 ? `<button class="seenc ok" data-a="${a.pick[i]}" title="${esc(n)}">${card(n, { raw: true, cost: true, ex: exVue(n) })}</button>` : `<div class="seenc other">${card(n, { raw: true, cost: true, ex: exVue(n) })}</div>`).join("")}</div>
      <div class="prow">${loose.map(i => `<button data-a="${i}">${esc(none(a.options[i]) ? "Ne rien prendre" : cap(a.options[i]))}</button>`).join("")}</div>`;
  }
  if (a.show && a.show.length) return `<span class="ft">${whoT}${esc(a.title)}</span><div class="mull seen">${a.show.map((n, i) => `<div class="seenc${a.show.length > 1 ? (i === (a.cur || 0) ? " cur" : " other") : ""}">${card(n, { raw: true, cost: true, ex: exVue(n) })}</div>`).join("")}</div><div class="prow">${a.options.map((o, i) => `<button class="${i ? "" : "go"}" data-a="${i}">${esc(cap(o))}</button>`).join("")}</div>`;
  if (playPicks(a).length) {
    // Jouer une carte pendant un effet (Fizz, Trickster : un sort de ta défausse) : l'image de chaque carte possible,
    // puis ses cibles se touchent sur le plateau (askPlay). Deux exemplaires identiques ne s'affichent qu'une fois.
    const ps = playPicks(a), loose = a.options.map((o, i) => i).filter(i => !(a.pc || [])[i]);
    return `<span class="ft">${whoT}${esc(a.title)} Touche la carte à jouer.</span>
      ${a.show && a.pick ? `<span class="ft sub">${esc(a.seenT || "")}</span>
      <div class="mull seen pk">${a.show.map(n => ps.some(p => p.n === n) ? `<button class="seenc" data-pp="${esc(n)}" title="${esc(n)}">${card(n, { raw: true, cost: true, ex: exVue(n) })}</button>` : `<div class="seenc other">${card(n, { raw: true, cost: true, ex: exVue(n) })}</div>`).join("")}</div>`
      : `<div class="mull pick">${ps.map(p => `<button data-pp="${esc(p.n)}" title="${esc(p.n)}">${card(p.n, { raw: true, cost: true, ex: exU(p.u, p.n, MEP) })}</button>`).join("")}</div>`}
      <div class="prow">${loose.map(i => `<button data-a="${i}">${esc(["None", "aucun", "none"].includes(a.options[i]) ? "Ne rien jouer" : cap(a.options[i]))}</button>`).join("")}</div>`;
  }
  if (a.kind === "pay_rune" || a.kind === "pay_gold") {
    return payHTML(a);
  }
  if (a.kind === "may") return `<span class="ft">${who}Utiliser cet effet ?</span>${MOBILE.matches ? effetTxt(a.item) : ""}<div class="prow"><button class="go" data-a="0">Oui</button><button data-a="1">Non</button></div>`;
  const pickable = (a.uids || []).some(u => u !== null) || (a.zs || []).some(z => z !== null);
  const loose = a.options.map((o, i) => i).filter(i => !((a.uids || [])[i] !== null && (a.uids || [])[i] !== undefined) && !((a.zs || [])[i] !== null && (a.zs || [])[i] !== undefined));
  if (pickable) {
    const p = mode.pick;
    const items = a.options.map((o, i) => (a.uids || [])[i] !== null && (a.uids || [])[i] !== undefined ? { key: "a:" + i, uid: String(a.uids[i]), on: p === i }
      : (a.zs || [])[i] !== null && (a.zs || [])[i] !== undefined ? { key: "a:" + i, label: cap(a.options[i]), on: p === i } : null).filter(Boolean);
    // téléphone : la question seule, sans le rappel de règle entre parenthèses (il reste sur ordinateur)
    return `<span class="ft">${whoT}${esc(MOBILE.matches ? a.title.replace(/\s*\((règle|rule) [^)]*\)/, "") : a.title)}${p !== null ? ` <b>${esc(a.options[p])}</b>` : " Touche une carte ou une zone en surbrillance."}</span>
      ${pickStrip(items)}
      <div class="prow">${MOBILE.matches && p === null ? "" : `<button class="go" id="fOk" ${p !== null ? "" : "disabled"}>Valider</button>`}${loose.map(i => `<button data-a="${i}">${esc(cap(a.options[i]))}</button>`).join("")}</div>`;
  }
  const asCards = a.options.every(o => CARDS[nm(o)] || IMG[nm(o)]);
  if (asCards) return `<span class="ft">${whoT}${esc(a.title)}</span><div class="mull pick">${a.options.map((o, i) => `<button data-a="${i}" title="${esc(o)}">${card(nm(o), { raw: true, cost: true, ex: exSans(nm(o)) })}</button>`).join("")}</div>`;
  return `<span class="ft">${whoT}${esc(a.title)}</span><div class="prow">${a.options.map((o, i) => `<button class="go" data-a="${i}">${esc(cap(o))}</button>`).join("")}</div>`;
}
// Payer la puissance (demande de l'utilisateur, 2027-01-02 : « arrêter de demander en texte quelle rune recycler ») : les runes en
// images, comme sur le plateau (épuisée = couchée et assombrie), une seule par sorte avec son nombre ; en toucher une paie.
// Toucher la rune ou le Gold sur le plateau fait pareil. Le libellé du moteur reste pour la souris et les lecteurs d'écran.
function payHTML(a) {
  const P = V.st.p[MEP], gr = new Map(); a.options.forEach((o, i) => { if (!gr.has(o)) gr.set(o, []); gr.get(o).push(i); });
  const face = (o, i) => {
    const u = (a.uids || [])[i], k = u === null || u === undefined ? -1 : (P.runeu || []).map(String).indexOf(String(u));
    if (k >= 0) {
      const r = P.runes[k], d = RUNE[r.slice(0, 2)] || "", rn = d + " Rune", ex = exU(String(u), rn, MEP), img = IMG[rn] || ATL[rn];
      return `<span class="runeslot ${r.endsWith("x") ? "x" : ""}">${img ? `<span class="rune img" style="${art(rn, artEx(rn, ex))}"></span>` : `<span class="rune" style="background:var(--${DOMC[d] || "ink-3"})">${GLYPH[d] || "?"}</span>`}</span>`;
    }
    const el = u === null || u === undefined ? null : srcEl(u);
    return el && el.dataset.card ? card(el.dataset.card, { raw: true }) : esc(cap(o));   // un Gold : sa carte ; plusieurs paiements à la fois : pas d'image, le texte
  };
  return `<span class="ft">${a.kind === "pay_gold" ? "Payer" : "Recycler"}</span><div class="prow payg">${[...gr].map(([o, is]) => `<button class="pk" data-a="${is[0]}" title="${esc(cap(o))}" aria-label="${esc(cap(o))}">${face(o, is[0])}${is.length > 1 ? `<b class="pn">×${is.length}</b>` : ""}</button>`).join("")}</div>`;
}
// Texte de la carte sous une question oui / non : on sait à quoi on répond.
function effetTxt(n) {
  const k = n && cardFor(n), t = k && (CARDS[k] || {}).tx;
  return t ? `<div class="efx2"><div class="efx">${cardText(t, true)}</div>${(CARDS[k] || {}).t === "Battlefield" ? "" : card(k, { raw: true })}</div>` : "";
}
// Libellé court d'un coup quand plusieurs variantes existent : Accelerate / Normal, Repeat, zone…
function variantLabel(o, cands) {
  const plays = cands.every(x => x.k === "play" || x.k === "hide");
  if (!plays) return cap(o.label);
  const locs = new Set(cands.map(x => S(x.loc)));
  const parts = [];
  if (locs.size > 1) parts.push((o.k === "hide" ? "Cacher → " : "") + cap(locName(o.loc)));
  if (cands.some(x => x.var)) parts.push(o.var ? cap(o.var) : "Normal");   // unité épuisée, mode, carte de la défausse…
  if (cands.some(x => x.xc)) parts.push(o.xc ? cap(o.xc) : "Sans coût supplémentaire");   // Shimmering Swimmer, Sea Monkey…
  if (cands.some(x => x.show !== undefined)) parts.push(showTxt(o));
  if (cands.some(x => x.acc)) parts.push(o.acc ? accTxt(o) : "Normal");
  if (cands.some(x => x.rep)) parts.push(o.rep ? repTxt(o) : "Sans Repeat");
  if (cands.some(x => x.from_ === "trash")) parts.push(o.from_ === "trash" ? "Depuis la défausse" : "Depuis la main");
  return parts.length ? parts.join(" · ") : cap(o.label);
}
// [Repeat] (règle 820) : une ligne par façon de répéter, avec la cible de la répétition (Bellows Breath, Blood Rush…) et
// le nombre de répétitions quand plusieurs [Repeat] sont payés (Repeat imprimé + Repeat accordé par The Academy).
const repTxt = o => (o.rep > 1 ? `Avec Repeat ×${o.rep}` : "Avec Repeat") + (o.repc ? ` (coût total ${o.repc})` : "") + (o.t2n ? ` → ${o.t2n}` : "");
// [Show Off] (règle 832) : la carte de ta main ou l'objet à toi en jeu montré en jouant la carte, ou rien (« you may »)
const showTxt = o => o.show === undefined ? "Sans Show Off" : `Show Off : ${o.showN} (${o.showW === "hand" ? "main" : "en jeu"})`;
// Choix « jouer telle carte » d'une question (a.pc) : une entrée par nom de carte (le premier exemplaire seulement)
function playPicks(a) {
  const out = [], seen = new Set();
  (a.pc || []).forEach((p, i) => { if (!p) return; if (!seen.has(p.n)) { seen.add(p.n); out.push({ n: p.n, u: p.u, is: [] }); } const q = out.find(x => x.n === p.n); if (q.u === p.u) q.is.push(i); });
  return out;
}
function askPlay(name) {
  const a = mode.a, p = playPicks(a).find(x => x.n === name); if (!p) return;
  const cands = p.is.map(i => ({ i, k: "ask", label: a.options[i], t1: a.pc[i].tg.map(String) }));
  const back = mode, withT = cands.filter(hasT);
  SFX.play("tick");
  if (!withT.length) return run(cands);
  mode = { type: "target", src: null, cands: withT, P: [], skip: false, M: null, D: null, X: null, ans: name, back, loose: cands.filter(o => !hasT(o)) };
  decorate();
}
// Question « jusqu'à N unités » (Bilgewater Tracker…, a.tg : les uid de chaque option) : on touche les unités sur le
// plateau ou dans la liste en images, comme les cibles d'un sort, puis « Valider la cible » répond avec l'option dont le
// groupe est exactement celui touché ; le groupe vide (« aucune ») se valide sans rien toucher (bouton à part).
function multiMode(a) {
  const cands = a.options.map((label, i) => ({ i, k: "ask", label, t1: a.tg[i].map(String) }));
  return { type: "target", src: a.src === null || a.src === undefined ? null : String(a.src), cands: cands.filter(hasT), P: [],
    skip: false, M: null, D: null, X: null, ans: a.item || "Choix", multi: true, a, loose: cands.filter(o => !hasT(o)) };
}
const pickI = i => mode && mode.ans ? answer(i) : choose(i);
function unpick() { if (mode && mode.multi) mode.P = []; else if (mode && mode.back) mode = mode.back; else reset(); decorate(); }
// Bulle du [Show Off] : une image par carte montrable (touchée = jouée en la montrant), puis « Sans Show Off ». Les
// autres façons de jouer (zone, Accelerate…) sont écrites sous chaque carte.
function showHTML() {
  const nmx = (srcEl(sel) || {}).dataset, cs = mode.cands;
  const rest = o => { const t = variantLabel(o, cs).split(" · ").filter(x => !/Show Off/.test(x)); return t.length && t.join("") !== cap(o.label) ? t.join(" · ") : ""; };
  const yes = cs.filter(o => o.show !== undefined), no = cs.filter(o => o.show === undefined);
  return `<span class="ft">${nmx && nmx.card ? `<b>${esc(nmx.card)}</b> : ` : ""}touche la carte à montrer (Show Off)</span>
    <div class="mull pick show">${yes.map(o => `<div class="mc"><button data-i="${o.i}" title="${esc(showTxt(o))}">${card(o.showN, { raw: true, cost: true, ex: exU(o.show, o.showN, MEP) })}</button><span class="sw">${o.showW === "hand" ? "main" : "en jeu"}${rest(o) ? " · " + esc(rest(o)) : ""}</span></div>`).join("")}</div>
    <div class="prow col">${no.map(o => `<button class="go" data-i="${o.i}">${esc(["Sans Show Off", rest(o)].filter(Boolean).join(" · "))}</button>`).join("")}<button id="fNo">Annuler</button></div>`;
}
function accTxt(o) {
  const n = (srcEl(S(ALIAS[o.src] ?? o.src)) || {}).dataset; const c = CARDS[n ? n.card : ""] || {};
  return `Accelerate (+1 énergie +1 ${(c.d || ["rune"])[0]}, arrive prête)`;
}
// Cartes vues ou révélées sans choix à faire (Baited Hook sans unité prenable, Apprentice Smith, révélation de
// l'adversaire…) : montrées jusqu'à « OK » ou jusqu'au prochain coup (2026-11-06).
let SEENX = null;
function seenHTML() {
  return V.seen.map(s => `<span class="ft">${esc(s.t)}</span><div class="mull seen${s.cards.length > 2 ? " pk" : ""}">${s.cards.map(n => `<div class="seenc">${card(n, { raw: true, cost: true, ex: exVue(n) })}</div>`).join("")}</div>`).join("")
    + `<div class="prow"><button class="go" id="bSeenOk">OK</button></div>`;
}
// Main de l'adversaire révélée par MON effet (Scuttle Crab, Sabotage, Ashe… 424) : la partie attend « Continuer » (2027-01-02).
// Le moteur la recache au coup suivant, et Sehuy jouait 0,2 s après. L'attente est dans pump (voirMain) : rien n'est envoyé au
// moteur ni enregistré. Ma main révélée par l'adversaire (p[MEP].rv) n'arrête rien.
let MAINOUV = -1;     // GEN de la partie qui attend « Continuer », sinon -1
let MAINOUVT = 0;     // ouverture de la bulle : un double appui sur « Passer » ne la ferme pas
let MAINVUE = [];     // cartes de la main révélée déjà vues : la même révélation ne s'arrête qu'une fois
const CHOIX_MAIN = new Set(["sabotage", "decree_strength", "skewer_pick", "investigator_pick", "mindsplitter_pick", "ashe_pick"]);   // la question porte sur cette main : elle attend déjà
const mainOuverte = () => MAINOUV === GEN;
const mainRev = v => v.st.p[OPP()].rv ? v.st.p[OPP()].hand.map(c => c[1]).filter(n => n !== "?") : [];
function mainAVoir(v) {
  const h = mainRev(v), vues = MAINVUE.slice();
  if (!h.length || (v.ask && CHOIX_MAIN.has(v.ask.kind))) { MAINVUE = h; return false; }
  if (v.winner !== null && v.winner !== undefined) return false;
  return h.some(n => { const i = vues.indexOf(n); if (i >= 0) vues.splice(i, 1); return i < 0; });
}
function mainHTML() {
  const h = mainRev(V);
  return `<span class="ft">Ton effet révèle la main de ${esc(foe())} (${h.length}).</span><div class="mull seen${h.length > 2 ? " pk" : ""}">${h.map(n => `<div class="seenc">${card(n, { raw: true, cost: true, ex: "x" })}</div>`).join("")}</div>
    <div class="prow"><button class="go" id="bMainVue">Continuer</button></div>`;
}
function mainSuite() { if (mainOuverte() && Date.now() - MAINOUVT >= DBL) { SFX.play("click"); MAINOUV = -1; } }
// La partie est arrêtée (working) : pourquoi, pour les écrans qui refusent d'agir pendant ce temps.
const prisTxt = () => mainOuverte() ? "Regarde d'abord la main révélée, puis « Continuer »." : "Sehuy réfléchit encore : réessaie dans un instant.";
// Concéder (règles 650 et 651 : à tout moment, l'autre joueur gagne). Contre l'IA seulement ; le moteur n'est pas touché :
// la page enregistre la défaite (points réels, conceded). « Reprendre » remet la partie en cours.
let CONCEDED = null;   // vue et longueur du journal avant la concession
let CONCEDING = -1;    // GEN de la partie dont la concession attend la fin du coup en cours (lu par pump)
const canConcede = () => !!(V && REC && !REC.result && !DU && !RP && !bacOn() && !(TUTO && TUTO.meta === META) && (V.winner === null || V.winner === undefined));
function concedeAsk() {
  hideMenu();
  openModal(`<h3>Concéder la partie ?</h3><div class="small">Tu abandonnes et Sehuy gagne (règles 650 et 651). ${strict() ? "La manche compte comme une défaite. En tournoi, c'est définitif." : "La partie compte comme une défaite ; « ↶ Reprendre » peut encore annuler."}</div>
    <div class="prow"><button class="go" id="cNo">Continuer à jouer</button><button id="cYes">Concéder</button></div>`, true);
  $("cNo").onclick = () => closeModal();
  $("cYes").onclick = () => concede();
}
async function concede() {
  closeModal();
  const gen = GEN;
  if (working) { CONCEDING = gen; toast("Concession…"); }
  while (working) { await sleep(100); if (gen !== GEN) return; }   // l'IA finit son coup en cours
  CONCEDING = -1; toast("");
  if (!canConcede()) return;
  CONCEDED = { v: V, n: LOG.length };
  mode = null; sel = null; recapReset(); setHandOpen(false); setBaseOpen(null);
  REC.result = { winner: 1, pts: V.st.pts, turn: V.st.t, conceded: true }; recDuree(); REC.st = recStats();
  addLog([[0, "Tu concèdes la partie."]]);
  recLive(); recSave(true);
  show({ ...V, winner: 1, conceded: true, dec: null, ask: null, ai: null, aii: null, seen: [], log: [], recapped: true, undo: 1, busy: false, wait: null });
}
function unconcede() {
  if (!CONCEDED || !REC) return;
  const { v, n } = CONCEDED; CONCEDED = null;
  LOG = LOG.slice(0, n);
  REC.result = null;
  matchUndoFinish(); recLive(); recSave(true);
  $("gres").hidden = true; SFX.play("undo");
  fxRun.skip = true; addLog([]);
  show({ ...v, ai: null, log: [], recapped: true });
  toast("Concession annulée : la partie continue.");
  tableWake();   // concédée pendant le tour de l'IA : elle le reprend
}
// Écran de fin : revanche (mêmes réglages, nouvelle donne), revoir la partie, chercher ses erreurs (exercices).
function rematch() {
  if (!MATCH || working) return;
  if (!deckArg(MATCH.mk) || !deckArg(MATCH.ok)) return setupForm("Un deck de cette partie n'est pas connu : choisis-le ici.");   // partie d'avant REC.ok, ou deck supprimé
  start({ bf: MATCH.mode === "bo1" ? store.get("rbt-bf") || "" : "", first: store.get("rbt-first") || "", lvl: MATCH.lvl, seed: "", mk: MATCH.mk, ok: MATCH.ok, mode: MATCH.mode });
}
async function recGame() {
  const rec = REC; let ai = rec.ai;
  try { const r = await J(T.ai_script()); if (r && r.seed === rec.seed && Array.isArray(r.ai)) ai = r.ai; } catch (e) {}
  return { ...rec, ai, updated: new Date().toISOString(), turn: V.st.t, pts: V.st.pts };
}
const endMore = () => REC && REC.result && REC.moves ? `<button id="bAnalyse">Analyser la partie</button><button id="bReview">Revoir la partie</button>${REC.ex ? "" : `<button id="bMistakes">Trouver mes erreurs</button>`}` : "";
function fbarHTML() {
  if (V && V.winner !== null && V.winner !== undefined && !working) {
    if (DU) return duelEndHTML();
    const w = V.winner === 0;
    const head = (rival() ? `<img class="sehuy fin" src="${tete(rivalLvl(), humeur(V))}" width="64" height="64" alt="">` : "") + `<span class="ft big ${w ? "me" : "opp"}">${V.conceded ? "Partie concédée" : w ? "Victoire !" : V.winner === 1 ? "Défaite" : "Partie nulle"} ${V.st.pts[0]}-${V.st.pts[1]}</span>`;
    if (bo3() && MATCH.cur && MATCH.cur.done) {
      if (!MATCH.st.over) return head + `<span class="ft" id="fScore">Manche ${MATCH.cur.game} terminée · Match : ${scoreTxt(MATCH.st.wins)}</span>
        <div class="prow"><button class="go" id="bNextGame">Manche suivante</button>${MATCH.tour ? "" : `${endMore()}<button id="bAgain">Nouveau match</button>`}</div>`;
      const mw = MATCH.st.winner === 0;
      return head + `<span class="ft big ${mw ? "me" : "opp"}" id="fScore">${matchOverTxt()}</span>
        <div class="prow">${MATCH.tour ? `<button class="go" id="bTour">Voir le tournoi</button>${endMore()}` : `<button class="go" id="bRematch">Revanche</button>${endMore()}<button id="bAgain">Nouveau match</button>`}</div>`;
    }
    return head + `<div class="prow">${MATCH ? `<button class="go" id="bRematch">Revanche</button>` : ""}${endMore()}<button class="${MATCH ? "" : "go"}" id="bAgain">Nouvelle partie</button><button id="bSame">Rejouer la même donne</button></div>`;
  }
  if (mainOuverte() && V && !RP) return mainHTML();
  if (!mode && !working && V && V.seen && V.seen.length && SEENX !== JSON.stringify(V.seen)) return seenHTML();
  if (!mode || working) return "";
  if (mode.type === "ask") return askHTML();
  if (mode.type === "bf") return `<span class="ft"><b>${esc(cname(mode.src))}</b> · Choisis d'abord le battlefield.</span>
      <div class="prow col">${[...bfSet()].map(z => `<button class="go" data-bf="${esc(z)}">${esc(cap(locName(z)))}</button>`).join("")}<button id="fNo">Annuler</button></div>`;
  if (mode.type === "target" && mvMode()) {
    const ph = tPhase(), ok = exactT().length > 0;
    const steps = [["1", "Ennemi", mode.P.length ? cname(mode.P[0]) : mode.skip ? "aucun" : null, ph === "t1"],
      ["2", "Allié à déplacer", mode.M !== null ? cname(mode.M) : null, ph === "mover"],
      ["3", "Vers", mode.D !== null ? locName(mode.D) : null, ph === "dest"]];
    const help = { t1: "Touche l'ennemi qui prend les dégâts.", mover: "Touche l'allié à déplacer.", dest: "Touche la zone où il va.", done: "Tout est choisi." }[ph];
    const canSkip = ph === "t1" && !mode.P.length && mode.cands.some(o => !hasT(o));
    return `<span class="ft"><b>${esc(cname(mode.src))}</b> · ${help}</span>
      <div class="steps">${steps.map(([n, t, v, on]) => `<span class="step ${on ? "on" : ""} ${v !== null ? "ok" : ""}"><i>${n}</i>${t}${v !== null ? ` : <b>${esc(v)}</b>` : ""}</span>`).join("")}</div>
      ${pickStrip(targetItems())}
      <div class="prow"><button class="go" id="fOk" ${ok ? "" : "disabled"}>Valider</button>${canSkip ? `<button id="fSkip">Pas d'ennemi</button>` : ""}<button id="fNo">Annuler</button></div>`;
  }
  if (mode.type === "target" && tPhase() === "exh") {
    const ok = exactT().length > 0, x = mode.X === null ? null : mode.X === "" ? "Payer " + exhCost() : cname(mode.X);
    return `<span class="ft"><b>${esc(cname(mode.src))}</b> · ${x === null ? "Touche l'unité alliée à épuiser pour payer." : `Paiement : <b>${esc(x)}</b>`}</span>
      ${pickStrip(targetItems(), true)}
      <div class="prow"><button class="go" id="fOk" ${ok ? "" : "disabled"}>Valider</button><button id="fNo">Annuler</button></div>`;
  }
  if (mode.type === "target") {
    const max = Math.max(...mode.cands.map(o => o.t1.length)), ok = exactT().length > 0;
    return `<span class="ft">${mode.multi ? esc(mode.a.title) + " " : mode.ans ? `<b>${esc(mode.ans)}</b> · ` : ""}Cibles ${mode.P.length}/${max} : ${mode.P.length < max ? "touche une carte en surbrillance" : "valide"}${max > 1 && ordreCompte() ? ", dans l'ordre du texte de la carte" : ""}${mode.P.length ? " (retouche une cible pour l'enlever)" : ""}</span>
      ${pickStrip(targetItems(), !!mode.ans && !MOBILE.matches)}
      <div class="prow">${(mode.direct || MOBILE.matches) && max === 1 && tPhase() !== "exh" ? "" : `<button class="go" id="fOk" ${ok ? "" : "disabled"}>Valider la cible</button>`}${(mode.loose || []).map(o => `<button data-i="${o.i}">${esc(mode.multi ? "Aucune cible" : cap(o.label))}</button>`).join("")}${mode.multi ? (mode.P.length ? `<button id="fNo">Effacer</button>` : "") : `<button id="fNo">${mode.ans ? "Retour" : "Annuler"}</button>`}</div>`;
  }
  if (mode.type === "move") {
    const o = moveOpt(), d = mode.dest;
    const enemy = d !== null && d !== "base" && V.st.bfs[+d].u.some(u => u.c !== MEP);
    const txt = `${mode.units.length} unité${mode.units.length > 1 ? "s" : ""} → ${d === null ? "touche la destination" : locName(d)}`;
    if (MOBILE.matches) {
      const seul = mode.units.length === 1 && !moveOnly(mode.units[0]) ? mode.units[0] : null, plus = ajoutables().length;
      return `${enemy && o ? `<div id="pvMove">${pvHTML()}</div>` : ""}<span class="ft">${mode.units.length} unité${mode.units.length > 1 ? "s" : ""} → ${d === null ? "touche la destination" : esc(locName(d))}</span>
        <div class="prow">${seul !== null ? `<button id="fActs">Actions</button>` : ""}${plus ? `<button id="fAll">Toutes (${mode.units.length + plus})</button>` : ""}${d !== null ? `<button class="${enemy ? "fight" : "go"}" id="fOk" ${o ? "" : "disabled"}>${enemy ? "⚔ Combat" : "Lancer"}</button>` : ""}<button id="fNo" aria-label="Annuler">✕</button></div>`;
    }
    const why = d !== null && !o ? `<span class="ft flash">Ces unités ne peuvent pas partir ensemble vers cette zone.</span>` : "";
    return `<span class="ft">${esc(txt)}. Touche d'autres unités pour les ajouter.</span>${why}${enemy && o ? `<div id="pvMove">${pvHTML()}</div>` : ""}
      <div class="prow"><button class="${enemy ? "fight" : "go"}" id="fOk" ${o ? "" : "disabled"}>${enemy ? "⚔ Lancer le combat" : "Lancer le déplacement"}</button><button id="fRead">Lire la carte</button><button id="fNo">Annuler</button></div>`;
  }
  if (mode.type === "list" && mode.cands.some(o => o.show !== undefined)) return showHTML();
  if (mode.type === "list") {
    const nmx = (srcEl(sel) || {}).dataset;
    return `<span class="ft">${nmx && nmx.card ? `<b>${esc(nmx.card)}</b> : ` : ""}${mode.cands.every(o => o.dst && hasT(o)) && new Set(mode.cands.map(o => S(o.loc))).size > 1 ? "où va la cible ?" : mode.cands.every(o => o.bfc) && new Set(mode.cands.map(o => S(o.loc))).size > 1 ? "quel battlefield ?" : "comment le jouer ?"}</span><div class="prow col">${mode.cands.map(o => `<button class="go" data-i="${o.i}">${esc(variantLabel(o, mode.cands))}</button>`).join("")}<button id="fNo">Annuler</button></div>`;
  }
  return "";
}
$("fbar").addEventListener("click", e => {
  e.stopPropagation();
  const rd = e.target.closest("[data-rd]");
  if (rd) {   // Lire une carte du mulligan : ouvre son agrandi, le même bouton le referme
    const el = rd.parentNode.querySelector("[data-card]");
    if (!Z.hidden && Z.dataset.rd === rd.dataset.rd) { Z.hidden = true; return; }
    if (el) { showZoom(el); Z.dataset.rd = rd.dataset.rd; }
    return;
  }
  Z.hidden = true; delete Z.dataset.rd;
  const m = e.target.closest("[data-m]");
  if (m && mode && mode.type === "ask") {
    const i = +m.dataset.m;
    if (mode.mull.has(i)) mode.mull.delete(i); else if (mode.mull.size < 2) mode.mull.add(i);
    clicXY = e.clientX + "," + e.clientY;
    return decorate();
  }
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.pk && mode) {
    const [k, v] = [b.dataset.pk.slice(0, 1), b.dataset.pk.slice(2)];
    if (k === "a" && mode.type === "ask") { const i = +v; if (MOBILE.matches) return answer(i); mode.pick = mode.pick === i ? null : i; return decorate(); }
    if (k === "x" && mode.type === "target") { SFX.play(mode.X === v ? "untick" : "target"); mode.X = mode.X === v ? null : v; return decorate(); }
    if (mode.type === "target") return targetTap(k === "u" ? v : null, k === "z" ? v : null);
    return;
  }
  if (b.id === "fPli") { PLIE = PLIE === V ? null : V; return decorate(); }
  if (b.id === "fUndo") return $("bUndo").click();
  if (b.id === "bAgain") return setupForm();
  if (b.id === "bRematch") return rematch();
  if (b.id === "bTour") return tourOpen();
  if (b.id === "bAnalyse") return working ? null : recGame().then(g => rvPartie(g));
  if (b.id === "bReview") return working ? null : recGame().then(g => startReplay(g));
  if (b.id === "bMistakes") return working ? null : recGame().then(g => { showMenu("puz"); pzScan(g); });
  if (b.id === "fAll" && mode && mode.type === "move") return moveAll();
  if (b.id === "fActs" && mode && mode.type === "move") { sel = mode.units[0]; mode = null; return decorate(); }   // ses autres actions, à la place de la barre
  if (b.id === "fRead" && mode && mode.type === "move") { const el = srcEl(mode.units[mode.units.length - 1]); if (el) showZoom(el); return; }
  if (b.id === "bNextGame") return DU ? duelNextGame() : matchPrep();
  if (b.id === "bDuelMenu") return duelOut();
  if (b.id === "bSame") { setupForm().then(() => { if ($("sSeed")) $("sSeed").value = MATCH ? MATCH.st.seed : META.seed; }); return; }
  if (b.id === "bMainVue") return mainSuite();
  if (b.id === "bSeenOk") { SEENX = JSON.stringify(V.seen); return decorate(); }
  if (b.id === "bKeep") return answer([...mode.mull]);
  if (b.id === "bPlan") return planVsOpen();
  if (b.dataset.a) return answer(+b.dataset.a);
  if (b.dataset.pp !== undefined && mode && mode.type === "ask") return askPlay(b.dataset.pp);
  if (b.id === "fOk" && mode.type === "ask") return answer(mode.pick);
  if (b.id === "fNo") { if (mode && mode.multi) { mode.P = []; return decorate(); } if (mode && mode.ans) return unpick(); reset(); return decorate(); }
  if (b.id === "fSkip" && mode && mode.type === "target") { mode.skip = true; return decorate(); }
  if (b.dataset.bf !== undefined && mode && mode.type === "bf") return pickBf(b.dataset.bf);
  if (b.dataset.i) return pickI(+b.dataset.i);
  if (b.id === "fOk" && mode.type === "target") return run(exactT());
  if (b.id === "fOk" && mode.type === "move") { const o = moveOpt(); if (o) choose(o.i); }
});
