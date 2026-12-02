// « Tenir ses runes pour jouer des réactions » : quand les humains le font, et quand cela paie.
//   node tenir.js <dossier des replays bruts Rift Atlas> <riftbound/cards/cards_unique.csv>
// Lit les fichiers bruts (bouton « Download replay JSON ») : main de chaque joueur, cartes exactes, runes, plateau.
// Une ligne par tour d'un joueur, état lu à la FIN de son tour :
//   gardees  : runes non épuisées ; runes : runes en jeu
//   reac     : cartes de la main jouables pendant le tour adverse (mot-clé Reaction, ou Action) ; payable : au moins
//              une de ces cartes coûte (énergie + puissance) au plus `gardees`
//   tient    : battlefields où le joueur a une unité ; menace : unités adverses prêtes ou non, hors de ces battlefields
// puis, pendant le tour adverse qui suit : attaque (unité adverse arrivée sur un battlefield tenu), reagit (carte
// jouée par le joueur), perdu (un battlefield tenu ne l'est plus à la fin du tour adverse).
// Chaque taux : moyenne ± erreur type (n). Sous 2 erreurs types d'écart : on ne sait pas.
const fs = require('fs');
const path = require('path');
const [dir, csvFile] = process.argv.slice(2);

// ---------------------------------------------------------------- base de cartes : coût et mots-clés par code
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
  const c = { name: r[col('name')], type: r[col('type')], e: +r[col('energy_cost')] || 0, p: +r[col('power_cost')] || 0, kw: (r[col('keywords')] || '').split('|'), text: r[col('text')] || '' };
  DB.set(r[col('id')].toLowerCase(), c);
  if (!BYNAME.has(c.name)) BYNAME.set(c.name, c);
}
const card = c => DB.get(String(c.cardCode || '').toLowerCase()) || BYNAME.get(c.name) || null;
const isReac = c => { const d = card(c); return !!d && (d.kw.includes('Reaction') || d.kw.includes('Action')) && d.type !== 'Unit'; };
const cost = c => { const d = card(c); return d ? d.e + d.p : 99; };

// ---------------------------------------------------------------- lecture d'un replay
function load(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const n = j.nodes, memo = new Map();
  const res = v => {
    if (v && typeof v === 'object' && !Array.isArray(v) && 'r' in v && Object.keys(v).length === 1) {
      const i = v.r; if (memo.has(i)) return memo.get(i);
      const nd = n[i]; let out;
      if (nd[0] === 'a') { out = []; memo.set(i, out); nd[1].forEach(x => out.push(res(x))); }
      else { out = {}; memo.set(i, out); nd[1].forEach(([k, x]) => { out[k] = res(x); }); }
      return out;
    }
    return v;
  };
  return res(j.root);
}
const zones = ['battlefieldA', 'battlefieldB', 'battlefieldC', 'battlefieldToken'];
const isUnit = c => String(c.type || '').toLowerCase() === 'unit';

