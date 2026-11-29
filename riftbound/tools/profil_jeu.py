#!/usr/bin/env python3
"""Profil de jeu : mesure, dans les journaux de la table, comment un camp joue (rythme, moment des sorts, combats,
déplacements, cartes cachées), puis compare tes parties à des parties où l'IA de la table joue TON deck à ta place.

    python3 riftbound/tools/profil_jeu.py gen <dossier_sortie> <graine0> [--par 4] [--procs 4] <parties.json ...>
    python3 riftbound/tools/profil_jeu.py compare <dossier_ia[,dossier_ia2]> <parties.json ...> [--md fichier.md] [--json fichier.json]
    python3 riftbound/tools/profil_jeu.py profil <parties.json ...>

`gen` : pour chaque partie humaine finie ou non, joue `--par` parties avec les mêmes decks, le même niveau de l'IA
adverse et le même premier joueur, sur des graines neuves (graine0, graine0+1...). Ta place est tenue par l'IA de la
table (`RB_TABLE_ME=ia` du binaire `rust/target/release/table`, même niveau, plan de ta légende).

Ce script ne joue aucune partie lui-même : il lit des journaux (et lance le binaire Rust pour `gen`).

Limites à garder en tête en lisant les chiffres :
- les deux groupes sont lus par LE MÊME analyseur de texte : un écart est comparable, une valeur seule est approchée
  (« pendant un showdown » = entre la ligne « Showdown / COMBAT à … » et sa fin : dégâts, prise de contrôle,
  déplacement suivant ou tour suivant) ;
- tes parties ont été jouées contre l'IA et le moteur de leur date, les parties de l'IA avec le moteur d'aujourd'hui ;
- une partie = une grappe : l'erreur type est calculée entre parties (estimateur par quotient, linéarisé).
"""
import csv, json, math, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
TABLE = ROOT / "rust" / "target" / "release" / "table"
CARDS = ROOT / "riftbound" / "cards" / "cards_unique.csv"


def card_types():
    t = {}
    with open(CARDS, encoding="utf-8") as f:
        for r in csv.DictReader(f):
            t.setdefault(r["name"], r["type"])
    return t


def load(paths):
    out = []
    for p in paths:
        d = json.load(open(p, encoding="utf-8"))
        for g in d if isinstance(d, list) else [d]:
            if g.get("log"):
                g["log"] = [norm(x) for x in g["log"]]
                out.append(g)
    return out


def norm(x):
    """Ligne de journal : la table envoie `[retrait, texte]`, les parties enregistrées gardent « ␣␣texte »."""
    return ("  " if x[0] else "") + x[1] if isinstance(x, list) else x


def saved_level(g):
    """Comme `ai::level_from_saved` : avant l'échelle 1 à 10, `level` = nombre de mondes (1, 3, 6) = niveaux 6, 7, 8."""
    lv = g.get("level") or 1
    if g.get("lvs") == 10 or lv == 0:
        return lv
    return {3: 7, 6: 8}.get(lv, 6)


TURN = re.compile(r"^(?:Tour|Turn) (\d+), à (.+) de jouer \(score (\d+)-(\d+)\)$")
PLAY = re.compile(r"^(.+?) joue (.+?)(?: \(zone champion\)| \(carte cachée révélée\)| depuis la défausse)?(?: — (.*))?$")
MOVE = re.compile(r"^(.+?) déplace (.+) vers (.+)$")
HIDE = re.compile(r"^(.+?) cache une carte à (.+)$")
ACTV = re.compile(r"^(.+?) active (.+)$")
SD = re.compile(r"^(Showdown|COMBAT) à (.+?), (?:initiative|attaquant) (.+)$")
DMG = re.compile(r"^\s+Dégâts de combat : attaquants (\d+) contre défenseurs (\d+)$")
PT = re.compile(r"^(.+?) \+(\d+) point \((conquête|tenue) de .+\) → \d+$")


def names_of(g):
    if g.get("names"):
        return list(g["names"])
    seen = []
    for l in g["log"]:
        m = TURN.match(l)
        if m and m.group(2) not in seen:
            seen.append(m.group(2))
    # v10 : toi = Akali, toujours ; sinon l'ordre d'apparition ne dit pas qui est qui
    return ["Akali"] + [n for n in seen if n != "Akali"][:1] if "Akali" in seen else seen[:2]


