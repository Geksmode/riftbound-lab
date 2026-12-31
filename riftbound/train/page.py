"""Page de la table : src.html (squelette HTML) et ses morceaux page/*.js et page/*.css, mis bout à bout dans l'ordre des repères
/*PAGE:nom*/ de src.html. Un seul script au final : les morceaux partagent leurs noms, l'ordre compte pour ce qui s'exécute au chargement.

  python3 page.py            contrôle les morceaux (build.sh le fait aussi)
  python3 page.py <fichier>  écrit la page assemblée (avant les autres repères de build.sh)
"""
import re, sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
MAX = 450   # lignes par morceau : au-delà, le couper par sujet (src.html en avait 8 282 le 2026-12-30)
REPERE = re.compile(r"/\*PAGE:([\w.-]+)\*/\n")
# noms posés à la racine du script : deux fois le même, la seconde fonction remplace la première sans rien dire
NOM = re.compile(r"^(?:async )?(?:function\*?|let|const|var|class)\s+([\w$]+)", re.M)
AUTRES = ["client.js", "parties.js", "revue.js", "histoire.js", "film.js", "duo.js", "../web/shared/dom.js", "../web/shared/cards.js"]


def controle(src):
    noms, fautes = REPERE.findall(src), []
    presents = {f.name for f in (ICI / "page").iterdir() if f.suffix in (".js", ".css")}
    fautes += [f"page/{n} : cité {noms.count(n)} fois dans src.html" for n in sorted(set(noms)) if noms.count(n) > 1]
    fautes += [f"page/{n} : cité dans src.html, absent" for n in sorted(set(noms) - presents)]
    fautes += [f"page/{n} : jamais cité dans src.html" for n in sorted(presents - set(noms))]
    ou = {}
    for f in [f"page/{n}" for n in sorted(presents)] + AUTRES:
        t = (ICI / f).read_text(encoding="utf-8")
        if f.startswith("page/") and t.count("\n") > MAX:
            fautes.append(f"{f} : {t.count(chr(10))} lignes (plafond {MAX})")
        if f.endswith(".js"):
            for n in NOM.findall(t):
                ou.setdefault(n, []).append(f)
    fautes += [f"{n} : défini dans {' et '.join(l)}" for n, l in sorted(ou.items()) if len(l) > 1]
    return fautes


def page(src="src.html"):
    s = (ICI / src).read_text(encoding="utf-8")
    if f := controle(s):
        raise SystemExit("page de la table :\n  " + "\n  ".join(f))
    return REPERE.sub(lambda m: (ICI / "page" / m.group(1)).read_text(encoding="utf-8"), s)


if __name__ == "__main__":
    s = page()
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(s, encoding="utf-8")
    print(f"page : {len(REPERE.findall((ICI / 'src.html').read_text(encoding='utf-8')))} morceaux, {s.count(chr(10))} lignes")
