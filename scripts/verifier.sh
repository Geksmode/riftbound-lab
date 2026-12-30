#!/usr/bin/env bash
# Porte d'intégration : rien n'entre dans une branche de travail ni dans main sans passer par là.
#
#   scripts/verifier.sh            tout : wiki, moteur, table (+ robot navigateur si Playwright et Chromium sont là)
#   scripts/verifier.sh moteur     wiki + tests + empreinte du jeu de l'IA + fuzz de chaque paquet + parties aléatoires
#   scripts/verifier.sh table      construction de la table (+ robots navigateur : téléphone, Hidden, match, duel)
#   scripts/verifier.sh cible      avant un push de BRANCHE : wiki, puis seulement ce que touchent les fichiers modifiés depuis
#                                  origin/main (cartes, règles, IA : moteur seul ; page : table et robots choisis par scripts/robots_cibles.mjs). La CI joue tout.
#
# Variables : RB_FUZZ (parties par paquet, défaut 200), RB_RAND (parties t_rand, défaut 30),
#             RB_NAV=0 pour sauter les robots navigateur, RB_MATCH=0 pour sauter le robot du match BO3 (~6 min),
#             RB_DUEL=0 pour sauter le robot du duel entre amis (serveur PeerJS local : paquet npm peer@1.0.2),
#             RB_EN=0 pour sauter le robot de la version anglaise (~10 min),
#             RB_PORT (défaut 8771 ; +300 par place, voir RB_PORTES), RB_JOBS (processus en parallèle pour tests, fuzz et t_rand : défaut, un par cœur),
#             RB_ROBOTS (robots navigateur lancés en même temps : défaut, un par cœur, partagés entre les portes en cours ;
#             1 = en série comme avant),
#             RB_PREBUILT=1 : la table est déjà dans riftbound/train/build/ (job amont de la CI), ne pas la recompiler,
#             RB_BASE (mode cible : comparer à autre chose qu'origin/main ; pour essayer, ne débloque pas le push),
#             RB_PORTES (portes en même temps sur ce PC, une par worktree : défaut, une pour 4 cœurs, au moins 1),
#             RB_FILE=0 : ne pas attendre une place libre (défaut : attente ≤ 1 h),
#             RB_PART=k/4 : seulement la k-ième des 4 parties des robots navigateur (CI : une machine par partie,
#             répartition dans partie() ci-dessous ; un robot qui n'y figure pas tourne dans la partie 1).
# Code de sortie 0 seulement si tout passe ; un résumé est imprimé à la fin.
set -uo pipefail
export PYTHONUTF8=1   # Windows lit en cp1252 par défaut : wiki_lint et test_duel plantent sur les accents
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
E="$ROOT/riftbound/engine"; TR="$ROOT/riftbound/train"
QUOI="${1:-tout}"; FUZZ="${RB_FUZZ:-200}"; RAND="${RB_RAND:-30}"; PORT="${RB_PORT:-8771}"
case "$QUOI" in moteur|table|tout|cible) ;; *) sed -n '2,8p' "${BASH_SOURCE[0]}"; exit 2 ;; esac
LOG="$(mktemp -d)"; RES=(); ECHEC=0; JOBS="${RB_JOBS:-$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 2)}"

