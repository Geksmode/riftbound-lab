// Aide commune aux robots : une action rangée sous « ⋯ » (client.js, plus) ne se touche qu'une fois ce menu ouvert. Ouvre-le
// par un vrai clic (ou toucher) sur « ⋯ », comme un joueur ; ne fait rien si l'action est déjà à l'écran.
export async function ouvrePlus(pg, sel, doigt) {
  const l = pg.locator(sel).first(); if (!(await l.count())) return;
  const h = await l.evaluateHandle(e => { const d = e.closest("details.plus:not([open])"); return d && !e.closest("summary") ? d.querySelector("summary") : null; }), s = h.asElement();
  if (!s) return;
  await s.scrollIntoViewIfNeeded(); await (doigt ? s.tap() : s.click()); await pg.waitForTimeout(80);
}
// Main de l'adversaire révélée par mon effet (Scuttle Crab…) : la partie attend « Continuer », sans limite de temps. Un robot qui joue
// des parties entières appelle passeMain(contexte) pour la fermer comme un joueur ; window.GARDE_MAIN = true la laisse ouverte.
export const passeMain = ctx => ctx.addInitScript(() => { setInterval(() => { const k = document.getElementById("bMainVue"); if (k && !window.GARDE_MAIN) k.click(); }, 100); });
