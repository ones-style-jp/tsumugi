# App.jsx の import の行のぶつかりを直す: 同じファイルからの import は 名前を合わせる・新しいファイルは 許したものだけ足す
import re,sys
ALLOW={'./lib/roster.js','./lib/autoDeleteNotice.js','./lib/deviceSame.js'}
p='src/App.jsx'; L=open(p,encoding='utf-8').read().split('\n')
out=[];i=0;n=0;left=0
rx=re.compile(r"^import \{([^}]*)\} from '([^']+)';(.*)$")
while i<len(L):
    if L[i].startswith('<<<<<<< ') and i<400:
        m=L.index('=======',i); e=next(k for k in range(m,len(L)) if L[k].startswith('>>>>>>> '))
        ours=L[i+1:m]; theirs=L[m+1:e]
        if not all(rx.match(x) for x in ours+theirs if x.strip()):
            out.extend(L[i:e+1]); left+=1; i=e+1; continue
        res=list(ours)
        for t in theirs:
            if not t.strip(): continue
            mt=rx.match(t); path=mt.group(2); names=[x.strip() for x in mt.group(1).split(',') if x.strip()]
            hit=[k for k,o in enumerate(res) if rx.match(o) and rx.match(o).group(2)==path]
            if hit:
                mo=rx.match(res[hit[0]]); on=[x.strip() for x in mo.group(1).split(',') if x.strip()]
                un=on+[x for x in names if x not in on]
                res[hit[0]]="import { %s } from '%s';%s"%(', '.join(un),path,mo.group(3) or mt.group(3))
            elif path in ALLOW: res.append(t)
            else: print('skip import:',path)
        out.extend(res); n+=1; i=e+1
    else: out.append(L[i]); i+=1
open(p,'w',encoding='utf-8').write('\n'.join(out))
print('import conflicts resolved:',n,'left:',left)
