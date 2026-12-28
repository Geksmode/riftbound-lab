// Effets de match, famille « impacts » (dégâts, mort, Might, stun, empower, XP). Règle : un seul geste par
// évènement, fait par l'objet réel ; aucun texte, aucune information cachée.
(() => {
  const R = FX.rnd, px = v => v + "px", petit = () => MOBILE.matches;
  const VIF = "cubic-bezier(.15,.8,.25,1)", CALME = "cubic-bezier(.45,0,.55,1)";
  // la carte vient d'être redessinée (show() passe deux fois) : on agit juste après
  const plusTard = f => setTimeout(() => { if (FX.full()) f(); }, 30);
  // trait d'encre effilé (liseré papier pour rester lisible) : se trace, reste, s'efface dans le même sens
  function trait(b, { y, long, ep, ang, delai = 0, dur = 380 }) {
    const c = FX.node("", "fx-impacts-cadre", `left:${px(b.x - b.w / 2)};top:${px(b.y - b.h / 2)};width:${px(b.w)};height:${px(b.h)};rotate:${b.rot || 0}deg`);
    c.innerHTML = `<div class="fx-impacts-trait" style="left:${px((b.w - long) / 2)};top:${px(y - ep / 2)};width:${px(long)};height:${px(ep)};rotate:${ang}deg"><i></i><i></i></div>`;
    c.firstChild.animate([{ clipPath: "inset(-50% 100% -50% 0)", easing: VIF }, { clipPath: "inset(-50% 0% -50% 0)", offset: .2 }, { clipPath: "inset(-50% 0% -50% 0)", offset: .62, easing: "ease-in" }, { clipPath: "inset(-50% 0% -50% 100%)" }],
      { duration: dur, delay: delai, fill: "both" });
    FX.fly(c, [{ opacity: 1 }, { opacity: 1 }], delai + dur);
  }

  // --- dégâts : une entaille en travers de la carte ; sa taille dit la force (1-2, 3-5, 6 et plus)
  FX.on("damage", ({ uid, d }) => { if (FX.full()) plusTard(() => {
    let b = FX.box(FX.unit(uid)); if (!b) return;
    if (b.rot) b = { x: b.x, y: b.y, w: b.h, h: b.w, rot: 0 };   // carte épuisée : le trait reste penché comme pour le joueur
    const f = d >= 6 ? 2 : d >= 3 ? 1 : 0;
    trait(b, { y: b.h * R(.42, .56), long: Math.hypot(b.w, b.h) * [.65, .95, 1.25][f], ep: b.w * [.03, .055, .08][f], ang: (R() < .5 ? -1 : 1) * R(22, 48), dur: [320, 400, 520][f] });
  }); });

  // --- mort : la carte est tranchée en deux, s'immobilise, puis ses deux moitiés vont à la défausse de son propriétaire
  let lot = 0;   // morts d'un même passage : léger décalage
  FX.on("death", ({ uid, pid, n, at, to, from: b, combat }) => {
    if (!FX.full() || !b) return;
    if (!lot) setTimeout(() => lot = 0, 0);
    const delai = Math.min(lot++, 4) * 70, sens = R() < .5;
    let a = R(64, 78), c = R(24, 38); if (sens) [a, c] = [c, a];            // hauteur de la coupe à gauche et à droite (%)
    const ang = Math.atan2((c - a) / 100 * b.h, b.w), rot = (b.rot || 0) * Math.PI / 180;
    const nx = Math.sin(ang + rot), ny = -Math.cos(ang + rot), ecart = b.w * (combat ? .24 : .12);   // normale à la coupe, à l'écran
    const pile = to === "trash" && FX.box(FX.zone("trash", at));
    [[`polygon(0% 0%,100% 0%,100% ${c}%,0% ${a}%)`, 1], [`polygon(0% ${a}%,100% ${c}%,100% 100%,0% 100%)`, -1]].forEach(([forme, s]) => {
      const g = FX.ghost(b, { name: n, ex: exU(uid, n, pid), cls: "fx-impacts-moitie" }); g.style.clipPath = forme;
      const ouvert = { translate: `${s * nx * ecart}px ${s * ny * ecart}px`, rotate: (b.rot || 0) + s * (sens ? 1 : -1) * (combat ? 11 : 5) + "deg" };
      const fin = pile ? { translate: `${pile.x - b.x}px ${pile.y - b.y}px`, rotate: (pile.rot || 0) + "deg", scale: String(pile.w / b.w), opacity: .2 }
        : { ...ouvert, translate: `${s * nx * ecart}px ${s * ny * ecart + b.h * .3}px`, scale: "1", opacity: 0 };
      const repos = { translate: "0px 0px", rotate: (b.rot || 0) + "deg", scale: "1", opacity: 1 };
      FX.fly(g, [repos, { ...repos, offset: .2, easing: VIF }, { ...ouvert, scale: "1", opacity: 1, offset: .38 }, { ...ouvert, scale: "1", opacity: 1, offset: .52, easing: CALME }, fin],
        { duration: 720, delay: delai });
    });
    trait(b, { y: (a + c) / 200 * b.h, long: Math.hypot(b.w, (a - c) / 100 * b.h) * (combat ? 1.6 : 1.2), ep: b.w * (combat ? .09 : .045), ang: ang * 180 / Math.PI, delai, dur: 340 });
  });

  // --- un seul geste de la carte ou de son chiffre. Une carte épuisée est tournée : « vers le haut » est alors son axe x.
  const couchee = el => !!(el && el.closest(".slot.x"));
  const geste = (get, images, duree) => plusTard(() => { if (get()) FX.anim(get, images(couchee(get())), { duration: duree }); });
  const haut = (y, x) => ({ translate: x ? `${-y}px 0px` : `0px ${y}px` });
  // renforcée : la carte est levée d'un coup, tenue, reposée
  FX.on("empower", ({ uid, legend, n, pid }) => { if (!FX.full()) return;
    const get = () => { if (!legend) return FX.unit(uid); const z = FX.zone("legend", pid); return z && z.querySelector(`[data-card="${CSS.escape(n)}"]`); };
    const y = petit() ? -5 : -8;
    geste(get, () => [{ translate: "0px 0px", easing: VIF }, { translate: `0px ${y}px`, offset: .28 }, { translate: `0px ${y}px`, offset: .45, easing: CALME }, { translate: "0px 0px" }], 480);
  });
  // étourdie : la carte est frappée de travers, reste ainsi un instant, revient
  FX.on("stun", ({ uid }) => { if (FX.full()) geste(() => FX.unit(uid), () => [{ rotate: "0deg", easing: VIF }, { rotate: "-9deg", offset: .14 }, { rotate: "-9deg", offset: .42, easing: CALME }, { rotate: "0deg" }], 600); });
  // Might : le nouveau chiffre arrive par le bas s'il monte, par le haut s'il baisse, et s'arrête net
  const arrive = (get, by) => geste(get, x => [{ ...haut(by > 0 ? 12 : -12, x), opacity: 0 }, { ...haut(0, x), opacity: 1 }].map((k, i) => i ? k : { ...k, easing: VIF }), 300);
  FX.on("might", ({ uid, by }) => { if (FX.full() && by) arrive(() => { const e = FX.unit(uid); return e && e.querySelector(".mt"); }, by); });
  // XP : même geste sur le compteur du joueur
  FX.on("xp", ({ pid, by }) => { if (FX.full()) arrive(() => document.querySelector(`#board .half.${pid === MEP ? "p0" : "p1"} .counts span`), by); });
})();
