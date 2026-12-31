// ------------------------------------------------------------ compte : login et mot de passe (2026-12-30, serveur/comptes.mjs)
// Existe seulement si un serveur de comptes répond à côté de la page (/api/, même adresse) : sur GitHub Pages, la version PC et claude.ai, rien ne
// change et rien ne s'affiche : la page y trouve son propre fichier api/moi, « comptes : 0 » (build.sh). Connecté, le compte devient la « base » de la page (dbh : decks et parties), et quelques clés suivent (CPT_CLES).
// Le navigateur garde toujours une copie : sans réseau on joue pareil, et ce qui n'est pas parti (compte:file) part au retour du réseau.
// Les données d'un appareil sans compte et celles d'un compte ne se mélangent jamais toutes seules : à la connexion on demande, à la déconnexion la
// copie du compte quitte l'appareil et ce qui y était avant revient. Changer de compte recharge la page.
//   compte:login  compte dont ce navigateur garde la copie      compte:vers  { clé : [version du serveur, empreinte de la valeur envoyée ou reçue, empreintes de ses éléments (cptArbre)] }
//   compte:file   { "games/id" ou "decks/id" : 1 à envoyer, 0 à effacer }      invite:rbt-…  données de l'appareil mises de côté
// (rbt-nivt et rbt-vit, niveau du tournoi et vitesse de Sehuy : des réglages, comme rbt-niv et les sons ; ils restent sur l'appareil, connecté ou non)
const CPT_CLES = ["rbt-dkhist", "rbt-bilan", "rbt-cout", "rbt-puz", "rbt-notes", "rbt-ana", "rbt-arts", "rbt-arts-ex", "rbt-sideplans", "rbt-plans", "rbt-tours", "rbt-train", "rbt-mine", "rbt-pseudo"];
// à un joueur, mais laissé sur l'appareil où c'est commencé (match, tournoi et brouillon en cours, analyses à refaire)
const CPT_ICI = ["rbt-decks", "rbt-games", "rbt-draft", "rbt-live", "rbt-match", "rbt-tour", "rbt-tourms", "rbt-rev", "rbt-dk", "rbt-duel-deck", "rbt-planf"];
let CPT = null, CPTVU = null, CPTCODE = null;   // CPT : { login, ok (session ouverte), si (le serveur refuse d'écrire par-dessus une version pas encore lue ; pas en 0.3.0) } ; CPTVU : vue de l'écran ; CPTCODE : code de secours à montrer
const cptLis = k => jsonObj(store.get("compte:" + k)), cptEcris = (k, o) => stSet("compte:" + k, JSON.stringify(o));
const cptEmpreinte = s => { if (s === null) return 0; let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) | 0; return s.length + ":" + h; };
// Site entier derrière le login d'un serveur (installation maison), dont la session a fini : c'est lui qui répond, à la place de tout. On joue sur la copie
// de l'appareil (sw.js), et un bandeau propose de se reconnecter : « ?connexion » demande la page au réseau, donc au login (sw.js). CPTPORTE : ce login bloque.
let CPTPORTE = false;
if (/[?&]connexion=/.test(location.search)) { const u = new URL(location.href); u.searchParams.delete("connexion"); history.replaceState(history.state, "", u.href); }
function cptPorte(ferme) {
  if (ferme === CPTPORTE) return; CPTPORTE = ferme; cptRedessine();
  if (!ferme) { if ($("porte")) $("porte").remove(); return; }
  document.body.insertAdjacentHTML("beforeend", `<div class="newver" id="porte" role="status"><span>Le login du serveur a expiré. Tu peux continuer à jouer, rien n'est perdu.</span><button id="porteGo">Se reconnecter</button><button id="porteNo" aria-label="Fermer">✕</button></div>`);
  $("porteNo").onclick = () => $("porte").remove();
  $("porteGo").onclick = () => { if (DU && DU.role === "host" && !duelQuit()) return;   // la room de l'hôte ne survit pas à un rechargement
    if (REC && recT) recSave(true, false); const u = new URL(location.href); u.searchParams.set("connexion", "1"); location.href = u.href; };
}
// Une redirection (nos /api/ n'en font jamais), une page HTML, ou un refus qui n'est pas celui de notre serveur (il donne toujours une « erreur »)
const cptIntrus = (r, j) => r.type === "opaqueredirect" || (r.ok ? !j && /^text\/html/i.test(r.headers.get("content-type") || "") : (r.status === 401 || r.status === 403) && !(j && j.erreur));
// Appel du serveur : l'objet rendu, ou une erreur avec .code (0 : pas de réseau, ou le login du serveur a répondu à sa place)
async function cptApi(m, u, b, fin) {
  let r, j = null; const s = b === undefined ? undefined : JSON.stringify(b);
  try { r = await fetch("api/" + u, { method: m, credentials: "same-origin", cache: "no-store", redirect: "manual", headers: m === "GET" ? {} : { "X-RB": "1", "Content-Type": "application/json" }, body: s, keepalive: !!fin && s !== undefined && s.length < 20000, ...(AbortSignal.timeout && { signal: AbortSignal.timeout(u === "moi" ? 4000 : 30000) }) }); j = await r.json(); } catch (e) {}
  if (r && cptIntrus(r, j)) { cptPorte(true); throw Object.assign(new Error("porte"), { code: 0 }); }
  if (r && j) cptPorte(false);
  if (r && r.ok && j) return j;
  if (r && r.status === 401 && j && j.erreur === "session") cptPerdu();
  throw Object.assign(new Error(j && j.erreur || "reseau"), { code: r && j ? r.status : 0, attente: j && j.attente });
}
// Session finie (90 jours, mot de passe changé ailleurs) : on continue sur la copie de l'appareil
function cptPerdu() { if (CPT && CPT.ok) { CPT.ok = false; toast("Ta session a pris fin : reconnecte-toi dans Réglages. Rien n'est perdu, tout reste sur cet appareil."); cptRedessine(); } }
const cptRedessine = () => { if (!$("menu").hidden && (MENUV === "compte" || MENUV === "reglages")) menuRender(MENUV); };