function game(R) {
  const F = R.frames;
  const T = []; let cur = null, prev = null, lastTurn = -1;
  const seen = new Set();
  const fin = (c, st) => {
    const me = st.players.find(p => p.id === c.pid), op = st.players.find(p => p.id !== c.pid);
    if (!me || !op) return;
    const b = me.board, ru = b.runeArea || [];
    c.runes = ru.length; c.gardees = ru.filter(r => !r.exhausted).length;
    const reac = (b.hand || []).filter(isReac);
    c.reac = reac.length; c.payable = reac.some(x => cost(x) <= c.gardees) ? 1 : 0;
    c.reacMin = reac.length ? Math.min(...reac.map(cost)) : null;
    c.main = (b.hand || []).length;
    c.tient = zones.filter(z => (b[z] || []).some(isUnit));
    c.menace = (op.board.base || []).filter(isUnit).length + zones.filter(z => !c.tient.includes(z)).reduce((a, z) => a + (op.board[z] || []).filter(isUnit).length, 0);
    c.pts = b.score; c.oppPts = op.board.score; c.ok = true;
  };
  for (const f of F) {
    const st = f.state;
    if (f.turnNumber !== lastTurn) {
      if (cur && prev) { fin(cur, prev); cur.finEtat = prev; }
      lastTurn = f.turnNumber;
      cur = { t: f.turnNumber, pid: st.activeTurnPlayerId, joue: 0, advJoue: 0, attaque: new Set(), conq: 0 };
      T.push(cur);
    }
    if (prev && f.actionType === 'move_card' && f.actorPlayerId === cur.pid) {
      const me = st.players.find(p => p.id === cur.pid), pme = prev.players.find(p => p.id === cur.pid), opp = prev.players.find(p => p.id !== cur.pid);
      if (me && pme && opp) for (const z of zones) {
        const before = new Set((pme.board[z] || []).map(c => c.id));
        if ((me.board[z] || []).some(c => !before.has(c.id) && isUnit(c)) && (opp.board[z] || []).some(isUnit)) cur.attaque.add(z);
      }
    }
    for (const l of st.log) {
      if (seen.has(l.id)) continue; seen.add(l.id);
      if (/played .* from hand/i.test(l.text) && l.authorPlayerId) { if (l.authorPlayerId === cur.pid) cur.joue++; else cur.advJoue++; }
      if (/conquered .* and scored/.test(l.text) && l.authorPlayerId === cur.pid) cur.conq++;
    }
    prev = st;
  }
  if (cur && prev) { fin(cur, prev); cur.finEtat = prev; }
  // gagnant
  const last = prev.log[0] ? prev.log[0].text : ''; const sc = prev.players.map(p => p.board.score);
  let win = null;
  for (const p of prev.players) if (new RegExp(p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ' wins').test(last)) win = p.id;
  if (!win && Math.max(...sc) >= 8 && sc[0] !== sc[1]) win = prev.players[sc[0] > sc[1] ? 0 : 1].id;
  // lignes : tour du joueur + tour adverse qui suit
  const rows = []; const cnt = {};
  const V = T.filter(t => t.pid && t.ok);
  for (let i = 0; i < V.length; i++) {
    const a = V[i], b = V[i + 1];
    cnt[a.pid] = (cnt[a.pid] || 0) + 1;
    const r = { k: cnt[a.pid], runes: a.runes, gardees: a.gardees, reac: a.reac, payable: a.payable, reacMin: a.reacMin, tient: a.tient.length, menace: a.menace, diff: a.pts - a.oppPts, gagne: win ? (win === a.pid ? 1 : 0) : null };
    if (b && b.pid !== a.pid) {
      r.suivi = 1;
      r.attaque = a.tient.some(z => b.attaque.has(z)) ? 1 : 0;
      r.reagit = b.advJoue > 0 ? 1 : 0;
      const me2 = b.finEtat.players.find(p => p.id === a.pid);
      r.perdu = a.tient.some(z => !(me2.board[z] || []).some(isUnit)) ? 1 : 0;
      r.advConq = b.conq;
    }
    rows.push(r);
  }
  return { id: R.replayId, rows, win: !!win };
}

const seenId = new Set(); const rows = []; let ng = 0, nwin = 0, bad = 0;
for (const fn of fs.readdirSync(dir).filter(x => x.endsWith('.json')).sort()) {
  let g;
  try { g = game(load(path.join(dir, fn))); } catch (e) { bad++; console.error('illisible : ' + fn + ' (' + e.message + ')'); continue; }
  if (seenId.has(g.id)) continue; seenId.add(g.id);
  ng++; if (g.win) nwin++;
  rows.push(...g.rows);
}
const ms = a => { const n = a.length; if (!n) return '—'; const m = a.reduce((x, y) => x + y, 0) / n; const v = n > 1 ? a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1) : 0; return `${m.toFixed(2)} ± ${Math.sqrt(v / n).toFixed(2)} (${n})`; };
const line = (lab, a, fn) => console.log('  ' + lab.padEnd(62) + ms(a.map(fn)));
console.log(`${ng} parties (${nwin} avec un gagnant lisible), ${rows.length} tours de joueur, ${bad} fichier(s) illisible(s)`);
const mid = rows.filter(r => r.k >= 2 && r.runes >= 3);

