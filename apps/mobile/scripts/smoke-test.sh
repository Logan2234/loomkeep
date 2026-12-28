#!/usr/bin/env bash
# Smoke test of the debug APK on an emulator (ci.yml): the shell starts,
# the remote page gets the Capacitor bridge and every plugin, the icon's
# shortcuts are published, an App Link reaches the web, the lock screen is
# readable in the dark theme, and nothing crashes.
set -euo pipefail

PACKAGE=app.loomkeep.debug
APK=apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
HERE=$(dirname "$0")

# The APK loads the deployed site, which a deploy restarts for a minute or
# two, and on main the deploy can land while this test runs.
for _ in $(seq 1 30); do
  curl -fsS -o /dev/null --max-time 10 https://loomkeep.app/api/health && break
  echo "loomkeep.app isn't answering yet, waiting…"
  sleep 10
done

adb install -r "$APK"
adb logcat -c

# A debug WebView listens on webview_devtools_remote_<pid> once it's up.
launch() {
  adb shell am start -W -n "$PACKAGE/app.loomkeep.MainActivity"
  pid=""
  for _ in $(seq 1 45); do
    pid=$(adb shell pidof "$PACKAGE" | tr -d '\r') || true
    if [ -n "$pid" ] && adb shell cat /proc/net/unix | grep -q "webview_devtools_remote_$pid"; then
      break
    fi
    sleep 2
  done
  adb forward tcp:9222 "localabstract:webview_devtools_remote_$pid"
}

launch

# Signed out on the emulator, the shell settles on the login page: waiting
# for it keeps that redirect from overtaking the App Link sent next.
node "$HERE/smoke-check.mjs" "loomkeep.app/login"

if ! adb shell dumpsys shortcut | grep -q "id=search"; then
  echo "The app icon's shortcuts weren't published" >&2
  exit 1
fi

# Signed out, the page lands on /login?redirectTo=/app/search: either way
# its URL names the linked page.
adb shell am start -W -a android.intent.action.VIEW \
  -d "https://loomkeep.app/app/search" "$PACKAGE"
node "$HERE/smoke-check.mjs" "search"

# Another app sharing a link: the shell opens the web's share page (signed
# out, /login?redirectTo=/app/share…).
adb shell am start -W -a android.intent.action.SEND -t text/plain \
  --es android.intent.extra.TEXT "https://www.imdb.com/title/tt0133093/" "$PACKAGE"
node "$HERE/smoke-check.mjs" "share"

# The instance picker refuses what isn't Loomkeep, then switches to
# loomkeep.app (MOB-15).
node "$HERE/smoke-instance.mjs"
node "$HERE/smoke-check.mjs" "loomkeep.app/login"

# Another instance, picked at runtime: the bridge and the plugins must reach
# that origin too. Any https site will do, stored behind the picker's back
# since it only accepts a Loomkeep instance.
printf '<map><string name="url">https://docs.loomkeep.app/</string></map>' > /tmp/instance.xml
adb push /tmp/instance.xml /data/local/tmp/instance.xml
adb shell chmod 644 /data/local/tmp/instance.xml
adb shell run-as "$PACKAGE" mkdir -p shared_prefs
adb shell run-as "$PACKAGE" cp /data/local/tmp/instance.xml shared_prefs/instance.xml
adb shell am force-stop "$PACKAGE"
adb forward --remove tcp:9222
launch
node "$HERE/smoke-check.mjs" "docs.loomkeep.app"

# The app lock's screen follows the theme chosen in Loomkeep, not the
# system's: dark here, on a system in light mode.
adb shell cmd uimode night no
adb shell locksettings set-pin 1234
printf '<map><boolean name="enabled" value="true" /></map>' > /tmp/app_lock.xml
printf '<map><boolean name="dark" value="true" /><boolean name="followsSystem" value="false" /></map>' > /tmp/appearance.xml
adb shell am force-stop "$PACKAGE"
for file in app_lock appearance; do
  adb push "/tmp/$file.xml" "/data/local/tmp/$file.xml"
  adb shell chmod 644 "/data/local/tmp/$file.xml"
  adb shell run-as "$PACKAGE" cp "/data/local/tmp/$file.xml" "shared_prefs/$file.xml"
done
adb forward --remove tcp:9222
launch
# The PIN prompt covers the lock screen: BACK closes its keyboard, then the
# prompt.
prompt_seen=false
lock_shown=false
for _ in $(seq 1 15); do
  sleep 2
  adb shell rm -f /data/local/tmp/window.xml
  adb shell uiautomator dump /data/local/tmp/window.xml || true
  window=$(adb shell cat /data/local/tmp/window.xml) || window=""
  if grep -q "Unlock Loomkeep" <<< "$window"; then
    prompt_seen=true
    adb shell input keyevent KEYCODE_BACK
  elif [ "$prompt_seen" = true ] && grep -q "Loomkeep is locked" <<< "$window"; then
    lock_shown=true
    break
  fi
done
sleep 1
adb exec-out screencap > /tmp/lock-screen.raw
# Before the checks: a retry of this script starts unlocked, on loomkeep.app.
adb shell locksettings clear --old 1234
adb shell run-as "$PACKAGE" rm shared_prefs/app_lock.xml shared_prefs/appearance.xml shared_prefs/instance.xml
if [ "$lock_shown" = false ]; then
  echo "The lock screen never showed, last window:" >&2
  echo "$window" >&2
  exit 1
fi
node "$HERE/smoke-lock.mjs" < /tmp/lock-screen.raw

if adb logcat -d | grep -q "FATAL EXCEPTION"; then
  adb logcat -d | grep -A 40 "FATAL EXCEPTION" >&2
  exit 1
fi
