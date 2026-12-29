#!/usr/bin/env bash
# Entraîne l'IA de niveau 9 sur cette machine (Mac ou Linux), en partant de la version livrée. Voir docs/wiki/pages/autojeu.md.
#   scripts/entrainer.sh [heures]   (8 par défaut) ; relancer la même commande reprend où il en était ; Ctrl-C arrête sans rien perdre
#   scripts/entrainer.sh juge       compare la dernière version au niveau 9 de la table, sur des graines neuves
# Fichiers : ~/riftbound-autojeu (autre dossier : RB_AUTOJEU). Cœurs utilisés : tous sauf un (autre nombre : RB_JOBS).
set -euo pipefail
cd "$(dirname "$0")/.."
D="${RB_AUTOJEU:-$HOME/riftbound-autojeu}"; mkdir -p "$D"
N=$(sysctl -n hw.ncpu 2>/dev/null || nproc); J="${RB_JOBS:-$((N > 1 ? N - 1 : 1))}"
command -v cargo >/dev/null || { echo "Il manque Rust : https://rustup.rs (une commande à coller), puis rouvre le terminal."; exit 1; }
echo "Compilation pour ce processeur (1 à 3 min la première fois)…"
(cd rust && RUSTFLAGS="-C target-cpu=native" CARGO_TARGET_DIR=target/natif cargo build --release --quiet --bin autojeu)
B="$PWD/rust/target/natif/release/autojeu"
EVEIL=(); command -v caffeinate >/dev/null && EVEIL=(caffeinate -i)   # pas de veille pendant le calcul, capot ouvert et secteur branché
if [ "${1:-}" = juge ]; then
  IT=$(cat "$D/iteration.txt"); cp "$D/dernier.bin" "$D/juge-$IT.bin"
  G=$((710000000 + IT * 1000))   # graines neuves à chaque version jugée
  echo "Version locale $IT, réseaux seuls puis avec simulations :"
  ${EVEIL[@]+"${EVEIL[@]}"} "$B" duel 400 "$G" "$D/juge-$IT.bin" riftbound/engine/autojeu/v1200.bin defaut "$J"
  ${EVEIL[@]+"${EVEIL[@]}"} "$B" duel 200 "$((G + 500))" "$D/juge-$IT.bin@m=32" niv9 defaut "$J"
  exit 0
fi
H="${1:-8}"
case "$H" in ''|*[!0-9]*) echo "Donne un nombre d'heures entier (ex. : scripts/entrainer.sh 8), ou « juge »."; exit 2 ;; esac
mkdir "$D/verrou" 2>/dev/null || { echo "Un entraînement utilise déjà $D. Sinon (arrêt brutal), efface le dossier $D/verrou."; exit 1; }
trap 'rmdir "$D/verrou" 2>/dev/null || true' EXIT
echo "Entraînement : $H h, $J cœurs, dossier $D. Garde le capot ouvert et le secteur branché. Une ligne par itération ; toutes les 200, un score contre le glouton."
${EVEIL[@]+"${EVEIL[@]}"} "$B" apprend "$D" "$((H * 60))" 202 depart=riftbound/engine/autojeu/v1200.bin \
  parties=2048 paquet=2048 pas=0.0005 entropie=0.007 garde=100 mesure=200 procs="$J" | tee -a "$D/journal.txt"
