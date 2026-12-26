#!/usr/bin/env python3
"""Arts alternatifs des cartes (alternatives, overnumbered, signées, promos à illustration propre) et images des jetons.

    python3 riftbound/train/arts.py --liste bulk.json  # refait cards/variantes.json (curl -o bulk.json https://api.rifthunt.com/bulk/cards)
    python3 riftbound/train/arts.py                    # télécharge ce qui manque : alt/<id>.avif, alt/index.json, planche des jetons
    python3 riftbound/train/arts.py --verifier         # dit seulement ce qui manque (code 1 s'il en manque) ; sans réseau

Hôtes : cmsassets.rgpub.io (Riot), rifthunt.com, tcgplayer-cdn.tcgplayer.com, wiki.leagueoflegends.com (jetons). Demande Pillow avec AVIF.
alt/index.json : {nom de carte : [[fichier, genre, code imprimé], …]}, lu par la table (`ALT` dans src.html). Même texte de règle que la carte de
base : seul le dessin change, le moteur n'en sait rien. Jetons absents de cards_unique.csv : cards/jetons.json, planche atlas/a19.jpg."""
import csv, json, re, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from hd import ouvre

ICI = Path(__file__).resolve().parent; ALT = ICI / "alt"; CARTES = ICI.parent / "cards"; VAR = CARTES / "variantes.json"; PLANCHE = 19
SETS = ("OGN", "OGS", "SFD", "UNL", "VEN", "RAD"); GENRES = {"alternate": "alt", "overnumbered": "ovn", "signature": "sig", "showcase": "show"}
ORDRE = ["alt", "ovn", "sig", "show", "kda", "ult", "promo", "jeton"]
# Promos dont l'illustration est vraiment différente (comparées une à une à la carte de base, 2026-12-26) ; les autres promos (Top 8,
# métal, prerelease…) reprennent le même dessin avec un tampon et ne sont pas proposées.
PROMOS = """opp-197b-298 opp-118a-221 opp-151b-298 opp-178a-219 opp-069b-166 opp-110a-167 rftb-263a-298 rftb-278a-298 rftb-293a-298 rftb-276a-298
 pr-159a-298 pr-068a-298 pr-111a-298 pr-202b-298 pr-036a-298 pr-246b-298 pr-041a-166 pr-139a-166 pr-164a-167 sgn-001-003 sgn-002-003 sgn-003-003""".split()
# Runes : runes d'extension identiques à celle de base, et photos d'une rune déjà proposée (sfd a = ogn a, unl b = sfd b, grft c = unl c)
RUNES_DOUBLES = re.compile(r"(sfd|unl|ven|rad)-r0\d|sfd-r0\da|unl-r0\db|grft-r0\dc-?.*")
JETONS = {"ogn-272": "Recruit", "ogn-273": "Recruit", "ven-t04": "Recruit", "ogn-274": "Sprite", "sfd-t03": "Gold"}   # autres dessins d'un jeton
# fenêtre peinte d'un battlefield à cadre plein (au-dessus du nom), même usage que decors.py
FENETRE = (.17, .20, .87, .615)


def liste(bulk):
    U = {r["name"]: r for r in csv.DictReader(open(CARTES / "cards_unique.csv", encoding="utf-8"))}; V, vus = [], set()
    for c in json.loads(Path(bulk).read_text(encoding="utf-8"))["cards"]:
        court = re.sub(r"-\d+$", "", c["riftboundId"]); cid = court if c["set"] in SETS else c["riftboundId"]   # hors extensions, le numéro court est ambigu
        nom = c["name"] if c["name"] in U else re.sub(r"\s*\([^()]*\)$", "", c["name"])
        if cid in JETONS: nom, genre = JETONS[cid], "jeton"
        elif nom not in U or cid == U[nom]["id"]: continue
        elif U[nom]["type"] == "Rune":
            if RUNES_DOUBLES.fullmatch(cid) or c["set"] == "OPP": continue
            genre = "alt" if cid.split("-")[1].endswith("a") else "promo"
        elif c["name"].endswith("(Ultimate)"): genre = "ult"
        elif cid in PROMOS: genre = "promo"
        elif c["set"] == "KDA": genre = "kda"
        elif c["variant"] in GENRES and c["set"] not in ("OPP", "GRFT"): genre = GENRES[c["variant"]]
        else: continue
        if cid in vus: raise SystemExit(f"identifiant en double : {cid} ({nom})")
        vus.add(cid); t = U[nom]["type"] if nom in U else "Unit"
        V.append(dict(id=cid.replace("*", "-sig"), nom=nom, type=t, genre=genre, code=court.upper(), url=c["imgUrl"].split("?")[0]))
    absents = [p for p in list(PROMOS) + list(JETONS) if p not in vus]
    if absents: raise SystemExit(f"absents de la source : {absents}")
    V.sort(key=lambda v: (v["nom"], ORDRE.index(v["genre"]), v["id"]))
    VAR.write_text("[\n" + ",\n".join(" " + json.dumps(v, ensure_ascii=False) for v in V) + "\n]\n", encoding="utf-8"); return V


