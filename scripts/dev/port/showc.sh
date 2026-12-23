#!/bin/bash
cd /private/tmp/claude-502/s/579779620813/scratchpad/wt_stable
f=${1:-src/App.jsx}; w=${2:-230}
awk -v w=$w '/^<<<<<<< /{f=1} f{print NR": "substr($0,1,w)} /^>>>>>>> /{f=0; print "-----"}' $f
