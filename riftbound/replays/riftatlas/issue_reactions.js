// Issue des showdowns selon qu'une réaction y est jouée : humains (humains_50.json) et IA (dossier de l'outil `mesures`).
//   node issue_reactions.js <humains_50.json> <dossier IA> [...]
// Fenêtre de showdown comme dans reactions.js, mais l'issue est lue jusqu'au déplacement suivant ou à la fin du tour :
// « conquête » si le joueur actif marque un point de conquête avant. Taux de conquête ± erreur type (n fenêtres).
const fs = require('fs');
const path = require('path');
const NAMES = ['Akali', 'LeBlanc'];

function windows(lines) { // lines : [{tp, who, move, play, conq, end}]
  const W = []; let w = null;
  const close = () => { if (w) W.push(w); w = null; };
  for (const l of lines) {
    if (l.end) { close(); continue; }
    if (l.move) { close(); w = { def: 0, att: 0, conq: 0 }; continue; }
    if (!w) continue;
    if (l.conq) w.conq = 1;
    if (l.play && !w.conq) { if (l.who === l.tp) w.att++; else w.def++; }
  }
  close();
  return W;
}
function human(file) {
  const W = [];
  for (const g of JSON.parse(fs.readFileSync(file, 'utf8'))) {
    const L = []; let tp = null;
    for (const l of g.log.split('\n')) {
      const h = l.match(/^== T\S+ ([AB])/);
      if (h) { tp = h[1]; L.push({ end: 1 }); continue; }
      if (!tp) continue;
      const who = l[0] === 'A' || l[0] === 'B' ? l[0] : null;
      L.push({ tp, who,
        move: who === tp && /^[AB] moved .+ to (?!base|trash|hand|deck|banish)/i.test(l) && !/ from .+ to /.test(l),
        play: /^[AB] [Pp]layed .+ from hand/.test(l), conq: who === tp && /conquered .* and scored/.test(l), end: /ended their turn/.test(l) });
    }
    W.push(...windows(L));
  }
  return W;
}
function ai(dir) {
  const W = [];
  for (const fn of fs.readdirSync(dir).filter(x => /^seed_\d+\.json$/.test(x)).sort()) {
    const r = JSON.parse(fs.readFileSync(path.join(dir, fn), 'utf8'));
    const L = []; let t = -1;
    for (const f of r.frames) {
      const tp = f.st.tp;
      if (f.st.t !== t) { t = f.st.t; L.push({ end: 1 }); }
      for (const [, tx] of f.ev) {
        const who = NAMES.findIndex(n => tx.startsWith(n + ' '));
        L.push({ tp, who, move: who === tp && / déplace .+ vers (?!la base)/.test(tx),
          play: who >= 0 && /^(Akali|LeBlanc) joue /.test(tx), conq: who === tp && /point \(conquête/.test(tx) });
      }
    }
    const w = windows(L);
    if (w.length > 400) { console.error('écartée (boucle) : ' + fn); continue; }
    W.push(...w);
  }
  return W;
}
const rate = a => { const n = a.length; if (!n) return '—'; const p = a.reduce((x, w) => x + w.conq, 0) / n; return `${(100 * p).toFixed(0)} % ± ${(100 * Math.sqrt(p * (1 - p) / n)).toFixed(0)} (${n})`; };
function report(label, W) {
  console.log(`\n== ${label} : ${W.length} fenêtres`);
  console.log('  conquête, aucune carte jouée              ' + rate(W.filter(w => !w.def && !w.att)));
  console.log('  conquête, le défenseur réagit seul        ' + rate(W.filter(w => w.def && !w.att)));
  console.log('  conquête, l\'attaquant joue seul           ' + rate(W.filter(w => !w.def && w.att)));
  console.log('  conquête, les deux jouent                 ' + rate(W.filter(w => w.def && w.att)));
  const d = W.filter(w => w.def);
  console.log('  réactions du défenseur par fenêtre où il réagit : ' + (d.reduce((a, w) => a + w.def, 0) / d.length).toFixed(2));
}
const [hf, ...dirs] = process.argv.slice(2);
report('humains', human(hf));
for (const d of dirs) report('IA ' + path.basename(d), ai(d));
