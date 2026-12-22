// Offline support: try the network first (so updates arrive), fall back to the saved copy.
const CACHE = 'ru-6b49fbecdc';
const FILES = ['./', 'index.html', 'app.js', 'core.js', 'phonetic.js', 'learner.js', 'speech.js', 'art.js', 'data/alphabet.json', 'data/vocab.json', 'data/units.json', 'data/listening.json', 'data/reading.json', 'icon-192.png', 'manifest.webmanifest', 'fonts/pt-sans-cyrillic-400-normal.woff2', 'fonts/pt-sans-cyrillic-700-normal.woff2', 'fonts/pt-sans-latin-400-normal.woff2', 'fonts/pt-sans-latin-700-normal.woff2', 'fonts/pt-serif-cyrillic-400-normal.woff2', 'fonts/pt-serif-cyrillic-700-normal.woff2', 'fonts/pt-serif-latin-400-normal.woff2', 'fonts/pt-serif-latin-700-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
const AUDIO = 'ru-audio-1';   // recorded clips: kept across app updates
const MODELS = 'ru-models-1';   // the speech model and its runtime: large, so kept across app updates
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== AUDIO && k !== MODELS).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // A clip never changes once made (its name is a hash of the text): play the saved copy straight away, fetch once otherwise
  if (/\/data\/audio\/[^/]+\/[0-9a-f]{16}\.mp3$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(AUDIO).then(c => c.match(e.request.url).then(hit => hit || fetch(e.request.url).then(r => { if (r.ok && r.status === 200) c.put(e.request.url, r.clone()); return r; }))));
    return;
  }
  if (/\/(models|lib)\//.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(MODELS).then(c => c.match(e.request.url).then(hit => hit || fetch(e.request.url).then(r => { if (r.ok && r.status === 200) c.put(e.request.url, r.clone()); return r; }))));
    return;
  }
  // App data (data/*.json): this version's saved copy straight away, refreshed in the background; each app update starts a fresh cache
  if (/\/data\/[^/]+\.json$/.test(new URL(e.request.url).pathname)) {
    const net = fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; });
    e.respondWith(caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(hit => hit || net));
    return;
  }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