def who(text, names):
    """Camp (0 = toi, 1 = adversaire) dont le nom commence la ligne ; le nom le plus long d'abord (« Akali (IA) »)."""
    for i in sorted(range(len(names)), key=lambda i: -len(names[i])):
        if text == names[i]:
            return i
    return None


def profile(g, types):
    """Compteurs d'une partie, pour chaque camp : dictionnaire nom -> valeur (numérateurs et dénominateurs)."""
    names = names_of(g)
    c = [dict() for _ in names]

    def add(s, k, v=1):
        c[s][k] = c[s].get(k, 0) + v

    cur, own_idx, in_sd, sd_att, busy = None, [0, 0], False, None, False
    first_bf = [None, None]

    def close_turn():
        if cur is not None and not busy:
            add(cur, "tours_vides")

    for l in g["log"]:
        m = TURN.match(l)
        if m:
            close_turn()
            cur = who(m.group(2), names)
            in_sd, busy = False, False
            if cur is None:
                continue
            own_idx[cur] += 1
            add(cur, "tours")
            add(cur, "tours_" + band(own_idx[cur]))
            continue
        if cur is None:
            continue
        m = DMG.match(l)
        if m:
            if sd_att is not None:
                a, d = int(m.group(1)), int(m.group(2))
                add(sd_att, "combats_degats")
                add(sd_att, "combats_perdants", 1 if a < d else 0)
                add(sd_att, "combats_egaux", 1 if a == d else 0)
            in_sd = False
            continue
        if l.startswith(" "):
            if "prend le contrôle" in l:
                in_sd = False
            continue
        m = SD.match(l)
        if m:
            s = who(m.group(3), names)
            # un combat hors de son tour est subi (Blitzcrank, Charm adverses déplacent l'unité) : il n'est pas compté
            own = s is not None and s == cur
            in_sd, sd_att = True, s if m.group(1) == "COMBAT" and own else None
            if own:
                add(s, "combats" if m.group(1) == "COMBAT" else "showdowns_vides")
            elif s is not None and m.group(1) == "COMBAT":
                add(s, "combats_subis")
            continue
        m = PT.match(l)
        if m:
            s = who(m.group(1), names)
            if s is not None:
                add(s, "points", int(m.group(2)))
                add(s, "points_" + m.group(3), int(m.group(2)))
            continue
        m = HIDE.match(l)
        if m and who(m.group(1), names) is not None:
            s = who(m.group(1), names)
            add(s, "caches")
            busy = busy or s == cur
            continue
        m = MOVE.match(l)
        if m and who(m.group(1), names) is not None:
            s = who(m.group(1), names)
            in_sd = False
            add(s, "deplacements")
            busy = busy or s == cur
            if m.group(3) in ("la base", "base"):
                add(s, "retours_base")
                sd_att = None  # l'attaquant s'est retiré : les dégâts éventuels ne sont plus ceux de son attaque
            elif first_bf[s] is None:
                first_bf[s] = own_idx[s]
            continue
        m = ACTV.match(l)
        if m and who(m.group(1), names) is not None:
            s = who(m.group(1), names)
            add(s, "capacites")
            add(s, "capacites_showdown" if in_sd else "capacites_hors")
            busy = busy or s == cur
            continue
        m = PLAY.match(l)
        if m and who(m.group(1), names) is not None:
            s = who(m.group(1), names)
            card, dest = m.group(2), m.group(3) or ""
            ty = types.get(card, "?")
            mine = s == cur
            busy = busy or mine
            kind = "unites" if ty == "Unit" else "sorts" if ty == "Spell" else "equipements" if ty == "Gear" else "autres"
            add(s, "cartes")
            add(s, kind)
            if mine:
                add(s, "cartes_son_tour")
                add(s, "cartes_" + band(own_idx[s]))
            if kind == "sorts":
                add(s, "sorts_showdown" if in_sd else "sorts_son_tour_hors" if mine else "sorts_tour_adverse_hors")
                if not mine:
                    add(s, "sorts_tour_adverse")
            if kind == "unites":
                if dest.startswith("à ") and dest != "à la base" and not dest.startswith("à la base"):
                    add(s, "unites_sur_bf")
                    if first_bf[s] is None:
                        first_bf[s] = own_idx[s]
                if not mine or in_sd:
                    add(s, "unites_reaction")
            continue
    close_turn()
    for s in range(len(names)):
        c[s]["parties"] = 1
        c[s]["combats_sans_degats"] = max(0, c[s].get("combats", 0) - c[s].get("combats_degats", 0))
        if first_bf[s] is not None:
            c[s]["premier_bf"] = first_bf[s]
            c[s]["premier_bf_n"] = 1
        opp = c[1 - s] if len(names) == 2 else {}
        c[s]["tours_adverses"] = opp.get("tours", 0)
    return c


