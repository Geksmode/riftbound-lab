"""Étape 0 du plan « IA par apprentissage » (docs/wiki/pages/ia-apprentissage.md) : l'évaluation actuelle prédit-elle
bien le gagnant, et un modèle plus riche ferait-il nettement mieux ?

    py -3 diag_valeur.py <données.jsonl> [--epochs 30] [--boot 1000]

Données : `RB_TEXEL_STATE=1 texel_gen <parties> <graine0> turn <sortie.jsonl>` (positions de début de tour, état
complet, gagnant final). Parties sans gagnant écartées. Découpage PAR PARTIE (comme Texel) : contrôle = graine % 5 == 4,
validation (arrêt de l'entraînement) = graine % 5 == 3, apprentissage = le reste. Chiffres sur le contrôle seulement.

Modèles (sortie = probabilité que le joueur actif gagne) :
  M0  évaluation actuelle `ai::evaluate` (poids Texel), recalibrée : sigmoïde(a * v + b)
  M1  logistique sur les 17 critères (nouveau réglage Texel sur ces données)
  M2  réseau (2 x 64) sur les 17 critères
  M3  logistique sur l'état enrichi (critères + cartes en main et en jeu, légendes)
  M4  réseau (2 x 64) sur l'état enrichi
Écart à M0 : différence de log-loss moyenne par partie du contrôle, ± erreur type par bootstrap des parties.
numpy + scipy seulement.
"""
import argparse
import json
import math
import sys
from collections import Counter

import numpy as np
import scipy.sparse as sp

# poids actuels de l'évaluation (ai::Ev::tuned, ordre de texel::KEYS)
KEYS = ["pts", "pts_hi", "bf", "fd", "hold_win", "unit0", "might", "cost", "on_bf", "card0", "card_e", "react", "rune",
        "leg_emp", "xp", "deck_low", "trick"]
W_NOW = dict(pts=6.859, pts_hi=10.36, bf=1.077, fd=5.353, hold_win=4.39, unit0=5.444, might=3.137, cost=0.4435,
             on_bf=-4.586, card0=-0.234, card_e=1.026, react=1.041, rune=6.602, leg_emp=2.0, xp=1.103, deck_low=3.0,
             trick=2.371)
MIN_CARD = int(__import__("os").environ.get("MIN_CARD", "20"))  # une carte vue moins souvent ne reçoit pas de colonne


def load(path):
    games = []
    with open(path, encoding="utf-8") as f:
        for line in f:
            g = json.loads(line)
            if g.get("winner") is None or "states" not in g:
                continue
            games.append(g)
    return games


def phase(t):
    return "tours 1-4" if t <= 4 else ("tours 5-9" if t <= 9 else "tours 10+")


def build(games):
    """Lignes : (partie, étiquette, v actuel, 17 critères, critères denses enrichis, sacs de cartes, situation)."""
    cnt = Counter()
    for g in games:
        for s in g["states"]:
            for p in s["p"]:
                cnt.update(p["hand"])
            cnt.update(u[0] for u in s["u"])
    vocab = sorted(c for c, n in cnt.items() if n >= MIN_CARD)
    vi = {c: i for i, c in enumerate(vocab)}
    legs = sorted({l for g in games for l in g["legends"]})
    li = {l: i for i, l in enumerate(legs)}
    V, L = len(vocab), len(legs)
    nsp = 4 * V + 2 * L
    gid, y, vnow, F17, D, sit = [], [], [], [], [], []
    rows_i, cols_i = [], []
    r = 0
    for gi, g in enumerate(games):
        for row, s in zip(g["rows"], g["states"]):
            t, me, cst, f = row[0], row[1], row[2], row[3:]
            gid.append(gi)
            y.append(1.0 if g["winner"] == me else 0.0)
            vnow.append(cst + sum(W_NOW[k] * x for k, x in zip(KEYS, f)))
            F17.append([cst] + list(f))
            d = [t]
            for side in (0, 1):
                p = s["p"][side]
                us = [u for u in s["u"] if u[1] == side]
                base = [u for u in us if u[2] == 0]
                bf = [u for u in us if u[2] > 0]
                d += [p["pts"], s["vic"] - p["pts"], p["runes"], p["ready"], p["deck"], p["xp"], int(p["emp"]),
                      len(p["hand"]), len(base), sum(u[3] for u in base), sum(u[4] for u in base),
                      len(bf), sum(u[3] for u in bf), sum(u[4] for u in bf),
                      sum(1 for c in s["bfc"] if c == side)]
                for c in p["hand"]:
                    if c in vi:
                        rows_i.append(r); cols_i.append(side * V + vi[c])
                for u in us:
                    if u[0] in vi:
                        rows_i.append(r); cols_i.append(2 * V + side * V + vi[u[0]])
                rows_i.append(r); cols_i.append(4 * V + side * L + li[p["leg"]])
            D.append(d)
            sc = s["p"][0]["pts"] - s["p"][1]["pts"]
            sit.append((phase(t), "en tête 2+" if sc >= 2 else ("mené 2+" if sc <= -2 else "serré")))
            r += 1
    S = sp.csr_matrix((np.ones(len(rows_i), np.float32), (rows_i, cols_i)), shape=(r, nsp))
    S.sum_duplicates()
    return (np.array(gid), np.array(y), np.array(vnow), np.array(F17, np.float64), np.array(D, np.float64), S, sit,
            V, L)


