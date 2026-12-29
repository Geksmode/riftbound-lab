#!/usr/bin/env python3
"""Images HD des cartes, pour tout ce qui s'affiche en grand (scènes, sorts, fin de partie, agrandi) : hd/<nom>.webp.

    python3 riftbound/train/hd.py            # télécharge celles qui manquent (hôte cmsassets.rgpub.io, demande Pillow)
    python3 riftbound/train/hd.py --verifier # dit seulement ce qui manque (code 1 s'il en manque) ; sans réseau

Les vignettes du plateau (atlas/, 200 px) ne suffisent pas à ces tailles (signalé par l'utilisateur, 2026-12-25 : « ils sont flou »).
Source : images officielles de riftbound/cards/cards_all_printings.json (744 x 1039). WebP qualité 80 (choix de l'utilisateur, 2026-12-29) :
520 px de large, 744 pour les légendes (vues en plein écran), battlefields en paysage, 726 x 520 (leur illustration seule est dans decors/).
Même règle de nom que `nomFichier()` dans src.html."""
import csv, io, json, os, re, sys, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ICI = Path(__file__).resolve().parent; HD = ICI / "hd"; CARTES = ICI.parent / "cards"
TAILLES = {"Legend": (744, 1039), "Battlefield": (726, 520)}


def nom_fichier(n): return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().lower()).strip("-")


def voulues():
    adr = {c["id"]: c.get("image_url") for c in json.loads((CARTES / "cards_all_printings.json").read_text(encoding="utf-8"))}
    r = {}
    for c in csv.DictReader(open(CARTES / "cards_unique.csv", encoding="utf-8")):
        f = nom_fichier(c["name"])
        if f in r: raise SystemExit(f"deux cartes pour le même fichier : {c['name']} et {r[f][0]}")
        r[f] = (c["name"], adr.get(c["id"]), TAILLES.get(c["type"], (520, 726)))
    # jetons nommés par les textes, sans ligne dans cards_unique.csv (source : cards/jetons.json, voir arts.py)
    for n, (_, u) in json.loads((CARTES / "jetons.json").read_text(encoding="utf-8")).items(): r[nom_fichier(n)] = (n, u, (520, 726))
    return r


def ouvre(u, large=744):
    """Image officielle, réessayée trois fois. RB_IMAGES=<dossier> : fichiers déjà téléchargés à la main, lus par leur nom d'abord (le wiki
    des jetons refuse par moments les téléchargements répétés)."""
    from PIL import Image
    local = Path(os.environ.get("RB_IMAGES") or "/inexistant") / u.rsplit("/", 1)[1]
    if local.exists(): return Image.open(local).convert("RGB")
    for essai in range(3):
        try:
            q = urllib.request.Request(u + (f"?w={large}&fm=webp&q=95" if "rgpub.io" in u else ""), headers={"User-Agent": "Mozilla/5.0"})
            return Image.open(io.BytesIO(urllib.request.urlopen(q, timeout=60).read())).convert("RGB")
        except Exception as e: err = e
    raise err


def une(x):
    from PIL import Image
    f, (nom, u, t) = x; lieu = t[0] > t[1]
    try:
        im = ouvre(u, 1039 if lieu else 744)
        if not lieu and im.width > im.height: im = im.rotate(90, expand=True)
        im.resize(t, Image.LANCZOS).save(HD / (f + ".webp"), quality=80, method=6)
    except Exception as e: return f"{nom} : {e}"


if __name__ == "__main__":
    V = voulues(); manque = {f: v for f, v in V.items() if not (HD / (f + ".webp")).exists()}
    if "--verifier" in sys.argv:
        print(f"images HD : {len(V)} cartes, {len(manque)} manquante(s) {[v[0] for v in list(manque.values())[:8]]}"); sys.exit(1 if manque else 0)
    HD.mkdir(exist_ok=True)
    with ThreadPoolExecutor(8) as ex: rate = [r for r in ex.map(une, manque.items()) if r]
    print(f"{len(manque) - len(rate)} ajoutée(s), {len(rate)} ratée(s) {rate[:5]} ; {sum(p.stat().st_size for p in HD.iterdir()) // 2**20} Mo"); sys.exit(1 if rate else 0)
