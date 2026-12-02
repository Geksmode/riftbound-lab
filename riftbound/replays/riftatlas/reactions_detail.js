// Réactions de l'IA, une par une : à quoi a servi chaque carte jouée pendant le tour adverse ?
//   node reactions_detail.js <dossier de l'outil `mesures`> [nombre d'exemples à afficher]
// Pour chaque carte jouée par le joueur qui n'a pas le tour :
//   - contexte : showdown ouvert (« Showdown à » / « COMBAT à ») ou non ;
//   - Might des deux camps sur le battlefield juste avant la carte (état de l'image précédente) ;
//   - Might à la résolution du combat (ligne « Dégâts de combat : attaquants X contre défenseurs Y ») ;
//   - issue : l'attaquant marque-t-il la conquête avant son déplacement suivant ou la fin du tour ?
//   - évaluation de la position pour le joueur qui réagit (`ev0` des images), avant la carte et après sa résolution.
// Classes (showdown) : « gagnait déjà » (Might du défenseur > attaquant avant la carte), « sauve » (ne gagnait pas,
// l'attaquant ne conquiert pas), « ne suffit pas » (ne gagnait pas, l'attaquant conquiert quand même).
const fs = require('fs');
const path = require('path');
const NAMES = ['Akali', 'LeBlanc'];
const dir = process.argv[2], nEx = +(process.argv[3] || 0);

