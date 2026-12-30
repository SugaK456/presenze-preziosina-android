/* =====================================================================
   APP DELLO STUDENTE
   Quattro sezioni: Stato, Emergenza, Widget, Profilo. Italiano e inglese.
   ===================================================================== */
// Dentro l'app Android il telefono offre l'oggetto Presenze (vedi MainActivity.kt); nella web app non c'è.
const NATIVO = window.Presenze || null;
const memoria = { get(k){ try { return localStorage.getItem(k); } catch { return null; } }, set(k, v){ try { localStorage.setItem(k, v); } catch {} } };
let lingua = memoria.get('preziosina_lingua') || ((navigator.language || 'it').toLowerCase().startsWith('it') ? 'it' : 'en');
const T = (it, en) => lingua === 'it' ? it : en;
let linguaStudente = lingua, demoSenzaRete = false;   // la vista dello staff resta in italiano

const ico = (d, n = 24) => `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  stato: '<path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M2 21h20M12.5 12v.5"/>',
  emergenza: '<path d="M6 17v-5a6 6 0 0 1 12 0v5M4 21h16v-4H4zM12 2v1M3.5 6l1 .7M20.500 6l-1 .7"/>',
  widget: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M9.500 13h5M9.500 16.500h5M9.500 7h5v2.500h-5z"/>',
  profilo: '<rect x="2" y="5" width="20" height="14" rx="3"/><circle cx="8" cy="11" r="2"/><path d="M5 16c.6-1.600 5.400-1.600 6 0M14.500 10H19M14.500 14H18"/>',
  esco: '<path d="M10 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h4M10 12h11M17 8l4 4-4 4"/>',
  rientro: '<path d="M14 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M3 12h11M10 8l4 4-4 4"/>',
  ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>'
};

/* ---------- La tessera in piedi: disegnata con i piedi sull'origine (0,0) ---------- */
function personaggio(stato, stanza, attenta = false){
  const fuori = stato === 'fuori', b = attenta ? '#F5B82E' : fuori ? '#E8604F' : '#7FD9B2', t = attenta ? '#FFF1CC' : fuori ? '#FBE9E6' : '#E4F5EC', E = '#121212';
  const n = String(stanza ?? '').trim().slice(0, 8) || '–', fs = n.length <= 3 ? 38 : n.length === 4 ? 31 : n.length <= 5 ? 25 : 17;
  const arto = d => `<path d="${d}" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round"/>`;
  const gamba = (k, x) => `<g class="${k}"><path d="M${x} -36V-8" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M${x - 8} -1a9 9 0 0 1 9-10h5a11 11 0 0 1 10 10z" fill="${b}"/></g>`;
  return `<ellipse cx="0" cy="1" rx="66" ry="7" fill="#000" opacity=".2"/>${gamba('g1', -26)}${gamba('g2', 24)}<g class="corpo">`
    + arto('M-76 -84Q-94 -76 -91 -56') + arto(fuori ? 'M76 -92Q96 -100 97 -124' : 'M76 -84Q94 -76 91 -56')
    + `<rect x="-80" y="-136" width="160" height="104" rx="15" fill="#fff"/><path d="M-80 -52H80V-47A15 15 0 0 1 65 -32H-65A15 15 0 0 1 -80 -47Z" fill="${b}"/>`
    + `<rect x="-69" y="-124" width="54" height="62" rx="13" fill="${t}"/>`
    + `<ellipse cx="-52" cy="-98" rx="4.600" ry="6" fill="${E}"/><ellipse cx="-32" cy="-98" rx="4.600" ry="6" fill="${E}"/><circle cx="-50.500" cy="-100.500" r="1.700" fill="#fff"/><circle cx="-30.500" cy="-100.500" r="1.700" fill="#fff"/>`
    + (attenta ? `<path d="M-58 -110q5-4 10-1M-36 -111q5-3 10 1" stroke="${E}" stroke-width="2.600" fill="none" stroke-linecap="round"/><ellipse cx="-42" cy="-79" rx="4" ry="5" fill="${E}"/>` : fuori ? `<path d="M-50 -85h16a8 9 0 0 1-16 0z" fill="${E}"/>` : `<path d="M-50 -84q8 8 16 0" stroke="${E}" stroke-width="3" fill="none" stroke-linecap="round"/>`)
    + `<text x="33" y="-108" text-anchor="middle" font-family="Figtree,system-ui,sans-serif" font-weight="600" font-size="13" fill="#55605B">${T('Stanza', 'Room')}</text>`
    + `<text x="33" y="${-84 + fs * .35}" text-anchor="middle" font-family="Gabarito,system-ui,sans-serif" font-weight="800" font-size="${fs}" fill="${E}">${esc(n)}</text></g>`;
}
const figura = (stato, stanza) => `<svg viewBox="-104 -142 208 152" role="img" aria-label="${T('La tua tessera', 'Your key card')}">${personaggio(stato, stanza)}</svg>`;

/* ---------- Come appare il widget sulla Home ---------- */
function anteprimaWidget(me){
  const f = me.stato === 'fuori';
  return `<div class="anteprima ${me.attenta ? 'attenta' : f ? 'fuori' : ''}" aria-hidden="true"><span class="lato"><svg viewBox="-104 -142 208 152">${personaggio(f ? 'fuori' : 'dentro', me.camera, me.attenta)}</svg></span><span class="dx"><b>${f ? T('Sei fuori', "You're out") : T('Sei dentro', "You're in")}</b><small>${esc(quandoTesto(me.aggiornato))}</small><span class="due2"><i>${T('Esco', 'Leaving')}</i><i>${T('Rientro', 'Back')}</i></span></span></div>`;
}

/* ---------- La scena: sezione della residenza, camera a sinistra e strada a destra ---------- */
function scenaSVG(){
  const h = new Date().getHours(), notte = h < 7 || h >= 18;
  const fin = (x, y, w, H, col) => `<rect x="${x}" y="${y}" width="${w}" height="${H}" rx="2" fill="${col}"/>`;
  const palazzo = (x, y, w, col, luce, n) => { let s = `<rect x="${x}" y="${y}" width="${w}" height="${280 - y}" fill="${col}"/>`;
    for (let r = 0; r * 26 + y + 14 < 250; r++) for (let k = 0; k < n; k++) s += fin(x + 11 + k * ((w - 10) / n), y + 14 + r * 26, 10, 14, (r * 5 + k * 3) % 4 === 1 ? '#F2A08F' : luce); return s; };
  return `<svg class="scena" viewBox="0 0 390 300" aria-hidden="true"><g class="mondo">
    <rect x="-300" y="-900" width="710" height="1180" fill="#1C6E52"/><rect x="-300" y="278" width="710" height="60" fill="#0D3A2B"/>
    <rect x="66" y="62" width="92" height="104" rx="6" fill="#0D3A2B"/><rect x="73" y="69" width="78" height="90" rx="3" fill="${notte ? '#16513D' : '#7FD9B2'}"/>
    ${notte ? '<path d="M128 84a16 16 0 1 0 10 27a13 13 0 0 1-10-27z" fill="#E4F5EC"/>' : '<circle cx="128" cy="96" r="13" fill="#fff"/>'}<path d="M112 69v90M73 116h78" stroke="#0D3A2B" stroke-width="5"/>
    <path d="M292 122h92" stroke="#0D3A2B" stroke-width="7" stroke-linecap="round"/><rect x="300" y="84" width="11" height="35" rx="2" fill="#7FD9B2"/><rect x="313" y="76" width="13" height="43" rx="2" fill="#2F8A69"/><rect x="328" y="88" width="10" height="31" rx="2" fill="#E4F5EC"/><path d="M340 119l12-32 9 3-11 29z" fill="#2F8A69"/>
    <path d="M52 278v-58a6 6 0 0 1 12 0v22h92a14 14 0 0 1 14 14v22h-12v-12H64v12z" fill="#0D3A2B"/><path d="M64 226h30a8 8 0 0 1 8 8v8H64z" fill="#E4F5EC"/><path d="M104 232h52a14 14 0 0 1 14 14v14H104z" fill="#2F8A69"/>
    <path d="M350 278l-6-30h34l-6 30z" fill="#7FD9B2"/><path d="M361 248c-2-22-14-30-22-32 0 16 8 28 22 32zM361 248c0-26 10-36 20-40 2 20-6 34-20 40z" fill="#2F8A69"/>
    <rect x="430" y="-900" width="900" height="1180" fill="#C2372E"/>
    ${notte ? '<path d="M740 34a22 22 0 1 0 14 37a18 18 0 0 1-14-37z" fill="#FBE9E6"/>' : '<circle cx="742" cy="54" r="19" fill="#FBE9E6"/>'}
    ${palazzo(470, 128, 74, '#A92C25', '#C2372E', 3)}${palazzo(552, 88, 62, '#9C2721', '#B9342B', 2)}${palazzo(620, 146, 78, '#A92C25', '#C2372E', 3)}${palazzo(706, 108, 130, '#9C2721', '#B9342B', 4)}
    <rect x="430" y="278" width="900" height="60" fill="#5E1410"/><path d="M430 278h900" stroke="#7A1C17" stroke-width="6"/>
    <path d="M741 278v-66" stroke="#5E1410" stroke-width="8" stroke-linecap="round"/><circle cx="741" cy="188" r="32" fill="#7A1C17"/><circle cx="722" cy="206" r="19" fill="#7A1C17"/>
    <path d="M489 278V146q0-14 16-14h10" stroke="#5E1410" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M506 133h24l-5 13h-14z" fill="#FBE9E6"/>
    <path d="M400 -900h40v958h-40z" fill="#0A2D21"/><path d="M400 84h40v194h-40z" fill="#16513D"/><rect x="396" y="50" width="48" height="36" rx="4" fill="#0A2D21"/><rect x="396" y="276" width="48" height="62" fill="#0A2D21"/>
    <g class="anta"><rect x="432" y="86" width="60" height="191" rx="3" fill="#E4F5EC"/><circle cx="483" cy="186" r="4.500" fill="#1C6E52"/></g>
    <g class="chi"></g></g></svg>`;
}

