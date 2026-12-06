#!/bin/bash
# usage: w6_reg.sh <pr-tag> <worktree>   regression pack
tag=$1; export GAME_ROOT=$2; export SHOT_DIR=/home/user/cart-chaos-golf/tests/shots_w6/$tag; mkdir -p $SHOT_DIR /home/user/cart-chaos-golf/tests/out/$tag; cd /home/user/cart-chaos-golf/tests; O=out/$tag
timeout 500 node t1_load.js > $O/load.log 2>&1
DEVICE="iPhone 14" FLOWS=title,aim,drive timeout 590 node t17_mobile.js > $O/iphone.log 2>&1
DMG=0 timeout 590 node t2_helpup.js > $O/helpup.log 2>&1
timeout 590 node t3_paul.js > $O/paul.log 2>&1
SCEN=drive timeout 590 node t18_serve.js > $O/drinks.log 2>&1
MODE=404 timeout 400 node t6_glb.js > $O/glb404.log 2>&1
echo done > $O/DONE
