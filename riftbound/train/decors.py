"""Décors des champs de bataille : la fenêtre peinte de chaque carte battlefield, pour remplir sa zone sur la table.

Lit les adresses des images officielles dans riftbound/cards/cards_all_printings.json, télécharge celles qui manquent, garde
la partie peinte sans le bandeau « BATTLEFIELD » ni le nom (coin bas gauche) et écrit decors/<nom>.webp (nom en minuscules,
tirets : même règle que `decor()` dans src.html). À relancer quand une extension ajoute des battlefields :
    python riftbound/train/decors.py            (--verifier : seulement dire ce qui manque, code 1 s'il en manque)
Demande Pillow. L'aquarelle du menu et les matières (menu, papier, plateau, lavis-*, bord-*) sont peintes par aquarelle.py."""
import io, json, re, sys, unicodedata, urllib.request
from pathlib import Path

ICI = Path(__file__).resolve().parent
SORTIE = ICI / "decors"
FENETRE = (215 / 1039, 152 / 744, 995 / 1039, 495 / 744)   # gauche, haut, droite, bas : mesuré sur les 76 cartes (2026-12-21)


# étiquette « BATTLEFIELD » plus large sur ces deux cartes : la fenêtre commence plus à droite
GAUCHE = {"Baron Pit": 285 / 1039, "Brush": 285 / 1039}


def nom_fichier(n):
    return re.sub(r"[^a-z0-9]+", "-", unicodedata.normalize("NFKD", n).encode("ascii", "ignore").decode().lower()).strip("-")


def cartes():
    d = json.loads((ICI.parent / "cards/cards_all_printings.json").read_text(encoding="utf-8"))
    r = {}
    for c in d if isinstance(d, list) else d.values():
        if str(c.get("type", "")).lower() == "battlefield" and c.get("image_url"):
            r.setdefault(c["name"], c["image_url"])
    return r


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    manque = {n: u for n, u in cartes().items() if not (SORTIE / f"{nom_fichier(n)}.webp").exists()}
    if "--verifier" in sys.argv:
        print(f"décors : {len(manque)} manquant(s) {sorted(manque)}")
        return 1 if manque else 0
    from PIL import Image
    SORTIE.mkdir(exist_ok=True)
    for n, u in manque.items():
        req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
        im = Image.open(io.BytesIO(urllib.request.urlopen(req, timeout=30).read())).convert("RGB")
        w, h = im.size
        g, t, d, b = FENETRE
        g = GAUCHE.get(n, g)
        im.crop((round(g * w), round(t * h), round(d * w), round(b * h))).save(SORTIE / f"{nom_fichier(n)}.webp", quality=80, method=6)
    print(f"décors : {len(manque)} ajouté(s), {sum(f.stat().st_size for f in SORTIE.glob('*.webp')) // 1024} Ko en tout")
    return 0


if __name__ == "__main__":
    sys.exit(main())
