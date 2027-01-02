// ------------------------------------------------------------ images : fichier propre (cartes du pool) ou planche de 60 cartes
// Vignette d'un battlefield (choix de la manche suivante) : une image propre est déjà en paysage ; une case de planche
// montre la carte imprimée de côté, on la tourne comme sur le plateau (.bfrot).
const bfThumb = (b, a) => `<span class="bfth" style="${imgDe(b, a) ? art(b, a) : ""}">${!imgDe(b, a) && ATL[b] ? `<span class="bfrot" style="${art(b, a)}"></span>` : ""}</span>`;
const ARTG = { alt: "Alternative", ovn: "Overnumbered", sig: "Signée", show: "Showcase", kda: "K/DA", ult: "Ultimate", promo: "Promo", jeton: "Autre dessin" };
// Choix de l'illustration sous une carte (fiche, page Cartes) ; rien si la carte n'a qu'un dessin ou si elle est à l'adversaire.
function artsHTML(n, ex) {
  const L = ALT[n] || []; if (!L.length || ex === "x") return "";
  const cur = (/^alt\/(.*)\.webp$/.exec(altDe(n, artEx(n, ex)) || "") || [])[1] || "", t = (cardInfo(n) || {}).t, lieu = t === "Battlefield";
  const tit = ex ? "Illustration de cet exemplaire" : ["Unit", "Spell", "Gear", "Rune"].includes(t) ? "Illustration de tous tes exemplaires" : "Illustration";
  const b = (id, lab, code, st) => `<button data-artn="${esc(n)}" data-artv="${id}"${exAttr(ex)} aria-pressed="${cur === id}" title="${lab}${code ? " · " + code : ""}"><span class="ai" style="${st}"></span><span class="al">${lab}</span></button>`;
  return `<div class="arts${lieu ? " lieu" : ""}" role="group" aria-label="${tit}"><div class="arth">${tit}</div><div class="artl">${b("", "D'origine", "", lieu ? `background-image:url('${decor(n, "")}');` : art(n, ""))}${L.map(v => b(v[0], ARTG[v[1]] || "Autre dessin", v[2], `background-image:url('alt/${v[0]}.webp');`)).join("")}</div></div>`;
}
function artChoisir(n, id, ex) {
  const o = JSON.parse(JSON.stringify(artsEx()));
  if (ex) {   // cet exemplaire seulement ; "" : le dessin d'origine, même si toutes tes cartes de ce nom en ont un autre
    const i = ex.indexOf("|"), k = ex.slice(i + 1), d = o[k] = o[k] || {}, l = d[n] = Array.isArray(d[n]) ? d[n] : [];
    for (let j = l.length; j < +ex.slice(0, i); j++) l[j] = null;
    l[+ex.slice(0, i)] = id;
  } else {   // toutes tes cartes de ce nom : les choix faits exemplaire par exemplaire s'effacent
    ARTS = jsonObj(store.get("rbt-arts"));   // relu : un autre onglet a pu en changer
    if (id && (ALT[n] || []).some(v => v[0] === id)) ARTS[n] = id; else delete ARTS[n];
    store.set("rbt-arts", JSON.stringify(ARTS));
    for (const d of Object.values(o)) if (isObj(d)) delete d[n];
  }
  if (JSON.stringify(o) !== JSON.stringify(artsEx()) && !stSet("rbt-arts-ex", JSON.stringify(o))) toast("Stockage plein : ce choix n'est pas gardé.");
  SFX.play("tick");
  const F = [...document.querySelectorAll(".csheet[data-sheet]")].find(x => x.dataset.sheet === n);
  const foc = `[data-artn="${CSS.escape(n)}"][data-artv="${CSS.escape(id)}"]`, sc = document.querySelector(".artl:hover, .artl:focus-within"), x = sc ? sc.scrollLeft : 0;
  if (F) F.outerHTML = sheetHTML(n, F.dataset.ex);
  if (!$("menu").hidden) { if (MENUV === "cards") cardsArt(n); else if (F) menuRender(MENUV); }
  if (!$("deckView").hidden) dkRender();
  if (V && !working) show(V);
  const el = [...document.querySelectorAll(foc)].pop(); if (el) { el.closest(".artl").scrollLeft = x; el.focus({ preventScroll: true }); }
}
document.addEventListener("click", e => { const b = e.target.closest("[data-artn]"); if (b) { e.stopPropagation(); artChoisir(b.dataset.artn, b.dataset.artv, b.dataset.ex); } }, true);
function art(n, v) {   // v : art de cet exemplaire (artEx), "" = le dessin d'origine ; absent : le choix pour toutes tes cartes
  const im = imgDe(n, v);
  if (im) return `background-image:url('${im}');`;
  const a = ATL[n]; if (!a) return "";
  const k = a[1];
  return `background-image:url('atlas/a${a[0]}.jpg');background-size:1000% 600%;background-position:${(k % 10) / 9 * 100}% ${Math.floor(k / 10) / 5 * 100}%;--ax:${(k % 10) / 9 * 100}%;--ay:${Math.floor(k / 10)};`;   // --ax, --ay : place dans la planche, pour recadrer (tuiles du téléphone)
}

