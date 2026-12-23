"""Valeur de chaque carte dans la main du premier tour, légende par légende (parties du joueur glouton, `valeur gen`).

    python fit_mulligan.py <sortie.txt> <donnees.bin> [autres.bin ...]

Pour chaque joueur, sa main au début de son premier tour (après mulligan et première pioche) et le gagnant. Régression logistique avec
rappel : effet de la carte tous decks confondus + écart propre à la légende + biais de la légende. Contrôle : parties de graine % 10 == 4.
Sortie : une ligne « légende|carte|valeur » (points de chance de gagner en plus par exemplaire en main, vus depuis 50 %).
"""
import sys

import numpy as np
import scipy.sparse as sp
from scipy.optimize import minimize

D, NC = 2 * 39 + 8, 64


def main():
    sortie, fichiers = sys.argv[1], sys.argv[2:]
    t = np.dtype([("g", "<u4"), ("t", "<u2"), ("y", "u1"), ("z", "u1"), ("x", "<f4", (D,)), ("c", "<i4", (NC,))])
    listes = {open(f + ".cartes.txt", encoding="utf8").read() for f in fichiers}
    assert len(listes) == 1, "les fichiers n'ont pas la même base de cartes : numéros de carte décalés, à regénérer"
    noms = listes.pop().split("\n")
    ty = {}
    import csv
    for r in csv.DictReader(open("riftbound/cards/cards_unique.csv", encoding="utf8")):
        ty[r["name"]] = r["type"]
    g, c, y = [], [], []
    for f in fichiers:
        d = np.memmap(f, dtype=t, mode="r")
        k = np.nonzero(d["t"] <= 2)[0]
        g.append(d["g"][k]), c.append(d["c"][k]), y.append(d["y"][k])
    g, c, y = np.concatenate(g), np.concatenate(c), np.concatenate(y).astype(float)
    zone, carte = np.where(c >= 0, c % 4, -1), np.where(c >= 0, c // 4, 0)
    leg = np.array([ty.get(n) == "Legend" for n in noms])
    L = np.full(len(c), -1)
    for j in range(NC):
        m = (zone[:, j] == 0) & leg[carte[:, j]]
        L[m] = carte[m, j]
    ok = L >= 0
    g, c, y, zone, carte, L = g[ok], c[ok], y[ok], zone[ok], carte[ok], L[ok]
    lig, col = np.nonzero(zone == 2)
    ci = carte[lig, col]
    paires, pi = np.unique(L[lig].astype(np.int64) * len(noms) + ci, return_inverse=True)
    n, nc, np_ = len(y), len(noms), len(paires)
    X = sp.hstack(
        [
            sp.csr_matrix((np.ones(n), (np.arange(n), L)), shape=(n, nc)),  # biais de la légende
            sp.csr_matrix((np.ones(len(ci)), (lig, ci)), shape=(n, nc)),  # carte, tous decks
            sp.csr_matrix((np.ones(len(ci)), (lig, pi)), shape=(n, np_)),  # carte dans ce deck
        ]
    ).tocsr()
    app = g % 10 != 4
    best = None
    for lc, lp in ((20.0, 60.0), (60.0, 200.0), (200.0, 600.0)):
        lam = np.concatenate([np.full(nc, 1.0), np.full(nc, lc), np.full(np_, lp)])
        A, ya = X[app], y[app]
        At = A.T.tocsr()

        def f(b):
            z = A @ b
            e = 1 / (1 + np.exp(-z)) - ya
            return (np.logaddexp(0, z) - ya * z).sum() + (lam * b * b).sum(), At @ e + 2 * lam * b

        b = minimize(f, np.zeros(X.shape[1]), jac=True, method="L-BFGS-B", options=dict(maxiter=300)).x
        z = X[~app] @ b
        z0 = X[~app][:, :nc] @ b[:nc]
        yc = y[~app]
        p, p0 = np.logaddexp(0, z) - yc * z, np.logaddexp(0, z0) - yc * z0
        d_ = p - p0
        print(f"rappels {lc:.0f}/{lp:.0f} : perte de contrôle {p.mean():.5f}, écart à la légende seule {d_.mean():+.5f} ± {d_.std() / np.sqrt(len(d_)):.5f}")
        if best is None or p.mean() < best[0]:
            best = (p.mean(), b)
    b = best[1]
    out = []
    for i, q in enumerate(paires):
        l, k = int(q // nc), int(q % nc)
        vu = int((pi == i).sum()) if np_ < 4000 else 0
        out.append((noms[l], noms[k], 25 * (b[nc + k] + b[2 * nc + i]), vu))
    out.sort()
    with open(sortie, "w", encoding="utf8", newline="\n") as f:
        for l, k, v, vu in out:
            f.write(f"{l}|{k}|{v:.2f}\n")
    print(n, "mains,", len(set(x[0] for x in out)), "légendes")
    for l in ("Akali, Rogue Assassin", "Vex, Gloomist", "Nasus, Curator of the Sands"):
        v = sorted(((x[2], x[1], x[3]) for x in out if x[0] == l), reverse=True)
        print(l, ":", ", ".join(f"{k} {a:+.1f} ({m})" for a, k, m in v))


main()
