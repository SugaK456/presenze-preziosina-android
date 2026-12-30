// Service worker: apertura veloce e funzionamento senza rete.
// HTML: subito dalla cache, aggiornamento in sottofondo (la nuova versione arriva al prossimo avvio).
// config.js e residenza.js: rete con attesa massima di 1,5 s, poi cache.
// Librerie Firebase e file statici: prima la cache.
const CACHE = 'preziosina-v20';
const SHELL = ['./', './index.html', './manifest.json', './font/gabarito.woff2', './font/figtree.woff2', './font/figtree-ext.woff2', './icon-192.png', './icon-512.png', './esco-96.png', './rientro-96.png', './mascotte/icona.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).then(() => c.add('./residenza.js').catch(() => {}))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  // Versione nuova: le pagine aperte con quella vecchia si ricaricano da sole.
  e.waitUntil((async () => {
    const vecchie = (await caches.keys()).filter(k => k !== CACHE);
    await Promise.all(vecchie.map(k => caches.delete(k)));
    await self.clients.claim();
    if (vecchie.length) for (const c of await self.clients.matchAll({ type: 'window' })) { const u = new URL(c.url); u.searchParams.set('agg', '1'); c.navigate(u.href).catch(() => {}); }
  })());
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  const nostro = u.origin === self.location.origin;
  const firebaseLib = u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/');
  if (!nostro && !firebaseLib) return; // il traffico dati di Firestore non passa da qui

  if (nostro && (u.pathname.endsWith('/config.js') || u.pathname.endsWith('/residenza.js') || u.pathname.endsWith('/notifiche.js'))) {
    const rete = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; });
    const attesa = new Promise(res => setTimeout(res, 1500)).then(() => caches.match(e.request)).then(r => r || rete);
    e.respondWith(Promise.race([rete, attesa]).catch(() => caches.match(e.request)));
    e.waitUntil(rete.catch(() => {}));
    return;
  }
  if (e.request.mode === 'navigate') {
    // Apertura istantanea: si mostra subito la versione salvata e intanto si scarica quella nuova (pronta al prossimo avvio)
    const rete = fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put('./index.html', c)); } return r; });
    e.respondWith(caches.match('./index.html').then(r => r || rete).catch(() => rete));
    e.waitUntil(rete.catch(() => {}));
    return;
  }
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request).then(res => {
      const c = res.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return res;
    }))
  );
});

// Richiesta dello staff "dove sei?" su iPhone (sito aggiunto alla Home). iOS vuole sempre una notifica visibile.
const IT = (self.navigator.language || 'it').toLowerCase().startsWith('it');
self.addEventListener('push', e => {
  let d = {}; try { const j = e.data.json(); d = j.data || j; } catch {}
  if (d.tipo !== 'dove') return;
  // promemoria agli orari fissi: tipo "dove" anche qui, così una versione vecchia mostra comunque qualcosa
  if (d.promemoria) { const f = d.stato === 'fuori'; return e.waitUntil(self.registration.showNotification(f ? (IT ? 'Sei ancora fuori?' : 'Are you still out?') : (IT ? 'Sei ancora dentro?' : 'Are you still in?'), {
    body: f ? (IT ? 'Se sei rientrato, tocca qui e segna Rientro.' : "If you are back, tap here and mark I'm back.") : (IT ? 'Se sei uscito, tocca qui e segna Esco.' : "If you have left, tap here and mark I'm leaving."), icon: './icon-192.png', tag: 'promemoria', renotify: true })); }
  e.waitUntil(self.registration.showNotification(IT ? 'La residenza chiede: dove sei?' : 'The residence asks: where are you?', {
    body: IT ? 'Tocca e conferma se sei dentro o fuori.' : 'Tap and confirm if you are in or out.', icon: './icon-192.png', tag: 'dove', renotify: true }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const c = l.find(x => new URL(x.url).origin === self.location.origin); return c ? c.focus() : self.clients.openWindow('./'); }));
});
