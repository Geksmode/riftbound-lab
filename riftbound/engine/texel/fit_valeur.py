"""Apprend la valeur d'une position (`rust/src/ai/valeur.rs`) sur les parties du joueur glouton.

    python fit_valeur.py <sortie.txt> <cachees> <donnees.bin> [autres.bin ...] [lambda=0.7]

Données : `valeur gen` (format en tête de `rust/src/outils/valeur.rs`). Modèle : logit = biais + w.x + cartes + v.relu(u.xn + c).
1. Régression logistique (critères centrés-réduits + un poids par carte en jeu et en main, + légendes ignorées), rappel L2 choisi sur
   des parties mises de côté (graine % 10 == 7) ;
2. si `cachees` > 0 : une couche cachée apprise par Adam, départ sur la régression, arrêt sur les mêmes parties mises de côté.
3. `lambda=x` (TD(λ)) : on réapprend le tout sur une cible moins bruitée que le seul gagnant final : x × la cible du tour suivant +
   (1 - x) × l'avis du premier modèle sur la position du tour suivant.
Contrôle final : parties de graine % 10 == 4, jamais vues, toujours jugées sur le vrai gagnant ; écart par partie à la régression sur les
seuls critères généraux.
"""
import sys
import time

import numpy as np
import scipy.sparse as sp
from scipy.optimize import minimize

NJ, NX, NC = 39, 8, 64
RAPPELS = (40.0, 160.0)  # rappel L2 des poids de carte, essayés sur les parties mises de côté
D = 2 * NJ + NX


def lire(fichiers):
    t = np.dtype([("g", "<u4"), ("t", "<u2"), ("y", "u1"), ("z", "u1"), ("x", "<f4", (D,)), ("c", "<i4", (NC,))])
    d = np.concatenate([np.fromfile(f, dtype=t) for f in fichiers])
    listes = {open(f + ".cartes.txt", encoding="utf8").read() for f in fichiers}
    assert len(listes) == 1, "les fichiers n'ont pas la même base de cartes : numéros de carte décalés, à regénérer"
    return d, listes.pop().split("\n")


