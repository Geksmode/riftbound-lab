//! Plans de jeu par légende (`plans_legendes.py`, 2026-10-11). Deux jeux de fiches pour les légendes méta (`META`) :
//!   - `LEG_LISTES` + plans existants d'Akali et de LeBlanc = `plan_mesure`, « @plan=leg1 » : fiches tirées de 1 177 listes
//!     de tournoi d'après ban. **C'est ce que la table utilise** (`train::plan_for`) : gardé par deux tests séquentiels
//!     contre l'IA sans plan en mode `meta` (52,9 % ± 1,1 sur 504 paires, 53,0 % ± 1,1 sur 448 paires) ; un contrôle à
//!     taille fixe donne ensuite 51,1 % ± 0,6 sur 1 600 paires : le gain réel est plus proche de 1 point que de 3.
//!   - `LEG_TABLE` = `plan_for`, « @plan=leg » : pour 15 légendes méta, fiches tirées des guides lus le 2026-12-06
//!     (`conf: "guide"`, riftbound.gg et shonentcg), avec le mulligan des guides. **Pas dans la table** : contre l'IA sans
//!     plan, 50,9 % ± 0,6 sur 1 600 paires (on ne sait pas) ; contre `plan_mesure`, 50,4 % ± 0,6 sur 1 264 paires.
//! Les autres fiches (légendes hors `META`) datent de 2026-10-11 et ne sont pas mesurées. Détail des mesures :
//! `docs/memoire/plans-par-legende.md`. `fiches()` (génération de `gameplans/legendes.md`) n'est pas portée.
//!
//! Ce que le plan change : mulligan (jamais une carte « garde », au plus 2 cartes, les plus chères d'abord, au-dessus
//! d'un seuil selon le style) et shape (C : might sur les battlefields ; T : battlefields tenus, runes prêtes quand
//! l'adversaire approche de la victoire ; cartes « cles » en jeu ; contrôle et combo : la main).
use std::sync::{Arc, OnceLock};

use crate::ai::env_or;
use crate::game::{DeckList, Game, Res, O};
use crate::plans::{plans, NoPlan, Plan};
use crate::value::is_bf;

fn w(name: &str, default: &str) -> f64 {
    env_or(name, default).trim().parse().unwrap_or_else(|_| panic!("{name}"))
}

/// `W_CONQ` (RB_LEG_WC)
pub fn w_conq() -> f64 {
    static V: OnceLock<f64> = OnceLock::new();
    *V.get_or_init(|| w("RB_LEG_WC", "0.3"))
}
/// `W_HOLD` (RB_LEG_WT)
pub fn w_hold() -> f64 {
    static V: OnceLock<f64> = OnceLock::new();
    *V.get_or_init(|| w("RB_LEG_WT", "1.5"))
}
/// `W_OPEN` (RB_LEG_WO)
pub fn w_open() -> f64 {
    static V: OnceLock<f64> = OnceLock::new();
    *V.get_or_init(|| w("RB_LEG_WO", "0.5"))
}
/// `W_KEY` (RB_LEG_WK)
pub fn w_key() -> f64 {
    static V: OnceLock<f64> = OnceLock::new();
    *V.get_or_init(|| w("RB_LEG_WK", "1.0"))
}
/// `W_HAND` (RB_LEG_WH)
pub fn w_hand() -> f64 {
    static V: OnceLock<f64> = OnceLock::new();
    *V.get_or_init(|| w("RB_LEG_WH", "0.3"))
}

/// Mulligan des guides (RB_LEG_MULL, 1 par défaut ; 0 = mulligan d'avant, même pour les fiches « guide »)
pub fn mull_guide() -> bool {
    static V: OnceLock<f64> = OnceLock::new();
    *V.get_or_init(|| w("RB_LEG_MULL", "1")) != 0.0
}

/// `SEUIL[style]`
pub fn seuil(style: &str) -> i64 {
    match style {
        "aggro" | "tempo" => 5,
        "midrange" => 6,
        "controle" | "ramp" | "combo" => 7,
        _ => panic!("KeyError: {style}"),
    }
}

/// Fiche d'une légende (`L(axe, style, garde, cles, conf, src, maj, note)`).
#[derive(Clone, Debug)]
pub struct Leg {
    pub axe: &'static str,
    pub style: &'static str,
    pub garde: &'static [&'static str],
    pub cles: &'static [&'static str],
    pub conf: &'static str,
    pub src: &'static str,
    pub maj: &'static str,
    pub note: &'static str,
}

