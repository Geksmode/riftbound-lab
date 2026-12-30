// ------------------------------------------------------------ tournoi : plans de jeu consultables
// Fiches du dépôt copiées dans build/plans/ (build.sh), chargées à la demande. Leur texte n'est pas modifié ; la page
// marque les chiffres (avis d'une source, ou mesure de l'ancien moteur dans les sections « stale ») et les cartes bannies.
const PLANS = [
  { id: "akali-guide", file: "guide_akali_chateauroux.md", t: "Akali : guide d'après ban, 18 adversaires", date: "2026-12-22", src: "Matchs de tournoi filmés, listes et guides ; la marque [vu] ou [déduit] suit chaque conseil", legs: true },
  { id: "akali-yi", file: "akali-yi.md", t: "Akali contre Master Yi, Wuju Bladesman", date: "2026-10-04", src: "Notes du projet : texte des cartes et règles, rien de mesuré" },
  { id: "akali-leblanc", file: "akali-leblanc.md", t: "Akali contre LeBlanc", date: "2026-10-02", src: "Notes du projet : données terrain et simulations de l'ancien moteur", stale: /Ce qui est mesuré|dans le bruit|Recommandations|Niveau contre/i },
  { id: "gameplans", file: "gameplans.md", t: "Akali (Gorica) et LeBlanc : synthèse", date: "2026-10-03", src: "Guide Metafy de Gorica, vidéos, guides écrits, simulations de l'ancien moteur", stale: /Résultats|Dans le moteur|LeBlanc comme|ne sait pas/i },
  { id: "akali-liste", file: "akali-liste.md", t: "Ma liste Akali Heron (Gorica)", date: "2026-10-02", src: "Liste du RQ Singapour ; side contre LeBlanc issu des simulations de l'ancien moteur", stale: /side contre|ne sait pas|Décision/i },
  { id: "notes-akali", file: "notes_akali_videos.md", t: "Akali : notes de vidéos", date: "2026-10-03", src: "Vidéos et guides (liens dans la fiche)" },
  { id: "notes-leblanc", file: "notes_leblanc_videos.md", t: "LeBlanc : notes de vidéos", date: "2026-10-03", src: "Vidéos et guides (liens dans la fiche)" },
  { id: "legendes", file: "legendes.md", t: "Plans par légende", date: "2026-12-06", src: "riftbound.gg, shonentcg, listes de tournoi riftatlas.com (sources dans chaque plan)" },
];
const planCache = new Map();
async function planText(p) {
  if (planCache.has(p.id)) return planCache.get(p.id);
  const r = await fetch("plans/" + p.file); if (!r.ok) throw new Error("HTTP " + r.status);
  const t = (await r.text()).replace(/^---\n[\s\S]*?\n---\n/, "");
  planCache.set(p.id, t); return t;
}
// noms courts employés dans les notes ; seuls les noms bannis d'après le catalogue sont signalés
const BAN_ALIAS = { "Stellacorn Herder": "Stellacorn|Herder", "Zhonya's Hourglass": "Zhonya", "Baited Hook": "Hook(?! tempo)", "Nocturne, Horrifying": "Nocturne", "Rhasa the Sunderer": "Rhasa", "Brynhir Thundersong": "Brynhir", "Dazzling Aurora": "Aurora", "Riven, Broken Blade": "Broken Blade", "Draven, Vanquisher": "Draven, Vanquisher", "Ekko, Recurrent": "Ekko" };
const planBans = txt => CAT ? CAT.cards.filter(c => c.ban && new RegExp("(^|[^A-Za-zÀ-ÿ])(" + (BAN_ALIAS[c.n] ? BAN_ALIAS[c.n] + "|" : "") + c.n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![A-Za-zÀ-ÿ])").test(txt)).map(c => c.n) : [];
const PLAN_FIG = /%|±|\bpts\b|\d (parties|paires)\b|\(\d+-\d+\)|\b(bat|gagne)\b[^.;]*?\d+-\d+/;
const mdInline = s => esc(s).replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a)
  .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, `<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>`).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
  .replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/~~([^~]+)~~/g, "<s>$1</s>").replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, "$1<i>$2</i>");
