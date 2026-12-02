// Mêmes mesures « par tour d'un joueur » sur les replays humains de Rift Atlas et sur des parties IA contre IA.
//   node mesures.js humains <humains_50.json>
//   node mesures.js ia <dossier de seed_*.json écrits par rust/target/release/mesures>
//   node mesures.js compare <humains_50.json> <dossier IA> [<dossier IA 2>]
// Chaque valeur : moyenne ± erreur type (n). Une ligne de tour (les deux sources) :
//   k (n-ième tour de ce joueur), runes, runesReady (non épuisées à la fin du tour), hand, played (cartes jouées de
//   la main par le joueur actif, champion exclu), oppPlayed (cartes jouées par l'adversaire pendant ce tour),
//   advE / advC (unités avancées sur un battlefield sans / avec unité adverse), conq, hold, hidden,
//   baseReady (unités prêtes laissées à la base), bfUnits, pts / oppPts (fin du tour).
const fs = require('fs');
const path = require('path');

// ---------------------------------------------------------------- humains (sortie de extract.js)
function humanRows(file) {
  const G = JSON.parse(fs.readFileSync(file, 'utf8'));
  const games = [];
  for (const g of G) {
    const T = g.turns.filter(t => t.p && t.runes !== undefined);
    const cnt = { A: 0, B: 0 };
    const rows = T.map(t => { cnt[t.p]++; return { ...t, k: cnt[t.p] }; });
    const mull = [...g.log.matchAll(/([AB]) finalized mulligan \((\d) recycled/g)].map(m => +m[2]);
    const first = rows.length ? rows[0].p : null;
    const e = g.meta.end || '', f = g.meta.final;
    let w = null;
    const m = e.match(/([AB]) wins/);
    if (m) w = m[1]; else if (Math.max(...f) >= 8 && f[0] !== f[1]) w = f[0] > f[1] ? 'A' : 'B';
    games.push({ id: g.id, rows, mull, firstWon: w && first ? (w === first ? 1 : 0) : null, turns: rows.length });
  }
  return games;
}

// ---------------------------------------------------------------- IA (sortie de l'outil Rust `mesures`)
const NAMES = ['Akali', 'LeBlanc']; // noms des joueurs 0 et 1 dans le journal du moteur (replay::names)
function aiRows(dir) {
  const games = [];
  for (const fn of fs.readdirSync(dir).filter(x => /^seed_\d+\.json$/.test(x)).sort()) {
    const r = JSON.parse(fs.readFileSync(path.join(dir, fn), 'utf8'));
    const rows = [];
    const cnt = [0, 0];
    let cur = null, prev = null;
    const fin = (c, st) => {
      const me = st.p[c.pid], ru = me.runes;
      c.runes = ru.length; c.runesReady = ru.filter(x => !x.endsWith('x')).length;
      c.hand = me.hand.length;
      c.baseReady = me.base.filter(u => !u.x).length; c.baseUnits = me.base.length;
      c.bfUnits = st.bfs.reduce((a, b) => a + b.u.filter(u => u.c === c.pid).length, 0);
      c.oppBfUnits = st.bfs.reduce((a, b) => a + b.u.filter(u => u.c !== c.pid).length, 0);
      c.pts = st.pts[c.pid]; c.oppPts = st.pts[1 - c.pid];
    };
    for (const f of r.frames) {
      const st = f.st;
      if (st.t >= 1 && (!cur || st.t !== cur.t)) {
        if (cur && prev) fin(cur, prev);
        cnt[st.tp]++;
        cur = { t: st.t, pid: st.tp, p: 'AB'[st.tp], k: cnt[st.tp], played: 0, oppPlayed: 0, advE: 0, advC: 0, conq: 0, hold: 0, hidden: 0, showd: 0 };
        rows.push(cur);
      }
      if (cur && prev && prev.t === st.t) {
        // avancée : unité du joueur actif déjà en jeu à l'image précédente, arrivée sur un battlefield
        const before = new Map();
        prev.p.forEach(p => p.base.forEach(u => before.set(u.u, -1)));
        prev.bfs.forEach((b, i) => b.u.forEach(u => before.set(u.u, i)));
        st.bfs.forEach((b, i) => {
          const add = b.u.filter(u => u.c === cur.pid && before.has(u.u) && before.get(u.u) !== i);
          if (add.length) { if (prev.bfs[i].u.some(u => u.c !== cur.pid)) cur.advC += add.length; else cur.advE += add.length; }
        });
      }
      if (cur) {
        for (const [, tx] of f.ev) {
          const who = NAMES.findIndex(n => tx.startsWith(n + ' '));
          const mj = tx.match(/^(Akali|LeBlanc) joue (.+?)( —| \(|$)/);
          if (mj) {
            const champ = prev ? prev.p[who].champ : [];
            if (!champ.includes(mj[2])) { if (who === cur.pid) cur.played++; else cur.oppPlayed++; }
          }
          if (/\+\d+ point \(conquête/.test(tx) && who === cur.pid) cur.conq++;
          if (/\+\d+ point \(tenue/.test(tx)) cur.hold++;
          if (/^(Akali|LeBlanc) cache /.test(tx) && who === cur.pid) cur.hidden++;
          if (/^Showdown à /.test(tx)) cur.showd++;
        }
      }
      prev = st;
    }
    if (cur && prev) fin(cur, prev);
    // Partie écartée et signalée : l'IA y répète la même attaque des centaines de fois dans un tour (vu sur la
    // graine 920045, niv8 : Jhin, Murderous Artist envoyé 658 fois sur le même battlefield).
    const loop = rows.find(t => t.advE + t.advC > 50);
    if (loop) { console.error(`écartée : ${fn}, tour ${loop.t}, ${loop.advE + loop.advC} avancées dans le tour`); continue; }
    const mull = Object.values(r.mulligan || {}).map(v => (v.out || []).length);
    games.push({ id: fn, rows, mull, firstWon: r.winner === 0 || r.winner === 1 ? (r.winner === r.first ? 1 : 0) : null, turns: rows.length });
  }
  return games;
}

// ---------------------------------------------------------------- agrégats (communs)
const ms = a => {
  const n = a.length; if (!n) return { m: NaN, se: NaN, n: 0 };
  const m = a.reduce((x, y) => x + y, 0) / n;
  const v = n > 1 ? a.reduce((x, y) => x + (y - m) * (y - m), 0) / (n - 1) : 0;
  return { m, se: Math.sqrt(v / n), n };
};
function aggregate(games) {
  const rows = games.flatMap(g => g.rows);
  const R = {};
  const put = (name, arr, fn) => { R[name] = ms(arr.map(fn)); };
  put('tours par partie', games, g => g.turns);
  put('premier joueur gagne', games.filter(g => g.firstWon !== null), g => g.firstWon);
  const mull = games.flatMap(g => g.mull);
  put('mulligan : cartes changées', mull, x => x);
  put('mulligan : garde tout', mull, x => x === 0 ? 1 : 0);
  for (const k of [1, 2, 3, 4, 5, 6]) {
    const a = rows.filter(t => t.k === k);
    put(`tour ${k} : runes gardées`, a, t => t.runesReady);
    put(`tour ${k} : avance (≥1 unité)`, a, t => t.advE + t.advC > 0 ? 1 : 0);
    put(`tour ${k} : cartes jouées`, a, t => t.played);
    put(`tour ${k} : tour vide`, a, t => t.played === 0 && t.advE + t.advC === 0 ? 1 : 0);
  }
  const mid = rows.filter(t => t.k >= 3);
  put('tours 3+ : runes gardées', mid, t => t.runesReady);
  put('tours 3+ : part de runes gardées', mid.filter(t => t.runes > 0), t => t.runesReady / t.runes);
  put('tours 3+ : tout dépensé', mid, t => t.runesReady === 0 ? 1 : 0);
  put('tours 3+ : cartes jouées', mid, t => t.played);
  put('tours 3+ : main en fin de tour', mid, t => t.hand);
  put('tours 3+ : unités avancées', mid, t => t.advE + t.advC);
  put('tours 3+ : avancées contestées', mid, t => t.advC);
  put('tours 3+ : avancées sur vide', mid, t => t.advE);
  put('tours 3+ : tour vide', mid, t => t.played === 0 && t.advE + t.advC === 0 ? 1 : 0);
  put('tours 3+ : unités prêtes laissées à la base', mid, t => t.baseReady);
  put('tours 3+ : tient ≥1 battlefield en fin de tour', mid, t => t.bfUnits > 0 ? 1 : 0);
  put('tours 3+ : conquêtes', mid, t => t.conq);
  put('tours 3+ : points de tenue', mid, t => t.hold);
  const adv = rows.flatMap(t => [...Array(t.advC).fill(1), ...Array(t.advE).fill(0)]);
  put('part des avancées contestées', adv, x => x);
  put('adversaire joue pendant un tour avec avancée contestée', rows.filter(t => t.advC > 0), t => t.oppPlayed > 0 ? 1 : 0);
  put('adversaire joue pendant un tour sans avancée contestée', rows.filter(t => t.advC === 0), t => t.oppPlayed > 0 ? 1 : 0);
  // garder des runes puis réagir : tour i du joueur (4 runes ou plus), tour i+1 de l'adversaire
  const kept = { hi: [], lo: [] };
  for (const g of games) for (let i = 0; i + 1 < g.rows.length; i++) {
    const a = g.rows[i], b = g.rows[i + 1];
    if (a.p === b.p || a.runes < 4) continue;
    (a.runesReady >= 2 ? kept.hi : kept.lo).push(b.oppPlayed > 0 ? 1 : 0);
  }
  put('réagit après avoir gardé 2 runes ou plus', kept.hi, x => x);
  put('réagit après en avoir gardé moins de 2', kept.lo, x => x);
  // score au début du tour
  const d0 = t => (t.pts - t.conq - t.hold) - t.oppPts;
  const beh = mid.filter(t => d0(t) <= -2), ahe = mid.filter(t => d0(t) >= 2);
  put('mené de 2+ : tour vide', beh, t => t.played === 0 && t.advE + t.advC === 0 ? 1 : 0);
  put('en tête de 2+ : tour vide', ahe, t => t.played === 0 && t.advE + t.advC === 0 ? 1 : 0);
  put('mené de 2+ : runes gardées', beh, t => t.runesReady);
  put('en tête de 2+ : runes gardées', ahe, t => t.runesReady);
  put('mené de 2+ : avancées contestées', beh, t => t.advC);
  put('en tête de 2+ : avancées contestées', ahe, t => t.advC);
  put('mené de 2+ : unités prêtes à la base', beh, t => t.baseReady);
  put('en tête de 2+ : unités prêtes à la base', ahe, t => t.baseReady);
  put('cartes cachées par partie', games, g => g.rows.reduce((a, t) => a + t.hidden, 0));
  return R;
}
const fmt = x => x.n ? `${x.m.toFixed(2)} ± ${x.se.toFixed(2)} (${x.n})` : '—';

const [mode, a1, ...rest] = process.argv.slice(2);
if (mode === 'humains' || mode === 'ia') {
  const R = aggregate(mode === 'ia' ? aiRows(a1) : humanRows(a1));
  for (const k in R) console.log(k.padEnd(58) + fmt(R[k]));
} else if (mode === 'compare') {
  const H = aggregate(humanRows(a1));
  const As = rest.map(d => aggregate(aiRows(d)));
  console.log('mesure'.padEnd(58) + 'humains'.padEnd(24) + rest.map((d, i) => ('IA ' + path.basename(d)).padEnd(24) + 'écart/σ'.padEnd(9)).join(''));
  for (const k in H) {
    let line = k.padEnd(58) + fmt(H[k]).padEnd(24);
    for (const A of As) {
      const z = (A[k].m - H[k].m) / Math.sqrt(A[k].se ** 2 + H[k].se ** 2);
      line += fmt(A[k]).padEnd(24) + (isFinite(z) ? z.toFixed(1) : '—').padEnd(9);
    }
    console.log(line);
  }
} else {
  console.error('node mesures.js humains <fichier> | ia <dossier> | compare <fichier> <dossier IA> [...]');
  process.exit(2);
}