def band(i):
    return "t1_3" if i <= 3 else "t4_6" if i <= 6 else "t7"


# (clé, libellé, numérateur, dénominateur)
METRICS = [
    ("cartes_tour", "Cartes jouées par tour (dans son tour)", "cartes_son_tour", "tours"),
    ("cartes_t1_3", "… tours 1 à 3", "cartes_t1_3", "tours_t1_3"),
    ("cartes_t4_6", "… tours 4 à 6", "cartes_t4_6", "tours_t4_6"),
    ("cartes_t7", "… tours 7 et après", "cartes_t7", "tours_t7"),
    ("unites_tour", "Unités jouées par tour", "unites", "tours"),
    ("sorts_tour", "Sorts joués par tour", "sorts", "tours"),
    ("tours_vides", "Tours sans rien faire (ni carte, ni déplacement, ni capacité)", "tours_vides", "tours"),
    ("sorts_showdown", "Part des sorts joués pendant un showdown ou un combat", "sorts_showdown", "sorts"),
    ("sorts_hors", "Part des sorts joués dans son tour hors showdown", "sorts_son_tour_hors", "sorts"),
    ("sorts_adv", "Sorts joués pendant le tour adverse, par tour adverse", "sorts_tour_adverse", "tours_adverses"),
    ("unites_bf", "Part des unités posées directement sur un battlefield", "unites_sur_bf", "unites"),
    ("unites_reaction", "Part des unités jouées en showdown ou au tour adverse", "unites_reaction", "unites"),
    ("deplacements", "Déplacements par tour", "deplacements", "tours"),
    ("retours", "Retours volontaires à la base par tour", "retours_base", "tours"),
    ("caches", "Cartes cachées par tour", "caches", "tours"),
    ("capacites", "Capacités activées (légende comprise) par tour", "capacites", "tours"),
    ("combats", "Combats lancés dans son tour (attaquant) par tour", "combats", "tours"),
    ("showdowns_vides", "Battlefields pris sans défenseur par tour", "showdowns_vides", "tours"),
    ("combats_perdants", "Part de ces combats avec moins de Might que la défense au moment des dégâts", "combats_perdants", "combats_degats"),
    ("combats_sans", "Part de ces combats finis sans dégâts (un des deux camps s'est retiré)", "combats_sans_degats", "combats"),
    ("premier_bf", "Premier tour (le sien) avec une unité sur un battlefield", "premier_bf", "premier_bf_n"),
    ("points_tenue", "Part des points marqués par tenue", "points_tenue", "points"),
    ("points_tour", "Points par tour", "points", "tours"),
]


def ratio(rows, num, den):
    """Quotient des sommes et son erreur type entre parties (linéarisation). None si le dénominateur est nul."""
    n = len(rows)
    sn = sum(r.get(num, 0) for r in rows)
    sd = sum(r.get(den, 0) for r in rows)
    if sd == 0:
        return None
    r0 = sn / sd
    if n < 2:
        return (r0, float("nan"), sn, sd)
    v = sum((r.get(num, 0) - r0 * r.get(den, 0)) ** 2 for r in rows) * n / (n - 1)
    return (r0, math.sqrt(v) / sd, sn, sd)


