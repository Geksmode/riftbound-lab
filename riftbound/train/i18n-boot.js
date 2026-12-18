// Amorce de la langue (inlinée dans train.html à la place du marqueur I18N_JS). Français : I18N minimal, rien d'autre à charger.
// Anglais : charge i18n.js (le dictionnaire, ≈ 116 Ko, servi à côté de la page) de façon synchrone avant la suite de
// la page, pour que ses crochets innerHTML / textContent soient en place dès le premier rendu.
// Langue : ?lang=en|fr dans l'adresse, sinon le choix gardé (clé rbt-lang), sinon le français (même règle que i18n.js).
(function () {
  "use strict";
  let stored = null;
  try { stored = localStorage.getItem("rbt-lang"); } catch (e) {}
  const q = new URLSearchParams(location.search).get("lang");
  const lang = q === "en" || q === "fr" ? q : stored === "en" ? "en" : "fr";
  if (lang === "en") { document.write('<script src="i18n.js"><\/script>'); return; }
  if (q === "fr") { try { localStorage.setItem("rbt-lang", q); } catch (e) {} }
  const I18N = window.I18N = {
    lang, tx: () => null, t: s => s,
    set(l) {
      if (l !== "en" && l !== "fr") return;
      try { localStorage.setItem("rbt-lang", l); } catch (e) {}
      const u = new URL(location.href); u.searchParams.delete("lang");
      location.replace(u.href.replace(/[?]$/, "") + (u.search ? "&" : "?") + "lang=" + l);
    },
  };
  document.documentElement.lang = lang;
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-lang]"); if (b) I18N.set(b.dataset.lang); });
})();
