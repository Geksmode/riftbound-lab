// ------------------------------------------------------------ testeur de main (éditeur de deck → « Tester la main », 2026-11-24)
// Affichage seulement, sans le moteur. Main de 4 (règle 116) ; mulligan : jusqu'à 2 cartes mises de côté, autant de
// cartes piochées, puis les cartes mises de côté recyclées sous le deck (117.1 à 117.3, 416.1). À chaque tour : 2 runes
// (430.4.a), 3 au premier tour du joueur qui joue en second (485.7), puis 1 carte (315.4.b) ; le premier joueur pioche
// aussi à son premier tour (485.7 ne retire cette pioche qu'aux modes à plus de deux joueurs). Le Chosen Champion ne se
// pioche pas : le deck est DK.main. Probabilités : tirage sans remise (loi hypergéométrique), calcul exact.
let HT = null;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function htDeal(first) {
  const deck = [], runes = [];
  for (const [n, q] of Object.entries(DK.main)) for (let i = 0; i < q; i++) deck.push(n);
  for (const [d, q] of Object.entries(DK.runes || {})) for (let i = 0; i < q; i++) runes.push(d);
  shuffle(deck);
  HT = { first, deck, hand: deck.splice(0, 4).map(n => ({ n })), out: new Set(), phase: "mull", mull: 0, turn: 0, rdeck: shuffle(runes), runes: [], played: 0, sel: HT ? HT.sel : new Set() };
}
function htMull() {
  const aside = [...HT.out].sort((a, b) => b - a).map(i => HT.hand.splice(i, 1)[0]);
  for (let i = 0; i < aside.length && HT.deck.length; i++) HT.hand.push({ n: HT.deck.shift(), nw: 1 });
  HT.deck.push(...aside.map(c => c.n));
  HT.mull = aside.length; HT.out = new Set(); HT.phase = "play";
}
function htNext() {
  HT.turn++; HT.hand.forEach(c => delete c.nw);
  HT.runes.push(...HT.rdeck.splice(0, HT.turn === 1 && !HT.first ? 3 : 2));
  if (HT.deck.length) HT.hand.push({ n: HT.deck.shift(), nw: 1 });
}
// au moins un exemplaire parmi k, en voyant s cartes d'un deck de N
function htProb(k, s, N) { if (k <= 0 || N <= 0) return 0; s = Math.min(s, N); let q = 1; for (let i = 0; i < s; i++) q *= Math.max(0, N - k - i) / (N - i); return 1 - q; }
const HT_SEEN = [4, 6, 8, 10];   // main de départ ; mulligan de 2 ; ton tour 2 et ton tour 4 (mulligan de 2 compris)
function htOpen() { HT = null; htDeal(true); htRender(); }
function htRender() {
  const N = cnt(DK.main), C = n => CAT.by[n] || {};
  if (N < 4) { openModal(`<h3>Tester la main</h3><div class="small" id="htNone">Il faut au moins 4 cartes dans le deck principal pour tirer une main.</div>`); return; }
  const h = HT, mb = $("mbox"), st = mb.querySelector("#htBox") ? mb.scrollTop : 0;
  const card = (c, i) => { const o = h.out.has(i); return `<button class="htc${o ? " out" : ""}${c.nw ? " new" : ""}" data-ht="card" data-i="${i}" data-n="${esc(c.n)}" title="${esc(c.n)}" aria-label="${esc(c.n)}"${h.phase === "mull" ? ` aria-pressed="${o}"` : ""}><span class="dkimg" style="${art(c.n)}"></span>${o ? `<em>renvoyée</em>` : c.nw ? `<em>piochée</em>` : ""}</button>`; };
  const rc = {}; for (const d of h.runes) rc[d] = (rc[d] || 0) + 1;
  const runes = Object.entries(rc).map(([d, q]) => `<i class="rune" style="background:var(--${DOMC[d] || "ink-2"})">${GLYPH[d] || "★"}</i>${q}`).join("  ");
  const head = h.phase === "mull"
    ? `<div class="small" id="htMsg">Ta main de départ. Touche jusqu'à 2 cartes à renvoyer, puis valide ; elles reviennent sous le deck.</div>
       <div class="htrow"><button class="go" data-ht="keep" id="htKeep">${h.out.size ? `Renvoyer ${h.out.size} carte${h.out.size > 1 ? "s" : ""}` : "Garder la main"}</button><button data-ht="deal" id="htDeal">Nouvelle main</button></div>`
    : `<div class="small" id="htMsg">${h.turn ? `<span>Ton tour ${h.turn}</span>` : `<span>Avant ton premier tour</span>`}<span> · ${h.hand.length} carte${h.hand.length > 1 ? "s" : ""} en main</span>${h.mull ? `<span> · mulligan de ${h.mull}</span>` : ""}${h.played ? `<span> · ${h.played} jouée${h.played > 1 ? "s" : ""}</span>` : ""}${h.turn ? `<span class="htrunes" id="htRunes" data-n="${h.runes.length}"> · ${h.runes.length} runes : ${runes}</span>` : ""}</div>
       <div class="htrow"><button class="go" data-ht="next" id="htNext"${h.deck.length || h.rdeck.length ? "" : " disabled"}>${h.turn ? "Tour suivant" : "Jouer le tour 1"}</button><button data-ht="deal" id="htDeal">Nouvelle main</button></div>
       <div class="small">Chaque tour : 2 runes puis 1 carte (3 runes à ton premier tour si tu joues en second). Touche une carte pour la sortir de la main comme si tu la jouais ; les coûts ne sont pas vérifiés.</div>`;
  const names = Object.keys(DK.main).sort((a, b) => ((+C(a).e || 0) - (+C(b).e || 0)) || a.localeCompare(b));
  const pct = x => (x * 100).toFixed(x > .9995 ? 0 : 1).replace(".", ",") + "\u00a0%";
  const cells = k => HT_SEEN.map(s => `<td>${pct(htProb(k, s, N))}</td>`).join("");
  const ksel = names.filter(n => h.sel.has(n)).reduce((a, n) => a + DK.main[n], 0);
  const table = `<div class="dkh">Chance d'avoir la carte</div>
    <table class="sttab httab" id="htTab"><thead><tr><th></th><th>Ex.</th><th>Main de départ</th><th>Avec mulligan de 2</th><th>À ton tour 2</th><th>À ton tour 4</th></tr></thead><tbody>
    ${ksel ? `<tr class="grp" id="htGrp" data-k="${ksel}"><td>Au moins une des cartes cochées</td><td>${ksel}</td>${cells(ksel)}</tr>` : ""}
    ${names.map(n => `<tr data-ht="sel" data-n="${esc(n)}" data-k="${DK.main[n]}" class="${h.sel.has(n) ? "on" : ""}" aria-selected="${h.sel.has(n)}"><td>${h.sel.has(n) ? "☑" : "☐"} ${esc(n)}</td><td>${DK.main[n]}</td>${cells(DK.main[n])}</tr>`).join("")}</tbody></table>
    <div class="small">Calcul exact sur les ${N} cartes du deck (le champion choisi n'est pas dans le deck : il commence dans sa zone). « Avec mulligan de 2 » : tu renvoies 2 cartes quand tu n'as pas la carte cherchée, soit 6 cartes vues. « À ton tour 2 » et « À ton tour 4 » comptent ce mulligan et une carte piochée par tour (8 et 10 cartes vues), sans les effets de pioche. Touche une ligne pour la cocher : la première ligne donne la chance d'avoir au moins une des cartes cochées.</div>`;
  openModal(`<h3>Tester la main</h3><div id="htBox" style="display:flex;flex-direction:column;gap:10px">
    <div class="htrow" role="group" aria-label="Ordre de jeu"><button data-ht="first" aria-pressed="${h.first}">Je commence</button><button data-ht="second" aria-pressed="${!h.first}">Je joue en second</button></div>
    ${head}<div class="hthand" id="htHand">${h.hand.map(card).join("")}</div>${table}</div>`);
  mb.classList.add("wide"); mb.scrollTop = st;
}
document.addEventListener("click", e => {
  const t = e.target.closest("#mbox [data-ht]"); if (!t || !HT || t.disabled) return;
  const a = t.dataset.ht;
  if (a === "first" || a === "second") htDeal(a === "first");
  else if (a === "deal") htDeal(HT.first);
  else if (a === "keep") htMull();
  else if (a === "next") htNext();
  else if (a === "sel") { const n = t.dataset.n; if (HT.sel.has(n)) HT.sel.delete(n); else HT.sel.add(n); }
  else if (a === "card") { const i = +t.dataset.i;
    if (HT.phase === "mull") { if (HT.out.has(i)) HT.out.delete(i); else if (HT.out.size < 2) HT.out.add(i); else return toast("Deux cartes au plus au mulligan."); }
    else { HT.hand.splice(i, 1); HT.played++; } }
  SFX.play("click");
  htRender();
});

