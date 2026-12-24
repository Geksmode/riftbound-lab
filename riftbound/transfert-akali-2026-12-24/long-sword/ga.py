import glob,re,collections
Z=collections.Counter();O=[];U=[];tours=0;pose=0
for f in sorted(glob.glob('g1/*.tours'),key=lambda x:int(re.findall(r'(\d+)\.t',x)[0])):
    i=int(re.findall(r'(\d+)\.t',f)[0]);T=None
    for l in open(f):
        p=l.rstrip('\n').split('|')
        if p[0]=='T':
            tours+=1;T=dict(n=int(p[1]),turn=int(p[2]),pts=p[3],occ=int(p[-4]),main=int(p[-3]),jeu=p[-2],i=i,q=[]);O.append(T)
        elif p[0]=='Q': T['q'].append((int(p[3]),p[5]));U.append((i,int(p[2]),int(p[3]),p[5]))
        elif p[0]=='Z': Z[p[1]]+=1
        elif p[0]=='W': W=(p[1],p[2])
if __name__=='__main__':
    print('tours',tours,'copies par zone finale',dict(Z))
    oc=[t for t in O if t['occ']]
    print('occasions',len(oc),'main',sum(t['occ']==1 for t in oc),'jeu',sum(t['occ']==2 for t in oc),'parties',len({t['i'] for t in oc}))
    fa=[t for t in oc if any(q[0]==2 for q in t['q'])]
    print('occasions ou l IA equipe ce tour',len(fa),'pose seulement',sum(1 for t in oc if t['q'] and t not in fa))
    print('tours avec usage hors occasion',sum(1 for t in O if t['q'] and not t['occ']))
    print('poses',sum(u[2]==1 for u in U),'equipements',sum(u[2]==2 for u in U)); print(collections.Counter(u[3] for u in U if u[2]==2))
    print('tours avec GA en main au debut',sum(t['main']>0 for t in O),'tours avec GA en jeu non attachee',sum('n' in t['jeu'] for t in O))
    pt=collections.defaultdict(list)
    for u in U: pt[(u[0],u[1])].append(u[2])
    print('tours de pose sans equiper',sum(1 in v and 2 not in v for v in pt.values()),'pose+equipe',sum(1 in v and 2 in v for v in pt.values()),'equipe seul',sum(1 not in v for v in pt.values()))
    print('tour de pose',sorted(u[1] for u in U if u[2]==1))
    # sauvetages : uid de nos GA
    sv=collections.Counter();mort=0
    for i in range(48):
        t=open(f'g1/{i}.txt').read().splitlines();mien=set()
        for a,l in enumerate(t):
            m=re.search(r'P0 activates Guardian Angel: Equip',l)
            if m:
                for b in t[a:a+12]:
                    k=re.search(r'(Guardian Angel#\d+) attached to (.*)',b)
                    if k: mien.add(k[1]);break
            if 'Guardian Angel replaces the death of' in l:
                nx=' '.join(t[a:a+4]); g=[x for x in mien if x+' dies' in nx]
                if g: sv[(l.split('death of ')[1].split('#')[0],'tour adverse' if ' P1]' in l[:9] else 'notre tour')]+=1
            for x in mien:
                if l.endswith(x+' dies'): mort+=1
    print('nos GA detruites',mort,'sauvetages',sum(sv.values()),dict(sv))
    open('ga_pos.txt','w').write('\n'.join(f"{t['i']} {t['n']}" for t in oc)+'\n')
