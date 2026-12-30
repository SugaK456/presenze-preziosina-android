// Chi riceve la chiamata. L'offerta di chi chiama è in chiamate/{id}; qui si scrive la risposta, poi l'audio va diretto.
const X = JSON.parse(Linea.dati()), T = (it, en) => X.lingua === 'en' ? en : it, $ = s => document.querySelector(s);
const DOC = `${X.firestore}/v1/projects/${X.progetto}/databases/(default)/documents/chiamate/${X.id}`, K = X.chiave ? 'key=' + encodeURIComponent(X.chiave) : '';
let pc = null, micro = null, canale = null, finita = false, inizio = 0, orologio = 0, guarda = 0;
document.documentElement.lang = X.lingua;
$('#nome').textContent = X.nome; $('#stato').textContent = T("Ti chiama nell'app Presenze", 'Is calling you in the Presenze app');
$('#rifiuta').textContent = T('Rifiuta', 'Decline'); $('#si').textContent = T('Rispondi', 'Answer'); $('#muto').textContent = T('Muto', 'Mute'); $('#alto').textContent = T('Altoparlante', 'Speaker'); $('#fine').textContent = T('Chiudi la chiamata', 'Hang up');

const leggi = async () => { const r = await fetch(`${DOC}?${K}`, { cache: 'no-store' }); if (r.status === 404) return null; if (!r.ok) throw new Error('HTTP ' + r.status); const f = (await r.json()).fields; return { stato: f.stato.stringValue, offerta: f.offerta.stringValue, ice: f.ice?.stringValue }; };
// se chi chiama riaggancia prima della risposta, il documento sparisce
async function controlla(){ if (pc || finita) return; try { const d = await leggi(); if (!pc && (!d || d.stato !== 'squilla')) { finita = true; return d ? Linea.chiudi() : Linea.persa(); } } catch {} if (!pc) guarda = setTimeout(controlla, 2500); }
controlla();

function chiudi(testo){
  if (finita) return; finita = true; clearInterval(orologio); clearTimeout(guarda);
  try { canale?.readyState === 'open' && canale.send('fine'); } catch {}
  $('#stato').textContent = testo; $('#nota').textContent = ''; $('#linea').hidden = $('#arrivo').hidden = true;
  setTimeout(() => { micro?.getTracks().forEach(t => t.stop()); pc?.close(); Linea.chiudi(); }, 1300);
}
window.senzaMicrofono = () => { $('#stato').textContent = T('Per parlare serve il microfono. Consentilo e tocca Rispondi.', 'To talk, the app needs the microphone. Allow it and tap Answer.'); };

const raccolti = p => new Promise(ok => { if (p.iceGatheringState === 'complete') return ok(); const t = setTimeout(ok, 3000); p.addEventListener('icegatheringstatechange', () => { if (p.iceGatheringState === 'complete') { clearTimeout(t); ok(); } }); });
window.rispondi = async () => {
  if (pc || finita) return; clearTimeout(guarda);
  $('#arrivo').hidden = true; $('#linea').hidden = false; $('#stato').textContent = T('Collego…', 'Connecting…'); $('#nota').textContent = T('Tieni aperta questa schermata mentre parli.', 'Keep this screen open while you talk.');
  try {
    const d = await leggi(); if (!d || d.stato !== 'squilla') return chiudi(T('La chiamata è già finita', 'The call has already ended'));
    micro = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    pc = new RTCPeerConnection({ iceServers: JSON.parse(d.ice || '[]') });
    pc.ontrack = e => { $('#voce').srcObject = e.streams[0] || new MediaStream([e.track]); $('#voce').play().catch(() => {}); };
    pc.ondatachannel = e => { canale = e.channel; canale.onmessage = m => m.data === 'fine' && chiudi(T('Chiamata finita', 'Call ended')); };
    let persa = 0;
    pc.onconnectionstatechange = () => { const s = pc.connectionState; clearTimeout(persa);
      if (s === 'connected') { if (!inizio) { inizio = Date.now(); orologio = setInterval(segna, 1000); } segna(); }
      else if (s === 'disconnected') { $('#stato').textContent = T('Linea debole…', 'Weak connection…'); persa = setTimeout(() => chiudi(T('Chiamata interrotta', 'Call dropped')), 8000); }
      else if (s === 'failed') chiudi(inizio ? T('Chiamata interrotta', 'Call dropped') : T('Non riesco a collegarmi. Prova con il Wi-Fi.', 'Cannot connect. Try on Wi-Fi.')); };
    await pc.setRemoteDescription({ type: 'offer', sdp: d.offerta });
    micro.getTracks().forEach(t => pc.addTrack(t, micro));
    await pc.setLocalDescription(await pc.createAnswer()); await raccolti(pc);
    const r = await fetch(`${DOC}?updateMask.fieldPaths=stato&updateMask.fieldPaths=risposta&currentDocument.exists=true&${K}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { stato: { stringValue: 'risposta' }, risposta: { stringValue: pc.localDescription.sdp } } }) });
    if (!r.ok) return chiudi(T('La chiamata è già finita', 'The call has already ended'));
    setTimeout(() => { if (!inizio) chiudi(T('Non riesco a collegarmi. Prova con il Wi-Fi.', 'Cannot connect. Try on Wi-Fi.')); }, 20000);
  } catch (e) { console.warn('chiamata:', e.name, e.message); chiudi(e.name === 'NotAllowedError' ? T('Microfono non consentito', 'Microphone not allowed') : T('Non riesco a rispondere. Controlla la rete.', 'Cannot answer. Check your connection.')); }
};
const segna = () => { const s = Math.floor((Date.now() - inizio) / 1000); $('#stato').textContent = T('In linea, ', 'Connected, ') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
$('#si').onclick = () => Linea.rispondi();
$('#rifiuta').onclick = () => { finita = true; Linea.rifiuta(); };
$('#fine').onclick = () => chiudi(T('Chiamata finita', 'Call ended'));
$('#muto').onclick = e => { const m = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', m); micro?.getAudioTracks().forEach(t => t.enabled = !m); };
$('#alto').onclick = e => { const a = e.target.getAttribute('aria-pressed') !== 'true'; e.target.setAttribute('aria-pressed', a); Linea.altoparlante(a); };
