// ------------------------------------------------------------ client : navigation, page Cartes, S'entraîner, Réglages
// Coque commune à tous les écrans hors partie (2026-12-26). La navigation (#rail) vit à côté de #menu, de l'éditeur et de
// l'écran « Affronter Sehuy » : à gauche sur ordinateur et au téléphone couché, en bas au téléphone. Elle disparaît sur la
// table. Inliné par build.sh dans le script de src.html (marqueur CLIENT_JS), style dans client.css.
const RAIL = [["new", "Jouer", "Jouer", '<path d="M4 4l11.500 11.500M20 4 8.500 15.500M6.500 13.500l4 4M17.500 13.500l-4 4M7.500 16.500 4 20M16.500 16.500 20 20"/>'],
  ["train", "S'entraîner", "Entraîner", '<path d="M3 12.200 15.200 6.500l2 4.300L5 16.500zM15.200 6.500l3.300-1.500 2.500 5.300-3.800 1M10.300 14.200 7 21M11.500 13.600 15.500 21"/>'],
  ["mydecks", "Decks", "Decks", '<path d="M9 7.500h9.500V21H9zM6.500 18.500l-3-12L13 4l.5 1.500"/>'],
  ["cards", "Cartes", "Cartes", '<path d="M4 3.500h6.500v8H4zM13.500 3.500H20v8h-6.500zM4 14h6.500v7H4zM13.500 14H20v7h-6.500z"/>'],
  ["games", "Parties", "Parties", '<path d="M6 3h12M6 21h12M7.500 3c0 5 3.800 6.200 4.500 9 .7-2.800 4.500-4 4.500-9M7.500 21c0-5 3.800-6.200 4.500-9 .7 2.800 4.500 4 4.500 9"/>'],
  ["reglages", "Réglages", "Réglages", '<path d="M6 3v9M6 17v4M12 3v3M12 11v10M18 3v10M18 18v3"/><circle cx="6" cy="14.500" r="2.300"/><circle cx="12" cy="8.500" r="2.300"/><circle cx="18" cy="15.500" r="2.300"/>']];
const RAIL_AMI = '<circle cx="8.500" cy="8" r="3.300"/><path d="M2.800 20c.2-4.300 2.300-6.500 5.700-6.500s5.500 2.200 5.700 6.500M15.500 5.300a3 3 0 1 1 .6 5.700M17 13.800c2.600.4 4.100 2.500 4.200 6.200"/>';
// Écran → entrée allumée dans la navigation, et écran parent (bouton de retour, Échap, « Précédent » du navigateur).
const SECT = { train: "train", puz: "train", help: "train", mydecks: "mydecks", pick: "mydecks", cards: "cards", games: "games", bilan: "games", reglages: "reglages", save: "reglages", compte: "reglages", friend: "friend" };
const PARENT = { puz: ["train", "S'entraîner"], help: ["train", "S'entraîner"], bilan: ["games", "Parties"], save: ["reglages", "Réglages"], compte: ["reglages", "Réglages"] };
const parentOf = v => (PARENT[v] || ["main"])[0];
const modalPage = () => !$("modal").hidden && $("modal").dataset.page || "";
const ico = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
function railRender() {
  const R = $("rail"); if (!R) return;
  const cur = modalPage() || (!$("deckView").hidden ? "mydecks" : SECT[MENUV] || ""), dis = READY ? "" : " disabled", duel = DU && DU.st;
  const it = (id, long, short, p, cls = "") => `<button data-rail="${id}" class="${cls}"${cur === id ? ' aria-current="page"' : ""}${dis}>${ico(p)}<span class="rl">${long}</span><span class="rs">${short}</span></button>`;
  const br = R.querySelector.bind(R), draft = !!dkDraft();
  R.classList.toggle("mini", !$("deckView").hidden);
  R.innerHTML = `<button class="rhome" data-rail="main" aria-label="Accueil" title="Accueil"${cur === "" ? ' aria-current="page"' : ""}></button>` + RAIL.map(x => it(...x)).join("")
    + (duel ? it("duel", "Retour au duel", "Duel", RAIL_AMI, "rami hot") : it("friend", "Contre un ami", "Ami", RAIL_AMI, "rami"));
  if (draft) { const d = br("[data-rail=mydecks]"); d.classList.add("brou"); d.title = "Brouillon non enregistré."; }   // deck en cours de modification
}
$("rail").addEventListener("click", e => { const b = e.target.closest("[data-rail]"); if (b && !b.disabled) railGo(b.dataset.rail); });
async function railGo(m) {
  if (modalPage()) { if (m === modalPage()) return; closeModal(); prepLeave(); }
  if (!$("deckView").hidden) closeDecks();   // un deck modifié reste en brouillon (dkDraftSync)
  if (["new", "duel"].includes(m)) return menuGo(m);
  showMenu(m);
}
// « ⋯ » : les actions rares d'une ligne ou d'un écran. Se ferme au choix, au clic ailleurs et avec Échap ; s'ouvre vers le haut
// ou vers la droite quand la place manque.
const plus = (h, lab = "Autres actions") => `<details class="plus"><summary aria-label="${lab}" title="${lab}">⋯</summary><div class="pmenu">${h}</div></details>`;
const plusClose = sauf => { let n = 0; for (const d of document.querySelectorAll("details.plus[open]")) if (d !== sauf) { d.open = false; n++; } return n; };
document.addEventListener("click", e => { const d = e.target.closest("details.plus"); plusClose(e.target.closest(".pmenu button") ? null : d); });
window.addEventListener("keydown", e => { if (e.key === "Escape" && plusClose()) { e.preventDefault(); e.stopPropagation(); } }, true);
document.addEventListener("toggle", e => {
  const d = e.target; if (!d.classList || !d.classList.contains("plus") || !d.open) return;
  d.classList.remove("haut", "droite"); const r = d.querySelector(".pmenu").getBoundingClientRect(), bas = innerHeight - (parseFloat(getComputedStyle(document.body).getPropertyValue("--barre")) || 0);
  if (r.bottom > bas - 8 && d.getBoundingClientRect().top > r.height + 8) d.classList.add("haut");
  if (r.left < 8) d.classList.add("droite");
}, true);
const pageHead = (t, back = "", right = "") => `${back}<div class="ptete"><h2>${t}</h2>${right}</div>`;