const R = [];
for (const fn of fs.readdirSync(dir).filter(x => /^seed_\d+\.json$/.test(x)).sort()) {
  const r = JSON.parse(fs.readFileSync(path.join(dir, fn), 'utf8'));
  const F = r.frames;
  if (F.length > 3000) continue; // partie à boucle
  // lignes à plat : (image, texte)
  const L = [];
  F.forEach((f, i) => f.ev.forEach(e => L.push({ i, tx: e[1], t: f.st.t, tp: f.st.tp })));
  let sd = null; // {bf, start}
  for (let k = 0; k < L.length; k++) {
    const l = L[k];
    if (k && L[k - 1].t !== l.t) sd = null;
    let m = l.tx.match(/^(?:Showdown|COMBAT) à (.+?), /);
    if (m) { sd = { bf: m[1] }; continue; }
    if (/Dégâts de combat|prend le contrôle/.test(l.tx)) { /* la fenêtre reste lue pour l'issue */ }
    if (/ déplace .+ vers /.test(l.tx)) sd = null;
    m = l.tx.match(/^(Akali|LeBlanc) joue (.+?)( — (.*)| \(.*|)$/);
    if (!m) continue;
    const who = NAMES.indexOf(m[1]);
    if (who === l.tp) continue;                       // seulement le joueur qui n'a pas le tour
    const before = F[Math.max(0, l.i - 1)].st;
    const rec = { seed: r.seed, t: l.t, card: m[2], cible: m[4] || '', sd: !!sd, bf: sd ? sd.bf : null, k };
    if (sd) {
      const b = before.bfs.find(x => x.n === sd.bf);
      if (b) {
        rec.defM = b.u.filter(u => u.c === who).reduce((a, u) => a + u.m, 0);
        rec.attM = b.u.filter(u => u.c !== who).reduce((a, u) => a + u.m, 0);
        rec.defN = b.u.filter(u => u.c === who).length;
      }
    }
    // suite : dégâts de combat, conquête, résolution de la carte
    let res = null;
    for (let q = k + 1; q < L.length && L[q].t === l.t; q++) {
      const x = L[q].tx;
      if (res === null && x.startsWith('Résolution : ' + m[2])) res = L[q].i;
      if (sd && rec.fin === undefined) {
        const d = x.match(/Dégâts de combat : attaquants (-?\d+) contre défenseurs (-?\d+)/);
        if (d) rec.fin = [+d[1], +d[2]];
      }
      if (sd && new RegExp('^' + NAMES[l.tp] + ' \\+\\d+ point \\(conquête de ' + sd.bf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(x)) rec.conq = true;
      if (/ déplace .+ vers /.test(x)) break;
    }
    const sign = who === 0 ? 1 : -1;
    const e0 = F[Math.max(0, l.i - 1)].ev0, e1 = F[Math.min(F.length - 1, (res === null ? l.i : res) + 1)].ev0;
    rec.dEv = sign * (e1 - e0);
    rec.resolue = res !== null;
    if (rec.sd && rec.defM !== undefined) rec.cls = rec.defM > rec.attM ? 'gagnait déjà' : (rec.conq ? 'ne suffit pas' : 'sauve');
    rec.ctx = L.slice(Math.max(0, k - 4), k + 9).map(z => (z === l ? '>> ' : '   ') + z.tx);
    R.push(rec);
  }
}

const ms = a => { const n = a.length; if (!n) return '—'; const m = a.reduce((x, y) => x + y, 0) / n; const v = n > 1 ? a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1) : 0; return `${m.toFixed(2)} ± ${Math.sqrt(v / n).toFixed(2)} (${n})`; };
const pct = (a, n) => `${a} (${(100 * a / n).toFixed(0)} % ± ${(100 * Math.sqrt(a / n * (1 - a / n) / n)).toFixed(0)})`;
const top = (a, n = 8) => { const c = {}; a.forEach(r => c[r.card] = (c[r.card] || 0) + 1); return Object.entries(c).sort((x, y) => y[1] - x[1]).slice(0, n).map(x => `${x[0]} ×${x[1]}`).join(', '); };

const S = R.filter(r => r.sd && r.cls), H = R.filter(r => !r.sd), X = R.filter(r => r.sd && !r.cls);
console.log(`${path.basename(dir)} : ${R.length} cartes jouées pendant le tour adverse (${S.length} en showdown avec unités lues, ${X.length} en showdown sans battlefield lu, ${H.length} hors showdown)`);
console.log('\nEn showdown (le joueur qui réagit défend) :');
for (const c of ['sauve', 'ne suffit pas', 'gagnait déjà']) {
  const a = S.filter(r => r.cls === c);
  console.log(`  ${c.padEnd(15)} ${pct(a.length, S.length).padEnd(22)} gain d'évaluation ${ms(a.map(r => r.dEv))}`);
  console.log(`  ${''.padEnd(15)} ${top(a)}`);
}
const sans = S.filter(r => r.defN === 0);
console.log(`  dont sans unité à défendre sur le battlefield : ${pct(sans.length, S.length)}`);
console.log('\nHors showdown :');
console.log(`  gain d'évaluation ${ms(H.map(r => r.dEv))} ; sans gain (≤ 0) : ${pct(H.filter(r => r.dEv <= 0).length, H.length)}`);
console.log(`  toutes : ${top(H, 10)}`);
console.log(`  sans gain : ${top(H.filter(r => r.dEv <= 0), 10)}`);
console.log(`\nToutes : gain d'évaluation ${ms(R.map(r => r.dEv))} ; sans gain (≤ 0) : ${pct(R.filter(r => r.dEv <= 0).length, R.length)} ; non résolues (contrées ou sans ligne de résolution) : ${pct(R.filter(r => !r.resolue).length, R.length)}`);
if (nEx) {
  const pick = [...S.filter(r => r.cls === 'ne suffit pas').slice(0, Math.ceil(nEx / 3)), ...S.filter(r => r.cls === 'gagnait déjà').slice(0, Math.ceil(nEx / 3)), ...H.filter(r => r.dEv <= 0).slice(0, Math.ceil(nEx / 3))];
  for (const r of pick) {
    console.log(`\n--- graine ${r.seed}, tour ${r.t}, ${r.card} [${r.sd ? r.cls + ', ' + r.bf + ', Might défenseur ' + r.defM + ' contre ' + r.attM + (r.fin ? ', combat ' + r.fin[1] + ' contre ' + r.fin[0] : '') : 'hors showdown'}], évaluation ${r.dEv >= 0 ? '+' : ''}${r.dEv.toFixed(1)}`);
    console.log(r.ctx.join('\n'));
  }
}
