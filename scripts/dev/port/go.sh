#!/bin/bash
# go.sh <commit>... : 取り込み → import を直す → ぶつかりが無ければ コミット
S=/private/tmp/claude-502/s/579779620813/scratchpad; cd $S/wt_stable || exit 1
for c in "$@"; do
  $S/pick.sh $c | grep -v "^[AM]  scripts/\|^[AM]  src/lib/"
  python3 -X utf8 $S/resimp.py
  if [ "$(grep -c '^<<<<<<< ' src/App.jsx)" = "0" ] && ! git status --porcelain | grep -v "src/App.jsx" | grep -q "^UU\|^AA\|^DU\|^UD"; then
    git add src/App.jsx; git commit -q -m "port: $(git log -1 --format=%s $c | cut -c1-70)" && echo "   committed"
  else echo "STOP at $c"; git status --porcelain | grep "^UU\|^AA\|^DU\|^UD"; exit 1; fi
done
