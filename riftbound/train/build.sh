#!/usr/bin/env bash
# Construit la table d'entraînement dans riftbound/train/build/ (page train.html + fichiers servis à côté).
# Le moteur est le crate Rust rust/ compilé en WebAssembly (riftbound.wasm), chargé par engine.worker.js.
# Prérequis : cargo et la cible wasm32-unknown-unknown (rustup target add wasm32-unknown-unknown) ; une fois,
# bash fetch_vendor.sh (PeerJS pour les duels entre amis).
set -e
cd "$(dirname "$0")"
E=$(cd .. && { pwd -W 2>/dev/null || pwd; })   # dossier riftbound/ (pwd -W : chemin C:/… lisible par Python sous Git Bash)
R=$(cd ../../rust && pwd)
B=build
[ -f vendor-cache/peerjs/package/dist/peerjs.min.js ] || { echo "Lance d'abord : bash fetch_vendor.sh"; exit 1; }
# version du moteur : empreinte des sources du crate (engine_id.sh)
ENGINE=$(bash engine_id.sh)
# commit de la page : RB_COMMIT quand il n'y a pas de dépôt git (image Docker), sinon le HEAD
COMMIT=${RB_COMMIT:-$(git rev-parse --short=12 HEAD 2>/dev/null || true)}
(cd "$R" && RB_ENGINE="$ENGINE" cargo build --release --lib --target wasm32-unknown-unknown --quiet)
rm -rf $B && mkdir -p $B/img $B/atlas
cp "$R/target/wasm32-unknown-unknown/release/riftbound.wasm" $B/
# réseaux de l'IA (niveaux 9 et 10, conseil, revue), téléchargés au premier usage à l'adresse que donne le moteur : reseaux/<nom>.bin?v=<md5>
mkdir -p $B/reseaux; RESEAUX=""
for f in $(tr -d '\r' < "$R/donnees.txt" | grep '\.bin$'); do
  n=$(basename "$f"); cp "../../$f" $B/reseaux/; RESEAUX="$RESEAUX reseaux/$n?v=$(md5sum < "../../$f" | cut -c1-12)"
