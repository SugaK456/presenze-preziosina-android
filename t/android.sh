P=it.preziosina.presenze; S=../schermate; L=$S/log.txt
d(){ echo "$*" | tee -a $L; }
foto(){ adb exec-out screencap -p > $S/$1.png; }
inv(){ grep -c INVIO $S/server.txt 2>/dev/null || echo 0; }
notif(){ adb shell dumpsys notification --noredact | grep -A60 "NotificationRecord.*$P" | grep -E "android.title=" | head -3; }
push(){ adb shell am broadcast -a com.google.android.c2dm.intent.RECEIVE -n $P/com.google.firebase.iid.FirebaseInstanceIdReceiver --es tipo dove --es quando $1 --es google.message_id m$RANDOM --es from /topics/residenti >/dev/null; sleep 4; }
tocca(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb shell cat /sdcard/u.xml > u.xml; xy=$(python3 - "$1" <<'P'
import re,sys
m=re.search(r'(?:text|content-desc)="[^"]*'+re.escape(sys.argv[1])+r'[^"]*"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',open('u.xml',encoding='utf8').read())
print(*( [(int(m[1])+int(m[3]))//2,(int(m[2])+int(m[4]))//2] if m else ['no'] ))
P
); [ "$xy" = no ] && d "NON TROVO $1" || adb shell input tap $xy; sleep 3; }
P2(){ adb shell input tap $1 $2; sleep 3; }
ora(){ date +%s%3N; }
rm -f quando; python3 server.py >/dev/null 2>&1 & SRV=$!; 
adb root; sleep 4; adb wait-for-device; adb shell settings put global window_animation_scale 0; adb shell settings put global hide_error_dialogs 1
adb install -r ../app/build/outputs/apk/release/app-release.apk; adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb shell "am start -a android.intent.action.VIEW -d 'preziosina://collega?c=ABCDEFGHJKLMNPQRSTUVWXYZabcd&p=demo-prova&k=AIzaSyProva0123456789&s=205&n=Giulia&g=Rossi&f=2&t=dentro' $P" ; sleep 12; P2 945 222; foto 1-app
d "configurazione letta: $(adb shell cat /data/data/$P/shared_prefs/notifiche.xml | grep -c 0123456789abcdef)"
adb shell input keyevent HOME; sleep 1; Q=$(ora); push $Q; d "1 notifica: $(notif)"; adb shell cmd statusbar expand-notifications; sleep 2; foto 2-notifica; n=$(inv); tocca "Yes, I"; d "2 invio dopo il tocco: $(($(inv)-n)) $(tail -1 $S/server.txt)"
push $Q; d "3 stessa richiesta già risposta, notifica: [$(notif)]"
adb shell cmd statusbar collapse; adb shell am kill $P; sleep 2; d "processo: [$(adb shell pidof $P)]"; Q=$(ora); push $Q; d "4 app chiusa, notifica: $(notif)"; push $Q; d "5 sollecito, notifica: $(notif)"
adb shell am start -n $P/.MainActivity >/dev/null; sleep 5; foto 3-dentro-app; n=$(inv); P2 540 1760; d "6 risposta dall'app: $(($(inv)-n))"; sleep 1; foto 4-dopo
for k in 1 2 3 4 5 6 7 8 9 10 11 12; do push $(ora); adb shell am start -n $P/.MainActivity >/dev/null; sleep 4; A=$(adb shell pidof $P); n=$(inv); P2 540 1760; sleep 3; d "giro $k: invii $(($(inv)-n)) processo $A -> $(adb shell pidof $P)"; done
adb shell input keyevent HOME; sleep 1; ora > quando; adb shell am start -n $P/.MainActivity >/dev/null; sleep 6; foto 5-senza-push; n=$(inv); P2 540 2017; d "7 senza push, cambio stato: $(($(inv)-n)) $(tail -1 $S/server.txt)"; foto 6-uscito
adb shell input keyevent HOME; sleep 1; push $(( $(ora) - 5400000 )); d "8 richiesta vecchia, notifica: [$(notif)]"
adb shell am force-stop com.android.nulla; adb logcat -d | grep -E "FATAL|AndroidRuntime.*preziosina" | head | tee -a $L; adb logcat -d | grep -iE "Firebase|preziosina" | tail -40 > $S/logcat.txt

adb logcat -d | gzip > $S/tutto.gz
kill $SRV; exit 0
