#!/bin/bash
# Chrome in the Android emulator: skips its welcome pages, opens the splitter, lets it work, and then presses the buttons itself (android.cjs).
# When Chrome disappears, Android says why (exit-info): too little memory, a crash, or an update.
mkdir -p shots
A() { timeout 40 adb "$@" < /dev/null; }
A reverse tcp:9000 tcp:9000
A shell pm disable-user --user 0 com.android.vending > /dev/null                        # the Play Store would update Chrome in the middle of it
A shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS               # or Chrome asks for it on top of the page
A shell 'echo "_ --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
A shell am set-debug-app --persistent com.android.chrome
A shell 'dumpsys package com.android.chrome | grep versionName | head -1; grep -E "MemTotal|MemAvailable" /proc/meminfo; nproc'
A logcat -c
A shell am start -n com.android.chrome/com.google.android.apps.chrome.Main; sleep 20    # its very first start forgets the address it was given
for i in 1 2 3 4 5; do
  A shell am start -a android.intent.action.VIEW -d "'http://localhost:9000/stemrack/web?phone=${1:-240}'" com.android.chrome
  for j in 1 2 3 4 5 6; do sleep 5; grep -q '"step":"open"' results.jsonl 2> /dev/null && break 2; done
done
END=$((SECONDS + 1200)); N=0
while [ $SECONDS -lt $END ] && ! grep -q '"step":"end"' results.jsonl 2> /dev/null; do
  sleep 10; N=$((N + 1))
  [ $N = 2 ] && A exec-out screencap -p > shots/android-1.png
  [ $N = 8 ] && A exec-out screencap -p > shots/android-2.png
  [ $((N % 3)) = 0 ] && { echo "after $((N * 10)) s: $(A shell 'grep MemAvailable /proc/meminfo; dumpsys meminfo --package com.android.chrome | grep -E "MEMINFO in pid|TOTAL PSS"' | tr -s ' \n' ' ' | cut -c1-400)"; }
  A shell pidof com.android.chrome > /dev/null || { echo 'Chrome is gone.'; break; }
done
cat results.jsonl
A shell dumpsys activity exit-info com.android.chrome | grep -E 'timestamp=|reason=|description=|process=|pss=' | head -40
A logcat -d -b all > logcat.txt; grep -iE 'lowmemorykiller|lmkd|am_kill|am_proc_died|Fatal signal|>>> com.android.chrome' logcat.txt | tail -25 | cut -c1-260
A forward tcp:9222 localabstract:chrome_devtools_remote
NODE_PATH=/tmp/pw/node_modules timeout 700 node tools/phones/android.cjs; BUTTONS=$?
A exec-out screencap -p > shots/android-3.png
grep '"step":"end"' results.jsonl | grep -q '"ok":true' && [ $BUTTONS = 0 ]