class Net:
    """Logistique (hidden=0) ou réseau à 2 couches cachées ; entrée dense standardisée + entrée creuse optionnelle."""

    def __init__(self, nd, ns, hidden, seed):
        rng = np.random.default_rng(seed)
        self.h = hidden
        o = hidden if hidden else 1
        self.Wd = rng.normal(0, 1 / math.sqrt(max(nd, 1)), (nd, o))
        self.Ws = rng.normal(0, 0.01, (ns, o)) if ns else None
        self.b1 = np.zeros(o)
        if hidden:
            self.W2 = rng.normal(0, 1 / math.sqrt(hidden), (hidden, hidden)); self.b2 = np.zeros(hidden)
            self.W3 = rng.normal(0, 1 / math.sqrt(hidden), (hidden, 1)); self.b3 = np.zeros(1)

    def params(self):
        ps = [self.Wd, self.b1] + ([self.Ws] if self.Ws is not None else [])
        if self.h:
            ps += [self.W2, self.b2, self.W3, self.b3]
        return ps

    def forward(self, Xd, Xs):
        z1 = Xd @ self.Wd + self.b1
        if self.Ws is not None:
            z1 = z1 + Xs @ self.Ws
        if not self.h:
            return z1[:, 0], None
        a1 = np.maximum(z1, 0); z2 = a1 @ self.W2 + self.b2; a2 = np.maximum(z2, 0)
        return (a2 @ self.W3 + self.b3)[:, 0], (z1, a1, z2, a2)

    def grads(self, Xd, Xs, y, l2):
        out, cache = self.forward(Xd, Xs)
        p = 1 / (1 + np.exp(-out))
        g = (p - y)[:, None] / len(y)
        if not self.h:
            gz1 = g
        else:
            z1, a1, z2, a2 = cache
            gW3 = a2.T @ g; gb3 = g.sum(0)
            ga2 = g @ self.W3.T * (z2 > 0)
            gW2 = a1.T @ ga2; gb2 = ga2.sum(0)
            gz1 = ga2 @ self.W2.T * (z1 > 0)
        gWd = Xd.T @ gz1 + l2 * self.Wd; gb1 = gz1.sum(0)
        gs = [gWd, gb1]
        if self.Ws is not None:
            gs.append(np.asarray(Xs.T @ gz1) + l2 * self.Ws)
        if self.h:
            gs += [gW2 + l2 * self.W2, gb2, gW3 + l2 * self.W3, gb3]
        return gs

    def prob(self, Xd, Xs):
        out, _ = self.forward(Xd, Xs)
        return 1 / (1 + np.exp(-np.clip(out, -30, 30)))


def train(Xd, Xs, y, tr, va, hidden, epochs, seed, l2=1e-4, lr=2e-3, bs=512):
    net = Net(Xd.shape[1], Xs.shape[1] if Xs is not None else 0, hidden, seed)
    ps = net.params(); m = [np.zeros_like(p) for p in ps]; v = [np.zeros_like(p) for p in ps]
    rng = np.random.default_rng(seed + 1)
    best, best_ps, k = 1e9, None, 0
    sub = lambda X, idx: None if X is None else X[idx]
    for ep in range(epochs):
        order = rng.permutation(tr)
        for i in range(0, len(order), bs):
            b = order[i:i + bs]
            gs = net.grads(Xd[b], sub(Xs, b), y[b], l2)
            k += 1
            for p, g_, mi, vi_ in zip(ps, gs, m, v):
                mi *= 0.9; mi += 0.1 * g_; vi_ *= 0.999; vi_ += 0.001 * g_ * g_
                p -= lr * (mi / (1 - 0.9 ** k)) / (np.sqrt(vi_ / (1 - 0.999 ** k)) + 1e-8)
        pv = net.prob(Xd[va], sub(Xs, va))
        ll = logloss(y[va], pv).mean()
        if ll < best - 1e-5:
            best, best_ps = ll, [p.copy() for p in ps]
    for p, bp in zip(ps, best_ps):
        p[...] = bp
    return net