const LEG_TABLE: &[(&str, Leg)] = &[
    ("Ahri, Nine-Tailed Fox", Leg { axe: "T", style: "controle", garde: &["Ravenbloom Student", "Sprite Fountain"], cles: &["Ravenbloom Student", "Thousand-Tailed Watcher", "Ahri, Inquisitive"], conf: "lu", src: "https://riftbound.gg/ahri-nine-tailed-fox-guide/", maj: "2026-07-17", note: "Jeu de tenue : ancre tôt (Ravenbloom Student), garder une rune ouverte pour réagir aux conquêtes, Sprite pour tenir ; Thousand-Tailed Watcher conquiert en fin de partie. Le 8e point se prend plutôt en conquérant dans son tour qu'en tenant (une tenue rend souvent un tour à l'adversaire)." }),
    ("Akali, Rogue Assassin", Leg { axe: "C", style: "tempo", garde: &["Scuttle Crab", "Lonely Poro", "Shuriken Flip", "Falling Star", "Kai'Sa, Survivor"], cles: &["Kai'Sa, Survivor", "Akali, Deadly Weapon", "Jhin, Murderous Artist", "Ferrous Forerunner"], conf: "guide", src: "https://riftbound.gg/akali-rogue-assassin-guide/", maj: "2026-11-30", note: "Guide de Den (après ban) : tempo. Tenir l'adversaire en respect tôt avec du removal et des sorts pas chers, pour avoir la place de poser ses unités clés : Kai'Sa, Survivor, Akali, Deadly Weapon, Jhin, Murderous Artist. Les poser quand le plateau adverse est vide (il doit alors choisir entre se développer et les tuer) : si l'unité vit, on marque et sa capacité paie ; sinon on en pose une autre. Scuttle Crab et Lonely Poro au tour 1 ; Ferrous Forerunner en haut de courbe. Shuriken Flip sert de removal et déplace une unité clé ; Falling Star ; Long Sword en réaction ; Defy, Discipline. Battlefields Threshold of the Gray et Targon's Peak. La meilleure liste d'après ban finit par tenir avec Vilemaw et Blitzcrank, Impassive. Favorable contre Diana et Vex (9-7) ; difficile contre LeBlanc et Mordekaiser. Utilisé pour les listes sans Stellacorn Herder ; avec elle, le plan « Gorica » reste." }),
    ("Ambessa, Matriarch of War", Leg { axe: "C", style: "midrange", garde: &["Legion Marauder", "Irresistible Faefolk"], cles: &["Legion Marauder", "Ambessa, The Wolf"], conf: "lu", src: "https://riftbound.gg/ambessa-matriarch-of-war-guide/", maj: "2026-08-14", note: "Plateau : prendre le plateau tôt et forcer l'adversaire à défendre ; la légende prépare une unité (Empower) pour marquer ; removal en base. Légende faible en partie longue : recycler les runes sans hésiter en fin de partie." }),
    ("Annie, Dark Child", Leg { axe: "C", style: "aggro", garde: &["Traveling Merchant", "Inferna", "Rengar, Pouncing"], cles: &["Traveling Merchant", "Kai'Sa, Survivor"], conf: "lu", src: "https://riftbound.gg/annie-dark-child-guide/", maj: "2026-07-03", note: "Aggro : conquérir chaque tour jusqu'à 8. La légende prépare 2 runes en fin de tour : tout dépenser dans son tour et garder ces 2 runes pour réagir. Pioche indispensable (Traveling Merchant, Kai'Sa) ; les attaquants [Assault] tiennent mal ; Vex et Star-Crossed contre une grosse unité adverse." }),
    ("Azir, Emperor of the Sands", Leg { axe: "T", style: "controle", garde: &["Doran's Shield", "Soul Sword", "Eye of the Herald"], cles: &["Azir, Sovereign"], conf: "lu", src: "https://riftbound.gg/azir-emperor-of-the-sands-guide/", maj: "2026-09-08", note: "Contrôle : 13 équipements bon marché pour créer des Sand Soldiers ; Arise! (sort signature) finit la partie. Contre un deck lent : poser chaque tour et marquer ; contre un deck rapide : valeur, removal." }),
    ("Darius, Hand of Noxus", Leg { axe: "C", style: "aggro", garde: &["Baited Hook", "Carrion Dredger", "Noxus Hopeful", "Honest Broker"], cles: &["Baited Hook"], conf: "lu", src: "https://riftbound.gg/darius-hand-of-noxus-guide/", maj: "2026-07-06", note: "Aggro / tempo pressé : développer au maximum tôt (Legion plus fort tôt), Baited Hook sacrifie une petite unité pour en poser une plus grosse en base ; removal Order. Peu de retour possible : ne pas prendre de retard." }),
    ("Diana, Scorn of the Moon", Leg { axe: "C", style: "tempo", garde: &["Ravenbloom Student", "Tideturner", "Stupefy", "Gust"], cles: &["Ravenbloom Student", "Hwei, Brooding Painter", "Vex, Apathetic", "Diana, Lunari"], conf: "guide", src: "https://riftbound.gg/diana-scorn-of-the-moon-guide/ ; https://www.shonentcg.com/blog/riftbound-diana-deck-guide", maj: "2026-11-20", note: "Guide de Den (après ban) : contrôler le rythme en dominant les showdowns tôt, non par la force mais par des sorts pas chers (Gust, Stupefy) payés par la légende. Ravenbloom Student tôt puis Hwei, Brooding Painter au milieu sont les unités à garder en vie ; Fizz, Trickster, Tideturner ; Vex, Apathetic en unité de milieu de partie. Une fois devant : marquer en bougeant ses unités (Ride The Wind, qui marque aussi au tour adverse ; Flash protège tôt) ou renvoyer en main ce que l'adversaire tente (Star-Crossed, Moonfall). Très bon contre les decks rapides ; difficile contre Vex, Nasus, Rengar, Evelynn (rapport du 2026-12-02) ; Akali la battait avant le ban." }),
    ("Draven, Glorious Executioner", Leg { axe: "T", style: "midrange", garde: &["Kai'Sa, Survivor", "Vex, Apathetic"], cles: &["Vex, Apathetic", "Kai'Sa, Survivor", "Draven, Showboat"], conf: "lu", src: "https://riftbound.gg/draven-glorious-executioner-guide/", maj: "2026-09-14", note: "Midrange réactif : Vex, Apathetic et Kai'Sa, Survivor gagnent la partie s'ils restent en vie, les protéger ; le champion est lent (4 points avant d'être une menace). Faible derrière et contre les decks rapides." }),
    ("Evelynn, Agony's Embrace", Leg { axe: "T", style: "midrange", garde: &["Vex, Apathetic", "Gutter Guardian", "Pyke, Returned", "Evelynn, Entrancing", "Bedeviling Stranger"], cles: &["Vex, Apathetic", "Rengar, Trophy Hunter", "Pyke, Returned", "Gutter Guardian"], conf: "guide", src: "https://riftbound.gg/evelynn-agonys-embrace-guide/", maj: "2026-12-04", note: "Guide de Den (après ban) : rythme rapide, conquérir un battlefield tôt et forcer l'adversaire à prendre de gros risques pour le reprendre (il faut un battlefield pour cacher des cartes). Vex, Apathetic est la carte la plus importante : la protéger avec les cartes cachées et la garder sur un battlefield. Rengar, Trophy Hunter reprend un battlefield même plateau vide. Deux cartes par tour : il faut piocher (légende quand une carte cachée est retournée, The Good Stuff, Ezreal, Prodigy) et garder ses runes (Gutter Guardian et Pyke, Returned rendent la rune de la carte cachée). Très mauvais contre Kai'Sa (4-14), difficile contre Vex, Rengar, Master Yi ; bon contre Diana, LeBlanc, Nasus." }),
    ("Ezreal, Prodigal Explorer", Leg { axe: "T", style: "controle", garde: &["Bewitching Spirit", "Fizz, Trickster"], cles: &["Vex, Apathetic", "Thousand-Tailed Watcher"], conf: "lu", src: "https://riftbound.gg/ezreal-prodigal-explorer-guide/", maj: "2026-09-14", note: "Contrôle / perturbation : plateau faible, removal en continu, gagner à l'usure quand l'adversaire n'a plus de cartes ; la légende évite de manquer de cartes ; Thousand-Tailed Watcher conclut." }),
    ("Fiora, Grand Duelist", Leg { axe: "T", style: "ramp", garde: &["Mobilize", "Dazzling Aurora"], cles: &["Dazzling Aurora", "Elder Dragon"], conf: "deck", src: "https://riftbound.gg/fiora-grand-duelist-guide/", maj: "2026-09-11", note: "Le deck par défaut est la version Aurora du guide : monter en runes (Mobilize, Catalyst of Aeons), poser Dazzling Aurora qui met en jeu des dragons ; Rengar et Rift Herald entre-temps." }),
    ("Garen, Might of Demacia", Leg { axe: "T", style: "ramp", garde: &["Mobilize", "Catalyst of Aeons", "Dazzling Aurora"], cles: &["Dazzling Aurora", "Elder Dragon", "Vanguard Armory"], conf: "deck", src: "https://riftbound.gg/garen-might-of-demacia-guide/", maj: "2026-03-19", note: "Le guide (ancien) parle de jetons ; les listes compétitives jouent Dazzling Aurora, comme le deck par défaut : monter en runes, Aurora, dragons, Vanguard Armory pour les jetons. Légende la plus faible selon le guide." }),
    ("Irelia, Blade Dancer", Leg { axe: "C", style: "midrange", garde: &["Scuttle Crab", "Tideturner", "Reckless Innovator", "Lonely Poro"], cles: &["Irelia, Fervent", "Reckless Innovator", "Vex, Apathetic"], conf: "guide", src: "https://riftbound.gg/irelia-blade-dancer-guide/ ; https://www.shonentcg.com/blog/riftbound-irelia-deck-guide", maj: "2026-11-20", note: "Guide de Den (après ban) : tout est dans le moment où l'on commence à utiliser la légende pour pousser les points : trop tôt, pas assez de runes pour se développer ; trop tard, l'adversaire a construit son plateau. Sans Stellacorn Herder ni Zhonya's Hourglass, le deck joue autour de Irelia, Fervent et de Reckless Innovator, à faire piocher et à soutenir : Scuttle Crab, Tideturner, Guardian Angel, Discipline, Defiant Dance, Defy, puis Ride The Wind et Boots of Swiftness pour les bouger. Légende et champion sont faits pour conquérir ; Vex, Apathetic ralentit et tient parfois. Shonentcg : garder une unité pas chère, renvoyer une main de cartes chères ; ne redresser avec la légende que si cela change le plateau. Bat Kai'Sa (12-3), Evelynn, Vex ; perd contre Rengar (1-8) et Azir." }),
    ("Ivern, Green Father", Leg { axe: "T", style: "midrange", garde: &["Mutated Mouser", "Stalwart Poro", "Trusty Ramhound"], cles: &["Ivern, Nurturer"], conf: "recherche", src: "https://mobalytics.gg/riftbound/decks/ivern-green-father-barcelona-regional-qualifier-best-of-aserty", maj: "2026-08", note: "Pas de guide trouvé. Listes Calm / Order : petites unités (Mutated Mouser, Stalwart Poro, Trusty Ramhound), Defy, Discipline, Friendship ; plan de tenue déduit de la liste." }),
    ("Jax, Grandmaster At Arms", Leg { axe: "C", style: "midrange", garde: &["Brutalizer", "Doran's Blade", "Guardian Angel"], cles: &["Jax, Unmatched"], conf: "lu", src: "https://riftbound.gg/jax-grandmaster-at-arms-guide/", maj: "2026-02-11", note: "Équipements : des unités dures à retirer qui provoquent des showdowns ; la légende demande un équipement attaché et deux unités ; protéger les cartes clés avec les sorts Calm." }),
    ("Jayce, Defender of Tomorrow", Leg { axe: "T", style: "ramp", garde: &["Mobilize", "Platewyrm Egg", "Catalyst of Aeons", "Dazzling Aurora"], cles: &["Elder Dragon", "Dazzling Aurora"], conf: "lu", src: "https://riftbound.gg/jayce-defender-of-tomorrow-guide/", maj: "2026-09-14", note: "Ramp / pioche : mettre une grande menace en jeu tôt pour tenir un battlefield (Dazzling Aurora, Promising Future) ; pas de combos d'équipement (le retrait d'équipement est partout)." }),
    ("Jhin, Virtuoso", Leg { axe: "T", style: "combo", garde: &["Seal of Insight", "Energy Conduit", "Promising Future", "Time Warp"], cles: &["Energy Conduit"], conf: "lu", src: "https://riftbound.gg/jhin-virtuoso-guide/", maj: "2026-07-17", note: "Combo : tours 1 à 4, tenir, gagner des runes (les sorts de 4 et plus en donnent avec la légende), piocher, retirer des unités, sans surengager ; concentrer le removal sur un battlefield ; Time Warp au bon tour. Ignorer le score adverse tant qu'il n'approche pas 8." }),
    ("Jinx, Loose Cannon", Leg { axe: "C", style: "aggro", garde: &["Traveling Merchant", "Chemtech Enforcer", "Overzealous Fan"], cles: &["Traveling Merchant"], conf: "lu", src: "https://riftbound.gg/jinx-loose-cannon-guide/", maj: "2026-02-20", note: "Aggro défausse : la légende pioche 2 quand la main a 1 carte ou moins, donc défausser sans retenue et vider sa main ; pression constante contre un deck lent ; contre un deck aussi rapide, dépenser moins de cartes." }),
    ("Kai'Sa, Daughter of the Void", Leg { axe: "C", style: "tempo", garde: &["Plundering Poro", "Watchful Sentry", "Lecturing Yordle", "Bilgewater Tracker", "Hextech Ray", "Falling Star", "Lost to the Sands"], cles: &["Kai'Sa, Survivor", "Thousand-Tailed Watcher", "Noxus Hopeful", "Lecturing Yordle"], conf: "guide", src: "https://riftbound.gg/kaisa-daughter-of-the-void-guide/ ; https://www.shonentcg.com/blog/riftbound-kaisa-deck-guide", maj: "2026-11-09", note: "Guide de Den (Radiance, avant ban ; Brynhir Thundersong bannie depuis) : tempo. Les sorts de removal (Hextech Ray, Falling Star, Stupefy) vident le battlefield pour que des unités faibles à capacité conquièrent ; Lecturing Yordle et Watchful Sentry piochent ; Kai'Sa, Survivor et Thousand-Tailed Watcher accélérés conquièrent tout de suite ; Time Warp change une tenue en plusieurs points. Si l'adversaire empêche de marquer : jouer plus lentement, à la valeur. Shonentcg (2026-11-02) : garder une unité à 2 ou un removal ; laisser la légende prête pendant le tour adverse (Smoke Screen) ; tuer les unités sur les battlefields, pas en base ; viser 4 de might (Tracker puis Falling Star). Bat Evelynn (14-4), Rengar, Sett ; sous 40 % contre Azir, Vex, Irelia (rapport du 2026-12-02)." }),
    ("Kennen, Heart of the Tempest", Leg { axe: "C", style: "tempo", garde: &["Trifarian Captain", "Tornado Warrior", "Seal of Discord", "Lightning Rush", "Traveling Merchant"], cles: &["Tail-Cloaked Matriarch", "Tornado Warrior", "Kharox", "Kennen, Storm of Shuriken"], conf: "guide", src: "https://riftbound.gg/kennen-heart-of-the-tempest-guide/", maj: "2026-11-30", note: "Guide de Den (après ban, version midrange) : sans Nocturne, Horrifying ni Rhasa the Sunderer, plus de tours explosifs : tempo et valeur. Renforcer la légende à chaque tour en jouant des cartes hors de la main (Flow, défausse, cartes cachées) pour donner Assault 2 à un attaquant et conquérir ; Tornado Warrior et Tail-Cloaked Matriarch forment le duo central ; Fizz, Trickster, Last Rites, Kharox ; Seal of Discord évite de brûler ses runes ; Trifarian Captain et les unités fragiles deviennent de bons attaquants. Aucune grosse unité (Kharox à 5). Switcheroo et Star-Crossed contre ce qu'on ne bat pas en showdown. Bon contre Vex, Nasus, Evelynn ; mauvais contre Diana (rapport du 2026-12-02)." }),
    ("Kha'Zix, Voidreaver", Leg { axe: "C", style: "midrange", garde: &["Vex, Apathetic", "Irresistible Faefolk", "Kinkou Initiate"], cles: &["Vex, Apathetic", "Kha'Zix, Mutating Horror"], conf: "lu", src: "https://riftbound.gg/khazix-voidreaver-guide/", maj: "2026-07-05", note: "Midrange Body / Chaos : Vex, Apathetic tôt sur un battlefield, menaces au milieu, [Ambush] pour soutenir les petites unités ; une fois devant, perturbation Chaos." }),
    ("LeBlanc, Deceiver", Leg { axe: "T", style: "controle", garde: &["Watchful Sentry", "Soaring Scout", "Black Rose Dignitary", "Honest Broker", "LeBlanc, Fragmented"], cles: &["LeBlanc, Fragmented", "Karthus, Eternal", "Glasc Mixologist", "Ruined Rex", "Rift Herald", "Thousand-Tailed Watcher"], conf: "guide", src: "https://riftbound.gg/leblanc-deceiver-guide/ ; https://www.shonentcg.com/blog/riftbound-leblanc-deck-guide", maj: "2026-11-20", note: "Guide de Den (après ban) : Deathknell. Sans Baited Hook (bannie), LeBlanc ne fait plus boule de neige au milieu de partie : elle gagne à la valeur. LeBlanc, Fragmented (pioche) et Karthus, Eternal (à tuer avant tout Deathknell) sont l'ossature ; tôt Watchful Sentry, Soaring Scout, Black Rose Dignitary (cartes et runes) ; plus tard Glasc Mixologist, Ruined Rex, Rift Herald et Thousand-Tailed Watcher ancrent le plateau ; Mirror Image sur ses unités ou comme removal ; Sacrifice, Cull the Weak, Deathgrip. Shonentcg (avant ban) : garder une unité pas chère et une cible ; une copie temporaire ne tient pas un battlefield au tour suivant. Difficile contre Vex, Rengar (avant ban), Rek'Sai ; bat Rengar 16-8 depuis le ban. Utilisé pour les listes sans Baited Hook ; avec Baited Hook, le plan « Hook tempo » reste." }),
    ("Lee Sin, Blind Monk", Leg { axe: "T", style: "midrange", garde: &["Lonely Poro", "Scuttle Crab"], cles: &["Lee Sin, Centered", "Wizened Elder", "Irelia, Fervent"], conf: "lu", src: "https://riftbound.gg/lee-sin-blind-monk-guide/", maj: "2026-03-19", note: "Midrange unités + buffs : empiler les unités sur un seul lieu et les buffer ; la position avant les points tôt ; buffer la plus faible de deux unités pour qu'elles échangent." }),
    ("Leona, Radiant Dawn", Leg { axe: "T", style: "midrange", garde: &["Nami, Headstrong", "Stalwart Poro"], cles: &["Leona, Zealot", "Fiora, Victorious"], conf: "lu", src: "https://riftbound.gg/leona-radiant-dawn-guide/", maj: "2026-02-20", note: "Showdowns : étourdir les unités adverses pour buffer les siennes (légende) ; se développer une fois un battlefield contrôlé ; protéger les unités clés. Faiblesse : les unités dans la base adverse." }),
    ("Lillia, Bashful Bloom", Leg { axe: "C", style: "midrange", garde: &["Ravenbloom Student", "Sprite Fountain", "Lillia, Fae Fawn", "Mask of Foresight"], cles: &["Lillia, Fae Fawn", "Mask of Foresight", "Ravenbloom Student"], conf: "guide", src: "https://riftbound.gg/lillia-bashful-bloom-guide/ ; https://www.shonentcg.com/blog/riftbound-lillia-deck-guide", maj: "2026-12-02", note: "Guide de Den (2026-07-12, avant Vendetta) et shonentcg (2026-12-02, listes d'après ban) : valeur. Échanger les Sprites temporaires à 3 de might contre les vraies unités adverses ; s'ils font match nul, une vraie unité conquiert ; si l'adversaire évite ces showdowns, conquêtes gratuites. Sprite Fountain, Sprite Burst, Lillia, Fae Fawn (un Sprite quand elle quitte un lieu) et la légende les créent ; Mask of Foresight les fait grandir ; Smoke and Mirrors échange deux unités et pioche ; Dusk Rose Lab change un Sprite qui va mourir en carte ; Unchecked Power remet le plateau à zéro. Rapport du 2026-12-02 : domine le début de partie et marque régulièrement ; difficile contre Vex et Kennen." }),
    ("Lucian, Purifier", Leg { axe: "C", style: "midrange", garde: &["Doran's Blade", "Long Sword", "Kai'Sa, Survivor"], cles: &["Lucian, Merciless", "Kai'Sa, Survivor"], conf: "lu", src: "https://riftbound.gg/lucian-purifier-guide/", maj: "2026-02-14", note: "Conquérant à équipements : conquérir chaque tour en gardant ses unités en vie pour reconquérir ; Relentless Pursuit marque aussi au tour adverse." }),
    ("Lux, Lady of Luminosity", Leg { axe: "T", style: "combo", garde: &["Seal of Insight", "Forge of the Future", "Ekko, Recurrent", "Time Warp"], cles: &["Ekko, Recurrent"], conf: "lu", src: "https://riftbound.gg/lux-lady-of-luminosity-guide/", maj: "2026-07-13", note: "Combo contrôle : piocher, removal pour ralentir l'adversaire, puis la boucle d'énergie et Time Warp." }),
    ("Master Yi, Wuju Bladesman", Leg { axe: "T", style: "tempo", garde: &["Master Yi, Tempered", "Scuttle Crab", "Lonely Poro", "Pit Rookie", "First Mate"], cles: &["Master Yi, Tempered", "Rengar, Trophy Hunter", "Ruin Runner"], conf: "guide", src: "https://riftbound.gg/master-yi-wuju-bladesman-guide/", maj: "2026-11-28", note: "Guide de Den (après ban) : prendre tôt une position forte ; l'unité qui défend seule a +2. L'adversaire laisse tenir (points), ou attaque avec une unité plus un sort (avantage de cartes), ou avec une grosse unité (grosse avance si le showdown est gagné). Master Yi, Tempered est la carte clé, toujours disponible au tour 2 ; à 6 runes, Rengar, Trophy Hunter et Ruin Runner prennent le relais et les sorts de protection deviennent faciles à garder. 22 à 25 cartes de soutien pour 15 à 18 unités ; le deck pioche peu : Discipline, Scuttle Crab, Lonely Poro sont précieuses. Battlefield : Grove of the God-Willow quand on commence, sinon un choix neutre comme Vilemaw's Lair. Rengar est l'obstacle principal ; bon contre Vex, Evelynn, Irelia." }),
    ("Master Yi, Wuju Master", Leg { axe: "C", style: "midrange", garde: &["Wuju Apprentice", "Gemhand Hunter", "Herald of Spring"], cles: &["Master Yi, Unstoppable", "Voracious Gromp"], conf: "lu", src: "https://riftbound.gg/master-yi-wuju-master-guide/", maj: "2026-07-17", note: "Hunt / XP : pas passif tôt, gagner de l'XP vers 6 puis 11 (conquêtes et tenues), puis submerger. Contre l'aggro, retirer les unités même au prix d'XP." }),
    ("Mel, Soul's Reflection", Leg { axe: "T", style: "midrange", garde: &["Ravenbloom Student", "Traveling Merchant"], cles: &["Applied Researchers", "Mel, Defiant Soul"], conf: "lu", src: "https://riftbound.gg/mel-souls-reflection-guide/", maj: "2026-08-08", note: "Midrange valeur : removal par la might, garder quelques runes pour protéger une unité importante sur un battlefield." }),
    ("Miss Fortune, Bounty Hunter", Leg { axe: "T", style: "ramp", garde: &["Mobilize", "Catalyst of Aeons", "Dazzling Aurora"], cles: &["Dazzling Aurora", "Elder Dragon", "Miss Fortune, Captain"], conf: "lu", src: "https://riftbound.gg/miss-fortune-bounty-hunter-guide/", maj: "2026-02-14", note: "Ramp (Dazzling Aurora) : défendre tôt et limiter les points adverses, attaquer tard avec les grosses unités, conquérir les deux battlefields le même tour grâce à [Ganking] (légende)." }),
    ("Mordekaiser, Iron Revenant", Leg { axe: "C", style: "midrange", garde: &["Carrion Dredger", "Trifarian Captain", "Honest Broker", "Long Sword"], cles: &["Kai'Sa, Survivor", "Mordekaiser, Dominating", "Mordekaiser, Twice Slain", "Shen, Kinkou"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "43 listes (3,7 %, 48,3 %). Fury / Order : petites unités qui meurent et nourrissent la légende (bannir de la défausse = 1 rune pour une unité ou un équipement), Realm of Death et Falling Star comme removal, Kai'Sa, Survivor pour piocher ; Mordekaiser, Dominating (9) ou Twice Slain en fin de partie." }),
    ("Nasus, Curator of the Sands", Leg { axe: "T", style: "ramp", garde: &["Find Your Center", "Ravenbloom Student", "Scuttle Crab", "Retreat", "Steel Paws", "Lonely Poro"], cles: &["The Empyrean", "Thousand-Tailed Watcher", "Nasus, Ascended"], conf: "guide", src: "https://riftbound.gg/nasus-curator-of-the-sands-guide/ ; https://www.shonentcg.com/blog/riftbound-nasus-deck-guide", maj: "2026-12-04", note: "Guide de Den (après ban) : n'a pas peur d'être derrière. But : 7 runes au tour 3 (en commençant : Find Your Center au tour 2 ; ou Retreat sur Scuttle Crab ou Steel Paws). Tôt : Ravenbloom Student (ou Lonely Poro) et sorts pas chers pour ralentir. À 7 runes : une grosse unité (The Empyrean pour la valeur, Thousand-Tailed Watcher pour le plateau) plus un sort pas cher avec les 2 runes redressées par la légende ; Temporal Breach protège ou rejoue ; Nasus, Ascended renforcé marque 2 points par conquête ; Time Warp accélère la fin. Rockfall Path empêche d'empiler les unités ; Sigil of the Storm est laissé à l'adversaire. Difficile contre Vex (13-21), Irelia, Kennen, Sett ; bon contre Kai'Sa, Diana, Lillia, LeBlanc." }),
    ("Orianna, Lady of Clockwork", Leg { axe: "C", style: "midrange", garde: &["Orianna, Exquisite", "Pit Crew", "Patched Porobot", "Cloth Armor", "Brutalizer"], cles: &["Pit Crew", "Orianna, Exquisite", "Brutalizer", "Blossoming Dreamroot"], conf: "guide", src: "https://riftbound.gg/orianna-lady-of-clockwork-guide/ ; https://www.shonentcg.com/blog/riftbound-orianna-deck-guide", maj: "2026-11-28", note: "Guide de Den (après ban) : comme Ornn, autour de Pit Crew et d'équipements pas chers, mais plus lentement (la légende ne protège pas les runes) : ne pas tout engager tôt. Pit Crew est la carte clé, à tuer vite sinon Orianna marque deux points par tour ; Orianna, Exquisite est le premier tour quand on joue second ; Patched Porobot pioche presque toujours. Brutalizer est l'équipement crucial (la légende crée de nouvelles unités) ; Sterak's Gage et Cloth Armor se jouent en réaction ; Sprite Fountain et Blossoming Dreamroot pour piocher et marquer ; Charm va bien avec Blossoming Dreamroot. Bonne contre les decks réactifs et lents ; 45 % de victoires depuis le ban." }),
    ("Ornn, Fire Below the Mountain", Leg { axe: "C", style: "tempo", garde: &["Pit Crew", "Seal of Focus", "Poro Snax", "Patched Porobot", "Scuttle Crab", "Clockwork Keeper"], cles: &["Pit Crew", "Ornn, Blacksmith", "Sterak's Gage"], conf: "guide", src: "https://riftbound.gg/ornn-fire-below-the-mountain-guide/ ; https://www.shonentcg.com/blog/riftbound-ornn-deck-guide", maj: "2026-11-28", note: "Guide de Den (après ban) : très rapide, tout pour soutenir Pit Crew avec des équipements. Utiliser la légende à chaque tour pour se développer en gardant ses runes : plusieurs cartes par tour au milieu de partie. Trois sortes d'équipement : Seal of Focus (puissance), Poro Snax (pioche), Sterak's Gage (might). Defy, Not So Fast, Twilight Shroud refusent le removal ; les Sprites aident à marquer les derniers points. Fragile si l'adversaire ferme le jeu tôt. Ornn's Forge et Veiled Temple servent à chaque tour. Shonentcg (avant ban) : garder un corps et un équipement ; ne jouer un équipement que si l'unité redressée a quelque chose à faire ; viser deux menaces plutôt qu'une grosse unité. Bon contre Kai'Sa, Irelia, Vex." }),
    ("Poppy, Keeper of the Hammer", Leg { axe: "T", style: "ramp", garde: &["Mobilize", "Catalyst of Aeons", "Dazzling Aurora"], cles: &["Dazzling Aurora", "Elder Dragon", "Vanguard Armory"], conf: "recherche", src: "https://mobalytics.gg/riftbound/decks/poppy-keeper-of-the-hammer-sydney-regional-qualifier-best-of-rowanno1", maj: "date inconnue", note: "Pas de guide trouvé. Listes Body / Order Aurora : monter en runes, Dazzling Aurora, dragons, Vanguard Armory." }),
    ("Pyke, Bloodharbor Ripper", Leg { axe: "C", style: "midrange", garde: &["Traveling Merchant", "Treasure Hunter"], cles: &["Vex, Apathetic", "Ezreal, Prodigy"], conf: "lu", src: "https://riftbound.gg/pyke-bloodharbor-ripper-guide/", maj: "2026-07-08", note: "Perturbation Chaos + removal Fury + [Ambush] : pousser l'avance tôt ; en partie lente, gagner la guerre de valeur (défausse adverse, renvoi des grosses unités)." }),
    ("Rek'sai, Void Burrower", Leg { axe: "C", style: "aggro", garde: &["Carrion Dredger", "Mischievous Marai", "Noxus Hopeful", "Inferna"], cles: &["Kai'Sa, Survivor", "Undertitan"], conf: "lu", src: "https://riftbound.gg/reksai-void-burrower-guide/", maj: "2026-09-14", note: "Conquête : pression tôt avec au moins 9 unités à 2, garder l'adversaire en réaction, removal pour réduire les cibles et conquérir ; peu d'outils pour revenir de derrière." }),
    ("Renata Glasc, Chem-Baroness", Leg { axe: "C", style: "midrange", garde: &["Pit Crew", "Plundering Poro", "Sprite Fountain", "Patched Porobot"], cles: &["Renata Glasc, Mastermind"], conf: "lu", src: "https://riftbound.gg/renata-glasc-chem-baroness-guide/", maj: "2026-03-19", note: "Départ proactif pour atteindre 5 points vite (débloque l'énergie de la légende) ; Hostile Takeover en removal au milieu ; ensuite tours explosifs ou ressources gardées pour réagir." }),
    ("Renekton, Butcher of the Sands", Leg { axe: "C", style: "aggro", garde: &["First Mate", "Inferna", "Pit Rookie"], cles: &["Renekton, Rage Fueled", "Rengar, Trophy Hunter"], conf: "recherche", src: "https://riftbound.gg/vendette-pre-rift-decks-for-each-legend/", maj: "2026-07-25", note: "Pas de guide de tournoi lisible. Légende [Reaction] : énergie pour les unités ; « nourrir le moteur, inonder le plateau » ; une unité au tour 1 puis les grosses." }),
    ("Rengar, Pridestalker", Leg { axe: "C", style: "aggro", garde: &["Irresistible Faefolk", "Inferna", "Pit Rookie"], cles: &["Rengar, Trophy Hunter", "Noxus Hopeful", "Kai'Sa, Survivor", "Kinkou Initiate", "Nidalee, Cat Form"], conf: "guide", src: "https://riftbound.gg/rengar-pridestalker-guide/ ; https://www.shonentcg.com/blog/riftbound-rengar-deck-guide", maj: "2026-11-20", note: "Guide de Den (après ban) : très proactif, prendre l'avance vite et piloter depuis là. Gagner les premiers showdowns : Inferna vaut 3 en attaque, Irresistible Faefolk attire une unité vers un battlefield et reçoit l'aide d'une embuscade ou d'un sort (Punch First, Rampage, Thrill of the Hunt, Sabotage). Ensuite grossir les problèmes à chaque tour : Rengar, Trophy Hunter, Noxus Hopeful, Pyke, Dockside Butcher ; une fois l'adversaire sur le reculoir, Kai'Sa, Survivor, Kinkou Initiate et Nidalee piochent. Shonentcg (avant ban) : mulligan pour un départ rapide, jouer avec urgence, ne pas protéger Kai'Sa ou Nidalee. Bon contre Irelia (8-1) et Diana ; égal ou difficile contre Vex, Kai'Sa, Evelynn ; LeBlanc le bat (16-8)." }),
    ("Riven, The Exile", Leg { axe: "T", style: "tempo", garde: &["Reckless Innovator", "Bedeviling Stranger", "Tideturner", "Scuttle Crab", "Traveling Merchant"], cles: &["Vex, Apathetic", "Astral Heron", "Reckless Innovator", "Blitzcrank, Impassive", "Riven, Deserter"], conf: "guide", src: "https://riftbound.gg/riven-the-exile-guide/ ; https://www.shonentcg.com/blog/riftbound-riven-deck-guide", maj: "2026-11-30", note: "Guide de Den (après ban) : jouer prudemment, garder ses unités en base (la légende ramène en base une unité jouée sur un battlefield ; Reckless Innovator est récompensé quand il bouge) et contrôler les premiers showdowns, jusqu'à 7 runes. Ensuite Astral Heron : passer à la tenue avec une carte cachée (Switcheroo, Tideturner, Bedeviling Stranger) et Blitzcrank, Impassive ; ou Blade of the Exile pour aller prendre l'autre battlefield. Vex, Apathetic au coût 4 : la ramener en base puis la reposer quand on a les runes pour la protéger. Shonentcg (avant ban) : garder une unité à 2, prendre un battlefield d'abord, garder Defy quand on est devant. Mal partie contre Evelynn, Rengar, Diana, Kai'Sa ; égale contre Vex." }),
    ("Rumble, Mechanized Menace", Leg { axe: "C", style: "tempo", garde: &["Forecaster", "Gem Jammer", "Plundering Poro"], cles: &["Rumble, Hotheaded", "Thousand-Tailed Watcher"], conf: "lu", src: "https://riftbound.gg/rumble-mechanized-menace-guide/", maj: "2026-03-19", note: "Mechs : prendre un battlefield au tour 2 avec un Mech (surtout en commençant), accumuler l'avance de plateau ; plan simple et limité." }),
    ("Sett, The Boss", Leg { axe: "C", style: "aggro", garde: &["Fiora, Victorious", "Pit Rookie", "First Mate", "Irresistible Faefolk"], cles: &["Fiora, Victorious", "Sett, Kingpin"], conf: "lu", src: "https://riftbound.gg/sett-the-boss-guide/", maj: "2026-07-07", note: "« Marquer à tout prix » : buffs, garder les unités en vie (la légende les sauve du removal), marquer chaque tour ; pas de guerre de valeur." }),
    ("Shen, Eye of Twilight", Leg { axe: "T", style: "midrange", garde: &["Lonely Poro", "Loyal Poro", "Unsung Hero"], cles: &["Shen, Scourge of Shadows", "Fiora, Victorious"], conf: "recherche", src: "https://riftbound.gg/vendette-pre-rift-decks-for-each-legend/", maj: "2026-07-25", note: "Pas de guide de tournoi lisible. Légende : donner [Tank] à une unité ; contrôle défensif, protéger la meilleure unité, tenir ses battlefields ; le début de partie compte." }),
    ("Sivir, Battle Mistress", Leg { axe: "C", style: "tempo", garde: &["Traveling Merchant", "Shadow Order Disciple", "Fizz, Trickster"], cles: &["Sivir, Mercenary", "Ezreal, Prodigy"], conf: "deck", src: "https://riftbound.gg/sivir-battle-mistress-guide/", maj: "2026-05-18", note: "Le guide décrit une version Aurora ; le deck par défaut est un tempo Body / Chaos (cartes cachées, Tornado Warrior, Tail-Cloaked Matriarch) : plan de conquérant déduit de la liste." }),
    ("Teemo, Swift Scout", Leg { axe: "T", style: "controle", garde: &["Ravenbloom Student", "Sprite Fountain", "Evelynn, Entrancing"], cles: &["Teemo, Strategist", "Nocturne, Horrifying"], conf: "lu", src: "https://riftbound.gg/teemo-swift-scout-guide/", maj: "2026-07-17", note: "Contrôle à cartes cachées : tenir les battlefields, cacher une carte chaque tour une fois devant, marquer chaque tour et retirer les unités qui menacent un retour ; ne pas s'épuiser trop tôt." }),
    ("Vex, Gloomist", Leg { axe: "T", style: "controle", garde: &["Vex, Apathetic", "Steel Paws", "Tideturner", "Bedeviling Stranger", "Tornado Warrior"], cles: &["Vex, Apathetic", "Astral Heron", "Tornado Warrior", "Steel Paws"], conf: "guide", src: "https://riftbound.gg/vex-gloomist-guide/ ; https://www.shonentcg.com/blog/riftbound-vex-deck-guide", maj: "2026-11-18", note: "Guide de Den (après ban) : contrôle de tenue. Il faut d'abord conquérir, puis tenir : chaque tenue fait piocher (légende). Défendre avec peu de runes : cartes cachées ou réponses à 2 ou 3 runes ; cacher une carte à chaque tour si possible (Bandle Scouts' Academy et Startipped Peak réduisent ce coût). Vex, Apathetic est l'unité à poser tôt et à garder en vie ; Steel Paws renforcé par Tornado Warrior tient face aux gros attaquants ; Astral Heron dès 7 runes, une carte cachée retournée compte comme première carte jouée. Shonentcg (avant ban) : garder un corps pas cher, renvoyer les cartes chères ; ne pas retourner les cartes cachées avant que l'adversaire ait engagé ses unités. Mauvais contre Rek'Sai ; Akali, Irelia et Kennen difficiles (rapport du 2026-12-02)." }),
    ("Vi, Piltover Enforcer", Leg { axe: "C", style: "aggro", garde: &["Honest Broker", "Unsung Hero", "Long Sword"], cles: &["Vi, Destructive"], conf: "recherche", src: "https://mobalytics.gg/riftbound/decks/vi-piltover-enforcer-sydney-regional-qualifier-best-of-sirieous", maj: "date inconnue", note: "Pas de guide lisible. Fury / Order agressif : conquérir vite ; la légende prépare une unité quand on tue une unité avec 3 dégâts de trop." }),
    ("Viktor, Herald of the Arcane", Leg { axe: "C", style: "midrange", garde: &["Carrion Dredger", "Honest Broker", "Xin Zhao, Vigilant"], cles: &["Viktor, Leader", "Xin Zhao, Vigilant"], conf: "lu", src: "https://riftbound.gg/viktor-herald-of-the-arcane-guide/", maj: "2026-07-04", note: "Hors tempo, jetons : le jeton de la légende conquiert les battlefields vides (pas de showdown), removal pour prendre l'avance, unités qui entrent prêtes pour finir." }),
    ("Volibear, Relentless Storm", Leg { axe: "T", style: "ramp", garde: &["Mobilize", "Catalyst of Aeons", "Dazzling Aurora"], cles: &["Elder Dragon", "Kadregrin the Infernal", "Gentle Gemdragon", "Dazzling Aurora"], conf: "lu", src: "https://riftbound.gg/volibear-relentless-storm-guide/", maj: "2026-03-19", note: "Ramp : unités de 5 might et plus (rune en plus avec la légende), garder le score adverse bas tôt, removal seulement si besoin, puis les grosses menaces." }),
    ("Yasuo, Unforgiven", Leg { axe: "C", style: "tempo", garde: &["Scuttle Crab", "Stellacorn Herder", "Treasure Hunter"], cles: &["Stellacorn Herder", "Kha'Zix, Mutating Horror", "Yasuo, Remorseful"], conf: "lu", src: "https://riftbound.gg/yasuo-unforgiven-guide/", maj: "2026-04-21", note: "Déplacer des unités pour marquer chaque tour, protéger celles qui grandissent en bougeant ; la légende traite une unité comme prête (conquérir ou rentrer en base)." }),
    ("Zed, Master of Shadows", Leg { axe: "C", style: "tempo", garde: &["Traveling Merchant", "Death Mark", "Noxus Hopeful"], cles: &["Zed, Without a Sound", "Kharox"], conf: "recherche", src: "https://riftbound.cardsrealm.com/en-us/articles/riftbound-review-zeds-kit", maj: "avant Vendetta", note: "Pas de guide de tournoi. Revue d'avant la sortie : jetons Shadow Clone (Death Mark) renforcés en bannissant des unités de la défausse ; Fury / Chaos." }),
];

/// Fiches tirées des listes de tournoi d'après ban (2026-12-06 ; Akali et LeBlanc : fiches de 2026-10-11, non utilisées,
/// ces deux légendes gardent leur plan existant). Avec `plan_mesure`, ce sont les plans de la table.
const LEG_LISTES: &[(&str, Leg)] = &[
    ("Vex, Gloomist", Leg { axe: "T", style: "controle", garde: &["Steel Paws", "Bedeviling Stranger", "Tornado Warrior", "Vex, Apathetic"], cles: &["Vex, Apathetic", "Astral Heron", "Evelynn, Entrancing", "Tornado Warrior"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "75 listes (6,4 %, 57,3 % de victoires). Tenue : poser tôt une ancre sur un battlefield (Steel Paws, Bedeviling Stranger, Vex, Apathetic qui étourdit chaque unité jouée en face), garder des runes pour les réponses cachées ou en réaction (Defy, Switcheroo, Back Off, Gust, Star-Crossed) ; Astral Heron et Baron Nashor en fin de partie. Guide riftbound.gg « Post-Ban Update » (résumé de recherche, page non lue) : défendre avec peu de runes ; mauvais contre Rek'Sai." }),
    ("Evelynn, Agony's Embrace", Leg { axe: "T", style: "midrange", garde: &["Evelynn, Entrancing", "Gutter Guardian", "Pyke, Returned", "Reckless Innovator"], cles: &["Vex, Apathetic", "Pyke, Returned", "Rengar, Trophy Hunter", "K'Sante, Courageous"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "73 listes (6,2 %, 50,3 %), vainqueur de Manille. Body / Chaos : cartes cachées jouées face cachée puis retournées (la légende pioche à chaque fois), Vex, Apathetic ou K'Sante tenus sur un battlefield et protégés par Edge of Night, Switcheroo ; Rampage, Punch First, Hold 'Em et Rengar gagnent les showdowns. Guide riftbound.gg « Post-Ban Update » (résumé de recherche, page non lue)." }),
    ("Nasus, Curator of the Sands", Leg { axe: "T", style: "ramp", garde: &["Ravenbloom Student", "Scuttle Crab", "Lonely Poro", "Find Your Center"], cles: &["Thousand-Tailed Watcher", "The Empyrean", "Nasus, Ascended"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "58 listes (4,9 %, 54,6 %). Fin de partie : tenir tôt avec Ravenbloom Student, Scuttle Crab, Defy, Discipline, Stupefy ; Find Your Center pour les runes ; puis une unité à 7 ou plus (la légende prépare 2 runes) : Thousand-Tailed Watcher, The Empyrean, et Temporal Breach pour rejouer le Watcher sans payer." }),
    ("Rengar, Pridestalker", Leg { axe: "C", style: "aggro", garde: &["Pit Rookie", "Irresistible Faefolk", "Inferna", "Kinkou Initiate", "Noxus Hopeful"], cles: &["Kai'Sa, Survivor", "Rengar, Trophy Hunter", "Nidalee, Cat Form"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "58 listes (4,9 %, 54,7 %). Aggro Body / Fury : une unité par tour (la légende donne +1 might), gagner les premiers showdowns avec Punch First, Rampage et les unités en embuscade (Inferna, Nidalee, Grim Apothecary, Rengar) ; Kai'Sa, Survivor pioche en conquérant ; Thrill of the Hunt rejoue une unité sur un autre battlefield." }),
    ("Kai'Sa, Daughter of the Void", Leg { axe: "C", style: "midrange", garde: &["Plundering Poro", "Lecturing Yordle", "Noxus Hopeful", "Bilgewater Tracker", "Kai'Sa, Survivor"], cles: &["Kai'Sa, Survivor", "Thousand-Tailed Watcher", "The Empyrean"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "55 listes (4,7 %, 57,0 %). Fury / Mind : unités au plateau puis removal payé par la légende (Hextech Ray, Falling Star, Bellows Breath, Sky Splitter) pour vider le battlefield et conquérir ; Thousand-Tailed Watcher, The Empyrean et Time Warp (tour supplémentaire) finissent. Stupefy et Smoke Screen en réaction." }),
    ("LeBlanc, Deceiver", Leg { axe: "C", style: "tempo", garde: &["Soaring Scout", "Glasc Mixologist"], cles: &["LeBlanc, Fragmented", "Karthus, Eternal"], conf: "lu", src: "https://riftbound.gg/leblanc-deceiver-guide/", maj: "2026-07-03", note: "Plan existant Hook tempo (plans.py) gardé. Guide : [Deathknell] d'abord, reflets faits pour mourir, Baited Hook (version occidentale) pour poser plus gros en déclenchant les Deathknell." }),
    ("Diana, Scorn of the Moon", Leg { axe: "C", style: "tempo", garde: &["Ravenbloom Student", "Tideturner", "Traveling Merchant", "Diana, Lunari"], cles: &["Ravenbloom Student", "Hwei, Brooding Painter", "Vex, Apathetic", "Diana, Lunari"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "50 listes (4,2 %, 52,4 %). Mind / Chaos : gagner les showdowns avec des sorts pas chers (Stupefy, Gust, Moonfall, Eclipse), Ravenbloom Student grossit à chaque sort ; Ride The Wind et Hwei pour bouger et marquer ; Star-Crossed et Hard Bargain en réponse." }),
    ("Lillia, Bashful Bloom", Leg { axe: "T", style: "controle", garde: &["Ravenbloom Student", "Sprite Fountain", "Lillia, Fae Fawn", "Mask of Foresight"], cles: &["Lillia, Fae Fawn", "Mask of Foresight", "Ravenbloom Student"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "46 listes (3,9 %, 57,0 %). Calm / Mind : jetons Sprite temporaires (légende, Sprite Fountain, Sprite Burst, Lillia, Fae Fawn) qui attaquent ou défendent seuls avec Mask of Foresight et Brutalizer ; Smoke and Mirrors échange les places et pioche ; Defy, Discipline, Stupefy, Charm en réponse. Plus de Thousand-Tailed Watcher dans les listes." }),
    ("Orianna, Lady of Clockwork", Leg { axe: "T", style: "controle", garde: &["Cloth Armor", "Patched Porobot", "Pit Crew", "Orianna, Exquisite", "Mask of Foresight"], cles: &["Orianna, Exquisite", "Pit Crew", "The Ball", "Blossoming Dreamroot"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "43 listes (3,7 %, 44,6 % : sous la moyenne). Calm / Mind, équipements : la légende change un équipement en unité ; Orianna, Exquisite ne frappe qu'avec un équipement à côté ; Pit Crew se redresse à chaque équipement ; Mask of Foresight, Brutalizer, Sterak's Gage pour tenir seul ; Defy, Discipline, Charm." }),
    ("Riven, The Exile", Leg { axe: "T", style: "tempo", garde: &["Reckless Innovator", "Bedeviling Stranger", "Scuttle Crab", "Traveling Merchant", "Tideturner"], cles: &["Riven, Deserter", "Vex, Apathetic", "Astral Heron", "Blade of the Exile"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "39 listes (3,3 %, 52,5 %). Calm / Chaos : tenir un battlefield puis y jouer des unités qui arrivent prêtes (légende) ; Blade of the Exile, Riven, Deserter (redresse une unité) ; Vex, Apathetic, Astral Heron et Baron Nashor en fin ; Defy, Gust, Switcheroo, Rebuke. A perdu Riven, Broken Blade (bannie)." }),
    ("Irelia, Blade Dancer", Leg { axe: "T", style: "controle", garde: &["Scuttle Crab", "Lonely Poro", "Reckless Innovator", "Tideturner", "Boots of Swiftness"], cles: &["Irelia, Fervent", "Vex, Apathetic", "Guardian Angel", "Boots of Swiftness"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "34 listes (2,9 %, 59,3 %), 3 des 8 premiers de Budapest. Calm / Chaos sans Stellacorn Herder ni Astral Heron : Irelia, Fervent (Deflect, +1 quand on la choisit ou la redresse) équipée de Guardian Angel et Boots of Swiftness ; la légende la redresse ; Defiant Dance, Discipline, Defy, Charm, Ride The Wind en réaction ; The Good Stuff pour la pioche." }),
    ("Kennen, Heart of the Tempest", Leg { axe: "C", style: "tempo", garde: &["Trifarian Captain", "Traveling Merchant", "Lightning Rush", "Reckless Innovator", "Kennen, Storm of Shuriken"], cles: &["Kennen, Storm of Shuriken", "Tail-Cloaked Matriarch", "Tornado Warrior", "Fizz, Trickster"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "32 listes (2,7 %, 57,3 %). Chaos / Order sans Rhasa the Sunderer (bannie) : cartes jouées hors de la main (Flow de Lightning Rush, cartes cachées, Fizz, Tail-Cloaked Matriarch) pour renforcer la légende, qui donne Assault 2 ; Gust, Star-Crossed, Switcheroo ; Kennen, Storm of Shuriken rejoue un sort de la défausse en conquérant." }),
    ("Master Yi, Wuju Bladesman", Leg { axe: "T", style: "tempo", garde: &["Lonely Poro", "Scuttle Crab", "Pit Rookie", "First Mate", "Master Yi, Tempered"], cles: &["Master Yi, Tempered", "Rengar, Trophy Hunter", "Ruin Runner"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "23 listes (2,0 %, 60,8 %), 3e à Budapest. Body / Calm : une seule unité tient un battlefield (la légende lui donne +2 en défense), Master Yi, Tempered gagne de l'XP en tenant ; Defy, Discipline, En Garde, Charm en réaction ; Punch First, Rengar (embuscade), Ruin Runner (non ciblable), Onslaught pour conquérir." }),
    ("Ornn, Fire Below the Mountain", Leg { axe: "C", style: "tempo", garde: &["Pit Crew", "Seal of Focus", "Clockwork Keeper", "Patched Porobot", "Scuttle Crab", "Poro Snax"], cles: &["Ornn, Blacksmith", "Pit Crew", "Sterak's Gage", "Brutalizer"], conf: "listes", src: "https://riftatlas.com/events (Budapest 2026-11-28, Manila 2026-11-27 : 1 177 listes d'après ban)", maj: "2026-12-06", note: "18 listes (1,5 %, 55,7 %), vainqueur de Budapest (12-0-2). Calm / Mind, équipements : Pit Crew se redresse à chaque équipement, Patched Porobot et Poro Snax piochent, Brutalizer, Sterak's Gage et Guardian Angel sur l'unité qui attaque ; Ornn, Blacksmith cherche un équipement ; Sprite Fountain, Defy, Charm." }),
    ("Akali, Rogue Assassin", Leg { axe: "T", style: "controle", garde: &["Stellacorn Herder", "Astral Heron"], cles: &["Stellacorn Herder", "Astral Heron", "Kai'Sa, Survivor"], conf: "lu", src: "https://riftbound.gg/akali-rogue-assassin-guide/", maj: "2026-09-14", note: "Plan existant Gorica (plans.py) gardé. Guide : removal efficace, contrôle du plateau, deux moteurs de pioche à protéger (Stellacorn Herder, Kai'Sa, Survivor), poser Akali (fragile) seulement sur un plateau sûr ; Astral Heron ancre la fin de partie." }),
];

/// `LEG` : (légende, fiche), ordre du dict Python.
pub fn leg() -> &'static [(&'static str, Leg)] {
    LEG_TABLE
}

/// `SANS_PLAN`
pub const SANS_PLAN: [&str; 5] = [
    "Ekko, Boy Who Shattered Time",
    "Jarvan IV, Exemplar of Demacia",
    "K'Sante, Pride of Nazumah",
    "Seraphine, Starry-Eyed Songstress",
    "Ziggs, Hexplosives Expert",
];

/// Légendes méta d'après la ban list du 2026-11-23 : 13 légendes à 2,5 % ou plus des 1 177 listes de Budapest, Manille
/// et de trois tournois plus petits (2026-11-21 au 2026-11-29), plus Master Yi, Wuju Bladesman (3e de Budapest, 60,8 %
/// de victoires), Ornn (vainqueur de Budapest) et Akali (deck de l'utilisateur). Détail : `docs/vault/Méta après ban
/// (décembre 2026).md`. Sert au mode `meta` d'`exp_search` et de `sprt`.
pub const META: [&str; 16] = [
    "Vex, Gloomist",
    "Evelynn, Agony's Embrace",
    "Nasus, Curator of the Sands",
    "Rengar, Pridestalker",
    "Kai'Sa, Daughter of the Void",
    "LeBlanc, Deceiver",
    "Diana, Scorn of the Moon",
    "Lillia, Bashful Bloom",
    "Mordekaiser, Iron Revenant",
    "Orianna, Lady of Clockwork",
    "Riven, The Exile",
    "Irelia, Blade Dancer",
    "Kennen, Heart of the Tempest",
    "Master Yi, Wuju Bladesman",
    "Ornn, Fire Below the Mountain",
    "Akali, Rogue Assassin",
];

/// `EXISTING`
pub const EXISTING: [(&str, &str); 2] = [("Akali, Rogue Assassin", "Gorica"), ("LeBlanc, Deceiver", "Hook tempo")];

/// Unités clés d'une légende, comme les plans de la table (`LEG_LISTES`, sinon `leg()`) ; vide sans fiche. `apres_ban`
/// (réglage `vod_cles`) : Akali et LeBlanc suivent leur guide d'après ban, leurs fiches `LEG_LISTES` datent d'avant.
pub fn cles_table(legend: &str, apres_ban: bool) -> &'static [&'static str] {
    let guide = apres_ban && AVANT_BAN.iter().any(|x| x.0 == legend);
    match LEG_LISTES.iter().find(|x| x.0 == legend && !guide) {
        Some(x) => x.1.cles,
        None => leg().iter().find(|x| x.0 == legend).map(|x| x.1.cles).unwrap_or(&[]),
    }
}

/// `LegendPlan(legend)`
#[derive(Clone, Debug)]
pub struct LegendPlan {
    pub legend: String,
    pub d: Leg,
}

impl LegendPlan {
    pub fn new(legend: &str) -> LegendPlan {
        let d = leg().iter().find(|x| x.0 == legend).unwrap_or_else(|| panic!("KeyError: {legend}")).1.clone();
        LegendPlan { legend: legend.to_string(), d }
    }
    /// Fiche tirée des listes (`LEG_LISTES`), sinon la fiche de `LEG_TABLE` : plans de la table (« @plan=leg1 »).
    pub fn new_listes(legend: &str) -> LegendPlan {
        match LEG_LISTES.iter().find(|x| x.0 == legend) {
            Some(x) => LegendPlan { legend: legend.to_string(), d: x.1.clone() },
            None => LegendPlan::new(legend),
        }
    }
    /// Fiche tirée d'un guide lu (2026-12-06) : mulligan des guides.
    fn guide(&self) -> bool {
        self.d.conf == "guide"
    }
}

impl Plan for LegendPlan {
    fn name(&self) -> &str {
        "legende"
    }
    fn mulligan(&self, g: &mut Game, pid: usize) -> Res<Option<Vec<O>>> {
        let h = g.p[pid].hand.clone();
        let st = self.d.style;
        let lim = seuil(st);
        let mut cand: Vec<O> = h.iter().copied().filter(|&c| !self.d.garde.contains(&g.cname(c))).collect();
        cand.sort_by_key(|&c| (-((g.spec(c).e + g.spec(c).p) as i64), g.o(c).uid));
        if self.guide() && mull_guide() {
            // Guides (shonentcg : Kai'Sa, Riven, Vex, Irelia, Ornn, LeBlanc, Rengar) : on garde une main qui a de quoi
            // jouer tôt (une unité à 2 ou moins, ou une carte « garde ») et on n'y renvoie que les cartes chères ;
            // sinon on renvoie les deux cartes les plus chères.
            let debut = h.iter().any(|&c| {
                self.d.garde.contains(&g.cname(c)) || (g.spec(c).type_ == "Unit" && g.spec(c).e <= 2)
            });
            let mut out: Vec<O> =
                if debut { cand.iter().copied().filter(|&c| g.spec(c).e as i64 >= lim).collect() } else { cand };
            out.truncate(2);
            return Ok(Some(out));
        }
        let mut out: Vec<O> = cand.iter().copied().filter(|&c| g.spec(c).e as i64 >= lim).collect();
        if (st == "aggro" || st == "tempo") && !h.iter().any(|&c| g.spec(c).type_ == "Unit" && g.spec(c).e <= 3) {
            let extra: Vec<O> = cand.iter().copied().filter(|c| !out.contains(c) && g.spec(*c).e >= 4).collect();
            out.extend(extra);
        }
        out.truncate(2);
        Ok(Some(out))
    }
    fn shape(&self, g: &mut Game, me: usize) -> Res<f64> {
        if g.winner.is_some() {
            return Ok(0.0);
        }
        let d = &self.d;
        let mut v = 0.0;
        if d.axe == "C" {
            let mut t = 0;
            for u in g.units(Some(me), None) {
                if is_bf(g.o(u).loc) {
                    t += 0.max(g.might(u)?);
                }
            }
            v += w_conq() * t as f64;
        } else {
            v += w_hold() * g.bfs.iter().filter(|b| b.ctrl == Some(me)).count() as f64;
            if g.p[1 - me].points >= g.victory - 2 {
                let ready = g.p[me].runes.iter().filter(|&&r| !g.r(r).exhausted).count();
                v += w_open() * ready.min(2) as f64;
            }
        }
        if !d.cles.is_empty() {
            let n = g.board.iter().filter(|&&o| g.o(o).ctrl == me && d.cles.contains(&g.cname(o))).count();
            v += w_key() * n as f64;
        }
        if d.style == "controle" || d.style == "combo" {
            v += w_hand() * g.p[me].hand.len() as f64;
        }
        Ok(v)
    }
}

/// Carte qui marque une liste d'avant ban, pour laquelle le plan existant reste (`EXISTING`).
const AVANT_BAN: [(&str, &str); 2] = [("Akali, Rogue Assassin", "Stellacorn Herder"), ("LeBlanc, Deceiver", "Baited Hook")];

/// `plan_for(deck)` : plan par légende d'après les guides (« @plan=leg », pas dans la table). Akali et LeBlanc : plan existant (Gorica, Hook tempo) pour une liste d'avant
/// ban (avec Stellacorn Herder, avec Baited Hook), fiche du guide d'après ban sinon. Aucun plan sans fiche.
pub fn plan_for(deck: &DeckList) -> Arc<dyn Plan> {
    let lg = deck.legend.as_str();
    if let Some((_, p)) = EXISTING.iter().find(|x| x.0 == lg) {
        let carte = AVANT_BAN.iter().find(|x| x.0 == lg).unwrap().1;
        if deck.main.iter().any(|c| c == carte) {
            return plans(p).unwrap();
        }
    }
    if leg().iter().any(|x| x.0 == lg) {
        return Arc::new(LegendPlan::new(lg));
    }
    Arc::new(NoPlan)
}

/// Plans de la table (« @plan=leg2 », 2026-12-21) : ceux de `plan_mesure`, sauf Akali et LeBlanc avec une liste d'après
/// ban (sans Stellacorn Herder, sans Baited Hook) : fiche du guide d'après ban.
pub fn plan_table(deck: &DeckList) -> Arc<dyn Plan> {
    let lg = deck.legend.as_str();
    match AVANT_BAN.iter().find(|x| x.0 == lg) {
        Some((_, carte)) if !deck.main.iter().any(|c| c == carte) => Arc::new(LegendPlan::new(lg)),
        _ => plan_mesure(deck),
    }
}

/// Plans mesurés le 2026-12-06 (« @plan=leg1 ») : plan existant pour Akali et LeBlanc quelle que soit la liste,
/// fiches `LEG_LISTES` pour les autres légendes méta, fiches de 2026-10-11 pour le reste.
pub fn plan_mesure(deck: &DeckList) -> Arc<dyn Plan> {
    let lg = deck.legend.as_str();
    if let Some((_, p)) = EXISTING.iter().find(|x| x.0 == lg) {
        return plans(p).unwrap();
    }
    if leg().iter().any(|x| x.0 == lg) {
        return Arc::new(LegendPlan::new_listes(lg));
    }
    Arc::new(NoPlan)
}

/// Battlefields de chaque deck par défaut, du meilleur au moins bon contre le deck Akali par défaut (2026-12-23) : parties du joueur
/// glouton (`valeur bf`, 300 par battlefield, graines 230000000, `docs/wiki/pages/nuit-2026-12-23.md`), mêmes graines pour les trois. 30 légendes les plus
/// jouées (89 % de la méta). Une ligne « légende|bf|bf|bf ».
const BF_APPRIS: &str = include_str!("bf_appris.txt");

/// Battlefield que l'IA choisit en BO3 (486.5) parmi ceux qui lui restent (`ok`), sans connaître celui du joueur ; None : deck hors
/// de la table, le tirage au sort reste. Avant, tous les decks sauf Akali et LeBlanc tiraient au sort.
pub fn bf_appris(legende: &str, ok: &[String]) -> Option<String> {
    let l = BF_APPRIS.lines().find(|l| l.split('|').next() == Some(legende))?;
    l.split('|').skip(1).find(|b| ok.iter().any(|x| x == b)).map(|b| b.to_string())
}