// ---------- la base du compte, même forme que claude.use("db")
let CPTGAMES = null;   // parties lues au serveur : [date, Map]
const cptSansJournal = g => { const x = { ...g }; delete x.log; return x; };   // comme localSave : le rejeu retrouve le journal
const cptLocal = c => c === "games" ? localGames() : jsonObj(store.get("rbt-decks"));
function cptFile(k, v) { const f = cptLis("file"); if (v === undefined) { if (!(k in f)) return; delete f[k]; } else f[k] = v; cptEcris("file", f); }
function cptBase() {
  return { compte: 1, collection: c => ({
    async get() {
      if (c === "games" && CPTGAMES && Date.now() - CPTGAMES[0] < 60000) return { docs: [...CPTGAMES[1].values()].map(x => ({ data: () => x })) };
      let m;
      try { m = new Map((await cptApi("GET", c)).filter(x => x && x.id).map(x => [x.id, x])); }
      catch (e) { if (c === "games") CPTGAMES = null; return { docs: Object.values(cptLocal(c)).map(x => ({ data: () => x })) }; }
      const l = cptLocal(c); for (const [k, v] of Object.entries(cptLis("file"))) { const [col, id] = k.split("/"); if (col !== c) continue; if (v && l[id]) m.set(id, l[id]); else if (!v) m.delete(id); }
      if (c === "games") CPTGAMES = [Date.now(), m]; else stSet("rbt-decks", JSON.stringify(Object.fromEntries(m)));   // decks : la copie suit, un deck effacé ailleurs ne revient pas
      return { docs: [...m.values()].map(x => ({ data: () => x })) };
    },
    doc: id => ({
      async set(b) {
        const x = c === "games" ? cptSansJournal(b) : b, k = c + "/" + id;
        const ici = c === "games" ? localSave(x) : true; if (c === "games" && CPTGAMES) CPTGAMES[1].set(id, x);
        cptFile(k, 1);
        try { await cptApi("PUT", c + "/" + encodeURIComponent(id), x, document.hidden); cptFile(k); }
        catch (e) {
          if (e.code === 409) { cptFile(k); CPTGAMES = null; if (cptBase.dit !== id) { cptBase.dit = id; toast("Cette partie a avancé sur un autre appareil : c'est l'autre version qui est gardée."); } throw e; }
          if (e.code === 507) { cptFile(k); throw Object.assign(new Error("plein"), { code: "quota_exceeded" }); } if (e.code >= 400 && e.code < 500 && e.code !== 401 && e.code !== 429) { cptFile(k); throw e; } if (!ici) throw e; }
      },
      async delete() {
        if (c === "games") { const l = localGames(); delete l[id]; stSet(LOCAL_GAMES, JSON.stringify(l)); if (CPTGAMES) CPTGAMES[1].delete(id); }
        cptFile(c + "/" + id, 0);
        try { await cptApi("DELETE", c + "/" + encodeURIComponent(id)); cptFile(c + "/" + id); } catch (e) {}
      },
    }),
  }) };
}
// Qui est là ? Une fois par page. null : pas de compte (pas de serveur, ou personne de connecté)
let CPTP = null;
function cptDebut() {
  if (!CPTP) CPTP = (async () => {
    if (window.claude || !/^https?:$/.test(location.protocol)) return null;
    const moi = store.get("compte:login"); let r = null, code;
    try { r = await cptApi("GET", "moi"); } catch (e) { code = e.code; }
    if (r && r.comptes) {
      CPT = { login: r.login || moi || null, ok: !!r.login, si: r.si };
      if (r.login && moi !== r.login) {   // cookie d'un autre compte, ou stockage effacé : la copie d'ici n'est pas à lui
        if (moi) cptVide(); else if (!cptBouge("", "invite:")) { CPT.login = null; CPT.ok = false; }
        if (CPT.login) stSet("compte:login", r.login);
      }
    } else if (moi) CPT = { login: moi, ok: false, hors: true };
    if (CPT) cptRedessine();
    if (!CPT || !CPT.login) return null;
    if (CPT.ok) cptVeille();   // le menu n'attend pas
    return cptBase();
  })().catch(() => null);
  return CPTP;
}
// Ce qui attendait d'être envoyé
async function cptEnvoie() {
  for (const [k, v] of Object.entries(cptLis("file"))) {
    const [c, id] = k.split("/"), x = cptLocal(c)[id], u = c + "/" + encodeURIComponent(id);
    try { if (v && x) await cptApi("PUT", u, x); else if (!v) await cptApi("DELETE", u); cptFile(k); }
    catch (e) { if (e.code === 0 || e.code === 401 || e.code === 429 || e.code >= 500) return false; cptFile(k); }
  }
  return true;
}
// Les clés qui suivent : ce qui a changé ailleurs arrive, ce qui a changé ici part ; changé des deux côtés, on réunit (ici gagne sur un même élément).
// Réunir demande ce que les deux avaient en commun la dernière fois (cptArbre) : un élément absent d'un côté y était et n'a pas bougé de l'autre, il a été
// effacé ; sinon il a été ajouté ou modifié, on le garde. Sans ce commun (première rencontre, copie d'avant), tout est gardé.
// CPT_FOND : jusqu'où descendre (partie > coup, deck > légende, deck > vs > légende, partie > done > coup) ; 1 pour les autres clés
const CPT_FOND = { "rbt-notes": 2, "rbt-sideplans": 2, "rbt-arts-ex": 2, "rbt-plans": 3, "rbt-puz": 3 };
const cptArbre = (o, n) => n && isObj(o) ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, cptArbre(v, n - 1)])) : cptEmpreinte(JSON.stringify(o));
function cptUnit(commun, la, ici, n, versions) {
  const lis = (o, k) => isObj(o) && Object.hasOwn(o, k) ? o[k] : undefined, r = {};
  for (const k of new Set([...Object.keys(la), ...Object.keys(ici)])) {
    const a = lis(la, k), b = lis(ici, k), c = lis(commun, k), pareil = x => JSON.stringify(cptArbre(x, n - 1)) === JSON.stringify(c);
    if (n > 1 && [a, b].every(x => x === undefined || isObj(x))) { const v = cptUnit(c, a || {}, b || {}, n - 1); if (a && b || Object.keys(v).length) r[k] = v; }
    else if (a === undefined || b === undefined) { const x = a === undefined ? b : a; if (!pareil(x)) r[k] = x; }
    else if (pareil(b)) r[k] = a;
    else if (versions && !pareil(a)) { const s = new Set(b.map(x => JSON.stringify(x))); r[k] = b.concat(a.filter(x => !s.has(JSON.stringify(x)))).sort((x, y) => String(y.t).localeCompare(String(x.t))).slice(0, DKH_MAX); }
    else r[k] = b;
  }
  return r;
}
// `premier` : première rencontre de cet appareil et du compte ; une valeur simple (deck choisi, pseudo) est alors celle du compte
const cptReunit = (k, a, b, commun, premier) => { let x, y; try { x = JSON.parse(a); y = JSON.parse(b); } catch (e) { return premier ? a : b; }
  return isObj(x) && isObj(y) ? JSON.stringify(cptUnit(commun, x, y, CPT_FOND[k] || 1, k === "rbt-dkhist")) : premier ? a : b; };
