from e8 import *
def l(k,m,p): return var(k,m,p,base=B0,battlefields=RM)
o=[var('lovestorm+M',base=B0,battlefields=RM),
 l('5: Cleave+Garde',{GA:2,ST:1,LS:2},{EG:2,CL:3}),
 l('3: Cleave -GA -ST',{GA:2,ST:1},{CL:3}),
 l('3: Cleave -ST -LS',{ST:1,LS:2},{CL:3}),
 l('3: Cleave -LS',{LS:3},{CL:3}),
 l('3: Cleave -Jhin',{JH:3},{CL:3}),
 l('5: Cleave+BloodRush',{GA:2,ST:1,LS:2},{CL:3,BR:2})]
v=valide(o); assert not any(v.values()),v
json.dump(o,open('k7.json','w'),ensure_ascii=False); print(len(o))
