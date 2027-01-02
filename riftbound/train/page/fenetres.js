// ------------------------------------------------------------ fenêtres : nouvelle partie, défausse
function openModal(html, closable = true) {
  $("mbox").classList.remove("wide", "sbbox", "bfpick", "gpbox", "rvbox");
  $("mbox").innerHTML = (closable ? `<button class="mclose" id="mClose" aria-label="Fermer">✕</button>` : "") + html;
  $("modal").hidden = false; $("modal").dataset.closable = closable ? "1" : ""; delete $("modal").dataset.page;
  const c = $("mClose"); if (c) { c.onclick = () => closeModal(true); histGuard(); }
}
function closeModal(toMenu) { $("modal").hidden = true; delete $("modal").dataset.page; $("mbox").innerHTML = ""; if (V && !working) decorate(); if (toMenu === true) prepLeave(); if (toMenu === true && !V && $("deckView").hidden) showMenu(MENUV); }
$("modal").addEventListener("click", e => { if (e.target === $("modal") && $("modal").dataset.closable) closeModal(true); });
// Dessus connu de ton deck (Predict 436, Vision 817, « look at the top… ») : les cartes vues, dans l'ordre, tant
// qu'elles restent sur le dessus (train : known_top).
function openKnownTop() {
  if (!V) return;
  const kt = V.st.p[MEP].known_top || [];
  openModal(`<h3>Dessus connu de ton deck (${kt.length})</h3>${kt.length ? `<div class="tgrid">${kt.map(n => card(n, { raw: true, ex: exSans(n) })).join("")}</div><div class="small">Dans l'ordre : la première sera piochée en premier. Vu par Predict ou Vision ; disparaît dès que la carte quitte le dessus.</div>` : `<div class="small">Rien de connu pour l'instant.</div>`}`);
}
// repère de la carte n° i d'une défausse (trashu) ou des bannies (banu)
const exPile = (pid, z, i, n) => exU(((V.st.p[pid][z] || [])[i] || [])[0], n, pid);
function openTrash(pid) {
  if (!V) return;
  const t = V.st.p[pid].trash;
  openModal(`<h3>${pid ? "Défausse de " + esc(foe()) + " (" + esc(PN[1]) + ")" : "Ta défausse"} (${t.length})</h3>${t.length ? `<div class="tgrid">${t.map((n, i) => card(n, { raw: true, ex: exPile(pid, "trashu", i, n) })).reverse().join("")}</div><div class="small">La plus récente en premier. Touche une carte pour la lire.</div>` : `<div class="small">Vide.</div>`}`);
}

// Banishment (108.6) : zone publique, une par joueur. Les cartes que tu peux encore jouer (Runeblade Anvil, Akali,
// Brash : « until your next Ending Phase, you may play that card ») sont marquées et s'affichent aussi au bout de ta main.
function openBanish(pid) {
  if (!V) return;
  const t = V.st.p[pid].ban || [], srcs = new Set(V.dec ? V.dec.options.filter(o => o.k === "play").map(o => S(o.src)) : []);
  const ok = new Set(pid === MEP ? (V.st.p[MEP].banu || []).filter(([uid]) => srcs.has(S(uid))).map(([, n]) => n) : []);
  openModal(`<h3>${pid ? "Cartes bannies de " + esc(foe()) + " (" + esc(PN[1]) + ")" : "Tes cartes bannies"} (${t.length})</h3>${t.length ? `<div class="tgrid">${t.map((n, i) => card(n, { raw: true, tags: ok.has(n) ? ["JOUABLE"] : [], ex: exPile(pid, "banu", i, n) })).reverse().join("")}</div><div class="small">La plus récente en premier. Zone publique (règle 108.6.e). Une carte « JOUABLE » se joue depuis le bout de ta main, en payant son coût.</div>` : `<div class="small">Vide.</div>`}`);
}

