# -*- coding: utf-8 -*-
# 安定版用のマニュアル: 試験版 trial777 の全面更新(fbd19b46)を元に、22章だけ安定版の画面の形に差し替える
import re,subprocess,os,sys,shutil
S='/private/tmp/claude-502/s/579779620813/scratchpad'
R=[d for d in __import__('glob').glob(os.path.expanduser('~/Library/CloudStorage/GoogleDrive-honbu*/マイドライブ/Claude'))][0]
W=S+'/wt_stable'
base=open(S+'/stman/base.html',encoding='utf-8').read()
ch=open(S+'/stman/ch22_stable.html',encoding='utf-8').read()
a=base.index('    <h2 class="sec"><span class="n">22</span>計画書・LIFE</h2>')
b=base.index('  </section>',a)
new=base[:a]+ch+base[b:]
assert 'kk22_' not in new and '作成の流れ' not in new and '課題分析標準項目' not in new
open(S+'/stman/manual_stable.html','w',encoding='utf-8').write(new)
imgs=sorted(set(re.findall(r'src="/manual/img/([^"]+)"',new)))
print('imgs',len(imgs))
out=S+'/stman/img_final'; os.makedirs(out,exist_ok=True)
rep={'reshoot':[],'trial':[],'stable':[],'missing':[]}
for f in imgs:
    dst=out+'/'+f
    re_=S+'/stman/img_all/'+f; st22=S+'/stman/img_st22/'+f
    if os.path.exists(st22): shutil.copy(st22,dst); rep['reshoot'].append(f); continue
    if os.path.exists(re_): shutil.copy(re_,dst); rep['reshoot'].append(f); continue
    r=subprocess.run(['git','-C',R,'show','fbd19b46:public/manual/img/'+f],capture_output=True)
    if r.returncode==0 and r.stdout: open(dst,'wb').write(r.stdout); rep['trial'].append(f); continue
    if os.path.exists(W+'/public/manual/img/'+f): shutil.copy(W+'/public/manual/img/'+f,dst); rep['stable'].append(f); continue
    rep['missing'].append(f)
for k,v in rep.items(): print(k,len(v), v if k in('missing','stable') else '')
open(S+'/stman/img_report.txt','w').write('\n'.join('%s\t%s'%(k,f) for k,v in rep.items() for f in v))
