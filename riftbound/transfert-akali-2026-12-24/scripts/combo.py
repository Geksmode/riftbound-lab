# Etape A : tri des 281 cartes et 724 combos au niveau 8 allege. Regle fixee avant lecture :
#  - places liberees : -2 de chacune des 4 cartes dont le retrait coute le moins (n9) et -1 Sterak's Gage = 9 places
#  - 7 listes par combo : combo (3+3) + une 3e carte (3), choisie parmi les cartes les moins vues ; 1 partie par adversaire et par liste
#  - moteur 78ef1774ab (T-09) avec sa table de mulligan qui connait toutes les cartes
import os,random,time
from e4 import *
from syn import P,SOLO
RM=['Ruined Monastery','Threshold of the Gray','Void Gate']
BIN=R+'/rust/target/release/banc_deck'
J='niv8@plan=leg1,n=1,turn_w=3,rep=0,react_n=1,react_mix=0'
ENV=dict(os.environ,RB_REFUS='1',RB_JOUEUR_A=J+',h_sortie=1',RB_MULLIGAN=N+'../moteur/mull_2.txt')
def stop(): assert not any(os.path.exists(p) for p in(os.path.expanduser('~/.claude/STOP.flag'),R+'/STOP.flag')),'STOP'
def joue(f,n,g,out,proc='4',b=BIN,env=ENV):
    stop(); subprocess.run(['nice','-n','5',b,f,str(n),str(g),J,M8,out,proc],env=env,stdout=subprocess.DEVNULL,check=True)
def faibles():
    o=[x for x in bilan(lire('n8/leger2.csv'),'base') if x[0].startswith('-2 ')]
    return [x[0][3:] for x in sorted(o,key=lambda x:-x[3])[:4]]
def liste(key,cartes,f):
    """retire les places faibles, met chaque carte de `cartes` a 3 exemplaires, complete avec les cartes retirees"""
    b=list(B0['main']); out=[c for c in f for _ in (0,1)]+[ST]
    for c in out: b.remove(c)
    for c in cartes: b+=[c]*(3-b.count(c)-(c==B0['champion']))
    k=0
    while len(b)<len(B0['main']):
        c=out[::-1][k]; k+=1
        if b.count(c)<3: b.append(c)
    assert len(b)==len(B0['main']),(key,len(b))
    return dict(B0,main=sorted(b),key=key,battlefields=RM)
def plan(f):
    rnd=random.Random(20261224); vu=collections.Counter(); ls=[]
    pairs=[p for _ in range(7) for p in rnd.sample(sorted(P),len(P))]
    for p in pairs:
        for c in p: vu[c]+=1
    for i,p in enumerate(pairs):
        m=min(vu[c] for c in SOLO if c not in p); t=rnd.choice([c for c in SOLO if c not in p and vu[c]==m]); vu[t]+=1
        ls.append((f'{i:05d}',p+(t,)))
    return ls,vu
if __name__=='__main__':
    f=['Scuttle Crab','Guardian Angel','Lonely Poro','Shuriken Flip']   # lu dans n9 ; controle « forte » deja fait (cb/f.csv)
    ls,vu=plan(f); json.dump(ls,open('cb/plan.json','w'),ensure_ascii=False); D=[liste(k,c,f) for k,c in ls]
    v=valide(D); bad={k:x for k,x in v.items() if x}; print(len(D),'listes, illegales :',len(bad),list(bad.items())[:3],'| vues par carte',min(vu[c] for c in SOLO),max(vu.values()),flush=True)
    D=[d for d in D if d['key'] not in bad]
    for i in range(0,len(D),100):
        o=f'cb/A{i:05d}.csv'   # reprise : lot deja complet (les 15 premiers viennent du Mac, moteur 78ef1774ab, memes parties)
        if os.path.exists(o) and sum(1 for _ in open(o))==1+8*len(D[i:i+100]): continue
        json.dump(D[i:i+100],open('cb/lot.json','w'),ensure_ascii=False); joue('cb/lot.json',1,407000000+i*10,f'cb/A{i:05d}.csv')
    print('FINI',flush=True)
