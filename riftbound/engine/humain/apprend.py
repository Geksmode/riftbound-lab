"""Mini-Maia : préférences des humains (logit conditionnel) apprises sur un lot de replays, jugées sur un autre jamais vu.
  python riftbound/engine/humain/apprend.py <appris.jsonl> <juges.jsonl> <distance max> <poids actuels.json> [sortie.json]
Fichiers : outil `prefs`. Sortie : poids réappris sur les deux lots, dans l'ordre de `ai::humain::POIDS`."""
import json, sys
import numpy as np
W0 = json.load(open(sys.argv[4])) if len(sys.argv) > 4 else {}
DM = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
def lis(f):
    L = open(f, encoding='utf-8').read().strip().split('\n'); K = json.loads(L[0])['cles']; D = [json.loads(x) for x in L[1:]]
    return K, [d for d in D if d['dist'] <= DM and d['n'] >= 3], len(D)
K, A, na = lis(sys.argv[1]); _, B, nb = lis(sys.argv[2])
print(f"novembre : {len(A)} tours sur {na} chargés ; décembre : {len(B)} sur {nb} (distance <= {DM})")
CLES = ["pts", "bf", "unit0", "might", "cost", "on_bf", "card0", "card_e", "react", "rune", "trick"]
KP = CLES + K[K.index("runes_pretes"):]; IX = [K.index(k) for k in KP]; TOUT = K; K = KP
X = lambda D: [np.array(d['x'], float)[:, IX] for d in D]
XA, XB = X(A), X(B); hA = [d['h'] for d in A]; hB = [d['h'] for d in B]
S = np.concatenate([x - x.mean(0) for x in XA]).std(0); S[S < 1e-9] = 1
w0 = np.array([W0.get(k, 0.0) for k in K])
def ll(xs, hs, f):
    L, T, R = [], [], []
    for x, h in zip(xs, hs):
        s = f(x); s = s - s.max(); p = np.exp(s); p /= p.sum(); L.append(-np.log(p[h] + 1e-12)); T.append(float(s[h] >= s.max() - 1e-9) / max(1, (s >= s.max() - 1e-9).sum())); R.append((s > s[h]).mean())
    return np.array(L), np.array(T), np.array(R)
def fit(xs, hs, lam, base=None):
    d = xs[0].shape[1] + (1 if base is not None else 0); b = np.zeros(d)
    Z = [np.column_stack([x / S, (x @ base)[:, None] / 10]) if base is not None else x / S for x in xs]
    for it in range(60):
        g = -lam * b; H = lam * np.eye(d)
        for z, h in zip(Z, hs):
            s = z @ b; s -= s.max(); p = np.exp(s); p /= p.sum(); m = p @ z; g += z[h] - m; H += (z * p[:, None]).T @ z - np.outer(m, m)
        st = np.linalg.solve(H, g); n = np.abs(st).max(); b += st * min(1, 1 / n) if n > 0 else 0
        if n < 1e-6: break
    return b
def ec(a): return f"{a.mean():.3f} ± {a.std(ddof=1) / len(a) ** .5:.3f}"
u = np.array([np.log(len(x)) for x in XB]); h0 = np.mean([1 / len(x) for x in XB])
print(f"hasard            : log-loss {u.mean():.3f}, 1er choix {h0:.3f}")
T = [t for t in (0.02, .05, .1, .2, .4)]
best = min(T, key=lambda t: ll(XA, hA, lambda x: t * (x @ w0))[0].mean()) if w0.any() else 0
if w0.any():
    l0, t0, r0 = ll(XB, hB, lambda x: best * (x @ w0)); print(f"note actuelle     : log-loss {ec(l0)}, 1er choix {ec(t0)}, rang {ec(r0)} (échelle {best})")
gr = np.array([hash(d['id']) % 5 for d in A]); lams = (1, 3, 10, 30, 100); cv = {}
for lam in lams:
    s = 0
    for k in range(5):
        tr = [i for i in range(len(A)) if gr[i] != k]; te = [i for i in range(len(A)) if gr[i] == k]
        b = fit([XA[i] for i in tr], [hA[i] for i in tr], lam); s += ll([XA[i] for i in te], [hA[i] for i in te], lambda x: x / S @ b)[0].sum()
    cv[lam] = s / len(A)
lam = min(cv, key=cv.get); b = fit(XA, hA, lam); l1, t1, r1 = ll(XB, hB, lambda x: x / S @ b)
print(f"préférences       : log-loss {ec(l1)}, 1er choix {ec(t1)}, rang {ec(r1)} (rappel {lam})")
if w0.any(): print(f"écart apparié     : log-loss {ec(l1 - l0)}, 1er choix {ec(t1 - t0)}")
rng = np.random.default_rng(1); G = sorted(set(d['id'] for d in A)); BS = []
for _ in range(60):
    pick = rng.choice(G, len(G)); idx = [i for q in pick for i in range(len(A)) if A[i]['id'] == q]; BS.append(fit([XA[i] for i in idx], [hA[i] for i in idx], lam) / S)
sd = np.std(BS, 0); w = b / S
for i in np.argsort(-np.abs(w / (sd + 1e-9))): print(f"  {K[i]:14s} {w[i]:+.3f} ± {sd[i]:.3f}   (note actuelle {w0[i]:+.2f})")
XT = XA + XB; hT = hA + hB; bt = fit(XT, hT, lam) / S
print('POIDS =', '[' + ', '.join(f'{v:.4f}' for v in bt) + ']')
if len(sys.argv) > 5: json.dump(dict(zip(K, map(float, bt))), open(sys.argv[5], 'w'), indent=1)
