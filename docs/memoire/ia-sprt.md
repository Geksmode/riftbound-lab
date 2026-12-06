---
name: ia-sprt
description: Règle de l'utilisateur (2026-10-20) : un réglage de l'IA est gardé s'il apporte +2 points démontré par test séquentiel (SPRT 50/52 %), confirmé sur graines neuves ; outil `sprt` (Rust, `rust/src/bin/sprt.rs`), durées réelles
metadata:
  type: feedback
---
Le 2026-10-20, après le réglage Texel (50,6 % ± 2,9 sur 80 paires, [[ia-texel]]), l'utilisateur a proposé que « chaque gain
soit à prendre en compte ». Proposition retenue (« j'aime bien l'idée ») : **on garde un réglage dès qu'il apporte +2 points ou
plus, démontré par un test séquentiel, puis confirmé sur des graines neuves.**

**Pourquoi :** les petits gains s'additionnent, mais garder tout écart positif mesuré sur 80 paires revient à garder du bruit
(± 2,9 points ; ex. card0=1.9 : 53,1 % puis 49,1 % sur graines neuves) ; le test séquentiel voit +2 points et s'arrête tôt
quand l'issue est claire.

**Application :**
- `cd riftbound/engine && ../../rust/target/release/sprt <graine0> "<A>" <B> defaut [processus] [max_paires]` (Rust depuis le 2026-11-24 ; anciennement `mesure/sprt.py`) : H0 50 %, H1 52 %, alpha = beta = 5 %,
  LLR normal (comme fishtest), lu toutes les 8 paires à partir de 40, plafond 1 600 paires -> « on ne sait pas ».
- « garde » -> second SPRT sur des graines **neuves** ; les deux doivent dire « garde » avant de changer le défaut.
- Durées (simulation, écart-type par paire 0,24, `mesure/test_sprt.py`, Python), à ≈ 870 parties/h avec le moteur Python sur ce PC (i7-14700HX, 24 processus ; plus rapide en Rust, durées à remesurer) :
  vrai 47 % -> ≈ 190 paires (≈ 26 min) ; 50 % -> ≈ 670 paires (≈ 1 h 30, p90 1 600 = 3 h 40) ; 52 % -> ≈ 650 (≈ 1 h 30) ;
  55 % -> ≈ 200 (≈ 28 min). Un réglage sans effet coûte donc environ 1 h 30, pas 20 min (première estimation, fausse).
- Vérifié de bout en bout le 2026-10-20 : `sh` contre `sh`, graines 3400000-3400039, rejet après 40 paires (toutes à 0,5), 283 s.
- Piège Windows (moteur Python, périmé) : `exp_search.py` (et les autres `exp_*.py`) ouvraient `results_*.json` sans `encoding` -> cp1252 ; le
  2026-10-20 une entrée y a été écrite en cp1252 (fichier illisible en UTF-8, réparé). Les binaires Rust écrivent en UTF-8 ; `sprt` aussi.
- Les chiffres mesurés avec le moteur Python ne se regroupent pas avec ceux du moteur Rust (version `-rust`, `compare` refuse) : un nouveau test avec `sprt` repart de zéro.

- **Le pourcentage affiché par un sprt « garde » est surestimé** (2026-12-06) : plans des légendes méta, 52,9 % ± 1,1 puis
  53,0 % ± 1,1 sur deux sprt gardés, mais 51,1 % ± 0,6 sur 1 600 paires à taille fixe (graines neuves). Le test s'arrête
  quand le score est haut. Pour **citer un gain**, refaire une mesure à taille fixe (`exp_search <paires>`), pas le
  pourcentage du sprt ; le sprt ne dit que « garde / rejette ».

Related: [[ia-tests-decks-varies]], [[retex-method]].
