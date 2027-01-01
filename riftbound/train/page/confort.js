// ------------------------------------------------------------ confort (2026-11-24, d'après Rift Atlas et TCG Arena)
// Recherche rapide d'une carte (Ctrl+K ou bouton ⌕, comme Rift Atlas), fiche d'une carte en grand (clic droit, comme les
// menus de TCG Arena), raccourcis clavier (J, C, Entrée, 1 à 9, ?). Affichage seulement : le moteur n'est pas touché.
// Les chiffres se lisent par position de touche (e.code) : sur un clavier AZERTY, la rangée du haut donne « & é " » sans Maj.
const typing = t => !!(t && t.closest && t.closest("input, textarea, select, [contenteditable]"));
// Boutons qu'un chiffre active : le menu d'une carte s'il est ouvert, sinon les réponses en texte de la bulle.
function numBtns() {
  const P = $("pop"), F = $("fbar");
  if (!P.hidden) return [...P.querySelectorAll("button")];
  return F.hidden ? [] : [...F.querySelectorAll(".prow button[data-a], .prow button[data-i]")];
}
function kbTag() { numBtns().slice(0, 9).forEach((b, i) => { b.dataset.kb = i + 1; }); }
// Fiche d'une carte : catalogue de l'éditeur s'il est chargé (toutes les cartes), sinon les cartes de la partie.
function cardInfo(n) {
  const a = CAT && CAT.by[n], b = CARDS[n];
  if (a) return { s: a.s, t: a.t, d: a.d || [], e: a.e, p: a.p, mi: a.mi, tx: a.tx, todo: !a.m, ban: a.ban };
  if (b) return { s: b.s, t: b.t, d: b.d || [], e: b.e === undefined ? "" : b.e, p: b.p, mi: b.m == null ? "" : b.m, tx: b.tx };
  return null;
}
function sheetHTML(n, ex) {
  if (ex && ex[0] === "=") ex = undefined;
  const a = artEx(n, ex);
  const c = cardInfo(n) || { d: [] };
  const has = v => v !== "" && v !== undefined && v !== null;
  const typ = [c.s, c.t].filter(Boolean).join(" ") + (c.d.length ? " · " + c.d.join("/") : "");
  const cost = c.t === "Battlefield" || c.t === "Legend" || !has(c.e) ? "" : ` · coût ${c.e}${+c.p ? " + " + c.p + " power" : ""}${has(c.mi) ? " · might " + c.mi : ""}`;
  const ks = glossFor(c.tx);
  return `<div class="csheet" data-sheet="${esc(n)}"${exAttr(ex)}><div class="csimg">${agrandi(n, a)}</div>
    <div><h3>${esc(n)}</h3><div class="small">${esc(typ)}${esc(cost)}</div>${c.todo ? `<div class="small">Pas encore modélisée : bloquée dans l'éditeur de deck.</div>` : ""}${c.ban ? `<div class="small">Bannie en Standard.</div>` : ""}
    <div class="zt">${esc((c.tx || "").replace(/:rb_(\w+):/g, "[$1]"))}</div>${ks.length ? `<div class="zkw">${ks.map(glossRow).join("")}</div>` : ""}</div>${artsHTML(n, ex)}</div>`;
}
function openCard(n, ex) { if (!n || !$("modal").hidden) return false; Z.hidden = true; openModal(sheetHTML(n, ex)); return true; }
let FD = { res: [], i: 0 };
// Recherche tolérante (éditeur, Ctrl+K, import) : sans accents, apostrophes, virgules ni tirets (« kaisa » = « Kai'Sa »).
const sNorm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/['’‘`´]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// Rang d'une carte pour une recherche (chaque mot doit s'y trouver) : 0 nom exact, 1 début du nom, 2 dans le nom, 3 tags
// et mots-clés, 4 type et texte ; 9 = ne correspond pas.
function sRank(c, q) {
  const h = c._h || (c._h = (() => { const n = sNorm(c.n), k = sNorm((c.k || "") + " " + (c.tg || []).join(" ")); return { n, c: n.replace(/ /g, ""), k, all: [n, n.replace(/ /g, ""), k, sNorm([c.s, c.t, c.tx].join(" "))].join(" ") }; })());
  const w = q.split(" "), j = w.join(""), inName = x => w.every(m => x.includes(m));
  if (h.n === q || h.c === j) return 0;
  if (h.n.startsWith(q) || h.c.startsWith(j)) return 1;
  if (inName(h.n)) return 2;
  if (w.every(m => h.n.includes(m) || h.k.includes(m))) return 3;
  return w.every(m => h.all.includes(m)) ? 4 : 9;
}
function findCards(q) {
  q = sNorm(q); if (!q || !CAT) return [];
  return CAT.cards.map(c => [sRank(c, q), c]).filter(x => x[0] < 9).sort((a, b) => (a[0] - b[0]) || a[1].n.localeCompare(b[1].n)).slice(0, 8).map(x => x[1]);
}
function findRender() {
  const R = $("fdRes"); if (!R) return;
  const q = $("fdQ").value;
  R.innerHTML = FD.res.length ? FD.res.map((c, i) => `<button class="${i === FD.i ? "on" : ""}" data-fd="${i}">${thumb(c.n)}<span class="nm">${esc(c.n)}</span><span class="ty">${esc([c.s, c.t].filter(Boolean).join(" "))}</span></button>`).join("")
    : `<div class="small">${q.trim() ? "Aucune carte ne correspond." : "Tape le début d'un nom, un mot-clé ou un mot du texte. Flèches haut / bas puis Entrée pour choisir."}</div>`;
}
function findShow(i) { const c = FD.res[i]; if (!c) return; FD.i = i; findRender(); $("fdCard").innerHTML = sheetHTML(c.n); }
async function openFind() {
  if (!$("modal").hidden || !T) return;
  openModal(`<h3>Chercher une carte</h3><input id="fdQ" class="fdq" type="search" placeholder="Nom, mot-clé ou texte de la carte" autocomplete="off" aria-label="Chercher une carte"><div class="fdres" id="fdRes"><div class="small">Chargement des cartes…</div></div><div id="fdCard"></div>`);
  $("mbox").classList.add("wide");
  FD = { res: [], i: 0 };
  const q = $("fdQ"); q.focus();
  q.oninput = () => { FD.res = findCards(q.value); FD.i = 0; findRender(); $("fdCard").innerHTML = FD.res.length === 1 ? sheetHTML(FD.res[0].n) : ""; };
  q.onkeydown = e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (FD.res.length) { FD.i = (FD.i + (e.key === "ArrowDown" ? 1 : FD.res.length - 1)) % FD.res.length; findRender(); } }
    else if (e.key === "Enter") { e.preventDefault(); findShow(FD.i); }
  };
  $("fdRes").onclick = e => { const b = e.target.closest("[data-fd]"); if (b) findShow(+b.dataset.fd); };
  try { await loadCatalog(); } catch (e) {}
  if ($("fdQ") === q) { FD.res = findCards(q.value); findRender(); }
}
function openKeys() {
  if (!$("modal").hidden) return;
  const k = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
  openModal(`<h3>Raccourcis clavier</h3><dl class="keys">
    ${k("<kbd>Espace</kbd>", "Fermer les cartes révélées ; sinon terminer le tour ou passer. Répond « Oui » à une question oui / non.")}
    ${k("<kbd>Entrée</kbd>", "Valider la cible, le déplacement ou le combat préparé, « OK », la main de départ (les cartes touchées sont remises) et le bouton principal de l'écran de fin.")}
    ${k("<kbd>1</kbd> à <kbd>9</kbd>", "Choisir l'action ou la réponse qui porte ce numéro (menu d'une carte, bulle de question).")}
    ${k("<kbd>Retour arrière</kbd>", "Reprendre ton dernier coup.")}
    ${k("<kbd>Échap</kbd>", "Lâcher la carte choisie, fermer une fenêtre.")}
    ${k("<kbd>C</kbd>", "Demander un conseil.")}
    ${k("<kbd>J</kbd>", "Ouvrir ou fermer le journal.")}
    ${k("<kbd>Ctrl</kbd> + <kbd>K</kbd>", "Chercher une carte, depuis n'importe où.")}
    ${k("Clic droit", "Lire une carte en grand.")}
    ${k("<kbd>?</kbd>", "Afficher cette liste.")}</dl>`);
}
$("bFind").onclick = () => openFind();
let lastPT = "mouse";
document.addEventListener("pointerdown", e => { lastPT = e.pointerType || "mouse"; }, true);
// Clic droit sur une carte : sa fiche en grand. Pas au doigt (un appui long sert déjà à glisser la carte).
document.addEventListener("contextmenu", e => {
  if ((e.pointerType || lastPT) !== "mouse" || (drag && drag.on)) return;
  const el = e.target.closest && e.target.closest("[data-card]"); if (!el || !el.dataset.card) return;
  e.preventDefault();
  if (!openCard(el.dataset.card, el.dataset.ex)) showZoom(el);   // une fenêtre est déjà ouverte : l'agrandi habituel
});
document.addEventListener("keydown", e => {
  if (e.repeat || e.altKey) return;
  const t = e.target;
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); openFind(); return; }
  if (e.ctrlKey || e.metaKey || typing(t) || !$("modal").hidden) return;
  if (e.key === "?") { e.preventDefault(); return openKeys(); }
  if (!$("menu").hidden || !$("deckView").hidden) return;
  const k = e.key.toLowerCase();
  if (k === "j") return journal(!$("drawer").classList.contains("open"));
  if (e.key === "Enter" && $("bMainVue") && !(tabNav && t && t !== document.body)) { e.preventDefault(); if (t && t.blur && t !== document.body) t.blur(); return mainSuite(); }
  if (RP || !V || working) return;
  if (k === "c") { const b = $("bHint"); if (!b.hidden && !b.disabled) b.click(); return; }
  if (tabNav && t && t !== document.body) return;   // élément atteint par Tab : Entrée l'active déjà
  let b = null;
  const fin = V.winner !== null && V.winner !== undefined && !DU && Date.now() - handT > DBL;
  if (e.key === "Enter") b = $("fbar").hidden ? null : $("fOk") || $("bSeenOk") || $("bKeep") || (fin ? $("fbar").querySelector(".prow .go") : null);
  else { const d = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (d && !e.shiftKey) b = numBtns()[+d[1] - 1] || null; }
  if (!b || b.disabled) return;
  e.preventDefault();
  if (t && t.blur && t !== document.body) t.blur();   // sinon le bouton cliqué avant s'active aussi
  b.click();
});

if (store.get("rbt-journal")) journal(true); else badge();
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("drawer").classList.contains("open") && $("modal").hidden) journal(false); });
boot().catch(err => { ENGERR = err.message || String(err); menuRender(MENUV); $("board").innerHTML = `<div class="loading">Le moteur n'a pas pu se charger : ${esc(err.message || err)}. Recharge la page.</div>`; });
