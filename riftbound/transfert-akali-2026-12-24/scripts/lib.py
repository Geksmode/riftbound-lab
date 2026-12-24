import json,re,csv,math,collections,subprocess,sys
import os
N=os.path.dirname(os.path.abspath(__file__))+'/'
R=subprocess.run(['git','-C',N,'rev-parse','--show-toplevel'],capture_output=True,text=True,check=True).stdout.strip()
os.chdir(N)
M8="Vex;Evelynn;Nasus;Kai'Sa;Lillia;Rengar;Diana;Irelia"
CARDS={r['name']:r for r in csv.DictReader(open(R+'/riftbound/cards/cards_unique.csv',encoding='utf-8'))}
def raw(p):
    d=collections.defaultdict(list); s=None
    for l in open(p,encoding='utf-8'):
        l=l.strip()
        if l.startswith('['): s=l.strip('[]')
        elif l and l[0]!='#':
            q,n=l.split(' ',1); d[s]+= [n]*int(q)
    return dict(legend=d['legend'][0],champion=d['champion'][0],main=d['main'],runes=[x.replace(' Rune','') for x in d['runes']],battlefields=d['battlefields'],sideboard=d['sideboard'])
BASE=raw(R+'/riftbound/decks/raw/akali_lovestorm_manila-showdown_6th.txt')
def var(key,moins={},plus={},base=BASE,**k):
    m=list(base['main'])
    for c,q in moins.items():
        for _ in range(q): m.remove(c)
    for c,q in plus.items(): m+=[c]*q
    d=dict(base,main=sorted(m),key=key,**k)
    return d
def valide(ds):
    json.dump(ds,open(N+'_v.json','w'),ensure_ascii=False)
    o=subprocess.run([R+'/rust/target/release/check_decks',N+'_v.json'],capture_output=True,text=True,check=True).stdout
    return dict(l.split('\t') for l in o.rstrip('\n').split('\n'))
def lire(*fs):
    """{(deck,adv):{graine:score}}"""
    r=collections.defaultdict(dict); vers=set()
    for f in fs:
        for l in open(f):
            if l[0]=='#': vers.add(l.split()[1]); continue
            p=l.rstrip('\n').rsplit(',',7)
            if len(p)<8 or p[4]=='': continue
            r[p[0],p[1]][int(p[2])]=float(p[4])
    assert len(vers)==1,vers
    return r
def ms(x):
    n=len(x); m=sum(x)/n
    return m,(sum((v-m)**2 for v in x)/(n-1)/n)**.5 if n>1 else float('nan')
def bilan(r,ref='base',advs=None):
    ds=[]; 
    for d,_ in r: 
        if d not in ds: ds.append(d)
    advs=advs or [a for a in M8.split(';')]
    out=[]
    for d in ds:
        # moyenne simple des 8 adversaires, ecart apparie graine par graine
        mm=[ms(list(r[d,a].values())) for a in advs]
        m=sum(x[0] for x in mm)/len(mm); se=sum(x[1]**2 for x in mm)**.5/len(mm)
        ee=[ms([v-r[ref,a][g] for g,v in r[d,a].items() if g in r[ref,a]]) for a in advs] if ref in ds else [(0,0)]*len(advs)
        e=sum(x[0] for x in ee)/len(ee); es=sum(x[1]**2 for x in ee)**.5/len(ee)
        out.append((d,100*m,100*se,100*e,100*es,[100*x[0] for x in mm],[100*x[0] for x in ee]))
    return out
def montre(o,tri=True,k=99):
    if tri: o=sorted(o,key=lambda x:-x[3])
    for d,m,s,e,es,mm,_ in o[:k]: print(f"{d:44} {m:5.1f} ±{s:.1f} | {e:+5.1f} ±{es:.1f} z={e/es if es else 0:+.1f} | "+' '.join(f'{x:3.0f}' for x in mm))
_L=re.compile(r"^(.*),("+M8.replace(';','|')+r"|LeBlanc|Mordekaiser|Riven|Orianna),(\d+),([01]),([\d.]*),(\d+),(.*)$")
_B=sorted((r['name'] for r in CARDS.values() if r['type']=='Battlefield'),key=len,reverse=True)
def lignes(f):
    """(deck,adv,graine,commence,score,tours,bf) ; refuse toute ligne illisible"""
    for l in open(f):
        if l[0]=='#': continue
        m=_L.match(l.rstrip('\n')); assert m,l
        if m[5]=='': continue
        b=next(x for x in _B if m[7].startswith(x+','))
        yield m[1],m[2],int(m[3]),int(m[4]),float(m[5]),int(m[6]),b
def lire(*fs):
    r=collections.defaultdict(dict)
    assert len({open(f).readline().split()[1] for f in fs})==1
    for f in fs:
        for d,a,g,c,s,t,b in lignes(f): r[d,a][g]=s
    return r