const cptNeuf = k => { const d = cptLis("vers")[k]; return cptEmpreinte(store.get(k)) !== (d ? d[1] : 0); };   // changé ici depuis le dernier échange
function cptCommun(k, modif, val) { const vers = cptLis("vers"); vers[k] = [modif, cptEmpreinte(val), val === null ? 0 : cptArbre(jsonObj(val), CPT_FOND[k] || 1)]; cptEcris("vers", vers); }
async function cptPousse(k, val, modif, fin) { const r = await cptApi("PUT", `cles/${k}?si=${modif || 0}`, { v: val }, fin); cptCommun(k, r.modif, val); }
async function cptSuit(cles = CPT_CLES) {
  let l; try { l = await cptApi("GET", "cles"); } catch (e) { return; }
  const la = Object.fromEntries(l.map(x => [x.id, x]));
  for (const k of cles) {
    const ici = store.get(k), s = la[k], d = cptLis("vers")[k], neufIci = cptNeuf(k), neufLa = !!s && (!d || d[0] !== s.modif), v = s && typeof s.v.v === "string" ? s.v.v : null;
    try {
      if (neufLa && (!neufIci || ici === null)) { if (v === null) localStorage.removeItem(k); else if (!stSet(k, v)) continue; cptCommun(k, s.modif, v); }
      else if (neufIci) {
        const u = neufLa && v !== null ? cptReunit(k, v, ici, d && d[2], !d) : ici; if (u !== ici && !stSet(k, u)) continue;
        if (neufLa) cptCommun(k, s.modif, v);   // réuni ici : même si l'envoi rate, la prochaine réunion part de là
        if (u !== v) await cptPousse(k, u, s && s.modif);
      }
    } catch (e) { if (e.code === 0 || e.code === 401) break; }   // 409 : écrit ailleurs entre-temps, le prochain passage réunit
  }
  cptSuit.fait = true; ARTS = jsonObj(store.get("rbt-arts"));
  if (!$("menu").hidden && MENUV === "main") menuRender("main");
}
async function cptVeille(fin) {
  if (!CPT || !CPT.ok || cptVeille.la) return; cptVeille.la = true;
  try {
    if (!cptSuit.fait) { if (!fin) { await cptEnvoie(); await cptSuit(); } return; }   // jamais écrire par-dessus ce qu'on n'a pas encore lu
    const cles = CPT_CLES.filter(cptNeuf); let relire = cles.length && !CPT.si;   // serveur 0.3.0 : toujours relire avant d'écrire
    if (CPT.si) for (const k of cles) { const d = cptLis("vers")[k]; try { await cptPousse(k, store.get(k), d && d[0], fin); } catch (e) { if (e.code !== 409) throw e; relire = true; } }
    if (relire) await cptSuit(cles);
    if (Object.keys(cptLis("file")).length) await cptEnvoie();
  } catch (e) {} finally { cptVeille.la = false; }
}
setInterval(() => { if (!document.hidden) cptVeille(); }, 15000);
document.addEventListener("visibilitychange", () => { if (document.hidden) cptVeille(true); });
async function cptRetour() { const hors = CPT && CPT.login && !CPT.ok && CPT.hors; if (hors || CPTPORTE) { try { const r = await cptApi("GET", "moi"); if (hors && r.login === CPT.login) { CPT = { login: r.login, ok: true, si: r.si }; cptRedessine(); } } catch (e) {} } cptVeille(); }
addEventListener("online", cptRetour);
document.addEventListener("visibilitychange", () => { if (!document.hidden && CPTPORTE) cptRetour(); });   // reconnecté dans un autre onglet

