# Analyse de l'etape A. Ecrite avant de lire les resultats, essayee sur des parties inventees (python3 fit.py essai).
# score - moyenne du lot sur la meme graine = somme des effets des 3 cartes + effet propre du combo ; effets retrecis (bayes empirique).
import glob,random
import numpy as np
from lib import *
from syn import P,SOLO
def ajuste(plan,val):
    """val : {liste: {graine: score}} -> effets cartes, effets combos, (tau carte, tau combo, sigma)"""
    cs=sorted({c for v in plan.values() for c in v}); ps=sorted(P); ic={c:i for i,c in enumerate(cs)}; ip={p:i+len(cs) for i,p in enumerate(ps)}
    par=collections.defaultdict(list)
    for k,d in val.items():
        for g,s in d.items(): par[int(k)//100,g].append((k,s))
    y=collections.defaultdict(list)
    for v in par.values():
        m=sum(s for _,s in v)/len(v)
        for k,s in v: y[k].append((s-m)*(len(v)/(len(v)-1))**.5)
    ks=sorted(y); Y=np.array([np.mean(y[k]) for k in ks]); n=np.array([len(y[k]) for k in ks],float)
    X=np.zeros((len(ks),len(cs)+len(ps)))
    for i,k in enumerate(ks):
        t=plan[k]
        for c in t: X[i,ic[c]]=1
        for a in range(3):
            for b in range(a):
                q=ip.get(tuple(sorted((t[a],t[b]))))
                if q is not None: X[i,q]=1
    s2=np.mean([np.var(v,ddof=1) for v in y.values() if len(v)>1]); w=n/s2
    tc,tp=.03**2,.03**2; nc=len(cs)
    for _ in range(300):   # EM : variance des effets
        D=np.r_[np.full(nc,1/tc),np.full(len(ps),1/tp)]; C=np.linalg.inv((X.T*w)@X+np.diag(D)); b=C@(X.T@(w*Y)); d=np.diag(C)
        a,z=np.mean(b[:nc]**2+d[:nc]),np.mean(b[nc:]**2+d[nc:])
        if abs(a-tc)+abs(z-tp)<1e-8: break
        tc,tp=a,z
    return cs,ps,b,C,(tc**.5,tp**.5,s2**.5),ic,ip
def rapport(plan,val,k=40):
    cs,ps,b,C,t,ic,ip=ajuste(plan,val); print('ecart type des effets : carte %.1f, combo %.1f ; bruit d une partie %.0f'%tuple(100*x for x in t))
    S=sorted(((100*b[i],100*C[i,i]**.5,c) for c,i in ic.items()),reverse=True); T=[]
    for p,i in ip.items():
        u=[ic[p[0]],ic[p[1]],i]; T.append((100*b[u].sum(),100*C[np.ix_(u,u)].sum()**.5,p,P[p],100*b[i]))
    T.sort(reverse=True,key=lambda x:x[0]); return S,T
if __name__=='__main__':
    ls=[(f'{i:05d}',None) for i in range(5068)]
    if sys.argv[1:]==['essai']:
        import combo; ls,_=combo.plan([]); plan=dict(ls); r=random.Random(1); vc={c:r.gauss(0,.03) for c in SOLO+BASE['main']}; vp={p:r.gauss(0,.02) for p in P}
        val={k:{(int(k)//100*10+o):float(r.random()<.45+sum(vc[c] for c in t)+sum(vp.get(tuple(sorted((x,z))),0) for x,z in((t[0],t[1]),(t[0],t[2]),(t[1],t[2])))) for o in range(8)} for k,t in ls}
        S,T=rapport(plan,val); print('correlation cartes %.2f combos %.2f'%(np.corrcoef([x[0] for x in S],[vc[x[2]] for x in S])[0,1],np.corrcoef([x[0] for x in T],[vc[x[2][0]]+vc[x[2][1]]+vp[x[2]] for x in T])[0,1]))
        v=sorted(T,key=lambda x:-(vc[x[2][0]]+vc[x[2][1]]+vp[x[2]]))[:20]; top={x[2] for x in T[:150]}; print('vrais 20 meilleurs combos retrouves dans les 150 premiers :',sum(x[2] in top for x in v))
    else:
        plan={k:tuple(c) for k,c in json.load(open('cb/plan.json'))}; val={}
        for f in sorted(glob.glob('cb/A?????.csv')):
            for (d,a),g in lire(f).items(): val.setdefault(d,{}).update(g)
        S,T=rapport(plan,val); json.dump([S,T],open('cb/A.res','w'),ensure_ascii=False)
        for x in S[:40]: print('%+.1f ± %.1f %s'%x)
        print('...'); [print('%+.1f ± %.1f %s'%x) for x in S[-10:]]
        for x in T[:60]: print('%+.1f ± %.1f %s [%s] combo %+.1f'%(x[0],x[1],' + '.join(x[2]),x[3],x[4]))
