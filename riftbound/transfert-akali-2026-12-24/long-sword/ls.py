import sys,collections,re
C=collections.Counter
def lire(f):
    L=[l.rstrip('\n').split('|') for l in open(f)]; return collections.defaultdict(list,{k:[x for x in L if x[0]==k] for k in {x[0] for x in L}})
if __name__=='__main__':
    for f in sys.argv[1:]:
        D=lire(f);n=len(D['W']);print('=====',f,n,'parties, victoires P0',sum(x[2]=='0' for x in D['W']),'tours',len(D['T']))
        z=C(x[2] for x in D['Z']);tot=sum(z.values());print('zones finales',dict(z),'tirees',tot-z['deck'],'/',tot)
        J=D['J'];print('jouees',len(J),dict(C(x[4] for x in J)))
        R=[x for x in J if x[5]!='main'];print('  hors main : effet',dict(C(x[5] for x in R)))
        M=[x for x in J if x[5]=='main'];print('  main : combat ce tour',sum(x[7]=='combat1' for x in M),'/',len(M),'lieu fin',dict(C(x[8] for x in M)),'unite epuisee',sum(x[9]=='epuisee1' for x in M),'a la base sans combat',sum(x[7]=='combat0' and x[8]=='base' for x in M),'dont epuisee',sum(x[7]=='combat0' and x[8]=='base' and x[9]=='epuisee1' for x in M))
        print('  unites',dict(C(x[6] for x in J)))
        print('equip',dict(C(x[4] for x in D['EQ'])))
        print('occasions',dict(C(x[1] for x in D['OCC'])),'c fait',len(D['FAIT']))
        P=D['R'];print('decisions hors main avec LS jouable',len(P),'utile',sum(x[7]!='-' for x in P),{k:v for k,v in C((x[6],x[7]!='-') for x in P).items()})
        F=D['FIN'];print('fins de tour LS en main',len(F),'payable',sum(x[3]=='payable1' for x in F),'payable+bf',sum(x[3]=='payable1' and x[4]=='bf1' for x in F),'bf',sum(x[4]=='bf1' for x in F),'bf sans autre reaction',sum(x[4]=='bf1' and x[5]=='autre0' for x in F))
