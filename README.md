# Presenze Preziosina – app Android

App Android con le stesse schermate della web app (Stato, Emergenza, Widget, Profilo) e **widget sulla Home** (pulsanti **Esco** e **Rientro**), collegata alla web app https://presenze-preziosina.web.app.

- Nessun SDK Firebase e nessun login nell'app: si collega con il **codice pulsante** personale creato nella web app (link `preziosina://collega?c=…&p=…&k=…`).
- Un tocco sul widget invia lo stato a Firestore (`pulsanti/{codice}`), senza aprire l'app.
- Senza rete l'invio viene messo in coda (WorkManager) e parte appena torna la connessione; conta l'ultimo pulsante premuto.
- Se il codice viene rigenerato/eliminato, il widget mostra "Codice non valido: apri l'app".

## Struttura
- `app/src/main/assets/app/`: schermate (HTML, CSS, JS) contenute nell'APK. `studente.css` e `studente.js` sono comuni con la web app; nessuna pagina viene caricata da internet.
- `MainActivity.kt`: mostra le schermate e offre alla pagina l'oggetto `Presenze` (stato, invio, promemoria, widget).
- `Invio.kt`, `Promemoria.kt`, `PresenzeWidget.kt`: invio in rete, notifiche, widget.
- Indirizzo, punto di raccolta e reception arrivano da `residenza.js` del sito, letti come testo.

## Area staff
Il pulsante "Area staff" apre il sito a schermo intero dentro Chrome (Trusted Web Activity), dove lo staff accede con nome utente e password (o con Google). Perché sparisca la barra dell'indirizzo, il sito deve pubblicare `.well-known/assetlinks.json` con l'impronta della chiave di firma.

## Aggiornamenti automatici
Ogni push su `main` crea una Release: i telefoni la trovano da soli (controllo due volte al giorno, `Aggiorna.kt`).
- Android 12 o successivo, con aggiornamenti automatici attivati: si installa da sola a schermo spento.
- Altrimenti arriva una notifica e basta confermare.
- Il numero di versione è quello della build: non rinominare i tag `v1.0.N` né il file `presenze-preziosina.apk`, e non cambiare la chiave di firma.

## Programma per Windows
Cartella `windows/`: finestra WebView2 che apre l'area staff del sito (solo nome utente e password). Si installa senza amministratore.
Le schermate si aggiornano con il deploy del sito. Link fisso: https://github.com/SugaK456/presenze-preziosina-android/releases/download/windows/Presenze-Preziosina-Setup.exe

## Compilazione
Ogni push su `main` avvia GitHub Actions (`.github/workflows/build.yml`) che produce l'APK firmato:
Actions → ultima esecuzione → Artifacts → `presenze-preziosina-apk`.
Si può anche avviare a mano: Actions → "Compila APK" → Run workflow.

## Distribuzione
Ogni compilazione pubblica una Release con l'APK. Link fisso, sempre all'ultima versione:
https://github.com/SugaK456/presenze-preziosina-android/releases/latest/download/presenze-preziosina.apk

## Firma
La chiave di firma NON è nel repository. È salvata nei secret del repository (Settings → Secrets and variables → Actions):
- `KEYSTORE_BASE64`: il file keystore codificato in base64
- `KEYSTORE_PASSWORD`: la sua password

Deve restare sempre la stessa, altrimenti gli aggiornamenti non si installano sopra la versione precedente. Conservarne una copia al sicuro.

## Requisiti
Android 8.0 o superiore.

## Richiesta "dove sei?" dello staff
`Richiesta.kt` riceve la notifica (Firebase Cloud Messaging, argomento `residenti`) e invia la risposta. L'ID dell'app su Firebase non è nel codice: arriva da `notifiche.js` del sito. Finché manca, la funzione resta spenta.
