// ------------------------------------------------------------ lexique : mots du jeu et mots-clés des cartes
// Définitions courtes, fidèles aux Core Rules (numéros cités) et aux rappels imprimés sur les cartes. Utilisées par le
// coach du tutoriel (mots à toucher), le lexique (bouton « Lexique ») et l'agrandi d'une carte (mots-clés de son texte).
// GLOSS : clé → [libellé, définition, mot-clé de carte écrit [Ainsi] dans le texte].
const GLOSS = {   // règles : priorité 312, 338-339, focus 313, 345-347, énergie perdue 167, puissance 164.2.b, redresser 415.3.a, conquérir 469, tenir 469.2, combat 465-466, sort 157, Hidden 811
  might: ["Might", "La force d'une unité. En combat, chaque camp inflige autant de dégâts que la Might totale de ses unités ; une unité meurt quand elle a reçu des dégâts au moins égaux à sa Might."],
  energie: ["Énergie", "Ce qui paie le coût d'une carte (pastille dorée en haut à gauche). Chaque rune épuisée donne 1 énergie. L'énergie non dépensée est perdue à la fin du tour."],
  puissance: ["Puissance", "Deuxième partie du coût de certaines cartes : le « +2 » de « 1+2 ». Elle se paie en recyclant des runes de la couleur (domaine) de la carte."],
  rune: ["Rune", "Ta source d'énergie. Tu en poses 2 par tour depuis ta réserve. Une rune s'épuise pour donner 1 énergie, ou se recycle pour donner 1 puissance de sa couleur."],
  epuise: ["Épuisé", "Une carte tournée sur le côté est épuisée : elle a déjà servi. Une unité épuisée ne peut pas se déplacer. Tout ce que tu contrôles se redresse au début de ton tour."],
  redresser: ["Redresser", "Remettre droite une carte épuisée : elle peut de nouveau servir (bouger, payer). Au début de ton tour, tout ce que tu contrôles se redresse."],
  base: ["Base", "Ta zone à toi : tes unités y arrivent quand tu les joues. On ne s'y bat pas, et elle ne rapporte pas de point."],
  champ: ["Champ de bataille", "Les deux lieux au centre de la table. Chaque champ a son propre effet. Celui qui en garde le contrôle marque des points."],
  conquerir: ["Conquérir", "Prendre le contrôle d'un champ de bataille : +1 point, une fois par champ et par tour."],
  tenir: ["Tenir", "Contrôler encore un champ au début de ton tour : +1 point pour chaque champ tenu."],
  combat: ["Combat", "Des unités des deux camps sur le même champ. Chaque camp inflige sa Might totale en dégâts aux unités adverses. Si les deux camps survivent, l'attaquant rentre dans sa base. Les dégâts s'effacent après le combat."],
  showdown: ["Showdown", "Une pause avant qu'un champ change de mains, ou avant les dégâts d'un combat : chacun à son tour, les joueurs peuvent jouer des cartes Action ou Reaction, ou passer."],
  priorite: ["Priorité", "Le droit d'agir maintenant ; un seul joueur l'a à la fois. Quand une carte est jouée, la priorité passe à l'adversaire : il peut répondre avec une Reaction, ou passer. Quand tous les joueurs ont passé à la suite, la carte se résout."],
  focus: ["Focus", "Pendant un showdown, le joueur qui a le focus peut jouer une carte Action ou Reaction, ou passer. Après chaque carte jouée, le focus va à l'autre joueur. Quand tous ont passé à la suite, le showdown se termine."],
  passer: ["Passer", "Ne rien jouer et laisser l'autre agir. Passer ne termine pas ton tour : le jeu attend que chacun passe pour avancer. Passe si tu n'as pas d'Action ou de Reaction utile."],
  chaine: ["Chaîne", "Les cartes et effets qui attendent de se résoudre (colonne « Chaîne »). Le dernier ajouté se résout en premier : c'est ce qui permet de répondre à une carte avant qu'elle fasse effet."],
  legende: ["Légende", "La carte qui mène ton deck. Elle reste en jeu toute la partie, a son propre pouvoir et fixe les couleurs (domaines) de ton deck."],
  champion: ["Champion", "Une unité spéciale de ta légende, posée à côté d'elle dès le début. Tu peux la jouer comme une carte de ta main."],
  unite: ["Unité", "Un combattant. Il arrive dans ta base, épuisé, puis peut se déplacer vers les champs de bataille pour les prendre ou les défendre."],
  sort: ["Sort", "Une carte à usage unique : elle fait son effet puis va dans ta défausse."],
  equipement: ["Équipement", "Une carte qui reste en jeu dans ta base ; certains s'attachent à une unité et lui donnent un bonus."],
  defausse: ["Défausse", "La pile où vont les sorts joués et les unités mortes. Touche une défausse pour voir son contenu."],
  deck: ["Deck", "Ta pioche. Tu pioches 1 carte à chacun de tes tours."],
  mulligan: ["Mulligan", "Au début de la partie, tu peux renvoyer jusqu'à 2 cartes de ta main pour en piocher d'autres."],
  recycler: ["Recycler", "Remettre une carte sous son paquet : sous ton deck pour une carte, sous ta réserve pour une rune."],
  bannir: ["Bannir", "Retirer une carte de la partie : elle ne revient pas."],
  xp: ["XP", "Points d'expérience gagnés par certaines cartes (Hunt). Ils débloquent les effets Level."],
  jeton: ["Jeton", "Une unité ou un objet créé par un effet ; il ne fait pas partie du deck."],
  Reaction: ["Reaction", "Se joue à tout moment, même pendant le tour adverse et en réponse à une autre carte, avant qu'elle se résolve.", 1],
  Action: ["Action", "Se joue pendant ton tour, ou pendant n'importe quel showdown (combat compris), même sur le tour adverse.", 1],
  Accelerate: ["Accelerate", "En payant 1 énergie et 1 puissance de plus, l'unité arrive redressée : elle peut bouger tout de suite.", 1],
  Ambush: ["Ambush", "L'unité peut se jouer en Reaction, directement sur un champ où tu as déjà des unités.", 1],
  Assault: ["Assault", "+X Might tant que l'unité attaque.", 1],
  Shield: ["Shield", "+X Might tant que l'unité défend.", 1],
  Tank: ["Tank", "L'unité doit recevoir les dégâts de combat en premier.", 1],
  Backline: ["Backline", "L'unité reçoit les dégâts de combat en dernier.", 1],
  Deflect: ["Deflect", "L'adversaire doit payer 1 rune de plus, de n'importe quel type, pour la choisir avec un sort ou une capacité.", 1],
  Ganking: ["Ganking", "L'unité peut se déplacer d'un champ de bataille à l'autre, sans repasser par sa base.", 1],
  Hidden: ["Hidden", "Pendant ton tour, pour 1 rune de n'importe quel type, tu peux poser la carte face cachée sur un champ que tu contrôles ; dès le tour suivant, tu peux la jouer en Reaction sans payer son coût.", 1],
  Legion: ["Legion", "Effet en plus si tu as déjà joué une autre carte ce tour.", 1],
  Deathknell: ["Deathknell", "Effet qui se déclenche quand l'unité meurt.", 1],
  Vision: ["Vision", "Quand tu joues la carte, regarde la carte du dessus de ton deck ; tu peux la recycler.", 1],
  Predict: ["Predict", "Regarde les X cartes du dessus de ton deck ; recycle celles que tu veux et remets les autres dans l'ordre de ton choix.", 1],
  Temporary: ["Temporary", "La carte meurt au début du prochain tour de son propriétaire, avant le décompte des points.", 1],
  Equip: ["Equip", "Payer le coût indiqué pour attacher cet équipement à une de tes unités, qui reçoit son bonus.", 1],
  "Quick-Draw": ["Quick-Draw", "L'équipement a Reaction et s'attache à une de tes unités quand tu le joues.", 1],
  Weaponmaster: ["Weaponmaster", "Quand tu joues l'unité, tu peux lui attacher un de tes équipements pour 1 rune de moins.", 1],
  Repeat: ["Repeat", "Tu peux payer ce coût en plus pour appliquer une deuxième fois l'effet du sort.", 1],
  Hunt: ["Hunt", "Quand l'unité conquiert ou tient un champ, tu gagnes X XP.", 1],
  Level: ["Level", "Effet actif tant que tu as au moins ce nombre d'XP.", 1],
  Unique: ["Unique", "Ton deck ne peut contenir qu'un seul exemplaire de cette carte.", 1],
  Empower: ["Empower", "Payer ce coût rend la carte Empowered (une seule fois).", 1],
  Empowered: ["Empowered", "Texte en plus, actif une fois la carte Empowered.", 1],
  Flow: ["Flow", "Le sort peut se rejouer depuis ta défausse pour son coût de Flow ; il est ensuite banni.", 1],
  Stun: ["Stun", "L'unité étourdie n'inflige pas de dégâts de combat ce tour.", 1],
  Burn: ["Burn", "Le joueur met les X cartes du dessus de son deck dans sa défausse.", 1],
  Mighty: ["Mighty", "Une unité est Mighty tant qu'elle a 5 Might ou plus.", 1],
  Buff: ["Buff", "Un bonus permanent de +1 Might posé sur une unité ; une unité n'en porte qu'un à la fois.", 1],
  Add: ["Add", "Ajoute de l'énergie ou de la puissance à dépenser tout de suite ; on ne peut pas y répondre.", 1],
};
// mots courants du texte des cartes (en minuscules) qui ont une entrée du lexique
const GLOSS_TXT = [[/\bbuff/i, "Buff"], [/\bready\b|\breadies\b/i, "redresser"], [/\bexhaust/i, "epuise"], [/\brecycl/i, "recycler"],
  [/\bconquer/i, "conquerir"], [/\bhold\b/i, "tenir"], [/\bXP\b/, "xp"], [/\btoken\b/i, "jeton"], [/\bbanish/i, "bannir"], [/\bshowdown/i, "showdown"]];
