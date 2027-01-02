// ------------------------------------------------------------ rendu du plateau (repris du lecteur de replays)
const exAttr = ex => ex === undefined ? "" : ` data-ex="${esc(ex)}"`;
function card(name, o = {}) {
  const img = IMG[name] || ATL[name];
  const cls = ["card"]; if (o.cls) cls.push(o.cls); if (o.p !== undefined) cls.push("c" + o.p); if (o.can) cls.push("can"); if (o.sel) cls.push("sel"); if (o.back) cls.push("back"); else if (!img) cls.push("noimg");
  let extra = "";
  if (o.m !== undefined && o.m !== null) { const d = o.base == null ? 0 : o.m - o.base; extra += `<span class="mt ${d > 0 ? "up" : d < 0 ? "dn" : ""}">${o.m}</span>`; }
  if (o.d) extra += `<span class="dmg">${o.d}</span>`;
  if (o.dn) extra += `<span class="dupn" aria-hidden="true">#${o.dn}</span>`;   // homonymes (Game.dup_no)
  if (o.cost && !o.back) { const c = CARDS[name] || {}; if (c.e !== undefined) extra += `<span class="cost">${c.e}${c.p ? "+" + c.p : ""}</span>`; }
  if (o.ty && !o.back) extra += tyHTML(name);
  if (o.cls === "fdc") extra += `<span class="oeil" aria-hidden="true">${FL_OEIL}</span>`;
  if (o.role) extra += `<span class="role ${o.role}" title="${o.role === "atk" ? "Attaquant" : "Défenseur"}" aria-label="${o.role === "atk" ? "Attaquant" : "Défenseur"}">${ICO[o.role === "atk" ? "sword" : "shield"]}</span>`;
  if (o.tags && o.tags.length) extra += `<span class="tags">${o.tags.map(t => `<b>${t}</b>`).join("")}</span>`;
  // équipement attaché : cartes réelles posées derrière l'unité, décalées vers la gauche (une bande par équipement)
  let behind = "";
  if (o.gear && o.gear.length) behind = o.gear.map((g, i) => card(g, { raw: true, ex: (o.gex || [])[i], uid: (o.gu || [])[i], cls: "behind" + (o.x ? " x" : ""), p: o.p, style: `--gk:${o.gear.length - i};` })).join("");
  const style = (o.style || "") + (img && !o.back ? (PLATHD ? artHD : art)(name, artEx(name, o.ex)) : "");
  const label = o.back ? "Carte cachée" : name + (o.dn ? " #" + o.dn : "");
  const inner = !img && !o.back ? esc(name) : "";
  const uid = o.uid !== undefined ? ` data-uid="${o.uid}"` : "";
  const c = `<div class="${cls.join(" ")}" tabindex="0" data-card="${o.back ? "" : esc(name)}"${uid}${o.back ? "" : exAttr(o.ex)} title="${esc(label)}" aria-label="${esc(label)}" style="${style}">${inner}${extra}</div>`;
  if (o.raw) return c;
  return behind ? `<div class="slot geared ${o.x ? "x" : ""}" style="--gn:${o.gear.length}">${behind}${c}</div>` : `<div class="slot ${o.x ? "x" : ""}">${c}</div>`;
}
const can = (srcs, u) => srcs.has(String(u));
function unitCard(u, srcs, role) {
  const tags = []; if (u.s) tags.push("ST"); if (u.k && u.k.includes("Temporary")) tags.push("TEMP"); if (u.e) tags.push("EMP"); if (u.bf) tags.push("+" + u.bf); if (u.cp) tags.push("COPIE"); else if (u.t) tags.push("JETON");
  return card(u.n, { p: vp(u.c), m: u.m, base: u.b, d: u.d, x: u.x, gear: u.g, gu: u.gu, gex: exGear(u), ex: exU(u.u, u.n, u.c), tags, dn: u.dn, uid: u.u, can: can(srcs, u.u), sel: sel === String(u.u), role });
}
function handHTML(st, pid, srcs) {
  const p = st.p[pid], n = p.hand.length, top = pid !== MEP;
  const vis = pid === MEP;
  const cards = p.hand.map(([uid, nm], i) => {
    const off = i - (n - 1) / 2;
    const rot = (top ? -1 : 1) * off * 4, lift = off * off * 1.6 * (top ? -1 : 1);
    const shown = !vis && nm && nm !== "?";            // carte de l'adversaire révélée par un effet (Sabotage, Scuttle Crab…)
    return card(nm, { p: vp(pid), ex: exU(uid, nm, pid), back: !vis && !shown, cost: true, ty: true, raw: true, style: `--rot:${rot}deg;--lift:${lift}px;`, uid: vis ? uid : undefined, can: vis && can(srcs, uid), sel: vis && sel === String(uid) });
  }).join("");
  // Flow (règle 829) : un sort de ta défausse jouable pour son coût de Flow s'affiche au bout de ta main (marqué FLOW),
  // pour le jouer comme une carte de la main (toucher, glisser, cibler) ; il est banni après.
  const flow = vis ? (p.trashu || []).filter(([uid]) => can(srcs, uid)) : [];
  // Bannie jouable (Runeblade Anvil, Akali, Brash : « you may play that card », en payant son coût) : idem, marquée BANNIE.
  const ban = vis ? (p.banu || []).filter(([uid]) => can(srcs, uid)) : [];
  const fc = flow.map(([uid, nm]) => card(nm, { p: vp(pid), ex: exU(uid, nm, pid), raw: true, ty: true, tags: ["FLOW"], style: "--rot:0deg;--lift:0px;", uid, can: true, sel: sel === String(uid), cls: "flow" })).join("")
    + ban.map(([uid, nm]) => card(nm, { p: vp(pid), ex: exU(uid, nm, pid), raw: true, ty: true, tags: ["BANNIE"], style: "--rot:0deg;--lift:0px;", uid, can: true, sel: sel === String(uid), cls: "flow ban" })).join("");
  const rv = p.rv ? ` · <b class="rvtag">${top ? "révélée" : "révélée à l'adversaire"}</b>` : "";
  return `<div class="hand ${top ? "top" : ""} ${p.rv ? "rv" : ""} ${!top && HANDOPEN ? "open" : ""}" style="--n:${n + flow.length + ban.length}"><span class="who-hand">${top ? "Main de " + esc(foe()) : "Ta main"} (${n})${rv}</span>${cards || (fc ? "" : `<span class="small">main vide</span>`)}${fc}</div>`;
}
function rowHTML(st, pid, srcs) {
  const p = st.p[pid];
  const askU = new Set(pid === MEP && V && V.ask ? (V.ask.uids || []).filter(u => u !== null).map(String) : []);   // runes à toucher pour répondre
  const runes = p.runes.map((r, ri) => { const d = RUNE[r.slice(0, 2)] || "", x = r.endsWith("x"), ru = pid === MEP && p.runeu ? String(p.runeu[ri]) : null, du = ru !== null && askU.has(ru) ? ` data-uid="${ru}"` : "", rn = d + " Rune", ex = exU(ru, rn, pid); return `<div class="runeslot ${x ? "x" : ""}">${(IMG[d + " Rune"] || ATL[d + " Rune"]) ? `<div class="rune img"${du} data-card="${rn}"${exAttr(ex)} title="${d}${x ? " (épuisée)" : ""}" style="${art(rn, artEx(rn, ex))}"></div>` : `<div class="rune"${du} title="${d}${x ? " (épuisée)" : ""}" style="background:var(--${DOMC[d] || "ink-3"})">${GLYPH[d] || "?"}</div>`}</div>`; }).join("");
  const ready = p.runes.filter(r => !r.endsWith("x")).length;
  const base = p.base.map(u => unitCard(u, srcs)).join("") + p.gear.map(g => card(g.n, { p: vp(pid), ex: exU(g.u, g.n, pid), x: g.x, uid: g.u, can: can(srcs, g.u), ty: true })).join("");
  const champ = p.champ.map((n, k) => { const u = pid === MEP && p.champu ? p.champu[k] : undefined; return card(n, { p: vp(pid), ex: exU(u, n, pid), uid: u, can: u !== undefined && can(srcs, u), sel: u !== undefined && sel === String(u) }); }).join("");
  const leg = champ + card(p.leg.n, { p: vp(pid), ex: exU(null, p.leg.n, pid), x: p.leg.x, tags: p.leg.e ? ["EMP"] : [], uid: pid === MEP ? "legend" : undefined, can: pid === MEP && srcs.has("legend"), sel: pid === MEP && sel === "legend" })
    // légendes ajoutées par Neeko, Blending In (107.4.d.1) : chacune avec son uid
    + (p.xleg || []).map(l => card(l.n, { p: vp(pid), ex: exU(l.u, l.n, pid), x: l.x, tags: l.e ? ["EMP", "NEEKO"] : ["NEEKO"], uid: pid === MEP ? l.u : undefined, can: pid === MEP && can(srcs, l.u), sel: pid === MEP && sel === String(l.u) })).join("");
  return `<div class="zrow">
    <div class="zone pile">
      <div class="who">${pid !== MEP ? foeHTML() : "Toi (" + esc(PN[pid]) + ")"}</div>
      <div class="score">${st.pts[pid]}<small>/${st.v}</small></div>
      <div class="piles">${(() => { const kt = pid === MEP ? (p.known_top || []) : [];
        return kt.length ? `<div class="pl deck known" data-deck="1" tabindex="0" role="button" title="Deck : ${p.deck} cartes. Dessus connu (Predict, Vision) : ${esc(kt.join(", "))}. Touche pour voir." style="${art(kt[0], artEx(kt[0], exSans(kt[0])))}"><b class="eye">${ICO.eye}${kt.length}</b><span>${p.deck}</span></div>`
          : `<div class="pl deck" title="Deck : ${p.deck} cartes"><span>${p.deck}</span></div>`; })()}<div class="pl trash ${p.trash.length ? "" : "empty"}" data-trash="${pid}" tabindex="0" role="button" title="Défausse : touche pour voir les ${p.trash.length} cartes" style="${(() => { const i = p.trash.length - 1, tn = p.trash[i]; return tn ? art(tn, artEx(tn, exU(((p.trashu || [])[i] || [])[0], tn, pid))) : ""; })()}"><span>${p.trash.length}</span></div>${(() => { const bn = p.ban || []; return `<div class="pl ban ${bn.length ? "" : "empty"}" data-ban="${pid}" tabindex="0" role="button" title="Bannies : touche pour voir les ${bn.length} cartes" style="${(() => { const i = bn.length - 1, n = bn[i]; return n ? art(n, artEx(n, exU(((p.banu || [])[i] || [])[0], n, pid))) : ""; })()}"><i>Bann.</i><span>${bn.length}</span></div>`; })()}</div>
      ${p.xp ? `<div class="counts"><span>XP ${p.xp}</span></div>` : ""}
    </div>
    <div class="zone zrunes" style="--n:${p.runes.length};--nx:${p.runes.length - ready}">${runes}<div class="res-line"><span>Prêtes <b>${ready}</b>/${p.runes.length}</span><span>Réserve ${p.rdeck}</span></div>${floatHTML(p)}<span class="label">Runes</span></div>
    <div class="zone zbase${BASEOPEN === pid && MOBILE.matches ? " open" : ""}" data-bz="${pid}" style="--n:${p.base.length + p.gear.length};--nx:${p.base.filter(u => u.x).length + p.gear.filter(g => g.x).length}" ${pid === MEP ? 'data-drop="base"' : ""}>${base}<span class="label">Base</span></div>
    ${BASEOPEN === pid && MOBILE.matches ? bheadHTML(pid, p.base.length + p.gear.length) : ""}
    <div class="zone legend" style="--nl:${p.champ.length + 1 + (p.xleg || []).length}">${leg}<span class="label">Légende</span></div>
  </div>`;
}
const bheadHTML = (pid, n) => `<div class="bhead" data-bz="${pid}"><b>${pid === MEP ? "Ta base" : "Base de " + esc(foe())}</b><span class="bn">${n}</span><button data-bclose="1">Fermer</button></div>`;
// illustration d'un battlefield (decors/, produits par decors.py : même règle de nom)
const decor = (n, a) => { const h = altDe(n, a); return h ? h.replace(".webp", "-d.webp") : "decors/" + nomFichier(n) + ".webp"; };
const tuiles = n => n > 2 ? " tuiles" : "";   // téléphone : dès 3 cartes d'un camp, deux rangées de tuiles au lieu d'une rangée qui se chevauche (telephone.css)
function bfHTML(st, i, srcs) {
  const b = st.bfs[i], sd = st.sd && st.sd.bf === i, bex = i === MEP ? undefined : "x", ba = artEx(b.n, bex);   // battlefields : celui du joueur 0, puis du joueur 1
  // équipements posés sur ce champ de bataille ([Deploy], règle 830), du côté de leur contrôleur, après les unités
  const bg = b.g || [], gearC = (mine) => bg.filter(x => (x.c === MEP) === mine).map(x => card(x.n, { p: vp(x.c), ex: exU(x.u, x.n, x.c), x: x.x, uid: x.u, can: can(srcs, x.u), sel: sel === String(x.u), ty: true })).join("");
  const fds = b.fds || (b.fd ? [b.fd] : []), fdus = b.fdus || [b.fdu];   // Bandle Tree : deux cartes cachées, chacune visible
  const nT = b.u.filter(u => u.c !== MEP).length + bg.filter(x => x.c !== MEP).length + fds.filter(f => f[0] !== MEP).length, nB = b.u.filter(u => u.c === MEP).length + bg.filter(x => x.c === MEP).length + fds.filter(f => f[0] === MEP).length;
  const xT = b.u.filter(u => u.c !== MEP && u.x).length + bg.filter(x => x.c !== MEP && x.x).length, xB = b.u.filter(u => u.c === MEP && u.x).length + bg.filter(x => x.c === MEP && x.x).length;
  // combat (règle 455) : chaque unité du battlefield porte son rôle, épée pour l'attaquant, bouclier pour le défenseur
  const role = u => sd && st.sd.combat ? (u.c === st.sd.a ? "atk" : "def") : undefined;
  // cartes face cachée ([Hidden]) : au format d'une unité, du côté de leur propriétaire (demande de l'utilisateur, 2026-12-30 : trop petites à côté du nom)
  const fdC = mine => fds.map((f, k) => { const seen = mine || (f[1] && f[1] !== "?"), u = fdus[k];   // Scuttle Crab : cartes cachées adverses visibles ce tour
    return (f[0] === MEP) !== mine ? "" : card(seen ? f[1] : "", { p: vp(f[0]), ex: exU(u, f[1], f[0]), back: !seen, cls: "fdc", uid: mine ? u : undefined, can: mine && can(srcs, u), sel: mine && sel === String(u) }); }).join("");
  const top = b.u.filter(u => u.c !== MEP).map(u => unitCard(u, srcs, role(u))).join("") + gearC(false) + fdC(false);
  const bot = b.u.filter(u => u.c === MEP).map(u => unitCard(u, srcs, role(u))).join("") + gearC(true) + fdC(true);
  const ctrl = b.c === null || b.c === undefined ? `<span class="ctrl n">libre</span>` : `<span class="ctrl c${vp(b.c)}">${esc(b.c === MEP ? PN[b.c] : foe())}</span>`;
  // Total de Might de chaque camp (comme Rift Atlas) : somme des Might affichées sur les cartes (calculées par le moteur,
  // bonus compris ; Assault et Shield dès que l'unité est désignée attaquante ou défenseuse, Game::might). Toujours montré,
  // des deux côtés : 0 sur un côté vide, puis il monte à chaque unité posée (demande de l'utilisateur, 2026-11-25).
  const uT = b.u.filter(u => u.c !== MEP), uB = b.u.filter(u => u.c === MEP), sumM = us => us.reduce((a, u) => a + (+u.m || 0), 0);
  const sums = SET.might
    ? [[uT, "top", OPP()], [uB, "bot", MEP]].map(([us, cl, pid]) => `<span class="bfsum ${cl} c${vp(pid)}${us.length ? "" : " z"}" data-sum="${sumM(us)}" title="Might totale : ${esc(PN[pid])}" aria-label="Might totale : ${esc(PN[pid])}"><i>Might</i>${sumM(us)}</span>`).join("") : "";
  return `<div class="bf ${b.c === 0 || b.c === 1 ? "c" + vp(b.c) : ""} ${sd ? "sd" + (st.sd.combat ? " cbt" : "") : ""}" data-drop="${i}" style="--art:url('${decor(b.n, ba)}')">
    <div class="side top${tuiles(nT)}" style="--tc:${Math.max(3, Math.ceil(nT / 2))};--tl:${nT > 3 ? 2 : 1};--n:${nT};--nx:${xT}">${top}</div>
    <div class="mid"><div class="bfcard" data-card="${esc(b.n)}"${exAttr(bex)} tabindex="0" style="${imgDe(b.n, ba) ? art(b.n, ba) : ""}">${!imgDe(b.n, ba) && ATL[b.n] ? `<span class="bfrot" style="${art(b.n, ba)}"></span>` : ""}</div>
      <span class="bname">${esc(b.n)}</span>${sd ? `<span class="sdtag${st.sd.combat ? " cb" : ""}">${st.sd.combat ? ICO.sword + "Combat" : "Showdown"}</span>` : ""}${ctrl}</div>
    <div class="side${tuiles(nB)}" style="--tc:${Math.max(3, Math.ceil(nB / 2))};--tl:${nB > 3 ? 2 : 1};--n:${nB};--nx:${xB}">${bot}</div>${sums}
  </div>`;
}
const TRIG_PREFIX = /^(Deathknell|Temporary|Quick-Draw|Reflet de|Legion|Hunt|Vision|Ambush) /;
function cardFor(n) {
  const known = k => IMG[k] || CARDS[k] || ATL[k];
  if (known(n)) return n;
  // capacité activée : le moteur la nomme « Carte: capacité » (« Akali, Rogue Assassin: Empower », « Long Sword: Equip »)
  const i = n.lastIndexOf(": "); if (i > 0 && known(n.slice(0, i))) return n.slice(0, i);
  const m = n.replace(TRIG_PREFIX, "");
  if (known(m)) return m;
  const pool = [...Object.keys(CARDS), ...Object.keys(IMG)];
  return pool.find(k => k.startsWith(m + ",")) || pool.find(k => k.startsWith(m)) || null;
}
const MOBILE = matchMedia("(max-width: 820px), (max-height: 520px) and (max-width: 999px)");
// Téléphone en paysage : pas de maquette mise à l'échelle, le plateau défile de haut en bas (CSS « paysage »).
const LAND = matchMedia("(orientation: landscape) and (max-height: 520px) and (max-width: 999px)");
// Au début d'une partie et à chacun de mes tours, le défilement revient sur les battlefields (jamais en cours de tour).
let landKey = "";
function landScroll(v) {
  const k = `${v.st.t}:${v.st.tp}`, wrap = document.querySelector(".boardwrap"), bf = document.querySelector("#board .bfrow");
  if (!LAND.matches || !bf || k === landKey || (landKey && v.st.tp !== MEP)) return;
  landKey = k;
  wrap.scrollTop += bf.getBoundingClientRect().top - wrap.getBoundingClientRect().top - 2;
}
// Téléphone : à qui le tour, numéro du tour et score (la colonne de droite, qui le dit sur ordinateur, n'a pas la place).
function mTurn(v) {
  const E = $("mTurn"); if (!E || !v || !v.st) return;
  const over = v.winner !== null && v.winner !== undefined, mine = v.st.tp === MEP;
  E.hidden = false;
  E.classList.toggle("opp", !over && !mine);
  E.innerHTML = `<b>${over ? "Partie finie" : mine ? "À toi" : "Tour adverse"}</b><span>Tour ${v.st.t} · ${v.st.pts[MEP]}-${v.st.pts[OPP()]}</span>`;
  requestAnimationFrame(() => landScroll(v));
}
addEventListener("resize", () => { landKey = ""; });
document.querySelector(".boardwrap").addEventListener("scroll", () => { if (LAND.matches) redraw(); }, { passive: true });
// Table inclinée (demande de l'utilisateur, 2026-12-26 : 6°, ordinateur seulement, réglage « Table inclinée »). Le camp adverse, les
// battlefields et ta moitié sans la main reçoivent la même perspective autour d'un même point du plateau (transform-origin) : ils
// forment un seul plan. Ta main, les scores et les boutons restent droits. Les positions à l'écran se lisent avec
// getBoundingClientRect, comme partout ; une taille calculée depuis offsetWidth se corrige avec inclEch.
const INCL = { deg: 6, d: 1850, on: false, y: 0, D: 1 };
const INCL_Z = "#board > .half.p1, #board > .bfrow, #board > .half.p0 .zrunes, #board > .half.p0 .zbase, #board > .half.p0 .legend";
function incline() {
  const Z = [...document.querySelectorAll(INCL_Z)], base = document.querySelector("#board > .half.p0 .zbase");
  for (const z of Z) { z.style.transform = z.style.transformOrigin = ""; z.classList.remove("incl"); }
  INCL.on = SET.incl && !!base && innerWidth >= 1000 && !MOBILE.matches; if (!INCL.on) return;
  const bg = document.querySelector(".boardgrid"), k = bg.getBoundingClientRect().width / bg.offsetWidth, b = $("board").getBoundingClientRect();
  const x = b.left + b.width / 2, R = Z.map(z => z.getBoundingClientRect());
  INCL.y = base.getBoundingClientRect().bottom; INCL.D = INCL.d * k;
  Z.forEach((z, i) => { z.style.transformOrigin = `${(x - R[i].left) / k}px ${(INCL.y - R[i].top) / k}px`; z.style.transform = `perspective(${INCL.d}px) rotateX(${INCL.deg}deg)`; z.classList.add("incl"); });
}
// échelle de la perspective à l'endroit où un élément est affiché (1 hors du plan incliné) ; y = son centre à l'écran
function inclEch(el, y) {
  if (!INCL.on || !el.closest(".incl")) return 1;
  const a = INCL.deg * Math.PI / 180, Y = y - INCL.y, D = INCL.D, plat = Y * D / (D * Math.cos(a) + Y * Math.sin(a));
  return D / (D - plat * Math.sin(a));
}
function fitBoard() { fitPlat(); incline(); }
function fitPlat() {
  const wrap = document.querySelector(".boardwrap"), bg = document.querySelector(".boardgrid"), ctrl = $("ctrl");
  if (!wrap || !bg) return;
  if (MOBILE.matches) {
    // téléphone : la barre de commande sort du plateau (sous lui), le plateau a une largeur de maquette fixe mise à
    // l'échelle de l'écran et une hauteur qui remplit l'écran ; rien ne dépend du contenu, donc rien ne bouge en partie.
    if (ctrl && ctrl.parentElement === bg) document.querySelector(".shell > .main").appendChild(ctrl);
    if (LAND.matches) { bg.style.width = bg.style.height = bg.style.transform = ""; return; }
    const W = Math.max(360, Math.min(wrap.clientWidth, 520)), sc = wrap.clientWidth / W;
    bg.style.width = W + "px"; bg.style.height = (wrap.clientHeight / sc) + "px";
    bg.style.transform = `scale(${sc})`;
    return;
  }
  if (ctrl && ctrl.parentElement !== bg) bg.appendChild(ctrl);
  bg.style.height = "";
  if (innerWidth < 1000) { bg.style.transform = ""; bg.style.width = ""; return; }
  bg.style.transform = "translateX(-50%)";
  // Écran large : le plateau prend toute la largeur au lieu de laisser des bandes vides (la hauteur fixe l'échelle) ;
  // deux passes, car l'élargir peut changer sa hauteur.
  bg.style.width = "";
  for (let k = 0; k < 2; k++) {
    const sc0 = Math.min(1.25, wrap.clientHeight / bg.offsetHeight), free = wrap.clientWidth / sc0;
    bg.style.width = free > bg.offsetWidth + 4 || bg.style.width ? Math.max(free, 0) + "px" : "";
  }
  const w = bg.offsetWidth, h = bg.offsetHeight;
  const sc = Math.min(1.25, wrap.clientWidth / w, wrap.clientHeight / h);
  bg.style.transform = `translateX(-50%) scale(${sc})`;
}
addEventListener("resize", fitBoard);

