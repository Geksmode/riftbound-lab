#!/usr/bin/env python3
"""Poids de l'évaluation appris à l'instant où le niveau 8 note (mode `fin` de `texel_gen`, 2026-12-22).

  fit_fin.py <apprentissage.jsonl>... [--transfert <autre.jsonl>] [--boot 200] [--json sortie.json]

Même méthode que `texel_fit` (rust/src/outils/texel.rs) : K et b des poids actuels ajustés d'abord, puis Newton avec rappel
vers les poids actuels, force du rappel choisie par validation croisée PAR PARTIE, contrôle = graines % 5 == 4, bootstrap par
partie. K reste celui des poids actuels : un point de note vaut toujours la même chose en chances de gagner.
Modèles : `sym` (les 17 poids, comme aujourd'hui) et `trait` (un jeu pour le joueur dont c'est le tour, un pour l'autre).
Gains en log-loss par position, erreur type par rééchantillonnage des parties (négatif = mieux que les poids actuels).
"""
import argparse, json
import numpy as np

KEYS = "pts pts_hi bf fd hold_win unit0 might cost on_bf card0 card_e react rune leg_emp xp deck_low trick".split()
ACTUEL = np.array([6.859, 10.36, 1.077, 5.353, 4.39, 5.444, 3.137, .4435, -4.586, -.234, 1.026, 1.041, 6.602, 2.0, 1.103, 3.0, 2.371])
LAMS = [0, 1, 3, 10, 30, 100, 300, 1000]
MIN = 300  # parties où le critère est non nul


def charge(paths):
    """Une ligne par position : graine, étiquette, constante, critères de celui qui note, de l'autre, trait (1 = à lui de jouer)."""
    s, y, c, fm, fo, tr, eng = [], [], [], [], [], [], set()
    for p in paths:
        for l in open(p):
            r = json.loads(l)
            eng.add(r["engine"])
            for row, co in zip(r["rows"], r["cotes"]):
                me, w = row[1], r["winner"]
                s.append(r["seed"]); y.append(.5 if w not in (0, 1) else float(w == me))
                c.append(co[1] - co[19]); fm.append(co[2:19]); fo.append(co[20:37]); tr.append(float(co[0] == me))
                assert np.allclose(np.subtract(co[2:19], co[20:37]), row[3:])
    assert len(eng) == 1, f"plusieurs versions du moteur : {eng}"
    return dict(s=np.array(s), y=np.array(y), c=np.array(c), fm=np.array(fm), fo=np.array(fo), t=np.array(tr), eng=eng.pop())


def pris(d, m):
    return {k: (v if k == "eng" else v[m]) for k, v in d.items()}


def ll(y, z):
    return np.logaddexp(0, z) - y * z


def newton(X, y, off, prior, pen, x0=None, it=40, poids=None):
    x = (prior if x0 is None else x0).copy()
    q = np.ones(len(y)) if poids is None else poids
    obj = lambda v: (q * ll(y, off + X @ v)).sum() + (pen * (v - prior) ** 2).sum()
    for _ in range(it):
        p = 1 / (1 + np.exp(-(off + X @ x)))
        g = X.T @ (q * (p - y)) + 2 * pen * (x - prior)
        H = (X * (q * p * (1 - p))[:, None]).T @ X + np.diag(2 * pen + 1e-9)
        st, t, f0 = np.linalg.solve(H, g), 1.0, obj(x)
        while obj(x - t * st) > f0 + 1e-12 and t > 1e-6:
            t /= 2
        x = x - t * st
        if np.abs(t * st).max() < 1e-9:
            break
    return x


def dessin(d, modele, K, libre):
    """(X, décalage, poids de rappel) ; colonne 0 = b."""
    f = d["fm"] - d["fo"]
    off = K * (d["c"] + f[:, ~libre] @ ACTUEL[~libre])
    un = np.ones((len(f), 1))
    if modele == "sym":
        return np.hstack([un, f[:, libre]]), off, np.r_[0, K * ACTUEL[libre]]
    sg = np.where(d["t"] == 1, .5, -.5)[:, None]  # écart (poids du joueur actif) - (poids de l'autre)
    dif = (d["fm"] + d["fo"]) * sg
    return np.hstack([un, sg, f[:, libre], dif[:, libre]]), off, np.r_[0, 0, K * ACTUEL[libre], np.zeros(libre.sum())]


def ajuste(d, modele, K, libre, lam, sd, x0=None, poids=None):
    X, off, prior = dessin(d, modele, K, libre)
    n0 = 1 if modele == "sym" else 2
    s2 = np.tile(sd[libre] ** 2, 1 if modele == "sym" else 2)
    pen = np.r_[np.zeros(n0), lam * s2]
    if modele != "sym":
        pen[1] = 1e-3  # b et trait sont confondus sans tour supplémentaire
    return newton(X, d["y"], off, prior, pen, x0, poids=poids)


