# Niveau 8 ALLEGE des deux cotes (h_sortie cote Akali), graines 404000000+. Regle fixee avant : 400 parties/adversaire/liste, pas d'arret sur lecture intermediaire.
# Questions : 1) gGA (garde GA, sort Long Sword) contre c1 (sort GA) ; 2) c1, c2, c3, c4 contre base ; la meilleure sera confirmee au niveau 8 complet, graines neuves.
import os
from e4 import *
RM=['Ruined Monastery','Threshold of the Gray','Void Gate']; BR='Blood Rush'
b=lambda k,m,p: var(k,m,p,base=B0,battlefields=RM)
o=[var('base',base=B0,battlefields=RM), b('c1 -GA-ST+3CL',{GA:2,ST:1},{CL:3}), b('gGA -ST-2LS+3CL',{ST:1,LS:2},{CL:3}),
   b('c2 +3CL+2EG',{GA:2,ST:1,LS:2},{CL:3,EG:2}), b('c3 +3CL+2BR',{GA:2,ST:1,LS:2},{CL:3,BR:2}), b('c4 -NSF+3CL+3BR',{GA:2,ST:1,LS:2,NSF:1},{CL:3,BR:3})]
v=valide(o); assert not any(v.values()),v
assert all(len(d['main'])==len(o[0]['main']) for d in o)
json.dump(o,open('n8.json','w'),ensure_ascii=False)
B=R+'/rust/target/release/banc_deck'
J='niv8@plan=leg1,n=1,turn_w=3,rep=0,react_n=1,react_mix=0'
subprocess.run(['nice','-n','5',B,'n8.json','400','404000000',J,M8,'n8/leger1.csv','8'],env=dict(os.environ,RB_REFUS='1',RB_JOUEUR_A=J+',h_sortie=1'),stdout=subprocess.DEVNULL,check=True)
exec(open('n8lit.py').read())