// Rendu markdown minimal : titres, paragraphes, listes, tableaux. Tout le texte est échappé.
function planMD(txt, stale, strip) {
  const out = [], lines = txt.split("\n");
  let old = 0;   // niveau du titre qui ouvre une section périmée
  const marks = raw => { const b = planBans(raw);
    return (PLAN_FIG.test(raw) ? (old ? ` <span class="pmk old">mesure de l'ancien moteur, périmée : ne pas citer</span>` : ` <span class="pmk">avis de la source, non mesuré</span>`) : "")
      + (b.length ? ` <span class="pmk ban">⚠ carte bannie : ${b.map(esc).join(", ")}</span>` : ""); };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]; let m;
    if (!l.trim()) continue;
    if ((m = /^(#{1,4})\s+(.*)$/.exec(l))) {
      const lv = m[1].length;
      if (old && lv <= old) old = 0;
      const flag = !old && stale && stale.test(m[2]);
      if (flag) old = lv;
      out.push(`<h${lv + 2}>${mdInline(m[2])}</h${lv + 2}>`);
      if (flag) out.push(`<div class="pold">Section tirée de simulations de l'ancien moteur : ses conseils chiffrés et ses chiffres sont périmés, à remesurer.</div>`);
      if (strip && lv > 1) { const j = lines.findIndex((x, k) => k > i && /^#{1,4}\s/.test(x)); out.push(gpStrip(lines.slice(i + 1, j < 0 ? lines.length : j).join("\n"))); }
    } else if (/^\|/.test(l)) {
      const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]); i--;
      const cells = r => r.replace(/^\||\|\s*$/g, "").split("|").map(c => c.trim());
      out.push(`<div class="ptab"><table>${rows.filter(r => !/^[|\s:-]+$/.test(r)).map((r, k) => `<tr>${cells(r).map(c => k ? `<td>${mdInline(c)}</td>` : `<th>${mdInline(c)}</th>`).join("")}</tr>`).join("")}</table></div>${marks(rows.join(" "))}`);
    } else {
      const li = /^\s*([-*]|\d+\.)\s+/.exec(l); let t = l.replace(/^\s*([-*]|\d+\.)\s+/, "").replace(/^>\s?/, "");
      while (i + 1 < lines.length && lines[i + 1].trim() && !/^(\s*([-*]|\d+\.)\s|#|\|)/.test(lines[i + 1])) t += " " + lines[++i].trim();
      out.push(li ? `<div class="pli" style="margin-left:${Math.floor((l.length - l.trimStart().length) / 2) * 14}px"><span>${/\d/.test(li[1]) ? esc(li[1]) : "•"}</span><div>${mdInline(t)}${marks(t)}</div></div>` : `<p>${mdInline(t)}${marks(t)}</p>`);
    }
  }
  return out.join("");
}
function planHead(p, txt, foot) {
  const b = planBans(txt);
  return `<div class="phead${foot ? " gpfoot" : ""}">${foot ? "" : `<div class="t">${esc(p.t)}</div>`}<div class="small">Fiche du ${esc(p.date)} · Source : ${esc(p.src)}</div>${b.length ? `<div class="small banx">⚠ Cette fiche parle de cartes bannies depuis : ${b.map(esc).join(", ")}.</div>` : ""}</div>`;
}
const planSections = txt => txt.split(/\n(?=## )/).filter(s => s.startsWith("## ")).map(s => [s.slice(3, s.indexOf("\n")).trim(), s]);
let PLANSEQ = 0;
function planModal(title, extra = "") {
  openModal(`<h3>${title}</h3>${extra}<div class="pdoc" id="planDoc"><div class="small">Chargement…</div></div>`);
  $("mbox").classList.add("wide");
  return ++PLANSEQ;
}
async function planShow(seq, parts, mine) {   // parts : [[fiche, filtre du texte ou null]] ; mine : { lg }, mon plan en premier
  let h = "";
  try {
    try { await loadCatalog(); } catch (e) {}
    if (mine && CAT) h = gpMineRead(gpMyId(), mine.lg);
    for (const [p, cut] of parts) { let t = await planText(p); if (cut) t = cut(t); if (!t) continue; const g = planImg(p, t); h += `<section data-plan="${p.id}">${g ? "" : planHead(p, t)}${planBody(p, t)}${g ? planHead(p, t, true) : ""}</section>`; }
  } catch (e) { h += `<div class="mcard warn">Impossible de charger la fiche : vérifie ta connexion et réessaie.</div>`; }
  if (seq === PLANSEQ && $("planDoc")) { $("planDoc").innerHTML = h || `<div class="small">Aucune fiche pour cette légende.</div>`; $("mbox").scrollTop = 0; }
}
const planP = id => PLANS.find(p => p.id === id);
async function plansOpen(id, lg) {
  if (tourLive()) { toast("En tournoi, le guide s'ouvre avant et entre les manches.", "flash"); return; }
  try { await loadCatalog(); } catch (e) {}
  id = id || store.get("rbt-planf") || "akali-guide";
  if (id.startsWith("my:") && CAT && MYDECKS[id.slice(3)]) { store.set("rbt-planf", id); return gpMineOpen(id.slice(3), lg || ""); }
  if (!planP(id)) id = "akali-guide";
  store.set("rbt-planf", id);
  const p = planP(id), byLeg = id === "legendes" || p.legs;
  let names = []; if (byLeg) { try { names = planSections(await planText(p)).map(x => x[0]); } catch (e) {} lg = lg || names[0] || ""; }
  const seq = ++PLANSEQ;
  gpShell(id, [["", names]], lg, `<div class="small">Chargement…</div>`);
  planShow(seq, [[p, byLeg ? t => (planSections(t).find(x => x[0] === lg) || [])[1] : null]]);
}
const planOpp = () => V && V.st.p[OPP()] && V.st.p[OPP()].leg ? V.st.p[OPP()].leg.n : "";
const planBtn = () => planOpp() && !strict() ? `<button id="bPlan">Plan contre ${esc(planOpp().split(",")[0])}</button>` : "";
// Au mulligan : la fiche du matchup si mon deck est Akali (LeBlanc, Master Yi), puis le plan de la légende adverse.
// Avec « back » (tournoi, avant une manche) : légendes données par le match, et un bouton pour revenir à la préparation.
function planVsOpen(lg = planOpp(), me = V && V.st.p[MEP].leg.n, back) {
  if (!lg) return;
  const parts = [], sect = n => t => (planSections(t).find(x => x[0].toLowerCase() === n.toLowerCase()) || [])[1];
  if (/^Akali/.test(me)) parts.push([planP("akali-guide"), sect(lg)], [planP("akali-guide"), sect("Usage général")]);
  if (/^Akali/.test(me) && /^LeBlanc/.test(lg)) parts.push([planP("akali-leblanc"), null], [planP("gameplans"), t => (planSections(t).find(x => /^Akali/.test(x[0])) || [])[1]]);
  if (/^Akali/.test(me) && lg === "Master Yi, Wuju Bladesman") parts.push([planP("akali-yi"), null]);
  parts.push([planP("legendes"), t => (planSections(t).find(x => x[0].toLowerCase() === lg.toLowerCase()) || [])[1]]);
  const seq = planModal(`Plan contre ${esc(lg)}`, back ? `<div class="big planback"><button class="main" id="planBack">Retour à la préparation</button></div>` : "");
  if (back) $("planBack").onclick = $("mClose").onclick = back;
  $("mbox").classList.add("gpbox");
  planShow(seq, parts, { lg });
}

