// Versione 3: domanda a tutti, domanda a una persona sola, chiamate nell'app, promemoria agli iPhone.
// Manda le notifiche ai residenti. Va su script.google.com, con lo stesso account Google
// che è Proprietario del progetto Firebase. Nessuna password qui dentro: usa il permesso di quell'account.
const PROGETTO = 'presenze-preziosina';
const DATI = `https://firestore.googleapis.com/v1/projects/${PROGETTO}/databases/(default)/documents/`;

function doPost(e) {
  let r;
  try { const d = JSON.parse(e.postData.contents); r = d.tipo ? uno(d) : manda(d.token); } catch (x) { r = { ok: false, errore: String(x.message || x) }; }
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

/** Una persona sola. d.tipo: "dove" (con rid), "chiama" (con id della chiamata), "fine" (riagganciato prima della risposta). */
function uno(d) {
  if (!d.token) throw new Error('manca l\'accesso');
  const come = { headers: { Authorization: 'Bearer ' + d.token }, muteHttpExceptions: true };
  const leggi = p => { const r = UrlFetchApp.fetch(DATI + p, come); return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()).fields : null; };
  const id = String(d.id || ''), codice = /^[A-Za-z0-9_-]{20,64}$/;
  let rid = String(d.rid || ''), dati, ttl;
  if (d.tipo === 'chiama') {
    const c = codice.test(id) && leggi('chiamate/' + id);
    if (!c || c.stato.stringValue !== 'squilla') throw new Error('la chiamata non è più attiva');
    rid = c.rid.stringValue; dati = { tipo: 'chiama', id: id, nome: c.nome.stringValue }; ttl = '30s';
  } else if (d.tipo === 'fine') { if (!codice.test(id)) throw new Error('richiesta non valida'); dati = { tipo: 'fine', id: id }; ttl = '60s'; }
  else if (d.tipo === 'dove') {
    const q = codice.test(rid) && leggi('domande/' + rid);
    if (!q || Date.now() - new Date(q.quando.timestampValue).getTime() > 600000) throw new Error('nessuna domanda trovata');
    dati = { tipo: 'dove', quando: String(new Date(q.quando.timestampValue).getTime()) }; ttl = '900s';
  } else throw new Error('richiesta non valida');
  if (!codice.test(rid)) throw new Error('persona non trovata');

  // telefoni Android di quella persona, poi il suo iPhone. "avvisi" lo legge solo lo staff: se è vietato, chi chiede non è dello staff
  const a = UrlFetchApp.fetch(DATI + 'avvisi/' + rid, come);
  if (a.getResponseCode() !== 200 && a.getResponseCode() !== 404) throw new Error('questo account non fa parte dello staff');
  const p = UrlFetchApp.fetch(DATI.slice(0, -1) + ':runQuery', { method: 'post', contentType: 'application/json', headers: come.headers, muteHttpExceptions: true,
    payload: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'pulsanti' }], where: { fieldFilter: { field: { fieldPath: 'rid' }, op: 'EQUAL', value: { stringValue: rid } } } } }) });
  if (p.getResponseCode() !== 200) throw new Error('questo account non fa parte dello staff');
  const token = JSON.parse(p.getContentText()).map(x => x.document && x.document.fields.token && x.document.fields.token.stringValue).filter(Boolean);
  const messaggi = token.map(t => ({ token: t, data: dati, android: { priority: 'HIGH', ttl: ttl } }));
  if (d.tipo === 'dove' && a.getResponseCode() === 200) messaggi.push({ token: JSON.parse(a.getContentText()).fields.token.stringValue, data: dati, webpush: { headers: { Urgency: 'high', TTL: '900' } } });
  if (!messaggi.length) throw new Error(d.tipo === 'dove' ? 'questa persona non ha l\'app aggiornata né le notifiche attive.' : 'questa persona non ha l\'app Android aggiornata.');
  const esiti = UrlFetchApp.fetchAll(messaggi.map(m => richiesta(m, false))), ok = esiti.filter(r => r.getResponseCode() === 200).length;
  if (!ok) throw new Error(esiti[0].getResponseCode() === 404 ? 'il telefono non è più raggiungibile: deve riaprire l\'app.' : spiega(esiti[0]));
  return { ok: true, inviati: ok };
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

// ---------------- promemoria agli iPhone ----------------
// Sugli Android ci pensa l'app. Google fa partire questi con uno scarto fino a 15 minuti.
const ORARI = [[9, 0], [13, 0], [18, 30], [22, 0]];

/** Tutti i documenti di una raccolta, letti con i permessi del proprietario del progetto. */
function raccolta(nome) {
  const out = {}; let pagina = '';
  do {
    const r = UrlFetchApp.fetch(DATI + nome + '?pageSize=300' + (pagina ? '&pageToken=' + encodeURIComponent(pagina) : ''),
      { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROGETTO }, muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('non riesco a leggere ' + nome + '. ' + spiega(r));
    const j = JSON.parse(r.getContentText());
    (j.documents || []).forEach(d => { out[d.name.split('/').pop()] = d.fields || {}; });
    pagina = j.nextPageToken || '';
  } while (pagina);
  return out;
}

/** La chiamano gli orari qui sopra: chiede a ogni iPhone se lo stato è ancora giusto. */
function promemoria() {
  const ultima = raccolta('richieste').ultima;
  if (ultima && Date.now() - new Date(ultima.quando.timestampValue).getTime() < 30 * 60 * 1000) return console.log('Saltato: la residenza lo ha appena chiesto.');
  const iphone = raccolta('avvisi'), persone = raccolta('pubblici');
  const lista = Object.keys(iphone).filter(id => persone[id] && iphone[id].token && !(iphone[id].promemoria && iphone[id].promemoria.booleanValue === false));
  let arrivati = 0;
  for (let i = 0; i < lista.length; i += 50) {
    const gruppo = lista.slice(i, i + 50);
    UrlFetchApp.fetchAll(gruppo.map(id => richiesta({ token: iphone[id].token.stringValue,
      data: { tipo: 'dove', promemoria: '1', stato: persone[id].stato.stringValue }, webpush: { headers: { Urgency: 'high', TTL: '3600' } } }, false)))
      .forEach(r => { if (r.getResponseCode() === 200) arrivati++; });
  }
  console.log('Promemoria mandati: ' + arrivati + ' su ' + lista.length + '.');
}

/** Da eseguire una volta dall'editor. Rifarlo non crea doppioni e non manda niente. */
function attivaPromemoria() {
  const n = Object.keys(raccolta('avvisi')).length; raccolta('pubblici');
  togliOrari();
  ORARI.forEach(o => ScriptApp.newTrigger('promemoria').timeBased().everyDays(1).atHour(o[0]).nearMinute(o[1]).inTimezone('Europe/Rome').create());
  console.log('PROMEMORIA ATTIVI, ' + ORARI.length + ' al giorno. iPhone registrati adesso: ' + n + '.');
}

/** Per spegnerli tutti. */
function spegniPromemoria() { togliOrari(); console.log('Promemoria spenti.'); }

function togliOrari() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'promemoria').forEach(t => ScriptApp.deleteTrigger(t));
}
