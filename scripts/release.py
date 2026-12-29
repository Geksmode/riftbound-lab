#!/usr/bin/env python3
"""Prépare une version (système de suiteterritoriale/messages, voir docs/wiki/pages/release.md).

    python3 scripts/release.py -k m -n     # montre la version et ses notes, ne change rien
    python3 scripts/release.py -k m        # branche release/X.Y.Z depuis origin/main, CHANGELOG daté, commit
    python3 scripts/release.py --notes 0.2.0   # imprime les notes d'une version (PR, page GitHub)

-k : p = patch, m = minor, mj = major. Rien n'est poussé : les commandes suivantes sont affichées à la fin.
La version ne vit que dans CHANGELOG.md : rust/Cargo.toml entre dans l'empreinte du moteur (engine_id.sh), y monter la
version changerait la « version du moteur » des parties et des simulations sans que le jeu ait changé.
"""
import argparse
import datetime
import re
import subprocess
import sys
from pathlib import Path

URL = "https://github.com/Geksmode/riftbound-lab"
GENRES = {"p": "patch", "m": "minor", "mj": "major"}


def git(*args):
    r = subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf8")
    if r.returncode:
        sys.exit(f"git {' '.join(args)} : {r.stderr.strip()}")
    return r.stdout


def section(texte, nom):
    """Contenu d'une section « ## [nom] », sans son titre ni les liens de bas de page."""
    m = re.search(rf"^## \[{re.escape(nom)}\].*?\n(.*?)(?=^## \[|^\[[^\]]+\]: |\Z)", texte, re.M | re.S)
    return m.group(1).strip() if m else ""


def derniere(texte):
    m = re.search(r"^## \[(\d+\.\d+\.\d+)\]", texte, re.M)
    return m.group(1) if m else None


def suivante(version, genre):
    a, b, c = map(int, (version or "0.0.0").split("."))
    return {"mj": f"{a + 1}.0.0", "m": f"{a}.{b + 1}.0", "p": f"{a}.{b}.{c + 1}"}[genre]


def dater(texte, avant, version, jour):
    """Range « Non publié » sous la nouvelle version et met à jour les liens de comparaison."""
    lien = f"compare/v{avant}...v{version}" if avant else f"releases/tag/v{version}"
    texte, n = re.subn(r"^## \[Non publié\]\n", f"## [Non publié]\n\n## [{version}] - {jour}\n", texte, flags=re.M)
    texte, k = re.subn(r"^\[non publié\]: .*$", f"[non publié]: {URL}/compare/v{version}...main\n[{version}]: {URL}/{lien}",
                       texte, flags=re.M)
    if (n, k) != (1, 1):
        sys.exit("CHANGELOG.md : il faut un titre « ## [Non publié] » et un lien « [non publié]: » (un de chaque)")
    return texte


def main():
    p = argparse.ArgumentParser(description="Prépare une version de Riftbound LAB")
    p.add_argument("-k", "--kind", choices=GENRES, help="p = patch, m = minor, mj = major")
    p.add_argument("-n", "--dry-run", action="store_true", help="montre sans rien changer")
    p.add_argument("--notes", metavar="X.Y.Z", help="imprime les notes d'une version et s'arrête")
    a = p.parse_args()
    journal = Path(git("rev-parse", "--show-toplevel").strip()) / "CHANGELOG.md"

    if a.notes:
        tag = git("tag", "--list", f"v{a.notes}").strip()
        notes = section(git("show", f"{tag}:CHANGELOG.md") if tag else journal.read_text(encoding="utf8"), a.notes)
        if not notes:
            sys.exit(f"CHANGELOG.md : pas de notes pour {a.notes}")
        print(notes)
        return
    if not a.kind:
        p.error("-k est obligatoire (p, m ou mj)")

    git("fetch", "origin", "main")
    texte = git("show", "origin/main:CHANGELOG.md")
    notes = section(texte, "Non publié")
    if not notes:
        sys.exit("CHANGELOG.md de main : rien sous « Non publié », donc rien à publier")
    avant = derniere(texte)
    version = suivante(avant, a.kind)
    print(f"{avant or 'aucune version'} -> {version} ({GENRES[a.kind]})\n\n{notes}\n")
    if a.dry_run:
        return
    if git("status", "--porcelain", "--untracked-files=no").strip():
        sys.exit("Des fichiers suivis sont modifiés : committe-les ou lance le script depuis un autre worktree")

    branche, titre = f"release/{version}", f"🔖({GENRES[a.kind]}) version {version}"
    git("switch", "--no-track", "-c", branche, "origin/main")
    journal.write_text(dater(texte, avant, version, datetime.date.today()), encoding="utf8")
    git("commit", "-m", f"{titre}\n\n{notes}", "--", "CHANGELOG.md")
    print(f"""Branche {branche} prête, rien n'est poussé. Ensuite :
  git push -u origin {branche}
  python3 scripts/release.py --notes {version} | gh pr create --draft --base main --head {branche} --title "{titre}" --body-file -
Une fois la PR fusionnée et la CI de main verte :
  git fetch origin && git tag v{version} origin/main && git push origin v{version}
  python3 scripts/release.py --notes {version} | gh release create v{version} --verify-tag --title v{version} --notes-file -""")


if __name__ == "__main__":
    main()
