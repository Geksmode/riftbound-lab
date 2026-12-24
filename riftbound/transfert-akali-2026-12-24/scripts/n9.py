# Niveau 8 allege. Regle fixee avant : 200 parties/adversaire/liste, graines 405000000+.
# 1) lovestorm (Targon's Peak) contre base (Ruined Monastery). 2) quelle place est la plus faible : -2 de chaque carte, +2 Cleave.
import os
from e4 import *
RM=['Ruined Monastery','Threshold of the Gray','Void Gate']
o=[var('base',base=B0,battlefields=RM),var('lovestorm Targon',base=B0)]
c=collections.Counter(B0['main'])
for k,n in c.items():
    if n>=2 and k not in(CL,): o.append(var('-2 '+k,{k:2},{CL:2},base=B0,battlefields=RM))
v=valide(o); assert not any(v.values()),v
json.dump(o,open('n9.json','w'),ensure_ascii=False); print(len(o),[d['key'] for d in o],B0['battlefields'],flush=True)
B=R+'/rust/target/release/banc_deck'
J='niv8@plan=leg1,n=1,turn_w=3,rep=0,react_n=1,react_mix=0'
subprocess.run(['nice','-n','5',B,'n9.json','200','405000000',J,M8,'n8/leger2.csv','10'],env=dict(os.environ,RB_REFUS='1',RB_JOUEUR_A=J+',h_sortie=1'),stdout=subprocess.DEVNULL,check=True)
montre(bilan(lire('n8/leger2.csv'),'base'))
