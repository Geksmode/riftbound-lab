// Rouvrir une partie téléchargée (comme Rift Atlas : « drop a downloaded replay file on History ») : le fichier est celui
// de downloadGames (une partie ou une liste). Une partie importée porte imp: 1 : listée, revue, jamais comptée dans le
// bilan. Une partie déjà présente (même id) n'est pas remplacée.
async function importGames(file) {
  let gs;
  try { gs = JSON.parse(await file.text()); } catch (e) { toast("Fichier illisible : ce n'est pas un fichier de partie.", "flash"); return; }
  if (!Array.isArray(gs)) gs = [gs];
  if (gs[0] && gs[0].kind === "sauvegarde") { toast("C'est une sauvegarde complète : menu « Sauvegarde », puis « Restaurer »."); return; }
  const ok = gs.filter(g => g && typeof g === "object" && /^[\w.-]{1,80}$/.test(String(g.id || "")) && Array.isArray(g.moves) && g.seed !== undefined && g.seed !== null && !g.duel && g.kind !== "duel" && gameOK(g));
  if (!ok.length) { toast("Aucune partie rejouable dans ce fichier.", "flash"); return; }
  const have = new Set(((await fetchGames()) || []).map(g => g.id)), add = ok.filter(g => !have.has(g.id)).slice(0, 60), db = await dbh();
  let n = 0;
  for (const g0 of add) {
    const g = { ...g0, id: String(g0.id), imp: 1 };
    if (db) { try { await db.collection("games").doc(g.id).set(g); n++; } catch (e) {} }
    else if (localSave(g)) n++;
  }
  importGames.last = { added: n, known: ok.length - add.length };
  toast(n ? `${n} partie${n > 1 ? "s" : ""} importée${n > 1 ? "s" : ""}.` : ok.length > add.length ? "Ces parties sont déjà dans la liste." : "Import impossible (stockage plein ?).", n ? "" : "flash");
  if (MENUV === "games") loadGames();
}
for (const ev of ["dragover", "drop"]) $("menu").addEventListener(ev, e => {
  if (MENUV !== "games" || !e.dataTransfer || ![...e.dataTransfer.types].includes("Files")) return;
  e.preventDefault();
  if (ev === "drop" && e.dataTransfer.files[0]) importGames(e.dataTransfer.files[0]);
});
$("menu").addEventListener("click", async e => {
  const t = e.target.closest("[data-m],[data-edit],[data-play],[data-rp],[data-rs],[data-rm],[data-dl],[data-sh],[data-pleg],[data-pick],[data-bil],[data-pzscan],[data-pzgo],[data-pzdel],[data-pzsh],[data-dup],[data-gpdeck],[data-cmp]"); if (!t || t.disabled) return;
  if (t.dataset.dup) return deckDup(t.dataset.dup);
  if (t.dataset.cmp !== undefined) return cmpOpen(t.dataset.cmp);
  if (t.dataset.bil === "tour") return tourHist();
  if (t.dataset.bil) { BILALL = t.dataset.bil === "all"; bilanLoad(); return; }
  if (t.dataset.pzscan) { const g = (window.__GAMES || []).find(x => x.id === t.dataset.pzscan); if (g) pzScan(g); return; }
  if (t.dataset.pzgo) { const [gid, k] = t.dataset.pzgo.split("|"); pzStart(gid, +k); return; }
  if (t.dataset.pzsh) { const [gid, k] = t.dataset.pzsh.split("|"); pzShare(gid, +k); return; }
  if (t.dataset.pzdel) { const all = pzStore(); delete all[t.dataset.pzdel]; pzSave(all); pzLoad(); return; }
  if (t.dataset.sh) { const g = (window.__GAMES || []).find(x => x.id === t.dataset.sh);
    if (g && !gameLinkOK(gameForLink(g))) { toast("Partage impossible : le deck de cette partie n'est plus dans tes decks.", "flash"); return; }
    if (g) shareOpen("Partager cette partie", "replay", gameForLink(g), () => downloadGames([gameForLink(g)], `partie-riftbound-donne-${g.seed}`.replace(/[^\w.-]+/g, "_"))); return; }
  if (t.dataset.dl) { const g = (window.__GAMES || []).find(x => x.id === t.dataset.dl);
    if (g) downloadGames([g], `partie-riftbound-${String(g.updated || g.started || "").slice(0, 16).replace(/[:T]/g, "-")}-donne-${g.seed}`.replace(/[^\w.-]+/g, "_")); return; }
  if (t.dataset.pleg) { if (t.classList.contains("off")) return; PICKLG = t.dataset.pleg; menuRender("pick"); const l = $("menu").querySelector(".pick h3"); if (l) l.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
  if (t.dataset.pick) { store.set("rbt-train", t.dataset.pick); store.set("rbt-mine", t.dataset.pick); menuRender("main"); return; }
  if (t.dataset.rp) { const g = (window.__GAMES || []).find(x => x.id === t.dataset.rp); if (g) startReplay(g); return; }
  if (t.dataset.rs) { const g = (window.__GAMES || []).find(x => x.id === t.dataset.rs); if (g) resumeGame(g); return; }
  if (t.dataset.rm) { matchResume(t.dataset.rm); return; }
  if (t.dataset.edit) { await loadCatalog(); dkResume();
    if (!(DK && DK.id === t.dataset.edit && dkDirty())) {   // le même deck en cours de modification : on le reprend tel quel
      if (!dkLose()) return;
      DK = JSON.parse(JSON.stringify(MYDECKS[t.dataset.edit])); if (!DK.sideboard) DK.sideboard = {}; dkMark(); }
    hideMenu(); await openDecks(); return; }
  if (t.dataset.gpdeck) return plansOpen("my:" + t.dataset.gpdeck);
  if (t.dataset.play) { store.set("rbt-mine", "my:" + t.dataset.play); hideMenu(); setupForm(); return; }
  menuGo(t.dataset.train ? "trainplay" : t.dataset.m);   // accueil : « Jouer » part avec le deck affiché au-dessus
});
// Une destination du menu ou de la navigation (client.js)
async function menuGo(m) {
  if (m === "new") { if (RP) await exitReplay(); hideMenu(); setupForm(); }
  else if (m === "tour") tourOpen();
  else if (m === "trainplay") { const k = trainKey(); if (!k) return; store.set("rbt-mine", k); if (RP) await exitReplay(); hideMenu(); setupForm(); }
  else if (m === "pick") { const k = trainKey(); PICKLG = k && CAT ? deckLegend(k) : PICKLG; menuRender("pick"); }
  else if (m === "resume") { if (RP) await exitReplay(); hideMenu(); tableWake(); }
  else if (m === "concede") concedeAsk();
  else if (m === "duel") { hideMenu(); if (!(DU.game && !DU.game.done)) duelPrepUI(true); }
  else if (m === "deck") { hideMenu(); openDecks(); }
  else if (m === "plans") plansOpen();
  else if (m === "keys") openKeys();
  else if (m === "preuve") { location.href = "preuve.html" + (I18N.lang === "en" ? "?lang=en" : ""); }
  else if (m === "puzzles") { location.href = "puzzles.html"; }
  else if (m === "bac") { if (!CAT) await loadCatalog(); bacForm(bacOn() ? BAC.spec : null); }
  else if (m === "learn") { if (RP) await exitReplay(); tutoIntro(0); }
  else menuRender(m);
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && !e.defaultPrevented && !$("menu").hidden && $("modal").hidden && MENUV !== "main") menuRender(parentOf(MENUV)); });
showMenu(/[#&]room=/i.test(location.hash) ? "friend" : "main");
