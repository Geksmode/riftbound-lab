// ---------- flèches : tes cibles (vert), sorts de la chaîne et dernier coup de LeBlanc (corail), déplacements préparés
function centre(el) {
  const r = el.getBoundingClientRect();
  if (el.classList.contains("behind")) return [(r.left + el.nextElementSibling.getBoundingClientRect().left) / 2, r.top + r.height / 2];   // équipement attaché : la bande visible
  return [r.left + r.width / 2, r.top + r.height / 2];
}
// Départ d'une flèche depuis une carte de la chaîne : la carte n'y montre que son haut (le reste est rogné par une marge
// négative), donc on part du bord gauche, au milieu de la partie VISIBLE (sinon la flèche sortait du vide sous le sort).
function chainStart(el) {
  const r = el.getBoundingClientRect(), mb = Math.min(0, parseFloat(getComputedStyle(el).marginBottom) || 0);
  return [r.left + 6, r.top + Math.max(8, (r.height + mb) / 2)];
}
function arrow(a, b, who, dashed) {
  const [x1, y1] = a, [x2, y2] = b, dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const ex = x2 - dx / L * 14, ey = y2 - dy / L * 14, bend = Math.min(80, L / 4);
  const cx = (x1 + ex) / 2 - dy / L * bend, cy = (y1 + ey) / 2 + dx / L * bend;
  const col = who === 0 ? "#72E2BC" : "#FF8F7E";   // couleurs joueur de la DA (da.css)
  return `<path d="M${x1},${y1} Q${cx},${cy} ${ex},${ey}" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round" ${dashed ? 'stroke-dasharray="7 6"' : ""} marker-end="url(#ah${who === 0 ? "A" : "L"})" opacity=".9"/>`;
}
function drawArrows(px, py) {
  let h = "";
  if (drag && drag.on && px !== undefined) {
    optsFor(drag.src).filter(hasT).forEach(o => o.t1.forEach(u => { const t = unitEl(u); if (t) h += arrow([px, py], centre(t), 0, true); }));
  } else if (mode && mode.type === "target") {
    const se = srcEl(mode.src);
    if (se) {
      const ph = tPhase();
      if (ph === "t1") targetable().forEach(u => { const t = unitEl(u); if (t) h += arrow(centre(se), centre(t), 0, true); });
      [...new Set(mode.P)].forEach(u => { const t = unitEl(u); if (t) h += arrow(centre(se), centre(t), 0, false); });
      const me = mode.M !== null ? unitEl(mode.M) : null;
      if (me) {
        h += arrow(centre(se), centre(me), 0, false);
        if (mode.D !== null) { const zt = zoneEl(mode.D); if (zt) h += arrow(centre(me), centre(zt), 0, false); }
        else destSet().forEach(z => { const zt = zoneEl(z); if (zt) h += arrow(centre(me), centre(zt), 0, true); });
      }
    }
  } else if (mode && mode.type === "ask" && /^pay_/.test(mode.a.kind || "")) {   // paiement : rien n'est visé, pas de flèche
  } else if (mode && mode.type === "ask") {
    const fromEl = (mode.a.src !== null && mode.a.src !== undefined && srcEl(mode.a.src)) || document.querySelector("#stack .sitem .card");
    const p0 = fromEl && (fromEl.closest("#stack") ? chainStart(fromEl) : centre(fromEl));
    if (fromEl) (mode.a.uids || []).forEach((u, i) => { if (u === null || String(u) === String(mode.a.src)) return; const t = srcEl(u); if (t) h += arrow(p0, centre(t), 0, i !== mode.pick); });
  } else if (mode && mode.type === "move" && mode.dest !== null) {
    const zt = zoneEl(mode.dest);
    if (zt) mode.units.forEach(u => { const x = unitEl(u); if (x) h += arrow(centre(x), centre(zt), 0, false); });
  } else if (sel !== null) {
    const se = srcEl(sel);
    if (se) { const us = new Set(); optsFor(sel).filter(hasT).forEach(o => o.t1.forEach(u => us.add(String(u)))); us.forEach(u => { const t = unitEl(u); if (t) h += arrow(centre(se), centre(t), 0, true); }); }
  }
  // chaîne : seulement les cibles d'UN élément, le haut de la chaîne (dernier ajouté) par défaut, ou celui que la souris
  // survole / que le doigt a touché (chainFocus) ; sinon toutes les flèches se croisaient (retour utilisateur 2026-10-09)
  const seen = new Set(), ch = V ? (V.st.chain || []) : [];
  if (ch.length) {
    const k = chainFocus !== null && chainFocus < ch.length ? chainFocus : ch.length - 1, c = ch[k];
    const it = document.querySelector(`#stack [data-ch="${k}"] .card`);
    document.querySelectorAll("#stack .sitem").forEach(x => x.classList.toggle("foc", +x.dataset.ch === k && ch.length > 1));
    if (it && it.getClientRects().length && c.tg) c.tg.forEach(u => { const t = unitEl(u); if (t) { h += arrow(chainStart(it), centre(t), vp(c.c), false); seen.add(vp(c.c) + ":" + u); } });
  }
  // dernier coup de l'IA : seulement quand la chaîne est vide (sinon chaque sort de la chaîne montre déjà ses cibles, et
  // ces flèches partaient du premier sort de l'IA même quand elles appartenaient à un autre)
  if (lastAI && V && !(V.st.chain || []).length) {
    const tg = [...(lastAI.t1 || []), ...(lastAI.t2 || [])];
    const fromEl = document.querySelector("#stack .sitem.c1 .card") || document.querySelector("#board .hand.top");
    if (fromEl) tg.forEach(u => { const t = unitEl(u); if (t && !seen.has("1:" + u)) h += arrow(centre(fromEl), centre(t), 1, false); });
  }
  $("arrowsG").innerHTML = duoOn() ? duoFleches() : h + rvArrows();   // revue de partie : ton coup et celui de l'IA (revue.js), ou l'écran partagé (duo.js)
}
let rafA = 0;
// survol d'un élément de la chaîne (souris) ou toucher (téléphone) : ses flèches remplacent celles du haut de la chaîne ;
// en quittant la chaîne à la souris, retour au haut. Le survol ne compte que pour une vraie souris : sur téléphone, le
// « mouseover » de compatibilité qui suit un toucher peut tomber sur la carte ouverte en grand et ramenait au haut
// (échec du robot en CI, selon le moment).
function setChainFocus(k) { if (k === chainFocus) return; chainFocus = k; drawArrows(); }
const chainItem = e => e.target.closest && e.target.closest("#stack [data-ch]");
document.addEventListener("pointerover", e => {
  if (e.pointerType !== "mouse" || (drag && drag.on)) return;
  const it = chainItem(e);
  setChainFocus(it ? +it.dataset.ch : null);
});
document.addEventListener("pointerdown", e => { const it = chainItem(e); if (it) setChainFocus(+it.dataset.ch); }, true);
document.addEventListener("click", e => { const it = chainItem(e); if (it) setChainFocus(+it.dataset.ch); }, true);
const redraw = () => { cancelAnimationFrame(rafA); rafA = requestAnimationFrame(() => { drawArrows(); placeFloat(); if (!$("pop").hidden) placePop(); if (!$("hpop").hidden) placeHint(); if (!$("fpop").hidden) placeHint($("fpop"), $("bFlag")); }); };
addEventListener("scroll", redraw, { passive: true }); addEventListener("resize", redraw);
$("stack").addEventListener("scroll", redraw, { passive: true });   // chaîne en liste qui défile : les flèches suivent ses cartes
document.addEventListener("keydown", e => {
  if (e.key === "Enter" && e.target.closest && e.target.closest("[data-trash]")) return openTrash(+e.target.dataset.trash);
  if (e.key === "Enter" && e.target.closest && e.target.closest("[data-ban]")) return openBanish(+e.target.dataset.ban);
  if (e.key === "Enter" && e.target.closest && e.target.closest("[data-deck]")) return openKnownTop();
  if (e.key === "Escape" && !$("modal").hidden && $("modal").dataset.closable) { e.preventDefault(); return closeModal(true); }
  if (e.key === "Escape") { $("hpop").hidden = true; $("fpop").hidden = true; Z.hidden = true; if (mode && mode.multi) { mode.P = []; return decorate(); } if (mode && mode.ans) return unpick(); if (mode && mode.type === "ask") { mode.pick = null; return decorate(); } if ((sel !== null || mode) && V) { reset(); decorate(); } }
  // Retour arrière = « ↶ Reprendre » (sauf dans un champ de saisie, une fenêtre, le menu ou le journal)
  if (e.key === "Backspace" && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const t = e.target;
    if (t && t.closest && t.closest("input, textarea, select, [contenteditable]")) return;
    if (!$("modal").hidden || !$("menu").hidden || $("drawer").classList.contains("open")) return;
    e.preventDefault();
    if (!$("bUndo").hidden && !$("bUndo").disabled) $("bUndo").click();
  } });


