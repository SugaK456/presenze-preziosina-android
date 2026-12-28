import re,json
p='w/index.html'; s=open(p).read()
s=s.replace("const db = F.initializeFirestore(fapp, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });","const db = F.initializeFirestore(fapp, {}); F.connectFirestoreEmulator(db,'127.0.0.1',8080); A.connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});"); assert 'connectAuthEmulator' in s; open(p,'w').write(s)
open('w/config.js','w').write('export const FIREBASE_CONFIG = { apiKey: "demo", authDomain: "localhost", projectId: "demo-p" };')
open('w/notifiche.js','w').write("export const NOTIFICHE = { invio: 'http://127.0.0.1:8300/exec', appAndroid: '' };")
json.dump({"hosting":{"public":"w","ignore":[]},"firestore":{"rules":"w/firestore.rules"},"emulators":{"auth":{"port":9099},"firestore":{"port":8080},"hosting":{"port":5000},"ui":{"enabled":False}}},open('firebase.json','w'))
