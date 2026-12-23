# 使い方: resside.py <file> ours|theirs  … 残っている ぶつかりを 片方で直す
import sys
p,side=sys.argv[1],sys.argv[2]; L=open(p,encoding='utf-8').read().split('\n'); out=[]; i=0; n=0
while i<len(L):
    if L[i].startswith('<<<<<<< '):
        m=next(k for k in range(i,len(L)) if L[k]=='======='); e=next(k for k in range(m,len(L)) if L[k].startswith('>>>>>>> '))
        out.extend(L[i+1:m] if side=='ours' else L[m+1:e]); i=e+1; n+=1
    else: out.append(L[i]); i+=1
open(p,'w',encoding='utf-8').write('\n'.join(out)); print('resolved',n,side)