// ---------- connexion et déconnexion : à qui sont les données de cet appareil
const cptToutes = [...CPT_CLES, ...CPT_ICI];
function cptVide() { for (const k of [...cptToutes, "compte:login", "compte:vers", "compte:file"]) { try { localStorage.removeItem(k); } catch (e) {} } }
function cptBouge(de, vers) { const l = cptToutes.filter(k => store.get(de + k) !== null), v = l.map(k => store.get(de + k));
  l.forEach(k => localStorage.removeItem(de + k)); if (l.every((k, i) => stSet(vers + k, v[i]))) return true;
  l.forEach(k => localStorage.removeItem(vers + k)); l.forEach((k, i) => stSet(de + k, v[i])); return false; }
const cptAppareil = () => store.get("compte:login") ? [0, 0] : [Object.keys(jsonObj(store.get("rbt-decks"))).length, Object.keys(localGames()).length];
async function cptEntre(login, garde) {
  const avant = store.get("compte:login");
  if (avant && avant !== login) cptVide();   // copie d'un autre compte : elle est chez lui
  if (!avant) {
    if (garde) { const f = {}; for (const c of ["games", "decks"]) for (const id of Object.keys(cptLocal(c))) f[c + "/" + id] = 1; cptEcris("file", f);
      // un deck du même identifiant dans le compte : le plus récent reste, l'autre part dans l'historique des versions
      try { const l = jsonObj(store.get("rbt-decks")); for (const x of await cptApi("GET", "decks")) if (l[x.id] && String(x.updated || "") > String(l[x.id].updated || "")) { dkhPush(x.id, l[x.id]); delete f["decks/" + x.id]; } cptEcris("file", f); } catch (e) {} }
    else if (!cptBouge("", "invite:")) throw Object.assign(new Error("stockage"), { code: -1 });
  }
  if (!stSet("compte:login", login)) throw Object.assign(new Error("stockage"), { code: -1 });
}
async function cptSort(sur) {
  if (REC && recT) recSave(true, false);
  await cptVeille(); const n = Object.keys(cptLis("file")).length + CPT_CLES.filter(cptNeuf).length;
  if (n && !sur && !confirm(I18N.t(`Pas encore envoyé à ton compte : ${n}. Te déconnecter maintenant les efface de cet appareil. Continuer ?`))) return;
  try { await cptApi("POST", "deconnexion", {}); } catch (e) { if (e.code === 0) { toast(CPTPORTE ? CPT_ERR.porte : "Pas de réseau : la déconnexion n'est pas faite."); return; } }
  cptQuitte();
}
function cptQuitte() { REC = null; cptVide(); cptBouge("invite:", ""); location.reload(); }

