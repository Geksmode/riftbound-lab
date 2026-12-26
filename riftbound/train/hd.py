#!/usr/bin/env python3
"""Images HD des cartes, pour tout ce qui s'affiche en grand (scènes, sorts, fin de partie, agrandi) : hd/<nom>.avif.

    python3 riftbound/train/hd.py            # télécharge celles qui manquent (hôte cmsassets.rgpub.io, demande Pillow avec AVIF)
    python3 riftbound/train/hd.py --verifier # dit seulement ce qui manque (code 1 s'il en manque) ; sans réseau

Les vignettes du plateau (atlas/, 200 px) ne suffisent pas à ces tailles (signalé par l'utilisateur, 2026-12-25 : « ils sont flou »).
Source : images officielles de riftbound/cards/cards_all_printings.json (744 x 1039). 520 px de large, 744 pour les légendes (vues en
plein écran). Même règle de nom que `decor()` dans src.html. Sans les battlefields : leur illustration est dans decors/."""
import csv, io, json, os, re, sys, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ICI = Path(__file__).resolve().parent; HD = ICI / "hd"; CARTES = ICI.parent / "cards"


def nom_fichier(n): return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().lower()).strip("-")


def voulues():
    adr = {c["id"]: c.get("image_url") for c in json.loads((CARTES / "cards_all_printings.json").read_text(encoding="utf-8"))}
    r = {}
    for c in csv.DictReader(open(CARTES / "cards_unique.csv", encoding="utf-8")):
        if c["type"] == "Battlefield": continue
        f = nom_fichier(c["name"])
        if f in r: raise SystemExit(f"deux cartes pour le même fichier : {c['name']} et {r[f][0]}")
        r[f] = (c["name"], adr.get(c["id"]), 744 if c["type"] == "Legend" else 520)
    # jetons nommés par les textes, sans ligne dans cards_unique.csv (source : cards/jetons.json, voir arts.py)
    for n, (_, u) in json.loads((CARTES / "jetons.json").read_text(encoding="utf-8")).items(): r[nom_fichier(n)] = (n, u, 520)
    return r


def ouvre(u):
    """Image officielle, réessayée trois fois. RB_IMAGES=<dossier> : fichiers déjà téléchargés à la main, lus par leur nom d'abord (le wiki
    des jetons refuse par moments les téléchargements répétés)."""
    from PIL import Image
    local = Path(os.environ.get("RB_IMAGES") or "/inexistant") / u.rsplit("/", 1)[1]
    if local.exists(): return Image.open(local).convert("RGB")
    for essai in range(3):
        try:
            q = urllib.request.Request(u + ("?w=744&fm=webp&q=95" if "rgpub.io" in u else ""), headers={"User-Agent": "Mozilla/5.0"})
            return Image.open(io.BytesIO(urllib.request.urlopen(q, timeout=60).read())).convert("RGB")
        except Exception as e: err = e
    raise err


def une(x):
    from PIL import Image
    f, (nom, u, w) = x
    try:
        im = ouvre(u)
        if im.width > im.height: im = im.rotate(90, expand=True)
        h = round(w * 1039 / 744)
        if im.size != (w, h): im = im.resize((w, h), Image.LANCZOS)
        im.save(HD / (f + ".avif"), quality=62 if w == 744 else 55, speed=4)
    except Exception as e: return f"{nom} : {e}"


if __name__ == "__main__":
    V = voulues(); manque = {f: v for f, v in V.items() if not (HD / (f + ".avif")).exists()}
    if "--verifier" in sys.argv:
        print(f"images HD : {len(V)} cartes, {len(manque)} manquante(s) {[v[0] for v in list(manque.values())[:8]]}"); sys.exit(1 if manque else 0)
    HD.mkdir(exist_ok=True)
    with ThreadPoolExecutor(8) as ex: rate = [r for r in ex.map(une, manque.items()) if r]
    print(f"{len(manque) - len(rate)} ajoutée(s), {len(rate)} ratée(s) {rate[:5]} ; {sum(p.stat().st_size for p in HD.iterdir()) // 2**20} Mo"); sys.exit(1 if rate else 0)
