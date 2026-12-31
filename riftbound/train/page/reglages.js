let PN = ["Akali", "LeBlanc"];
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Réglages d'affichage (menu ♪, section « Affichage »), gardés dans le navigateur : taille des cartes en jeu sur ordinateur
// (70 à 130 %, clé rbt-cs), totaux de Might par battlefield (rbt-might), « préviens-moi quand c'est à moi » (titre de
// l'onglet et vibration, rbt-alert), écran maintenu allumé pendant une partie (rbt-wake). Tout est activé par défaut.
const SET = { cs: Math.max(70, Math.min(130, +(store.get("rbt-cs") || 100) || 100)), might: store.get("rbt-might") !== "0",
  alert: store.get("rbt-alert") !== "0", wake: store.get("rbt-wake") !== "0", anim: store.get("rbt-anim") !== "0",
  fx: store.get("rbt-fx") !== "0",   // effets de match : cartes qui volent, éclats, bandeaux (2026-12-24, fx.js)
  incl: store.get("rbt-incl") !== "0",   // table inclinée, ordinateur seulement (2026-12-26, incline())
  prev: store.get("rbt-prev") !== "0",   // prévision de combat (2026-12-21)
  vit: store.get("rbt-vit") === "1",   // vitesse de Sehuy : rapide = pauses entre ses coups divisées par 3 (2026-12-30)
  one: store.get("rbt-one") !== "0", autopass: store.get("rbt-autopass") !== "0" };   // jouer en un clic une carte qui n'a qu'une façon d'être jouée (rbt-one, 2026-12-10)
function setApply() { document.documentElement.style.setProperty("--cs", SET.cs / 100); }
setApply();