// ---------- écran « Compte » (Réglages)
const CPT_ERR = { reseau: "Le serveur ne répond pas. Réessaie dans un instant.", porte: "Le login du serveur a expiré : reconnecte-toi au serveur d'abord.", login: "Login : 3 à 20 lettres sans accent, chiffres, « - » ou « _ ».", mdp: "Mot de passe : 8 caractères au moins.",
  pris: "Ce login est déjà pris.", identifiants: "Login ou mot de passe incorrect.", secours: "Login ou code de secours incorrect.", plein: "Le serveur n'accepte plus de nouveaux comptes.", occupe: "Le serveur est occupé. Réessaie dans un instant.",
  stockage: "Stockage plein : les données de cet appareil n'ont pas pu être mises de côté. Rien n'est modifié." };
const cptMsg = e => e.message === "trop" ? `Trop d'essais. Réessaie dans ${Math.max(1, Math.ceil((e.attente || 60) / 60))} min.` : CPT_ERR[e.message] || "Le serveur a refusé. Réessaie dans un instant.";
const cptRow = () => !CPT ? null : CPT.login ? [`Compte : ${esc(CPT.login)}`, CPT.ok ? "Tes decks et tes parties te suivent d'un appareil à l'autre." : CPTPORTE ? "Login du serveur expiré : tout reste sur cet appareil et partira quand tu te seras reconnecté au serveur." : CPT.hors ? "Hors ligne : tout reste sur cet appareil et partira au retour du réseau." : "Session finie : reconnecte-toi.", "Ouvrir"]
  : ["Compte", "Un login et un mot de passe pour retrouver tes decks et tes parties sur un autre appareil. Sans email.", "Se connecter"];
