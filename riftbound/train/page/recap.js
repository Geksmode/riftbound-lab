// Récapitulatif « Depuis ton dernier coup » : ce que l'IA a fait depuis ta dernière décision, tel que la page l'a déjà montré
// (v.ai : une carte cachée reste secrète ; points et combats lus dans le journal). Aucune information de plus que le journal.
// Ordinateur : dans la colonne de la chaîne quand elle est vide. Téléphone : un bouton dans la barre du haut, à toucher.
let RECAP = [];
function recapReset() { RECAP = []; const p = $("recapPop"); if (p) p.hidden = true; recapRender(V); }
function recapAdd(x) {
  if (x.auto) { if (!RECAP.length || RECAP[RECAP.length - 1].k !== "auto") RECAP.push({ k: "auto", t: "Passé tout seul : rien d'autre à jouer." }); return; }
  if (RP || x.recapped) return;
  x.recapped = true;
  if (x.ai) RECAP.push({ k: "ai", t: foe() + " " + x.ai });
  for (const [, t] of x.log || []) if (LOG_PT.test(t) || LOG_CB.test(t)) RECAP.push({ k: "pt", t: dire(t) });
  if (RECAP.length > 40) RECAP.splice(0, RECAP.length - 40);
}
// noms de cartes de la partie dans un texte : consultables (survol, toucher, clic droit)
function recapNames(t) {
  const names = Object.keys(CARDS).filter(n => t.includes(n)).sort((a, b) => b.length - a.length);
  if (!names.length) return esc(t);
  const re = new RegExp("(" + names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")");
  return t.split(re).map((x, i) => i % 2 ? `<span class="rcn" data-card="${esc(x)}">${esc(x)}</span>` : esc(x)).join("");
}
const recapList = () => `<ol class="rclist">${RECAP.map(r => `<li class="${r.k}">${recapNames(r.t)}</li>`).join("")}</ol>`;
function recapRender(v) {
  const chip = $("recapChip"), pop = $("recapPop");
  const on = !!(v && v.st && RECAP.length && !RP && !(TUTO && TUTO.meta === META));
  const phone = MOBILE.matches;
  chip.hidden = !(on && phone && RECAP.some(r => r.k === "ai"));   // « 0 » ne disait rien
  if (!on || !phone) pop.hidden = true;
  if (!on) return;
  if (phone) {
    const n = RECAP.filter(r => r.k === "ai").length;
    chip.innerHTML = rival() ? `<img class="sehuy" src="${tete(rivalLvl())}" width="22" height="22" alt=""><span>${n}</span> ▾` : `<span>IA : ${n}</span> ▾`; chip.setAttribute("aria-label", `Coups de ${foe()} : ${n}`);
    chip.setAttribute("aria-expanded", !pop.hidden);
    if (!pop.hidden) pop.innerHTML = `<div class="pt">Depuis ton dernier coup</div>${recapList()}`;
    return;
  }
  const over = v.winner !== null && v.winner !== undefined;
  if ((v.st.chain || []).length && !over) return;
  $("stack").innerHTML = `<div class="chhead recap"><b>Depuis ton dernier coup</b></div>${recapList()}`;
  $("stack").scrollTop = $("stack").scrollHeight;   // le plus récent reste en vue
}
$("recapChip").onclick = e => { e.stopPropagation(); const p = $("recapPop"); p.hidden = !p.hidden; if (!p.hidden) toast(""); recapRender(V); };
document.addEventListener("click", e => { if (!$("recapPop").hidden && !e.target.closest("#recapPop, #recapChip, #zoom")) { $("recapPop").hidden = true; $("recapChip").setAttribute("aria-expanded", false); } }, true);

// Réflexion longue de l'IA (niveaux Fort et Très fort : jusqu'à plusieurs dizaines de secondes) : après 2 s, les secondes écoulées
// s'affichent à côté de « … joue », pour qu'on voie que la table n'est pas figée.
// Niveaux de l'IA, 1 (le plus faible) à 11 (le plus fort, « Grand maître », 2026-12-31 ; les anciens 9 et 10 supprimés le 2026-12-10, pas plus forts que 8 ; 9 « Expert »
// et 10 « Maître » ajoutés le 2026-12-29, politiques apprises par auto-jeu ; les parties d'avant marquées 9 ou 10 sont comptées avec le 8, `lvlOf`) :
// réglages dans le moteur (ai::level_opts). « lvs: 10 » reste le nom du format (échelle d'avant 2026-12-10). Les parties
// enregistrées avant le 2026-11-24 (sans lvs) portent 1, 3 ou 6 (Normal, Fort, Très fort) = niveaux 6, 7, 8.
const LVL_NAMES = [, "Débutant", "Novice", "Facile", "Apprenti", "Moyen", "Normal", "Fort", "Très fort", "Expert", "Maître", "Grand maître"], LVL_MAX = LVL_NAMES.length - 1;   // la revue de partie est faite par le plus haut
// Un 9 ou un 10 d'avant le 2026-12-29 est l'ancienne IA de recherche, pas le joueur appris : compté avec le 8.
const lvlOf = g => g.lvs === 10 ? (+g.level >= 9 && String(g.started || "") < "2026-12-29" ? 8 : +g.level) : +g.level === 0 ? 0 : ({ 3: 7, 6: 8 })[+g.level] || 6;
