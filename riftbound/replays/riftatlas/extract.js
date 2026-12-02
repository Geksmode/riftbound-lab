// Extraction d'un replay Rift Atlas (bouton « Download replay JSON », format riftatlas-replay v2).
// Utilisé le 2026-11-29 dans la page play.riftatlas.com/replays/public/<ID> (compte connecté) :
//   rbxExtract(texteDuJson) -> { meta, turns, log }
// meta  : légendes, format, score final, dernière ligne du journal, durée.
// turns : une ligne par tour d'un joueur (mesures ci-dessous, état lu à la fin du tour).
// log   : journal lisible (A = siège 0, B = siège 1), une ligne d'état du plateau à chaque tour.
// Le simulateur est manuel : les joueurs déplacent les cartes eux-mêmes, la Might n'est pas dans les données.
function rbxExtract(text) {
  const j = JSON.parse(text);
  const n = j.nodes;
  const memo = new Map();
  // Le fichier est un graphe : {"r": i} renvoie au nœud i (["a", [...]] tableau, ["o", [[clé, valeur]...]] objet).
  const res = (v) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && 'r' in v && Object.keys(v).length === 1) {
      const i = v.r;
      if (memo.has(i)) return memo.get(i);
      const nd = n[i];
      let out;
      if (nd[0] === 'a') { out = []; memo.set(i, out); nd[1].forEach(x => out.push(res(x))); }
      else { out = {}; memo.set(i, out); nd[1].forEach(([k, x]) => { out[k] = res(x); }); }
      return out;
    }
    return v;
  };
  const R = res(j.root);
  const F = R.frames;
  const P = F[0].state.players;
  const tag = {}, nm = {};
  P.forEach(p => { tag[p.id] = p.seat === 0 ? 'A' : 'B'; nm[p.id] = p.name; });
  const strip = (t) => { for (const id in nm) { if (nm[id] && nm[id].length > 0) t = t.split(nm[id]).join(tag[id]); } return t; };
  const zones = ['battlefieldA', 'battlefieldB', 'battlefieldC', 'battlefieldToken'];
  const isUnit = c => String(c.type || '').toLowerCase() === 'unit';
  const s0 = F[0].state;
  const leg = p => (p.board.legend || []).map(c => c.name).join('+');
  const champ = p => (p.board.champion || []).map(c => c.name).join('+');
  const out = [];
  out.push('# ' + P.map(p => tag[p.id] + '=' + leg(p) + ' (champ ' + champ(p) + ')').join(' | ') + ' | ' + s0.matchFormat);
  const snap = (st) => st.players.map(p => {
    const b = p.board;
    const u = z => (b[z] || []).map(c => (c.name || '?') + (c.exhausted ? '*' : '')).join(',');
    const ru = (b.runeArea || []);
    return tag[p.id] + '[pts' + b.score + ' hand' + (b.hand || []).length + ' runes' + ru.filter(r => !r.exhausted).length + '/' + ru.length
      + ' base:' + u('base') + ' ' + zones.map((z, i) => 'ABCT'[i] + ':' + u(z)).filter(x => x.length > 2).join(' ') + ']';
  }).join(' ');
  const skip = /((exhausted|readied|recycled|channeled) \d+ .*runes?\.|drew \d+ cards?\.|ended beginning phase\.|locked in|sideboard|initiative|must choose|Roll a d20|rolled \d+\.)/;
  const seen = new Set();
  let lastTurn = -1, prev = null, cur = null;
  const turns = [];
  const fin = (c, st) => {
    const me = st.players.find(p => tag[p.id] === c.p);
    const op = st.players.find(p => tag[p.id] !== c.p);
    if (!me || !op) return;
    const b = me.board, ru = b.runeArea || [];
    c.runes = ru.length;                                   // runes en jeu à la fin du tour
    c.runesReady = ru.filter(r => !r.exhausted).length;    // runes non épuisées à la fin du tour
    c.hand = (b.hand || []).length;
    c.baseReady = (b.base || []).filter(x => isUnit(x) && !x.exhausted).length; // unités prêtes restées à la base
    c.baseUnits = (b.base || []).filter(isUnit).length;
    c.bfUnits = zones.reduce((a, z) => a + (b[z] || []).filter(isUnit).length, 0);
    c.oppBfUnits = zones.reduce((a, z) => a + (op.board[z] || []).filter(isUnit).length, 0);
    c.pts = b.score; c.oppPts = op.board.score;
  };
  const newTurn = (f, st) => {
    cur = { t: f.turnNumber, p: tag[st.activeTurnPlayerId], s: Math.round(f.elapsedMs / 1000),
      played: 0, spent: 0, oppPlayed: 0, oppSpent: 0, advE: 0, advC: 0, conq: 0, hold: 0, showd: 0, hidden: 0 };
    turns.push(cur);
  };
  for (const f of F) {
    const st = f.state;
    if (f.turnNumber !== lastTurn) {
      out.push('== T' + f.turnNumber + ' ' + tag[st.activeTurnPlayerId] + ' @' + Math.round(f.elapsedMs / 1000) + 's ' + snap(prev || st));
      lastTurn = f.turnNumber;
      if (cur && prev) fin(cur, prev);
      newTurn(f, st);
    }
    // Avancée : unité du joueur actif arrivée sur un battlefield ; contestée (advC) si l'adversaire y avait une unité, sinon vide (advE).
    if (prev && f.actionType === 'move_card' && f.actorPlayerId) {
      const me = st.players.find(p => p.id === f.actorPlayerId);
      const pme = prev.players.find(p => p.id === f.actorPlayerId);
      const opp = prev.players.find(p => p.id !== f.actorPlayerId);
      if (me && pme && opp && tag[f.actorPlayerId] === cur.p) {
        for (const z of zones) {
          const before = new Set((pme.board[z] || []).map(c => c.id));
          const add = (me.board[z] || []).filter(c => !before.has(c.id) && isUnit(c));
          if (add.length) { if ((opp.board[z] || []).some(isUnit)) cur.advC += add.length; else cur.advE += add.length; }
        }
      }
    }
    // Le journal d'un état est plafonné à 100 lignes, la plus récente en premier : on prend les lignes nouvelles.
    const fresh = [];
    for (const l of st.log) { if (!seen.has(l.id)) { seen.add(l.id); fresh.push(l); } }
    fresh.reverse();
    for (const l of fresh) {
      const a = l.authorPlayerId ? tag[l.authorPlayerId] : '';
      const own = a === cur.p;
      const tx = l.text;
      if (/played .* from hand/i.test(tx)) { if (own) cur.played++; else if (a) cur.oppPlayed++; }
      const m = tx.match(/paid (\d+)E/);                    // paiement automatique seulement : peu fiable, non utilisé
      if (m) { if (own) cur.spent += +m[1]; else if (a) cur.oppSpent += +m[1]; }
      if (/conquered .* and scored/.test(tx) && own) cur.conq++;
      if (/scored \d+ at turn start/.test(tx)) cur.hold++;
      if (l.actionType === 'battlefield_conquer_pass_focus' && own) cur.showd++;
      if (/hidden card/.test(tx) && own) cur.hidden++;
      if (skip.test(tx)) continue;
      let t = strip(tx);
      if (a && !t.startsWith(a + ' ')) t = a + ' ' + t;
      out.push(t);
    }
    prev = st;
  }
  if (cur && prev) fin(cur, prev);
  out.push('== END ' + snap(prev));
  const lastLog = prev.log[0] ? prev.log[0].text : '';
  return {
    meta: { legends: P.map(p => leg(p)), format: s0.matchFormat, frames: F.length,
      final: prev.players.map(p => p.board.score), end: strip(lastLog), secs: Math.round(F[F.length - 1].elapsedMs / 1000) },
    turns, log: out.join('\n'),
  };
}

// Dans la page d'un replay : récupère le JSON produit par le bouton officiel (sans laisser de fichier), l'extrait.
async function rbxRun() {
  const id = location.pathname.split('/').pop();
  const blobs = [];
  const o = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (b) => { blobs.push(b); return o(b); };
  const ac = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) return; return ac.call(this); };
  const restore = () => { URL.createObjectURL = o; HTMLAnchorElement.prototype.click = ac; };
  let btn = null;
  for (let i = 0; i < 60 && !btn; i++) {
    btn = [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || b.innerText || '').includes('Download replay JSON'));
    if (!btn) await new Promise(r => setTimeout(r, 250));
  }
  if (!btn) { restore(); return { id, err: 'no button' }; }
  btn.click();
  for (let i = 0; i < 80 && !blobs.length; i++) await new Promise(r => setTimeout(r, 250));
  restore();
  if (!blobs.length) return { id, err: 'no blob' };
  const r = rbxExtract(await blobs[0].text());
  r.meta.src = location.pathname;
  localStorage.setItem('rbx_r_' + id, JSON.stringify(r));
  return id + ' ok ' + r.meta.frames + ' étapes ' + r.meta.final.join('-');
}
