// Funzioni comuni e dati del telefono (oggetto Presenze, vedi MainActivity.kt)
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ORE_DA_VERIFICARE = 24, ctx = {};
const oreDa = ts => ts ? (Date.now() - ts) / 36e5 : null;
const nomeCompleto = r => `${r.nome ?? ''} ${r.cognome ?? ''}`.trim();
let cleanup = [], pendingSet = null;
const clean = () => { cleanup.forEach(f => { try { f(); } catch {} }); cleanup = []; };
const clearSetParam = () => { pendingSet = null; };

// Indirizzo, punto di raccolta e telefono arrivano da residenza.js del sito: letti come testo, mai eseguiti
let RESIDENZA = { nome: 'Residenza Universitaria Preziosina', indirizzo: '', puntoRaccolta: '', puntoRaccoltaEn: '', telefonoReception: '' };
function leggiResidenza(testo){
  if (!testo || !testo.includes('export const RESIDENZA')) return;
  testo = testo.replace(/^\s*\/\/.*$/gm, '');
  for (const k of Object.keys(RESIDENZA)) {
    const m = testo.match(new RegExp('\\b' + k + '\\s*:\\s*([\'"`])((?:\\\\.|(?!\\1)[^\\\\\\n])*)\\1'));
    if (m) RESIDENZA[k] = m[2].replace(/\\(.)/g, '$1').slice(0, 300);
  }
}
let ascolta = null;
const store = {
  demo: false, myId: () => '',
  subscribeMine(cb){
    ascolta = () => {
      const d = JSON.parse(window.Presenze.stato());
      if (!d.collegato) return cb(null);
      cb({ nome: d.nome, cognome: d.cognome, camera: d.stanza || '–', piano: d.piano, stato: d.stato || 'dentro', ignoto: !d.stato, aggiornato: d.ora || null,
        _pending: d.esito === 'invio' || d.esito === 'coda', coda: d.esito === 'coda', codiceNo: d.esito === 'codice', attenta: d.inCorso, chiesta: d.chiesta, microfono: d.microfono, chiamate: d.chiamate, microfonoSi: d.microfonoSi, daDirezione: d.daDirezione, wifi: d.wifi, serveMicrofono: d.serveMicrofono,
        promemoria: d.promemoria, orari: d.orari, notifiche: d.notifiche, widget: d.widget,
        versione: d.versione, nuova: d.nuova, autoAgg: d.autoAgg, autoPossibile: d.autoPossibile, faseAgg: d.faseAgg, nonOra: d.nonOra }, null, []);
    };
    ascolta(); return () => { ascolta = null; };
  },
  setStato(_, s){ window.Presenze.segna(s); }
};