// ---------- S'entraîner : une ligne par façon d'apprendre, cliquable en entier ; sur ordinateur, son illustration à droite
// Retirés du menu le 2026-12-28 (pas pour tout le monde) : « puz » (Exercices, ouvert depuis Mes parties) et « puzzles » (puzzles.html).
const TRAIN = [["learn", "Tutoriel", "Une partie guidée en 6 défis, pour qui débute.", "The Grand Plaza"],
  ["bac", "Bac à sable", "Pose la position que tu veux et joue-la, seul ou contre Sehuy.", "Windswept Hillock"],
  ["plans", "Plans de jeu", "Fiches par matchup et par légende, avec leur date et leur source.", "Forgotten Library"],
  ["help", "Aide", "Les règles de la table, les raccourcis et les boutons.", "The Academy"]];
function trainHTML(dis) {
  return `<div class="menuin msub trainp">${pageHead("S'entraîner")}<div class="tlist">${TRAIN.map(([id, t, d, bf], i) =>
    `<button class="tligne mitem${i ? "" : " vu"}" data-m="${id}" data-bf="${bf}"${dis}><span class="t">${t}</span><span class="small">${d}</span></button>`).join("")}</div>
    <div class="tvue" id="tVue" aria-hidden="true" style="background-image:url('${decor(TRAIN[0][3], 1)}')"></div></div>`;
}
for (const ev of ["pointerover", "focusin"]) $("menu").addEventListener(ev, e => {
  const b = e.target.closest(".tligne"), v = $("tVue"); if (!b || !v || b.classList.contains("vu")) return;
  for (const x of b.parentElement.children) x.classList.toggle("vu", x === b);
  v.style.backgroundImage = `url('${decor(b.dataset.bf, 1)}')`; if (!sobre()) v.animate([{ opacity: .35 }, { opacity: 1 }], 220);
});
// Entrée d'un écran : le contenu arrive en 180 ms, seulement quand l'écran change (pas à chaque redessin)
const sobre = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
let VUPREC = null;
function entree(el, vue) {
  if (vue === VUPREC) return; const premier = VUPREC === null; VUPREC = vue;
  if (el && !premier && !sobre()) el.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }], { duration: 180, easing: "cubic-bezier(.2,.8,.2,1)" });
}