# Windows (Git Bash), 2026-11-29. Rien de ceci ne s'applique sous Linux (CI, sessions cloud).
PEERHOST=127.0.0.1
case "$(uname -s 2>/dev/null)" in MINGW*|MSYS*|CYGWIN*)
  # `python3` est souvent le raccourci vide du Microsoft Store : on le remplace par `python` pour cette porte
  # (wiki_lint, build.sh, serveur des robots).
  if ! python3 -c "" >/dev/null 2>&1 && python -c "" >/dev/null 2>&1; then
    mkdir -p "$LOG/bin"; printf '#!/usr/bin/env bash\nexec python "$@"\n' > "$LOG/bin/python3"; chmod +x "$LOG/bin/python3"
    export PATH="$LOG/bin:$PATH"
  fi
  # cargo installé par rustup mais absent du PATH de ce terminal
  command -v cargo >/dev/null 2>&1 || { [ -x "$HOME/.cargo/bin/cargo.exe" ] && export PATH="$HOME/.cargo/bin:$PATH"; }
  # chaîne GNU de rustup : son propre éditeur de liens, sinon un vieux gcc du PATH est pris et l'édition de liens échoue
  SC="$HOME/.rustup/toolchains/stable-x86_64-pc-windows-gnu/lib/rustlib/x86_64-pc-windows-gnu/bin/self-contained/x86_64-w64-mingw32-gcc.exe"
  if [ -z "${CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER:-}" ] && [ -f "$SC" ]; then
    export CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER="$(cygpath -w "$SC")"
  fi
  # Git Bash réécrit un argument qui commence par « / » en chemin Windows : `--path /myapp` du serveur PeerJS
  # devenait C:/Program Files/Git/myapp (poignée de main WebSocket refusée, code 400)
  export MSYS2_ARG_CONV_EXCL="/myapp"
  PEERHOST="::"   # `localhost` est d'abord essayé en IPv6 ; « :: » écoute en IPv6 et en IPv4
  ;;
esac

# macOS n'a pas `timeout` : même effet (robot arrêté après le délai, code non nul)
command -v timeout >/dev/null 2>&1 || timeout() { perl -e 'alarm shift; exec @ARGV or exit 127' "$@"; }

