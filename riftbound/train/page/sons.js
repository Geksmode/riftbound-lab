// ------------------------------------------------------------ sons
// Vrais petits sons enregistrés pour que la table réponde au toucher : carte touchée, soulevée, posée, cible choisie,
// déplacement, combat, unité qui meurt, point, fin de tour, coup refusé, victoire. Ambiance par défaut « Cartes » : vrais
// bruits de cartes (Kenney Casino Audio, CC0, sfx/cartes/LICENSE-KENNEY.txt), plusieurs variantes par geste ; six autres
// ambiances d'interface (banque uisfx 0.4.0, CC0, sfx/LICENSE-AUDIO). Choix au bouton « ♪ » (clés rbt-son, rbt-sonpack,
// rbt-sonvol). Les fichiers de l'ambiance se chargent au premier geste ; sans Web Audio ou sans fichier, la table reste muette.
const SFX = (() => {
  const PACKS = { cartes: "Cartes", studio: "Studio", cinematic: "Cinéma", zen: "Zen", soft: "Feutré", organic: "Bois", glass: "Verre" };
  // événement de la table → fichier, et gain relatif (volume conseillé par la banque, 0.26 = le plus fort)
  const MAP = { tick: "select", untick: "deselect", lift: "drag-start", target: "check", play: "drop", hide: "lock",
    act: "unlock", move: "swipe", combat: "warning", death: "delete", point: "reward", opoint: "stop", end: "forward",
    pass: "press", click: "press", nope: "invalid-drop", draw: "paste", opp: "receive", turn: "notification",
    undo: "undo", win: "achievement", lose: "disconnect" };
  const VOL = { select: .2, deselect: .17, "drag-start": .18, check: .17, drop: .22, lock: .2, unlock: .2, swipe: .14,
    warning: .22, delete: .22, reward: .22, stop: .19, forward: .17, press: .2, "invalid-drop": .19, paste: .17,
    receive: .2, notification: .2, undo: .18, achievement: .26, disconnect: .19 };
  // ambiance « Cartes » : événement → [son Kenney, gain]. Toucher / soulever = glisser, poser / jouer = poser,
  // déplacement = pousser, pioche = tirer du paquet, mélange (début de partie) = mélanger, fin de partie = éventail.
  // Gains réglés à la mesure (pas à l'oreille) : crêtes Kenney à 0 dB contre -8 dB pour uisfx, d'où environ la moitié ;
  // la pioche (moyenne -16 dB, les autres -22 à -30 dB) un peu moins.
  const CARTES = { tick: ["card-slide", .4], untick: ["card-slide", .28], lift: ["card-slide", .5], target: ["card-place", .3],
    play: ["card-place", .5], hide: ["card-place", .4], act: ["card-slide", .45], move: ["card-shove", .5], combat: ["card-shove", .5],
    death: ["card-shove", .4], point: ["chip-lay", .45], opoint: ["chip-lay", .3], end: ["card-slide", .45], pass: ["card-slide", .35],
    click: ["card-slide", .35], nope: ["card-shove", .23], draw: ["cards-pack-take-out", .32], opp: ["card-place", .4],
    turn: ["card-slide", .3], undo: ["card-slide", .4], shuffle: ["card-shuffle", .45], win: ["card-fan", .5], lose: ["card-fan", .35] };
  let LISTE = null;   // sfx/cartes/liste.json : variantes de chaque son (card-place → 4 : card-place-1..4 ; 0 : sans numéro)
  // tirage des variantes : petit générateur à part (xorshift), jamais Math.random, et jamais deux fois la même d'affilée
  let rs = (Date.now() % 2147483647) | 1; const lastV = {};
  const rnd = n => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) % n; };
  function variant(base) {
    const n = LISTE && LISTE[base]; if (n === undefined || n === null) return null;
    if (!n) return base;
    let i = 1 + rnd(n); if (n > 1 && i === lastV[base]) i = i % n + 1;
    return base + "-" + (lastV[base] = i);
  }
  const cartesFiles = () => [].concat(...[...new Set(Object.values(CARTES).map(x => x[0]))].map(b => {
    const n = LISTE && LISTE[b]; return n === undefined || n === null ? [] : n ? Array.from({ length: n }, (_, i) => b + "-" + (i + 1)) : [b];
  }));
  let listeP = null;
  const liste = () => listeP || (listeP = fetch("sfx/cartes/liste.json").then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(x => LISTE = x).catch(() => LISTE = {}));
  const v0 = parseInt(store.get("rbt-sonvol"), 10);
  let vol = v0 >= 0 && v0 <= 100 ? v0 : 70;   // volume 0-100 (barre du menu ♪, clé rbt-sonvol)
  let ac = null, out = null, on = store.get("rbt-son") !== "0", pack = PACKS[store.get("rbt-sonpack")] ? store.get("rbt-sonpack") : "cartes";
  const buf = {}, last = {};   // buf["studio/drop"] : AudioBuffer décodé, ou une promesse en cours, ou null (échec)
  const gainOf = v => 1.3 * Math.pow(v / 100, 2);   // courbe en carré : la barre suit l'oreille (0 = muet)
  function ctx() {
    if (!on) return null;
    try {
      if (!ac) {
        const A = window.AudioContext || window.webkitAudioContext; if (!A) { on = false; return null; }
        ac = new A(); out = ac.createGain(); out.gain.value = gainOf(vol); out.connect(ac.destination);
      }
      if (ac.state === "suspended") ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  function load(p, f) {
    const k = p + "/" + f;
    if (k in buf) return buf[k];
    return buf[k] = fetch("sfx/" + k + ".mp3").then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(b => new Promise((ok, ko) => ac.decodeAudioData(b, ok, ko))).then(x => buf[k] = x).catch(() => buf[k] = null);
  }
  const preload = p => {
    if (!ctx()) return;
    if (p === "cartes") liste().then(() => cartesFiles().forEach(f => load(p, f)));
    else [...new Set(Object.values(MAP))].forEach(f => load(p, f));
    if (SET.fx) Object.keys(PIC).forEach(f => load("scene", f));   // ≈ 90 Ko : prêts avant la première scène
  };
  function play(k, delay = 0) {
    const a = ctx(); if (!a) return;
    if (pack === "cartes" && !LISTE) { liste().then(() => play(k, delay)); return; }   // premier son : la liste d'abord
    const p = pack, c = p === "cartes" ? CARTES[k] : null, f = c ? variant(c[0]) : p === "cartes" ? null : MAP[k];
    if (!f) return;
    const gain = c ? c[1] : VOL[f] / 0.26, now = a.currentTime;
    if (last[k] && now - last[k] < 0.06 && !delay) return;   // pas deux fois le même son au même instant
    last[k] = now;
    const go = b => { if (!b || !b.length) return; try {
      const s = a.createBufferSource(), g = a.createGain();
      s.buffer = b; g.gain.value = gain; s.connect(g); g.connect(out); s.start(Math.max(a.currentTime, now + delay));
    } catch (e) {} };
    const b = load(p, f);
    if (b instanceof Promise) b.then(go); else go(b);   // premier usage : le son part dès qu'il est chargé
  }
  // Sons des scènes de match (fx.js, 2026-12-24) : vrais enregistrements Kenney (sfx/scene/, CC0), les mêmes dans toutes les ambiances.
  // Nom → couches [fichier, gain, vitesse de lecture, décalage en ms]. PIC : instant du pic dans le fichier (mesuré avec ffmpeg) ;
  // cue(nom, ms) place ce pic à l'instant ms, donc le son tombe avec l'image. Niveaux réglés à la mesure, pas à l'oreille.
  const PIC = { knifeSlice: 188, drawKnife1: 115, cloth1: 59, cloth3: 157, cloth4: 91, bookFlip2: 6, bookFlip3: 6, bookPlace1: 55, metalLatch: 34,
    handleCoins2: 62, impactMetal_light_000: 2, impactMetal_light_002: 0, impactSoft_heavy_000: 6, impactWood_heavy_000: 4,
    impactBell_heavy_000: 1, impactPlank_medium_000: 9 };
  const SCENE = {
    glisse: [["cloth1", .3, .9, 0]], lame: [["knifeSlice", .34, .9, 0], ["cloth4", .2, .8, -40]],
    choc: [["impactSoft_heavy_000", .7, 1, 0], ["impactWood_heavy_000", .45, .9, 0], ["impactPlank_medium_000", .18, .8, 12]],
    rideau: [["cloth3", .4, .8, 0], ["cloth1", .26, .75, 130]],
    jet: [["impactMetal_light_002", .26, 1.9, 0], ["metalLatch", .16, 1.3, 10]], tourne: [["impactMetal_light_002", .06, 2.4, 0]],
    rebond: [["impactMetal_light_000", .34, 1.6, 0], ["impactWood_heavy_000", .2, 1.3, 0]], pose: [["handleCoins2", .3, 1, 0], ["impactMetal_light_002", .16, 1.4, 0]],
    papier: [["bookFlip3", .34, 1, 0]], retourne: [["bookFlip2", .42, .9, 0], ["bookPlace1", .3, 1, 150]],
    cran: [["impactWood_heavy_000", .26, 1.7, 0], ["metalLatch", .14, 1.1, 0]],
    cloche: [["impactBell_heavy_000", .3, 1, 0]],
  };
  // joue un son de scène dans ms millisecondes ; rend une fonction qui l'arrête (scène passée). Fichier pas encore là : joué s'il arrive à temps.
  function cue(k, ms = 0, vol = 1) {
    const a = SCENE[k] && ctx(); if (!a) return () => {};
    const t0 = a.currentTime, vivants = []; let stop = false;
    for (const [f, g0, rate, dt] of SCENE[k]) {
      const at = t0 + (ms + dt - PIC[f] / rate) / 1000, go = b => {
        if (!b || !b.length || stop || a.currentTime > at + .15 + PIC[f] / 1000) return;
        try { const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = g0 * vol; s.connect(g); g.connect(out); s.start(Math.max(a.currentTime, at)); vivants.push([s, g]); } catch (e) {} };
      const b = load("scene", f); if (b instanceof Promise) b.then(go); else go(b);
    }
    return () => { stop = true; vivants.forEach(([s, g]) => { try { g.gain.setTargetAtTime(0, a.currentTime, .025); s.stop(a.currentTime + .12); } catch (e) {} }); };
  }
  // plusieurs sons d'un même rendu : légèrement décalés, sans dépasser quatre
  const seq = ks => ks.slice(0, 4).forEach((k, j) => play(k, j * 0.12));
  function setOn(v) { on = !!v; store.set("rbt-son", on ? "1" : "0"); if (!on && ac) { try { ac.suspend(); } catch (e) {} } if (on) { preload(pack); play("tick"); } }
  function setPack(p) { if (!PACKS[p]) return; pack = p; store.set("rbt-sonpack", p); if (!on) setOn(true); else { preload(p); play("play"); } }
  // les navigateurs n'ouvrent l'audio qu'après un geste : on le prépare (et on charge l'ambiance) au premier toucher
  document.addEventListener("pointerdown", () => preload(pack), { capture: true, once: true });
  function setVol(v) { vol = Math.max(0, Math.min(100, Math.round(+v || 0))); store.set("rbt-sonvol", String(vol)); if (out) out.gain.setTargetAtTime(gainOf(vol), ac.currentTime, 0.02); }
  return { play, seq, cue, SCENE, PIC, setOn, setPack, setVol, ctx, PACKS, cartesFiles, get on() { return on; }, get pack() { return pack; }, get vol() { return vol; } };
})();
// ------------------------------------------------------------ musique d'ambiance
// Nappes lentes et quelques notes de harpe en ré mineur (8 accords de 10 s, en boucle), composées ici : aucun fichier,
// aucune licence. Le morceau est calculé une seule fois, à la première partie (OfflineAudioContext, hors du fil de la
// page), puis rejoué en boucle : presque rien à calculer ensuite. Elle ne joue que pendant une partie (nudge), se tait au
// menu, à la fin de la partie et quand la page est cachée. « Son coupé » la coupe aussi ; son volume est à part.
// Clés rbt-mus (0 = coupée) et rbt-musvol.
const MUS = (() => {
  const BAR = 10, TAIL = 6, SR = 24000;   // secondes par accord ; résonance après le dernier ; rien d'utile au-dessus de 12 kHz
  // [basse, notes de la nappe, notes de harpe [seconde, note]] (numéros MIDI)
  const SCORE = [
    [38, [53, 57, 60, 64], [[1.5, 69], [3, 72], [5.5, 76]]],
    [34, [53, 57, 62, 65], [[1, 74], [4, 69]]],
    [41, [53, 57, 60, 67], [[1.5, 72], [3, 79], [6, 72]]],
    [36, [52, 55, 62, 67], [[2, 74], [5, 67]]],
    [43, [53, 58, 62, 69], [[1, 70], [2.5, 74], [5.5, 77]]],
    [38, [53, 57, 62, 64], [[1.5, 76], [4.5, 69]]],
    [34, [50, 57, 60, 65], [[1, 72], [3, 77], [6, 74]]],
    [36, [55, 60, 62, 65], [[2, 74], [4, 72], [7, 67]]]];
  const LEN = SCORE.length * BAR, hz = n => 440 * Math.pow(2, (n - 69) / 12);
  const v0 = parseInt(store.get("rbt-musvol"), 10);
  let vol = v0 >= 0 && v0 <= 100 ? v0 : 40, on = store.get("rbt-mus") !== "0", live = false;
  let buf = null, src = null, g = null, t0 = 0, pos = 0;   // pos : où reprendre dans la boucle
  const gainOf = v => Math.pow(v / 100, 2);
  function render() {
    const o = new OfflineAudioContext(2, (LEN + TAIL) * SR, SR);
    // réverbération : bruit stéréo qui s'éteint en 5 s (xorshift, jamais Math.random)
    const ir = o.createBuffer(2, 5 * SR, SR); let r = 20261225;
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0;
      for (let i = 0; i < d.length; i++) { r ^= r << 13; r ^= r >>> 17; r ^= r << 5; y += .35 * ((r | 0) / 2147483648 - y); d[i] = y * Math.exp(-i / SR * 1.3); } }
    const wet = o.createConvolver(), wg = o.createGain(), bus = o.createGain();
    wet.buffer = ir; wg.gain.value = .9; bus.connect(o.destination); bus.connect(wet); wet.connect(wg); wg.connect(o.destination);
    const voice = (type, f, det, dest, a, b) => { const x = o.createOscillator(); x.type = type; x.frequency.value = f; x.detune.value = det; x.connect(dest); x.start(a); x.stop(b); };
    const env = (dest, pan) => { const e = o.createGain(), p = o.createStereoPanner(); e.gain.value = 0; p.pan.value = pan; e.connect(p); p.connect(dest); return e; };
    SCORE.forEach(([bass, pad, harp], i) => {
      const t = i * BAR, end = t + BAR + 4;
      // nappe : dents de scie désaccordées derrière un filtre grave qui s'ouvre et se referme
      const lp = o.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = .4; lp.connect(bus);
      lp.frequency.setValueAtTime(300, t); lp.frequency.linearRampToValueAtTime(800, t + BAR / 2); lp.frequency.linearRampToValueAtTime(300, end);
      pad.forEach((n, j) => { const e = env(lp, (j - 1.5) * .4);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(.05, t + 3.5); e.gain.setValueAtTime(.05, t + BAR - 1); e.gain.linearRampToValueAtTime(0, end);
        voice("sawtooth", hz(n), -7, e, t, end); voice("sawtooth", hz(n), 7, e, t, end); });
      const b = env(bus, 0);
      b.gain.setValueAtTime(0, t); b.gain.linearRampToValueAtTime(.09, t + 2.5); b.gain.setValueAtTime(.09, t + BAR - 1.5); b.gain.linearRampToValueAtTime(0, end - 1);
      voice("sine", hz(bass), 0, b, t, end); voice("sine", hz(bass + 12), 0, b, t, end);
      // harpe : trois harmoniques douces, les aiguës s'éteignent plus vite
      harp.forEach(([dt, n], j) => [[1, .07, 1.1], [2, .02, .5], [3, .007, .25]].forEach(([h, lvl, tau]) => { const a = t + dt, e = env(bus, j % 2 ? .35 : -.35);
        e.gain.setValueAtTime(0, a); e.gain.linearRampToValueAtTime(lvl, a + .012); e.gain.setTargetAtTime(0, a + .012, tau);
        voice("sine", hz(n) * h, 0, e, a, a + 6 * tau); }));
    });
    return o.startRendering().then(b => {   // la résonance de la fin passe sous le début : la boucle ne s'entend pas
      for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < TAIL * SR; i++) d[i] += d[LEN * SR + i]; }
      return b;
    });
  }
  function sync(l) {
    if (l !== undefined) live = l;
    const a = live && on && SFX.on && !document.hidden ? SFX.ctx() : null;
    if (!a) {
      if (src) { const now = src.context.currentTime; pos = (pos + now - t0) % LEN; g.gain.setTargetAtTime(0, now, .5); src.stop(now + 3); src = null; }
      return;
    }
    if (src || buf instanceof Promise) return;
    if (!buf) { try { buf = render().then(b => { buf = b; sync(); }).catch(() => { on = false; }); } catch (e) { on = false; } return; }
    src = a.createBufferSource(); g = a.createGain(); src.buffer = buf; src.loop = true; src.loopEnd = LEN;
    g.gain.value = 0; g.gain.setTargetAtTime(gainOf(vol), a.currentTime, 1.5);
    src.connect(g); g.connect(a.destination); t0 = a.currentTime; src.start(0, pos);
  }
  function setOn(v) { on = !!v; store.set("rbt-mus", on ? "1" : "0"); sync(); }
  function setVol(v) { vol = Math.max(0, Math.min(100, Math.round(+v || 0))); store.set("rbt-musvol", String(vol)); if (src) g.gain.setTargetAtTime(gainOf(vol), src.context.currentTime, .05); }
  return { sync, setOn, setVol, render, get on() { return on; }, get vol() { return vol; }, get playing() { return !!src; } };
})();
// Sons d'un nouveau rendu du moteur : lignes du journal, points, fin de partie. prev : rendu affiché avant.
function sfxView(prev, v) {
  const ks = [], logs = (v.log || []).map(x => x[1] || "");
  if (v.ai) ks.push("opp");
  if (logs.some(t => /^(Combat|COMBAT) /.test(t))) ks.push("combat");
  if (logs.some(t => / (meurt|dies)\b/.test(t))) ks.push("death");   // journal en français ou en anglais (i18n.js)
  if (logs.some(t => /^(Tu pioches|You draw) /.test(t))) ks.push("draw");
  if (v.ask && v.ask.kind === "mulligan" && !(prev && prev.ask && prev.ask.kind === "mulligan")) ks.push("shuffle");   // début de partie
  if (logs.some(t => /^(Tour|Turn) /.test(t))) ks.push("turn");
  if (prev && prev.st && v.st && prev.st.pts && v.st.pts) {
    if (v.st.pts[MEP] > prev.st.pts[MEP]) ks.push("point");
    if (v.st.pts[OPP()] > prev.st.pts[OPP()]) ks.push("opoint");
  }
  const over = x => x && x.winner !== null && x.winner !== undefined;
  if (over(v) && !over(prev)) ks.push(v.winner === MEP ? "win" : "lose");
  if (ks.length) SFX.seq(ks);
}
