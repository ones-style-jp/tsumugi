#!/bin/bash
export PATH=$HOME/.local/node20/bin:$PATH
S=/private/tmp/claude-502/s/579779620813/scratchpad
W=$S/wt_stable
cd $S/buildenv_st2
for c in "$@"; do
  if [ ! -f "$W/scripts/$c.mjs" ]; then echo "$c: none"; continue; fi
  cp "$W/scripts/$c.mjs" chk/
  node chk/$c.mjs --port 4173 > $S/rp_$c.log 2>&1; e=$?
  echo "$c: exit $e : $(grep -c 'FAIL\|NG ' $S/rp_$c.log) fail : $(tail -1 $S/rp_$c.log | cut -c1-90)"
done
echo DONE
