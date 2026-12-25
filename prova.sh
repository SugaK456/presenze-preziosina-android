mkdir -p schermate; P=it.preziosina.presenze
s(){ sleep ${2:-2}; adb exec-out screencap -p > schermate/$1.png; }
testo(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > schermate/u.xml; }
cerca_(){ testo; python3 - "$1" <<'PY' > /tmp/xy
import re,sys
x=open('schermate/u.xml',errors='ignore').read()
for m in re.finditer(r'<node [^>]*>',x):
    n=m.group(0)
    t=re.search(r' text="([^"]*)"',n).group(1)+'|'+re.search(r'content-desc="([^"]*)"',n).group(1)
    if re.search(sys.argv[1],t):
        a=list(map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups()))
        if a[2]>a[0] and a[3]>a[1]: print((a[0]+a[2])//2,(a[1]+a[3])//2); break
PY
 }
tocca(){ for z in 1 2 3 4; do cerca_ "$1"; [ -s /tmp/xy ] && break; sleep 2; done
 echo "tocca $1: $(cat /tmp/xy)" | tee -a schermate/log.txt; [ -s /tmp/xy ] && adb shell input tap $(cat /tmp/xy); }
A=app/build/outputs/apk/release/app-release.apk; L="preziosina://collega?c=ABCDEFGHJKLMNPQRSTUVWXYZabcd&p=progetto-inesistente-xyz&k=chiavediprova123&s=205&n=Giulia&g=De%20Luca&f=2&t=dentro&a=1700000000000"
v(){ echo "$1: $(adb shell dumpsys package $P | grep -E 'versionName|installerPackageName' | tr -s ' \n' ' ')" | tee -a schermate/log.txt; }
adb logcat -c; adb shell settings put global hide_error_dialogs 1; sleep 20
echo "== A: installata dal link, prima volta con conferma" >> schermate/log.txt
adb install $A; adb shell cmd locale set-app-locales $P --locales it-IT
adb shell "am start -a android.intent.action.VIEW -d '$L'"; sleep 12; tocca '^Salta'; sleep 2; tocca '^Allow.$'; v prima; s A1
tocca '^Aggiorna$'; s A2-permesso 4; tocca 'Allow from this source|Presenze'; sleep 2; s A3; adb shell input keyevent BACK; s A4-conferma 14
tocca '^Update'; s A5 12; tocca 'Open|Got it|OK'; v dopo; adb shell am start -n $P/.MainActivity; s A6-riaperta 8
echo "== B: già installata dall'app, schermo spento, da sola" >> schermate/log.txt
adb uninstall $P; adb install $A; adb install -r -i $P $A; adb shell cmd locale set-app-locales $P --locales it-IT; adb shell appops set $P REQUEST_INSTALL_PACKAGES allow; adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb shell "am start -a android.intent.action.VIEW -d '$L'"; sleep 12; tocca '^Salta'; v prima; s B1; tocca '^Profilo'; s B2
adb shell input keyevent HOME; adb shell input keyevent 223; adb root; sleep 4
adb shell settings put global auto_time 0; adb shell "date $(date -u -d '+45 minutes' +%m%d%H%M%Y.%S)"; adb shell date >> schermate/log.txt
sleep 10
for id in $(adb shell dumpsys jobscheduler | grep -oE "JOB #u0a[0-9]+/[0-9]+.*$P" | grep -oE "/[0-9]+" | tr -d / | sort -u); do echo "job $id: $(adb shell cmd jobscheduler run -f $P $id 2>&1)" >> schermate/log.txt; done
for k in 1 2 3 4 5 6; do sleep 10; adb shell dumpsys package $P | grep -q versionName=1.0.1$ || break; done; v dopo
adb shell input keyevent 224; adb shell wm dismiss-keyguard; adb shell am start -n $P/.MainActivity; s B3-riaperta 8
adb shell dumpsys alarm | grep -c "$P" >> schermate/log.txt
adb logcat -d | grep -iE "FATAL|WM-|PackageInstaller|$P" | grep -viE "AppsFilter|WindowManager" | cut -c1-260 | tail -120 > schermate/logcat.txt
