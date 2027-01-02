// ------------------------------------------------------------ texte d'une carte : clair, précis, avec des icônes
// Demande de l'utilisateur (2027-01-02) : « le texte des cartes c'est à gauche, pas en bas, et il faut que ce soit clair et précis,
// avec des icônes ». Un seul rendu, partout où une carte se lit (agrandi, fiche, page Cartes, question oui / non) : les chiffres de la
// carte en icônes, puis une capacité par ligne. Le texte reste celui de la carte, mot pour mot ; une quantité devient une icône.
const icE = n => `<span class="ie" role="img" aria-label="${n} energy" title="${n} energy">${n}</span>`;
const icR = (d, n, lab) => `<span class="ir" role="img" aria-label="${lab}" title="${lab}">${n > 1 ? `<b>${n}</b>` : ""}<i class="${d ? "" : "tous"}"${d ? ` style="background-image:url('hd/${d.toLowerCase()}-rune.webp');background-color:var(--${DOMC[d]})"` : ""}></i></span>`;
const icM = t => `<span class="im">${t}${ICO.sword}</span>`;
const ICEXH = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="11" width="15" height="10" rx="1.5"/><path d="M9 6.500a8 8 0 0 1 12 6M21.500 8.500v4h-4"/></svg>`;   // carte couchée
const KWICO = { Action: "action", Reaction: "react", Ambush: "react", Assault: "sword", Shield: "shield", Tank: "shield", Hidden: "eye", Equip: "gear", "Quick-Draw": "gear", Weaponmaster: "gear", Deploy: "gear" };
// court : sans les rappels imprimés entre parenthèses quand le lexique, affiché dessous, explique déjà le mot-clé de la ligne
function cardText(tx, court) {
  const L = esc(tx || "").replace(/([.!]\)?|\)) (?=\[[A-Z])/g, "$1\n").replace(/([.!]\)) (?=[A-Z])/g, "$1\n").replace(/([.!]) (?=(?:When|Whenever|At|While) )/g, "$1\n").split("\n").map(l => {
    if (court && [...l.matchAll(/\[([A-Z][A-Za-z-]+)(?: \d+| X)?\]/g)].some(m => GLOSS[m[1]])) l = l.replace(/ ?\([^()]*\)/g, "");
    return l.trim();
  }).filter(Boolean);
  // « [Hidden] » puis « [Reaction] » seuls sur leur ligne : une seule rangée d'étiquettes
  const R = []; for (const l of L) { const seul = /^(\[[A-Z][^\]]*\] ?)+$/.test(l); if (seul && R.length && R[R.length - 1].seul) R[R.length - 1].l += " " + l; else R.push({ l, seul }); }
  // rappels marqués d'abord : les icônes posées ensuite contiennent des parenthèses. Un coût « 1 energy and 1 fury rune » : deux icônes côte à côte
  return R.map(({ l }) => `<p>${l.replace(/\([^()]*\)/g, m => `<i class="rap">${m}</i>`).replace(/\b((?:\d+|X) energy) and (?=\d+ (?:\w+ )?runes?\b)/g, "$1 ").replace(/\[&gt;&gt;\]|\[&gt;\]/g, "›").replace(/› ?›/g, "›")
    .replace(/\[([A-Z][^\]]*)\]/g, (m, k) => { const i = KWICO[k.replace(/ (\d+|X)$/, "")]; return `<b class="kwd">${i ? ICO[i] : ""}${k}</b>`; })
    .replace(/\b(\d+|X) energy\b/g, (m, n) => icE(n))
    .replace(/\b(\d+) (fury|calm|mind|body|chaos|order) runes?\b/g, (m, n, d) => icR(cap(d), +n, m))
    .replace(/\b(\d+) runes? of any type\b/g, (m, n) => icR(null, +n, m))
    .replace(/(^|[\s(])([+-]?(?:\d+|X)) might\b/g, (m, a, n) => a + icM(n))
    .replace(/\bexhaust(?=[:,])/g, `<span class="ix">${ICEXH}exhaust</span>`)}</p>`).join("");
}
// Ligne des chiffres : type, domaines, coût (énergie, puissance), Might, bonus d'équipement. c : carte de la partie ou du catalogue.
function cardStats(c) {
  const has = v => v !== "" && v !== undefined && v !== null, ty = c.t === "Unit" ? (c.s === "Champion" ? "champ" : "unit") : c.t === "Spell" ? "spell" : c.t === "Gear" ? "gear" : null;
  const nom = ty ? TYL[ty] : c.t === "Legend" ? "Légende" : c.t === "Battlefield" ? "Champ de bataille" : c.t || "", mi = has(c.mi) ? c.mi : c.m === true || c.m === false ? "" : c.m;   // catalogue : m dit si la carte est modélisée
  const ds = (c.d || []).filter(d => DOMC[d]), cout = has(c.e) && c.t !== "Legend" && c.t !== "Battlefield";
  return `<div class="cst">${cout ? `<span>${icE(esc(c.e))}${+c.p ? icR(ds.length === 1 ? ds[0] : null, +c.p, `${c.p} power`) : ""}</span>` : ""}${has(mi) && c.t === "Unit" ? icM(esc(mi)) : ""}${c.eb ? icM("+" + esc(c.eb)) : ""}
    <span class="cty1">${ty ? ICO[ty] : ""}<span>${esc(nom)}</span></span>${ds.map(d => `<span class="cd1">${icR(d, 1, d)}<span>${d}</span></span>`).join("")}</div>`;
}
// Mots-clés [Ainsi] du texte, hors rappels : ceux que la fiche explique (pas les mots courants, qui la rallongeaient).
const motsCles = tx => glossFor((tx || "").replace(/\([^()]*\)/g, ""), 9).filter(k => GLOSS[k][2]);
// Colonne de texte d'une carte, à gauche de son image : nom, chiffres, texte, mots-clés expliqués.
function carteTxt(n, c, h = "h4") {
  const ks = motsCles(c.tx);
  return `<div class="zhd"><${h}>${esc(n)}</${h}>${cardStats(c)}<div class="zt">${cardText(c.tx, true)}</div></div>${ks.length ? `<div class="zkw">${ks.map(k => glossRow(k, true)).join("")}</div>` : ""}`;
}