def table(groups):
    """groups : liste (titre, lignes de compteurs). Renvoie les lignes du tableau et les écarts du 1er au 2e groupe."""
    out = []
    for key, label, num, den in METRICS:
        vals = [ratio(rows, num, den) for _, rows in groups]
        row = dict(key=key, label=label, vals=vals)
        if len(vals) >= 2 and vals[0] and vals[1] and not math.isnan(vals[0][1]) and not math.isnan(vals[1][1]):
            d = vals[0][0] - vals[1][0]
            se = math.hypot(vals[0][1], vals[1][1])
            row.update(diff=d, se=se, z=d / se if se > 0 else float("nan"))
        out.append(row)
    return out


def fmt(v):
    if v is None:
        return "—"
    r, se, sn, sd = v
    return f"{r:.2f} ± {se:.2f} ({sn:g}/{sd:g})"


def markdown(groups, rows, note=""):
    L = ["| Mesure | " + " | ".join(f"{t} ({len(r)} parties)" for t, r in groups) + " | Écart | z |", "|---|" + "---|" * (len(groups) + 2)]
    for r in rows:
        d = f"{r['diff']:+.2f} ± {r['se']:.2f}" if "diff" in r else "—"
        z = "—" if "z" not in r or math.isnan(r["z"]) else f"{r['z']:+.1f}" + (" **" if abs(r["z"]) >= 2 else " (on ne sait pas)")
        L.append(f"| {r['label']} | " + " | ".join(fmt(v) for v in r["vals"]) + f" | {d} | {z} |")
    return "\n".join(L) + ("\n\n" + note if note else "")


