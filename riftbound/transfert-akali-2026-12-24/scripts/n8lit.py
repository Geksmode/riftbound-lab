
from lib import *
r=lire('n8/leger1.csv'); print({k[0]:len(v) for k,v in r.items()})
montre(bilan(r,'base'),False)
print('contre gGA'); montre(bilan(r,'gGA -ST-2LS+3CL'),False)
