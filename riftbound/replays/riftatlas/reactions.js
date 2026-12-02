// Quand les cartes sont jouées par rapport aux showdowns : humains (humains_50.json) et IA (dossier de l'outil `mesures`).
//   node reactions.js <humains_50.json> <dossier IA> [<dossier IA 2> ...]
// Fenêtre de showdown : du déplacement d'une unité du joueur actif vers un battlefield jusqu'à la conquête, aux dégâts
// de combat, au déplacement suivant ou à la fin du tour. Chaque carte jouée de la main est classée :
//   att  : par le joueur actif, pendant sa fenêtre de showdown (sort de combat de l'attaquant)
//   def  : par l'adversaire, pendant la fenêtre (réaction du défenseur)
//   hors : par l'adversaire, hors fenêtre (réponse à une carte, unité à vitesse de réaction)
//   main : par le joueur actif, hors fenêtre (jeu normal du tour)
// Moyenne par partie ± erreur type. Le simulateur humain est manuel : une fenêtre s'y ferme à « conquered »,
// « ended showdown responses » ne la ferme pas (les joueurs l'annoncent avant de retirer les unités mortes).
const fs = require('fs');
const path = require('path');

function human(file) {
  const out = [];
  for (const g of JSON.parse(fs.readFileSync(file, 'utf8'))) {
    const c = { att: 0, def: 0, hors: 0, main: 0, sd: 0, names: {} };
    let tp = null, win = false;
    for (const l of g.log.split('\n')) {
      const h = l.match(/^== T\S+ ([AB])/);
      if (h) { tp = h[1]; win = false; continue; }
      if (!tp) continue;
      const who = l[0] === 'A' || l[0] === 'B' ? l[0] : null;
      if (who === tp && /^[AB] moved .+ to (?!base|trash|hand|deck|banish)/i.test(l) && !/ from .+ to /.test(l)) { if (!win) c.sd++; win = true; continue; }
      if (/conquered .* and scored|ended their turn/.test(l)) { win = false; continue; }
      const m = l.match(/^([AB]) [Pp]layed (.+?) from hand/);
      if (m) {
        const k = m[1] === tp ? (win ? 'att' : 'main') : (win ? 'def' : 'hors');
        c[k]++;
        if (k !== 'main') c.names[k + ' ' + m[2]] = (c.names[k + ' ' + m[2]] || 0) + 1;
      }
    }
    out.push(c);
  }
  return out;
}

const NAMES = ['Akali', 'LeBlanc'];
function ai(dir) {
  const out = [];
  for (const fn of fs.readdirSync(dir).filter(x => /^seed_\d+\.json$/.test(x)).sort()) {
    const r = JSON.parse(fs.readFileSync(path.join(dir, fn), 'utf8'));
    const c = { att: 0, def: 0, hors: 0, main: 0, sd: 0, names: {} };
    let win = false, t = -1, loop = 0;
    for (const f of r.frames) {
      const tp = f.st.tp;
      if (f.st.t !== t) { t = f.st.t; win = false; }
      for (const [, tx] of f.ev) {
        const who = NAMES.findIndex(n => tx.startsWith(n + ' '));
        if (who === tp && / déplace .+ vers (?!la base)/.test(tx)) { if (!win) c.sd++; win = true; loop++; continue; }
        if (/prend le contrôle|Dégâts de combat/.test(tx)) { win = false; continue; }
        const m = tx.match(/^(Akali|LeBlanc) joue (.+?)( — | \(|$)/);
        if (m && who >= 0) {
          const k = who === tp ? (win ? 'att' : 'main') : (win ? 'def' : 'hors');
          c[k]++;
          if (k !== 'main') c.names[k + ' ' + m[2]] = (c.names[k + ' ' + m[2]] || 0) + 1;
        }
      }
    }
    if (loop > 400) { console.error('écartée (boucle) : ' + fn); continue; }
    out.push(c);
  }
  return out;
}

const ms = a => { const n = a.length, m = a.reduce((x, y) => x + y, 0) / n; const v = a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1); return `${m.toFixed(2)} ± ${Math.sqrt(v / n).toFixed(2)}`; };
function report(label, G) {
  console.log(`\n== ${label} (${G.length} parties)`);
  for (const k of ['sd', 'att', 'def', 'hors', 'main']) console.log(`  ${({ sd: 'fenêtres de showdown', att: 'cartes de l\'attaquant en showdown', def: 'réactions du défenseur en showdown', hors: 'cartes adverses hors showdown', main: 'cartes du tour hors showdown' })[k].padEnd(38)} ${ms(G.map(g => g[k]))} par partie`);
  console.log(`  ${'réactions du défenseur par fenêtre'.padEnd(38)} ${(G.reduce((a, g) => a + g.def, 0) / G.reduce((a, g) => a + g.sd, 0)).toFixed(3)}`);
  console.log(`  ${'cartes de l\'attaquant par fenêtre'.padEnd(38)} ${(G.reduce((a, g) => a + g.att, 0) / G.reduce((a, g) => a + g.sd, 0)).toFixed(3)}`);
  const tot = {};
  for (const g of G) for (const n in g.names) tot[n] = (tot[n] || 0) + g.names[n];
  for (const k of ['def', 'att', 'hors']) {
    const top = Object.entries(tot).filter(x => x[0].startsWith(k + ' ')).sort((a, b) => b[1] - a[1]).slice(0, 8).map(x => `${x[0].slice(k.length + 1)} ×${x[1]}`).join(', ');
    console.log(`  ${k} : ${top}`);
  }
}
const [hf, ...dirs] = process.argv.slice(2);
report('humains', human(hf));
for (const d of dirs) report('IA ' + path.basename(d), ai(d));
