// ------------------------------------------------------------ indications et animations (d'après Rift Duels, 2026-12-10)
// Demande de l'utilisateur (captures de Rift Duels) : « les petites indications de sort, gear, unit, les animations », et
// « la chaîne à droite elle est top ». Rien ne change dans le moteur : tout se lit dans la vue (CARDS, st).
// - Pastille de type en bas à gauche des cartes de ta main, de la chaîne et des équipements : unité, champion, sort,
//   équipement ; une seconde pastille pour le timing (Action, Reaction : règles 806 et 813).
// - En combat, une épée sur chaque attaquant et un bouclier sur chaque défenseur.
// - Chaîne en liste : n° (#1 = le haut, qui se résout en premier), nom, type, joueur, vignettes des cibles.
// - Animations (réglage « Animations des cartes », clé rbt-anim ; coupées par prefers-reduced-motion) : carte qui arrive
//   en jeu, carte piochée, unité déplacée, dégâts (secousse et « −N »), Might qui change (« +N »), épuisée / redressée,
//   point marqué, battlefield conquis, nouvel élément sur la chaîne. Seulement des informations publiques : la main de
//   l'adversaire et les cartes cachées n'ont pas d'uid dans la vue, elles ne s'animent pas.
const ICO = (() => {
  const sv = (d, f) => `<svg viewBox="0 0 24 24" aria-hidden="true" ${f ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"'}>${d}</svg>`;
  return {
    sword: sv('<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6M16 16l4 4M19 21l2-2"/>'),
    shield: sv('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
    unit: sv('<path d="M14.5 17.5 3 6V3h3l11.5 11.5"/><path d="M13 19l6-6M16 16l4 4M19 21l2-2"/>'),
    champ: sv('<path d="M3 19h18M4 16 3 7l5 4 4-6 4 6 5-4-1 9z"/>'),
    spell: sv('<path d="M12.5 2c.6 4.300 6 6.200 6 12a6.500 6.500 0 0 1-13 0c0-2.600 1.300-4.600 3-6 0 1.900.7 3.100 1.900 3.700C10.200 8 10.800 4.700 12.500 2z"/>', true),
    eye: sv('<path d="M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12z"/><circle cx="12" cy="12" r="2.600"/>'),
    gear: sv('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/><circle cx="12" cy="12" r="7"/>'),
    action: sv('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>', true),
    stun: sv('<path d="M12 3a9 9 0 1 0 9 9c0-3.500-2.500-6-6-6s-5.500 2.500-5.500 5 2 4 4 4 3-1.300 3-3"/>'),
    temp: sv('<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/>'),
    emp: sv('<path d="m6 12 6-6 6 6M6 19l6-6 6 6"/>'),
    copie: sv('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 15V6a2 2 0 0 1 2-2h9"/>'),
    exh: sv('<path d="M19 12a7 7 0 1 1-2.500-5.400M17 2v5h-5"/>'),
    react: sv('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  };
})();
// États d'une carte en jeu : en lettres sur ordinateur, en icônes au téléphone (mobile.css), en toutes lettres dans l'agrandi.
const TAGS = { ST: ["stun", "Étourdie"], TEMP: ["temp", "Temporaire"], EMP: ["emp", "Empowered"], COPIE: ["copie", "Copie"], JETON: [null, "Jeton"] };
const tagHTML = t => { const g = TAGS[t]; return g ? `<b data-t="${t}" title="${g[1]}"><span>${t}</span>${g[0] ? ICO[g[0]] : ""}</b>` : `<b>${t}</b>`; };
function etatsHTML(el) {   // ligne d'états de l'agrandi, lue sur la carte du plateau
  const L = [...el.querySelectorAll(":scope > .tags b")].map(b => { const g = TAGS[b.dataset.t]; return g ? [g[0], g[1]] : /^\+\d+$/.test(b.textContent) ? ["emp", b.textContent + " Might (Buff)"] : null; }).filter(Boolean);
  const d = el.querySelector(":scope > .dmg"); if (d) L.unshift(["spell", `${d.textContent} dégât${+d.textContent > 1 ? "s" : ""}`]);
  if (el.parentNode && el.parentNode.matches(".slot.x")) L.unshift(["exh", "Épuisée"]);
  return L.length ? `<div class="zet">${L.map(([i, t]) => `<span>${i ? ICO[i] : ""}<span>${esc(t)}</span></span>`).join("")}</div>` : "";
}
const TYL = { unit: "Unité", champ: "Champion", spell: "Sort", gear: "Équipement", action: "Action", react: "Reaction" };
// type et timing d'une carte, d'après le catalogue ; « [Action][>] » est une capacité, pas le timing de la carte (cf. whyNot)
function tyOf(n) {
  const c = CARDS[n] || (typeof CAT !== "undefined" && CAT && CAT.by && CAT.by[n]) || {};
  const t = c.t === "Unit" ? (c.s === "Champion" ? "champ" : "unit") : c.t === "Spell" ? "spell" : c.t === "Gear" ? "gear" : null;
  const tx = c.tx || "", tm = /\[Reaction\](?!\[>\])/.test(tx) ? "react" : /\[Action\](?!\[>\])/.test(tx) ? "action" : null;
  return { t, tm };
}
function tyLabel(n) { const { t, tm } = tyOf(n); return [t && TYL[t], tm && TYL[tm]].filter(Boolean).join(" · "); }
function tyHTML(n) {
  const { t, tm } = tyOf(n);
  if (!t) return "";
  const lab = tyLabel(n);
  return `<span class="ty" title="${esc(lab)}" aria-label="${esc(lab)}"><i class="tyi ${t}">${ICO[t]}</i>${tm ? `<i class="tyi ${tm}">${ICO[tm]}</i>` : ""}</span>`;
}
// objet du plateau par son uid (cibles de la chaîne)
function objOfUid(st, u) {   // [nom, repère de l'exemplaire]
  const k = String(u);
  for (const b of st.bfs) for (const x of [...b.u, ...(b.g || [])]) if (String(x.u) === k) return [x.n, exU(u, x.n, x.c)];
  for (const [i, p] of st.p.entries()) for (const x of [...p.base, ...p.gear]) if (String(x.u) === k) return [x.n, exU(u, x.n, i)];
  for (const x of [...st.bfs.flatMap(b => b.u), ...st.p.flatMap(p => p.base)]) { const i = (x.gu || []).findIndex(g => String(g) === k); if (i >= 0) return [x.g[i], exU(u, x.g[i], x.c)]; }   // équipement attaché
  return null;
}
const CHKIND = { spell: "Sort", trigger: "Déclenchement", ability: "Capacité" };
function chainHTML(st) {
  const ch = st.chain;
  if (!ch.length) return `<div class="chhead"><b>Chaîne</b><span class="chn">0</span></div><div class="empty">Chaîne vide</div>`;
  return `<div class="chhead"><b>Chaîne</b><span class="chn">${ch.length}</span></div>` + ch.slice().reverse().map((c, j) => {
    const k = ch.length - 1 - j, cn = cardFor(c.n) || c.n;
    const sub = c.k === "spell" ? (tyLabel(cn) || "Sort") : (CHKIND[c.k] || "Effet");
    const tg = [...new Set((c.tg || []).map(String))].map(u => objOfUid(st, u)).filter(Boolean);
    const tgs = tg.length ? `<span class="chtg"><span class="small">Cible${tg.length > 1 ? "s" : ""}</span>${tg.slice(0, 4).map(([n, ex]) => `<span class="tgm" data-card="${esc(n)}"${exAttr(ex)} title="${esc(n)}" style="${art(n, artEx(n, ex))}"></span>`).join("")}</span>` : "";
    return `<div class="sitem c${vp(c.c)} ${j ? "old" : "top"}" data-ch="${k}"><div class="chrow">${card(cn, { raw: true, ty: true, ex: exU(c.src, cn, c.c) })}<span class="chno">#${j + 1}</span>` +
      `<div class="chtx"><b class="chname">${esc(c.n)}</b><span class="chk">${esc(sub)}</span><span class="chwho c${vp(c.c)}"><i></i>${esc(c.c === MEP ? PN[c.c] : foe())}</span>${tgs}</div></div>` +
      `${j === 0 ? `<div class="chfoot">Se résout en premier</div>` : ""}</div>`;
  }).join("");
}
// --- animations : on compare la vue avec l'instantané du rendu précédent
const FXRM = matchMedia("(prefers-reduced-motion: reduce)");
let FXP = null;
function fxSnap(v) {
  const st = v.st, u = new Map(), add = (x, z) => u.set(String(x.u), { m: x.m, d: x.d || 0, x: !!x.x, z });
  st.bfs.forEach((b, i) => { b.u.forEach(x => add(x, "b" + i)); (b.g || []).forEach(x => add(x, "b" + i)); });
  st.p.forEach((p, k) => { p.base.forEach(x => add(x, "p" + k)); p.gear.forEach(x => add(x, "p" + k)); });
  return { t: st.t, u, hand: new Set(st.p[MEP].hand.map(([h]) => String(h))), pts: st.pts.slice(), ctrl: st.bfs.map(b => b.c), nb: st.bfs.length, ch: st.chain.length, st };
}
// get : fonction qui retrouve l'élément ; FX (fx.js) reprend l'animation quand show() reconstruit le plateau
const FXDUR = { "fx-in": 450, "fx-draw": 420, "fx-mv": 350, "fx-hit": 450, "fx-pop": 450, "fx-exh": 300, "fx-rdy": 300, "fx-score": 600, "fx-chin": 400, "fx-conq": 1100 };
function fxCls(get, c, delay = 0) { FX.cls(get, c, FXDUR[c], delay); }
// une carte qui bouge pendant son animation déplace le bout des flèches : on les redessine une fois l'animation finie
function fxArrows() { if (fxArrows.t) return; fxArrows.t = requestAnimationFrame(() => { fxArrows.t = 0; if (typeof drawArrows === "function") drawArrows(); }); }
// petit nombre qui monte au-dessus d'une carte (« −2 », « +1 ») ; en position fixe : le plateau est mis à l'échelle
function fxFloat(el, txt, cls) {
  if (!el) return;
  const r = el.getBoundingClientRect(); if (!r.width) return;
  const f = document.createElement("div");
  f.className = "fxf " + cls; f.textContent = txt; f.setAttribute("aria-hidden", "true");
  f.style.left = (r.left + r.width / 2) + "px"; f.style.top = (r.top + r.height * .35) + "px";
  document.body.appendChild(f);
  setTimeout(() => f.remove(), 1100);
}
const fxSur = f => { try { f(); } catch (e) { console.warn("effet", e); } };   // un effet raté ne doit jamais passer pour une erreur du moteur
function fxRun(prev, v) {
  const now = fxSnap(v); FXP = now;
  const skip = fxRun.skip; fxRun.skip = false;
  if (skip || !prev) FX.clear();
  if (!prev || skip || !SET.anim || FXRM.matches) return;
  // nouvelle partie, coup repris, saut dans un replay : pas d'animation à rebours
  if (now.t < prev.t || now.nb !== prev.nb || now.pts.some((p, k) => p < prev.pts[k])) { FX.clear(); return; }
  const B = $("board"), q = u => $("board").querySelector(`.bf [data-uid="${CSS.escape(u)}"], .zone [data-uid="${CSS.escape(u)}"]`);
  const fresh = [...now.u.keys()].filter(k => !prev.u.has(k));
  if (fresh.length && fresh.length <= 8) fresh.forEach(k => fxCls(() => q(k), "fx-in"));
  for (const [k, a] of now.u) {
    const b = prev.u.get(k), el = b && q(k); if (!el) continue;
    if (a.z !== b.z) fxCls(() => q(k), "fx-mv");
    if (a.d > b.d) { fxCls(() => q(k), "fx-hit"); fxFloat(el, "−" + (a.d - b.d), "hit"); }
    if (a.m != null && b.m != null && a.m !== b.m) { fxCls(() => { const e = q(k); return e && e.querySelector(".mt"); }, "fx-pop"); fxFloat(el, (a.m > b.m ? "+" : "−") + Math.abs(a.m - b.m), a.m > b.m ? "up" : "dn"); }
    else if (a.x !== b.x && a.z === b.z) fxCls(() => q(k), a.x ? "fx-exh" : "fx-rdy");
  }
  const drawn = [...now.hand].filter(k => !prev.hand.has(k));
  if (drawn.length && drawn.length <= 7) drawn.forEach((k, i) => fxCls(() => B.querySelector(`.half.p0 .hand [data-uid="${CSS.escape(k)}"]`), "fx-draw", i * 70));
  now.pts.forEach((p, k) => {
    if (p <= prev.pts[k]) return;
    const gs = () => B.querySelector(`.half.${k === MEP ? "p0" : "p1"} .score`), gb = () => document.querySelector(`#track .trk.p${vp(k)} .on`), sc = gs(), big = gb();
    fxCls(gs, "fx-score"); fxCls(gb, "fx-score");
    fxFloat(sc && sc.offsetWidth ? sc : big, "+" + (p - prev.pts[k]), "pt c" + vp(k));   // grand chiffre sur ordinateur, petit score sur téléphone
  });
    now.ctrl.forEach((c, i) => { if (c !== prev.ctrl[i] && c !== null && c !== undefined) fxCls(() => B.querySelectorAll(".bfrow > .bf")[i], "fx-conq"); });
  if (now.ch > prev.ch) fxCls(() => document.querySelector("#stack .sitem.top"), "fx-chin");   // sans changer sa taille : les flèches partent de la carte
  fxSur(() => FX.run(prev.st, v));   // effets de match (fx.js) ; en replay, seules les petites animations ci-dessus jouent
}
// Pendant que l'IA (ou l'adversaire d'un duel) réfléchit, comme Rift Atlas : dès que c'est à toi, le titre de l'onglet
// commence par « ● À toi » ; si l'attente a duré (2 s ou plus) ou si la page n'est pas à l'écran, le téléphone vibre
// (navigator.vibrate, Android ; rien sur iPhone, qui ne l'a pas). Et l'écran reste allumé tant qu'une partie est en
// cours (Wake Lock, relâché à la fin, au menu, ou quand la page est cachée : le navigateur le reprend au retour).
const TITLE0 = document.title;
let nudgeWait = 0, wakeL = null, wakeP = false;
function nudge(v) {
  const live = !!v && !RP && $("menu").hidden && (v.winner === null || v.winner === undefined);
  const mine = live && !v.busy && !v.wait && !!(v.dec || v.ask);
  if (live && (v.busy || v.wait)) { if (!nudgeWait) nudgeWait = Date.now(); }
  else {
    if (mine && nudgeWait && SET.alert && (document.hidden || Date.now() - nudgeWait >= 2000)) { nudge.buzz = (nudge.buzz || 0) + 1; try { if (navigator.vibrate) navigator.vibrate(70); } catch (e) {} }
    nudgeWait = 0;
  }
  const t = SET.alert && mine ? "● " + (window.I18N && I18N.lang === "en" ? I18N.t("À toi") : "À toi") + " · " + TITLE0 : TITLE0;
  if (document.title !== t) document.title = t;
  wakeSync(SET.wake && live);
  MUS.sync(live);
}
function wakeSync(on) {
  if (!("wakeLock" in navigator)) return;
  if (on && !wakeL && !wakeP && !document.hidden) {
    wakeP = true;
    navigator.wakeLock.request("screen").then(l => { wakeL = l; l.addEventListener("release", () => { if (wakeL === l) wakeL = null; }); }, () => {})
      .then(() => { wakeP = false; if (!(SET.wake && V && !RP && $("menu").hidden && (V.winner === null || V.winner === undefined))) wakeSync(false); });
  } else if (!on && wakeL) { const l = wakeL; wakeL = null; try { l.release().catch(() => {}); } catch (e) {} }
}
document.addEventListener("visibilitychange", () => nudge(V));