# Plusieurs portes à la fois sur ce PC (RB_PORTES places, verrous dans le dossier git commun), mais une seule par worktree :
# elles partageraient build/ et rust/target. Chaque place a sa plage de ports : sous Windows deux serveurs acceptent le même
# port, et les robots d'une porte lisaient la table de l'autre. Les cœurs sont partagés : voir nrob().
PORTES="${RB_PORTES:-$((JOBS / 4))}"; [ "$PORTES" -ge 1 ] 2>/dev/null || PORTES=1
GITC="$(cd "$ROOT" && cd "$(git rev-parse --git-common-dir 2>/dev/null)" 2>/dev/null && pwd)"
PLACE=1; VERROUS=()
libere() { local v; for v in ${VERROUS[@]+"${VERROUS[@]}"}; do [ "$(cat "$v/pid" 2>/dev/null)" = "$$" ] && rm -rf "$v"; done; }
prend() {   # prend <verrou> : un essai, sans attendre ; reprend le verrou d'une porte tuée
  local v="$1" p
  if ! mkdir "$v" 2>/dev/null; then
    p="$(cat "$v/pid" 2>/dev/null)"
    # verrou sans PID : son propriétaire vient de le créer, ou il est mort juste après (1 min de grâce)
    if [ -n "$p" ]; then kill -0 "$p" 2>/dev/null && return 1
    else [ -n "$(find "$v" -maxdepth 0 -mmin -1 2>/dev/null)" ] && return 1; fi
    mv "$v" "$v.$$" 2>/dev/null || return 1
    if [ "$(cat "$v.$$/pid" 2>/dev/null)" = "$p" ]; then rm -rf "$v.$$"; else mv "$v.$$" "$v"; return 1; fi
    mkdir "$v" 2>/dev/null || return 1
  fi
  echo $$ > "$v/pid"; echo "$ROOT" > "$v/dossier"; VERROUS+=("$v")
}
file_attente() {
  local ici k v pourquoi dit=0 t0=$SECONDS
  [ -n "$GITC" ] && ici="$(cd "$ROOT" && git rev-parse --absolute-git-dir)/porte.dossier" || return 0
  trap libere EXIT; trap 'exit 130' INT TERM
  while :; do
    if [ ${#VERROUS[@]} = 0 ] && ! prend "$ici"; then pourquoi="Une porte tourne déjà dans ce dossier"
    else
      for ((k = 1; k <= PORTES; k++)); do   # place 1 = l'ancien nom du verrou : les branches d'avant attendent encore dessus
        v="$GITC/porte.verrou"; [ $k = 1 ] || v="$v-$k"
        prend "$v" && { PLACE=$k; break 2; }
      done
      pourquoi="$PORTES porte(s) en cours sur ce PC ($(cat "$GITC"/porte.verrou*/dossier 2>/dev/null | tr '\n' ' '))"
    fi
    [ $dit = 0 ] && { echo "$pourquoi : j'attends mon tour." >&2; dit=1; }
    [ $((SECONDS - t0)) -ge 3600 ] && { echo "Toujours occupé après 1 h : porte NON lancée. $pourquoi." >&2; exit 3; }
    sleep 2
  done
  PORT=$((PORT + 300 * (PLACE - 1)))
  [ $dit = 1 ] && echo "À mon tour, après $((SECONDS - t0)) s d'attente." >&2
  return 0
}
nrob() {   # robots à la fois pour cette porte : les cœurs partagés entre les portes en cours (relu à chaque départ de robot)
  local v p n=0
  [ -n "${RB_ROBOTS:-}" ] && { echo "$RB_ROBOTS"; return; }
  for v in "$GITC"/porte.verrou "$GITC"/porte.verrou-*; do
    p="$(cat "$v/pid" 2>/dev/null)"; [ -n "$p" ] && kill -0 "$p" 2>/dev/null && n=$((n + 1))
  done
  [ $n -gt 1 ] || n=1
  n=$((JOBS / n)); [ $n -ge 1 ] || n=1; echo $n
}
[ "${RB_FILE:-1}" = 0 ] || file_attente

# Répartition des robots navigateur en 4 parties de durée voisine, par plus longue durée d'abord (LPT). Secondes
# mesurées le 2026-12-18 (4 robots à la fois, moyenne de deux passes de la porte `tout` ; machine partagée très chargée,
# donc durées gonflées mais proportions utilisables ; duel non mesuré ici : ~90 s comptées, CI seulement) :
#   1 ≈ 696 s : entrain, deploy, duel, mobile, qol, base, cout, son, hidden, showoff, preuve (+ puzzles et accueil, non mesurés)
#   2 ≈ 694 s : anglais, nashor, match, drapeau, deckimg, riftduels, charm, predict, vs, mulligan, cibles
#   3 ≈ 695 s : reactif, neeko, tuto, liens, charge, bac, stats, fizz, banish, flow, dash
#   4 ≈ 694 s : atlas2, replay, fleches, espace, regard, multi, unclic, resonating, repeat, gold, revele
partie() {   # partie <robot> : 1 à 4 (un `case` et non `declare -A` : macOS livre bash 3.2)
  case "$1" in
    verif_anglais|verif_charm|verif_cibles|verif_deckimg|verif_drapeau|verif_match|verif_mulligan|verif_nashor|verif_predict|verif_riftduels|verif_effets|verif_vs|verif_partie) echo 2 ;;
    verif_bac|verif_banish|verif_charge|verif_dash|verif_fizz|verif_flow|verif_liens|verif_neeko|verif_reactif|verif_stats|verif_tuto|verif_reprise|verif_donnees|verif_scenes|verif_sehuy|verif_reseaux|verif_comptes) echo 3 ;;
    verif_atlas2|verif_espace|verif_fleches|verif_gold|verif_multi|verif_regard|verif_repeat|verif_replay|verif_resonating|verif_revele|verif_unclic|verif_bugs_table|verif_utiliser|verif_bugs_etat|verif_variantes|verif_telephone|verif_analyse|verif_hd|verif_arts) echo 4 ;;
    *) echo 1 ;;   # base, cout, deploy, duel, entrain, hidden, mobile, preuve, qol, showoff, son, puzzles, tournoi, rondes, accueil, et tout robot absent de cette liste
  esac
}
PART="${RB_PART:-}"
if [ -n "$PART" ] && ! [[ "$PART" =~ ^[1-4]/4$ ]]; then echo "RB_PART doit valoir 1/4, 2/4, 3/4 ou 4/4" >&2; exit 2; fi
mine() { [ -z "$PART" ] || [ "$(partie "$1")" = "${PART%/*}" ]; }   # ce robot tourne-t-il dans cette partie ?