def creuse(c, n):
    """Matrice (positions x 2n) : +1 / -1 par carte en jeu, puis par carte en main (actif / autre)."""
    lig, col = np.nonzero(c >= 0)
    v = c[lig, col]
    zone, carte = v % 4, v // 4
    signe = np.where(zone % 2 == 0, 1.0, -1.0)
    return sp.csr_matrix((signe, (lig, carte + n * (zone // 2))), shape=(len(c), 2 * n), dtype=np.float64)


def perte(z, y):
    return np.logaddexp(0, z) - y * z


def sortie_lin(b, x, C):
    """biais + critères (dense) + cartes (creux, None : sans)"""
    z = b[0] + x @ b[1 : D + 1]
    return z if C is None else z + C @ b[D + 1 :]


def logistique(x, C, y, lam_x, lam_c, x0=None):
    n = len(y)
    nb = D + 1 + (0 if C is None else C.shape[1])
    lam = np.concatenate([[0.0], np.full(D, lam_x), np.full(nb - D - 1, lam_c)])
    Ct = None if C is None else C.T.tocsr()

    def f(b):
        z = sortie_lin(b, x, C)
        e = 1 / (1 + np.exp(-z)) - y
        g = [[e.sum()], x.T @ e] + ([] if C is None else [Ct @ e])
        return perte(z, y).mean() + (lam * b * b).sum() / n, np.concatenate(g) / n + 2 * lam * b / n

    r = minimize(f, np.zeros(nb) if x0 is None else x0, jac=True, method="L-BFGS-B", options=dict(maxiter=250, maxfun=300))
    return r.x


def par_partie(e, g):
    """Moyenne et erreur type d'un écart, parties comme unités."""
    u, inv = np.unique(g, return_inverse=True)
    s, n = np.bincount(inv, e), np.bincount(inv)
    m = s.sum() / n.sum()
    return m, np.sqrt(((s - m * n) ** 2).sum()) / n.sum()


def cibles_td(g, y, p, lam):
    """Cible TD(λ) de chaque position. `y`, `p` : victoire et chance du joueur actif ; d'un tour au suivant le joueur actif change, sauf tour
    supplémentaire (même `y` deux fois de suite)."""
    g, y, p = g.tolist(), y.tolist(), p.tolist()
    c = [0.0] * len(y)
    for i in range(len(y) - 1, -1, -1):
        if i + 1 == len(y) or g[i + 1] != g[i]:
            c[i] = y[i]
            continue
        a, v = c[i + 1], p[i + 1]
        if y[i + 1] != y[i]:
            a, v = 1.0 - a, 1.0 - v
        c[i] = lam * a + (1.0 - lam) * v
    return np.array(c)


def apprendre(xn, C, cible, y, app, val, cachees, t0):
    """Régression puis couche cachée sur `cible` ; réglages et arrêt choisis sur le vrai gagnant `y` des parties mises de côté."""
    best = None
    Ca, Cv = C[app], C[val]
    for lc in RAPPELS:
        b = logistique(xn[app], Ca, cible[app], 1.0, lc, None if best is None else best[1])
        e = perte(sortie_lin(b, xn[val], Cv), y[val]).mean()
        print(f"  rappel des cartes {lc:5.0f} : perte mise de côté {e:.5f}")
        if best is None or e < best[0]:
            best = (e, b, lc)
    b = best[1]
    z0 = sortie_lin(b, xn, C)

    u = np.zeros((0, D))
    c = np.zeros(0)
    v = np.zeros(0)
    z = z0
    if cachees:
        rng = np.random.default_rng(1)
        u = rng.normal(0, 1 / np.sqrt(D), (cachees, D))
        c = np.zeros(cachees)
        v = np.zeros(cachees)
        a = np.zeros(D + 1)  # correction linéaire
        params = [u, c, v, a]
        m1 = [np.zeros_like(q) for q in params]
        m2 = [np.zeros_like(q) for q in params]
        idx = np.nonzero(app)[0]
        xa, ya, za = xn[idx].astype(np.float32), cible[idx].astype(np.float32), z0[idx].astype(np.float32)
        xv, yv, zv = xn[val], y[val], z0[val]
        pas, garde, sans_mieux = 0, None, 0
        for ep in range(60):
            lr = 2e-3 * 0.93**ep
            ordre = rng.permutation(len(idx))
            for k in range(0, len(ordre), 2048):
                q = ordre[k : k + 2048]
                xb = xa[q]
                h = xb @ u.T + c
                r = np.maximum(h, 0)
                p = 1 / (1 + np.exp(-(za[q] + r @ v + a[0] + xb @ a[1:])))
                e = (p - ya[q]) / len(q)
                gv = r.T @ e + 1e-4 * v
                gh = (e[:, None] * v) * (h > 0)
                gu, gc = gh.T @ xb + 1e-4 * u, gh.sum(0)
                ga = np.concatenate([[e.sum()], xb.T @ e])
                pas += 1
                for j, (w, gr) in enumerate(zip(params, (gu, gc, gv, ga))):
                    m1[j] = 0.9 * m1[j] + 0.1 * gr
                    m2[j] = 0.999 * m2[j] + 0.001 * gr * gr
                    w -= lr * (m1[j] / (1 - 0.9**pas)) / (np.sqrt(m2[j] / (1 - 0.999**pas)) + 1e-8)
            ev = perte(zv + np.maximum(xv @ u.T + c, 0) @ v + a[0] + xv @ a[1:], yv).mean()
            if garde is None or ev < garde[0] - 1e-6:
                garde, sans_mieux = (ev, [q.copy() for q in params], ep), 0
            else:
                sans_mieux += 1
                if sans_mieux >= 6:
                    break
        u, c, v, a = garde[1]
        print(f"  couche cachée {cachees} : perte mise de côté {garde[0]:.5f} (tour {garde[2] + 1}), {time.time() - t0:.0f} s")
        b[: D + 1] += a
        z = sortie_lin(b, xn, C) + np.maximum(xn @ u.T + c, 0) @ v
    return b, u, c, v, z0, z


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("lambda=")]
    lam = [float(a[7:]) for a in sys.argv[1:] if a.startswith("lambda=")]
    sortie, cachees, fichiers = args[0], int(args[1]), args[2:]
    t0 = time.time()
    d, noms = lire(fichiers)
    y = d["y"].astype(np.float64)
    x = d["x"].astype(np.float64)
    app, val, ctl = [(d["g"] % 10 == k) for k in (0, 7, 4)]
    app = ~(val | ctl)
    moy, ect = x[app].mean(0), x[app].std(0)
    ect[ect < 1e-6] = 1.0
    xn = (x - moy) / ect
    C = creuse(d["c"], len(noms))
    vues = np.asarray(abs(C[app]).sum(0)).ravel()
    print(f"{len(y)} positions, {len(np.unique(d['g']))} parties, {int((vues > 0).sum())} poids de carte vus, {time.time() - t0:.0f} s")

    b, u, c, v, z0, z = apprendre(xn, C, y, y, app, val, cachees, t0)
    for x_ in lam:
        cible = cibles_td(d["g"], y, 1 / (1 + np.exp(-z)), x_)
        print(f"  TD({x_}) : écart type de la cible à l'avis du modèle {np.std(cible - 1 / (1 + np.exp(-z))):.3f}, contre {np.std(y - 1 / (1 + np.exp(-z))):.3f} avec le gagnant")
        b, u, c, v, z0, z = apprendre(xn, C, cible, y, app, val, cachees, t0)
    zs = sortie_lin(logistique(xn[app], None, y[app], 1.0, 0.0), xn, None)

    g = d["g"][ctl]
    pc, p0, ps = perte(z[ctl], y[ctl]), perte(z0[ctl], y[ctl]), perte(zs[ctl], y[ctl])
    print(f"contrôle ({int(ctl.sum())} positions) : perte {pc.mean():.5f} ; régression seule {p0.mean():.5f} ; sans les cartes {ps.mean():.5f}")
    print("  écart à la version sans cartes ni couche : %.5f ± %.5f" % par_partie(pc - ps, g))

    w = b[1 : D + 1] / ect
    biais = b[0] - (b[1 : D + 1] * moy / ect).sum()
    f8 = lambda q: " ".join(f"{k:.6g}" for k in q)
    n = len(noms)
    with open(sortie, "w", encoding="utf8", newline="\n") as f:
        f.write(f"biais {biais:.6g}\nw {f8(w)}\n")
        f.write(f"moy {f8(moy)}\nect {f8(ect)}\n")
        if len(v):
            f.write("".join(f"u {f8(r)}\n" for r in u) + f"c {f8(c)}\nv {f8(v)}\n")
        for i, nom in enumerate(noms):
            j, m = b[D + 1 + i], b[D + 1 + n + i]
            if vues[i] >= 200 or vues[n + i] >= 200:
                f.write(f"carte\t{nom}\t{j if vues[i] >= 200 else 0:.4f}\t{m if vues[n + i] >= 200 else 0:.4f}\n")
    top = sorted(((b[D + 1 + i] / 0.037, nom) for i, nom in enumerate(noms) if vues[i] >= 1000), reverse=True)
    print("  en jeu, les mieux notées (points de note en plus de Might et coût) :", ", ".join(f"{q} {p:+.0f}" for p, q in top[:12]))
    print("  en jeu, les moins bien notées :", ", ".join(f"{q} {p:+.0f}" for p, q in top[-8:]))
    print(f"écrit : {sortie}, {time.time() - t0:.0f} s")


main()