done
ENGINE="$ENGINE" COMMIT="$COMMIT" python3 - <<'P'
import os, re, json, sys
sys.path += ['../../scripts', '.']
from release import derniere   # version publiée : dernier titre daté de CHANGELOG.md
def min_css(css):
    """Minification légère du CSS : commentaires et espaces superflus, rien d'autre (chaînes et url() intactes)."""
    out, i, n = [], 0, len(css)
    while i < n:
        c = css[i]
        if css.startswith('/*', i):
            j = css.find('*/', i + 2); i = n if j < 0 else j + 2; out.append(' ')
        elif c in '"\'':
            j = i + 1
            while j < n and css[j] != c: j += 2 if css[j] == '\\' else 1
            out.append(css[i:j + 1]); i = j + 1
        elif css.startswith('url(', i):
            j = css.find(')', i)
            if css[i + 4:i + 5] in '"\'': out.append('url('); i += 4   # url("…") : la chaîne est traitée au tour suivant
            else: out.append(css[i:j + 1]); i = j + 1
        else:
            out.append(c); i += 1
    t = ''.join(out)
    # espaces : seulement autour de { } ; , (jamais autour de : + - * / > ~ : sélecteurs descendants, calc(), plages)
    parts = re.split(r'("(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'|url\([^)"\']*\))', t)
    for k in range(0, len(parts), 2):
        x = re.sub(r'\s+', ' ', parts[k])
        x = re.sub(r' ?([{};,]) ?', r'\1', x).replace(';}', '}')
        parts[k] = x
    return ''.join(parts).strip()
S = '../web/shared/'
rd = lambda f: open(f).read()
from page import page   # src.html et ses morceaux (page/*.js, page/*.css)
s = page('src.html').replace('/*BASE_CSS*/', min_css(rd('base.css'))).replace('/*DA_CSS*/', min_css(rd('da.css'))).replace('/*OBS_CSS*/', min_css(rd('observatoire.css'))).replace('/*CLIENT_CSS*/', min_css(rd('client.css') + rd('parties.css') + rd('revue.css')))
s = s.replace('/*CLIENT_JS*/', rd('client.js') + rd('parties.js') + rd('revue.js') + rd('histoire.js') + rd('film.js') + rd('duo.js'))   # navigation, page Cartes, S'entraîner, Réglages, parties, revue
# effets de match : socle (fx.js, fx.css) puis un module par famille (fx/<nom>.js et fx/<nom>.css), dans l'ordre alphabétique
import glob
fx = lambda ext: '\n'.join(rd(f) for f in ['fx.' + ext] + sorted(glob.glob('fx/*.' + ext)))
s = s.replace('/*FX_CSS*/', min_css(fx('css'))).replace('/*FX_JS*/', fx('js'))
# français : amorce minimale (i18n-boot.js) ; en anglais elle charge i18n.js, copié à côté de la page (dictionnaire de 116 Ko)
s = s.replace('/*I18N_JS*/', rd('i18n-boot.js'))
s = s.replace('/*SHARED_DOM_JS*/', rd(S + 'dom.js')).replace('/*SHARED_CARDS_JS*/', rd(S + 'cards.js'))
commit = os.environ["COMMIT"] or None
# parts de la méta (tirage des adversaires du mode Tournoi) : chaque nom doit être une légende de la base de cartes
import csv
mp = json.load(open('../decks/meta_parts.json')); legs = {r['name'] for r in csv.DictReader(open('../cards/cards_unique.csv')) if r['type'] == 'Legend'}
bad = [n for n, q in mp['parts'] if n not in legs or q <= 0]
if bad or '/*META*/{ parts: [] }' not in s: raise SystemExit(f'meta_parts.json : légendes inconnues {bad}, ou repère /*META*/ absent de src.html')
s = s.replace('/*META*/{ parts: [] }', json.dumps(dict(date=mp['date'], parts=mp['parts']), ensure_ascii=False).replace('</', '<\\/'))
s = s.replace("/*BUILD*/{ version: null, commit: null, engine: null }", json.dumps(dict(version=derniere(rd("../../CHANGELOG.md")), commit=commit, engine=os.environ["ENGINE"])))
open('build/train.html', 'w').write(s)
# page des puzzles (../puzzles) : la liste, chaque puzzle ouvre sa position du bac à sable dans la table (#pos=)
pz = json.dumps(json.load(open('../puzzles/puzzles.json')), ensure_ascii=False).replace('</', '<\\/')
open('build/puzzles.html', 'w').write(open('../puzzles/puzzles.html').read().replace('/*PUZZLES_JSON*/[]', pz))
P
cp engine.worker.js i18n.js $B/
# page « preuve » : chiffres lus dans le dépôt (scripts/preuve.py) ; les cartes, la page les demande au moteur
cp preuve.html $B/
python3 ../../scripts/preuve.py $B/preuve.json "$COMMIT" "$ENGINE" >/dev/null
cp $E/replays/img/* $B/img/
cp atlas/* $B/atlas/
# illustrations des battlefields et estampe du menu (decors.py)
mkdir -p $B/decors && cp decors/*.webp $B/decors/
# images HD des cartes (hd.py) : affichage en grand
cp -r hd $B/hd
# arts alternatifs, overnumbered, signés, promos (arts.py) : choisis carte par carte par le joueur
cp -r alt $B/alt
# sons de la table (banque uisfx, audio CC0 : sfx/LICENSE-AUDIO)
cp -r sfx $B/sfx
# PeerJS pour les duels entre amis (téléchargé par fetch_vendor.sh)
mkdir -p $B/vendor && cp vendor-cache/peerjs/package/dist/peerjs.min.js $B/vendor/
# plans de jeu (menu « Plans de jeu » et mulligan), chargés à la demande par la table : liste PLANS de src.html
mkdir -p $B/plans && cp $E/gameplans/{guide_akali_chateauroux,gameplans,legendes,notes_akali_videos,notes_leblanc_videos}.md $B/plans/
cp "$E/../docs/vault/Akali vs LeBlanc.md" $B/plans/akali-leblanc.md
cp "$E/../docs/vault/Akali vs Yi Bladesman.md" $B/plans/akali-yi.md
cp "$E/../docs/vault/Akali Heron (Gorica).md" $B/plans/akali-liste.md
# « pas de comptes ici » : répond à la page quand aucun serveur de comptes n'est monté sur /api/ (serveur/README.md), au lieu d'une erreur 404
mkdir -p $B/api && printf '{"comptes":0}\n' > $B/api/moi
# installation et hors ligne : manifeste, icônes (logo de la page) et service worker. Son nom de cache est l'empreinte de
# tous les fichiers construits (et de sw.js) : la moindre différence donne une nouvelle version chez le joueur.
cp pwa/* $B/
ENGINE="$ENGINE" COMMIT="$COMMIT" RESEAUX="$RESEAUX" python3 - <<'P'
import os, hashlib
h = hashlib.sha256(open('sw.js', 'rb').read())
for d, dirs, files in os.walk('build'):
    dirs.sort()
    for f in sorted(files):
        h.update(os.path.join(d, f).encode()); h.update(open(os.path.join(d, f), 'rb').read())
commit = os.environ["COMMIT"]
ver = "-".join(x for x in (commit, os.environ["ENGINE"]) if x)   # comme « ver » dans src.html
open('build/sw.js', 'w').write(open('sw.js').read().replace('__VERSION__', h.hexdigest()[:12]).replace('__PAGE_VER__', ver)
    .replace('__ENGINE__', os.environ["ENGINE"]).replace('__RESEAUX__', os.environ["RESEAUX"].strip()))
P
echo "OK : $B/train.html (moteur WebAssembly $ENGINE, $(( $(wc -c < $B/riftbound.wasm) / 1024 )) Ko, $(ls $B/atlas | wc -l) planches d'images)"