lance() {   # lance <nom> <commande...> : démarre en arrière-plan, sortie dans $LOG/<nom>.txt, « code durée » dans $LOG/<nom>.rc
  local nom="$1"; shift
  ( t0=$SECONDS; "$@" > "$LOG/$nom.txt" 2>&1; echo "$? $((SECONDS - t0))" > "$LOG/$nom.rc" ) &
}
fin() {      # fin <nom> : note OK / ÉCHEC d'une étape lancée par lance() (appeler après wait)
  local nom="$1" rc=99 d=0
  [ -f "$LOG/$nom.rc" ] && read -r rc d < "$LOG/$nom.rc"
  if [ "$rc" = 0 ]; then RES+=("OK     $nom ($d s) : $(tail -1 "$LOG/$nom.txt")")
  else RES+=("ÉCHEC  $nom ($d s) : voir $LOG/$nom.txt"); ECHEC=1
    grep -E "ÉCHEC|FAIL|Traceback|Error" "$LOG/$nom.txt" | head -30 >&2   # les contrôles ratés, même loin de la fin
    tail -15 "$LOG/$nom.txt" >&2; fi
}
etape() {   # etape <nom> <commande...> : lance, garde la sortie, note OK / ÉCHEC
  lance "$@"; wait; fin "$1"
}
parallele() {   # parallele <étape...> : étapes du même nom que leur fonction, lancées ensemble ; bilan dans l'ordre donné
  local n; for n in "$@"; do lance "$n" "$n"; done
  wait
  for n in "$@"; do fin "$n"; done
}

wiki()   { python3 "$ROOT/scripts/wiki_lint.py"; }
comptes() {   # serveur de comptes (serveur/) : 6 s
  node -e 'require("node:sqlite")' >/dev/null 2>&1 || { echo "sauté (il faut Node 22.13 ou plus)"; [ -z "${CI:-}" ]; return; }
  node --disable-warning=ExperimentalWarning --test --test-reporter=tap "$ROOT/serveur/comptes.test.mjs" > "$LOG/comptes_tap.txt" 2>&1; local rc=$?
  grep -E "^not ok|error:" "$LOG/comptes_tap.txt"; echo "comptes : $(grep -c '^ok' "$LOG/comptes_tap.txt") tests passés, $(grep -c '^not ok' "$LOG/comptes_tap.txt") échec(s)"; return $rc
}
RS="$ROOT/rust"; BIN="$RS/target/release"
# Moteur Rust (bascule du 2026-11-24 : plus de moteur Python). Les tests comprennent la non-régression contre le
# moteur Python de référence (rust/tests/golden.rs : 312 parties aux journaux figés ; 164 refigées depuis avec le moteur Rust, après des corrections de règles).
tests()  { cd "$RS" || return 1
           # WebAssembly : même RB_ENGINE que build.sh, sinon cargo le recompile une seconde fois à l'étape table (≈ 70 s)
           # nice (calculs du moteur) : ils cèdent les cœurs aux robots des autres portes, dont certains mesurent la réactivité
           nice cargo build --release -q && RB_ENGINE="$(bash "$TR/engine_id.sh")" nice cargo build --release -q --lib --target wasm32-unknown-unknown || return 1
           RB_GOLDEN_IA=1 nice cargo test --release -q > "$LOG/cargo.txt" 2>&1; local rc=$?
           grep -E "FAILED|panicked" "$LOG/cargo.txt" | head -20
           local ok ko; ok=$(grep -E "^test result" "$LOG/cargo.txt" | awk '{s+=$4} END {print s+0}')
           ko=$(grep -E "^test result" "$LOG/cargo.txt" | awk '{s+=$6} END {print s+0}')
           echo "cargo test : $ok tests passés, $ko échec(s) (dont 312 parties de référence identiques)"
           [ "$rc" = 0 ] && [ "$ko" = 0 ]; }
