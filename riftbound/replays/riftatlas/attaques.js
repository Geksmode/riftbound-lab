// Décisions d'attaque et de placement : mêmes mesures sur les replays humains bruts de Rift Atlas et sur des parties IA.
//   node attaques.js <riftbound/cards/cards_unique.csv> humains <dossier raw> [ia <dossier seed_*.json> ...]
// Might = Might imprimée de la carte (colonne `might` de la base ; champ `b` côté IA) : ni bonus ni dégâts. Une unité
// dont la Might imprimée est inconnue (jeton absent de la base) sort l'attaque des mesures de Might (comptée à part).
// Par tour d'un joueur (« a » = joueur actif, « o » = adversaire), à partir de son 2e tour :
//   attaque  : au moins une unité de a arrive sur un battlefield où o a une unité. attM / defM : Might imprimée des
//              unités de a arrivées (plus celles déjà là) / des unités de o présentes juste avant. Issue lue à la fin
//              du tour : « pris » (a seul), « repoussé » (o seul), « les deux », « vide ».
//   libre    : battlefield sans aucune unité au début du tour ; pris si a y a une unité à la fin du tour.
//   repli    : unité de a passée d'un battlefield à sa base pendant son tour.
// Chaque taux : moyenne ± erreur type (n). Sous 2 erreurs types d'écart : on ne sait pas.
const fs = require('fs');
const path = require('path');
const [csvFile, ...rest] = process.argv.slice(2);

// ---------------------------------------------------------------- base de cartes
function parseCsv(t) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const csv = parseCsv(fs.readFileSync(csvFile, 'utf8'));
const H = csv[0]; const col = n => H.indexOf(n);
const DB = new Map(), BYNAME = new Map();
for (const r of csv.slice(1)) {
  const m = r[col('might')]; const c = { name: r[col('name')], might: m === '' || m === undefined ? null : +m };
  DB.set(r[col('id')].toLowerCase(), c);
  if (!BYNAME.has(c.name)) BYNAME.set(c.name, c);
}
function mightOf(c) {
  const code = String(c.cardCode || '').toLowerCase();
  const d = DB.get(code) || DB.get(code.replace(/[a-z]$/, '')) || BYNAME.get(c.name);
  return d && d.might !== null && !Number.isNaN(d.might) ? d.might : null;
}

// ---------------------------------------------------------------- vue commune d'un état
// { t, tp, base: [[u], [u]], bf: [[[u de 0], [u de 1]], ...], pts: [a, b] } ; u = { id, m, ready }
function humanGames(dir) {
  const out = [];
  for (const fn of fs.readdirSync(dir).filter(x => x.endsWith('.json')).sort()) {
    const j = JSON.parse(fs.readFileSync(path.join(dir, fn), 'utf8'));
    const n = j.nodes, memo = new Map();
    const res = v => {
      if (v && typeof v === 'object' && !Array.isArray(v) && 'r' in v && Object.keys(v).length === 1) {
        const i = v.r; if (memo.has(i)) return memo.get(i);
        const nd = n[i]; let o;
        if (nd[0] === 'a') { o = []; memo.set(i, o); nd[1].forEach(x => o.push(res(x))); }
        else { o = {}; memo.set(i, o); nd[1].forEach(([k, x]) => { o[k] = res(x); }); }
        return o;
      }
      return v;
    };
    const R = res(j.root);
    const isU = c => c && String(c.type || '').toLowerCase() === 'unit';
    const U = c => ({ id: c.id, m: mightOf(c), ready: !c.exhausted });
    const frames = [];
    for (const f of R.frames) {
      const st = f.state; if (!st || !st.players || st.players.length !== 2) continue;
      const tp = st.players.findIndex(p => p.id === st.activeTurnPlayerId); if (tp < 0) continue;
      frames.push({
        t: f.turnNumber, tp,
        base: st.players.map(p => (p.board.base || []).filter(isU).map(U)),
        bf: ['battlefieldA', 'battlefieldB'].map(z => st.players.map(p => (p.board[z] || []).filter(isU).map(U))),
        pts: st.players.map(p => p.board.score || 0),
      });
    }
    out.push(frames);
  }
  return out;
}
function aiGames(dir) {
  const out = [];
  for (const fn of fs.readdirSync(dir).filter(x => /^seed_\d+\.json$/.test(x)).sort()) {
    const r = JSON.parse(fs.readFileSync(path.join(dir, fn), 'utf8'));
    const U = u => ({ id: u.u, m: u.b, ready: !u.x });
    out.push(r.frames.map(f => ({
      t: f.st.t, tp: f.st.tp,
      base: f.st.p.map(p => p.base.map(U)),
      bf: f.st.bfs.map(b => [0, 1].map(c => b.u.filter(u => u.c === c).map(U))),
      pts: f.st.pts,
    })));
  }
  return out;
}

