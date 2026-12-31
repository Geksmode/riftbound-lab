#!/usr/bin/env bash
# Entraîne l'IA apprise sur cette machine (Mac ou Linux). Voir docs/wiki/pages/autojeu.md et apprendre-simulations.md.
#   scripts/entrainer.sh [heures]                auto-jeu simple depuis le niveau 9 (8 heures par défaut)
#   scripts/entrainer.sh nuit [heures]           continue l'auto-jeu depuis la version 10726, petit apprentissage
#   scripts/entrainer.sh nuit juge               compare la dernière version à la 10726, puis au niveau 10 (nouvelles simulations)
#   scripts/entrainer.sh varie [heures]          depuis la 16961 (niveau 11), contre un groupe d'adversaires (elle-même, niveau 10, versions passées, glouton)
#   scripts/entrainer.sh varie juge              compare la dernière version au réseau du niveau 10, puis au niveau 10, le niveau 11 servant de repère
#   scripts/entrainer.sh simulations [heures]    apprend de ses propres simulations, depuis la version 10726
#   scripts/entrainer.sh juge                    compare la dernière version au niveau 9 de la table, sur des graines neuves
#   scripts/entrainer.sh simulations juge        compare la dernière version à la 10726, puis au niveau 10 (avec simulations)
# Relancer la même commande reprend où elle en était ; Ctrl-C arrête sans rien perdre.
# Fichiers : ~/riftbound-autojeu, ~/riftbound-nuit, ~/riftbound-varie et ~/riftbound-simulations (autre dossier : RB_AUTOJEU). Cœurs utilisés : tous sauf un (RB_JOBS).
set -euo pipefail
cd "$(dirname "$0")/.."
P=riftbound/engine/autojeu; SIMU=0; NUIT=0; VARIE=0; PAIRES=400; SIMS=200; GRAINE=202; JOUE=m=32
[ "${1:-}" = simulations ] && { SIMU=1; shift; }
[ "${1:-}" = nuit ] && { NUIT=1; shift; }
[ "${1:-}" = varie ] && { VARIE=1; shift; }
if [ $SIMU = 1 ]; then
  D="${RB_AUTOJEU:-$HOME/riftbound-simulations}"; DEPART=$P/v10726.bin; NIVEAU=niv10; BASE=740000000
  REGLAGES=(parties=1024 paquet=2048 pas=0.0003 entropie=0.007 garde=20 mesure=100 etude=0.15 simu=m:8 chaleur=0.15)
elif [ $VARIE = 1 ]; then   # docs/wiki/pages/groupe-adversaires.md
  D="${RB_AUTOJEU:-$HOME/riftbound-varie}"; DEPART=$P/v16961.bin; NIVEAU=niv10; BASE=780000000; GRAINE=204; PAIRES=4000; SIMS=800
  JOUE=m=32,k=8,s=0.005,t=4,a=0.005,moy=1
  REGLAGES=(parties=2048 paquet=2048 pas=0.0002 entropie=0.007 garde=100 mesure=200 anciens=0.1
    "groupe=$P/v5282.bin:0.2,$P/v1200.bin:0.05,$P/v10726.bin:0.05,glouton:0.1")
elif [ $NUIT = 1 ]; then
  D="${RB_AUTOJEU:-$HOME/riftbound-nuit}"; DEPART=$P/v10726.bin; NIVEAU=niv10; BASE=760000000; GRAINE=203
  JOUE=m=32,k=8,s=0.005,t=4,a=0.005,moy=1   # docs/wiki/pages/reglage-simulations.md
  REGLAGES=(parties=2048 paquet=2048 pas=0.0002 entropie=0.007 garde=100 mesure=200)
else
  D="${RB_AUTOJEU:-$HOME/riftbound-autojeu}"; DEPART=$P/v1200.bin; NIVEAU=niv9; BASE=710000000
  REGLAGES=(parties=2048 paquet=2048 pas=0.0005 entropie=0.007 garde=100 mesure=200)
fi
H="${1:-8}"
[ "$H" = juge ] || case "$H" in ''|*[!0-9]*) echo "Donne un nombre d'heures entier (ex. : scripts/entrainer.sh simulations 8), ou « juge »."; exit 2 ;; esac
mkdir -p "$D"
N=$(sysctl -n hw.ncpu 2>/dev/null || nproc); J="${RB_JOBS:-$((N > 1 ? N - 1 : 1))}"
command -v cargo >/dev/null || { echo "Il manque Rust : https://rustup.rs (une commande à coller), puis rouvre le terminal."; exit 1; }
echo "Compilation pour ce processeur (1 à 3 min la première fois)…"
(cd rust && RUSTFLAGS="-C target-cpu=native" CARGO_TARGET_DIR=target/natif cargo build --release --quiet --bin autojeu)
B="$PWD/rust/target/natif/release/autojeu"
EVEIL=(); command -v caffeinate >/dev/null && EVEIL=(caffeinate -i)   # pas de veille pendant le calcul, capot ouvert et secteur branché
if [ "$H" = juge ]; then
  IT=$(cat "$D/iteration.txt"); cp "$D/dernier.bin" "$D/juge-$IT.bin"
  G=$((BASE + IT * (PAIRES + SIMS + 400)))   # graines neuves à chaque version jugée
  CONTRE=$DEPART; [ $VARIE = 0 ] || CONTRE=$P/v5282.bin   # le réseau du niveau 10
  echo "Version locale $IT, réseaux seuls puis avec simulations :"
  ${EVEIL[@]+"${EVEIL[@]}"} "$B" duel $PAIRES "$G" "$D/juge-$IT.bin" "$CONTRE" defaut "$J"
  ${EVEIL[@]+"${EVEIL[@]}"} "$B" duel $SIMS "$((G + PAIRES + 100))" "$D/juge-$IT.bin@$JOUE" "$NIVEAU" defaut "$J"
  if [ $VARIE = 1 ]; then echo "Repère, mêmes parties : le niveau 11 actuel"; ${EVEIL[@]+"${EVEIL[@]}"} "$B" duel $SIMS "$((G + PAIRES + 100))" niv11 "$NIVEAU" defaut "$J"; fi
  exit 0
fi
mkdir "$D/verrou" 2>/dev/null || { echo "Un entraînement utilise déjà $D. Sinon (arrêt brutal), efface le dossier $D/verrou."; exit 1; }
trap 'rmdir "$D/verrou" 2>/dev/null || true' EXIT
[ $SIMU = 0 ] || echo "Attention : aucun gain démontré avec ce réglage (docs/wiki/pages/apprendre-simulations.md)."
echo "Entraînement : $H h, $J cœurs, dossier $D. Garde le capot ouvert et le secteur branché. Une ligne par itération ; de temps en temps, un score contre le glouton."
${EVEIL[@]+"${EVEIL[@]}"} "$B" apprend "$D" "$((H * 60))" "$GRAINE" depart="$DEPART" "${REGLAGES[@]}" procs="$J" | tee -a "$D/journal.txt"
