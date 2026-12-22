// Positions humaines des replays Rift Atlas, pour l'outil `prefs` (mini-Maia, docs/wiki/pages/mini-maia.md) :
//   node positions.js <sortie.jsonl> <dossier de replays> [...]
// Une ligne par tour d'un joueur : état au début de sa phase principale (juste avant sa première action), état à la fin de
// son tour, cartes jouées. Joueur 0 = siège 0, battlefieldA = battlefield du siège 0. Tours ignorés : main du joueur actif
// cachée (carte sans nom), partie sans battlefield choisi.
const fs = require('fs'), path = require('path');
const load = f => {
  const j = JSON.parse(fs.readFileSync(f, 'utf8')), n = j.nodes, m = new Map();
  const res = v => {
    if (v && typeof v === 'object' && !Array.isArray(v) && 'r' in v && Object.keys(v).length === 1) {
      const i = v.r; if (m.has(i)) return m.get(i);
      const nd = n[i]; let o;
      if (nd[0] === 'a') { o = []; m.set(i, o); nd[1].forEach(x => o.push(res(x))); }
      else { o = {}; m.set(i, o); nd[1].forEach(([k, x]) => { o[k] = res(x); }); }
      return o;
    }
    return v;
  };
  const R = res(j.root);
  for (const o of m.values()) if (o && !Array.isArray(o) && typeof o.name === 'string' && o.type) o.name = nom(o.name);
  return R;
};
// noms de cartes : la casse de cards_unique.csv (« Ride the Wind » -> « Ride The Wind »)
const NOMS = {};
for (const l of fs.readFileSync(path.join(__dirname, '../../cards/cards_unique.csv'), 'utf8').split('\n').slice(1)) {
  const m = l.match(/^[^,]*,[^,]*,[^,]*,[^,]*,(?:"((?:[^"]|"")*)"|([^,]*)),/);
  if (m) { const n = (m[1] || m[2] || '').replace(/""/g, '"'); NOMS[n.toLowerCase()] = n; }
}
const nom = n => NOMS[String(n || '').toLowerCase()] || n || '';
const Z = ['battlefieldA', 'battlefieldB'], ty = c => String(c.type || '').toLowerCase();
const emp = c => (c.customLabels || []).some(l => /empowered/i.test(JSON.stringify(l)));
function side(p) {
  const b = p.board, all = ['base', ...Z].flatMap(z => b[z] || []);
  const gear = id => all.filter(g => g.attachedToCardId === id).map(g => g.name);
  const unit = c => ({ n: c.name, x: !!c.exhausted, e: emp(c), g: gear(c.id), t: c.source === 'token' });
  const units = z => (b[z] || []).filter(c => ty(c) === 'unit' && !c.hidden).map(unit);
  return {
    hand: (b.hand || []).map(c => c.name || ''), deck: (b.deck || []).map(c => c.name || ''), trash: (b.trash || []).map(c => c.name || ''),
    champ: (b.champion || []).length > 0, base: units('base'), bfs: Z.map(units),
    gear: ['base', ...Z].flatMap((z, i) => (b[z] || []).filter(c => ty(c) === 'gear' && !c.attachedToCardId && !c.hidden).map(c => ({ n: c.name, x: !!c.exhausted, l: i - 1 }))),
    hid: Z.map(z => (b[z] || []).filter(c => c.hidden).map(c => c.name || '')),
    runes: (b.runeArea || []).map(r => [String(r.name || '').replace(/ Rune$/, ''), !!r.exhausted]),
    rdeck: (b.runeDeck || []).map(r => String(r.name || '').replace(/ Rune$/, '')), pts: b.score || 0, xp: b.legendXp || 0, leg: (b.legend || []).some(emp),
  };
}
const ids = (p, z) => (p.board[z] || []).filter(c => !c.isPlaceholder).map(c => c.id);
function tours(f) {
  const R = load(f), F = R.frames.filter(x => x.state.phase === 'in_game' && x.state.activeTurnPlayerId), out = [];
  if (!F.length) return out;
  const P0 = F[0].state.players.slice().sort((a, b) => a.seat - b.seat);
  const deck = P0.map(p => { const d = p.registeredDeck || p.submittedDeck || p.deck; return d; });
  let i = 0;
  while (i < F.length) {
    const t = F[i].state.turnNumber, a = F[i].state.activeTurnPlayerId; let j = i;
    while (j < F.length && F[j].state.turnNumber === t && F[j].state.activeTurnPlayerId === a) j++;
    const G = F.slice(i, j).filter(x => x.state.activeTurnStep === 'main'); const fin = j < F.length; i = j;
    if (!G.length || !fin) continue;   // dernier tour : partie abandonnée ou finie
    const pl = (s, id) => s.players.find(p => p.id === id), me = s => pl(s, a);
    // début : dernière image avant que le joueur actif perde une carte en main ou déplace une unité
    let k = 0;
    for (; k + 1 < G.length; k++) {
      const x = me(G[k].state), y = me(G[k + 1].state), hy = new Set(ids(y, 'hand'));
      const parti = ids(x, 'hand').some(id => !hy.has(id));
      const lieu = p => ['base', ...Z, 'champion'].flatMap(z => (p.board[z] || []).filter(c => ty(c) !== 'gear').map(c => c.id + z)).sort().join();
      if (parti || lieu(x) !== lieu(y)) break;
    }
    const s0 = G[Math.min(k, G.length - 1)].state, s1 = G[G.length - 1].state, ord = s => s.players.slice().sort((p, q) => p.seat - q.seat);
    const A = ord(s0), B = ord(s1), who = A.findIndex(p => p.id === a);
    if ((A[who].board.hand || []).some(c => !c.name)) continue;
    const h1 = new Set(ids(B[who], 'hand')), joue = (A[who].board.hand || []).filter(c => !h1.has(c.id)).map(c => c.name);
    if ((A[who].board.champion || []).length && !(B[who].board.champion || []).length) joue.push(A[who].board.champion[0].name);
    out.push({
      id: path.basename(f, '.json'), t, me: who, bf: A.map(p => nom(p.selectedBattlefield)), leg: A.map(p => ((p.board.legend || [])[0] || {}).name),
      champ: A.map(p => ((P0.find(q => q.id === p.id).board.champion || [])[0] || {}).name || null),
      deb: A.map(side), fin: B.map(side), joue, dates: R.createdAt,
    });
  }
  return out;
}
const [sortie, ...dirs] = process.argv.slice(2);
let n = 0, nf = 0; const w = fs.createWriteStream(sortie);
for (const d of dirs) for (const f of fs.readdirSync(d).filter(x => x.endsWith('.json'))) {
  try { const T = tours(path.join(d, f)); nf++; for (const t of T) { w.write(JSON.stringify(t) + '\n'); n++; } }
  catch (e) { console.error('écarté : ' + f + ' : ' + e.message); }
}
w.end(); console.log(`${nf} replays, ${n} tours`);
