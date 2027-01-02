#!/usr/bin/env bash
# Opens the release build (R8, test-signed) on an emulator: first tap, back key, leaving and coming back.
# The pictures and the log go to device/ for a person to look at. ci.yml runs this inside the emulator.
# An adb call never ends by itself once the emulator is gone, so every call has a time limit.
set -u
PKG=com.jeiel85.pangnova
mkdir -p device
adbt() { local s=$1; shift; timeout "$s" adb "$@"; }
fail() {
  echo "::error::$1"
  adbt 30 exec-out screencap -p > device/fail.png
  grep -aE "FATAL EXCEPTION|AndroidRuntime: |F DEBUG|ANR in|has died" device/logcat.txt | tail -n 40
  exit 1
}
pid() { adbt 30 shell pidof "$PKG" | tr -d '\r'; }
shot() { adbt 30 exec-out screencap -p > "device/$1.png"; }
front() { adbt 30 shell dumpsys activity activities | grep -m1 "ResumedActivity" | grep -q "$PKG/"; }
alive() {
  [ -n "$(pid)" ] && [ "$(pid)" = "$first" ] || fail "$1: the app died"
  front || fail "$1: the app is not in front"
}

adbt 120 wait-for-device || fail "no emulator"
timeout 900 adb logcat -v threadtime > device/logcat.txt 2>&1 &
trap 'kill %1 2> /dev/null' EXIT
adbt 300 install -r android/app/build/outputs/apk/release/app-release.apk || fail "install"
adbt 30 shell settings put secure immersive_mode_confirmations confirmed # the "swipe down to exit" card covers the top
adbt 90 shell am start -W -n "$PKG/.MainActivity" || fail "start"
sleep 25
first=$(pid); [ -n "$first" ] || fail "start: the app died"
shot 1-title
# A screen with nothing drawn is a few KB.
[ "$(stat -c %s device/1-title.png)" -gt 60000 ] || fail "nothing is drawn on the first screen"

for at in "270 600" "150 420" "390 420" "150 800" "390 800"; do
  # shellcheck disable=SC2086
  adbt 30 shell input tap $at
  sleep 0.5; [ -f device/2-blast.png ] || shot 2-blast
done
shot 3-play; alive "tapping"
adbt 30 shell dumpsys vibrator_manager > device/vibrator.txt
echo "vibrations from the app: $(grep -c "$PKG" device/vibrator.txt), device vibrators: $(grep -m1 -i "mVibratorIds\|VibratorIds" device/vibrator.txt | tr -d ' \r')"

adbt 30 shell input keyevent BACK; sleep 3; shot 4-back-pauses; alive "back key"
adbt 30 shell input keyevent HOME; sleep 3
[ "$(pid)" = "$first" ] || fail "home: the app died"
adbt 90 shell am start -W -n "$PKG/.MainActivity" > /dev/null; sleep 5; shot 5-returned; alive "coming back"
adbt 30 shell input keyevent BACK; sleep 2; adbt 30 shell input tap 270 600; sleep 1; shot 6-resumed; alive "resuming"

grep -qaE "FATAL EXCEPTION|ANR in $PKG" device/logcat.txt && grep -qaE "Process: $PKG|ANR in $PKG" device/logcat.txt && fail "the log has a crash"
echo "passed"
