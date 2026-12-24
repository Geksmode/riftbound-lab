#!/bin/zsh
# rec.sh <i0> <i1> : parties niveau 8 de g2
S=SCRATCH/ag/empower
[ -e DEPOT/STOP.flag -o -e ~/.claude/STOP.flag ] && { echo STOP; exit 3 }
while pgrep -x sonde_ls >/dev/null; do sleep 1; done
cd $S/lab; S0=375000000 rust/target/release/sonde_ls script $S/../../nuit/b1.json $S/out/g2 $1 $2 2 "niv8@plan=leg1,h_sortie=1"; ls $S/out/g2/*.tours | wc -l