def boot_parties(d, vals, n=2000, graine=1):
    """moyenne par position et erreur type, parties rééchantillonnées"""
    _, inv = np.unique(d["s"], return_inverse=True)
    S, N = np.bincount(inv, vals), np.bincount(inv)
    r = np.random.default_rng(graine)
    ix = r.integers(0, len(N), (n, len(N)))
    return vals.mean(), (S[ix].sum(1) / N[ix].sum(1)).std(ddof=1), len(N)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("donnees", nargs="+"); a.add_argument("--transfert"); a.add_argument("--boot", type=int, default=200); a.add_argument("--json")
    a = a.parse_args()
    d = charge(a.donnees)
    tr, te = pris(d, d["s"] % 5 != 4), pris(d, d["s"] % 5 == 4)
    ftr = tr["fm"] - tr["fo"]
    sd = ftr.std(0); sd[sd == 0] = 1
    libre = np.array([len(np.unique(tr["s"][ftr[:, i] != 0])) >= MIN for i in range(17)])
    base = lambda e: np.c_[np.ones(len(e["y"])), e["c"] + (e["fm"] - e["fo"]) @ ACTUEL]
    b0, K = newton(base(tr), tr["y"], np.zeros(len(tr["y"])), np.array([0, .01]), np.zeros(2))
    print(f"moteur {d['eng']} ; {len(np.unique(d['s']))} parties, {len(d['y'])} positions ; contrôle {len(np.unique(te['s']))} parties")
    zb = base(te) @ [b0, K]
    print(f"actuels recalibrés : K {K:.5f} b {b0:+.3f} ; log-loss contrôle {ll(te['y'], zb).mean():.5f} ; gardés (rares) : {[k for k, l in zip(KEYS, libre) if not l]}")
    lots = [("contrôle", te, zb)]
    if a.transfert:
        u = charge([a.transfert])
        bu = newton(base(u), u["y"], np.zeros(len(u["y"])), np.array([0, K]), np.zeros(2))
        print(f"transfert : {len(np.unique(u['s']))} parties, moteur {u['eng']} ; poids actuels recalibrés sur ce lot : K {bu[1]:.5f} ; log-loss {ll(u['y'], base(u) @ bu).mean():.5f}")
        lots.append(("transfert", u, base(u) @ [b0, K]))
    res = {"donnees": a.donnees, "moteur": d["eng"], "K": K, "b": b0}
    for mod in ("sym", "trait"):
        cv = []
        for lam in LAMS:
            t = 0
            for f in range(4):
                A, B = pris(tr, tr["s"] % 5 != f), pris(tr, tr["s"] % 5 == f)
                x = ajuste(A, mod, K, libre, lam, sd)
                X, off, _ = dessin(B, mod, K, libre)
                t += ll(B["y"], off + X @ x).sum()
            cv.append(t / len(tr["y"]))
        lam = LAMS[int(np.argmin(cv))]
        x = ajuste(tr, mod, K, libre, lam, sd)
        print(f"\n== {mod} : rappel {lam} (validation croisée {' '.join(f'{v:.5f}' for v in cv)})")
        for nom, e, z0 in lots:
            X, off, _ = dessin(e, mod, K, libre)
            m, se, n = boot_parties(e, ll(e["y"], off + X @ x) - ll(e["y"], z0))
            print(f"  {nom} : écart de log-loss {m:+.5f} ± {se:.5f} ({n} parties, {m / se:+.1f} é.-t.)")
            res[f"{mod}_{nom}"] = [m, se, n]
        g, inv = np.unique(tr["s"], return_inverse=True)
        r = np.random.default_rng(7000)
        bs = np.array([ajuste(tr, mod, K, libre, lam, sd, x, np.bincount(r.integers(0, len(g), len(g)), minlength=len(g))[inv].astype(float)) for _ in range(a.boot)])
        se = bs.std(0, ddof=1) / K
        w, n0 = x / K, 1 if mod == "sym" else 2
        L = int(libre.sum())
        for j, i in enumerate(np.where(libre)[0]):
            t = f"  {KEYS[i]:<9} {ACTUEL[i]:>7.3f} -> {w[n0 + j]:>7.3f} ± {se[n0 + j]:.3f}"
            if mod == "trait":
                t += f"   actif - autre {w[n0 + L + j]:>+7.3f} ± {se[n0 + L + j]:.3f}"
            print(t)
        res[mod] = {"lam": lam, "w": w.tolist(), "se": se.tolist(), "libre": [KEYS[i] for i in np.where(libre)[0]]}
    if a.json:
        json.dump(res, open(a.json, "w"), indent=1)


if __name__ == "__main__":
    main()
