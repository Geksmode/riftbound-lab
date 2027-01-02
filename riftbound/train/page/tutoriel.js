// ------------------------------------------------------------ tutoriel (menu « Apprendre à jouer »)
// Une vraie partie, moteur complet (rien n'est simplifié) : Maître Yi contre Darius, donne fixe où tu commences
// (train.tuto), IA débutante (train.Gentle). Pensé pour quelqu'un qui ne connaît pas du tout le jeu : sept écrans
// d'intro, puis la partie guidée pas à pas. Deux sortes d'étapes, dans l'ordre :
// - leçon (info) : le coach montre une partie de la table (surlignée) et l'explique ; « Suivant » passe à la suite.
//   when(v) : la leçon attend ce moment de la partie (pendant ce temps le coach montre wait) ;
// - défi (étoile) : une chose à faire ; ok(v, U) dit qu'elle est faite.
// fx : ce que le coach surligne (sélecteur CSS) ; kw : mots du lexique à toucher sous l'explication. Des astuces de
// situation (TTIPS) arrivent une fois chacune quand le moment se présente (réponse, combat, sort jouable…).
let TUTO = null;
const ME_HAND = "#board .half.p0 .hand > .card.can", ME_ZONE = "#board .half.p0";
const TSTEPS = [
  { info: 1, t: "Bienvenue à la table", fx: "#board .bfrow",
    h: "En bas, c'est ton camp ; en haut, celui de Darius. Au milieu (surligné), les deux champs de bataille, qui rapportent les points. Lis, puis touche « Suivant ». Touche un mot en dessous pour lire sa définition.", kw: ["champ"] },
  { info: 1, t: "Lire une carte", fx: "#fbar .mull",
    h: "Voici ta main de départ : 4 cartes. La pastille dorée en haut à gauche, c'est le coût en énergie. Touche « Lire » sous une carte (ou passe la souris dessus) pour l'agrandir et lire son texte ; ses mots-clés sont expliqués dessous.", kw: ["energie", "unite", "sort"] },
  { t: "Garde ta main", fx: "#bKeep",
    h: "Avant de commencer, tu peux renvoyer jusqu'à 2 cartes pour en piocher d'autres : c'est le mulligan. Ta main est bonne : deux Pit Rookie à 2 énergie, jouables tout de suite. Touche « Garder ma main ».",
    ok: (v, U) => U.sawMull && !(v.ask && v.ask.kind === "mulligan"), kw: ["mulligan"] },
  { info: 1, t: "Ton camp", fx: ME_ZONE + " .zrow",
    h: "Ta rangée (surlignée) : ton score et tes piles (deck, défausse), tes runes, ta base où arrivent tes unités, et ta légende. Ta main est juste en dessous.",
    when: v => !v.ask, kw: ["base", "deck", "defausse"] },
  { info: 1, t: "Ta légende et ton champion", fx: ME_ZONE + " .zone.legend",
    h: "Maître Yi, ta légende, reste en jeu toute la partie : son pouvoir donne +2 Might à une de tes unités quand elle défend seule. À côté, ton champion Master Yi, Tempered : une unité que tu pourras jouer d'ici, comme une carte de ta main (il coûte 4).", kw: ["legende", "champion", "might"] },
  { info: 1, t: "Les runes, ton énergie", fx: ME_ZONE + " .zrunes",
    h: "Tu viens de poser tes 2 premières runes. Pour payer une carte, des runes s'épuisent (elles se couchent) : chacune donne 1 énergie. Au début de chacun de tes tours, elles se redressent et tu en poses 2 de plus.", kw: ["rune", "energie", "epuise"] },
  { t: "Joue une unité", fx: `${ME_HAND}[data-card="Pit Rookie"]`,
    h: "Tu as pioché ta carte du tour. Les cartes à cadre vert sont celles que tu peux jouer maintenant. Pit Rookie coûte 2 : c'est exactement ce que tu as. Touche-le puis « Jouer », ou glisse-le dans ta base. (Zhonya's Hourglass est un équipement : garde-le pour plus tard.)",
    ok: v => myUnits(v.st) > 0, kw: ["unite"] },
  { info: 1, t: "Une unité arrive épuisée", fx: ME_ZONE + " .zbase",
    h: "Ton Pit Rookie est dans ta base, couché : il est épuisé. Il ne peut pas bouger ce tour-ci ; il se redressera au début de ton prochain tour. Son effet (« buff » une autre unité) n'a rien fait : tu n'avais pas d'autre unité.",
    when: v => !v.ask, kw: ["epuise", "redresser", "Buff"] },
  { t: "Termine ton tour", fx: "#bMain",
    h: "Tes 2 runes sont épuisées : plus d'énergie. Touche « Terminer le tour ». Ensuite, c'est à Darius de jouer.",
    ok: v => v.st.tp === 1 || v.st.t >= 3 },
  { info: 1, t: "Un nouveau tour", fx: ME_ZONE + " .zrow",
    when: v => v.st.tp === MEP && !!v.dec && v.dec.kind === "main",
    wait: "Darius joue son tour. Les flèches corail montrent ses coups, et le bouton « Journal » les raconte. Si le jeu te demande de répondre, touche « Passer ».",
    h: "C'est de nouveau à toi. Chaque tour commence pareil : tes cartes se redressent, tes champs tenus marquent, tu poses 2 runes, tu pioches 1 carte. Ensuite tu joues autant de cartes que ton énergie le permet, dans l'ordre que tu veux.", kw: ["redresser", "rune", "tenir"] },
  { info: 1, t: "Les champs de bataille", fx: "#board .bfrow .bf",
    h: "Deux champs : Seat of Power (le tien) et Trifarian War Camp (celui de Darius). Chacun a un effet : touche son image pour le lire. Une unité qui arrive sur un champ libre le conquiert : +1 point.", kw: ["champ", "conquerir"] },
  { t: "Va sur un champ de bataille", fx: ME_ZONE + " .zbase .card.can, #board .bfrow .bf",
    h: "Glisse une unité de ta base vers un champ (ou touche-la, puis touche le champ). Se déplacer épuise l'unité. First Mate (3 énergie) redresse une autre unité en arrivant, qui peut donc encore bouger.",
    ok: v => v.st.bfs.some(b => b.u.some(u => u.c === MEP)), kw: ["epuise", "showdown"] },
  { info: 1, t: "Le showdown : qui peut agir ?", fx: "#bMain", when: (v, U) => U.sawFocus,
    wait: "Déplace une unité vers un champ : le jeu ouvrira un showdown.",
    h: "Ton unité arrive sur un champ : avant que le champ change de mains, un showdown s'ouvre. Les joueurs agissent chacun leur tour ; celui qui peut agir a le focus, ici toi. Avec le focus, tu peux jouer une carte Action ou Reaction (cadre vert), ou passer. Passer ne termine pas ton tour. Quand tout le monde a passé à la suite, le showdown se termine.", kw: ["focus", "passer", "Action", "Reaction"] },
  { info: 1, t: "Action et Reaction", fx: ME_HAND,
    h: "Seules les cartes marquées Action ou Reaction se jouent pendant un showdown. Punch First est une Action : +5 Might à une unité, de quoi gagner un combat. Sans ennemi sur ce champ, garde-la pour un combat. Une Reaction se joue à tout moment, même en réponse à une carte adverse, avant qu'elle fasse effet.", kw: ["Action", "Reaction", "chaine"] },
  { t: "Marque un point", fx: "#bMain",
    h: "Touche « Passer » si tu n'as rien à ajouter. Si Darius passe aussi, le showdown se termine et ton unité conquiert le champ : +1 point.",
    ok: v => v.st.pts[MEP] >= 1, kw: ["passer", "conquerir"] },
  { info: 1, t: "Tenir un champ", fx: ME_ZONE + " .score, #track",
    h: "Ton point est marqué. Au début de chacun de tes tours, chaque champ que tu contrôles encore rapporte +1 point : tu le tiens. Darius va essayer de te le reprendre ; le premier à 8 points gagne.", kw: ["tenir"] },
  { t: "Gagne un combat", fx: "#board .bfrow .bf",
    h: "Un combat a lieu quand des unités des deux camps sont sur le même champ. Va attaquer un champ où Darius a des unités, ou défends le tien quand il vient. La plus grosse Might totale l'emporte ; Punch First (+5 Might) peut renverser un combat.",
    ok: (v, U) => U.won, kw: ["combat", "might", "Action"] },
  { info: 1, t: "Tu connais les bases", fx: "#bHint",
    h: "Pour la suite, touche une carte pour lire son texte. « Conseil » montre ce que jouerait l'IA, « ↶ Reprendre » annule ton dernier coup.", kw: ["Reaction", "chaine"] },
];
const TTIPS = [
  { id: "prio", when: v => v.dec && v.dec.kind === "priority", t: "Tu as la priorité", fx: "#stack, #bMain",
    h: "Une carte ou un effet attend sur la chaîne (surlignée) : il n'a pas encore fait effet. Tu as la priorité, c'est-à-dire le droit de répondre maintenant, avec une carte Reaction ; ta réponse se résoudrait en premier. Rien à répondre ? Touche « Passer » : quand chacun a passé, l'effet se résout.", kw: ["priorite", "chaine", "Reaction", "passer"] },
  { id: "react", when: v => v.dec && v.dec.kind === "focus", t: "À toi d'agir", fx: "#bMain",
    h: "Un showdown est en cours et tu as le focus : joue une carte Action ou Reaction, ou touche « Passer » si tu n'as rien d'utile.", kw: ["focus", "passer"] },
  { id: "ask", when: v => v.ask && v.ask.kind !== "mulligan", t: "Une question", h: "Une carte te demande un choix : réponds dans la bulle, ou touche ce qui est allumé sur la table." },
  { id: "spell", when: v => v.dec && v.dec.kind === "main" && v.st.p[MEP].hand.some(([u, n]) => (CARDS[n] || {}).t === "Spell" && v.dec.options.some(o => o.k === "play" && S(o.src) === S(u))),
    t: "Un sort jouable", fx: v => v.st.p[MEP].hand.filter(([, n]) => (CARDS[n] || {}).t === "Spell").map(([, n]) => `${ME_HAND}[data-card="${CSS.escape(n)}"]`).join(", "),
    h: "Un sort de ta main a un cadre vert : tu peux le jouer. Il fait son effet une fois, puis va dans ta défausse. Son coût « 1+2 » : 1 énergie et 2 puissance de sa couleur, payée en recyclant des runes.", kw: ["sort", "puissance", "recycler"] },
  { id: "champ", when: v => v.dec && v.dec.kind === "main" && (v.st.p[MEP].champu || []).some(u => v.dec.options.some(o => o.k === "play" && S(o.src) === S(u))),
    t: "Ton champion est jouable", fx: ME_ZONE + " .zone.legend .card.can",
    h: "Tu as assez d'énergie pour Master Yi, Tempered (4), ton champion : il a un cadre vert à côté de ta légende. Touche-le pour le jouer.", kw: ["champion"] },
  { id: "combat", when: v => v.st.sd && v.st.sd.combat, t: "Combat !", fx: "#board .bf.sd",
    h: "Avant les dégâts, chacun peut encore jouer des cartes Action ou Reaction. Puis chaque camp inflige sa Might totale aux unités adverses ; une unité meurt si elle reçoit au moins sa Might en dégâts. Si les deux camps survivent, l'attaquant rentre dans sa base.", kw: ["combat", "might", "Action"] },
  { id: "oppbf", when: v => v.st.bfs.some(b => b.u.some(u => u.c !== MEP)), t: "Darius avance", fx: "#board .bfrow .bf",
    h: "Darius a une unité sur un champ de bataille. S'il le tient au début de son tour, il marque 1 point. Pour l'en chasser, envoie plus de Might que lui.", kw: ["tenir", "might"] },
  { id: "opppt", when: v => v.st.pts[OPP()] >= 1, t: "Darius marque", h: "Darius marque aussi quand il prend ou tient un champ. Reprends-les-lui." },
  { id: "trash", when: v => v.st.p[MEP].trash.length > 0, t: "Ta défausse", fx: ME_ZONE + " [data-trash]",
    h: "Une de tes cartes est dans ta défausse (un sort joué ou une unité morte). Touche la pile de défausse (surlignée) pour la revoir.", kw: ["defausse"] },
];
const myUnits = st => st.p[MEP].base.length + st.bfs.reduce((n, b) => n + b.u.filter(u => u.c === MEP).length, 0);
const TDEFIS = TSTEPS.filter(s => !s.info);
const tDone = k => TSTEPS.slice(0, k).filter(s => !s.info).length;   // défis réussis quand on est à l'étape k
const tStars = (n, fresh) => `<span class="stars" aria-label="${n} défi${n > 1 ? "s" : ""} réussi${n > 1 ? "s" : ""} sur ${TDEFIS.length}">${TDEFIS.map((_, i) => `<span class="${i < n ? "on" : ""}${i === fresh ? " new" : ""}"></span>`).join("")}</span>`;

