// ---------- prévision de combat (2026-12-21)
// « Si personne ne joue plus rien : … » : calculée par le moteur (train.preview, rust/src/train/prevision.rs) sur une copie de
// la partie, jamais ici. Deux endroits : la bulle d'un déplacement préparé vers des unités adverses, et le bandeau #pvBox
// pendant un showdown de combat quand c'est à toi. Absente en duel, dans le tutoriel, en replay, et dans un exercice ou un
// puzzle (elle donnerait la réponse). Réglage « Prévision de combat » (clé rbt-prev). Si elle a planté le moteur, elle attend ton prochain choix.
let PV = null;   // { v: vue, i: coup préparé ou null, p: réponse du moteur (undefined : en cours) }
const pvOn = () => SET.prev && !(MORT && MORT.fn === "preview") && !!T && !!V && !!V.dec && !working && !DU && !RP && !TUTO && !(bacOn() && BAC.puz !== null) && (V.winner === null || V.winner === undefined);
function pvWant() {   // coup à prévoir : indice d'un déplacement, null (showdown de combat), ou undefined (rien)
  if (!pvOn()) return undefined;
  if (mode && mode.type === "move") { const o = moveOpt(), d = mode.dest; return o && d !== null && d !== "base" && V.st.bfs[+d].u.some(u => u.c !== MEP) ? o.i : undefined; }
  return !mode && V.st.sd && V.st.sd.combat ? null : undefined;
}
function pvAsk() {
  const i = pvWant();
  if (i === undefined) PV = null;
  else if (!PV || PV.v !== V || PV.i !== i) {
    const me = PV = { v: V, i, p: undefined };
    J(T.preview(i)).catch(e => { console.error(e); return null; }).then(p => { if (PV !== me) return; me.p = p; pvBox(); const m = $("pvMove"); if (m && i !== null) { m.innerHTML = pvHTML(); placeFloat(); } });
  }
  pvBox();
}
function pvHTML() {
  const p = PV && PV.p; if (!p) return "";
  // une phrase par morceau : chacune est traduite telle quelle
  const list = a => { const m = new Map(); for (const u of a) { const k = u.p + "|" + u.n, e = m.get(k) || { n: u.n, p: u.p, q: 0 }; e.q++; m.set(k, e); }
    return [...m.values()].map(e => `<b class="${e.p === MEP ? "me" : "opp"}">${esc(e.n)}${e.q > 1 ? " ×" + e.q : ""}</b>${e.p === MEP ? "" : ` <span>(adverse)</span>`}`).join(", ") + "."; };
  const L = [], opp = esc(foe());
  if (p.dead.length) L.push(`<span>${p.dead.length > 1 ? "Meurent :" : "Meurt :"}</span> ${list(p.dead)}`);
  else if (!p.maybe.length && p.sure) L.push(`<span>Aucune unité ne meurt.</span>`);
  if (p.maybe.length) L.push(`<span>Peut mourir, selon les choix :</span> ${list(p.maybe)}`);
  if (p.end) {
    const c = p.end.ctrl, bf = esc(p.bfn);
    L.push(`<span class="${c === MEP ? "me" : c === null ? "" : "opp"}">` + (c === null ? `Plus personne ne contrôle ${bf}.` : c === MEP ? (p.end.conq ? `Tu conquiers ${bf}.` : `Tu gardes ${bf}.`) : (p.end.conq ? `${opp} conquiert ${bf}.` : `${opp} garde ${bf}.`)) + `</span>`);
    if (p.end.back) L.push(`<span>Les attaquants survivants rentrent à la base.</span>`);
    if (p.pts && p.last !== c) L.push(`<span>Ensuite, le contrôle change encore.</span>`);
  }
  if (p.pts) for (const [k, t] of [[MEP, "Toi"], [OPP(), foe()]]) if (p.pts[k] > 0) L.push(`<span>${esc(t)} : +${p.pts[k]} point${p.pts[k] > 1 ? "s" : ""}.</span>`);
  if (p.win === MEP) L.push(`<b class="me">Tu gagnes la partie.</b>`); else if (p.win === OPP()) L.push(`<b class="opp">Tu perds la partie.</b>`);
  if (!p.sure) {
    const why = p.dep.includes("me") ? (p.dep.includes("opp") ? "tes choix et ceux de l'adversaire" : "tes choix") : p.dep.includes("opp") ? "les choix de l'adversaire" : "";
    if (why) L.push(`<span class="pvd">Le reste dépend de : ${why}.</span>`);
    if (p.dep.includes("hid")) L.push(`<span class="pvd">Une carte inconnue intervient (pioche, carte révélée) : la suite n'est pas prévisible.</span>`);
  }
  if (p.fd) L.push(`<span class="pvd">Il y a une carte cachée adverse ici.</span>`);
  return `<div class="pv" data-sure="${p.sure ? 1 : 0}"><span class="pvt">Si personne ne joue plus rien</span> ${L.join(" ")}</div>`;
}
function pvBox() {   // bandeau du showdown, au-dessus de la chaîne (ordinateur) ou juste au-dessus des battlefields (téléphone ; deux lignes, toucher pour tout lire)
  let b = $("pvBox"); const h = PV && PV.i === null && pvWant() === null ? pvHTML() : "";
  if (!h) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement("div"); b.id = "pvBox"; b.onclick = () => b.classList.toggle("tout"); $("stack").before(b); }
  if (b.innerHTML !== h) b.innerHTML = h;
  if (MOBILE.matches) { const r = document.querySelector("#board .bfrow"); if (r) { b.style.top = "auto"; b.style.bottom = Math.round(innerHeight - r.getBoundingClientRect().top + 2) + "px"; } } else b.style.top = b.style.bottom = "";   // au-dessus des battlefields, côté adverse : tes runes restent visibles
}
addEventListener("resize", () => { if ($("pvBox")) pvBox(); });
// La bulle se pose entre les deux battlefields (là où il n'y a pas d'unités) ; le message de LeBlanc juste au-dessus.
function placeFloat() {
  const row = document.querySelector("#board .bfrow"), F = $("fbar"), Tt = $("aiLine");
  if (!row || innerWidth <= 820) {
    F.style.left = F.style.top = Tt.style.left = Tt.style.top = "";
    if (!row && innerWidth > 820 && !Tt.hidden) { Tt.style.left = Math.max(8, (innerWidth - Tt.offsetWidth) / 2) + "px"; Tt.style.top = "64px"; }
    // téléphone : la bulle se pose juste au-dessus de la barre de commande, dont la hauteur varie (une ou deux lignes)
    const cc = document.querySelector(".ctrlcol");
    F.style.bottom = cc && getComputedStyle(cc).position === "sticky" ? Math.round(cc.getBoundingClientRect().height + 8) + "px" : "";
    return;
  }
  F.style.bottom = "";
  const r = row.getBoundingClientRect(), cx = r.left + r.width / 2;
  if (!F.hidden) {
    // Trois places possibles : milieu des battlefields, au-dessus de la main de LeBlanc, au niveau de ta main.
    // On prend la première qui ne cache ni une carte en surbrillance (cibles, source, unités à déplacer) ni une unité sur un battlefield.
    const w = F.offsetWidth, h = F.offsetHeight, b = $("board").getBoundingClientRect();
    const key = [...document.querySelectorAll("#board .drop-ok, #board .picked, #board .isel, #board .staged, #board .bf .card")].map(x => x.getBoundingClientRect());
    const oh = document.querySelector("#board .hand.top"), mh = document.querySelector("#board .p0 .hand");
    const spots = [[cx, r.top + r.height / 2]];
    if (oh) { const q = oh.getBoundingClientRect(); spots.push([b.left + b.width / 2, q.top + q.height / 2]); }
    if (mh) { const q = mh.getBoundingClientRect(); spots.push([b.left + w / 2 + 8, q.top + q.height / 2], [b.right - w / 2 - 8, q.top + q.height / 2]); }
    const box = ([x, y]) => { const L = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)), T = Math.max(8, Math.min(innerHeight - h - 8, y - h / 2)); return { L, T, R: L + w, B: T + h }; };
    const hit = q => key.some(k => k.left < q.R && k.right > q.L && k.top < q.B && k.bottom > q.T);
    const best = spots.map(box).find(q => !hit(q)) || box(spots[oh ? 1 : 0]);
    F.style.left = best.L + "px"; F.style.top = best.T + "px";
  }
  if (!Tt.hidden) {
    const w = Tt.offsetWidth;
    Tt.style.left = Math.max(8, cx - w / 2) + "px";
    Tt.style.top = Math.max(8, r.top - Tt.offsetHeight / 2) + "px";
  }
}

