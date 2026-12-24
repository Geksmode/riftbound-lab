from lib import *
B0=dict(BASE,sideboard=[])
GA,ST,BL,LS,NSF,DF,VI='Guardian Angel',"Sterak's Gage",'Blitzcrank, Impassive','Long Sword','Not So Fast','Defy','Vilemaw'
SP,EG,DG,CL,OP='Steel Paws','En Garde','Dancing Grenade','Cleave',"Ol' Poro"
V={
'3 cartes: +3 Steel':({GA:2,ST:1},{SP:3}),
'3 cartes: +2 Steel +1 Garde':({GA:2,ST:1},{SP:2,EG:1}),
'5 cartes: Steel+Garde':({GA:2,ST:1,BL:2},{SP:3,EG:2}),
'5 cartes: Steel+2 Grenade':({GA:2,ST:1,BL:2},{SP:3,DG:2}),
'5 cartes: Steel+Poro':({GA:2,ST:1,BL:2},{SP:3,OP:2}),
'6 cartes: Steel+Grenade':({GA:2,ST:1,BL:2,LS:1},{SP:3,DG:3}),
'6 cartes: Steel+Cleave':({GA:2,ST:1,BL:2,LS:1},{SP:3,CL:3}),
'8 cartes: Steel+Garde+Grenade':({GA:2,ST:1,BL:2,LS:2,NSF:1},{SP:3,EG:2,DG:3}),
'9 cartes: moins de contres':({GA:2,ST:1,BL:2,LS:1,NSF:1,DF:2},{SP:3,EG:2,DG:2,OP:2}),
}
ds=[var('base',base=B0)]+[var(k,m,p,base=B0) for k,(m,p) in V.items()]
if __name__=='__main__':
    v=valide(ds); assert not any(v.values()),v
    json.dump(ds,open('v1.json','w'),ensure_ascii=False); print(len(ds))
