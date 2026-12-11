#!/usr/bin/env python3
"""Chiffres de la page « preuve » (riftbound/train/preuve.html), écrits dans build/preuve.json au build de la table.

Rien n'est tapé à la main : chaque chiffre est lu dans le dépôt au moment du build (tests écrits, parties de référence,
réglages du fuzz et des parties aléatoires de la porte, numéros de règle cités par le code des cartes, robots de la
table). Les chiffres des cartes (modélisées, bloquées) ne sont pas ici : la page les demande au moteur lui-même
(WebAssembly, fonction `catalog`). Idée reprise d'UltraRift (2026-12-10).

Usage : python3 scripts/preuve.py <fichier de sortie> [commit] [version du moteur]
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUST = ROOT / "rust"


def tests_rust():
    """Fonctions #[test] du crate (src/ et tests/), par fichier de tests/."""
    total, par = 0, {}
    for f in sorted(list((RUST / "src").rglob("*.rs")) + list((RUST / "tests").glob("*.rs"))):
        n = len(re.findall(r"#\[test\]", f.read_text(encoding="utf-8")))
        if n:
            total += n
            par[f.relative_to(RUST).as_posix()] = n
    return total, par


def golden():
    """Parties de référence (rust/tests/data/golden.txt) : une ligne par partie, mode en premier mot."""
    modes = {}
    for line in (RUST / "tests" / "data" / "golden.txt").read_text(encoding="utf-8").splitlines():
        if line.strip():
            m = line.split()[0]
            modes[m] = modes.get(m, 0) + 1
    return modes


def porte():
    """Réglages de scripts/verifier.sh : parties de fuzz par paquet, paquets, parties aléatoires, robots."""
    s = (ROOT / "scripts" / "verifier.sh").read_text(encoding="utf-8")
    fuzz = int(re.search(r'FUZZ="\$\{RB_FUZZ:-(\d+)\}"', s).group(1))
    rand = int(re.search(r'RAND="\$\{RB_RAND:-(\d+)\}"', s).group(1))
    mods = re.search(r'^MODULES="([^"]+)"', s, re.M).group(1).split()
    robots = sorted(set(re.findall(r"\b\w+:(verif_\w+):\d+", re.search(r'ROBOTS="([^"]+)"', s, re.S).group(1))))
    return {"fuzz_par_paquet": fuzz, "paquets": ["cards"] + mods, "parties_aleatoires": rand, "robots": robots}


def regles_citees():
    """Numéros de règle distincts cités dans le code des cartes (rust/src/cardsets) : « 355.8 », « 465.2.c.3 »…"""
    nums = set()
    for f in (RUST / "src" / "cardsets").rglob("*.rs"):
        for line in f.read_text(encoding="utf-8").splitlines():
            i = line.find("//")
            if i < 0:
                continue
            nums.update(re.findall(r"\b[1-9]\d{2}(?:\.\d+)+(?:\.[a-z](?:\.\d+)*)?\b", line[i:]))
    return sorted(nums, key=lambda x: [int(p) if p.isdigit() else p for p in x.split(".")])


def main():
    out = Path(sys.argv[1])
    total, par = tests_rust()
    regles = regles_citees()
    data = {
        "commit": sys.argv[2] if len(sys.argv) > 2 else None,
        "moteur": sys.argv[3] if len(sys.argv) > 3 else None,
        "tests": {"total": total, "par_fichier": par},
        "golden": golden(),
        "porte": porte(),
        "regles": {"total": len(regles), "liste": regles},
    }
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"preuve : {total} tests, {sum(data['golden'].values())} parties de référence, {len(regles)} règles citées")


if __name__ == "__main__":
    main()