function deckOptions(selKey) {
  const mine = Object.values(MYDECKS).sort((a, b) => a.name.localeCompare(b.name));
  const opt = (k, label, bad) => `<option value="${esc(k)}"${selKey === k ? " selected" : ""}${bad ? " disabled" : ""}>${esc(label)}${bad ? " (pas encore jouable)" : ""}</option>`;
  return `<optgroup label="Mes decks">${mine.length ? mine.map(d => opt("my:" + d.id, d.name, !deckOK(d))).join("") : `<option disabled>aucun pour l'instant</option>`}</optgroup>
    <optgroup label="Decks de référence">${(CAT ? CAT.presets : [{ key: "akali-g2", name: "Akali G2 (Gorica)" }, { key: "leblanc-iq5", name: "LeBlanc IQ#5 (Gyatarina)" }]).map(p => opt(p.key, presetLabel(p), CAT && !presetOK(p))).join("")}</optgroup>`;
}
// Ce que la page envoie au moteur : la clé d'un deck de référence, ou le deck perso en JSON.
function deckArg(key) {
  if (key && key.startsWith("my:")) { const d = MYDECKS[key.slice(3)]; return d ? JSON.stringify(toEngine(d)) : null; }
  return key || null;
}
function deckBfs(key) {
  if (key && key.startsWith("my:")) { const d = MYDECKS[key.slice(3)]; return d ? d.battlefields : []; }
  const p = CAT && CAT.presets.find(x => x.key === key); return p ? p.deck.battlefields : ["Forgotten Monument", "Sigil of the Storm", "Void Gate"];
}
function deckLegend(key) {
  if (key && key.startsWith("my:")) { const d = MYDECKS[key.slice(3)]; return d ? d.legend : ""; }
  const p = CAT && CAT.presets.find(x => x.key === key); return p ? p.deck.legend : (key === "leblanc-iq5" ? "LeBlanc, Deceiver" : "Akali, Rogue Assassin");
}
// Nom court d'une légende ; deux légendes du même nom (Master Yi) se distinguent par leur titre : « Bladesman » sur une vignette, « Yi Bladesman » en grand.
const tname = (l, tuile) => { const s = l.split(",")[0], t = CAT && CAT.legends.filter(x => x.n.split(",")[0] === s).length > 1 ? l.split(",")[1].trim().split(" ").pop() : "";
  return !t ? s : tuile ? t : s.split(" ").pop() + " " + t; };
const planTxt = lg => /^LeBlanc/.test(lg || "") ? "le plan Hook tempo" : /^Akali/.test(lg || "") ? "le plan Gorica" : "le plan général (sans plan propre à ce deck)";

// Écran de sélection contre l'IA, à la manière de Smash Bros : la grille des légendes en haut, deux panneaux en bas
// (toi, l'IA). On touche un panneau pour le rendre actif, puis une légende : elle prend son deck par défaut (meilleure liste
// de tournoi jouable, avec sideboard : train.default_decks), le même en BO1 et en BO3. « ? » = une légende au hasard pour
// l'IA, tirée au lancement. Une légende sans deck jouable est grisée.
const presetLabel = (p, lg = true) => (p.player ? `${lg ? (p.deck.legend || "").split(",")[0] + " · " : ""}${p.player}${p.event ? " · " + p.event.replace(/^Riftbound\s+/, "") : ""}${p.place ? " (" + p.place + "e)" : ""}` : p.name) + (p.ban && p.ban.length ? " ⚠ " + I18N.t("carte bannie") : "");
// Menu déroulant d'un panneau : seulement les variantes de la légende choisie (tes decks, puis les listes de tournoi,
// le deck par défaut en tête avec ★).
function legendOptions(lg, selKey) {
  const opt = (k, label, bad) => `<option value="${esc(k)}"${selKey === k ? " selected" : ""}${bad ? " disabled" : ""}>${esc(label)}${bad ? " (pas encore jouable)" : ""}</option>`;
  const mine = Object.values(MYDECKS).filter(d => d.legend === lg).sort((a, b) => a.name.localeCompare(b.name));
  const dk = legendDefault(lg);
  const pre = (CAT ? CAT.presets : []).filter(p => p.deck.legend === lg).sort((a, b) => (b.key === dk) - (a.key === dk));
  return (mine.length ? `<optgroup label="Mes decks">${mine.map(d => opt("my:" + d.id, d.name, !deckOK(d))).join("")}</optgroup>` : "")
    + (pre.length ? `<optgroup label="Listes de tournoi">${pre.map(p => opt(p.key, (p.key === dk ? "★ " : "") + presetLabel(p, false), !presetOK(p))).join("")}</optgroup>` : "");
}
function tileArt(n) {
  if (imgDe(n)) return `background-image:url('${imgDe(n)}');background-size:100% auto;background-position:50% 12%;`;
  const a = ATL[n]; if (!a) return "";
  return `background-image:url('atlas/a${a[0]}.jpg');--c:${a[1] % 10};--r:${Math.floor(a[1] / 10)};`;
}
const legendDecks = lg => [...Object.values(MYDECKS).filter(d => d.legend === lg && deckOK(d)).map(d => "my:" + d.id),
  ...(CAT ? CAT.presets.filter(p => p.deck.legend === lg && presetOK(p)).map(p => p.key) : [])];
const legendDefault = lg => { const l = CAT && CAT.legends.find(x => x.n === lg); return (l && l.key) || legendDecks(lg).find(k => !k.startsWith("my:")) || legendDecks(lg)[0] || null; };

let VUES = [];
async function setupForm(msg) {
  await loadCatalog();
  const last = k => store.get("rbt-" + k) || "";
  const mk = last("mine") || "akali-g2", ok = last("opp") || "leblanc-iq5";
  const lm = ["bo3", "tour"].includes(last("mode")) ? last("mode") : "bo1";
  const legs = (CAT ? CAT.legends : []).slice().sort((x, y) => x.n.localeCompare(y.n));
  const tiles = legs.map(l => { const on = legendDecks(l.n).length > 0;
    return `<button class="vtile${on ? "" : " off"}" data-leg="${esc(l.n)}"${on ? "" : ` aria-disabled="true"`} title="${esc(l.n)}${on ? "" : " : pas encore de deck jouable"}" aria-label="${esc(l.n)}${on ? "" : " (pas encore de deck)"}"><span class="vart" style="${tileArt(l.n)}"></span><span class="vnm">${esc(tname(l.n, true))}</span>${on ? "" : `<span class="vlock">bientôt</span>`}</button>`; }).join("")
    + `<button class="vtile rnd" data-leg="?" title="Au hasard" aria-label="Légende au hasard pour Sehuy"><span class="vart">?</span><span class="vnm">Hasard</span></button>`;
  const pad = (who, lbl) => `<div class="vpad ${who}" data-side="${who}" role="button" tabindex="0" aria-expanded="false" aria-label="Choisir pour ${who === "p1" ? "toi" : "Sehuy"}">
      <div class="vpart"></div><div class="vqui"><div class="vtag">${lbl}</div><div class="vlg"></div><div class="vch">Changer de légende</div></div><div class="vpinfo">
      <select id="${who === "p1" ? "sMine" : "sOpp"}" aria-label="${who === "p1" ? "Ton deck (variantes de la légende)" : "Deck de Sehuy (variantes de la légende)"}">${legendOptions(deckLegend(who === "p1" ? mk : ok), who === "p1" ? mk : ok)}</select>
      ${who === "cpu" ? `<img class="sehuy" id="sTete" src="${tete(6, "scene")}" width="600" height="240" alt=""><div class="vlvl" role="radiogroup" aria-label="Niveau de Sehuy"><button data-lvs="-1" aria-label="Niveau plus faible">−</button><span>Niv. <b id="sLvlNo"></b> <b id="sLvlName"></b></span>${LVL_NAMES.slice(1).map((_, i) => i + 1).map(n => `<button role="radio" data-lvl="${n}" aria-label="Niveau ${n}">${n}</button>`).join("")}<button data-lvs="1" aria-label="Niveau plus fort">+</button></div>` : ""}<div class="small vdk"></div></div></div>`;
  openModal(`<h3>Affronter Sehuy</h3>${msg ? `<div class="small flash">${esc(msg)}</div>` : ""}<div class="setup vs">
    <div class="vpads">${pad("p1", "Toi")}${pad("cpu", "Sehuy")}</div>
    <div class="vchoix"><div class="vchh"><b id="vChT"></b><button id="vChX">Fermer</button></div><div class="roster" role="group" aria-label="Légendes">${tiles}</div></div>
    <div class="vlance">
    <input type="hidden" id="sLvl" value="${+last("niv") > LVL_MAX ? LVL_MAX : LVL_NAMES[+last("niv")] ? last("niv") : ({ 3: "7", 6: "8" })[last("lvl")] || "6"}">
    <div class="seg s3" role="radiogroup" aria-label="Mode de match"><span class="segl">Mode</span>
      <button role="radio" id="sBo1" data-mode="bo1" aria-checked="${lm === "bo1"}">BO1<small>une manche</small></button>
      <button role="radio" id="sBo3" data-mode="bo3" aria-checked="${lm === "bo3"}">BO3<small>2 manches gagnantes</small></button>
      <button role="radio" id="sTour" data-mode="tour" aria-checked="${lm === "tour"}">Tournoi<small>BO3 à la suite</small></button></div>
    <div class="tourn" id="sTourN" hidden><span>Nombre de rondes</span><button data-trn="-1" aria-label="Une ronde de moins">−</button><b id="sTourNb"></b><button data-trn="1" aria-label="Une ronde de plus">+</button><button class="linkb" id="sTourH" hidden>Mes tournois</button></div>
    <div class="big"><button class="main" id="bStart">Commencer</button></div>
    <details class="vopt"><summary>Règles et options</summary>
    <div class="small rule" id="sModeHelp"></div>
    <label for="sBf" class="bo1only">Ton battlefield<select id="sBf"></select></label>
    <label for="sFirst" class="bo1only">Qui commence<select id="sFirst"><option value="">Pile ou face</option><option value="0"${last("first") === "0" ? " selected" : ""}>Moi</option><option value="1"${last("first") === "1" ? " selected" : ""}>Sehuy</option></select></label>
    <label for="sSeed" class="notour">Donne (vide = au hasard, même numéro = même partie)<input id="sSeed" inputmode="numeric" placeholder="au hasard"></label>
    <div class="small"><button class="linkb" id="bOpenDecks">Créer ou modifier mes decks</button></div>
    <div class="small" id="sPlan"></div></details></div></div>`, true);
  $("modal").dataset.page = "new"; railRender(); entree($("mbox"), "new");   // écran du client (client.css) : fond peint et navigation visible
  $("mbox").classList.add("wide");
  let MODE = lm, SIDE = "cpu", RND = last("rnd") === "1";
  // le mode Tournoi a son propre niveau (rbt-nivt, 10 au départ, 2026-12-30) ; un tournoi en cours montre le sien
  const NIV = { solo: $("sLvl").value, tour: String((tourOn() || {}).lvl || (LVL_NAMES[+last("nivt")] ? last("nivt") : 10)) }, nk = () => MODE === "tour" ? "tour" : "solo";
  const setDeck = (id, k) => { $(id).innerHTML = legendOptions(deckLegend(k), k); $(id).value = k; };
  const setMode = m => {
    NIV[nk()] = $("sLvl").value; MODE = m; $("bStart").dataset.mode = m; setLvl(NIV[nk()]);
    const tr = m === "tour", run = tr && tourOn();
    $("mbox").querySelector(".vs").classList.toggle("tour", tr); setSide(tr ? "p1" : "cpu"); $("sTourN").hidden = !tr || !!run; $("sTourH").hidden = !tourHistAll().length;
    for (const x of document.querySelectorAll(".notour")) x.hidden = tr;
    for (const b of document.querySelectorAll("[data-mode]")) b.setAttribute("aria-checked", b.dataset.mode === m);
    for (const x of document.querySelectorAll(".bo1only")) x.hidden = m !== "bo1";
    $("sModeHelp").innerHTML = tr ? "À chaque ronde, Sehuy tire une légende selon sa part dans la méta d'après ban ; la même peut revenir. Pas de « Conseil », et « Reprendre » n'annule que ton dernier coup, tant que Sehuy n'a pas joué. Le guide s'ouvre avant la manche 1 et entre les manches. Ta liste est figée au départ, et tu peux t'arrêter puis reprendre plus tard. Ton temps de réflexion est mesuré, avec un repère de 30 min par ronde."
      : m === "bo3"
      ? "Tirage au sort, puis le perdant de chaque manche choisit qui commence (règles 407.1, 407.4). Tu choisis ton battlefield à chaque manche ; ceux d'une manche gagnée sont retirés (486.5). Sideboard entre les manches, 1 pour 1 (403.4). Sehuy sideboarde aussi, contre la liste habituelle de ta légende."
      : "Une manche, avec le même deck qu'en BO3. Battlefields tirés au hasard pour toi et Sehuy (règle 485.5), sauf si tu imposes le tien (plus bas).";
    $("bStart").textContent = run ? "Voir le tournoi en cours" : tr ? "Commencer le tournoi" : m === "bo3" ? "Commencer le match" : "Commencer";
    fill();
  };
  let TN = Math.min(TOUR_MAX, Math.max(TOUR_MIN, +last("tourn") || 5));
  const setTN = n => { TN = Math.min(TOUR_MAX, Math.max(TOUR_MIN, n)); $("sTourNb").textContent = TN; for (const b of document.querySelectorAll("[data-trn]")) b.disabled = +b.dataset.trn < 0 ? TN <= TOUR_MIN : TN >= TOUR_MAX; };
  $("sTourH").onclick = () => tourHist();
  for (const b of document.querySelectorAll("[data-trn]")) b.onclick = () => setTN(TN + +b.dataset.trn);
  for (const b of document.querySelectorAll("[data-mode]")) b.onclick = () => setMode(b.dataset.mode);
  const setLvl = v => { $("sLvl").value = NIV[nk()] = v; if ($("sLvlName")) { $("sLvlNo").textContent = v; $("sLvlName").textContent = LVL_NAMES[+v]; $("sTete").src = tete(v, "scene"); } for (const b of document.querySelectorAll("[data-lvl]")) b.setAttribute("aria-checked", b.dataset.lvl === v); };
  for (const b of document.querySelectorAll("[data-lvl]")) b.onclick = e => { e.stopPropagation(); setLvl(b.dataset.lvl); };
  // téléphone : « − » et « + » à la place des dix boutons (ils ne tiennent pas sur une rangée)
  for (const b of document.querySelectorAll("[data-lvs]")) b.onclick = e => { e.stopPropagation(); setLvl(String(Math.min(LVL_MAX, Math.max(1, +$("sLvl").value + +b.dataset.lvs)))); };
  const setSide = s => { if (MODE === "tour") s = "p1"; SIDE = s; for (const x of document.querySelectorAll(".vpad")) x.classList.toggle("act", x.dataset.side === s); };
  // la grille des légendes s'ouvre pour un camp (elle prend la place du mode et de « Commencer »), se ferme au choix
  const V_ = $("mbox").querySelector(".vs");
  const choix = s => {
    const on = !!s && !(MODE === "tour" && s === "cpu");
    if (on) setSide(s);
    V_.classList.toggle("choix", on); $("vChT").textContent = on ? (s === "p1" ? "Ta légende" : "La légende de Sehuy") : "";
    for (const x of document.querySelectorAll(".vpad")) x.setAttribute("aria-expanded", on && x.dataset.side === s);
    if (on) { const t = V_.querySelector(".vtile." + s); if (t) t.scrollIntoView({ block: "nearest" }); }
  };
  $("vChX").onclick = () => choix(null);
  const ouvre = s => choix(V_.classList.contains("choix") && SIDE === s ? null : s);
  for (const x of document.querySelectorAll(".vpad")) {
    x.onclick = e => { if (!e.target.closest("select, button")) ouvre(x.dataset.side); };
    x.onkeydown = e => { if ((e.key === "Enter" || e.key === " ") && e.target === x) { e.preventDefault(); ouvre(x.dataset.side); } };
  }
  const fill = () => {
    const mine = $("sMine").value, opp = $("sOpp").value, lb = last("bf");
    const isG2 = mine === "akali-g2";
    $("sBf").innerHTML = `<option value="">Au hasard (règle 485.5)</option>` + (isG2 ? `<option value="plan"${lb === "plan" ? " selected" : ""}>Choix du plan Gorica (Sigil si LeBlanc prend Windswept, sinon Void Gate)</option>` : "") + deckBfs(mine).map(b => `<option${lb === b ? " selected" : ""}>${esc(b)}</option>`).join("");
    const l1 = deckLegend(mine), l2 = deckLegend(opp);
    for (const [who, lg, rnd] of [["p1", l1, false], ["cpu", l2, RND || MODE === "tour"]]) {
      const P = document.querySelector(".vpad." + who);
      P.classList.toggle("rnd", rnd);
      const va = who === "cpu" ? "" : undefined;   // Sehuy : dessin d'origine, et le cadrage de ce dessin
      P.querySelector(".vpart").setAttribute("style", rnd ? "" : (imgDe(lg, va) ? artHD(lg, va) : hdDe(lg, va) ? `background-image:url('${hdDe(lg, va)}');` : "") + visage(lg, va));   // pas la planche dessous : ce cadrage en montrerait 60 cartes
      P.querySelector(".vpart").textContent = rnd ? "?" : "";
      P.querySelector(".vlg").textContent = rnd ? "Au hasard" : tname(lg || "");
      P.querySelector("select").disabled = rnd; P.querySelector("select").hidden = who === "cpu" && MODE === "tour";
    }
    const sb = k => { const d = engineDeck(k); return d ? (d.sideboard || []).length : 0; };
    const ban = k => { const p = CAT && CAT.presets.find(x => x.key === k); return p && p.ban && p.ban.length ? ` · ⚠ bannies depuis : ${p.ban.join(", ")}` : ""; };
    for (const [who, k, lg] of [["p1", mine, l1], ["cpu", opp, l2]])
      document.querySelector(`.vpad.${who} .vdk`).textContent = who === "cpu" && (RND || MODE === "tour") ? "deck par défaut de la légende tirée" :
        (k === legendDefault(lg) ? "par défaut · " : "") + (sb(k) ? `sideboard ${sb(k)}` : "sans sideboard") + ban(k);
    for (const t of document.querySelectorAll(".vtile")) { t.classList.toggle("p1", t.dataset.leg === l1); t.classList.toggle("cpu", MODE === "tour" ? false : RND ? t.dataset.leg === "?" : t.dataset.leg === l2); }
    $("sPlan").textContent = MODE === "tour" ? "" : RND ? "Sehuy tire une légende au hasard parmi celles qui ont un deck jouable, avec son deck par défaut. Il ne voit pas ta main."
      : `Sehuy joue ${planTxt(l2)} avec l'IA « gagner à tout prix ». Il ne voit pas ta main.`;
  };
  for (const t of document.querySelectorAll(".vtile")) t.onclick = () => {
    if (t.classList.contains("off")) return;
    const lg = t.dataset.leg;
    if (lg === "?") { if (MODE === "tour") return; RND = true; setSide("cpu"); fill(); choix(null); return; }
    if (SIDE === "cpu") { RND = false; setDeck("sOpp", legendDefault(lg)); }
    else { const mineK = legendDecks(lg).filter(k => k.startsWith("my:")); setDeck("sMine", mineK.includes(last("mine")) ? last("mine") : (mineK[0] || legendDefault(lg))); }
    fill(); choix(null);
  };
  $("sMine").onchange = fill; $("sOpp").onchange = () => { RND = false; fill(); };
  if (!$("sMine").value || ($("sMine").selectedOptions[0] && $("sMine").selectedOptions[0].disabled)) setDeck("sMine", "akali-g2");
  if (!$("sOpp").value || ($("sOpp").selectedOptions[0] && $("sOpp").selectedOptions[0].disabled)) setDeck("sOpp", "leblanc-iq5");
  $("bOpenDecks").onclick = () => { closeModal(); openDecks(); };
  $("bStart").onclick = () => {
    if (MODE === "tour") return tourOn() ? tourOpen() : tourStart($("sMine").value, $("sLvl").value, TN);
    store.set("rbt-rnd", RND ? "1" : "");
    if (RND) { const ls = legs.filter(l => legendDecks(l.n).length); const l = ls[Math.floor(Math.random() * ls.length)]; $("sOpp").disabled = false; setDeck("sOpp", legendDefault(l.n)); }
    start();
  };
  setLvl(NIV[nk()]); setTN(TN); setMode(lm);
  VUES = legs.map(l => imgDe(l.n)).filter(Boolean).map(u => { const i = new Image(); i.src = u; return i; });   // grille fermée : ses images sont demandées d'avance
  if (!$("board").querySelector(".half")) $("board").innerHTML = `<div class="loading">Choisis ta légende, celle de Sehuy, puis Commencer.</div>`;
}