function compteHTML(back) {
  if (CPTCODE) return `<div class="menuin msub cpt">${back}<h2>Ton code de secours</h2><div class="mcard"><p>Note-le maintenant : il ne sera plus jamais affiché. Si tu oublies ton mot de passe, il faudra ton login et ce code.</p>
    <output class="cptcode" id="cptCode">${esc(CPTCODE)}</output><div class="big"><button id="cptCopie">Copier</button><button class="main" id="cptNote">Je l'ai noté</button></div></div></div>`;
  const champ = (id, t, type, auto, plus = "") => `<label class="fl" for="${id}">${t}<input id="${id}" name="${id}" type="${type}" autocomplete="${auto}" required ${plus}></label>`;
  const login = v => champ("cptLogin", "Login", "text", "username", `autocapitalize="none" spellcheck="false" maxlength="20" value="${esc(v || "")}"`), form = (id, h, b) => `<form class="mcard cptf" id="${id}">${h}<div class="cpterr" id="cptErr" role="alert"></div><div class="big"><button class="main" type="submit">${b}</button></div></form>`;
  const neuf = t => champ("cptNeuf", t, "password", "new-password", `minlength="8" maxlength="200"`), lien = (v, t) => `<button class="plat" type="button" data-cpt="${v}">${t}</button>`;
  if (CPT && CPT.ok) return `<div class="menuin msub cpt">${back}<h2>Compte</h2><div class="mcard"><div class="t">${esc(CPT.login)}</div><div class="small">Tes decks, tes parties, tes plans, tes notes et tes arts te suivent sur chaque appareil où tu te connectes.</div><div class="big"><button id="cptSort">Se déconnecter</button></div></div>
    <h3>Changer de mot de passe</h3>${form("cptMdp", `<input type="hidden" autocomplete="username" value="${esc(CPT.login)}">` + champ("cptAncien", "Mot de passe actuel", "password", "current-password") + neuf("Nouveau mot de passe") + `<div class="small">Tes autres appareils seront déconnectés.</div>`, "Changer")}
    <details class="cptfin"><summary>Supprimer mon compte</summary><form class="mcard cptf" id="cptSuppr"><div class="small">Efface pour toujours tes decks et tes parties du serveur et de cet appareil. Fais d'abord une sauvegarde si tu veux les garder.</div>${champ("cptMdpS", "Mot de passe", "password", "current-password")}<div class="cpterr" id="cptErrS" role="alert"></div><div class="big"><button type="submit">Supprimer mon compte</button></div></form></details></div>`;
  const [nd, np] = cptAppareil(), garde = nd + np ? `<label class="setrow"><input type="checkbox" id="cptGarde" checked> <span>Ajouter à mon compte ce qui est sur cet appareil (decks : ${nd}, parties : ${np})</span></label>` : "";
  const v = CPTVU || "connexion", L = CPT && CPT.login;
  if (v === "inscription") return `<div class="menuin msub cpt">${back}<h2>Créer un compte</h2>${form("cptForm", login("") + neuf("Mot de passe") + garde + `<div class="small">Pas d'email. Un code de secours te sera donné, à noter.</div>`, "Créer mon compte")}${lien("connexion", "J'ai déjà un compte")}</div>`;
  if (v === "oubli") return `<div class="menuin msub cpt">${back}<h2>Mot de passe oublié</h2>${form("cptForm", login(L) + champ("cptSecours", "Code de secours", "text", "off", `autocapitalize="characters" spellcheck="false" maxlength="30" placeholder="XXXX-XXXX-XXXX-XXXX"`) + neuf("Nouveau mot de passe") + garde, "Changer et me connecter")}${lien("connexion", "Retour à la connexion")}<div class="small">Code perdu aussi ? Demande un nouveau code à la personne qui gère ce site.</div></div>`;
  return `<div class="menuin msub cpt">${back}<h2>Se connecter</h2>${form("cptForm", login(L) + champ("cptPass", "Mot de passe", "password", "current-password", `maxlength="200"`) + garde, "Se connecter")}${lien("oubli", "Mot de passe oublié ?")}${lien("inscription", "Créer un compte")}</div>`;
}
function compteWire() {
  for (const b of $("menu").querySelectorAll("[data-cpt]")) b.onclick = () => { CPTVU = b.dataset.cpt; menuRender("compte"); };
  if (CPTCODE) {
    $("cptCopie").onclick = async () => { try { await navigator.clipboard.writeText(CPTCODE); toast("Code copié."); } catch (e) { getSelection().selectAllChildren($("cptCode")); } };
    $("cptNote").onclick = () => { CPTCODE = null; location.reload(); }; return;
  }
  const envoi = (id, err, f) => { const F = $(id); if (F) F.onsubmit = async e => { e.preventDefault(); const b = F.querySelector("[type=submit]"); if (b.disabled) return; b.disabled = true; $(err).textContent = ""; try { await f(); } catch (x) { if ($(err)) $(err).textContent = cptMsg(x); b.disabled = false; } }; };
  envoi("cptForm", "cptErr", async () => {
    const v = CPTVU || "connexion", b = { login: $("cptLogin").value }, garde = !$("cptGarde") || $("cptGarde").checked;
    if (v === "connexion") b.mdp = $("cptPass").value; else b.mdp = $("cptNeuf").value; if (v === "oubli") b.code = $("cptSecours").value;
    const r = await cptApi("POST", v, b);
    try { await cptEntre(r.login, garde); } catch (e) { await cptApi("POST", "deconnexion", {}).catch(() => {}); if (r.secours) { CPTCODE = r.secours; menuRender("compte"); toast(cptMsg(e)); return; } throw e; }
    if (r.secours) { CPTCODE = r.secours; menuRender("compte"); } else location.reload();
  });
  envoi("cptMdp", "cptErr", async () => { await cptApi("POST", "mdp", { ancien: $("cptAncien").value, mdp: $("cptNeuf").value }); menuRender("compte"); toast("Mot de passe changé."); });
  envoi("cptSuppr", "cptErrS", async () => { await cptApi("POST", "supprimer", { mdp: $("cptMdpS").value }); cptQuitte(); });
  if ($("cptSort")) $("cptSort").onclick = () => cptSort();
}
