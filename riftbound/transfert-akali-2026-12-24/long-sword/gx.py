import sys
sys.argv,fs=[sys.argv[0]]+sys.argv[2:],sys.argv[1]
exec(open('gafin.py').read().split("if __name__")[0])
for e in fs.split(','):
    P=ec(e); g(P,P,e+' - libre')
    for k in sorted(P,key=lambda k:-P[k]): print('   ',k,'%+.1f'%P[k],'libre %.0f%%'%(100*st.mean(v for (b,w),v in V[k].items() if b=='libre')),'mondes',sum(b==e for b,w in V[k]))
