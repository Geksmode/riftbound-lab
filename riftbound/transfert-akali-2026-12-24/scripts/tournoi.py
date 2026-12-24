# 3 tours : chaque carte prend la place de 2 Guardian Angel + 1 Sterak's Gage (lovestorm + Ruined Monastery).
# R1 12 parties/adversaire/joueur -> 100 meilleures ; R2 30 -> 30 ; R3 100. Graines neuves a chaque tour. Regle fixee avant.
import subprocess,os,sys
from lib import *
B=R+'/rust/target/release/banc_deck'
O=(M8+";LeBlanc;Mordekaiser;Riven;Orianna").split(';'); RM=['Ruined Monastery','Threshold of the Gray','Void Gate']
D=[dict(d,battlefields=RM) for d in json.load(open('c1.json'))]
FORCE={"Irelia, Fervent x3","Cleave x3","Blood Rush x3","Stalwart Poro x3","Against the Odds x3"}
def rd(f):
    r=collections.defaultdict(dict)
    for d,a,g,c,s,t,b in lignes(f): r[d,a][g]=s
    return r
def tour(nom,ds,n,g):
    json.dump(ds,open(nom+'.json','w'),ensure_ascii=False); P=[]
    for j,p in (('g:1','4'),('g:0:mull3=0','3')):
        s='g1' if j=='g:1' else 'g0'
        P.append(subprocess.Popen(['nice','-n','5',B,nom+'.json',str(n),str(g),j,';'.join(O),f'{nom}_{s}.csv',p],env=dict(os.environ,RB_REFUS='1',RB_JOUEUR_A=j+(':' if j=='g:1' else ',')+'h_sortie=1'),stdout=subprocess.DEVNULL))
    assert all(p.wait()==0 for p in P)
    r=[rd(f'{nom}_{s}.csv') for s in('g1','g0')]; out=[]
    for d in ds:
        k=d['key']; q=[ms([v-x['base',o][gg] for gg,v in x[k,o].items()]) for x in r for o in O]
        out.append((sum(m for m,_ in q)/len(q)*100,sum(s*s for _,s in q)**.5/len(q)*100,k,[round((q[i][0]+q[i+len(O)][0])*50) for i in range(len(O))],[sum(m for m,_ in q[:len(O)])/len(O)*100,sum(m for m,_ in q[len(O):])/len(O)*100]))
    out.sort(reverse=True,key=lambda x:x[0]); json.dump(out,open(nom+'.res','w'),ensure_ascii=False); print(nom,len(ds),'listes, 1re :',out[0][:3],flush=True)
    return [x[2] for x in out]
def garde(ds,ordre,n):
    k=set(ordre[:n])|FORCE|{'base'}; return [d for d in ds if d['key'] in k]
if __name__=='__main__':
    manque=FORCE-{d['key'] for d in D}; assert not manque,manque
    v=valide(D[:1]); assert not any(v.values()),v
    o=tour('R1',D,12,401000000); d2=garde(D,o,100)
    o=tour('R2',d2,30,402000000); d3=garde(d2,o,30)
    tour('R3',d3,100,403000000)
