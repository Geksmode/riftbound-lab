---
task_id: T-05
from: general-purpose
to: lead
status: ready
output: sideboards.json (12 adversaires) et ce rapport, dans ~/.claude/handoffs/riftbound-lab/2026-12-24-akali-ia/ ; aucune écriture dans le dépôt
evidence: contrôle des échanges (python3, scratchpad/g.py) : 12 lignes « OK <deck> n <-> n main 39 » (+1 champion = 40) ; listes = l'unique entrée `defaut` de chaque légende dans riftbound/decks/decks.json ; sources citées en fichier:ligne ci-dessous ; check_handoff.py : PASS
done_check: pass
open_questions: aucune source humaine pour 11 des 12 sideboards adverses ni pour Akali contre Orianna ; aucune sur Ruined Monastery avec Akali
---
## 1. Sideboards adverses (sideboards.json)
- Listes : celles que `banc_deck` prend (default_decks, rust/src/train/editeur.rs:120), sideboard compris.
- Contrôlé : cartes sorties dans le main, entrées dans le sideboard de cette liste en nombre suffisant, total inchangé, 3 exemplaires au plus (champion compté).
- **Vex seul a une source** : riftbound/gameplans/tournois_2026-12/fiches/-pCeeYs9eqc.md:9, « entendu, peu sûr », liste différente, nombres d'exemplaires choisis par moi. Marqué `guide`.
- **Les 11 autres sont déduits** du texte des cartes (raison dans le champ `raison`), recoupés avec tournois_2026-12/meta.md:168-184 (candidats, pas un plan observé). Orianna n'y figure pas.
- Decree of Insight (Body), Unity (Chaos) et Strength (Mind) n'entrent jamais : Akali est Fury/Calm.
- Les choix de cartes **sorties** sont les plus fragiles : mesurer le BO3 avec et sans ces échanges avant de s'y fier.

## 2. Akali lovestorm : ce que disent les sources humaines
Abréviations : G = riftbound/gameplans/guide_akali_chateauroux.md (guide écrit par un agent pour l'utilisateur ; ses échanges de side sont déclarés non testés, G:9). [vu] match filmé (souvent autre liste Akali), [guide] guide écrit, [déduit].

### Battlefields, Empower, sortie par la légende (tous matchups)
- **Targon's Peak** : [guide] riftbound.gg : Targon's Peak et Threshold servent à réagir pendant les showdowns et au tour adverse (guides_2026-12-06/riftbound-gg_akali-rogue-assassin.txt:13). [déduit] 2 runes redressées en fin de tour = payer Defy, Discipline, Hush au tour adverse. Aucun conseil par adversaire ; « non couvert » par les vidéos (fiches/AKALI.md:53).
- **Ruined Monastery** : absent de la liste lovestorm ; **aucune source humaine pour Akali**. Texte : en conquérant, défausser 1 pour canaliser 1 rune épuisée. La seule preuve est une simulation (docs/wiki/pages/nuit-2026-12-24.md:24), pas un avis humain.
- **Void Gate** : [déduit] bon pour les dégâts d'Akali, dangereux contre Kai'Sa, Rek'Sai, Mordekaiser (G:24) ; [vu, autre deck] ne pas y mettre sa meilleure unité contre Kai'Sa (G:80).
- **Empower de Deadly Weapon** : [vu] contre les petites unités : empower, entrer, tirer 2, ressortir par la légende, retirer (G:16).
- **Empower de la légende** : [vu 1 fois, contre Diana] redresse Jhin, qui rebouge (fiches/Om8aqVenv44.md:13). Avis youtubeur : rarement fait, trop cher (notes_akali_videos.md:30).
- **Sortie** : [vu] rentrer si Akali a tiré et qu'une grosse unité reste (G:17) ; rester si la conquête fait piocher ou gagne (G:18). [déduit] seulement à son tour, sur une unité en showdown.

### Par adversaire (+ entrées / - sorties)
Battlefield : aucune source ne dit lequel choisir contre un adversaire donné. Sans mention, Targon's Peak et Monastery : rien.

| Adversaire | Entrées / sorties | Statut | Légende, Empower, plan | Source |
|---|---|---|---|---|
| Vex | +Brittle Steel, +Twilight Shroud, +Hush / -Ferrous Forerunner, -Vilemaw, -Sterak | Brittle [vu], Shroud supposé par les commentateurs, reste [déduit] | [vu] Akali empowered tire sur les petites unités et cartes cachées, puis rentre | G:40-43 ; fiches/-pCeeYs9eqc.md:8,13-14 |
| Evelynn | +Shroud, +Hush, +Brittle / -Forerunner, -Vilemaw, -Sterak | [déduit] | [déduit] l'empêcher de garder un battlefield ; aucun conseil légende | G:67-70 |
| Nasus | +Hush, +Akali, Silent / -En Garde, -Falling Star | [déduit] | [déduit] marquer avant 7 runes | G:31-34 |
| Kai'Sa | +Akali Silent, +Hush, +Decree of Focus / -Sterak, -Guardian Angel, -En Garde | [déduit] ; Silent aussi avis youtubeur | [déduit] peu d'unités solides ; [vu autre deck] éviter Void Gate | G:76-80 |
| Lillia | +Decree of Rage (si Irelia vue), +Brittle / -Sterak, -Guardian Angel | [déduit] | [déduit] pas de removal sur les Sprites | G:49-52 |
| Rengar | +2 Decree of Focus, +Hush / -3 Defy | Focus [vu], sortir Defy = avis des commentateurs, Hush [déduit] | [vu] Void Gate + Falling Star, double Guardian Angel, double conquête ; retirer Faefolk tout de suite | G:85-89 ; fiches/HBudlluClb0.md:4,8 |
| Diana | +Akali Silent, +Shroud / -Forerunner, -Vilemaw | Silent présent dans la liste [vu], reste [déduit] | [vu] tirer en entrant et en sortant ; ne pas laisser Akali au front au tour de Diana ; rester à la base si elle a des runes ouvertes. [vu] Diana tient Targon's Peak tôt | G:58-62 ; fiches/Om8aqVenv44.md:7,11,15 |
| Irelia | +Decree of Rage, +Brittle, +Barbara / -Forerunner, -Vilemaw, -Sterak | [déduit] | [déduit] la forcer à dépenser puis tuer l'unité restante | G:103-106 |
| LeBlanc | +Hush, +Akali Silent / -Sterak, -Guardian Angel | [déduit] | [vu autre deck] tuer Karthus d'abord ; [déduit] ne pas tuer les petites unités sans raison. Legacy G2 (vault, liste Gorica, simulation) non transposable | G:112-116 |
| Mordekaiser | +2 Decree of Focus, +Hush / -Sterak, -Guardian Angel, -En Garde | [déduit] | [déduit] être devant tôt ; [vu autre deck] pas d'unité clé seule en défense | G:131-135 |
| Riven | +Hush, +Shroud, +Brittle / -Forerunner, -Vilemaw, -Sterak | [déduit], aucun match filmé | [déduit] prendre l'avance avant 7 runes | G:119-126 |
| Orianna | **aucune fiche**. Ma déduction : +Brittle Steel, +Barbara, +Decree of Rage / -Forerunner, -Vilemaw, -Guardian Angel | [déduit par moi] ; seul G:106 cite Rage contre Orianna | [vu, contre Vex] détruire l'équipement qui porte le plan quand cela vide son board | fiches/-pCeeYs9eqc.md:17 |
