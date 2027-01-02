// ------------------------------------------------------------ menu d'accueil
// Écran d'accueil : point d'entrée de toute la table. Chaque vue (éditeur, nouvelle partie, listes) a un retour au menu.
let READY = false, ENGERR = "", MENUV = "main";
const fmtDate = iso => { try { return new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
function showMenu(view) {
  $("hpop").hidden = true; $("fpop").hidden = true; $("pop").hidden = true; toast("");
  $("deckView").hidden = true;
  $("menu").hidden = false; document.body.classList.add("dkopen"); menuRender(view || "main"); nudge(V);
}
function hideMenu() { VUPREC = ""; histGuard(); $("menu").hidden = true; if ($("deckView").hidden) document.body.classList.remove("dkopen"); nudge(V); }
// ---------- tableau de bord : deck d'entraînement (clé « rbt-train ») et dernière partie
// Aucun deck par défaut : un nouveau joueur choisit sa légende et sa liste (« Choisir mon deck »). La clé suit la forme
// des decks de la table : « my:<id> » pour un deck de l'éditeur, sinon la clé d'une liste de tournoi.
let PICKLG = "";
function trainKey() {
  const k = store.get("rbt-train"); if (!k) return null;
  if (k.startsWith("my:")) return MYDECKS[k.slice(3)] ? k : (CAT ? null : k);
  return !CAT || CAT.presets.some(p => p.key === k) ? k : null;
}
function trainOK(k) {
  if (!k || !CAT || !T) return false;
  if (k.startsWith("my:")) { const d = MYDECKS[k.slice(3)]; return !!d && deckOK(d); }
  const p = CAT.presets.find(x => x.key === k); return !!p && presetOK(p);
}
function trainName(k) {
  if (k.startsWith("my:")) { const d = MYDECKS[k.slice(3)]; return d ? d.name : "deck introuvable"; }
  const p = CAT && CAT.presets.find(x => x.key === k); return p ? presetLabel(p, false) : k;
}
// Une partie contre l'IA a-t-elle été jouée avec ce deck ? REC.mine = la clé d'une liste, ou le deck de l'éditeur en JSON.
function gameWith(g, k) {
  if (!g || g.duel || g.kind === "duel" || !g.mine) return false;
  if (!k.startsWith("my:")) return g.mine === k;
  const d = MYDECKS[k.slice(3)]; if (!d || g.mine[0] !== "{") return false;
  try { const x = JSON.parse(g.mine); return (x.name === d.name || (d.aka || []).includes(x.name)) && x.legend === d.legend; } catch (e) { return false; }
}
function dashDeckHTML(dis) {
  const k = trainKey();
  if (!k) return `<section class="dcard deckc none"><div class="dinfo"><h2>Aucun deck choisi</h2>
    <div class="acts"><button class="main" data-m="pick"${dis}>Choisir mon deck</button><button data-m="deck"${dis}>Créer mon deck</button></div></div></section>`;
  const lg = CAT ? deckLegend(k) : "", ok = trainOK(k);
  return `<section class="dcard deckc"><div class="dart vpart" style="${lg ? artHD(lg) : ""}" aria-hidden="true"></div><div class="dinfo">
    <h2>${esc(CAT ? trainName(k) : "Chargement…")}</h2><div class="small">${esc(lg || "")}</div>
    <div class="dbil" id="dBil"></div>
    ${CAT && !ok ? `<div class="small" style="color:#f0a35b">Ce deck n'est pas jouable en l'état (cartes non modélisées ou deck incomplet).</div>` : ""}
    ${banTag(deckKeyBans(k))}
    <div class="acts"><button data-m="pick"${dis}>Changer</button>${k.startsWith("my:") ? `<button data-edit="${esc(k.slice(3))}"${dis}>Modifier</button>` : ""}</div></div></section>`;
}
function dashLastHTML(inGame, dis, gs) {
  if (inGame) return `<div class="dtag">Partie en cours</div><h3>Tour ${V.st.t} · ${V.st.pts[0]}-${V.st.pts[1]}</h3><div class="small astuce">Partie en pause sur la table.</div><div class="acts"><button class="main" data-m="resume"${dis}>Reprendre</button>${canConcede() ? `<button data-m="concede"${dis}>Concéder</button>` : ""}</div>`;
  // tournoi en cours : sa ligne, entre deux rondes comme entre deux manches
  const to = tourOn(), rd = to && to.r.findIndex(r => !r.res), rt = to && `Ronde ${(rd < 0 ? to.r.length : rd) + 1} sur ${to.n}`;
  const tHTML = to && `<div class="dtag">Tournoi en cours</div><h3>${rt} · ${tourN(to, "w")}-${tourN(to, "l")}</h3><div class="small">${esc((to.deck && to.deck.name) || "")}</div><div class="acts"><button class="main" data-m="tour"${dis}>Continuer</button>${V ? `<button data-m="resume"${dis}>Revoir la table</button>` : ""}</div>`;
  if (V && to) return tHTML;
  if (V) return `<div class="dtag">Dernière partie</div><h3>${V.conceded ? "Concédée" : V.winner === 0 ? "Victoire" : V.winner === 1 ? "Défaite" : "Partie nulle"} ${V.st.pts[0]}-${V.st.pts[1]}</h3><div class="small">Tour ${V.st.t}. Elle est encore sur la table.</div><div class="acts"><button data-m="resume"${dis}>Revoir la table</button></div>`;
  const g = (gs || []).filter(x => x.result && !x.ex && !x.duel && x.kind !== "duel").sort((a, b) => String(b.updated || b.started || "").localeCompare(String(a.updated || a.started || "")))[0];
  const it = interrupted(gs)[0];   // partie ou match à continuer : proposé s'il est plus récent que la dernière partie finie
  if (it && (!g || it.at > String(g.updated || g.started || "") || (it.m && g.match && g.match.id === it.m.id))) { const x = it.g, m = it.m, n = x ? x.names || ["Toi", "IA"] : null;
    return x ? `<div class="dtag">Partie interrompue</div><h3>Tour ${esc(x.turn || "?")} · ${esc((x.pts || []).join("-"))}</h3><div class="small">${esc(n[0])} contre ${esc(n[1])}${x.match && x.match.mode === "bo3" ? ` · BO3 manche ${esc(x.match.game)}` : ""} · ${esc(fmtDate(x.updated || x.started))}</div>
      <div class="acts"><button class="main" data-rs="${esc(x.id)}"${dis}>Continuer</button>${to && !(x.match && x.match.tour) ? `<button data-m="tour"${dis}>Tournoi</button>` : ""}</div>`
      : `<div class="dtag">Match interrompu</div><h3>BO3 · ${esc(scoreTxt(m.st.wins))}</h3><div class="small">Manche ${esc(m.cur.game)} terminée · ${esc(fmtDate(m.updated))}</div>
      <div class="acts"><button class="main" data-rm="${esc(m.id)}"${dis}>Continuer</button>${to && !m.tour ? `<button data-m="tour"${dis}>Tournoi</button>` : ""}</div>`; }
  if (to) return tHTML;
  if (g) { const r = g.result, n = g.names || ["Toi", "IA"];
    return `<div class="dtag">Dernière partie</div><h3>${r.conceded ? "Concédée" : r.winner === 0 ? "Victoire" : r.winner === 1 ? "Défaite" : "Nulle"} ${esc((r.pts || []).join("-"))}</h3><div class="small">${esc(n[0])} contre ${esc(n[1])} · tour ${esc(r.turn || "?")} · ${esc(fmtDate(g.updated || g.started))}</div>
      <div class="acts">${Array.isArray(g.moves) ? `<button data-rp="${esc(g.id)}"${dis} title="Revoir coup par coup">Revoir</button>` : `<button data-m="games"${dis}>Toutes mes parties</button>`}</div>`; }
  return `<div class="dtag">Dernière partie</div><h3>Pas encore de partie</h3><div class="small astuce">${gs ? "Le tutoriel apprend les bases en une dizaine de minutes." : "Chargement de tes parties…"}</div><div class="acts"><button data-m="learn"${dis}>Apprendre à jouer</button></div>`;
}
async function dashGames() {
  const gs = await fetchGames();
  if (MENUV !== "main" || $("menu").hidden || !$("dLast")) return;
  const inGame = V && (V.winner === null || V.winner === undefined);
  $("dLast").innerHTML = dashLastHTML(inGame, READY ? "" : " disabled", gs || []);
  const k = trainKey(), bil = $("dBil");
  if (!k || !bil || !gs) return;
  const mine = withSummaries(gs).filter(g => g.result && !g.imp && !g.ex && gameWith(g, k)), w = mine.filter(g => g.result.winner === 0).length, l = mine.filter(g => g.result.winner === 1).length;
  bil.textContent = mine.length ? `${w} victoire${w > 1 ? "s" : ""}, ${l} défaite${l > 1 ? "s" : ""}` : "Pas encore de partie finie avec ce deck.";
}
// Choix du deck d'entraînement : la grille des légendes, puis les listes de la légende touchée (tes decks, puis les
// listes de tournoi, la conseillée en tête). Une liste qui n'est pas jouable est affichée grisée.
function pickHTML(back) {
  if (!CAT) return `<div class="menuin msub">${back}<h2>Choisir mon deck</h2><div class="mcard">Chargement des légendes…</div></div>`;
  const legs = CAT.legends.slice().sort((x, y) => x.n.localeCompare(y.n));
  const tiles = legs.map(l => { const on = legendDecks(l.n).length > 0 || Object.values(MYDECKS).some(d => d.legend === l.n);
    return `<button class="vtile${on ? "" : " off"}${PICKLG === l.n ? " sel" : ""}" data-pleg="${esc(l.n)}"${on ? "" : ` aria-disabled="true"`} title="${esc(l.n)}" aria-label="${esc(l.n)}${on ? "" : " (pas encore de deck)"}"><span class="vart" style="${tileArt(l.n)}"></span><span class="vnm">${esc(tname(l.n, true))}</span>${on ? "" : `<span class="vlock">bientôt</span>`}</button>`; }).join("");
  let list = `<div class="mcard small">Touche une légende pour voir ses decks.</div>`;
  if (PICKLG) {
    const cur = trainKey(), dk = legendDefault(PICKLG);
    const row = (k, t, d, ok) => `<button class="pligne${cur === k ? " on" : ""}" data-pick="${esc(k)}"${ok ? "" : " disabled"}><span class="t">${esc(t)}</span><span class="small">${d}</span>${cur === k ? `<span class="pon">Choisi ✓</span>` : ""}</button>`;
    const mine = Object.values(MYDECKS).filter(d => d.legend === PICKLG).sort((a, b) => a.name.localeCompare(b.name))
      .map(d => row("my:" + d.id, d.name, "mon deck · " + (deckOK(d) ? "jouable" : "pas encore jouable") + banTag(deckBans(d)), deckOK(d)));
    const pre = CAT.presets.filter(p => p.deck.legend === PICKLG).sort((a, b) => (b.key === dk) - (a.key === dk))
      .map(p => { const ok = presetOK(p); return row(p.key, presetLabel(p, false), (p.key === dk ? "★ liste conseillée · " : "") + "liste de tournoi" + ((p.deck.sideboard || []).length ? ", sideboard " + p.deck.sideboard.length : "") + (ok ? "" : " · pas encore jouable") + banTag(p.ban), ok); });
    list = `<h3>${esc(PICKLG)}</h3>` + [...mine, ...pre].join("");
  }
  return `<div class="menuin msub pick">${back}<div class="ptete"><h2>Choisir mon deck</h2><button class="plat" data-m="deck">Créer un deck</button></div>
    <div class="pcols"><div class="roster" role="group" aria-label="Légendes">${tiles}</div><div class="plistes">${list}</div></div></div>`;
}
function menuRender(view) {
  MENUV = view || "main";
  const M = $("menu"); if (!M) return;
  if (MENUV !== "main") histGuard();
  // retour : seulement pour les écrans rangés sous un autre (PARENT) ; les autres sont dans la navigation (client.js)
  const pa = PARENT[MENUV], back = pa ? `<button class="mback" data-m="${pa[0]}">← ${pa[1]}</button>` : "";
  const dis = READY ? "" : " disabled";
  let h = "";
  if (MENUV === "main") {
    const inGame = V && (V.winner === null || V.winner === undefined);
    const en = I18N.lang === "en";
    const b = (id, t, cls = "") => `<button class="mitem ${cls}" data-m="${id}"${dis}>${t}</button>`;
    h = `<div class="accin"><div class="accfond" aria-hidden="true" style="--sehuy:url(${tete(store.get("rbt-niv"), "menu")})"></div><h1>Riftbound <br>Observatory</h1>
      <div class="mstat${ENGERR ? " err" : ""}" id="mstat">${ENGERR ? "Le moteur n'a pas pu se charger : " + esc(ENGERR) + ". Recharge la page." : READY ? "" : "Chargement du moteur de jeu…"}</div>
      ${dashDeckHTML(dis)}<div class="accjouer">${b("new", "Jouer", "go").replace("<button", CAT && trainOK(trainKey()) ? `<button data-train="1"` : "<button").replace("</button>", `<img class="sehuy sgo" src="${tete(store.get("rbt-niv"), "tete")}" alt=""></button>`)}${DU && DU.st ? b("duel", "Retour au duel", "ami hot").replace("<button", `<button title="Room ${esc(DU.code)} contre ${esc(DU.names[OPP()] || "ton ami")}."`) : b("friend", "Contre un ami", "ami")}</div>
      <div class="dash"><section class="dcard lastc" id="dLast">${dashLastHTML(inGame, dis)}</section></div>
      <div class="foot"><button class="mlang" data-lang="${en ? "fr" : "en"}" lang="${en ? "fr" : "en"}">${en ? "Français" : "English"}</button></div></div>`;
  } else if (MENUV === "pick") {
    h = pickHTML(back);
  } else if (MENUV === "help") {
    h = `<div class="menuin msub">${back}<h2>Aide : règles de la table</h2><div class="mcard"><ol class="mhelp">
      <li><b>Débutant ?</b> « Tutoriel » (menu) : une partie guidée en 6 défis.</li>
      <li><b>But.</b> Marquer les points de victoire avant Sehuy en contrôlant les battlefields. Le moteur applique les Core Rules complètes ; une même donne donne toujours la même partie.</li>
      <li><b>Jouer.</b> Touche une carte à cadre vert pour voir ses actions (une carte qui ne se joue que d'une façon, sans coût en puissance, part au premier toucher : réglage « Jouer en un clic »), ou glisse-la vers sa zone ou sa cible. Les questions (cibles, effets optionnels, mulligan) s'affichent sur le plateau.</li>
      <li><b>Au téléphone.</b> Touche une carte : ses zones et ses cibles s'allument, touche l'une d'elles pour jouer. Pour attaquer à plusieurs, touche tes unités (ou « Toutes »), puis le battlefield. Appui long sur une carte : la lire.</li>
      <li><b>Fin de tour.</b> Le bouton doré termine ton tour ; en réaction ou en showdown il devient « Passer ». Raccourci : barre d'espace, qui répond aussi « Oui » aux questions oui / non (« Utiliser cet effet ? »).</li>
      <li><b>Reprendre.</b> « ↶ Reprendre » (touche Retour arrière) annule ton dernier coup, autant de fois que tu veux. En duel, seulement tant que tu n'as pas passé le focus : ni après « Passer » ou « Terminer le tour », ni une fois que ton ami a joué. En tournoi, un seul coup, avec la même limite.</li>
      <li><b>Conseil.</b> Le bouton « Conseil » fait la moyenne de 8 calculs de l'IA la plus haute de la table (la fin de ton tour, puis la réponse adverse) : l'écart est en points de chances de gagner, le ± est son erreur type ; sous 2 erreurs types, deux coups ne sont pas départagés.</li>
      <li><b>Sehuy.</b> C'est l'IA de la table, ton adversaire. Il ne voit pas ta main. Onze niveaux, une étoile par niveau jusqu'au 10 : de 1 à 5 il se trompe exprès, de moins en moins ; 6 est son jeu normal ; 7 et 8 il calcule de plus en plus, et répond plus lentement ; du niveau 9 au 11, il a appris en jouant contre lui-même, de plus en plus longtemps, et le 11 réfléchit plus loin. Flèches corail : ses derniers coups.</li>
      <li><b>Raccourcis et recherche.</b> Touche « ? » : la liste des raccourcis (J journal, C conseil, Entrée valider, chiffres 1 à 9 pour choisir une réponse). Ctrl+K ou le bouton ⌕ : chercher n'importe quelle carte et la lire. Clic droit sur une carte : sa fiche en grand.</li>
      <li><b>Journal et défausse.</b> Le bouton Journal ouvre l'historique ; touche une défausse pour voir son contenu.</li>
      <li><b>Decks.</b> Seules les cartes modélisées par le moteur sont jouables ; les autres sont grisées (« à modéliser »).</li>
      <li><b>Jouer avec un ami.</b> L'un crée une room (BO1 ou BO3) et donne le code ou le lien ; l'autre le tape dans « Rejoindre ». Pas de conseil en duel ; « Reprendre » tant que tu gardes la main. Si l'invité recharge sa page, la partie reprend où elle en était ; si l'hôte ferme la sienne, la room est perdue.</li>
      <li><b>Donne.</b> Même numéro de donne = même partie. Laisse vide pour une donne au hasard.</li></ol></div></div>`;
  } else if (MENUV === "train") {
    h = trainHTML(dis);
  } else if (MENUV === "reglages") {
    $("sonPop").hidden = true; $("sonPop").innerHTML = "";   // mêmes identifiants
    h = reglagesHTML(dis);
  } else if (MENUV === "compte") {
    h = compteHTML(back);
  } else if (MENUV === "cards") {
    h = cardsHTML();
  } else if (MENUV === "mydecks") {
    h = mydecksHTML(back);
  } else if (MENUV === "save") {
    h = bkHTML(back);
  } else if (MENUV === "friend") {
    h = friendHTML(back);
  } else if (MENUV === "games") {
    h = `<div class="menuin msub">${back}<div class="ptete"><h2>Mes parties</h2><div class="ptabs"><button data-m="games" aria-pressed="true">Mes parties</button><button data-m="bilan" aria-pressed="false">Bilan</button></div></div><div class="mcard" id="gamesBox">Chargement…</div></div>`;
  } else if (MENUV === "bilan") {
    h = `<div class="menuin msub"><div class="ptete"><h2>Bilan</h2><div class="ptabs"><button data-m="games" aria-pressed="false">Mes parties</button><button data-m="bilan" aria-pressed="true">Bilan</button></div></div><div id="bilBox"><div class="mcard">Chargement…</div></div></div>`;
  } else if (MENUV === "puz") {
    h = `<div class="menuin msub">${back}<h2>Exercices</h2><div id="pzBox"><div class="mcard">Chargement…</div></div></div>`;
  }
  M.innerHTML = h; M.classList.toggle("accueil", MENUV === "main"); M.classList.toggle("cartes", MENUV === "cards"); railRender();
  M.scrollTop = 0; entree(M.querySelector(".accin > .deckc") ? null : M.firstElementChild, MENUV);
  if ((MENUV === "main" || MENUV === "pick") && READY && !CAT) loadCatalog().then(() => { if (CAT && (MENUV === "main" || MENUV === "pick") && !$("menu").hidden) menuRender(MENUV); });
  if (MENUV === "main" && READY) dashGames();
  if (MENUV === "cards") cardsWire();
  if (MENUV === "games") loadGames();
  if (MENUV === "bilan") bilanLoad();
  if (MENUV === "puz") pzLoad();
  if (MENUV === "save") bkWire();
  if (MENUV === "compte") compteWire();
  if (MENUV === "friend") friendWire();
  if ($("mdSort")) $("mdSort").onchange = e => { store.set("rbt-decksort", e.target.value); menuRender("mydecks"); };
}
// Parties enregistrées (base claude.ai si elle existe, sinon ce navigateur) ; null si la lecture échoue.
async function fetchGames() {
  const db = await dbh();
  let gs;
  if (LIVEG) await liveFlush();   // copie de secours pas encore rangée (stockage plein ?) : nouvel essai
  if (db) { try { const qs = await db.collection("games").get(); gs = qs.docs.map(d => d.data()).filter(x => x && x.id); } catch (e) { return null; } }
  else gs = Object.values(localGames());
  liveMerge(gs);
  window.__GAMES = gs; fetchGames.local = !db;
  return gs;
}
// Filtres de « Mes parties » (2026-12-21), gardés tant que la page est ouverte ; GF.back : partie à remettre à l'écran en
// revenant d'un replay.
const GF = { opp: "", res: "", mk: false, back: null };
const gfRes = g => { const r = g.result, me = g.duel ? g.duel.me : 0; return !r ? "run" : r.winner === me ? "win" : r.winner === 1 - me ? "loss" : "draw"; };
const gfOpp = g => (g.names || ["Toi", "IA"])[1];
const gfKeep = g => (!GF.opp || gfOpp(g) === GF.opp) && (!GF.res || gfRes(g) === GF.res) && (!GF.mk || gameFlags(g) > 0 || gameNotes(g.id).length > 0);
function gfHTML(gs, n) {
  const o = (v, t, cur, raw) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}${raw ? " data-raw" : ""}>${esc(t)}</option>`;
  const opps = [...new Set(gs.map(gfOpp))].sort((a, b) => String(a).localeCompare(String(b)));
  if (GF.opp && !opps.includes(GF.opp)) opps.push(GF.opp);
  return `<div class="mcard gfil" id="gfBar"><select data-gf="opp" aria-label="Adversaire">${o("", "Tous les adversaires", GF.opp)}${opps.map(x => o(x, x, GF.opp, 1)).join("")}</select>
    <select data-gf="res" aria-label="Résultat">${[["", "Tous les résultats"], ["win", "Victoires"], ["loss", "Défaites"], ["draw", "Nulles"], ["run", "En cours"]].map(([v, t]) => o(v, t, GF.res)).join("")}</select>
    <label><input type="checkbox" data-gf="mk"${GF.mk ? " checked" : ""}>Avec marques ou notes</label>${GF.opp || GF.res || GF.mk ? `<span class="small" id="gfN">${n} sur ${gs.length}</span>` : ""}<span class="gtot">${["win", "loss"].map(k => [k, gs.filter(gfKeep).filter(g => gfRes(g) === k).length]).map(([k, x]) => k === "win" ? `<b class="me">${x} V</b>` : `<b class="op">${x} D</b>`).join(" ")}</span></div>`;
}
function gameMarksHTML(g) {
  const f = gameFlags(g), n = gameNotes(g.id).length; if (!f && !n) return "";
  return `<div class="gmk">${f ? `<span title="Erreurs de Sehuy marquées">⚑ ${f}</span>` : ""}${f && n ? " · " : ""}${n ? `<span title="Tes notes">✎ ${n}</span>` : ""}</div>`;
}
function gameExHTML(g) {
  const s = pzStore()[g.id], n = s ? (s.items || []).length : 0;
  if (!(g.moves || []).some(m => m[0] === "act")) return "";
  return `<button data-gex="${esc(g.id)}"${READY ? "" : " disabled"} title="${s ? "Voir les exercices de cette partie" : "Chercher des exercices dans cette partie"}">Exercices${n ? ` (${n})` : ""}</button>`;
}
$("menu").addEventListener("change", e => { if (e.target.dataset.bilv !== undefined) { BILVER = e.target.value; return bilanLoad(); } const t = e.target.closest("[data-gf]"); if (!t) return; GF[t.dataset.gf] = t.type === "checkbox" ? t.checked : t.value; loadGames(); });
$("menu").addEventListener("click", async e => {
  const t = e.target.closest("[data-gfx],[data-gex],[data-bilp]"); if (!t || t.disabled) return;
  if (t.dataset.gfx) { GF.opp = GF.res = ""; GF.mk = false; return loadGames(); }
  if (t.dataset.bilp) { BILPER = +t.dataset.bilp; return bilanLoad(); }
  const id = t.dataset.gex, g = (window.__GAMES || []).find(x => x.id === id); if (!g) return;
  if (!pzStore()[id]) { await pzScan(g); if (!pzStore()[id]) return; }   // analyse impossible : on reste sur la liste
  PZGO = id; menuRender("puz");
});
let PZGO = null;   // partie à montrer en ouvrant « Exercices »
async function loadGames() {
  const box = $("gamesBox"); if (!box) return;
  const gs = await fetchGames();
  if (!gs) { box.className = "mcard warn"; box.textContent = "Lecture des parties impossible pour l'instant."; return; }
  const local = fetchGames.local;
  if (MENUV !== "games" || !$("gamesBox")) return;
  gs.sort((a, b) => String(b.updated || b.started || "").localeCompare(String(a.updated || a.started || "")));
  const ids = new Set(gs.map(g => g.id)), oldN = Object.keys(localBilan()).filter(id => !ids.has(id)).length;
  const limit = local && (oldN || gs.length >= 50) ? `<div class="mcard small" id="gamesLimit"><span>Seules les ${LOCAL_MAX} parties les plus récentes gardent leur détail (Revoir). Télécharge celles que tu veux conserver.</span>${oldN ? ` <span>Parties plus anciennes, résultat seul (il compte dans le Bilan) : ${oldN}.</span>` : ""}</div>` : "";
  const btw = matchBetween(gs);   // BO3 arrêtés entre deux manches
  const shown = gs.filter(gfKeep);
  const html = gs.length && !shown.length ? `<div class="mcard row" id="gfNone"><div class="grow">Aucune partie ne correspond à ces filtres.</div><button data-gfx="1">Effacer les filtres</button></div>` : gs.length ? shown.slice(0, 60).map(g => { const r = g.result;
    const canRp = !g.duel && g.kind !== "duel" && Array.isArray(g.moves);
    return partieHTML(g, `${canResume(g) ? `<button class="go" data-rs="${esc(g.id)}">Continuer</button>` : r && g.match && btw.some(m => m.id === g.match.id && m.cur.game === g.match.game) ? `<button class="go" data-rm="${esc(g.match.id)}">Manche suivante</button>` : ""}${canRp && r ? `<button class="ganal" data-rv="${esc(g.id)}">Analyser</button>` : ""}${canRp ? `<button class="grv" data-rp="${esc(g.id)}" title="Revoir coup par coup">Revoir</button>` : ""}${plus(`${canRp && r ? `<button class="ganal2" data-rv="${esc(g.id)}">Analyser la partie</button>` : ""}${canRp ? `<button data-sh="${esc(g.id)}" title="Partager par un lien" aria-label="Partager par un lien">Partager</button>` : ""}${canRp && !g.ex ? gameExHTML(g) : ""}<button data-dl="${esc(g.id)}" title="Télécharger cette partie" aria-label="Télécharger cette partie">Télécharger</button>`)}`); }).join("")
    : `<div class="mcard row" id="gamesNone"><div class="grow"><div class="t">Aucune partie enregistrée pour l'instant</div><div class="small">Tes parties s'enregistrent ici. Tu peux les revoir coup par coup, y écrire des notes et en tirer des exercices.</div></div><button class="go" data-m="new">Nouvelle partie</button></div>`;
  const head = (gs.length ? `<div class="mcard row"><div class="grow"><div class="t">${gs.length} partie${gs.length > 1 ? "s" : ""}${local ? " gardée" + (gs.length > 1 ? "s" : "") + " dans ce navigateur" : ""}</div>
    <div class="small">${window.RB_PC ? "Rangées sur ce PC, dans le dossier « Riftbound PC », « parties » : rien à télécharger." : "Télécharge-les pour les garder, les rouvrir ailleurs ou les faire analyser."}</div></div>
    <button id="bDlGames">Tout télécharger</button></div>` : "") +
    `<div class="mcard row" id="gamesDrop"><div class="grow"><div class="t">Rouvrir une partie téléchargée</div>
    <div class="small">Choisis un fichier de partie (.json) ou dépose-le ici. Elle s'ajoute à la liste, marquée « importée », et ne compte pas dans ton bilan.</div></div>
    <button id="bImpGames">Ouvrir un fichier</button><input type="file" id="fImpGames" accept=".json,application/json" hidden></div>`;
  $("gamesBox").outerHTML = `<div id="gamesBox" class="gbox">${(gs.length ? gfHTML(gs, shown.length) + `<div class="glist2">${html}</div>` : html) + `<div class="gpied">${limit + head}</div>`}</div>`;
  if (GF.back) { const el = [...$("menu").querySelectorAll("[data-rp]")].find(x => x.dataset.rp === GF.back); GF.back = null; if (el) el.closest(".mcard").scrollIntoView({ block: "center" }); }
  const dl = $("bDlGames"); if (dl) dl.addEventListener("click", () => downloadGames((window.__GAMES || []).filter(g => !g.ex)));
  $("bImpGames").addEventListener("click", () => $("fImpGames").click());
  $("fImpGames").addEventListener("change", e => { if (e.target.files[0]) importGames(e.target.files[0]); });
}
