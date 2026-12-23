# 使い方: zsh runchk.sh <まとめの名前> <port> <作業フォルダ(buildenv2 / buildenv_st2)> <台本の置き場> 台本名[:追加の引数] ...
#   台本ごとに ポートの渡し方(--port N / N だけ)を 中身から見分ける(12/23: 見分けずに --port で渡して、数字だけで受ける台本が 既定のポートを見ていた)
export PATH=$HOME/.local/node20/bin:$PATH
S=/private/tmp/claude-502/s/579779620813/scratchpad; TAG=$1; PORT=$2; B=$S/$3; W=$4; shift 4
rm -f $S/${TAG}_sum.log; cd $B; mkdir -p chk/fixtures; cp "$W"/fixtures/* chk/fixtures/ 2>/dev/null
for item in "$@"; do c=${item%%:*}; extra=""; [ "$item" != "$c" ] && extra=${item#*:}
  cp "$W/$c.mjs" chk/ 2>/dev/null || { echo "$c MISSING" >> $S/${TAG}_sum.log; continue; }
  if grep -q "indexOf('--port')\|arg('--port'" chk/$c.mjs; then args="--port $PORT"; style=flag; else args="$PORT"; style=bare; fi
  node chk/$c.mjs $(echo $args) $(echo $extra) > $S/${TAG}_$c.log 2>&1; echo "$c [$style] exit $? $(tail -1 $S/${TAG}_$c.log | cut -c1-70)" >> $S/${TAG}_sum.log
done
echo DONE >> $S/${TAG}_sum.log
