// Minimaler Service Worker: macht die App installierbar und startet auch bei schlechtem Netz.
const CACHE = 'app-shell-v27';
const SHELL = ['./', './index.html', './danke.html', './app.html', './style.css', './site.config.js', './install.js', './demo.js', './profil.js', './profil.css', './firma.js', './blaetter.js', './app.js', './team.js', './konto.js', './sprachen.js', './woerter.js', './i18n.js', './login.html', './install.html', './start.html', './bau.html', './claude-shim.js', './ablage.js', './whatsapp.js', './bau-ext.js', './wetter.js', './bau.webmanifest', './manifest.webmanifest', './icons/icon-192.png', './icons/apple-touch-icon.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'bp-geteilt').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Probelauf ohne Server: Dateien (Fotos, PDFs) liegen im Browser dieses Geräts und werden unter _blob/<id> ausgeliefert.
function dateiAusSpeicher(id) {
  return new Promise(ok => {
    try {
      const r = indexedDB.open('bp-lokal', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('dok', { keyPath: 'p' }); r.result.createObjectStore('assets', { keyPath: 'id' }); };
      r.onerror = () => ok(null);
      r.onsuccess = () => { const d = r.result; try { const g = d.transaction('assets', 'readonly').objectStore('assets').get(id); g.onsuccess = () => { d.close(); ok(g.result || null); }; g.onerror = () => { d.close(); ok(null); }; } catch (e) { d.close(); ok(null); } };
    } catch (e) { ok(null); }
  });
}
self.addEventListener('fetch', e => {
  const req = e.request;
  const blobM = req.method === 'GET' && new URL(req.url).origin === location.origin && /\/_blob\/([\w-]+)$/.exec(new URL(req.url).pathname);
  if (blobM) { e.respondWith(dateiAusSpeicher(blobM[1]).then(rec => rec ? new Response(rec.blob, { headers: { 'Content-Type': rec.typ || 'application/octet-stream', 'Cache-Control': 'no-store' } }) : fetch(req))); return; }
  // Android: „Teilen → STEMMWERK“ aus der Galerie. Bilder zwischenlagern, dann die App öffnen.
  if (req.method === 'POST' && new URL(req.url).origin === location.origin && /\/teilen$/.test(new URL(req.url).pathname)) {
    e.respondWith((async () => {
      try {
        const fd = await req.formData(), files = fd.getAll('bilder').filter(f => f && typeof f !== 'string' && f.size);
        const c = await caches.open('bp-geteilt');
        for (const k of await c.keys()) await c.delete(k);
        let i = 0;
        for (const f of files) await c.put(new Request('./_geteilt/' + (i++)), new Response(f, { headers: { 'Content-Type': f.type || 'image/jpeg', 'X-Name': encodeURIComponent(f.name || 'Bild.jpg') } }));
      } catch (err) {}
      return Response.redirect(new URL('bau.html?geteilt=1', self.registration.scope).href, 303);
    })());
    return;
  }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin || new URL(req.url).pathname.startsWith('/api/') || new URL(req.url).pathname.startsWith('/_blob/')) return;
  // Seiten und Dateien: erst Netz (ohne veralteten Browser-Cache), bei Ausfall der Cache.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
  } else {
    // erst Netz (damit Updates sofort ankommen), bei Ausfall oder nach 4 s ohne Antwort der Cache
    const net = fetch(req, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return r; });
    e.respondWith(caches.match(req).then(hit => hit
      ? Promise.race([net.catch(() => hit), new Promise(ok => setTimeout(() => ok(hit), 4000))])
      : net));
  }
});
