// Manda la notifica "Dove siete?" ai residenti. Va su script.google.com, con lo stesso account Google
// che è Proprietario del progetto Firebase. Nessuna password qui dentro: usa il permesso di quell'account.
const PROGETTO = 'presenze-preziosina';
const DATI = `https://firestore.googleapis.com/v1/projects/${PROGETTO}/databases/(default)/documents/`;

function doPost(e) {
  let r;
  try { r = manda(JSON.parse(e.postData.contents).token); } catch (x) { r = { ok: false, errore: String(x.message || x) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}

/** token = accesso di chi ha premuto il pulsante. Solo lo staff può leggere "avvisi": se la lettura riesce, è dello staff. */
function manda(token) {
  if (!token) throw new Error('manca l\'accesso');
  const come = { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true };
  const iphone = []; let pagina = '';
  do {
    const r = UrlFetchApp.fetch(DATI + 'avvisi?pageSize=300' + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''), come);
    if (r.getResponseCode() !== 200) throw new Error('questo account non fa parte dello staff');
    const j = JSON.parse(r.getContentText());
    (j.documents || []).forEach(d => iphone.push({ nome: d.name, token: d.fields.token.stringValue }));
    pagina = j.nextPageToken || '';
  } while (pagina);

  const q = UrlFetchApp.fetch(DATI + 'richieste/ultima', come);
  if (q.getResponseCode() !== 200) throw new Error('nessuna richiesta trovata');
  const quando = new Date(JSON.parse(q.getContentText()).fields.quando.timestampValue).getTime();
  if (Date.now() - quando > 2 * 3600 * 1000) throw new Error('la richiesta è vecchia, fanne una nuova');

  const blocco = LockService.getScriptLock(); blocco.waitLock(10000);
  const memoria = CacheService.getScriptCache();
  if (memoria.get('appena')) { blocco.releaseLock(); throw new Error('ne è appena partita una, aspetta mezzo minuto'); }
  memoria.put('appena', '1', 25); blocco.releaseLock();

  const dati = { tipo: 'dove', quando: String(quando) };
  const messaggi = [android(dati)].concat(iphone.map(p => ({ token: p.token, data: dati, webpush: { headers: { Urgency: 'high', TTL: '900' } } })));
  const esiti = [];
  for (let i = 0; i < messaggi.length; i += 50) esiti.push(...UrlFetchApp.fetchAll(messaggi.slice(i, i + 50).map(m => richiesta(m, false))));
  if (esiti[0].getResponseCode() !== 200) { memoria.remove('appena'); throw new Error(spiega(esiti[0])); }
  let persi = 0;
  esiti.slice(1).forEach((r, i) => {
    if (r.getResponseCode() === 200) return;
    persi++;
    if (r.getResponseCode() === 404) UrlFetchApp.fetch('https://firestore.googleapis.com/v1/' + iphone[i].nome, { method: 'delete', headers: come.headers, muteHttpExceptions: true });   // app tolta dalla Home
  });
  return { ok: true, iphone: iphone.length - persi, avviso: persi ? (persi === 1 ? '1 iPhone non riceve più le notifiche: deve riattivarle.' : persi + ' iPhone non ricevono più le notifiche: devono riattivarle.') : '' };
}

// 15 minuti: se un telefono era spento, non deve ricevere la domanda ore dopo
const android = dati => ({ topic: 'residenti', data: dati, android: { priority: 'HIGH', ttl: '900s' } });

const richiesta = (messaggio, soloProva) => ({
  url: `https://fcm.googleapis.com/v1/projects/${PROGETTO}/messages:send`, method: 'post', contentType: 'application/json',
  headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROGETTO },
  payload: JSON.stringify({ message: messaggio, validateOnly: soloProva }), muteHttpExceptions: true
});

function spiega(r) {
  let m = r.getContentText(); try { m = JSON.parse(m).error.message; } catch (_) {}
  return 'Google risponde ' + r.getResponseCode() + ': ' + String(m).slice(0, 300);
}

/** Da eseguire una volta dall'editor: dà i permessi e controlla che tutto funzioni, senza mandare niente a nessuno. */
function prova() {
  const r = UrlFetchApp.fetchAll([richiesta(android({ tipo: 'prova' }), true)])[0];
  console.log(r.getResponseCode() === 200 ? 'TUTTO A POSTO. Ora puoi fare la distribuzione.' : 'NON FUNZIONA. ' + spiega(r));
}