// Même image en HD (hd/<nom>.webp, hd.py : 520 px, 744 pour les légendes) pour tout ce qui s'affiche en grand : scènes, sorts, fin de
// partie, agrandi. Posée PAR-DESSUS l'image du plateau, qui se voit tant que la HD n'est pas arrivée (ou hors ligne). Rien pour une carte
// sans image. Les battlefields, en paysage (726 px), ont leur propre adresse, `lieuHD` : ailleurs que dans l'agrandi, c'est decors/.
const nomFichier = n => n.normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hdDe = (n, v) => (IMG[n] || ATL[n]) && (CARDS[n] || (CAT && CAT.by && CAT.by[n]) || {}).t !== "Battlefield" ? altDe(n, v) || `hd/${nomFichier(n)}.webp` : null;
const lieuHD = (n, v) => altDe(n, v) || `hd/${nomFichier(n)}.webp`;
// Image d'une carte dans l'agrandi et la fiche ; un battlefield y est à l'endroit, en paysage.
const agrandi = (n, v) => !(IMG[n] || ATL[n]) ? "" : hdDe(n, v) ? `<div class="zspr" style="${artHD(n, v)}"></div>`
  : `<div class="zspr lieu">${bfThumb(n, v)}<span style="background-image:url('${lieuHD(n, v)}')"></span></div>`;