console.log('\n1. Garde-t-on ses runes quand on a une réaction en main ? (tours 2+, 3 runes ou plus)');
line('runes gardées, aucune réaction en main', mid.filter(r => r.reac === 0), r => r.gardees);
line('runes gardées, 1 réaction en main', mid.filter(r => r.reac === 1), r => r.gardees);
line('runes gardées, 2 réactions ou plus en main', mid.filter(r => r.reac >= 2), r => r.gardees);
line('part des tours avec une réaction en main', mid, r => r.reac > 0 ? 1 : 0);
line('réaction en main : part des tours où elle reste payable', mid.filter(r => r.reac > 0), r => r.payable);
line('aucune réaction en main : garde quand même 2 runes ou plus', mid.filter(r => r.reac === 0), r => r.gardees >= 2 ? 1 : 0);

console.log('\n2. Garde-t-on plus quand on a quelque chose à défendre ? (réaction en main)');
const hr = mid.filter(r => r.reac > 0);
line('réaction payable, tient un battlefield', hr.filter(r => r.tient > 0), r => r.payable);
line('réaction payable, ne tient aucun battlefield', hr.filter(r => r.tient === 0), r => r.payable);
line('réaction payable, en tête de 2 points ou plus', hr.filter(r => r.diff >= 2), r => r.payable);
line('réaction payable, score à 1 point près', hr.filter(r => Math.abs(r.diff) <= 1), r => r.payable);
line('réaction payable, mené de 2 points ou plus', hr.filter(r => r.diff <= -2), r => r.payable);
line('réaction payable, adversaire avec 2 unités ou plus pour attaquer', hr.filter(r => r.menace >= 2), r => r.payable);
line('réaction payable, adversaire avec 0 ou 1 unité pour attaquer', hr.filter(r => r.menace <= 1), r => r.payable);

console.log('\n3. Quand le battlefield tenu est attaqué au tour adverse : tenir paie-t-il ?');
const att = rows.filter(r => r.suivi && r.tient > 0 && r.attaque);
line('battlefield perdu, réaction payable gardée', att.filter(r => r.payable), r => r.perdu);
line('battlefield perdu, pas de réaction payable', att.filter(r => !r.payable), r => r.perdu);
line('a réagi, réaction payable gardée', att.filter(r => r.payable), r => r.reagit);
line('battlefield perdu, a réagi', att.filter(r => r.reagit), r => r.perdu);
line('battlefield perdu, n\'a pas réagi', att.filter(r => !r.reagit), r => r.perdu);
const tenu = rows.filter(r => r.suivi && r.tient > 0);
line('battlefield tenu attaqué, réaction payable gardée', tenu.filter(r => r.payable), r => r.attaque);
line('battlefield tenu attaqué, pas de réaction payable', tenu.filter(r => !r.payable), r => r.attaque);

console.log('\n4. Gagnants et perdants (parties avec un gagnant lisible, tours 2 à 6, 3 runes ou plus)');
const w = mid.filter(r => r.gagne === 1 && r.k <= 6), l = mid.filter(r => r.gagne === 0 && r.k <= 6);
for (const [lab, fn] of [['runes gardées', r => r.gardees], ['réaction en main', r => r.reac > 0 ? 1 : 0], ['réaction payable gardée', r => r.payable], ['garde 2 runes ou plus sans réaction en main', r => r.reac === 0 && r.gardees >= 2 ? 1 : 0]]) {
  console.log('  ' + (lab + ' : gagnants').padEnd(62) + ms(w.map(fn)));
  console.log('  ' + (lab + ' : perdants').padEnd(62) + ms(l.map(fn)));
}