empreinte() { cd "$E" && nice "$BIN/empreinte"; }   # décisions de l'IA à graines fixes = empreinte.json (--maj si le jeu change exprès)
MODULES="battlefields body calm chaos fury legends mind order radiance"   # rust/src/cardsets (ordre de register_all)
fuzz()   {   # un processus par paquet, JOBS à la fois ; bilan dans l'ordre des paquets
  cd "$E" || return 1
  local out bad=0
  printf '%s\n' cards $MODULES | nice xargs -P "$JOBS" -I{} sh -c \
    'if [ "$1" = cards ]; then "$4/fuzz_cards" "$2"; else "$4/fuzz_cards" "$2" --module "$1"; fi > "$3/fuzz_$1.txt" 2>&1' _ {} "$FUZZ" "$LOG" "$BIN"
  for m in cards $MODULES; do
    out=$(grep -E "^[0-9]+ games, [0-9]+ exceptions" "$LOG/fuzz_$m.txt" | tail -1)
    echo "$m : ${out:-pas de bilan}"
    case "$out" in *" 0 exceptions"*) ;; *) bad=1; tail -20 "$LOG/fuzz_$m.txt";; esac
  done
  echo "fuzz : $FUZZ parties par paquet, $( [ $bad = 0 ] && echo '0 exception partout' || echo 'EXCEPTIONS' )"
  return $bad
}
hasard() {
  cd "$E" || return 1
  local out; out=$(RB_JOBS="$JOBS" nice "$BIN/t_rand" "$RAND" 2>&1); local rc=$?
  out=$(grep -E "^[0-9]+ parties" <<<"$out" | head -1); echo "${out:-pas de bilan}"
  [ $rc = 0 ] && grep -q "erreurs 0" <<<"$out"
}
table()  {
  cd "$TR" || return 1
  # RB_PREBUILT=1 (CI) : la table a été construite par un job amont et déposée dans build/ : rien à compiler ici
  if [ "${RB_PREBUILT:-0}" = 1 ]; then
    [ -f build/train.html ] && [ -f build/riftbound.wasm ] || { echo "RB_PREBUILT=1 mais build/ est absent ou incomplet"; return 1; }
    echo "OK : build/ déjà construit (RB_PREBUILT=1), $(( $(wc -c < build/riftbound.wasm) / 1024 )) Ko de WebAssembly"
    return 0
  fi
  [ -f vendor-cache/peerjs/package/dist/peerjs.min.js ] || bash fetch_vendor.sh >/dev/null || return 1
  nice bash build.sh | tail -1
}
# Robots navigateur : tous lancés par robots(), nrob() à la fois (RB_ROBOTS, défaut : un par cœur), sur un seul serveur
# de pages. Chaque robot ouvre son propre Chromium et ne partage rien avec les autres. Les plus longs partent d'abord.
# Format : groupe:robot:délai(s). Le groupe est l'étape du résumé (navigateur, cache, match, anglais, duel).
ROBOTS="anglais:verif_anglais:2400 cache:verif_replay:1200 cache:verif_fleches:900 match:verif_match:1500 duel:verif_duel:1800
  cache:verif_deploy:1500 cache:verif_nashor:1500 cache:verif_tuto:900 cache:verif_reactif:1500 navigateur:verif_mobile:900
  cache:verif_espace:600 cache:verif_charge:600 cache:verif_base:900 cache:verif_son:600 cache:verif_banish:900
  cache:verif_dash:600 cache:verif_hidden:900 cache:verif_cout:900 cache:verif_predict:600 cache:verif_flow:600
  cache:verif_mulligan:600 cache:verif_vs:600 cache:verif_revele:600 cache:verif_cibles:600 cache:verif_charm:600 cache:verif_resonating:600 cache:verif_drapeau:900
  cache:verif_showoff:600 cache:verif_fizz:600 cache:verif_repeat:900 cache:verif_gold:600 cache:verif_regard:900
  cache:verif_multi:600 cache:verif_deckimg:600 cache:verif_stats:600 cache:verif_qol:900 cache:verif_entrain:900 cache:verif_atlas2:1500 cache:verif_neeko:1200 cache:verif_riftduels:900 cache:verif_effets:900 cache:verif_scenes:900 cache:verif_sehuy:900 cache:verif_hd:900 cache:verif_arts:600
  cache:verif_accueil:600 cache:verif_client:600 cache:verif_incline:600 cache:verif_unclic:900 cache:verif_utiliser:600 cache:verif_bugs_etat:900 cache:verif_bugs_table:900 cache:verif_variantes:600 cache:verif_liens:1500 cache:verif_preuve:600 cache:verif_bac:1200 cache:verif_puzzles:1200 cache:verif_sideboard_ia:600
  cache:verif_partie:900 cache:verif_telephone:900 cache:verif_reprise:900 cache:verif_analyse:900 cache:verif_donnees:900 cache:verif_tournoi:900 cache:verif_rondes:900 cache:verif_parties:900 cache:verif_revue:900 cache:verif_reseaux:600 cache:verif_comptes:600"
