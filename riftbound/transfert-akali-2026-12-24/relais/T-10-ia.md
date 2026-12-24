---
task_id: T-10
from: ia
to: lead
status: ready
output: ce fichier ; règle écrite avant les parties, données et scripts dans SCRATCH/ag/empower/out (T10-regle.md, ga.py, gafin.py, gx.py, nu.py) ; sonde et essai `h_nu` dans SCRATCH/ag/empower/lab. Rien d'écrit dans le dépôt.
evidence: rust/src/cardsets/calm.rs:2763-2779 et :3946-3954 conformes à l'image officielle SFD 051 et à core_rules_2026-10-09.txt (136.2.d cite le texte de la carte) ; 48 parties niveau 8, 68 occasions ; `python3 gx.py ga gaL_500_t_ref_*.txt` donne « ga - libre: 23 pos, 19 parties, +0.0 ± 3.8 (positions) ± 3.7 (par partie) » ; `python3 -I nu.py` donne « jamais equipee 34% » pour le joueur rapide ; rust/src/ai/valeur.rs:40 (objet compté pareil, attaché ou non)
done_check: pass
open_questions: effet de la carte dans une liste avec le niveau 8 (avec contre sans, même remplaçante) non mesuré isolément
---

# Réponse
**On ne sait pas si la carte est faible. Mais les joueurs rapides s'en servent mal : leurs mesures ne suffisent pas pour conseiller de la sortir.**
- **Joueur rapide** : il la pose et ne l'équipe jamais dans 34 % des parties où il la pose (197 sur 578). Le niveau 8 : 1 partie sur 17.
- **Niveau 8** : pas d'erreur démontrée. Le forcer à l'équiper quand il refuse donne 0,0 ± 3,7 point.
- **Conseil** : garder la question ouverte jusqu'à une mesure de liste au niveau 8 qui n'échange que cette carte.

# 1. Carte conforme
- Image officielle : 2 énergies, Equip 1 rune Calm, +1 Might, « If I would die, kill Guardian Angel instead. Heal me, exhaust me, and recall me. »
- Le code fait la même chose dans le même ordre : détruit l'équipement, soigne, épuise, rappelle. Remplacement obligatoire, une fois par équipement (370 à 373). Equip seulement à son tour, hors showdown.
- Limite de la base de cartes : le texte de `cards_all_printings.json` ne contient que l'Equip, pas l'effet.

# 2. Usage par le niveau 8 (48 parties, graines 371000000 à 371000047, h_sortie=1 des deux côtés)
| Élément | Nombre |
|---|---|
| Copies sorties du deck en fin de partie | 35 sur 96 |
| Dont encore en main à la fin | 16 |
| Dont en jeu non attachée à la fin | 1 |
| Poses / équipements | 19 / 19 |
| Tours : pose et équipe / pose seule / équipe seule | 8 / 11 / 11 |
| Unité équipée | Kai'Sa 4, Jhin 4, Akali 3, Ferrous Forerunner 3, Vilemaw 2, Lonely Poro 2, Blitzcrank 1 |
| Unité à la base au moment d'équiper | 15 sur 19 |
| Unité sauvée | 12 (6 au tour adverse, 6 à notre tour) |

Le vrai reste perdu est la main : près de la moitié des copies tirées n'est jamais posée.

# 3. Occasions
Règle fixée avant les parties : Guardian Angel posable et équipable, ou en jeu non attachée, avec une unité clé sur un battlefield ou prête à la base. **68 occasions dans 28 parties**, toutes jouées. L'IA équipe dans 16, pose seulement dans 6, refuse dans 46.
Écart de victoires contre la meilleure suite sans la carte, mêmes mondes. Erreur type par partie, car plusieurs occasions viennent de la même partie.

| Comparaison | Fin par joueur rapide, 24 mondes | Fin par niveau 8 allégé, mondes neufs |
|---|---|---|
| Équiper de force, toutes les occasions | -3,6 ± 2,2 (68) | non fait |
| Équiper de force quand l'IA refuse | -5,7 ± 2,9 (46) | **0,0 ± 3,7** (23, une sur deux) |
| L'IA a équipé | +6,8 ± 1,9 (16) | **+3,5 ± 2,9** (19, dont 3 hors règle) |
| L'IA a posé sans équiper | -13,9 ± 2,8 (6) | **+3,8 ± 4,8** (11, dont 5 hors règle) |

- La colonne de droite compte plus : le joueur rapide équipe mal ensuite, ce qui fabrique une partie de l'écart. La perte de -13,9 a disparu avec un meilleur joueur : ne pas la citer.
- Critère secondaire (unité équipée sur un battlefield au tour adverse, 41 positions, joueur rapide) : -4,1 ± 3,1.
- Le critère écrit pour « mal jouée » (plus de 2 erreurs types sur les refus) n'est pas atteint. Celui de « faible » non plus.

# 4. Cause chez le joueur rapide
- `valeur.rs:40` (critère 18) compte tout objet hors unité pareil, attaché ou non : environ 7 à 8 points dès la pose. Équiper coûte une rune (environ 4 points) et n'ajoute que +1 Might : l'effet « sauve l'unité » n'est pas un critère.
- Le niveau 8 utilise la même note, mais il cherche aussi la réponse adverse : il peut voir l'unité sauvée. C'est une explication probable, pas mesurée.

# 5. Réglage essayé, éteint par défaut
- `h_nu=8` retire 8 points par équipement à moi laissé non attaché (`recherche.rs` et `replique.rs` de ma copie). Le 8 vient du poids du critère 18, il n'a pas été réglé.
- Joueur rapide, 2 000 parties appariées, graines 372000000 et 373000000 : **+0,55 ± 0,68 : on ne sait pas**. Il n'équipe pas mieux : il ne pose presque plus la carte (55 parties au lieu de 578).
- Lecture : pour lui, poser la carte ou la garder en main revient au même. Je ne propose donc pas de `sprt`, et aucun réglage pour le niveau 8.

# Mesure proposée (pas lancée)
`banc_deck` au niveau 8 avec h_sortie, deux listes : lovestorm, et la même avec -2 Guardian Angel +2 de la remplaçante, mêmes graines neuves, rien d'autre de changé. Pour voir 3 points à 2 erreurs types, il faut une erreur type de 1,5 : environ 2 000 parties par liste.

# Limites
- Parties entre IA : un humain qui protège mieux son unité ou menace mieux peut en tirer plus.
- La branche forcée équipe en premier : un ordre meilleur (bouger Jhin d'abord pour ses ressources) n'est pas testé, ce qui peut sous-estimer la carte.
- Versions du moteur : parties et fins rapides 5fb50d2c10-rust ; essai `h_nu` aca8da171a-rust. Les fins par niveau 8 allégé viennent d'une compilation intermédiaire dont l'étiquette n'a pas été notée (seul `h_nu`, éteint, la sépare de la première). Réglages éteints : 2 parties sur 2 identiques entre la première et la dernière version.
- Mains adverses : tirées au hasard pour choisir les suites et pour jouer les fins.
