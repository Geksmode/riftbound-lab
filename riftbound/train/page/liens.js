// ------------------------------------------------------------ liens de partage (2026-12-10, d'après UltraRift et Rift Duels)
// Sans serveur : tout le contenu va dans l'adresse, après « # » (jamais envoyé au serveur de pages). JSON compressé
// (deflate-raw) puis base64url, préfixe « 1 » ; sans CompressionStream (vieux navigateur), JSON en base64url, préfixe « 0 ».
// #deck=… (deck de l'éditeur), #replay=… (partie), #pz=… (puzzle : partie + décision), #pos=… (position du bac à sable).
// Au-delà de LINK_MAX caractères, des messageries coupent le lien : on propose le fichier à la place.
const LINK_MAX = 8000;
const b64u = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = s => { const t = atob(s.replace(/-/g, "+").replace(/_/g, "/")); const b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; };
async function packLink(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream !== "function") return "0" + b64u(raw);
  const z = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  return "1" + b64u(z);
}
async function unpackLink(code) {
  try { return await unpackRaw(code); } catch (e) { throw new Error("lien abîmé ou incomplet"); }
}
async function unpackRaw(code) {
  const v = code[0], b = unb64u(code.slice(1));
  if (v === "0") return JSON.parse(new TextDecoder().decode(b));
  if (v !== "1") throw new Error("version de lien inconnue");
  if (typeof DecompressionStream !== "function") throw new Error("navigateur trop ancien pour ce lien");
  return JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());
}
// sans « lang » : chacun garde sa langue (?relais= reste, pour les robots)
const linkBase = () => location.href.split("#")[0].replace(/([?&])lang=[^&]*&?/, "$1").replace(/[?&]$/, "");
// fenêtre « Partager » : le lien à copier, ou le fichier s'il est trop long
async function shareOpen(title, kind, obj, file) {
  let url;
  try { url = linkBase() + "#" + kind + "=" + await packLink(obj); } catch (e) { toast("Lien impossible : " + (e.message || e), "flash"); return; }
  shareOpen.last = url;
  const long = url.length > LINK_MAX;
  openModal(`<h3>${esc(title)}</h3>` + (long
    ? `<div class="small">Lien trop long (${url.length} caractères) : beaucoup de messageries le coupent. Envoie plutôt le fichier ; il s'ouvre depuis « Mes parties » → « Ouvrir un fichier ».</div><textarea id="shTxt" class="dktxt" readonly>${esc(url)}</textarea><div class="big"><button class="main" id="shFile">Télécharger le fichier</button><button id="shCopy">Copier le lien quand même</button></div>`
    : `<div class="small">Ce lien s'ouvre sans compte, avec cette table seulement.</div><textarea id="shTxt" class="dktxt" readonly>${esc(url)}</textarea><div class="big"><button class="main" id="shCopy">Copier le lien</button></div>`));
  $("shCopy").onclick = () => { const t = $("shTxt"); t.select(); (navigator.clipboard ? navigator.clipboard.writeText(t.value) : Promise.reject()).then(() => toast("Lien copié."), () => { document.execCommand && document.execCommand("copy"); toast("Lien copié."); }); };
  if ($("shFile")) $("shFile").onclick = () => { if (file) file(); };
}
// deck de l'éditeur ⇄ objet court du lien
const deckLinkObj = d => ({ v: 1, n: d.name || "", l: d.legend || "", x: (d.xlegends || []).filter(Boolean), c: d.champion || "", m: d.main || {}, s: d.sideboard || {}, b: d.battlefields || [], r: d.runes || {} });
function deckFromLink(o) {
  const d = blankDeck();
  d.name = String(o.n || "Deck partagé").slice(0, 60); d.legend = o.l || ""; d.champion = o.c || "";
  if (Array.isArray(o.x) && o.x.length) d.xlegends = o.x.slice(0, 3);
  for (const k of ["main", "sideboard", "runes"]) { const src = o[{ main: "m", sideboard: "s", runes: "r" }[k]] || {}; for (const [n, q] of Object.entries(src)) if (+q > 0) d[k][n] = Math.min(+q | 0, 60); }
  d.battlefields = (Array.isArray(o.b) ? o.b : []).slice(0, 3);
  // jamais d'écrasement : un deck de même nom existe déjà → « (lien) », « (lien 2) »…
  const base = d.name; for (let i = 1; MYDECKS[slug(d.name)]; i++) d.name = `${base} (lien${i > 1 ? " " + i : ""})`;
  const miss = [d.legend, d.champion, ...(d.xlegends || []), ...Object.keys(d.main), ...Object.keys(d.sideboard), ...d.battlefields].filter(n => n && !CAT.by[n]);
  // cartes inconnues de cette table : retirées du deck, nommées dans le message (comme l'import de texte)
  if (miss.length) {
    const bad = n => miss.includes(n);
    if (bad(d.legend)) d.legend = ""; if (bad(d.champion)) d.champion = "";
    if (d.xlegends) d.xlegends = d.xlegends.filter(n => !bad(n));
    for (const k of ["main", "sideboard"]) for (const n of Object.keys(d[k])) if (bad(n)) delete d[k][n];
    d.battlefields = d.battlefields.filter(n => !bad(n));
  }
  return { deck: d, miss, base };
}
// partie à partager : decks compris (« my:… » remplacé par le deck lui-même), sans le journal (le moteur le refait)
function gameForLink(g) {
  const o = { ...g }; delete o.log; delete o.imp;
  for (const k of ["mine", "opp"]) {
    if (typeof o[k] !== "string") continue;
    if (o[k].startsWith("my:")) { const d = MYDECKS[o[k].slice(3)]; o[k] = d ? JSON.stringify(toEngine(d)) : o[k]; }
    else if (!o[k].startsWith("{")) { const p = CAT && CAT.presets.find(x => x.key === o[k]); if (p) o[k] = JSON.stringify(p.deck); }   // deck de référence : recopié, il peut changer d'une version à l'autre
  }
  return o;
}
// partie venue d'ailleurs (lien, fichier) : mêmes contrôles qu'une sauvegarde restaurée (score en nombres, noms en texte…)
const gameOK = g => bkGame(String(g.id), { ...g, id: String(g.id) });
const gameLinkOK = g => !["mine", "opp"].some(k => typeof g[k] === "string" && g[k].startsWith("my:"));
// partie reçue par lien : ajoutée à « Mes parties » (importée, hors bilan) si elle n'y est pas, puis revue
async function keepLinkedGame(g) {
  const ok = g && typeof g === "object" && /^[\w.-]{1,80}$/.test(String(g.id || "")) && Array.isArray(g.moves) && g.seed !== undefined && g.seed !== null && !g.duel && g.kind !== "duel";
  if (!ok || !gameOK(g)) throw new Error("ce lien ne contient pas de partie rejouable");
  const have = ((await fetchGames()) || []).find(x => x.id === g.id), gg = have || { ...g, id: String(g.id), imp: 1 };
  if (!have) { const db = await dbh(); if (db) { try { await db.collection("games").doc(gg.id).set(gg); } catch (e) {} } else localSave(gg); await fetchGames(); }
  return gg;
}
// ouverture d'un lien (#deck=, #replay=, #pz=, #pos=), une fois le moteur et le catalogue prêts
async function linkOpen() {
  const m = /^#(deck|replay|pz|pos)=([A-Za-z0-9_-]+)$/.exec(location.hash);
  if (!m) return;
  history.replaceState(history.state || { rbt: 0 }, "", location.href.split("#")[0]);   // le lien ne se rejoue pas au rechargement suivant
  let o;
  try { o = await unpackLink(m[2]); } catch (e) { toast("Lien illisible : " + (e.message || e), "flash"); return; }
  linkOpen.last = m[1];
  try {
    if (m[1] === "deck") {
      if (!CAT) await loadCatalog();
      dkResume(); if (!dkLose()) return;   // deck en cours modifié (ou brouillon) : question avant de le remplacer
      const r = deckFromLink(o);
      if (RP) await exitReplay();
      hideMenu(); DK = r.deck; dkMark(); await openDecks();
      toast(r.miss.length ? "Cartes inconnues de cette table : " + r.miss.slice(0, 4).join(", ") + (r.miss.length > 4 ? "…" : "") : "Deck reçu par lien : touche « Enregistrer » pour le garder dans tes decks.", r.miss.length ? "flash" : "");
      const d = MYDECKS[slug(r.base)];   // nom déjà pris, même légende : sans doute une nouvelle version
      if (d && d.legend === r.deck.legend) {
        openModal(`<h3>Tu as déjà un deck « ${esc(d.name)} »</h3><div class="small">Mettre à jour garde son nom et ses plans de side ; l'ancienne liste reste dans « Versions ». Rien n'est écrit avant « Enregistrer ».</div>
          <div class="big"><button id="lkNew">Garder les deux</button><button class="main" id="lkUp">Mettre à jour « ${esc(d.name)} »</button></div>`);
        $("lkNew").onclick = () => closeModal(); $("lkUp").onclick = () => { closeModal(); dkMaj(r.deck, d); };
      }
    } else if (m[1] === "replay") {
      const g = await keepLinkedGame(o); await startReplay(g);
    } else if (m[1] === "pz") {
      await pzFromLink(o);
    } else if (m[1] === "pos") {
      await bacFromLink(o);
    }
  } catch (e) { toast("Lien impossible à ouvrir : " + (e.message || e), "flash"); }
}
// lien collé dans l'adresse d'une page déjà ouverte : seul le « # » change, la page ne se recharge pas
addEventListener("hashchange", () => {
  histBase();
  if (/[#&]room=/i.test(location.hash)) showMenu("friend"); else if (READY) linkOpen();
});
function recFinish(v) {
  if (!REC || REC.result) return;
  REC.result = { winner: v.winner, pts: v.st.pts, turn: v.st.t }; recDuree(); REC.st = recStats(); recLive();
  recSave(true);
}
addEventListener("pagehide", () => { if (REC && recT) recSave(true, false); });
document.addEventListener("visibilitychange", () => { if (document.hidden && REC && recT && !DU) recSave(true, false); });