// entrées du lexique pour le texte d'une carte : mots-clés [Ainsi] d'abord, puis les mots courants ; au plus `max`
function glossFor(tx, max = 5) {
  const out = [];
  for (const m of (tx || "").matchAll(/\[([A-Z][A-Za-z-]+)(?: \d+| X)?\]/g)) if (GLOSS[m[1]] && !out.includes(m[1])) out.push(m[1]);
  for (const [re, k] of GLOSS_TXT) if (re.test(tx || "") && !out.includes(k)) out.push(k);
  return out.slice(0, max);
}
const glossRow = (k, ic) => `<div class="gl"><b>${ic === true && KWICO[k] ? ICO[KWICO[k]] : ""}${esc(GLOSS[k][0])}</b><span>${esc(GLOSS[k][1])}</span></div>`;
function openGlossary() {
  const ks = Object.keys(GLOSS), basics = ks.filter(k => !GLOSS[k][2]), kws = ks.filter(k => GLOSS[k][2]);
  openModal(`<h3>Lexique</h3><div class="small">Les mots du jeu, puis les mots-clés écrits [ainsi] sur les cartes. Sur la table, touche une carte (ou passe la souris dessus) : ses mots-clés sont expliqués sous son texte.</div>
    <h4 class="glh">Les bases</h4><div class="glist">${basics.map(glossRow).join("")}</div>
    <h4 class="glh">Mots-clés des cartes</h4><div class="glist">${kws.map(glossRow).join("")}</div>`);
}

