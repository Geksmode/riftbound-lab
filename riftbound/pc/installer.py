"""Installe ou met à jour la version PC de la table. À lancer après riftbound/train/build.sh :

  python riftbound/pc/installer.py [dossier]     défaut : Documents/Riftbound PC de l'utilisateur

Remplace table/, serveur.py et l'icône ; ne touche jamais à parties/, decks/ ni corbeille/. Crée l'icône du bureau.
Un fichier guide_akali.md posé dans le dossier (guide personnel, hors du dépôt public) remplace le guide Akali de la table.
Un serveur déjà lancé sert tout de suite la nouvelle table ; si serveur.py a changé, il faut le relancer.
"""
import filecmp, shutil, subprocess, sys
from pathlib import Path

ICI = Path(__file__).resolve().parent
BUILD = ICI.parent / "train" / "build"


def installer(dest):
    if not (BUILD / "riftbound.wasm").is_file() or not (BUILD / "train.html").is_file():
        sys.exit("Table non construite : lancer d'abord bash riftbound/train/build.sh")
    for d in ("parties", "decks", "corbeille"):
        (dest / d).mkdir(parents=True, exist_ok=True)
    neuf, vieux = dest / "table.neuf", dest / "table.ancien"
    shutil.rmtree(neuf, ignore_errors=True)
    shutil.rmtree(vieux, ignore_errors=True)
    shutil.copytree(BUILD, neuf)
    perso = dest / "guide_akali.md"
    if perso.is_file():
        shutil.copy2(perso, neuf / "plans" / "guide_akali_chateauroux.md")
    if (dest / "table").exists():
        (dest / "table").rename(vieux)
    neuf.rename(dest / "table")
    shutil.rmtree(vieux, ignore_errors=True)
    s = dest / "serveur.py"
    change = s.exists() and not filecmp.cmp(ICI / "serveur.py", s, shallow=False)
    shutil.copy2(ICI / "serveur.py", s)
    shutil.copy2(ICI / "akali.ico", dest / "akali.ico")
    return change


def raccourci(dest):
    py = Path(sys.executable).with_name("pythonw.exe")
    q = lambda x: "'" + str(x).replace("'", "''") + "'"
    ps = (f"$d=[Environment]::GetFolderPath('Desktop'); $l=(New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path $d 'Riftbound PC.lnk'));"
          f"$l.TargetPath={q(py)}; $l.Arguments={q(chr(34) + str(dest / 'serveur.py') + chr(34))}; $l.WorkingDirectory={q(dest)};"
          f"$l.IconLocation={q(dest / 'akali.ico')}; $l.Description='Table Riftbound, parties enregistrées sur ce PC'; $l.Save(); $l.FullName")
    return subprocess.run(["powershell", "-NoProfile", "-Command", ps], capture_output=True, text=True, check=True).stdout.strip()


if __name__ == "__main__":
    dest = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / "Documents" / "Riftbound PC"
    if installer(dest):
        print("serveur.py a changé : fermer l'ancien serveur (pythonw) avant de rouvrir la table")
    print("table installée :", dest)
    if len(sys.argv) <= 1:
        print("icône :", raccourci(dest))
