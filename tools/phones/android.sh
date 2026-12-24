#!/bin/bash
# Chrome in the Android emulator: skips its welcome pages, opens the splitter, lets it work, and then presses the buttons itself (android.cjs).
# When Chrome disappears, Android says why (exit-info): too little memory, a crash, or an update.
mkdir -p shots
adb reverse tcp:9000 tcp:9000
adb shell pm disable-user --user 0 com.android.vending > /dev/null                      # the Play Store would update Chrome in the middle of it
adb shell pm grant com.android.chrome android.permission.POST_NOTIFICATIONS             # or Chrome asks for it on top of the page
adb shell 'echo "_ --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb shell dumpsys package com.android.chrome | grep versionName | head -1
adb shell 'grep -E "MemTotal|MemAvailable" /proc/meminfo; nproc'
adb logcat -c
adb shell am start -a android.intent.action.VIEW -d "'http://localhost:9000/stemrack/web?phone=${1:-240}'" com.android.chrome
memory() { adb shell dumpsys meminfo 2> /dev/null | grep -E "K: .*(com.android.chrome)" | sort -u | head -4; adb shell grep -E "MemAvailable|SwapFree" /proc/meminfo; }
for i in $(seq 1 180); do
  grep -q '"step":"end"' results.jsonl 2> /dev/null && break
  sleep 5
  [ "$i" = 4 ] && adb exec-out screencap -p > shots/android-1.png
  [ "$i" = 9 ] && adb exec-out screencap -p > shots/android-2.png
  [ $((i % 6)) = 0 ] && { echo "after $((i * 5)) s"; memory; }
  adb shell pidof com.android.chrome > /dev/null || { echo 'Chrome is gone.'; break; }
done
cat results.jsonl
adb shell dumpsys activity exit-info com.android.chrome | grep -E "timestamp|reason|importance|pss|rss|description|process=" | head -40
adb logcat -d -b all > logcat.txt; grep -iE "lowmemorykiller|lmkd|am_kill|am_proc_died|Fatal signal|crash_dump|>>> com.android.chrome" logcat.txt | tail -25
adb forward tcp:9222 localabstract:chrome_devtools_remote
NODE_PATH=/tmp/pw/node_modules node tools/phones/android.cjs; BUTTONS=$?
adb exec-out screencap -p > shots/android-3.png
grep '"step":"end"' results.jsonl | grep -q '"ok":true' && [ $BUTTONS = 0 ]
