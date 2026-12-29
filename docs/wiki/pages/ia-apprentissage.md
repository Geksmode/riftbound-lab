---
titre: Plan : IA par apprentissage (valeur puis politique)
resume: pourquoi et comment remplacer l'évaluation et la politique de simulation écrites à la main par des modèles appris, en gardant la recherche ; étapes, critères d'arrêt, coûts
maj: 2026-12-29
sources: docs/memoire/ia-niveaux.md, docs/memoire/ia-texel.md, rust/src/ai.rs, rust/src/outils/texel.rs
---
**Demande (2026-12-01)** : « prends du recul sur le système et l'IA : apprentissage, heuristiques, aller plus loin
que des règles ? » ; plan demandé avant tout code. **Statut : étape 0 faite (2026-12-01), critère non atteint ; étape 1 faite autrement le
2026-12-23 : [valeur apprise](../../memoire/ia-valeur.md), mesures dans [nuit du 23 décembre](nuit-2026-12-23.md).**
**Ce que le verdict de l'étape 0 avait de faux** : « l'évaluation ne semble pas être la limite principale ». Le critère (0,02 de log-loss) prédisait mal la force :
en IA légère, une valeur apprise gagne 57,7 % ± 1,6 contre `evaluate` (sa perte n'a pas été comparée à celle d'`evaluate`). Il manquait aussi des critères (runes prêtes, réponses payables, battlefields
prenables), des parties (8 000 au lieu de 92 000) et un moyen rapide de mesurer la force (le joueur glouton).

## Constat
- L'IA = recherche du tour entier dans des mondes tirés au hasard (main adverse cachée), feuilles notées par
  `evaluate` (somme pondérée de 17 critères) après des simulations jouées par `PolicyAgent` (règles à la main).
- Plus de calcul ne rapporte presque plus : niv10 contre niv9 52,5 % ± 2,9 (seul niv9 contre niv8 gardé, 55,6 %).
- Seul gain net de connaissance : Texel (poids appris, log-loss 0,604 → 0,548, gardé par deux tests à 53,5 %).
- Réglages copiés des humains (`open`, `react_utile`, `renfort`) : 1 à 3 h de test chacun, peu de gain.
- Écartés : apprendre de zéro contre soi-même (trop de parties ; **repris le 2026-12-29**, le moteur Rust suffit : [auto-jeu](autojeu.md)) ; imiter les replays humains (trop peu de tours).

## Principe
Garder la recherche et le moteur de règles ; remplacer une pièce écrite à la main à la fois par une pièce apprise ;
chaque pièce n'entre dans l'IA que si `sprt` la garde deux fois (règle 9). Le « style humain » de la table (`open`,
`renfort`...) reste une couche séparée, validée par la règle 10.

## Contraintes
- Moteur sans dépendance : calcul du réseau écrit à la main en Rust (`f64`, pas d'opération fusionnée), poids inclus
  dans le binaire (`include_bytes!`) pour la table WebAssembly ; même graine = même partie, natif et navigateur.
- Entraînement en Python + numpy 1.26 (déjà installé ; pas de torch) : ne joue pas de parties, reste hors moteur.
- **Ce PC a 6 fils** (pas 28) : un `sprt` occupe la machine des heures ; un seul gros calcul à la fois.
- Cartes jamais vues (nouvelles extensions) : le réseau lit aussi les attributs (coût, Might, type, mots-clés),
  pas seulement l'identité de la carte.
- Versions du moteur jamais mélangées dans un chiffre (`compare`).

## Étape 0 : diagnostic (≈ 1 à 2 h, avant tout réseau)
1. Données : `texel_gen <parties> <graines neuves> turn` (positions de début de tour + gagnant final).
2. Log-loss de l'évaluation actuelle par situation : début / milieu / fin, combat en vue, main de réactions.
3. Plafond : un petit réseau sur les **mêmes** 17 critères, puis sur des critères enrichis (cartes en jeu et en main),
   même contrôle par partie que Texel (20 % des parties, bootstrap par partie).
- **Critère** : gain de log-loss sur le contrôle d'au moins 0,02 avec un intervalle qui exclut 0 (Texel : 0,056 →
  +3,5 points). Sinon : on s'arrête et on le dit ; la limite serait la recherche, pas l'évaluation.