const TINTRO = [
  { cards: ["Master Yi, Wuju Bladesman", "Darius, Hand of Noxus"], caps: ["Master Yi", "Darius"], t: "Bienvenue dans Riftbound", p: "Riftbound est un jeu de cartes pour deux joueurs. Chacun a un deck et une légende, son personnage principal. Ce tutoriel ne demande pas de connaître le jeu." },
  { g: "8", t: "Le but : 8 points", p: "Au centre de la table, deux champs de bataille. Tes unités vont les prendre : prendre un champ rapporte 1 point, le garder jusqu'à ton tour suivant aussi. Le premier à 8 points gagne." },
  { cards: ["Pit Rookie", "Punch First", "Zhonya's Hourglass"], t: "Trois sortes de cartes", p: "Une unité est un combattant qui reste sur la table. Un sort fait son effet une fois, puis va dans la défausse. Un équipement reste en jeu et peut renforcer une unité. Chaque carte a un coût, et chaque unité une force : sa Might." },
  { cards: ["Calm Rune", "Body Rune"], caps: ["Calm", "Body"], t: "Les runes paient tes cartes", p: "Ton énergie vient de tes runes : à chaque tour, tu en poses 2 nouvelles. Pour jouer une carte, tu épuises (couches) autant de runes que son coût. Au début de ton tour suivant, elles se redressent." },
  { t: "Un tour de jeu", p: "Chaque tour se déroule toujours dans le même ordre :",
    list: ["Tes cartes épuisées se redressent.", "Chaque champ que tu tiens rapporte 1 point.", "Tu poses 2 runes.", "Tu pioches 1 carte.", "Tu joues : poser des unités, lancer des sorts, déplacer tes unités vers les champs.", "Tu termines ton tour : à l'adversaire."] },
  { cards: ["Pit Rookie", "Mournful Witness"], caps: ["Pit Rookie", "Mournful Witness"], t: "Les combats", p: "Quand tes unités arrivent sur un champ où sont celles de l'adversaire, il y a combat. Chaque camp inflige autant de dégâts que la Might totale de ses unités ; une unité meurt si elle reçoit au moins sa Might en dégâts. Le camp qui reste prend ou garde le champ." },
  { cards: ["Punch First", "Discipline"], caps: ["Action", "Reaction"], t: "Jouer pendant l'adversaire : Action et Reaction",
    p: "D'habitude, tu ne joues tes cartes que pendant ton tour, quand rien d'autre ne se passe. Deux mots-clés permettent plus. Action : la carte se joue aussi pendant un showdown, la pause avant qu'un champ change de mains ou qu'un combat fasse ses dégâts, même sur le tour adverse. Reaction : la carte se joue à tout moment, même en réponse à une autre carte, avant qu'elle fasse effet." },
  { t: "Priorité et focus", p: "Un seul joueur peut agir à la fois.",
    list: ["Quand une carte est jouée, l'adversaire reçoit la priorité : il peut répondre avec une Reaction, ou passer.", "Pendant un showdown, celui qui a le focus joue une Action ou une Reaction, ou passe ; puis le focus va à l'autre.", "Quand tout le monde a passé à la suite, le jeu avance : la carte se résout, ou le showdown se termine.", "Passer ne termine pas ton tour. Sans carte utile, passe."], ul: 1 },
  { t: "À toi de jouer", p: "Tu joues Maître Yi contre Darius, une IA débutante, dans une vraie partie. Le coach te guide étape par étape, avec six défis à réussir :", defis: true },
];
function tutoIntro(i = 0) {
  const x = TINTRO[i], last = i === TINTRO.length - 1;
  const vis = x.cards ? `<div class="tcards">${x.cards.map((n, j) => `<figure>${card(n, { raw: true })}<figcaption>${(x.caps || ["Unité", "Sort", "Équipement"])[j]}</figcaption></figure>`).join("")}</div>`
    : x.g ? `<div class="tig" aria-hidden="true">${x.g}</div>` : "";
  openModal(`<div class="tintro" id="tIntro"><div class="dots" aria-label="Écran ${i + 1} sur ${TINTRO.length}">${TINTRO.map((_, j) => `<i class="${j === i ? "on" : ""}"></i>`).join("")}</div>
    ${vis}<h3>${x.t}</h3><p>${x.p}</p>
    ${x.list ? `<${x.ul ? "ul class=\"tl\"" : "ol"}>${x.list.map(s => `<li>${esc(s)}</li>`).join("")}</${x.ul ? "ul" : "ol"}>` : ""}
    ${x.defis ? `<ul>${TDEFIS.map(s => `<li>${esc(s.t)}</li>`).join("")}</ul><p class="small">Bloqué ? « Conseil » montre un bon coup, « ↶ Reprendre » annule le dernier.</p>` : ""}
    <div class="big">${i ? `<button id="tBack">Retour</button>` : `<button id="tSkip">Passer l'intro</button>`}<button class="main" id="tNext">${last ? "Jouer la partie guidée" : "Suivant"}</button></div>
    <button class="tglos" id="tGlos">Lexique : tous les mots du jeu</button></div>`, true);
  $("tNext").onclick = () => last ? tutoStart() : tutoIntro(i + 1);
  if ($("tBack")) $("tBack").onclick = () => tutoIntro(i - 1);
  if ($("tSkip")) $("tSkip").onclick = () => tutoStart();
  $("tGlos").onclick = () => { openGlossary(); const c = $("mClose"); if (c) c.onclick = () => tutoIntro(i); };
}
