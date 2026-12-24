#!/bin/bash
# Chrome in the Android emulator: skips its welcome pages, opens the splitter, lets it work, and then presses the buttons itself (android.mjs).
mkdir -p shots
adb reverse tcp:9000 tcp:9000
adb shell 'echo "_ --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb shell dumpsys package com.android.chrome | grep versionName | head -1
adb shell am start -a android.intent.action.VIEW -d "'http://localhost:9000/stemrack/web?phone=240'" com.android.chrome
for i in $(seq 1 180); do
  grep -q '"step":"end"' results.jsonl 2> /dev/null && break
  sleep 5
  [ "$i" = 4 ] && adb exec-out screencap -p > shots/android-1.png
  [ "$i" = 9 ] && adb exec-out screencap -p > shots/android-2.png
done
cat results.jsonl
adb forward tcp:9222 localabstract:chrome_devtools_remote
NODE_PATH=/tmp/pw/node_modules node tools/phones/android.cjs; BUTTONS=$?
adb exec-out screencap -p > shots/android-3.png
grep '"step":"end"' results.jsonl | grep -q '"ok":true' && [ $BUTTONS = 0 ]
