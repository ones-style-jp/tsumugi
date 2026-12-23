#!/bin/bash
# 使い方: pick.sh <commit>  … wt_stable に -n で取り込み、コード以外は安定版のまま
S=/private/tmp/claude-502/s/579779620813/scratchpad
cd $S/wt_stable || exit 1
c=$1
git cherry-pick -n "$c" >/dev/null 2>&1
# コード以外(お知らせ・台帳・マニュアル・docs)は安定版のまま
git status --porcelain | while IFS= read -r line; do
  st="${line:0:2}"; p="${line:3}"; p="${p#\"}"; p="${p%\"}"
  case "$p" in
    src/*|api/*|index.html|public/sw-push.js|scripts/chk_*) 
      if [ "$p" = "api/changelog.js" ]; then git checkout HEAD -- "$p" 2>/dev/null; fi ;;
    *) if git cat-file -e "HEAD:$p" 2>/dev/null; then git checkout HEAD -- "$p" 2>/dev/null; else git rm -q -f --cached -- "$p" 2>/dev/null; rm -f -- "$p"; fi ;;
  esac
done
echo "== $c: $(git log -1 --format=%s $c | cut -c1-40)"
git status --porcelain | cut -c1-120
echo "conflict markers: $(grep -c '^<<<<<<< ' src/App.jsx) in App.jsx"