/* ---------- finestre dell'app (al posto di alert e confirm) ---------- */
function chiedi(testo, si = T('Conferma', 'Confirm'), no = T('Annulla', 'Cancel')){
  return new Promise(ok => {
    const d = document.createElement('dialog'); d.className = 'fin';
    const p = document.createElement('p'); p.textContent = testo; const g = document.createElement('div');
    const bott = (t, v) => { const b = document.createElement('button'); b.textContent = t; b.onclick = () => { d.close(); ok(v); }; g.append(b); };
    bott(si, true); if (no) bott(no, false);
    d.append(p, g); d.oncancel = () => ok(false); d.onclose = () => d.remove();
    document.body.append(d); d.showModal();
  });
}
const avvisa = testo => chiedi(testo, T('Ho capito', 'Got it'), null);

function coloreBarra(c, sotto = '#FFFFFF'){ document.querySelector('meta[name=theme-color]').content = c; NATIVO?.barra(c, sotto); }
function quandoTesto(ts){
  if (!ts) return '—';
  const d = new Date(ts), oggi = new Date(), ieri = new Date(); ieri.setDate(oggi.getDate() - 1);
  const o = d.toLocaleTimeString(T('it-IT', 'en-GB'), { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === oggi.toDateString()) return T(`oggi alle ${o}`, `today at ${o}`);
  if (d.toDateString() === ieri.toDateString()) return T(`ieri alle ${o}`, `yesterday at ${o}`);
  const g = d.toLocaleDateString(T('it-IT', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' });
  return T(`${g} alle ${o}`, `${g} at ${o}`);
}
function cambiaLingua(poi){ lingua = linguaStudente = lingua === 'it' ? 'en' : 'it'; memoria.set('preziosina_lingua', lingua); NATIVO?.lingua(lingua); document.documentElement.lang = lingua; poi(); }
const pianoTesto = p => Number(p) === 0 ? T('piano terra', 'ground floor') : T(`piano ${p}`, `floor ${p}`);

/* ---------- Accesso ---------- */
function viewLogin(){
  clean(); document.body.classList.add('studente'); coloreBarra('#1C6E52'); document.documentElement.lang = lingua;
  app.innerHTML = `<div class="st"><main class="ingresso"><div class="testa-d" style="justify-content:space-between"><a class="tondo" href="#staff">${T('Area staff', 'Staff area')}</a><button class="tondo" id="lin">${T('English', 'Italiano')}</button></div>
    <div class="fig">${figura('dentro', '?')}</div>
    <h1>${T('Dentro o fuori? Basta un tocco.', 'In or out? One tap.')}</h1>
    <p>${T("Se c'è un'emergenza, i soccorsi sanno chi cercare nella residenza.", 'In an emergency, rescuers know who to look for in the residence.')}</p>
    <button class="bt" id="go">${T('Accedi con Google', 'Sign in with Google')}</button>
    <button class="bt velato2" id="mail">${T('Accedi con email e password', 'Sign in with email and password')}</button>
    <p>${T('Prima volta e non usi Google?', 'First time, and not using Google?')} <button class="testo-b" id="nuovo">${T('Crea un account', 'Create an account')}</button></p></main></div>`;
  $('#lin').onclick = () => cambiaLingua(viewLogin); $('#mail').onclick = () => viewEmail('entra'); $('#nuovo').onclick = () => viewEmail('nuovo');
  $('#go').onclick = () => store.login();
}

/* ---------- Residenti con la propria email (Outlook, iCloud…): entra, crea account, password dimenticata ---------- */
const erroreEmail = e => ({
  'auth/email-already-in-use': T('Hai già un account con questa email. Torna indietro e accedi. Se non ricordi la password, usa «Password dimenticata».', 'You already have an account with this email. Go back and sign in. If you forgot the password, use “Forgot password”.'),
  'auth/invalid-email': T("Controlla l'indirizzo email.", 'Check the email address.'),
  'auth/weak-password': T('Password troppo semplice: usane una più lunga.', 'Password too weak: use a longer one.'),
  'auth/password-does-not-meet-requirements': T('Password troppo semplice: usane una più lunga.', 'Password too weak: use a longer one.'),
  'auth/too-many-requests': T('Troppi tentativi. Aspetta qualche minuto.', 'Too many attempts. Wait a few minutes.'),
  'auth/network-request-failed': T('Sei senza rete. Serve internet.', 'You are offline. You need internet.'),
  'auth/operation-not-allowed': T("L'accesso con email non è ancora attivo. Avvisa la residenza.", 'Email sign-in is not active yet. Tell the residence.')
}[e.code] || (/invalid|wrong|not-found/.test(e.code || '') ? T('Email o password sbagliate. Se non hai ancora un account, crealo.', 'Wrong email or password. If you have no account yet, create one.') : T('Non ha funzionato: ', 'It did not work: ') + e.message));
function viewEmail(modo, mail = ''){
  clean(); document.body.classList.add('studente'); coloreBarra('#1C6E52'); const nuovo = modo === 'nuovo', persa = modo === 'persa', V = [T('Mostra', 'Show'), T('Nascondi', 'Hide')];
  app.innerHTML = `<div class="st"><main class="ingresso"><div class="testa-d" style="justify-content:space-between"><button class="tondo" id="ind">${T('Indietro', 'Back')}</button><button class="tondo" id="lin">${T('English', 'Italiano')}</button></div>
    <form class="accesso" novalidate><h1>${nuovo ? T('Crea un account', 'Create an account') : persa ? T('Password dimenticata', 'Forgot password') : T('Accedi con la tua email', 'Sign in with your email')}</h1>
      <p>${persa ? T('Ti mandiamo un link per sceglierne una nuova.', 'We will send you a link to choose a new one.') : T("Usa l'email che hai comunicato alla residenza.", 'Use the email you gave to the residence.')}</p>
      <label for="em">Email</label><input id="em" type="email" autocomplete="username" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" value="${esc(mail)}">
      ${persa ? '' : campoPassword('pa', nuovo ? T('Scegli una password, almeno 8 caratteri', 'Choose a password, at least 8 characters') : 'Password', nuovo ? 'new-password' : 'current-password', V)}
      ${nuovo ? `<p class="nota2">${T('Non usare la password della tua casella email.', 'Do not use the password of your email account.')}</p>` : ''}
      <p class="err3" role="alert"></p><button class="bt" type="submit">${nuovo ? T('Crea account', 'Create account') : persa ? T('Manda il link', 'Send the link') : T('Accedi', 'Sign in')}</button>
      ${nuovo ? `<button class="testo-b" type="button" data-a="entra">${T('Ho già un account', 'I already have an account')}</button>` : persa ? '' : `<button class="testo-b" type="button" data-a="nuovo">${T('Crea un account', 'Create an account')}</button><button class="testo-b" type="button" data-a="persa">${T('Password dimenticata', 'Forgot password')}</button>`}</form></main></div>`;
  const f = $('.accesso'), err = t => $('.err3').textContent = t, m = () => $('#em').value.trim().toLowerCase(), b = f.querySelector('[type=submit]'), testo = b.textContent;
  attivaVedi(f); $('#ind').onclick = () => persa ? viewEmail('entra', m()) : viewLogin(); $('#lin').onclick = () => { const x = m(); cambiaLingua(() => viewEmail(modo, x)); };
  f.querySelectorAll('[data-a]').forEach(x => x.onclick = () => viewEmail(x.dataset.a, m()));
  f.onsubmit = async e => { e.preventDefault(); const p = $('#pa')?.value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m())) return err(T('Scrivi la tua email completa.', 'Enter your full email.'));
    if (m().endsWith('@' + DOMINIO_STAFF)) return err(T("Questo è un account dello staff: entra dall'Area staff.", 'This is a staff account: use the Staff area.'));
    if (!persa && !p) return err(T('Scrivi la password.', 'Enter the password.')); if (nuovo && p.length < 8) return err(T('La password deve avere almeno 8 caratteri.', 'The password needs at least 8 characters.'));
    b.disabled = true; b.textContent = T('Un momento…', 'One moment…'); err('');
    try {
      if (persa) { await store.reimposta(m()).catch(x => { if (x.code !== 'auth/user-not-found') throw x; }); b.textContent = testo; b.disabled = false; return err(T("Se c'è un account con questa email, il link è in arrivo. Guarda anche nello spam.", 'If there is an account with this email, the link is on its way. Check your spam folder too.')); }
      await (nuovo ? store.registra(m(), p) : store.entra(m(), p));
    } catch (x) { b.disabled = false; b.textContent = testo; err(erroreEmail(x)); } };
}
/* account appena creato: finché l'indirizzo non è confermato non si vede nessun dato */
function viewConferma(){
  clean(); lingua = linguaStudente; document.body.classList.add('studente'); coloreBarra('#1C6E52'); document.documentElement.lang = lingua; const no = memoria.get('preziosina_conferma') === 'no';
  app.innerHTML = `<div class="st"><main class="ingresso"><div class="testa-d" style="justify-content:flex-end"><button class="tondo" id="lin">${T('English', 'Italiano')}</button></div>
    <div class="accesso"><h1>${T('Conferma la tua email', 'Confirm your email')}</h1><p>${no ? T("Non siamo riusciti a mandare l'email a", 'We could not send the email to') : T('Abbiamo mandato un link a', 'We sent a link to')} <b class="ind-m">${esc(ctx.email)}</b>. ${no ? T('Tocca «Mandala di nuovo».', 'Tap “Send it again”.') : T("Aprilo, poi torna qui. Se non lo trovi, guarda nello spam.", "Open it, then come back here. If you can't find it, check your spam folder.")}</p>
      <p class="err3" role="status"></p><button class="bt" id="fatto">${T("L'ho confermata", 'I confirmed it')}</button><button class="bt velato2" id="ancora">${T('Mandala di nuovo', 'Send it again')}</button><button class="testo-b" id="out">${T("Usa un'altra email", 'Use another email')}</button></div></main></div>`;
  const dico = t => { const x = $('.err3'); if (x) x.textContent = t; }; let occupato = false;
  const guarda = async dillo => { if (occupato) return; occupato = true; try { if (await store.confermata()) return store.demo ? (location.hash = '') : location.reload(); if (dillo) dico(T("Non risulta ancora confermata. Apri il link nell'email, poi riprova.", 'Not confirmed yet. Open the link in the email, then try again.')); } catch (e) { if (dillo) dico(erroreEmail(e)); } finally { occupato = false; } };
  $('#fatto').onclick = () => guarda(true); $('#lin').onclick = () => cambiaLingua(viewConferma); $('#out').onclick = () => store.logout();
  $('#ancora').onclick = async e => { const b = e.target; b.disabled = true; try { await store.mandaConferma(); dico(T('Email mandata di nuovo.', 'Email sent again.')); setTimeout(() => b.disabled = false, 30000); } catch (x) { dico(erroreEmail(x)); b.disabled = false; } };
  const torna = () => { if (!document.hidden && !store.demo) guarda(false); }; document.addEventListener('visibilitychange', torna); cleanup.push(() => document.removeEventListener('visibilitychange', torna));
}

/* ---------- Accesso dello staff: nome utente e password ----------
   Il nome utente diventa un indirizzo interno (non è una casella vera). Chi scrive un'email intera usa quella. */
const DOMINIO_STAFF = 'presenze-preziosina.web.app';
const emailStaff = u => { u = u.trim().toLowerCase(); return u.includes('@') ? u : u.replace(/\s+/g, '.') + '@' + DOMINIO_STAFF; };
const erroreAccesso = e => ({
  'auth/too-many-requests': 'Troppi tentativi. Aspetta qualche minuto e riprova.',
  'auth/network-request-failed': 'Sei senza rete. Per accedere serve internet.',
  'auth/operation-not-allowed': 'L\'accesso con password non è ancora attivo su Firebase.',
  'auth/user-disabled': 'Questo account è stato disattivato.',
  'auth/weak-password': 'La password nuova è troppo semplice.',
  'auth/password-does-not-meet-requirements': 'La password nuova è troppo semplice.'
}[e.code] || (/invalid|wrong|not-found/.test(e.code || '') ? 'Nome utente o password sbagliati.' : 'Non riesco ad accedere: ' + e.message));
const campoPassword = (id, t, ac, v = ['Mostra', 'Nascondi']) => `<label for="${id}">${t}</label><span class="pw"><input id="${id}" type="password" autocomplete="${ac}" autocapitalize="none" spellcheck="false"><button type="button" data-vedi="${id}" data-t="${v}">${v[0]}</button></span>`;
const attivaVedi = el => el.querySelectorAll('[data-vedi]').forEach(b => b.onclick = () => { const i = el.querySelector('#' + b.dataset.vedi), v = i.type === 'password'; i.type = v ? 'text' : 'password'; b.textContent = b.dataset.t.split(',')[v ? 1 : 0]; });

function viewAccessoStaff(){
  clean(); document.body.classList.remove('staff'); document.body.classList.add('studente'); coloreBarra('#0D3A2B'); document.documentElement.lang = 'it';
  const altro = !store.demo && ctx.user && ctx.email;
  app.innerHTML = `<div class="st"><main class="ingresso scuro"><div class="testa-d"><a class="tondo" href="#">Indietro</a></div>
    <form class="accesso" novalidate><h1>Area staff</h1><p>Per la direttrice, la portineria e i volontari.</p>
      <label for="ut">Nome utente</label><input id="ut" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false">
      ${campoPassword('pa', 'Password', 'current-password')}
      <p class="err3" role="alert"></p><button class="bt" type="submit">Accedi</button>
      ${altro ? `<p class="nota2">Ora il sito è aperto con ${esc(ctx.email)}. Accedendo qui passi all'account staff. Widget e app Android restano collegati alla tua stanza.</p>` : '<button class="bt velato2" type="button" id="goo">Accedi con Google</button>'}
      <p class="nota2">Password dimenticata? Chiedi a chi gestisce l'app.</p></form></main></div>`;
  const f = $('.accesso'), err = t => $('.err3').textContent = t;
  attivaVedi(f); $('#goo')?.addEventListener('click', () => store.login());
  f.onsubmit = async e => { e.preventDefault(); const u = $('#ut').value, p = $('#pa').value;
    if (!u.trim() || !p) return err('Scrivi nome utente e password.');
    const b = f.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Accedo…'; err('');
    try { await store.loginStaff(emailStaff(u), p); } catch (x) { b.disabled = false; b.textContent = 'Accedi'; err(erroreAccesso(x)); } };
}

/* account con password che nessuno ha ancora abilitato */
function viewNonAbilitato(){
  clean(); document.body.classList.add('studente'); coloreBarra('#0D3A2B');
  app.innerHTML = `<div class="st"><main class="ingresso scuro"><div class="accesso"><h1>Account non abilitato</h1><p>La password è giusta, ma questo account non fa parte dello staff. Chi gestisce l'app deve abilitarlo con questo codice:</p><p class="codice-u">${esc(ctx.uid)}</p><button class="bt" id="out">Esci</button></div></main></div>`;
  $('#out').onclick = () => store.logout();
}

/* ---------- App ---------- */
const DURATA_RICHIESTA = 30 * 60e3;   // per mezz'ora l'app chiede "dove sei?", poi la richiesta scade
const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// iPhone riceve notifiche dal sito solo se è stato aggiunto alla Home e aperto da lì. Su Android ci pensa l'app.
const PUSH_IPHONE = () => !NATIVO && IPHONE && !!navigator.standalone && 'Notification' in window && 'PushManager' in window && !!store.pushAttivo;
let sezione = 'stato', sistema = /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'ios' : 'android', esitoPulsante = '';
const LINK_APK = 'https://github.com/SugaK456/presenze-preziosina-android/releases/latest/download/presenze-preziosina.apk';
function bloccoCodice(titolo, testo){
  return `<div class="codice"><div class="codice-h"><span>${esc(titolo)}</span><button class="copia" data-t="${esc(testo)}">${T('Copia', 'Copy')}</button></div><pre>${esc(testo)}</pre></div>`;
}

function viewResidente(){
  clean(); lingua = linguaStudente; document.body.classList.remove('staff'); document.body.classList.add('studente'); document.documentElement.lang = lingua;
  if (store.demo && !store.myId()) store.setMyId('francesca.deluca@gmail.com');
  const voci = [['stato', T('Stato', 'Status')], ['emergenza', T('Emergenza', 'Emergency')], ['widget', 'Widget'], ['profilo', T('Profilo', 'Profile')]];
  app.innerHTML = `<div class="st">${store.demo ? `<div class="demo">${T('Versione di prova con dati inventati', 'Trial version with made-up data')}</div>` : ''}
    <main class="vista" id="v-stato"><div class="palco">${scenaSVG()}
        <div class="testa"><span class="ciao" id="ciao"></span><span class="testa-d">${ctx.role === 'staff' ? `<a class="tondo" href="#">${T('Lista', 'List')}</a>` : ''}<button class="tondo" id="lin" aria-label="${T('Switch to English', "Passa all'italiano")}">${T('EN', 'IT')}</button></span></div>
        <div class="dico" aria-live="polite"><h1 id="dico"></h1><p class="quando" id="quando"></p><button class="annulla" id="annulla" hidden></button></div></div>
      <div class="agisci"><div class="avviso" id="avviso" hidden></div><button class="azione" id="sw"></button><button class="azione due" id="sw2" hidden></button></div></main>
    <main class="vista scorre" id="v-emergenza"></main><main class="vista scorre" id="v-widget"></main><main class="vista scorre" id="v-profilo"></main>
    <nav class="barra" aria-label="${T('Sezioni', 'Sections')}">${voci.map(([k, t]) => `<button data-v="${k}"><i>${ico(ICO[k])}</i>${t}</button>`).join('')}</nav></div>`;
  const st = $('.st'), palco = $('.palco');
  let me = null, chiestaAlle = 0, chiestaTutti = 0, chiestaMe = 0, pulsanti = [], prima = true, statoVisto = null, facciaVista = '', attesaDa = 0, fermo = 0, timerMsg, timerPasso;

  /* sezioni: il tasto Indietro del telefono riporta a Stato */
  function mostra(k){
    sezione = k;
    voci.forEach(([v]) => { $('#v-' + v).classList.toggle('on', v === k); const b = st.querySelector(`[data-v=${v}]`); v === k ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
    if (!st.querySelector('.guida')) coloreBarra(k === 'stato' && me?.stato === 'fuori' ? '#C2372E' : '#1C6E52');
  }
  st.querySelectorAll('[data-v]').forEach(b => b.onclick = () => {
    const k = b.dataset.v; if (k === sezione) { $('#v-' + k).scrollTo({ top: 0, behavior: 'smooth' }); return; }
    try { if (sezione === 'stato') history.pushState({ sezione: k }, ''); else if (k === 'stato' && history.state?.sezione) { history.back(); return; } else history.replaceState({ sezione: k }, ''); } catch {}
    mostra(k); $('#v-' + k).scrollTop = 0;
  });
  const indietro = e => mostra(e.state?.sezione || 'stato');
  addEventListener('popstate', indietro); cleanup.push(() => removeEventListener('popstate', indietro));
  $('#lin').onclick = () => cambiaLingua(viewResidente);

  function offriAnnulla(f){
    const b = $('#annulla'); clearTimeout(timerMsg); b.hidden = !f; if (!f) return;
    b.textContent = T('Ho sbagliato, annulla', 'My mistake, undo'); b.onclick = () => { b.hidden = true; f(); };
    timerMsg = setTimeout(() => b.hidden = true, 8000);
  }
  function registra(nuovo, conAnnulla = true){
    const vecchio = me.ignoto ? nuovo : me.stato === 'fuori' ? 'fuori' : 'dentro';
    if (!NATIVO) navigator.vibrate?.(30);
    store.setStato(store.myId(), nuovo);
    offriAnnulla(conAnnulla && vecchio !== nuovo ? () => { fermo = 0; registra(vecchio, false); } : null);
  }
  $('#sw').onclick = () => { if (!me || Date.now() < fermo) return; fermo = Date.now() + 900; registra(me.ignoto || me.stato === 'fuori' ? 'dentro' : 'fuori'); };
  $('#sw2').onclick = () => { if (me && Date.now() >= fermo) { fermo = Date.now() + 900; registra('fuori'); } };

  function disegnaStato(){
    // sul sito la richiesta dello staff arriva dal database; nell'app Android la tiene il telefono
    if (!NATIVO) me.chiesta = me.attenta = !!chiestaAlle && !me._pending && Date.now() - chiestaAlle < DURATA_RICHIESTA && (me.aggiornato || 0) < chiestaAlle;
    const fuori = me.stato === 'fuori', stato = fuori ? 'fuori' : 'dentro', chi = $('.chi');
    const metti = () => { chi.innerHTML = personaggio(stato, me.camera, me.attenta); };
    const faccia = stato + !!me.attenta + me.camera, nuovaFaccia = faccia !== facciaVista; facciaVista = faccia;
    palco.classList.toggle('fuori', fuori);
    if (statoVisto && statoVisto !== stato && sezione === 'stato' && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
      clearTimeout(timerPasso); palco.classList.add('anima', 'cammina');
      timerPasso = setTimeout(() => { metti(); timerPasso = setTimeout(() => palco.classList.remove('anima', 'cammina'), 680); }, 620);
    } else if (statoVisto !== stato || !chi.innerHTML || (nuovaFaccia && !palco.classList.contains('cammina'))) { clearTimeout(timerPasso); palco.classList.remove('anima', 'cammina'); metti(); }
    statoVisto = stato;
    $('#ciao').textContent = T('Ciao', 'Hi') + (me.nome ? ' ' + me.nome : '');
    $('#dico').textContent = me.ignoto ? T('Dove sei?', 'Where are you?') : fuori ? T('Sei fuori', "You're out") : T('Sei dentro', "You're in");
    const via = me.via === 'pulsante' ? T(', dal widget', ', from the widget') : '';
    const senza = demoSenzaRete || !navigator.onLine || me.coda;
    if (me._pending) attesaDa ||= Date.now(); else attesaDa = 0;
    const lento = attesaDa && Date.now() - attesaDa > 4000, q = $('#quando');
    q.classList.toggle('sosp', !!(me._pending && (senza || lento)));
    if (me.ignoto || me.codiceNo) q.textContent = me.ignoto ? T('Segnalo la prima volta', 'Tell us the first time') : T('Non registrato', 'Not saved');
    else q.innerHTML = me._pending ? ((senza || lento) ? `<span>${T('Sei senza rete. Lo invio appena torna.', 'You are offline. It will be sent once you reconnect.')}</span>` : T('Invio in corso…', 'Sending…'))
      : `${ico(ICO.ok, 20)}${T('Registrato ', 'Saved ')}${esc(quandoTesto(me.aggiornato))}${via}`;
    const ore = oreDa(me.aggiornato), av = $('#avviso');
    let testo = '', bottone = '', fai = null, dopo = null;
    if (me.codiceNo) { testo = T("Il tuo codice non vale più, quindi lo stato non parte. Ricollega l'app dal sito.", 'Your code is no longer valid, so your status is not sent. Link the app again from the website.'); bottone = T('Apri il sito', 'Open the website'); fai = () => NATIVO.apriSito(); }
    else if (me.chiesta && !me.ignoto) { testo = T(`La residenza chiede dove sei adesso. Risulti ${fuori ? 'fuori' : 'dentro'}.`, `The residence is asking where you are now. You are marked as ${fuori ? 'out' : 'in'}.`); bottone = fuori ? T('Sì, sono fuori', "Yes, I'm out") : T('Sì, sono dentro', "Yes, I'm in"); fai = () => NATIVO ? NATIVO.conferma() : registra(stato, false); }
    else if (me.attenta && !me.ignoto) { testo = T(`Controlla che il tuo status sia veritiero. Risulti ${fuori ? 'fuori' : 'dentro'}.`, `Check that your status is true. You are marked as ${fuori ? 'out' : 'in'}.`); bottone = T('Sì, è giusto', "Yes, that's right"); fai = () => NATIVO.conferma(); }
    else if (me.daDirezione || (me.segnato && msDi(me.segnato) === me.aggiornato)) testo = fuori ? T('La direzione ti ha segnato fuori. Se sei in residenza, tocca Rientro.', "The residence marked you as out. If you are in the building, tap I'm back.") : T('La direzione ti ha segnato dentro. Se sei fuori, tocca Esco.', "The residence marked you as in. If you are out, tap I'm leaving.");
    else if (fuori && ore >= 48) testo = T(`Risulti fuori da ${Math.floor(ore / 24)} giorni. Se sei già rientrato, tocca Rientro. Se resti via, controlla di aver compilato il registro assenze.`, `You have been out for ${Math.floor(ore / 24)} days. If you are already back, tap I'm back. If you are staying away, check that you filled in the absence register.`);
    else if (fuori && ore > ORE_DA_VERIFICARE) testo = T(`Risulti fuori da ${Math.floor(ore)} ore. Se sei già rientrato, tocca Rientro.`, `You have been out for ${Math.floor(ore)} hours. If you are already back, tap I'm back.`);
    else if (NATIVO && !me.ignoto && me.notifiche === false) { testo = T('Le notifiche sono bloccate. Se la residenza chiede dove sei, non te ne accorgi.', 'Notifications are blocked. If the residence asks where you are, you will not notice.'); bottone = T('Consenti', 'Allow'); fai = () => NATIVO.permesso(); }
    else if (NATIVO && !me.ignoto && me.microfono === false) { testo = T("La residenza può chiamarti nell'app, senza sapere il tuo numero. Consenti il microfono?", 'The residence can call you in the app without knowing your number. Allow the microphone?'); bottone = T('Consenti', 'Allow'); fai = () => NATIVO.microfono(); }
    else if (PUSH_IPHONE() && Notification.permission === 'default') { testo = T('Vuoi una notifica quando la residenza chiede dove sei?', 'Do you want a notification when the residence asks where you are?'); bottone = T('Attiva', 'Turn on'); fai = attivaPush; }
    else if (NATIVO && me.faseAgg === 'scarico') testo = T("Scarico la versione nuova. Alla fine l'app si chiude: riaprila.", 'Downloading the new version. The app closes when it is done: open it again.');
    else if (NATIVO && !me.ignoto && me.nuova && !me.autoAgg) { testo = T("C'è una versione nuova dell'app.", 'There is a new version of the app.'); bottone = T('Aggiorna', 'Update'); fai = () => NATIVO.aggiornaApp(); }
    else if (NATIVO && !me.ignoto && me.autoPossibile && !me.autoAgg && !me.nonOra) { testo = T("Vuoi che l'app si aggiorni da sola?", 'Do you want the app to update by itself?'); bottone = T('Attiva', 'Turn on'); fai = () => NATIVO.aggiornaApp(); dopo = () => NATIVO.nonOra(); }
    av.classList.toggle('calmo', !me.codiceNo && !me.attenta && /versione nuova|new version|aggiorni|by itself|notific|microf|microph/i.test(testo));
    av.hidden = !testo; av.classList.toggle('giallo', !!me.attenta && !me.codiceNo); av.textContent = testo;
    if (bottone) { const b = document.createElement('button'); b.textContent = bottone; b.onclick = fai; av.append(b); }
    if (dopo) { const b = document.createElement('button'); b.className = 'tenue'; b.textContent = T('Non ora', 'Not now'); b.onclick = dopo; av.append(b); }
    const sw = $('#sw'); sw.classList.toggle('rientro', fuori || !!me.ignoto); $('#sw2').hidden = !me.ignoto;
    sw.innerHTML = ico(fuori ? ICO.rientro : ICO.esco, 42) + (fuori ? `<span><b>${T('Rientro', "I'm back")}</b><small>${T('Tocca quando torni in residenza', 'Tap when you return to the residence')}</small></span>`
      : `<span><b>${T('Esco', "I'm leaving")}</b><small>${T('Tocca quando lasci la residenza', 'Tap when you leave the residence')}</small></span>`);
    if (me.ignoto) { sw.innerHTML = `${ico(ICO.rientro, 36)}<span><b>${T('Sono dentro', "I'm in")}</b></span>`; $('#sw2').innerHTML = `${ico(ICO.esco, 36)}<span><b>${T('Sono fuori', "I'm out")}</b></span>`; }
    if (sezione === 'stato' && !st.querySelector('.guida')) coloreBarra(fuori ? '#C2372E' : '#1C6E52');
  }

  function disegnaEmergenza(){
    const R = RESIDENZA, piano = me.piano != null && me.piano !== '', tel = R.telefonoReception, punto = T(R.puntoRaccolta, R.puntoRaccoltaEn || R.puntoRaccolta);
    const passi = [
      [T('Esci subito', 'Leave now'), T('Lascia tutto in stanza e avvisa chi incontri.', 'Leave everything behind and warn the people you meet.')],
      [T('Chiudi la porta', 'Close the door'), T('Una porta chiusa rallenta il fumo e il fuoco.', 'A closed door slows down smoke and fire.')],
      [T("Usa le scale, mai l'ascensore", 'Use the stairs, never the lift'), T("Scendi senza correre. L'ascensore può bloccarsi.", 'Walk down without running. The lift can get stuck.')],
      [T('Vai al punto di raccolta', 'Go to the meeting point'), punto ? esc(punto) : T('Non ancora inserito qui. Chiedi in reception dove si trova.', 'Not added here yet. Ask at reception where it is.')],
      [T('Fatti contare', 'Get counted'), T('Di\' nome e stanza allo staff. Rientra solo quando te lo dicono.', 'Tell the staff your name and room. Go back in only when they say so.')]];
    $('#v-emergenza').innerHTML = `<div class="capo"><h1>${T("Se suona l'allarme", 'If the alarm sounds')}</h1><p>${T('Cinque cose da fare, in questo ordine.', 'Five things to do, in this order.')}</p></div>
      <section class="blocco" style="padding-top:8px"><ol class="passi2" style="margin-top:4px">${passi.map(([a, b]) => `<li><div><b>${a}</b><p>${b}</p></div></li>`).join('')}</ol></section>
      <section class="campo rosa"><h2>${T('Se non riesci a uscire', "If you can't get out")}</h2><ul>
        <li>${T('Resta in stanza con la porta chiusa.', 'Stay in your room with the door closed.')}</li>
        <li>${T('Metti panni, meglio se bagnati, sotto la porta e nelle fessure.', 'Put cloths, wet if possible, under the door and in the gaps.')}</li>
        <li>${T('Se il fumo entra, apri la finestra e resta lì vicino.', 'If smoke gets in, open the window and stay close to it.')}</li>
        <li>${T('Chiama il 112 e fatti vedere.', 'Call 112 and make yourself visible.')}</li></ul>
        <a class="sos" href="tel:112"><b>112</b><span>${T('Chiama i soccorsi', 'Call for help')}</span></a></section>
      <section class="blocco"><h2>${T('Cosa dire al telefono', 'What to say on the phone')}</h2>
        <p class="detta">${T(`«Sono alla ${esc(R.nome)}${R.indirizzo ? ', ' + esc(R.indirizzo) : ''}. Mi trovo ${piano ? 'al ' + pianoTesto(esc(me.piano)) + ', ' : 'nella '}stanza ${esc(me.camera)}.»`, `“I am at ${esc(R.nome)}${R.indirizzo ? ', ' + esc(R.indirizzo) : ''}. I am ${piano ? (Number(me.piano) === 0 ? 'on the ground floor' : 'on floor number ' + esc(me.piano)) + ', ' : 'in '}room ${esc(me.camera)}.”`)}</p>
        ${R.indirizzo ? '' : `<p class="manca">${T("L'indirizzo non è ancora inserito qui. Imparalo: è la prima cosa che ti chiedono.", 'The address has not been added here yet. Learn it: it is the first thing they will ask.')}</p>`}
        <p style="margin-top:12px">${T('Spiega cosa succede e se ci sono feriti. Non riagganciare per primo.', "Explain what is happening and if anyone is hurt. Don't hang up first.")}</p>
        ${tel ? `<a class="bt chiaro" style="margin-top:16px" href="tel:${esc(tel.replace(/\s/g, ''))}">${T('Chiama la reception', 'Call reception')}: ${esc(tel)}</a>` : ''}</section>
      <section class="blocco"><h2>${T('Se in quel momento sei fuori', "If you're out at that moment")}</h2><p>${T('Non entrare nella residenza. Se lo staff ti chiama, rispondi: deve confermare che non sei dentro.', "Don't enter the residence. If the staff call you, answer: they need to confirm you are not inside.")}</p>
        <p class="nota" style="margin-top:18px">${T('Segui sempre lo staff e il piano di emergenza della residenza.', 'Always follow the staff and the emergency plan of the residence.')}</p></section>`;
  }

  /* prova: dentro e fuori dal Wi-Fi della residenza */
  function wifiAuto(){
    const w = me.wifi; if (!w) return '';
    const apre = $('#wf-diario')?.open ? 'open' : '', q = x => new Date(x).toLocaleString(lingua === 'en' ? 'en-GB' : 'it-IT', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const ora = { casa: T('Sei sul Wi-Fi della residenza.', 'You are on the residence Wi-Fi.'), altro: T('Sei su un altro Wi-Fi.', 'You are on another Wi-Fi.'), no: T('Non sei su un Wi-Fi.', 'You are not on Wi-Fi.') }[w.ora];
    return `<section class="blocco">${w.reti ? `<button class="riga-sw" id="wifi" role="switch" aria-checked="${w.attivo}"><span><b>${T('Wi-Fi automatico (prova)', 'Automatic Wi-Fi (trial)')}</b><small>${T('Dentro quando ti colleghi, fuori se manca da 10 minuti', 'In when you connect, out after 10 minutes without it')}</small></span><i></i></button><p style="margin-top:12px">${ora} ${T('Se tocchi Esco o Rientro, vale quello finché non ti colleghi o ti stacchi.', 'If you tap a button, it wins until you connect or disconnect.')}</p>`
      : `<h2>${T('Wi-Fi automatico (prova)', 'Automatic Wi-Fi (trial)')}</h2><p>${T('Collegati al Wi-Fi della residenza, poi tocca qui sotto. L\'app lo riconoscerà da sola.', 'Connect to the residence Wi-Fi, then tap below. The app will recognise it by itself.')}</p>`}
      ${w.ora === 'altro' || !w.reti ? `<button class="bt ${w.reti ? 'chiaro' : ''}" id="wf-si" style="margin-top:14px" ${w.ora === 'no' ? 'disabled' : ''}>${w.reti ? T('Anche questo è della residenza', 'This one is the residence too') : w.ora === 'no' ? T('Prima collegati al Wi-Fi', 'Connect to Wi-Fi first') : T('Questo è il Wi-Fi della residenza', 'This is the residence Wi-Fi')}</button>` : ''}
      ${w.comune && w.ora !== 'no' ? `<p class="nota" style="margin-top:12px">${T('Questa rete ha indirizzi molto comuni: l\'app potrebbe confonderla con il Wi-Fi di un\'altra casa.', 'This network has very common addresses: the app may confuse it with another home Wi-Fi.')}</p>` : ''}
      ${w.diario.length ? `<details id="wf-diario" ${apre} style="margin-top:14px"><summary>${T('Diario della prova', 'Trial log')}</summary><div class="dentro-det"><ul style="list-style:none;margin:0;padding:0">${w.diario.map(x => `<li style="padding:7px 0"><b>${q(x.ora)}</b> ${esc(x.t)}</li>`).join('')}</ul><p class="nota" style="overflow-wrap:anywhere">${T('Rete', 'Network')}: ${esc(w.dati || '–')}</p>${w.reti ? `<button class="bt chiaro" id="wf-no" style="margin-top:10px">${T('Dimentica la rete', 'Forget the network')}</button>` : ''}</div></details>` : ''}</section>`;
  }

  /* nell'app Android la sezione Widget contiene widget e promemoria */
  function disegnaTelefono(){
    const el = $('#v-widget');
    el.innerHTML = `<div class="capo"><h1>${T('Widget e promemoria', 'Widget and reminders')}</h1><p>${T("Segna quando esci e rientri senza aprire l'app.", 'Mark when you leave and return without opening the app.')}</p>${anteprimaWidget(me)}</div>
      <section class="blocco"><h2>${me.widget ? T('Il widget è sulla Home', 'The widget is on your Home screen') : T('Metti il widget sulla Home', 'Put the widget on your Home screen')}</h2>
        <p>${me.widget ? T('Tocca Esco o Rientro da lì: lo stato parte subito.', 'Tap Leaving or Back from there: your status is sent at once.') : T('Un tocco qui sotto, poi conferma.', 'One tap below, then confirm.')}</p>
        <button class="bt ${me.widget ? 'chiaro' : ''}" id="metti" style="margin-top:14px">${me.widget ? T('Aggiungine un altro', 'Add another one') : T('Aggiungi il widget alla Home', 'Add the widget to the Home screen')}</button></section>
      <section class="blocco"><button class="riga-sw" id="prom" role="switch" aria-checked="${me.promemoria}"><span><b>${T('Promemoria', 'Reminders')}</b><small>${T("Ti chiede se sei ancora dentro o fuori", 'Asks if you are still in or out')}</small></span><i></i></button>
        <ul class="orari ${me.promemoria ? '' : 'spenti'}">${me.orari.map(o => `<li>${esc(o)}</li>`).join('')}</ul>
        ${me.promemoria && !me.notifiche ? `<div class="avviso" style="margin-top:14px">${T('Le notifiche sono bloccate, quindi i promemoria non arrivano.', 'Notifications are blocked, so reminders cannot reach you.')}<button id="permesso">${T('Consenti le notifiche', 'Allow notifications')}</button></div>` : ''}
        <p style="margin-top:14px">${T('Per un\'ora la tessera diventa gialla. Torna normale appena confermi o cambi stato.', 'For one hour the card turns yellow. It goes back to normal when you confirm or change your status.')}</p></section>
      ${wifiAuto()}<section class="blocco"><details><summary>${T('I promemoria non arrivano?', 'Reminders not arriving?')}</summary><div class="dentro-det"><p>${T("Se arrivano tardi o mai, togli i limiti di batteria all'app nelle impostazioni del telefono.", 'If they arrive late or never, remove the battery limits for this app in your phone settings.')}</p><button class="bt chiaro" id="impo">${T('Apri le impostazioni', 'Open settings')}</button></div></details></section>`;
    $('#metti').onclick = () => NATIVO.aggiungiWidget();
    $('#prom').onclick = () => NATIVO.promemoria(!me.promemoria);
    $('#permesso')?.addEventListener('click', () => NATIVO.permesso());
    $('#impo').onclick = () => NATIVO.impostazioni();
    $('#wifi')?.addEventListener('click', () => NATIVO.wifi(!me.wifi.attivo)); $('#wf-si')?.addEventListener('click', () => NATIVO.wifiImpara());
    $('#wf-no')?.addEventListener('click', async () => { if (await chiedi(T('Dimentico la rete e spengo il Wi-Fi automatico?', 'Forget the network and turn automatic Wi-Fi off?'), T('Dimentica', 'Forget'))) NATIVO.wifiDimentica(); });
  }

  function disegnaWidget(){
    if (NATIVO) return disegnaTelefono();
    const el = $('#v-widget'), p = pulsanti.slice().sort((a, b) => (b.aggiornato || 0) - (a.aggiornato || 0))[0], aperti = [...el.querySelectorAll('details')].map(d => d.open);
    const and = sistema === 'android', fu = p && richiestaPulsante(p.id, 'fuori'), de = p && richiestaPulsante(p.id, 'dentro');
    const link = p && `preziosina://collega?c=${encodeURIComponent(p.id)}&p=${encodeURIComponent(store.projectId)}&k=${encodeURIComponent(store.apiKey)}&s=${encodeURIComponent(String(me.camera ?? '').trim().slice(0, 8))}&n=${encodeURIComponent(me.nome ?? '')}&g=${encodeURIComponent(me.cognome ?? '')}&f=${encodeURIComponent(me.piano ?? '')}&t=${me.stato === 'fuori' ? 'fuori' : 'dentro'}&a=${me.aggiornato || Date.now()}`;
    const crea = `<button class="bt" id="crea">${T('Crea il mio codice', 'Create my code')}</button>`;
    const li = (a, b, c = '') => `<li><div><b>${a}</b><p>${b}</p>${c}</div></li>`;
    const fuori = me.stato === 'fuori';
    el.innerHTML = `<div class="capo"><h1>${T('Segnalo dalla Home', 'Do it from your Home screen')}</h1><p>${T("Con il widget tocchi Esco o Rientro senza aprire l'app.", "With the widget you tap I'm leaving or I'm back without opening the app.")}</p>
        ${anteprimaWidget(me)}</div>
      <section class="blocco"><div class="scelta"><button data-s="android" aria-pressed="${and}">Android</button><button data-s="ios" aria-pressed="${!and}">iPhone</button></div>
      ${and ? `<ol class="passi2">
          ${li(T("Installa l'app Presenze", 'Install the Presenze app'), T('Se Android lo chiede, consenti di installare da questa fonte.', 'If Android asks, allow installing from this source.'), `<a class="bt" href="${LINK_APK}">${T("Scarica l'app", 'Download the app')}</a>`)}
          ${li(T('Collegala al tuo profilo', 'Link it to your profile'), p ? T("L'app si apre già collegata alla tua stanza.", 'The app opens already linked to your room.') : T('Prima serve un codice personale: lo crei una volta sola.', 'You need a personal code first: you create it only once.'), p ? `<a class="bt" id="collega" href="${esc(link)}">${T("Collega l'app", 'Link the app')}</a>` : crea)}
          ${li(T('Aggiungi il widget', 'Add the widget'), T("Nell'app apri la sezione Widget e tocca «Aggiungi il widget alla Home».", 'In the app open the Widget section and tap “Add the widget to the Home screen”.'))}</ol>`
        : `<ol class="passi2">
          ${li(T("Metti l'app sulla Home", 'Put the app on your Home screen'), T('In Safari tocca Condividi, poi «Aggiungi alla schermata Home». Aprila da lì e attiva le notifiche: ti avvisa se la residenza chiede dove sei.', 'In Safari tap Share, then “Add to Home Screen”. Open it from there and turn on notifications: it alerts you if the residence asks where you are.'))}
          ${li(T('Vuoi anche il widget? Usa Comandi', 'Want the widget too? Use Shortcuts'), T("Servono circa dieci passaggi, una volta sola. L'app Comandi è già sull'iPhone.", 'It takes about ten steps, only once. The Shortcuts app is already on your iPhone.'), p ? '' : crea)}</ol>`}</section>
      ${p ? `<section class="blocco">${and ? `<details><summary>${T("«Collega l'app» non apre niente?", '“Link the app” opens nothing?')}</summary><div class="dentro-det"><p>${T("Copia questo link e nell'app tocca «Ho copiato il link».", 'Copy this link, then in the app tap “I copied the link”.')}</p>${bloccoCodice(T('Link di collegamento', 'Link'), link)}</div></details>
          <details><summary>${T('Alternativa: HTTP Shortcuts', 'Alternative: HTTP Shortcuts')}</summary><div class="dentro-det"><ol><li>${T('Installa HTTP Shortcuts dal Play Store.', 'Install HTTP Shortcuts from the Play Store.')}</li><li>${T('Tocca +, poi «Importa da cURL», e incolla il comando Esco.', 'Tap +, then “Import from cURL”, and paste the Esco command.')}</li><li>${T('Ripeti con Rientro e aggiungi i widget alla Home.', 'Repeat with Rientro and add the widgets to your Home screen.')}</li></ol>${bloccoCodice('Esco', fu.curl)}${bloccoCodice('Rientro', de.curl)}</div></details>`
        : `<details><summary>${T('Come si fa con Comandi', 'How to do it with Shortcuts')}</summary><div class="dentro-det"><ol>
            <li>${T("Apri Comandi, tocca + e aggiungi l'azione Testo. Incolla il corpo Esco.", 'Open Shortcuts, tap + and add the Text action. Paste the Esco body.')}</li>
            <li>${T("Aggiungi «Ottieni contenuto dell'URL» e incolla l'indirizzo.", 'Add “Get Contents of URL” and paste the address.')}</li>
            <li>${T('Nelle opzioni scegli metodo POST, intestazione Content-Type con valore application/json, corpo File e variabile Testo.', 'In the options choose method POST, header Content-Type with value application/json, body File and the Text variable.')}</li>
            <li>${T('Chiama il comando Esco. Ripeti con il corpo Rientro.', 'Name the shortcut Esco. Repeat with the Rientro body.')}</li>
            <li>${T('Tieni premuta la Home, tocca Modifica, Aggiungi widget, Comandi.', 'Hold the Home screen, tap Edit, Add Widget, Shortcuts.')}</li></ol>
            ${bloccoCodice(T('Indirizzo', 'Address'), fu.url)}${bloccoCodice(T('Corpo Esco', 'Esco body'), fu.body)}${bloccoCodice(T('Corpo Rientro', 'Rientro body'), de.body)}</div></details>`}
        <details><summary>${T('Prova il codice', 'Test the code')}</summary><div class="dentro-det"><p>${T('La prova cambia davvero il tuo stato. Alla fine rimettilo giusto.', 'The test really changes your status. Set it back when you finish.')}</p><div class="coppia" style="margin:0"><button class="bt rosso" id="provaF">${T('Prova Esco', 'Test Esco')}</button><button class="bt" id="provaD">${T('Prova Rientro', 'Test Rientro')}</button></div><div id="esitoProva">${esitoPulsante}</div></div></details>
        <details><summary>${T('Qualcuno ha visto il mio codice', 'Someone saw my code')}</summary><div class="dentro-det"><p>${T('Con il codice si può solo cambiare il tuo stato. Creane uno nuovo: il vecchio smette di funzionare.', 'The code can only change your status. Create a new one: the old one stops working.')}</p><button class="bt chiaro" id="rigenera">${T('Crea un codice nuovo', 'Create a new code')}</button><button class="bt quieto" id="elimina">${T('Elimina il codice', 'Delete the code')}</button></div></details></section>` : '<section class="blocco"></section>'}`;
    const det = el.querySelectorAll('details'); if (aperti.length === det.length) det.forEach((d, i) => d.open = aperti[i]);
    el.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { sistema = b.dataset.s; el.querySelectorAll('details').forEach(d => d.open = false); disegnaWidget(); });
    el.querySelectorAll('.copia').forEach(b => b.onclick = async () => {
      let ok = true;
      try { await navigator.clipboard.writeText(b.dataset.t); }
      catch { const ta = document.createElement('textarea'); ta.value = b.dataset.t; document.body.append(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); }
      b.textContent = ok ? T('Copiato', 'Copied') : T('Copia a mano', 'Copy by hand'); setTimeout(() => b.textContent = T('Copia', 'Copy'), 1800);
    });
    const errore = e => avvisa(T('Non ha funzionato: ', 'It did not work: ') + e.message);
    const nuovo = () => store.creaPulsante(me.stato || 'dentro', pulsanti);
    $('#crea')?.addEventListener('click', async ev => { const b = ev.target; b.disabled = true; try { await nuovo(); } catch (e) { b.disabled = false; errore(e); } });
    if (store.demo) $('#collega')?.addEventListener('click', e => { e.preventDefault(); avvisa(T("Nella versione di prova l'app non si collega.", 'The trial version cannot link the app.')); });
    $('#rigenera')?.addEventListener('click', async () => { if (await chiedi(T("Il vecchio codice smette di funzionare e dovrai ricollegare l'app. Continuo?", 'The old code stops working and you will have to link the app again. Continue?'), T('Crea un codice nuovo', 'Create a new code'))) nuovo().catch(errore); });
    $('#elimina')?.addEventListener('click', async () => { if (await chiedi(T('Il widget smette di funzionare. Elimino il codice?', 'The widget will stop working. Delete the code?'), T('Elimina il codice', 'Delete the code'))) Promise.all(pulsanti.map(x => store.eliminaPulsante(x.id))).catch(errore); });
    const prova = s => async () => {
      const scrivi = h => { esitoPulsante = h; const o = $('#esitoProva'); if (o) o.innerHTML = h; };
      scrivi(`<p class="esito">${T('Invio…', 'Sending…')}</p>`);
      try { await store.provaPulsante(p.id, s); scrivi(`<p class="esito">${s === 'fuori' ? T('Funziona. Ora risulti fuori.', 'It works. You are now out.') : T('Funziona. Ora risulti dentro.', 'It works. You are now in.')}</p>`); }
      catch (e) { scrivi(`<p class="esito no">${T('Non funziona: ', 'It does not work: ')}${esc(e.message)}</p>`); }
    };
    $('#provaF')?.addEventListener('click', prova('fuori')); $('#provaD')?.addEventListener('click', prova('dentro'));
  }

  /* solo nell'app Android: versione installata e aggiornamenti */
  function aggiornamenti(){
    if (!NATIVO) return '';
    const s = me.faseAgg === 'scarico' ? T("Scarico la versione nuova. Alla fine l'app si chiude: riaprila.", 'Downloading the new version. The app closes when it is done: open it again.')
      : me.faseAgg === 'errore' ? T('Non è riuscito. Controlla la rete e riprova.', 'It did not work. Check your connection and try again.')
      : me.autoAgg ? (me.nuova ? T("Una versione nuova è pronta: si installa da sola quando non usi il telefono.", 'A new version is ready: it installs by itself when you are not using the phone.') : T("L'app si aggiorna da sola.", 'The app updates by itself.'))
      : me.nuova ? T("C'è una versione nuova.", 'There is a new version.')
      : me.autoPossibile ? T("Attivali una volta: poi l'app si aggiorna da sola. Android ti chiede un permesso e può chiederti una conferma.", 'Turn them on once, then the app updates by itself. Android asks for a permission and may ask you to confirm.')
      : T('Quando esce una versione nuova ti avvisiamo, e confermi con un tocco.', 'When a new version comes out we let you know, and you confirm with one tap.');
    const b = me.faseAgg === 'scarico' ? '' : me.nuova ? T('Aggiorna adesso', 'Update now') : me.autoPossibile && !me.autoAgg ? T('Attiva gli aggiornamenti automatici', 'Turn on automatic updates') : '';
    return `<section class="blocco"><h2>${T('Aggiornamenti', 'Updates')}</h2><p>${s}</p>${b ? `<button class="bt chiaro" id="agg" style="margin-top:14px">${b}</button>` : ''}<p class="nota" style="margin-top:12px">${T('Versione', 'Version')} ${esc(me.versione)}</p></section>`;
  }

  // iPhone con le notifiche attive: promemoria agli orari fissi. null = non ancora saputo
  let promI = null;
  const iphonePronto = () => PUSH_IPHONE() && Notification.permission === 'granted';
  const leggiPromI = () => iphonePronto() && store.statoPush?.().then(x => { promI = x; if (me) disegnaProfilo(); }).catch(() => {});
  const promemoriaIphone = () => promI == null ? '' : `<section class="blocco"><button class="riga-sw" id="promi" role="switch" aria-checked="${promI}"><span><b>${T('Promemoria', 'Reminders')}</b><small>${T('Verso le 9, 13, 18:30 e 22 ti chiede se sei ancora dentro o fuori', 'Around 9:00, 13:00, 18:30 and 22:00 it asks if you are still in or out')}</small></span><i></i></button><p class="nota" style="margin-top:12px">${T('Se la residenza chiede dove sei, la notifica arriva comunque.', 'If the residence asks where you are, that notification always arrives.')}</p></section>`;
  // App Android: questo telefono riceve domande e chiamate? Se no, dice perché.
  function pronto(){
    if (me.chiamate == null) return '';
    const m = me.chiamate, serve = me.serveMicrofono, ok = !m && me.notifiche && (me.microfonoSi || !serve), r = (si, t) => `<div><dt>${t}</dt><dd>${si}</dd></div>`, si = T('Sì', 'Yes'), no = 'No';
    const perche = !m ? '' : m === 'attesa' ? T('Sto collegando il telefono, ci vuole qualche secondo.', 'Connecting this phone, it takes a few seconds.') : m === 'rete' ? T('Manca la rete. Riprova quando sei online.', 'You are offline. Try again when connected.')
      : m === 'link' ? T("Ricollega l'app: apri il sito e tocca «Collega l'app».", 'Link the app again: open the website and tap “Link the app”.') : m === 'sito' ? T("Le notifiche non sono ancora attive sul sito della residenza (manca appAndroid).", 'Notifications are not active on the residence website yet (appAndroid is missing).')
      : m.startsWith('dati') ? T('Il database ha rifiutato questo telefono. Codice ', 'The database refused this phone. Code ') + esc(m.slice(5)) + '.' : T('Google non registra questo telefono: ', 'Google cannot register this phone: ') + esc(m.slice(7));
    return `<section class="blocco"><h2>${T('Notifiche e chiamate', 'Notifications and calls')}</h2><dl class="dati">${r(m ? no : si, T('Telefono registrato', 'Phone registered'))}${r(me.notifiche ? si : no, T('Notifiche consentite', 'Notifications allowed'))}${serve || me.microfonoSi ? r(me.microfonoSi ? si : no, T('Microfono consentito', 'Microphone allowed')) : ''}</dl>
      ${perche ? `<p class="nota" style="margin-top:12px">${perche}</p>` : ''}${ok ? '' : `<button class="bt chiaro" id="ripr" style="margin-top:14px">${m ? T('Riprova', 'Try again') : !me.notifiche ? T('Consenti le notifiche', 'Allow notifications') : T('Consenti il microfono', 'Allow the microphone')}</button>`}</section>`;
  }
  function disegnaProfilo(){
    const el = $('#v-profilo'), fuori = me.stato === 'fuori', ul = a => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`;
    const collegamento = `<section class="blocco"><h2>${T('App collegata', 'App linked')}</h2><p>${me.nome ? T("C'è un errore nei tuoi dati? Dillo in reception, poi ricollega l'app dal sito.", 'Something wrong in your details? Tell reception, then link the app again from the website.') : T("Per vedere qui nome e piano, apri il sito e tocca di nuovo «Collega l'app».", 'To see your name and floor here, open the website and tap “Link the app” again.')}</p>
        <button class="bt chiaro" id="sito" style="margin-top:14px">${T('Apri il sito', 'Open the website')}</button>
        <p class="nota" style="margin-top:12px">${T("Se cambi stato dal sito, qui non lo vedi: l'app mostra l'ultimo tocco fatto da questo telefono.", 'If you change your status on the website, you will not see it here: the app shows the last tap made on this phone.')}</p></section>${pronto()}${aggiornamenti()}`;
    el.innerHTML = `<div class="capo"><h1>${T('Il tuo profilo', 'Your profile')}</h1><div class="badge2 ${fuori ? 'fuori' : ''}"><svg class="faccia" viewBox="-72 -127 60 68" aria-hidden="true"><g>${personaggio(fuori ? 'fuori' : 'dentro', '')}</g></svg><div><b>${esc(nomeCompleto(me))}</b><div class="num">${esc(me.camera)}</div><small>${T('Stanza', 'Room')}${me.piano != null && me.piano !== '' ? ', ' + pianoTesto(esc(me.piano)) : ''}</small></div></div></div>
      ${NATIVO ? collegamento : `<section class="blocco"><h2>${T('I tuoi dati', 'Your details')}</h2><dl class="dati"><div><dt>${T('Telefono', 'Phone')}</dt><dd>${esc(me.telefono) || T('Non inserito', 'Not added')}</dd></div><div><dt>Email</dt><dd>${esc(store.myId())}</dd></div></dl>
        <p class="nota" style="margin-top:12px">${T("C'è un errore? Dillo in reception: li corregge lo staff. Il telefono serve per chiamarti in un'emergenza.", 'Something wrong? Tell reception: the staff will fix it. Your phone number is used to call you in an emergency.')}</p></section>`}
      ${promemoriaIphone()}<section class="campo"><h2>${T('Chi vede cosa', 'Who sees what')}</h2><div class="duecol"><div><h3>${T('Lo staff vede', 'The staff see')}</h3>${ul(T(['Nome e stanza', 'Telefono ed email', 'Se sei dentro o fuori', 'Da quando'], ['Name and room', 'Phone and email', 'If you are in or out', 'Since when']))}</div><div><h3>${T('Nessuno vede', 'Nobody sees')}</h3>${ul(T(['Dove ti trovi', 'Con chi sei', 'Le uscite passate'], ['Where you are', 'Who you are with', 'Your past exits']))}</div></div>
        <p style="margin-top:16px">${T("L'app tiene solo l'ultimo stato. Serve per le emergenze.", 'The app keeps only your latest status. It is there for emergencies.')}</p></section>
      <section class="blocco"><div class="pila" style="margin:0"><button class="bt chiaro" id="lin2">${T('Switch to English', "Passa all'italiano")}</button><button class="bt chiaro" id="riguida">${T('Rivedi come funziona', 'See how it works again')}</button>${store.demo ? '' : `<button class="bt quieto" id="esci">${NATIVO ? T("Scollega l'app", 'Unlink the app') : T("Disconnetti l'account", 'Sign out')}</button>`}</div></section>
      ${store.demo ? `<section class="blocco"><h2>${T('Strumenti di prova', 'Trial tools')}</h2><p>${T("Nell'app vera questa parte non c'è.", 'This part is not in the real app.')}</p><div class="pila"><select id="chi-prova" aria-label="${T('Studente di prova', 'Trial student')}"></select>
        <button class="bt chiaro" id="rete">${demoSenzaRete ? T('Riattiva la rete', 'Go back online') : T("Simula l'assenza di rete", 'Simulate being offline')}</button><button class="bt chiaro" id="vecchio">${T('Simula: fuori da 30 ore', 'Simulate: out for 30 hours')}</button><a class="bt chiaro" href="#staff">${T('Apri la vista dello staff', 'Open the staff view')}</a><a class="bt chiaro" href="#ingresso">${T("Vedi l'accesso degli studenti", 'See the student sign-in')}</a><a class="bt chiaro" href="#accesso">${T("Vedi l'accesso dello staff", 'See the staff sign-in')}</a><button class="bt quieto" id="azzera">${T('Azzera i dati di prova', 'Reset trial data')}</button></div></section>` : ''}`;
    $('#lin2').onclick = () => cambiaLingua(viewResidente);
    $('#riguida').onclick = guida;
    $('#promi')?.addEventListener('click', async () => { const v = !promI; promI = v; disegnaProfilo(); try { await store.promemoriaPush(v); } catch (e) { promI = !v; disegnaProfilo(); avvisa(T('Non salvato: ', 'Not saved: ') + e.message); } });
    $('#esci')?.addEventListener('click', async () => { if (await chiedi(T('Per segnare quando esci e rientri dovrai accedere di nuovo. Ti disconnetto?', 'You will have to sign in again to save when you leave and return. Sign out?'), T('Disconnetti', 'Sign out'))) store.logout(); });
    if (NATIVO) { $('#ripr')?.addEventListener('click', () => me.chiamate ? NATIVO.riprovaNotifiche() : !me.notifiche ? NATIVO.permesso() : NATIVO.microfono()); $('#agg')?.addEventListener('click', () => NATIVO.aggiornaApp()); $('#sito').onclick = () => NATIVO.apriSito(); $('#esci').replaceWith($('#esci').cloneNode(true)); $('#esci').onclick = async () => { if (await chiedi(T('Il widget e i promemoria smettono di funzionare. Scollego l\'app?', 'The widget and reminders will stop working. Unlink the app?'), T('Scollega', 'Unlink'))) NATIVO.scollega(); }; }
    if (!store.demo) return;
    const s = $('#chi-prova'), u = store.subscribeAll(d => { s.innerHTML = Object.entries(d).sort((a, b) => ordina(a[1], b[1])).map(([id, r]) => `<option value="${esc(id)}" ${id === store.myId() ? 'selected' : ''}>${esc(r.camera)}, ${esc(nomeCompleto(r))}</option>`).join(''); }); u();
    s.onchange = () => { statoVisto = null; offriAnnulla(null); store.setMyId(s.value); };
    $('#rete').onclick = () => { demoSenzaRete = !demoSenzaRete; ridisegna(); mostraStato(); };
    $('#vecchio').onclick = () => { store.demoVecchio(); mostraStato(); };
    $('#azzera').onclick = () => store.resetDemo();
  }
  async function attivaPush(){
    try { const ok = await store.attivaPush(); if (!ok) avvisa(T('Notifiche non consentite. Puoi attivarle dalle Impostazioni dell\'iPhone, alla voce Notifiche.', 'Notifications not allowed. You can turn them on in the iPhone Settings, under Notifications.')); }
    catch (e) { avvisa(T('Non riesco ad attivare le notifiche: ', 'Cannot turn on notifications: ') + e.message); }
    ridisegna(); leggiPromI();
  }
  const mostraStato = () => st.querySelector('[data-v=stato]').click();

  /* App Android: i permessi che servono, tutti in una schermata. Se mancano torna una volta al giorno; si può sempre rimandare. */
  function permessi(){
    if (!NATIVO || me.ignoto || me.chiamate == null) return;
    const mancaN = me.notifiche === false, mancaM = me.serveMicrofono && !me.microfonoSi, oggi = new Date().toDateString(); let g = st.querySelector('.guida.perm');
    const colora = () => coloreBarra(sezione === 'stato' && me.stato === 'fuori' ? '#C2372E' : '#1C6E52'), via = () => { g.remove(); colora(); };
    if (!mancaN && !mancaM) return g && via();
    if (!g) {
      if (st.querySelector('.guida') || memoria.get('preziosina_guida') !== '1' || memoria.get('preziosina_permessi') === oggi || me.chiesta || me.attenta || sezione !== 'stato') return;
      g = document.createElement('div'); g.className = 'guida perm p2'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true'); st.append(g);
    }
    const voce = (manca, t, p, id) => `<li><div><b>${t}</b><p>${p}</p></div>${manca ? `<button class="bt" id="${id}">${T('Consenti', 'Allow')}</button>` : `<span class="fatto-p">${T('Fatto', 'Done')}</span>`}</li>`;
    g.innerHTML = `<h2>${T("Così ti raggiungiamo in un'emergenza", 'How we reach you in an emergency')}</h2><ul>${voce(mancaN, T('Notifiche', 'Notifications'), T('La residenza può chiederti se sei dentro o fuori.', 'The residence can ask if you are in or out.'), 'p-not')}${me.serveMicrofono ? voce(mancaM, T('Microfono', 'Microphone'), T('Non hai dato il numero, quindi la residenza può chiamarti solo nell\'app. Si usa solo se rispondi a una chiamata.', 'You did not give a phone number, so the residence can only call you in the app. It is used only if you answer a call.'), 'p-mic') : ''}</ul><button class="dopo" id="p-dopo">${T('Non ora', 'Not now')}</button>`;
    g.querySelector('#p-not')?.addEventListener('click', () => NATIVO.permesso()); g.querySelector('#p-mic')?.addEventListener('click', () => NATIVO.microfono());
    g.querySelector('#p-dopo').onclick = () => { memoria.set('preziosina_permessi', oggi); via(); }; coloreBarra('#0D3A2B', '#0D3A2B');
  }
  function guida(){
    let i = 0; const g = document.createElement('div'); g.className = 'guida'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true');
    const pag = [
      [figura('dentro', me.camera), T('Questa tessera sei tu', 'This card is you'), T('Se è in camera, risulti dentro. Se è in strada, risulti fuori.', 'If it is in the room, you are in. If it is on the street, you are out.')],
      [`<div class="finti"><span>${T('Esco', "I'm leaving")}</span><span>${T('Rientro', "I'm back")}</span></div>`, T('Un tocco quando esci, uno quando torni', 'One tap when you leave, one when you return'), T('Funziona anche senza rete: parte da solo appena torna il segnale.', 'It works offline too: it is sent as soon as you reconnect.')],
      [figura('fuori', me.camera), T('Serve se scatta un allarme', 'It matters if an alarm goes off'), T("Dice ai soccorsi chi cercare. Se dimentichi di segnare il rientro, nessuno sa che sei dentro.", 'It tells rescuers who to look for. If you forget to tap when you return, nobody knows you are inside.')]];
    const pagina = () => { const [f, t, p] = pag[i]; g.className = 'guida p' + i;
      g.innerHTML = `<div class="testa-d" style="justify-content:flex-end">${i < 2 ? `<button class="tondo" id="salta">${T('Salta', 'Skip')}</button>` : '<span style="height:40px"></span>'}</div><div class="fig">${f}</div><h2>${t}</h2><p>${p}</p><div class="punti" aria-hidden="true">${pag.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div><button class="bt" id="avanti">${i < 2 ? T('Avanti', 'Next') : T('Ho capito', 'Got it')}</button>`;
      const fine = () => { memoria.set('preziosina_guida', '1'); g.remove(); coloreBarra(sezione === 'stato' && me.stato === 'fuori' ? '#C2372E' : '#1C6E52'); permessi(); };
      const tinta = ['#1C6E52', '#C2372E', '#0D3A2B'][i]; coloreBarra(tinta, tinta);
      g.querySelector('#salta')?.addEventListener('click', fine);
      const a = g.querySelector('#avanti'); a.onclick = () => i < 2 ? (i++, pagina()) : fine(); a.focus({ preventScroll: true, focusVisible: false }); };
    st.append(g); pagina();
  }

  function ridisegna(){ if (me) { if (store.demo) me = { ...me, _pending: demoSenzaRete }; disegnaStato(); disegnaWidget(); disegnaProfilo(); if (!prima) permessi(); } }
  function assente(err){
    if (NATIVO) {
      sezione = 'stato'; coloreBarra('#1C6E52', '#1C6E52');
      st.innerHTML = `<main class="ingresso"><div class="testa-d" style="justify-content:space-between"><button class="tondo" id="staff">${T('Area staff', 'Staff area')}</button><button class="tondo" id="lin">${T('English', 'Italiano')}</button></div><div class="fig">${figura('dentro', '?')}</div><h1>${T("Collega l'app alla tua stanza", 'Link the app to your room')}</h1>
        <p>${T("Apri il sito delle presenze, accedi e vai su Widget. Tocca «Collega l'app»: torni qui già collegato.", 'Open the attendance website, sign in and go to Widget. Tap “Link the app”: you come back here already linked.')}</p>
        <button class="bt" id="sito">${T('Apri il sito', 'Open the website')}</button><button class="bt velato" id="incolla">${T('Ho copiato il link', 'I copied the link')}</button></main>`;
      $('#lin').onclick = () => cambiaLingua(viewResidente); $('#staff').onclick = () => NATIVO.apriStaff(); $('#sito').onclick = () => NATIVO.apriSito(); $('#incolla').onclick = () => NATIVO.incolla();
      return;
    }
    st.innerHTML = `<main class="ingresso"><div class="fig">${figura('dentro', '?')}</div><h1>${T('Non sei ancora in elenco', "You're not on the list yet")}</h1>
      <p>${T('Hai usato', 'You signed in as')} <b style="overflow-wrap:anywhere">${esc(store.myId())}</b>. ${T("Se è l'account giusto, chiedi in reception di aggiungerti. Altrimenti cambia account.", 'If this is the right account, ask reception to add you. Otherwise switch account.')}</p>
      ${err ? `<p>${esc(err.message)}</p>` : ''}<button class="bt" id="out">${store.demo ? T('Azzera i dati di prova', 'Reset trial data') : T('Cambia account', 'Switch account')}</button></main>`;
    $('#out').onclick = () => store.demo ? store.resetDemo() : store.logout();
  }

  const unsub = store.subscribeMine((r, err, p) => {
    if (!r) { if (pendingSet) clearSetParam(); me = null; return assente(err); }
    if (!$('#sw')) return viewResidente();               // appena aggiunto all'elenco: ricostruisci l'app
    const eraPrima = prima; prima = false; me = r; pulsanti = p || []; ridisegna();
    if (eraPrima) { leggiPromI(); disegnaEmergenza(); if (memoria.get('preziosina_guida') !== '1' && !pendingSet) guida(); else permessi(); }
    if (pendingSet) { const s = pendingSet; clearSetParam(); sezione = 'stato'; mostra('stato'); registra(s, true); }
  });
  cleanup.push(unsub);
  if (!st.querySelector('#sw')) return;
  if (!NATIVO) { const ch = () => { chiestaAlle = Math.max(chiestaTutti, chiestaMe); if (me) disegnaStato(); }; cleanup.push(store.subscribeRichiesta(q => { chiestaTutti = q || 0; ch(); }), store.subscribeMiaDomanda(q => { chiestaMe = q || 0; ch(); })); if (PUSH_IPHONE() && Notification.permission === 'granted') store.attivaPush().catch(() => {}); }
  const rete = () => ridisegna(), t = setInterval(() => me && disegnaStato(), 5000);
  addEventListener('online', rete); addEventListener('offline', rete);
  cleanup.push(() => { removeEventListener('online', rete); removeEventListener('offline', rete); clearInterval(t); clearTimeout(timerMsg); clearTimeout(timerPasso); });
  mostra(sezione);
}