const Z = $("zoom");
let zoomOf = null;   // carte dont l'agrandi est affiché
// équipements attachés à une unité du plateau (cartes posées derrière elle) ; vide pour toute autre carte
const heldGear = el => el.matches(".slot.geared > .card:not(.behind)") ? [...el.parentNode.querySelectorAll(":scope > .behind")] : [];
function zoomGear(el) {
  const gs = heldGear(el); if (!gs.length) return "";
  return `<div class="zgear"><div class="zgh">Équipements (${gs.length})</div>${gs.map(x => { const n = x.dataset.card, c = CARDS[n] || {};
    return `<div class="zgi"><div class="zspr" style="${artHD(n, artEx(n, x.dataset.ex))}"></div><b>${esc(n)}${c.eb ? ` <i>+${c.eb}</i>` : ""}</b><div class="zt">${esc((c.tx || "").replace(/:rb_(\w+):/g, "[$1]"))}</div></div>`; }).join("")}</div>`;
}
function showZoom(el) {
  const n = el.dataset.card; if (!n) return;
  const a = artEx(n, el.dataset.ex);
  zoomOf = el;
  const c = CARDS[n] || {};
  const typ = [c.s, c.t].filter(Boolean).join(" ") + (c.d && c.d.length ? " · " + c.d.join("/") : "");
  const cost = c.t === "Battlefield" || c.t === "Legend" || c.e === undefined ? "" : ` · coût ${c.e}${c.p ? " + " + c.p + " power" : ""}${c.m != null ? " · might " + c.m : ""}${c.eb ? " · bonus +" + c.eb : ""}`;
  Z.innerHTML = `${agrandi(n, a)}<div class="zhd"><h4>${esc(n)}</h4><div class="small">${esc(typ)}${esc(cost)}</div><div class="zt">${esc((c.tx || "").replace(/:rb_(\w+):/g, "[$1]"))}</div></div>${(() => { const ks = glossFor(c.tx); return ks.length ? `<div class="zkw">${ks.map(glossRow).join("")}</div>` : ""; })()}${zoomGear(el)}`;
  Z.classList.toggle("wg", heldGear(el).length > 0);
  Z.hidden = false;
  const r = el.getBoundingClientRect(), w = Z.offsetWidth, h = Z.offsetHeight;
  let x = r.right + 10; if (x + w > innerWidth - 8) x = r.left - w - 10; if (x < 8) x = Math.max(8, Math.min(innerWidth - w - 8, r.left));
  let y = Math.min(r.top - 40, innerHeight - h - 8); if (y < 8) y = 8;
  Z.style.left = x + "px"; Z.style.top = y + "px";
}
const HOVER = matchMedia("(hover: hover)").matches;
// survol : passer d'un enfant à l'autre de la même carte (coût, marqueurs) ne redessine pas l'agrandi
let clicXY = "";   // carte du mulligan touchée, bulle redessinée sous une souris immobile : pas d'agrandi tant qu'elle n'a pas bougé
document.addEventListener("mouseover", e => { if ((drag && drag.on) || !HOVER || clicXY === e.clientX + "," + e.clientY) return; clicXY = ""; const el = e.target.closest("[data-card]"); if (el && el.dataset.card && !el.closest(".mull:not(.mm)")) { if (Z.hidden || el !== zoomOf) showZoom(el); } else if (!e.target.closest("#zoom")) Z.hidden = true; });
