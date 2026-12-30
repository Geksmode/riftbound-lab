// Installation (manifeste) et hors ligne (service worker, sw.js écrit par build.sh) : seulement pour la page servie en
// http(s) au premier niveau (ni fichier local, ni cadre d'un artefact), et sans bruit si le navigateur refuse.
(function () {
  try {
    if (window.top !== window || !/^https?:$/.test(location.protocol)) return;
    for (const [rel, href] of [["manifest", "manifest.webmanifest"], ["apple-touch-icon", "icone-180.png"]]) {
      const l = document.createElement("link"); l.rel = rel; l.href = href; document.head.appendChild(l);
    }
    const sw = navigator.serviceWorker;
    if (!sw) return;
    let had = !!sw.controller;
    // une nouvelle version a pris la main : on le dit, on ne recharge jamais tout seul (partie en cours)
    sw.addEventListener("controllerchange", () => {
      if (had && !document.getElementById("newVer")) {
        document.body.insertAdjacentHTML("beforeend", `<div class="newver" id="newVer" role="status"><span>Nouvelle version disponible :</span><button id="newVerGo">recharger</button><button id="newVerNo" aria-label="Fermer">✕</button></div>`);
        document.getElementById("newVerGo").onclick = () => location.reload();
        document.getElementById("newVerNo").onclick = () => document.getElementById("newVer").remove();
      }
      had = true;
    });
    // moteur chargé d'abord (ou en échec) : sw.js en garde alors la copie au lieu de le télécharger en même temps que la page
    Promise.resolve(ENGDEP).catch(() => {}).then(() => sw.register("sw.js")).then(reg => {
      document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
  } catch (e) {}
})();