// Barre d'espace = gros bouton « Terminer le tour » / « Passer » (focus, réaction), seulement pendant une décision de partie ;
// pendant une question oui / non (« Utiliser cet effet ? »…), elle répond « Oui » : je veux faire l'effet.
// Laissée au navigateur dans un champ de saisie, et sur un élément atteint par Tab : Espace l'active déjà.
// Un bouton ou une carte qui a gardé le focus après un clic souris ne bloque pas le raccourci
// (pas de :focus-visible ici : Chrome le rend vrai dès qu'une touche est enfoncée).
// Indice de « oui » d'une question oui / non (options True / False du moteur, libellées « oui » / « non »), sinon -1.
const yesIdx = a => { const o = (a.options || []).map(x => String(x).toLowerCase());
  for (const [y, n] of [["oui", "non"], ["yes", "no"]]) if (o.length === 2 && o.includes(y) && o.includes(n)) return o.indexOf(y);
  return -1; };
let tabNav = false;
document.addEventListener("pointerdown", () => { tabNav = false; }, true);
document.addEventListener("keydown", e => {
  if (e.key === "Tab") { tabNav = true; return; }
  if (e.key !== " " || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = e.target;
  if (t && t.closest && t.closest("input, textarea, select, [contenteditable]")) return;
  if (tabNav && t && t !== document.body) return;
  if ($("modal").hidden && $("menu").hidden && $("bMainVue")) { e.preventDefault(); if (t && t.blur && t !== document.body) t.blur(); return mainSuite(); }
  if (!$("modal").hidden || !$("menu").hidden || RP || !V || V.busy || V.wait || working) return;
  if (V.winner !== null && V.winner !== undefined) return;
  const vu = $("bSeenOk"); if (vu) { e.preventDefault(); if (t && t.blur && t !== document.body) t.blur(); return vu.click(); }   // cartes révélées : les fermer d'abord
  if (V.ask) {
    const yes = yesIdx(V.ask); if (yes < 0) return;
    e.preventDefault();
    if (t && t.blur && t !== document.body) t.blur();
    return answer(yes);
  }
  if (!V.dec) return;
  const M = $("bMain");
  if (M.disabled || !M.onclick) return;
  e.preventDefault();
  if (t && t.blur && t !== document.body) t.blur();   // sinon le bouton cliqué avant s'active aussi au relâchement
  M.click();
});