// ---------------------------------------------------------------- mesures d'une partie
const sumM = us => us.some(u => u.m === null) ? null : us.reduce((a, u) => a + u.m, 0);
function turnsOf(frames) {
  const T = []; let cur = null, prev = null; const cnt = [0, 0];
  const close = () => {
    if (!cur || !prev) return;
    const a = cur.a, o = 1 - a, E = prev;
    cur.fin = E;
    for (const k of Object.keys(cur.att)) {
      const x = cur.att[k], z = +k;
      const na = E.bf[z][a].length, no = E.bf[z][o].length;
      x.issue = na && !no ? 'pris' : no && !na ? 'repoussé' : na && no ? 'les deux' : 'vide';
    }
    cur.baseReadyFin = E.base[a].filter(u => u.ready).length;
    cur.videFin = E.bf.filter(b => !b[0].length && !b[1].length).length;
    cur.libresPris = cur.libres.filter(z => E.bf[z][a].length > 0).length;
  };
  for (const f of frames) {
    if (!cur || f.t !== cur.t || f.tp !== cur.a) {
      close();
      const a = f.tp, o = 1 - a, S = prev || f;
      cnt[a]++;
      cur = {
        t: f.t, a, k: cnt[a], att: {}, repli: 0, renfort: 0, entrees: 0,
        libres: S.bf.map((b, z) => (!b[0].length && !b[1].length ? z : -1)).filter(z => z >= 0),
        tenusO: S.bf.map((b, z) => (b[o].length && !b[a].length ? z : -1)).filter(z => z >= 0),
        tenusA: S.bf.map((b, z) => (b[a].length && !b[o].length ? z : -1)).filter(z => z >= 0),
        baseDebut: S.base[a].length, defDebut: S.bf.map(b => sumM(b[o])), diff: S.pts[a] - S.pts[o], ptsA: S.pts[a],
      };
      T.push(cur);
    }
    if (prev) {
      const a = cur.a, o = 1 - a;
      f.bf.forEach((b, z) => {
        if (!prev.bf[z]) return; // battlefield apparu en cours de partie (côté IA)
        const before = new Set(prev.bf[z][a].map(u => u.id));
        const neu = b[a].filter(u => !before.has(u.id));
        if (!neu.length) return;
        cur.entrees += neu.length;
        const defs = prev.bf[z][o];
        if (defs.length) {
          const x = cur.att[z] || (cur.att[z] = { ids: new Set(), units: [], defs, deja: prev.bf[z][a] });
          for (const u of neu) if (!x.ids.has(u.id)) { x.ids.add(u.id); x.units.push(u); }
        } else if (prev.bf[z][a].length) cur.renfort += neu.length;
      });
      const baseBefore = new Set(prev.base[a].map(u => u.id));
      const onBf = new Set(prev.bf.flatMap(b => b[a].map(u => u.id)));
      cur.repli += f.base[a].filter(u => !baseBefore.has(u.id) && onBf.has(u.id)).length;
    }
    prev = f;
  }
  close();
  return T.filter(t => t.fin);
}

// ---------------------------------------------------------------- statistiques
const se = xs => { const n = xs.length; if (!n) return [NaN, NaN, 0]; const m = xs.reduce((a, b) => a + b, 0) / n; const v = n > 1 ? xs.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1) : 0; return [m, Math.sqrt(v / n), n]; };
const pct = xs => { const [m, s, n] = se(xs); return n ? `${(100 * m).toFixed(0)} % ± ${(100 * s).toFixed(0)} (${n})` : '— (0)'; };
const num = xs => { const [m, s, n] = se(xs); return n ? `${m.toFixed(2)} ± ${s.toFixed(2)} (${n})` : '— (0)'; };