SEULS=""   # SEULS : robots retenus en mode cible
havepw() { [ -f /opt/node22/lib/node_modules/playwright/index.mjs ] || (cd "$TR" && node -e "require.resolve('playwright')" >/dev/null 2>&1); }
peerjs() { [ -x "$TR/node_modules/.bin/peerjs" ] && echo "$TR/node_modules/.bin/peerjs"; }
saute() {   # saute <groupe> <robot> : pourquoi ce robot ne tourne pas ici (rien = il tourne)
  [ "${RB_NAV:-1}" = 0 ] && { echo "sauté (RB_NAV=0)"; return; }
  [ "$1" = match ] && [ "${RB_MATCH:-1}" = 0 ] && { echo "sauté (RB_MATCH=0)"; return; }
  [ "$1" = anglais ] && [ "${RB_EN:-1}" = 0 ] && { echo "sauté (RB_EN=0)"; return; }
  [ "$1" = duel ] && [ "${RB_DUEL:-1}" = 0 ] && { echo "sauté (RB_DUEL=0)"; return; }
  [ "$QUOI" = cible ] && [[ " $SEULS " != *" $2 "* ]] && { echo "pas lié aux fichiers modifiés (joué par la CI)"; return; }
  mine "$2" || { echo "dans une autre partie ($PART)"; return; }
  havepw || { echo "sauté (Playwright absent)"; return; }
  [ "$1" = duel ] && ! peerjs >/dev/null && { echo "sauté (serveur PeerJS absent : npm install peer@1.0.2 dans riftbound/train)"; return; }
  return 0
}
un_robot() {   # un_robot <groupe> <robot> <délai> : sortie, code et durée dans $LOG/rob/
  local g="$1" r="$2" t="$3" t0=$SECONDS rc
  case "$g" in
    match) (cd "$TR" && timeout "$t" node "$r.mjs" "$LOG/match" "$PORT") ;;
    duel)  (cd "$TR" && timeout "$t" node "$r.mjs" "$LOG/duel" "$PORT" "$((PORT + 3))") ;;
    *)     (cd "$TR" && timeout "$t" node "$r.mjs" "$LOG" "$PORT") ;;
  esac > "$LOG/rob/$r.txt" 2>&1; rc=$?
  echo "$rc $((SECONDS - t0))" > "$LOG/rob/$r.rc"
}
robots() {   # lance tous les robots qui tournent ici, nrob() à la fois ; le bilan par étape est fait par bilan()
  mkdir -p "$LOG/rob"
  local x g r t afaire=() psrv="" srv
  for x in $ROBOTS; do IFS=: read -r g r t <<<"$x"; [ -z "$(saute "$g" "$r")" ] && afaire+=("$x"); done
  [ ${#afaire[@]} = 0 ] && { echo "aucun robot navigateur à lancer ici"; return 0; }
  # port déjà pris (serveur oublié) : le suivant, sinon les robots liraient la table d'un autre dossier
  local p0="$PORT"
  while (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; do PORT=$((PORT + 10)); [ $PORT -gt $((p0 + 200)) ] && return 1; done
  [ "$PORT" = "$p0" ] || echo "port $p0 occupé : $PORT utilisé"
  # serveur_statique.py et non `python3 -m http.server` : file d'attente de 5 connexions, refus sous Windows
  (exec python3 "$ROOT/scripts/serveur_statique.py" "$PORT" "$TR/build" >/dev/null 2>&1) & srv=$!
  if printf '%s\n' "${afaire[@]}" | grep -q "^duel:"; then
    "$(peerjs)" --port "$((PORT + 3))" --host "$PEERHOST" --path /myapp >/dev/null 2>&1 & psrv=$!
  fi
  sleep 2
  # sw.js porte l'empreinte de toute la table construite : c'est bien celle de ce dossier qui est servie
  if ! curl -s --noproxy '*' --retry 5 --retry-connrefused "http://localhost:$PORT/sw.js" | cmp -s - "$TR/build/sw.js"; then
    echo "ÉCHEC : le port $PORT ne sert pas la table de ce dossier"; kill $srv $psrv 2>/dev/null; return 1; fi
  for x in "${afaire[@]}"; do   # nrob() robots à la fois : dès qu'un finit, le suivant part
    while [ "$(jobs -rp | grep -cvxE "$srv|${psrv:-x}")" -ge "$(nrob)" ]; do wait -n 2>/dev/null || sleep 1; done
    IFS=: read -r g r t <<<"$x"; un_robot "$g" "$r" "$t" &
  done
  while [ "$(jobs -rp | grep -cvxE "$srv|${psrv:-x}")" -gt 0 ]; do wait -n 2>/dev/null || sleep 1; done
  kill $srv $psrv 2>/dev/null
  for x in "${afaire[@]}"; do IFS=: read -r g r t <<<"$x"; read -r rc t < "$LOG/rob/$r.rc"; printf '%4s s  %s%s\n' "$t" "$r" "$([ "$rc" = 0 ] || echo "  (code $rc)")"; done | sort -rn
  echo "${#afaire[@]} robots, $(nrob) à la fois à la fin"
}
bilan() {   # bilan <groupe> <libellé> : résultat d'une étape d'après les sorties de robots() (mêmes contrôles qu'en série)
  local groupe="$1" lib="$2" x g r t rc d n=0 s=0 ko=0 ok=0 pourquoi="" f="$LOG/$1.txt"
  : > "$f"
  for x in $ROBOTS; do IFS=: read -r g r t <<<"$x"; [ "$g" = "$groupe" ] || continue
    pourquoi=$(saute "$g" "$r"); [ -n "$pourquoi" ] && continue
    n=$((n + 1))
    if [ -f "$LOG/rob/$r.rc" ]; then read -r rc d < "$LOG/rob/$r.rc"; else rc=99; d=0; echo "$r : pas lancé" >> "$f"; fi
    s=$((s + d)); cat "$LOG/rob/$r.txt" >> "$f" 2>/dev/null
    ok=$((ok + $(cat "$LOG/rob/$r.txt" 2>/dev/null | grep -c '^OK')))
    if [ "$rc" != 0 ] || grep -q "ÉCHEC" "$LOG/rob/$r.txt" 2>/dev/null; then ko=1; echo "$r : ÉCHEC (code $rc)" >> "$f"; fi
  done
  if [ $n = 0 ]; then RES+=("OK     $groupe (0 s) : $lib ${pourquoi:-sauté}"); return; fi
  if [ $ko = 0 ]; then RES+=("OK     $groupe ($s s de robots) : $lib${PART:+ de la partie $PART} : $n robot(s), $ok contrôles OK")
  else RES+=("ÉCHEC  $groupe ($s s de robots) : voir $f"); ECHEC=1
    grep -E "ÉCHEC|FAIL|Traceback|Error" "$f" | head -30 >&2; tail -15 "$f" >&2; fi
}
navig() {   # tous les robots, puis une ligne de résumé par étape, comme quand ils tournaient en série
  etape robots robots
  bilan navigateur "robot navigateur (téléphone 360x740)"
  bilan cache "robots de la table (Hidden, main révélée, charge, ciblage, Flow, sélection contre l IA, flèches, Predict, replay, tutoriel, sons, réactivité, Baron Nashor, Deploy…)"
  bilan match "robot du match BO3"
  bilan anglais "robot de la version anglaise"
  bilan duel "robot du duel entre amis"
}

cible() {   # étapes et robots donnés par robots_cibles.mjs : « moteur », « table », puis « verif_x<tabulation>raison »
  local base liste r
  base="$(cd "$ROOT" && { git merge-base HEAD "${RB_BASE:-origin/main}" || git merge-base HEAD main; } 2>/dev/null)"
  if [ -z "$base" ] || ! liste="$(cd "$ROOT" && node scripts/robots_cibles.mjs "$base")"; then
    RES+=("ÉCHEC  cible : fichiers modifiés introuvables (origin/main absent ? node absent ?)"); ECHEC=1; return; fi
  echo "Depuis ${base:0:7} :"; echo "${liste:-aucun code modifié}"
  SEULS="$(grep -o '^verif_[a-z0-9_]*' <<<"$liste" | tr '\n' ' ')"
  for r in $SEULS; do [[ "$ROBOTS" == *":$r:"* ]] || { RES+=("ÉCHEC  $r : absent de la liste ROBOTS de verifier.sh"); ECHEC=1; }; done
  if grep -qx moteur <<<"$liste"; then etape tests tests; parallele empreinte fuzz hasard; fi
  if grep -qx table <<<"$liste"; then
    # sans Playwright, les robots seraient sautés et la porte verte sans avoir rien ouvert
    havepw || { RES+=("ÉCHEC  robots : Playwright absent (dans riftbound/train : npm install --no-save playwright@1.63.0 peer@1.0.2)"); ECHEC=1; return; }
    etape table table; navig
  fi
}

case "$QUOI" in
  cible)  parallele wiki comptes; cible ;;
  moteur) parallele wiki comptes; etape tests tests; parallele empreinte fuzz hasard ;;
  table)  etape table table; navig ;;
  tout)   parallele wiki comptes; etape tests tests; parallele empreinte fuzz hasard; etape table table; navig ;;
esac

echo; echo "=== Porte d'intégration ($QUOI) ==="; printf '%s\n' "${RES[@]}"
[ $ECHEC = 0 ] && echo "=== TOUT PASSE ===" || echo "=== ÉCHEC : ne pas intégrer ==="
# État noté pour les hooks de .claude/ (push et fin de session) : voir scripts/porte_etat.mjs
command -v node >/dev/null 2>&1 && (cd "$ROOT" && node scripts/porte_etat.mjs ecrire "$QUOI" "$ECHEC" "${RB_BASE:+depuis $RB_BASE}$PART" "${RB_NAV:-1}" "$FUZZ" "$RAND") || true
exit $ECHEC