# ------------------------------------------------------------------------------------------------ gen
def play(seed, first, level, mine, opp):
    env = dict(os.environ, RB_TABLE_ME="ia")
    p = subprocess.Popen([str(TABLE)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, env=env, text=True, encoding="utf-8")

    def call(f, *a):
        p.stdin.write(json.dumps([f, list(a)], ensure_ascii=False) + "\n")
        p.stdin.flush()
        r = json.loads(p.stdout.readline())
        if "err" in r:
            raise RuntimeError(f"{f}: {r['err']}")
        return json.loads(r["r"])

    try:
        v0 = call("new", seed, None, first, level, mine, opp, None)
        log, v = [], {}
        for _ in range(20000):
            v = call("step")
            log.extend(v.get("log") or [])
            if v.get("winner") is not None or v.get("ask"):
                break
        if v.get("winner") is None:
            raise RuntimeError(f"partie non finie (graine {seed})")
        return dict(id=f"ia-{seed}", seed=seed, names=v0["names"], whoFirst=v0["first"], level=level, lvs=10, mine=mine,
                    opp=opp, log=log, result=dict(winner=v["winner"]), seat="ia")
    finally:
        p.stdin.close()
        p.wait()


def deck_arg(x, default):
    """Deck d'une partie enregistrée : clé de deck, ou deck complet (JSON en texte) ; absent = deck par défaut d'alors."""
    if not x:
        return default
    if isinstance(x, str) and x.startswith("{"):
        return json.loads(x)
    return x


def cmd_gen(a):
    out, seed0 = Path(a[0]), int(a[1])
    par, procs, files = 4, 4, []
    i = 2
    while i < len(a):
        if a[i] == "--par":
            par, i = int(a[i + 1]), i + 2
        elif a[i] == "--procs":
            procs, i = int(a[i + 1]), i + 2
        else:
            files.append(a[i])
            i += 1
    out.mkdir(parents=True, exist_ok=True)
    jobs, seed = [], seed0
    for g in load(files):
        for _ in range(par):
            jobs.append((seed, g.get("whoFirst"), saved_level(g), deck_arg(g.get("mine"), "akali-g2"),
                         deck_arg(g.get("opp"), "leblanc-iq5"), g["id"]))
            seed += 1

    def run(j):
        try:
            r = play(*j[:5])
            r["modele"] = j[5]
            return r
        except Exception as e:  # noqa: BLE001
            return dict(err=str(e), seed=j[0], modele=j[5])

    with ThreadPoolExecutor(procs) as ex:
        res = list(ex.map(run, jobs))
    ok = [r for r in res if "err" not in r]
    for r in res:
        if "err" in r:
            print(f"ÉCHEC graine {r['seed']} (modèle {r['modele']}) : {r['err']}", file=sys.stderr)
    ver = subprocess.run([str(TABLE.parent / "version")], capture_output=True, text=True).stdout.strip()
    (out / "parties_ia.json").write_text(json.dumps(ok, ensure_ascii=False), encoding="utf-8")
    (out / "meta.json").write_text(json.dumps(dict(graine0=seed0, par=par, jouees=len(ok), echecs=len(res) - len(ok),
                                                   moteur=ver, modeles=files), ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{len(ok)} parties écrites dans {out} ({len(res) - len(ok)} échecs), graines {seed0} à {seed - 1}, moteur {ver}")


# ------------------------------------------------------------------------------------------------ compare
def cmd_compare(a):
    ia_dir, files, md, js = Path(a[0]), [], None, None
    i = 1
    while i < len(a):
        if a[i] == "--md":
            md, i = a[i + 1], i + 2
        elif a[i] == "--json":
            js, i = a[i + 1], i + 2
        else:
            files.append(a[i])
            i += 1
    types = card_types()
    hum = load(files)
    # plusieurs lots séparés par des virgules : regroupés seulement s'ils viennent du même moteur et de graines distinctes
    dirs = [Path(x) for x in str(ia_dir).split(",")]
    metas = [json.load(open(x / "meta.json", encoding="utf-8")) for x in dirs]
    if len({m["moteur"] for m in metas}) > 1:
        sys.exit("refus : lots joués avec des moteurs différents (" + ", ".join(m["moteur"] for m in metas) + ")")
    ia = load([x / "parties_ia.json" for x in dirs])
    if len({g["seed"] for g in ia}) != len(ia):
        sys.exit("refus : des lots partagent des graines")
    meta = dict(metas[0], graine0=" et ".join(str(m["graine0"]) for m in metas))
    H = [profile(g, types)[0] for g in hum]
    A = [profile(g, types)[0] for g in ia]
    OH = [profile(g, types)[1] for g in hum]
    OA = [profile(g, types)[1] for g in ia]
    t1 = table([("Toi", H), ("IA à ta place", A)])
    t2 = table([("IA adverse contre toi", OH), ("IA adverse contre l'IA", OA)])
    wins = sum(1 for g in ia if g["result"]["winner"] == 0)
    txt = (f"## Toi contre l'IA à ta place (mêmes decks, même niveau adverse, même premier joueur)\n\n"
           f"{markdown([('Toi', H), ('IA à ta place', A)], t1)}\n\n"
           f"Parties de l'IA : graines {meta['graine0']} et suivantes, {meta['par']} par partie modèle, moteur {meta['moteur']} ; "
           f"l'IA à ta place gagne {wins}/{len(ia)}.\n\n"
           f"## L'IA adverse, face à toi et face à l'IA (contrôle : ce qui change quand l'adversaire est humain)\n\n"
           f"{markdown([('IA adverse contre toi', OH), ('IA adverse contre IA', OA)], t2)}\n")
    print(txt)
    if md:
        Path(md).write_text(txt, encoding="utf-8")
    if js:
        Path(js).write_text(json.dumps(dict(meta=meta, toi_vs_ia=t1, adverse=t2, parties_humaines=len(hum), parties_ia=len(ia)),
                                       ensure_ascii=False, indent=1, default=lambda x: None), encoding="utf-8")


def cmd_profil(a):
    types = card_types()
    hum = load(a)
    P = [profile(g, types) for g in hum]
    print(markdown([("Toi", [p[0] for p in P]), ("Adversaire", [p[1] for p in P])],
                   table([("Toi", [p[0] for p in P]), ("Adversaire", [p[1] for p in P])])))


if __name__ == "__main__":
    cmds = dict(gen=cmd_gen, compare=cmd_compare, profil=cmd_profil)
    if len(sys.argv) < 2 or sys.argv[1] not in cmds:
        sys.exit(__doc__)
    cmds[sys.argv[1]](sys.argv[2:])