function report(label, games) {
  const T = games.flatMap(turnsOf).filter(t => t.k >= 2);
  const A = T.flatMap(t => Object.values(t.att).map(x => ({ ...x, t })));
  const L = [];
  L.push(`\n=== ${label} : ${games.length} parties, ${T.length} tours (2e tour et suivants), ${A.length} attaques ===`);
  const known = A.map(x => ({ x, am: sumM([...x.units, ...x.deja]), dm: sumM(x.defs) })).filter(y => y.am !== null && y.dm !== null);
  L.push(`Might imprimée connue des deux côtés : ${known.length} attaques sur ${A.length}`);
  const cls = y => (y.am < y.dm ? 'moins' : y.am === y.dm ? 'égal' : 'plus');
  for (const c of ['moins', 'égal', 'plus']) {
    const g = known.filter(y => cls(y) === c);
    L.push(`  attaque avec ${c} de Might que le défenseur : ${pct(known.map(y => (cls(y) === c ? 1 : 0)))} ; battlefield pris ${pct(g.map(y => (y.x.issue === 'pris' ? 1 : 0)))}, repoussé ${pct(g.map(y => (y.x.issue === 'repoussé' ? 1 : 0)))}`);
  }
  L.push(`  écart moyen de Might (attaque - défense) : ${num(known.map(y => y.am - y.dm))}`);
  L.push(`Toutes attaques : pris ${pct(A.map(x => (x.issue === 'pris' ? 1 : 0)))}, repoussé ${pct(A.map(x => (x.issue === 'repoussé' ? 1 : 0)))}, les deux ${pct(A.map(x => (x.issue === 'les deux' ? 1 : 0)))}`);
  L.push(`Unités par attaque : ${num(A.map(x => x.units.length))} ; attaque à une seule unité ${pct(A.map(x => (x.units.length === 1 ? 1 : 0)))} ; défenseurs ${num(A.map(x => x.defs.length))}`);
  L.push(`Attaques par tour : ${num(T.map(t => Object.keys(t.att).length))} ; tour avec attaque ${pct(T.map(t => (Object.keys(t.att).length ? 1 : 0)))}`);
  // l'adversaire tient un battlefield au début du tour et a a une unité à la base : attaque-t-il ?
  const can = T.filter(t => t.tenusO.length && t.baseDebut > 0);
  L.push(`Adversaire sur un battlefield + unité à la base au début du tour : attaque ${pct(can.map(t => (Object.keys(t.att).length ? 1 : 0)))}`);
  // battlefield libre
  const lib = T.filter(t => t.libres.length);
  L.push(`Battlefield libre au début du tour : pris ${pct(lib.map(t => (t.libresPris > 0 ? 1 : 0)))} ; avec une unité à la base au début ${pct(lib.filter(t => t.baseDebut > 0).map(t => (t.libresPris > 0 ? 1 : 0)))}`);
  L.push(`Fin de tour avec un battlefield vide : ${pct(T.map(t => (t.videFin > 0 ? 1 : 0)))} ; dont unité prête laissée à la base ${pct(T.filter(t => t.videFin > 0).map(t => (t.baseReadyFin > 0 ? 1 : 0)))}`);
  // un libre et un tenu par o, unité à la base : où va a ?
  const ch = T.filter(t => t.libres.length === 1 && t.tenusO.length === 1 && t.baseDebut > 0);
  const kind = t => { const at = Object.keys(t.att).length > 0, li = t.libresPris > 0; return at && li ? 'les deux' : at ? 'attaque seule' : li ? 'libre seul' : 'rien'; };
  L.push(`Un libre + un tenu par l'adversaire (unité à la base) : ${['libre seul', 'attaque seule', 'les deux', 'rien'].map(k => `${k} ${pct(ch.map(t => (kind(t) === k ? 1 : 0)))}`).join(' ; ')}`);
  // même situation, jugée sur l'issue (2026-12-01) : qui tient quoi à la fin du tour, quelle que soit la façon (un
  // défenseur tué par un sort puis un battlefield vidé repris ne compte pas comme une attaque ci-dessus)
  const iss = t => {
    const a = t.a, o = 1 - a, E = t.fin, zo = t.tenusO[0], zl = t.libres[0];
    const pO = E.bf[zo][a].length > 0 && !E.bf[zo][o].length, pL = E.bf[zl][a].length > 0;
    return pO && pL ? 'les deux pris' : pO ? 'adverse pris seul' : pL ? 'libre pris seul' : 'aucun';
  };
  L.push(`  même situation, issue en fin de tour : ${['adverse pris seul', 'libre pris seul', 'les deux pris', 'aucun'].map(k => `${k} ${pct(ch.map(t => (iss(t) === k ? 1 : 0)))}`).join(' ; ')}`);
  // o tient les deux : cible la plus faible ?
  const two = T.filter(t => t.tenusO.length === 2 && Object.keys(t.att).length === 1 && t.defDebut[0] !== null && t.defDebut[1] !== null && t.defDebut[0] !== t.defDebut[1]);
  L.push(`Adversaire sur les deux, une seule attaque, Might différente : cible la plus faible ${pct(two.map(t => { const z = +Object.keys(t.att)[0]; return t.defDebut[z] < t.defDebut[1 - z] ? 1 : 0; }))}`);
  L.push(`Renforts (arrivée sur un battlefield déjà tenu, sans adversaire) par tour : ${num(T.map(t => t.renfort))} ; replis par tour : ${num(T.map(t => t.repli))} ; tour avec repli ${pct(T.map(t => (t.repli ? 1 : 0)))}`);
  // selon le score
  for (const [nm, fl] of [['mené de 2+', t => t.diff <= -2], ['serré', t => Math.abs(t.diff) < 2], ['en tête de 2+', t => t.diff >= 2], ['à 6 ou 7 points', t => t.ptsA >= 6]]) {
    const g = T.filter(fl);
    L.push(`  ${nm} : tour avec attaque ${pct(g.map(t => (Object.keys(t.att).length ? 1 : 0)))}, renforts ${num(g.map(t => t.renfort))}, unité prête laissée à la base ${pct(g.map(t => (t.baseReadyFin > 0 ? 1 : 0)))}`);
  }
  console.log(L.join('\n'));
}

for (let i = 0; i < rest.length; i += 2) {
  const [kind, dir] = [rest[i], rest[i + 1]];
  report(`${kind} ${path.basename(dir)}`, kind === 'humains' ? humanGames(dir) : aiGames(dir));
}
