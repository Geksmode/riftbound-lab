from e4 import *
RM=['Ruined Monastery','Threshold of the Gray','Void Gate']
BR='Blood Rush'; AO='Against the Odds'; JH='Jhin, Murderous Artist'
F=var('forte',{GA:2,ST:1,BL:2,LS:2,NSF:1},{SP:3,EG:2,CL:3},base=B0,battlefields=RM)
def f(k,m,p): return var(k,m,p,base=F)
o=[var('lovestorm+M',base=B0,battlefields=RM),F,
 f('F garde NSF',{CL:1},{NSF:1}),f('F garde 2 Blitz',{EG:2},{BL:2}),f('F garde 2 GA',{EG:1,CL:1},{GA:2}),
 f('F garde 3 LS',{CL:2},{LS:2}),f('F Blood Rush',{CL:3},{BR:3}),f('F Poro',{CL:3},{OP:3}),
 f('F sans Steel Paws',{SP:3},{BL:2,NSF:1})]
v=valide(o); assert not any(v.values()),v
json.dump(o,open('f9.json','w'),ensure_ascii=False); print(len(o))