def logloss(y, p):
    p = np.clip(p, 1e-7, 1 - 1e-7)
    return -(y * np.log(p) + (1 - y) * np.log(1 - p))


def per_game(gid, ll, idx):
    games = {}
    for i in idx:
        games.setdefault(gid[i], []).append(ll[i])
    ks = sorted(games)
    return ks, np.array([np.mean(games[k]) for k in ks])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("data"); ap.add_argument("--epochs", type=int, default=30); ap.add_argument("--boot", type=int, default=1000)
    a = ap.parse_args()
    games = load(a.data)
    seeds = np.array([g["seed"] for g in games])
    gid, y, vnow, F17, D, S, sit, V, L = build(games)
    gs = seeds[gid]
    te = np.where(gs % 5 == 4)[0]; va = np.where(gs % 5 == 3)[0]; tr = np.where(gs % 5 < 3)[0]
    print(f"{len(games)} parties avec gagnant, {len(y)} positions ; apprentissage {len(tr)}, validation {len(va)}, "
          f"contrôle {len(te)} ; {V} cartes et {L} légendes en colonnes")

    def std(X):
        mu, sd = X[tr].mean(0), X[tr].std(0) + 1e-9
        return (X - mu) / sd

    X0 = std(vnow[:, None]); X17 = std(F17); XD = std(np.hstack([F17, D]))
    probs = {}
    probs["M0 évaluation actuelle recalibrée"] = train(X0, None, y, tr, va, 0, a.epochs, 1).prob(X0[te], None)
    probs["M1 logistique, 17 critères"] = train(X17, None, y, tr, va, 0, a.epochs, 2).prob(X17[te], None)
    probs["M2 réseau, 17 critères"] = train(X17, None, y, tr, va, 64, a.epochs, 3).prob(X17[te], None)
    probs["M3 logistique, état enrichi"] = train(XD, S, y, tr, va, 0, a.epochs, 4).prob(XD[te], S[te])
    probs["M4 réseau, état enrichi"] = train(XD, S, y, tr, va, 64, a.epochs, 5).prob(XD[te], S[te])
    # Part due au seul affrontement des légendes (constant dans une recherche, donc inutile pour choisir un coup)
    SL, SC = S[:, 4 * V:].tocsr(), S[:, :4 * V].tocsr()
    probs["M5 actuelle + légendes seules"] = train(X0, SL, y, tr, va, 0, a.epochs, 6).prob(X0[te], SL[te])
    probs["M6 logistique enrichie sans légendes"] = train(XD, SC, y, tr, va, 0, a.epochs, 7).prob(XD[te], SC[te])

    rng = np.random.default_rng(7)
    lls = {k: logloss(y[te], p) for k, p in probs.items()}
    gte = gid[te]
    _, base = per_game(gte, lls["M0 évaluation actuelle recalibrée"], range(len(te)))
    print("\nContrôle (log-loss par position ; écart à M0 par partie, ± erreur type bootstrap ; négatif = mieux)")
    for k, ll in lls.items():
        _, pg = per_game(gte, ll, range(len(te)))
        d = pg - base
        bs = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(a.boot)]
        acc = ((probs[k] > 0.5) == (y[te] > 0.5)).mean()
        print(f"  {k:36s} log-loss {ll.mean():.4f}  précision {acc:.3f}  écart {d.mean():+.4f} ± {np.std(bs):.4f}")
    _, b5 = per_game(gte, lls["M5 actuelle + légendes seules"], range(len(te)))
    _, p3 = per_game(gte, lls["M3 logistique, état enrichi"], range(len(te)))
    d = p3 - b5
    bs = [d[rng.integers(0, len(d), len(d))].mean() for _ in range(a.boot)]
    print(f"\n  Gain utile à la recherche (M3 - M5, légendes retirées du gain) : {d.mean():+.4f} ± {np.std(bs):.4f}")
    print("\nPar situation (log-loss, contrôle) : M0 / meilleur modèle enrichi M4")
    m0, m4 = lls["M0 évaluation actuelle recalibrée"], lls["M4 réseau, état enrichi"]
    for dim in (0, 1):
        for val in sorted({sit[i][dim] for i in te}):
            idx = [j for j, i in enumerate(te) if sit[i][dim] == val]
            print(f"  {val:12s} n={len(idx):6d}  M0 {m0[idx].mean():.4f}  M4 {m4[idx].mean():.4f}  écart {m4[idx].mean() - m0[idx].mean():+.4f}")


if __name__ == "__main__":
    sys.exit(main())
