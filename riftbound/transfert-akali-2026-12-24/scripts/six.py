import sys
from lib import *
O=(M8+";LeBlanc;Mordekaiser;Riven;Orianna").split(';')
def rd(f):
    r=collections.defaultdict(dict)
    for d,a,g,c,s,t,b in lignes(f): r[d,a][g]=s
    return r
P=sys.argv[1]; r1,r2=rd(P+'_g1.csv'),rd(P+'_g0.csv'); ds=list(dict.fromkeys(d for d,_ in r1))
for ref in sys.argv[2:]:
    print('réf',ref,'|',' '.join(o[:4] for o in O))
    for d in ds:
        q=[[ms([v-r[ref,o][g] for g,v in r[d,o].items()]) for o in O] for r in (r1,r2)]
        f=q[0]+q[1]; n=len(O); m=sum(x for x,_ in f)/len(f)*100; s=sum(x*x for _,x in f)**.5/len(f)*100
        print(f"{d:20} {m:+.1f} ±{s:.1f} (appris {sum(x for x,_ in q[0])/n*100:+.1f} sans {sum(x for x,_ in q[1])/n*100:+.1f}) | "+' '.join('%+4.0f'%((q[0][i][0]+q[1][i][0])*50) for i in range(n)))