// ---------- Réglages : les mêmes que le menu « ♪ » de la table (setParts, src.html), plus la langue et les données
function reglagesHTML(dis) {
  const en = I18N.lang === "en", row = (t, d, b) => `<div class="mcard row"><div class="grow"><div class="t">${t}</div>${d ? `<div class="small">${d}</div>` : ""}</div><div class="acts">${b}</div></div>`;
  return `<div class="menuin msub regl">${pageHead("Réglages")}
    <div class="regcols">${setParts().map(([t, h]) => `<section class="mcard"><h3>${t}</h3>${h}</section>`).join("")}</div>
    <div class="regbas">${row("Langue", "", `<button class="mlang" data-lang="${en ? "fr" : "en"}" lang="${en ? "fr" : "en"}">${en ? "Français" : "English"}</button>`)}
    ${cptRow() ? row(cptRow()[0], cptRow()[1], `<button class="mitem" data-m="compte"${dis}>${cptRow()[2]}</button>`) : ""}
    ${row("Sauvegarde", "Tout garder dans un fichier, ou le restaurer.", `<button class="mitem" data-m="save"${dis}>Ouvrir</button>`)}
    ${row("Raccourcis clavier", "", `<button data-m="keys">Voir la liste</button>`)}
    ${row("Ce que vérifie le moteur", "Les cartes modélisées et les tests, chiffres à l'appui.", `<button class="mitem" data-m="preuve"${dis}>Ouvrir</button>`)}
    ${row("Version", [BUILD.version, BUILD.commit].filter(Boolean).join(" · "), "")}</div></div>`;
}

