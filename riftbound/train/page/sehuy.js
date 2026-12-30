// ---------- Sehuy, l'ours de l'observatoire : l'adversaire quand l'IA joue contre toi (2026-12-24, docs/wiki/pages/sehuy.md). La légende
// qu'il joue garde son nom (PN, parties enregistrées, Bilan). Pas de Sehuy dans un duel, au tutoriel (Darius) ni au bac à sable.
const RIVAL = "Sehuy";
const rival = () => !DU && !(TUTO && TUTO.meta === META) && !bacOn() && !(RP && RP.g && (RP.g.duel || RP.g.kind === "duel"));
const foe = () => rival() ? RIVAL : PN[OPP()];
const tete = (n, h = "calme") => `decors/sehuy-${Math.max(1, Math.min(10, +n || 6))}-${h}.webp`;
const rivalLvl = () => { const g = RP ? RP.g : REC; return g ? +lvlOf(g) || 6 : 6; };
// humeur : seulement ce qui se voit déjà (il réfléchit, la partie est finie), jamais un indice sur sa main
const humeur = v => v && v.winner === 0 ? "clos" : v && v.busy ? "pense" : "calme";
const foeHTML = () => rival() ? `<img class="sehuy" src="${tete(rivalLvl(), humeur(V))}" width="46" height="46" alt=""><span class="snm">${RIVAL}<small>joue ${esc(PN[OPP()].replace(/ \((IA|AI)\)$/, ""))}</small></span>` : esc(PN[OPP()]);
// Journal : le moteur nomme les joueurs par leur légende. On ne remplace que les places où il écrit un joueur (formules de
// rust/src/replay.rs), jamais une carte : « Vi meurt » reste la carte Vi.
const DIRE_V = "joue|active|déplace|cache une|paie|révèle|prend le contrôle|perd le contrôle|pioche|est à court|termine|passe|\\+\\d+ point|plays|activates|moves|hides|pays|reveals|takes control|loses control|draws|runs out|ends|passes";
function dire(t) {
  if (!rival()) return t;
  const n = PN[OPP()].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return t.replace(new RegExp(`^${n}(?= (?:${DIRE_V})| :|: | WINS$)`), RIVAL).replace(new RegExp(`((?:, attaquant|, initiative|, attacker|^VICTOIRE de) |^(?:Tour|Turn) \\d+, (?:à )?)${n}(?=$| de jouer| to play)`), "$1" + RIVAL);
}
const lvlName = l => +l ? `niveau ${+l}` : "normale";
async function thinking(p) {
  const t0 = Date.now(), tick = setInterval(() => { const x = $("thinkSec"), n = Math.floor((Date.now() - t0) / 1000); if (x && n >= 2) x.textContent = " · " + n + " s"; }, 500);
  try { return await p; } finally { clearInterval(tick); }
}

