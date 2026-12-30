// ------------------------------------------------------------ enregistrement des parties
// Chaque partie est gardée dans la base de la page (collection "games") : réglages, suite exacte de tes choix (le moteur
// est déterministe, la partie se rejoue à l'identique hors de la page), journal affiché et résultat. Claude les relit
// pour apprendre de tes parties. Sans base (hors claude.ai, déconnecté), la table marche pareil, sans enregistrer.
const PAGE_VER = "v11";
// Construction de la page (build.sh) : commit du dépôt et version du moteur. train_games.py rejoue chaque partie avec
// exactement ce moteur (git archive de ce commit), même après des changements du moteur.
const BUILD = /*BUILD*/{ version: null, commit: null, engine: null };
let REC = null, recT = 0, DBP = null;
function dbh() { if (!DBP) DBP = (window.claude && claude.use ? claude.use("db") : Promise.resolve(null)).catch(() => null); return DBP; }
function chip(txt, cls) { const c = $("saveChip"); c.hidden = !txt; c.textContent = txt || ""; c.title = txt || ""; c.className = "savechip " + (cls || ""); }
let lastAIlab = null;   // dernier coup de l'IA (texte), gardé jusqu'au suivant : c'est lui que « Erreur de l'IA » marque
function recStart(meta, bf, first, lvl, mine, opp) {
  lastAIlab = null;
  REC = { id: Date.now().toString(36) + "-" + meta.seed, ver: PAGE_VER, seed: meta.seed, bf: bf || null, first: first === "" ? null : +first,
    mine: mine || null, opp: opp || null, names: meta.names,
    level: +lvl, lvs: 10, regles: meta.regles, bfs: meta.bf, whoFirst: meta.first, started: new Date().toISOString(), moves: [], result: null, du: 0,
    commit: BUILD.commit, engine: BUILD.engine };
  if (window.RB_PC) REC.tm = [];
  recDuree(true); chip("");
}
// Version PC (riftbound/pc/serveur.py, window.RB_PC) : « tm », un nombre par coup de « moves », millisecondes écoulées depuis
// que la table t'a rendu la main (animations et coups de l'IA non comptés ; une pause loin du PC est comptée ; null : coup
// repris d'une autre partie, « Jouer d'ici » ; un coup joué tout seul vaut 0).
let handT = 0;
function recMove(m) {
  if (!REC) return;
  if (window.RB_PC && REC.tm) { while (REC.tm.length < REC.moves.length) REC.tm.push(null); REC.tm.push(Math.max(0, Date.now() - handT)); }
  REC.moves.push(m); recDuree();
  recLive(); recSave(false);
}
// Coups de l'IA (2026-10-28, champ « ai » : train.ai_script) : rejeu fidèle même après un changement de l'IA, et position
// exacte des coups marqués « Erreur de l'IA ». fresh = false (page qui se ferme) : pas d'appel au moteur, dernier script connu.
function recSave(now, fresh = true) {
  if (!REC || exIdle()) return;
  clearTimeout(recT);
  if (!now) { recT = setTimeout(() => recSave(true), 2500); return; }
  const rec = REC;   // la partie visée est figée ici : un enregistrement tardif ne doit pas atterrir sous l'id de la partie suivante
  const body = { ...REC, mc: REC.result ? undefined : campsDe(LOG), updated: new Date().toISOString(), turn: V ? V.st.t : 0, pts: V ? V.st.pts : [0, 0],
    log: LOG.map(([ind, t]) => (ind ? "  " : "") + t).slice(-2500) };
  if (!fresh || !T || DU || RP) return recWrite(rec, body);
  J(T.ai_script()).then(r => {
    // seulement le script de cette partie (la manche suivante d'un BO3 peut déjà être lancée dans le moteur)
    if (r && r.seed === rec.seed && Array.isArray(r.ai)) { rec.ai = r.ai; body.ai = r.ai; }
  }, () => {})
    .then(() => recWrite(rec, body));
}
function recWrite(rec, body) {
  if (body.result && Array.isArray(body.ai)) body.ai = body.ai.map(e => e.length > 4 ? e.slice(0, 4) : e);   // partie finie : la mémoire de l'IA ne sert plus
  dbh().then(db => {
    if (!db) { chip(localSave(body) ? "Partie gardée dans ce navigateur" : "Partie non enregistrée", localSave.ok ? "ok" : "off");
      if (!localSave.ok && recWrite.warned !== rec.id) { recWrite.warned = rec.id; toast("Stockage plein : cette partie n'est pas enregistrée."); }
      return; }
    return db.collection("games").doc(rec.id).set(body).then(() => REC === rec && chip(rec.result ? "Partie enregistrée ✓" : "Enregistrement ✓", "ok"))
      .catch(e => REC === rec && chip(e && e.code === "quota_exceeded" ? "Stockage plein" : "Partie non enregistrée", "off"));
  });
}
// Hors claude.ai (GitHub Pages) : les parties sont gardées dans le navigateur (localStorage, sans le journal pour tenir
// dans la place : le rejeu se vérifie par le résultat), puis téléchargées depuis « Mes parties » pour être déposées
// dans le dépôt (riftbound/train/games/games/), où le workflow « Apprentissage » les analyse.
const LOCAL_GAMES = "rbt-games", LOCAL_MAX = 60;
function localGames() { try { return JSON.parse(store.get(LOCAL_GAMES) || "{}"); } catch (e) { return {}; } }
// Écriture qui dit si elle a réussi (store.set avale l'erreur « stockage plein ») : jamais de succès annoncé à tort (2026-12-21).
function stSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
const isObj = o => !!o && typeof o === "object" && !Array.isArray(o);
const jsonObj = s => { try { const o = JSON.parse(s || "{}"); return isObj(o) ? o : {}; } catch (e) { return {}; } };
// Art choisi par le joueur (alternatif, overnumbered, signé, promo ; alt/index.json, arts.py), gardé dans le navigateur. Le moteur n'en sait
// rien, et les cartes de l'adversaire gardent toujours leur dessin d'origine. Deux clés :
// - rbt-arts { nom : fichier } : toutes tes cartes de ce nom (page Cartes ; légendes, battlefields et jetons) ;
// - rbt-arts-ex { id du deck : { nom : [fichier, "" (dessin d'origine) ou null (suit rbt-arts)] } } : UN exemplaire, par sa place parmi
//   ses homonymes du deck (champion choisi, puis deck principal, puis sideboard).
// Repère « ex » d'une carte affichée (data-ex) : "x" = à l'adversaire, "place|id du deck" = cet exemplaire, absent = toutes tes cartes.
let ARTS = jsonObj(store.get("rbt-arts")), EXBRUT = null, EXLU = {};
const artsEx = () => { const s = store.get("rbt-arts-ex") || ""; if (s !== EXBRUT) { EXBRUT = s; EXLU = jsonObj(s); } return EXLU; };
// art demandé par un repère : un fichier, "" = le dessin d'origine, undefined = le choix valable pour toutes tes cartes
function artEx(n, ex) {
  if (!ex) return undefined;
  if (ex === "x") return "";
  if (ex[0] === "=") ex = ex.slice(1);   // exSans
  const i = ex.indexOf("|"), l = (artsEx()[ex.slice(i + 1)] || {})[n], v = Array.isArray(l) ? l[+ex.slice(0, i)] : null;
  return typeof v === "string" ? v : undefined;
}
const altDe = (n, a = Object.hasOwn(ARTS, n) ? ARTS[n] : "") => (ALT[n] || []).some(v => v[0] === a) ? `alt/${a}.webp` : null;
const imgDe = (n, a) => altDe(n, a) || IMG[n] || null;
// Choix d'un deck copiés vers un autre identifiant (enregistré sous un nouveau nom) ; sans source, ceux de `to` sont effacés.
function exCopie(from, to, ote) {
  const o = { ...artsEx() }, src = from !== null && o[from];
  if (src) o[to] = JSON.parse(JSON.stringify(src)); else if (o[to]) delete o[to]; else return;
  if (ote) delete o[from];
  stSet("rbt-arts-ex", JSON.stringify(o));
}
// Suivi d'affichage, hors de META : META est l'état de la partie, comparé tel quel à la reprise (verif_reprise).
const PARTIES = new WeakMap(), artsJeu = () => (META && PARTIES.get(META)) || null;
// Exemplaires d'une partie : uid du moteur → joueur, nom, place. Les objets sont créés dans cet ordre (Game::new_player, rust/src/game.rs) :
// légende, deck, champion, runes ; joueur 0 puis joueur 1. key : clé de ton deck ; a, b : decks des joueurs 0 et 1 (clé ou JSON).
function artsPartie(key, a, b) {
  const lis = d => d ? (d[0] === "{" ? jsonObj(d) : engineDeck(d)) : null, D = [lis(a), lis(b)], m = new Map(); let u = 0;
  if (!D.every(d => d && Array.isArray(d.main) && Array.isArray(d.runes))) return null;
  if (!key) key = [a, b][MEP][0] === "{" ? null : [a, b][MEP];   // partie enregistrée avant ce suivi
  D.forEach((d, p) => {
    const vu = {}, pose = n => { const k = vu[n] === undefined ? (n === d.champion ? 1 : 0) : vu[n]; vu[n] = k + 1; m.set(++u, { p, n, k }); };
    m.set(++u, { p, n: d.legend }); d.main.forEach(pose);
    if (d.champion) m.set(++u, { p, n: d.champion, k: 0 });
    d.runes.forEach(pose);
  });
  return { id: key ? key.replace(/^my:/, "") : null, m, vu: new Map(), att: new Map() };
}
// repère d'une carte de la partie ; c : son contrôleur, qui sert pour un jeton ou une carte inconnue
function exU(u, n, c) {
  const X = artsJeu(), o = X && X.m.get(+u);
  if (!o) return c === MEP ? undefined : "x";
  return o.p !== MEP ? "x" : X.id === null || o.k === undefined || o.n !== n ? undefined : o.k + "|" + X.id;
}
// Carte à toi dont le moteur ne donne que le nom (mulligan, cartes regardées, dessus du deck) : l'art de ses exemplaires du deck s'ils ont tous le
// même, sinon le choix pour toutes tes cartes. « = » : sert à l'affichage, sa fiche ne règle pas un exemplaire précis.
function exSans(n) {
  const X = artsJeu(); if (!X || X.id === null || !ALT[n]) return undefined;
  const L = [...X.m].filter(([, o]) => o.p === MEP && o.n === n && o.k !== undefined), M = L.length > 1 ? L.filter(([, o]) => !(V && V.st.p[MEP].champ.includes(n) && o.k === 0)) : L;
  const R = M.map(([u]) => exU(u, n, MEP));
  return !R.length || R.some(x => artEx(n, x) !== artEx(n, R[0])) ? undefined : (R.length > 1 ? "=" : "") + R[0];
}
// Équipements attachés : le moteur n'en donne que le nom. On suit donc tes exemplaires : celui qui vient de disparaître de l'écran quand une
// unité à toi reçoit ce nom, puis le même tant qu'elle le porte. Après un rechargement, le lien est perdu : un exemplaire caché du même nom.
function exAttaches(st) {
  const X = artsJeu(); if (!X) return;
  const p = st.p[MEP], vis = new Set(), voit = u => { if (X.m.has(+u)) vis.add(+u); };
  for (const l of [p.hand, p.trashu, p.banu]) (l || []).forEach(x => voit(x[0]));
  (p.champu || []).forEach(voit); st.bfs.forEach(b => (b.fdus || []).forEach(voit));
  const U = [...st.bfs.flatMap(b => b.u), ...st.p.flatMap(q => q.base)];
  [...U, ...st.bfs.flatMap(b => b.g || []), ...st.p.flatMap(q => q.gear)].forEach(x => voit(x.u));
  X.n = (X.n || 0) + 1; vis.forEach(u => X.vu.set(u, X.n));
  const libre = [...X.m].filter(([u, o]) => o.p === MEP && !vis.has(u) && ALT[o.n]).map(([u]) => u).sort((a, b) => (X.vu.get(b) || 0) - (X.vu.get(a) || 0));
  const prend = (n, L) => { const i = libre.findIndex(u => X.m.get(u).n === n && (!L || L.includes(u))); return i < 0 ? null : libre.splice(i, 1)[0]; };
  const P = U.filter(x => x.c === MEP && x.g), att = new Map(P.map(x => [String(x.u), x.g.map(n => prend(n, X.att.get(String(x.u)) || []))]));
  P.forEach(x => { const l = att.get(String(x.u)); x.g.forEach((n, i) => { if (l[i] === null) l[i] = prend(n); }); });
  X.att = att;
}
const exGear = u => u.g && u.g.map((n, i) => { const X = u.c === MEP && artsJeu(), g = X && X.att.get(String(u.u)); return g && g[i] ? exU(g[i], n, u.c) : u.c === MEP ? undefined : "x"; });
// Au-delà de LOCAL_MAX parties, le détail (Revoir) des plus anciennes est effacé, mais leur résumé reste (clé rbt-bilan) :
// le Bilan reste complet (2026-12-21).
const LOCAL_BILAN = "rbt-bilan", localBilan = () => jsonObj(store.get(LOCAL_BILAN));
function gameSummary(g) {
  if (!g.result || g.duel || g.kind === "duel" || g.imp || g.ex) return null;   // ce que le Bilan ne compte pas
  let mine = g.mine;
  if (typeof mine === "string" && mine[0] === "{") { const x = jsonObj(mine); mine = JSON.stringify({ name: x.name, legend: x.legend }); }   // deck : nom et légende suffisent
  return { id: g.id, result: g.result, names: g.names, level: g.level, lvs: g.lvs, engine: g.engine, whoFirst: g.whoFirst, mine, started: g.started, updated: g.updated };
}
// retire de « all » les parties au-delà de LOCAL_MAX (jamais keepId) et met leur résumé dans « bilan » ; rend leur nombre
function pruneGames(all, bilan, keepId) {
  const when = id => String(all[id].updated || all[id].started || "");
  const ids = Object.keys(all).filter(id => id !== keepId).sort((a, b) => !!all[a].ex - !!all[b].ex || when(b).localeCompare(when(a)));   // les exercices « Jouer d'ici » partent d'abord
  const drop = ids.slice(LOCAL_MAX - (keepId && all[keepId] ? 1 : 0));
  for (const id of drop) { const s = gameSummary(all[id]); if (s) bilan[id] = s; delete all[id]; }
  return drop.length;
}
// parties comptées par le Bilan : celles gardées en détail, plus les résumés des plus anciennes, sans double compte
function withSummaries(gs) {
  const have = new Set(gs.filter(g => !g.imp).map(g => g.id));
  return gs.concat(Object.values(localBilan()).filter(s => s && s.result && !have.has(s.id)));
}
function localSave(body) {
  const all = localGames(), g = { ...body }; delete g.log;
  all[g.id] = g;
  const full = { ...all }, bilan = localBilan(), gone = pruneGames(all, bilan, g.id);
  const summed = !gone || stSet(LOCAL_BILAN, JSON.stringify(bilan));   // résumés d'abord : sinon on n'efface rien
  localSave.ok = stSet(LOCAL_GAMES, JSON.stringify(summed ? all : full));
  if (localSave.ok && summed && gone && !localSave.warned) {
    localSave.warned = true;
    toast("Plus de 60 parties : le détail de la plus ancienne n'est plus gardé (son résultat reste dans le Bilan).");
  }
  return localSave.ok;
}
// name : nom du fichier sans extension (une seule partie) ; par défaut, toutes les parties datées du téléchargement.
function downloadGames(gs, name) {
  const a = document.createElement("a"), d = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  a.href = "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(gs, null, 1));
  a.download = `${name || "parties-riftbound-" + d}.json`;
  document.body.appendChild(a); a.click(); a.remove();
}