function artHD(n, v) {
  const a = art(n, v), h = hdDe(n, v); if (!a || !h) return a;
  const im = /background-image:([^;]+);/.exec(a)[1], sz = /background-size:([^;]+);/.exec(a), po = /background-position:([^;]+);/.exec(a);
  return `background-image:url('${h}'),${im};background-size:100% 100%,${sz ? sz[1] : "100% 100%"};background-position:0 0,${po ? po[1] : "center"};background-repeat:no-repeat;`;
}
// Où est le visage sur l'illustration d'une légende (« Affronter Sehuy ») : [x, y] en % de la carte, par fichier de hd/ ou alt/ (une signée
// reprend le dessin de sa variante). Relevé à l'œil sur les 162 dessins : aucun cadrage unique ne va à tous (Vex a les yeux à 47 % de la
// carte, Riven à 11 %). Une nouvelle légende sans ligne ici prend [50, 20]. Le cadrage lui-même est dans client.css (.vs .vpart).
const VISAGES = {
  "kai-sa-daughter-of-the-void": [59, 15], "volibear-relentless-storm": [50, 21], "jinx-loose-cannon": [51, 17], "darius-hand-of-noxus": [48, 17],
  "ahri-nine-tailed-fox": [46, 20], "lee-sin-blind-monk": [50, 25], "yasuo-unforgiven": [50, 25], "leona-radiant-dawn": [41, 17],
  "teemo-swift-scout": [57, 32], "viktor-herald-of-the-arcane": [41, 30], "miss-fortune-bounty-hunter": [62, 20], "sett-the-boss": [50, 16],
  "rumble-mechanized-menace": [50, 34], "lucian-purifier": [50, 14], "draven-glorious-executioner": [57, 26], "rek-sai-void-burrower": [50, 17],
  "ornn-fire-below-the-mountain": [50, 23], "jax-grandmaster-at-arms": [54, 43], "irelia-blade-dancer": [60, 15],
  "azir-emperor-of-the-sands": [54, 22], "ezreal-prodigal-explorer": [47, 22], "renata-glasc-chem-baroness": [50, 16],
  "sivir-battle-mistress": [42, 18], "fiora-grand-duelist": [47, 24], "jhin-virtuoso": [42, 13], "rengar-pridestalker": [48, 28],
  "pyke-bloodharbor-ripper": [62, 29], "vi-piltover-enforcer": [51, 12], "lillia-bashful-bloom": [57, 20], "master-yi-wuju-master": [54, 16],
  "vex-gloomist": [45, 47], "ivern-green-father": [50, 20], "diana-scorn-of-the-moon": [54, 13], "leblanc-deceiver": [40, 21],
  "kha-zix-voidreaver": [48, 39], "poppy-keeper-of-the-hammer": [56, 39], "akali-rogue-assassin": [50, 16], "renekton-butcher-of-the-sands": [70, 24],
  "zed-master-of-shadows": [66, 25], "nasus-curator-of-the-sands": [35, 17], "shen-eye-of-twilight": [48, 15], "jayce-defender-of-tomorrow": [48, 10],
  "mel-soul-s-reflection": [50, 16], "ambessa-matriarch-of-war": [50, 14], "kennen-heart-of-the-tempest": [64, 26],
  "ekko-boy-who-shattered-time": [43, 15], "ziggs-hexplosives-expert": [60, 30], "mordekaiser-iron-revenant": [51, 25],
  "orianna-lady-of-clockwork": [54, 12], "k-sante-pride-of-nazumah": [68, 14], "riven-the-exile": [63, 11],
  "seraphine-starry-eyed-songstress": [39, 14], "evelynn-agony-s-embrace": [47, 14], "jarvan-iv-exemplar-of-demacia": [50, 17],
  "annie-dark-child": [48, 26], "master-yi-wuju-bladesman": [63, 24], "lux-lady-of-luminosity": [50, 15], "garen-might-of-demacia": [33, 16],
  "ogn-299": [54, 24], "kda-003-sig-005": [45, 20], "ogn-300": [50, 30], "ogn-301": [50, 22], "ogn-302": [47, 12], "ogn-303": [39, 35],
  "kda-001-sig-005": [60, 27], "ogn-304": [50, 40], "ogn-305": [53, 17], "ogn-306": [50, 16], "ogn-307": [52, 32], "rftb-263a-298": [60, 34],
  "ogn-308": [65, 25], "ogn-309": [66, 20], "ogn-310": [50, 13], "sfd-240": [68, 24], "sfd-241": [39, 24], "sfd-242": [80, 25], "sfd-243": [50, 22],
  "sfd-244": [50, 18], "sfd-245": [40, 39], "sfd-246": [52, 13], "sfd-247": [44, 22], "sfd-248": [75, 21], "sfd-249": [47, 15], "sfd-250": [39, 23],
  "sfd-251": [50, 27], "unl-226": [50, 25], "unl-227": [47, 37], "unl-228": [55, 13], "unl-229": [65, 15], "unl-230": [50, 33],
  "sgn-001-003": [60, 25], "unl-231": [68, 20], "unl-232": [53, 30], "unl-233": [50, 25], "sgn-002-003": [50, 22], "unl-234": [39, 40],
  "unl-235": [50, 40], "unl-236": [54, 44], "unl-237": [75, 28], "ven-189": [76, 20], "kda-004-sig-005": [63, 20], "pr-139a-166": [50, 36],
  "ven-190": [50, 39], "ven-191": [50, 15], "ven-192": [50, 26], "ven-193": [55, 27], "ven-194": [47, 25], "ven-195": [50, 15], "ven-196": [45, 20],
  "ven-197": [50, 27], "rad-168": [42, 23], "rad-169": [50, 34], "rad-170": [50, 20], "rad-171": [37, 15], "rad-172": [50, 24], "rad-173": [60, 28],
  "rad-174": [40, 39], "rad-175": [50, 15], "kda-002-sig-005": [50, 20], "rad-176": [47, 15] };
const visage = (n, v) => { const [x, y] = VISAGES[(hdDe(n, v) || "").replace(/^.*\/|(-sig)?\.webp$/g, "")] || [50, 20]; return `--fx:${x / 100};--fy:${y / 100};`; };
// Cartes du plateau en HD seulement sur un écran d'ordinateur à haute densité : ailleurs, la vignette (200 px) suffit à leur taille.
const PLATHD = devicePixelRatio >= 1.5 && !MOBILE.matches;
// Les cartes de la partie sont demandées d'avance, quatre à la fois, pour que la première animation soit déjà nette.
const HDVU = new Set(); let HDP = null;
async function hdPrecharge(noms) {
  if (navigator.connection && navigator.connection.saveData) return;
  const L = [...new Set(noms.map(n => hdDe(n) || (IMG[n] || ATL[n] ? lieuHD(n) : null)))].filter(u => u && !HDVU.has(u)); L.forEach(u => HDVU.add(u));
  const un = async () => { for (let u; (u = L.shift());) await new Promise(ok => { const i = new Image(); i.onload = i.onerror = ok; i.src = u; }); };
  await Promise.all([un(), un(), un(), un()]);
}

// Miniature d'une carte dans une liste (éditeur, sideboard) : la bande de l'illustration, comme les listes de RiftAtlas.
const thumb = (n, v) => { const bf = (CAT.by[n] || {}).t === "Battlefield"; return `<span class="th${bf ? " bf" : ""}" aria-hidden="true"><span style="${bf ? `background-image:url('${decor(n, v)}');` : art(n, v)}"></span></span>`; };