def fichiers(v): return [ALT / (v["id"] + ".avif")] + ([ALT / (v["id"] + "-d.webp")] if v["type"] == "Battlefield" else [])


def une(v):
    from PIL import Image
    try:
        im = ouvre(v["url"]); lieu = v["type"] == "Battlefield"
        if lieu and im.height > im.width: im = im.rotate(-90, expand=True)
        if not lieu and im.width > im.height: im = im.rotate(90, expand=True)
        w = min(im.width, 744 if lieu or v["type"] == "Legend" else 520); h = round(w * 744 / 1039) if lieu else round(w * 1039 / 744)
        if lieu: g, t, d, b = FENETRE; im.crop((round(g * im.width), round(t * im.height), round(d * im.width), round(b * im.height))).save(fichiers(v)[1], quality=80, method=6)
        im.resize((w, h), Image.LANCZOS).save(fichiers(v)[0], quality=62 if w > 520 else 55, speed=4)
    except Exception as e: return f"{v['nom']} {v['id']} : {e}"


def jetons():
    """Planche des jetons sans case dans atlas/ (10 x 6 cases de 200 x 279, comme les autres)."""
    from PIL import Image
    J = json.loads((CARTES / "jetons.json").read_text(encoding="utf-8")); P = Image.new("RGB", (2000, 1674)); I = ICI / "atlas/index.json"; idx = json.loads(I.read_text(encoding="utf-8"))
    for k, (n, (_, u)) in enumerate(J.items()):
        P.paste(ouvre(u).resize((200, 279), Image.LANCZOS), (k % 10 * 200, k // 10 * 279)); idx[n] = [PLANCHE, k]
    P.save(ICI / f"atlas/a{PLANCHE}.jpg", quality=80, optimize=True); I.write_text(json.dumps(idx, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    if "--liste" in sys.argv: V = liste(sys.argv[sys.argv.index("--liste") + 1]); print(f"{len(V)} variantes, {len({v['nom'] for v in V})} cartes")
    V = json.loads(VAR.read_text(encoding="utf-8")); idx = {}
    for v in V: idx.setdefault(v["nom"], []).append([v["id"], v["genre"], v["code"]])
    manque = [v for v in V if not all(f.exists() for f in fichiers(v))]; cases = json.loads((ICI / "atlas/index.json").read_text(encoding="utf-8"))
    sans = [n for n in json.loads((CARTES / "jetons.json").read_text(encoding="utf-8")) if n not in cases or not (ICI / f"atlas/a{PLANCHE}.jpg").exists()]
    if "--verifier" in sys.argv:
        prevu = {f.name for v in V for f in fichiers(v)} | {"index.json"}; trop = sorted({p.name for p in ALT.glob("*")} - prevu)
        vieux = not (ALT / "index.json").exists() or json.loads((ALT / "index.json").read_text(encoding="utf-8")) != idx
        print(f"arts : {len(V)} variantes de {len(idx)} cartes, {len(manque)} manquante(s) {[v['id'] for v in manque[:8]]}, en trop {trop[:8]}, index {'à refaire' if vieux else 'à jour'}, jetons sans image {sans}")
        sys.exit(1 if manque or trop or vieux or sans else 0)
    ALT.mkdir(exist_ok=True)
    with ThreadPoolExecutor(8) as ex: rate = [r for r in ex.map(une, manque) if r]
    if sans: jetons()
    (ALT / "index.json").write_text(json.dumps(idx, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(manque) - len(rate)} ajoutée(s), {len(rate)} ratée(s) {rate[:5]} ; {sum(p.stat().st_size for p in ALT.iterdir()) // 2**20} Mo"); sys.exit(1 if rate else 0)
