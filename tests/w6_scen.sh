#!/bin/bash
tag=$1; export GAME_ROOT=$2; cd /home/user/cart-chaos-golf/tests; O=out/$tag; : > $O/scen.txt
if [ $tag = eject-crawl ]; then
 for c in "DEVICE=desktop PAX=paul DMG=1" "DEVICE=iphone PAX=daisy DMG=1" "DEVICE=iphone PAX=paul DMG=0" "DEVICE=desktop SCEN=skip HOW=Space" "DEVICE=desktop SCEN=skip HOW=Escape" "DEVICE=iphone SCEN=skip HOW=tap" "DEVICE=desktop SCEN=fade FADE=far" "DEVICE=desktop SCEN=fade FADE=water"; do env $c timeout 590 node w6_eject.js 2>&1 | tail -n1 >> $O/scen.txt; done
else
 for c in "SCEN=coach DEVICE=desktop" "SCEN=coach DEVICE=iphone" "SCEN=hud DEVICE=iphone" "SCEN=timing DEVICE=desktop N=10"; do env $c timeout 1000 node w6_fish.js 2>&1 | tail -n1 >> $O/scen.txt; done
fi
timeout 590 node t3_paul.js > $O/paul2.log 2>&1
echo done > $O/DONE2