### Résultat de l'étape 0 (2026-12-01, moteur 8ff61b790f-rust avec changements non committés)
8 000 parties `texel_gen 8000 4200000 turn` (état complet écrit avec `RB_TEXEL_STATE=1`), 107 501 positions ; contrôle
= parties de graine ≡ 4 mod 5 (21 390 positions), écart par partie ± erreur type bootstrap ; script
`riftbound/engine/texel/diag_valeur.py` (≈ 30 s).

| Modèle (contrôle) | log-loss | écart à l'actuel |
|---|---|---|
| M0 évaluation actuelle recalibrée | 0,553 | 0 |
| M2 réseau sur les mêmes 17 critères | 0,545 | -0,008 ± 0,002 |
| M5 actuelle + légendes des deux joueurs | 0,509 | -0,047 ± 0,006 |
| M3 logistique, état complet (cartes en main et en jeu, légendes) | 0,501 | -0,056 ± 0,006 |

- Presque tout le gain vient de **quelles légendes s'affrontent** : constant dans une recherche, il ne change aucun
  choix de coup. Gain utile à la recherche (M3 - M5) : **-0,009 ± 0,003**, sous le seuil de 0,02.
- **Verdict : critère non atteint, étape 1 non lancée.** L'évaluation ne semble pas être la limite principale ; la
  piste suivante serait la recherche ou les simulations (`PolicyAgent`), à décider par l'utilisateur.
- Un réseau ne fait pas mieux qu'une logistique (M4 -0,053). Limites : une seule politique (`turn`), pas de « deep
  sets » ; les sacs de cartes révèlent aussi le deck (M6 sans légendes : -0,051), d'où la comparaison à M5.

**Voit tout** (`niv8@voit=1`, sans `determinize`) : 80 paires `exp_search 80 4300100` → 52,5 % ± 3,4, on ne sait pas ;
gain ≤ ≈ +9 points (2σ) : l'information cachée n'est pas un gros frein. **Sans simulation** (`niv8@h=0`, position notée
en fin de tour) : 58,1 % ± 3,4 (graines 4400100) puis 53,8 % ± 3,3 (neuves 4500100), 2,8 fois plus rapide : les
simulations n'apportent rien. **`sprt` (2026-12-02)** : non-infériorité gardée (136 paires, 4600000, 62,9 % ± 2,5) puis
**gain gardé** (H0 50/H1 52, 360 paires neuves 4700000, **54,4 % ± 1,5**) : sans simulation, niv8 est plus fort.

## Étape 1 : réseau de valeur (prévue ainsi, faite autrement le 2026-12-23)
- Prévu : « deep sets » de ≈ 20 000 paramètres, sur des parties de la politique puis de recherche ; réglage `ev=net`, temps par décision +30 % au plus.
- Fait : 86 critères écrits à la main, un poids par carte, une couche de 64, parties d'un joueur glouton ; réglage `val`. Recette : [ia-valeur](../../memoire/ia-valeur.md).
- **Critère** : `sprt` garde (+2 points) puis confirmation sur graines neuves ; ensuite seulement, proposé pour la table.

Table (2026-12-03) : niveaux 9 et 10 sans simulation, 1 à 8 inchangés. **Étape 2 (si 1 gardée)** : politique apprise (imiter niv9/10) pour simuler et trier les coups. Même critère.

**Étape 3 (si 1 et 2 rapportent)** : rejouer, réentraîner, retester ; chaque tour = une version, jamais regroupée.