// ---------- Cartes : tout le catalogue, posé sur une feuille inclinée ; la carte choisie en grand à droite
// Filtres gardés tant que la page est ouverte. Au téléphone, pas de colonne : toucher une carte ouvre sa fiche.
const CF = { q: "", dom: [], type: "", set: "", cost: "", sort: "", only: false, sel: null, lim: 0, res: [] }, CF_PAS = 96;
const SETN = { OGN: "Origins", OGS: "Proving Grounds", SFD: "Spiritforged", UNL: "Unleashed", VEN: "Vendetta", RAD: "Radiance" };
const LARGE = matchMedia("(min-width: 1000px)");
function cardsHTML() {
  if (!CAT) return `<div class="menuin msub">${pageHead("Cartes")}<div class="mcard">Chargement des cartes…</div></div>`;
  const sel = (id, k, lab, opts) => `<select id="${id}" data-cf="${k}" aria-label="${lab}">${opts.map(([v, l]) => `<option value="${v}"${CF[k] === v ? " selected" : ""}>${l}</option>`).join("")}</select>`;
  const sets = Object.keys(SETN).filter(s => CAT.cards.some(c => c.set === s)).concat([...new Set(CAT.cards.map(c => c.set))].filter(s => !SETN[s]).sort());
  return `<div class="cpage"><div class="cbar" role="search">
      <label class="cq"><input id="cQ" type="search" autocomplete="off" placeholder="Nom ou texte" aria-label="Chercher une carte" value="${esc(CF.q)}"><span id="cN" aria-live="polite"></span></label>
      <div class="cdom" role="group" aria-label="Domaines">${RUNES.map(d => `<button data-cdom="${d}" aria-pressed="${CF.dom.includes(d)}" style="--c:var(--p-${DOMC[d]})">${d}</button>`).join("")}</div>
      <div class="csel">${sel("cType", "type", "Type", [["", "Type"], ["Legend", "Légendes"], ["Champion", "Champions"], ["Unit", "Unités"], ["Spell", "Sorts"], ["Gear", "Équipements"], ["Battlefield", "Battlefields"], ["Rune", "Runes"]])}
      ${sel("cCost", "cost", "Coût en énergie", [["", "Coût"], ...["0", "1", "2", "3", "4", "5", "6", "7"].map(v => [v, "Coût " + (v === "7" ? "7+" : v)])])}
      ${sel("cSet", "set", "Extension", [["", "Extension"], ...sets.map(s => [s, SETN[s] || s])])}
      ${sel("cSort", "sort", "Trier les cartes", [["", "Tri : type"], ["n", "Tri : nom"], ["e", "Tri : coût"], ["mi", "Tri : Might"], ["d", "Tri : domaine"]])}</div></div>
    <div class="ctable"><div class="cfeuille"><div class="cgrid" id="cGrid" tabindex="-1"></div></div></div>
    <aside class="cside" id="cSide" aria-label="Carte choisie"></aside></div>`;
}
function cardsWire() {
  if (!CAT) { if (READY) loadCatalog().then(() => { if (CAT && MENUV === "cards" && !$("menu").hidden) menuRender("cards"); }); return; }
  $("cQ").oninput = e => { CF.q = e.target.value; cardsList(); };
  $("cGrid").onscroll = e => { const g = e.target; if (CF.lim < CF.res.length && g.scrollTop + g.clientHeight > g.scrollHeight - 900) cardsMore(); };
  $("menu").onscroll = () => { const m = $("menu"); if (MENUV === "cards" && !LARGE.matches && CF.lim < CF.res.length && m.scrollTop + m.clientHeight > m.scrollHeight - 900) cardsMore(); };
  cardsList(true);
}
// un battlefield est imprimé de côté : dans la feuille, son illustration et son nom
const cardCell = c => `<button class="ccard${c.t === "Battlefield" ? " lieu" : ""}${c.ban ? " ban" : ""}${c.n === CF.sel ? " on" : ""}" data-cc="${esc(c.n)}" aria-label="${esc(c.n)}" tabindex="${c.n === CF.sel ? 0 : -1}"><span style="${c.t === "Battlefield" ? `background-image:url('${decor(c.n)}')` : art(c.n)}"></span>${c.t === "Battlefield" ? `<b>${esc(c.n)}</b>` : ""}${c.ban ? `<i>bannie</i>` : ""}</button>`;
function cardsList(keep) {
  CF.res = catFilter(CF, CF.sort); CF.lim = 0;
  const i = CF.res.findIndex(c => c.n === CF.sel);
  if (i < 0) CF.sel = CF.res.length ? CF.res[0].n : null;
  $("cN").textContent = CF.res.length + (CF.res.length > 1 ? " cartes" : " carte");
  const G = $("cGrid"); G.innerHTML = CF.res.length ? "" : `<div class="cnone"><span>Aucune carte ne correspond.</span> <button data-cfx="1">Effacer les filtres</button></div>`;
  G.scrollTop = 0; do cardsMore(); while (keep && CF.lim <= i);
  cardsSide(); if (keep && i > 0) cardsShow();
}
function cardsMore() { const n = CF.res.slice(CF.lim, CF.lim + CF_PAS); CF.lim += n.length || CF_PAS; if (n.length) $("cGrid").insertAdjacentHTML("beforeend", n.map(cardCell).join("")); }
const cardEl = n => [...$("cGrid").children].find(x => x.dataset.cc === n);
function cardsShow() {   // la carte choisie reste visible dans la feuille (elle seule défile, pas la page)
  const g = $("cGrid"), el = CF.sel && cardEl(CF.sel); if (!el || !LARGE.matches) return;
  const t = el.offsetTop - 14, b = el.offsetTop + el.offsetHeight + 14;
  if (t < g.scrollTop) g.scrollTop = t; else if (b > g.scrollTop + g.clientHeight) g.scrollTop = b - g.clientHeight;
}
function cardsPick(i, focus) {
  const c = CF.res[i]; if (!c) return;
  while (CF.lim <= i) cardsMore();
  const old = CF.sel && cardEl(CF.sel); if (old) { old.classList.remove("on"); old.tabIndex = -1; }
  CF.sel = c.n; const el = cardEl(c.n); el.classList.add("on"); el.tabIndex = 0; if (focus) el.focus({ preventScroll: true });
  cardsShow(); cardsSide();
}
// Texte d'une carte : une capacité par ligne, mots-clés en étiquettes, rappels de règle entre parenthèses en retrait.
function cardText(tx) {
  return esc(tx || "").replace(/([.!]\)?|\)) (?=\[[A-Z])/g, "$1\n").replace(/([.!]\)) (?=[A-Z])/g, "$1\n").split("\n").map(l =>
    `<p>${l.replace(/\[&gt;&gt;\]|\[&gt;\]/g, "›").replace(/\[([A-Z][^\]]*)\]/g, `<b class="kwd">$1</b>`).replace(/\([^()]*\)/g, m => `<i>${m}</i>`)}</p>`).join("");
}
function cardsSide() {
  const S = $("cSide"), c = CF.sel && CAT.by[CF.sel]; if (!S || !LARGE.matches) return;
  if (!c) { S.innerHTML = ""; return; }
  const has = v => v !== "" && v !== undefined && v !== null, i = CF.res.findIndex(x => x.n === c.n), bf = c.t === "Battlefield", ks = glossFor(c.tx);
  const cost = bf || c.t === "Legend" || !has(c.e) ? "" : `<div class="small">coût ${esc(c.e)}${+c.p ? " + " + esc(c.p) + " power" : ""}${has(c.mi) ? " · might " + esc(c.mi) : ""}</div>`;
  S.innerHTML = `<div class="cbig${bf ? " large" : ""}" style="${bf ? `background-image:url('${decor(c.n)}')` : artHD(c.n)}" role="img" aria-label="${esc(c.n)}"></div>
    <div class="ctxt"><h2>${esc(c.n)}</h2><div class="cty">${(c.d || []).filter(d => DOMC[d]).map(d => `<i style="--c:var(--p-${DOMC[d]})"></i>`).join("")}<span>${esc([c.s, c.t].filter(Boolean).join(" ") + (c.d && c.d.length ? " · " + c.d.join("/") : ""))}</span> <span>${esc(SETN[c.set] || c.set)}</span></div>${cost}
      ${c.ban ? `<div class="cban">Bannie en Standard.</div>` : ""}${c.m ? "" : `<div class="cban">Pas encore modélisée : bloquée dans l'éditeur de deck.</div>`}
      <div class="crule">${cardText(c.tx)}</div>${artsHTML(c.n)}${ks.length ? `<div class="zkw">${ks.map(glossRow).join("")}</div>` : ""}</div>
    <div class="cnav"><button data-cnav="-1" aria-label="Carte précédente"${i > 0 ? "" : " disabled"}>←</button><span>${i + 1} sur ${CF.res.length}</span><button data-cnav="1" aria-label="Carte suivante"${i < CF.res.length - 1 ? "" : " disabled"}>→</button></div>`;
}
// art changé (artChoisir) : la case de la feuille et le panneau de droite, sans perdre la place dans la liste
function cardsArt(n) { const el = $("cGrid") && cardEl(n), c = CAT.by[n]; if (el && c) { const s = document.createElement("div"); s.innerHTML = cardCell(c); el.replaceWith(s.firstChild); } const S = $("cSide"), t = S && S.querySelector(".ctxt"), y = t ? t.scrollTop : 0; cardsSide(); const u = S && S.querySelector(".ctxt"); if (u) u.scrollTop = y; }
const cardsIdx = () => CF.res.findIndex(c => c.n === CF.sel);
$("menu").addEventListener("click", e => {
  if (MENUV !== "cards") return;
  const t = e.target.closest("[data-cc],[data-cdom],[data-cnav],[data-cfx]"); if (!t) return;
  if (t.dataset.cc) { cardsPick(CF.res.findIndex(c => c.n === t.dataset.cc)); if (!LARGE.matches) openCard(t.dataset.cc); }
  else if (t.dataset.cnav) { const d = t.dataset.cnav; cardsPick(cardsIdx() + +d); const b = $("cSide").querySelector(`[data-cnav="${d}"]:not(:disabled)`); if (b) b.focus(); }
  else if (t.dataset.cfx) { Object.assign(CF, { q: "", dom: [], type: "", set: "", cost: "" }); menuRender("cards"); }
  else { const d = t.dataset.cdom; CF.dom = CF.dom.includes(d) ? CF.dom.filter(x => x !== d) : [...CF.dom, d]; t.setAttribute("aria-pressed", CF.dom.includes(d)); cardsList(); }
});
$("menu").addEventListener("change", e => { const k = e.target.dataset && e.target.dataset.cf; if (k) { CF[k] = e.target.value; cardsList(); } });
document.addEventListener("keydown", e => {
  if (MENUV !== "cards" || $("menu").hidden || !$("modal").hidden || !CAT || !LARGE.matches || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
  const g = $("cGrid"), col = g ? getComputedStyle(g).gridTemplateColumns.split(" ").length : 1, d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -col, ArrowDown: col }[e.key];
  if (!d || !g || e.target.tagName === "SELECT") return;
  e.preventDefault(); cardsPick(Math.max(0, Math.min(CF.res.length - 1, cardsIdx() + d)), true);
});
LARGE.addEventListener("change", () => { if (MENUV === "cards" && !$("menu").hidden) menuRender("cards"); });
