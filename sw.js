// Offline support: try the network first (so updates arrive), fall back to the saved copy.
const CACHE = 'ru-4b615c5064';
const FILES = ['./', 'index.html', 'app.js', 'core.js', 'phonetic.js', 'learner.js', 'speech.js', 'art.js', 'data/alphabet.json', 'data/vocab.json', 'data/units.json', 'data/listening.json', 'data/reading.json', 'icon-192.png', 'manifest.webmanifest', 'fonts/pt-sans-cyrillic-400-normal.woff2', 'fonts/pt-sans-cyrillic-700-normal.woff2', 'fonts/pt-sans-latin-400-normal.woff2', 'fonts/pt-sans-latin-700-normal.woff2', 'fonts/pt-serif-cyrillic-400-normal.woff2', 'fonts/pt-serif-cyrillic-700-normal.woff2', 'fonts/pt-serif-latin-400-normal.woff2', 'fonts/pt-serif-latin-700-normal.woff2'];
const MORE = ["data/credits.json", "data/dialogues.json", "data/ear.json", "data/lemmas.json", "data/meaning.json", "data/native.json", "data/pretest.json", "data/roleplays.json", "data/slang.json", "data/sounds.json", "data/videos.json", "data/writing.json", "data/audio/index.json", "data/audio/packs.json"];
const DICT = 'ru-dict-cbacbf4815', DICT_FILES = ["data/dict/c-а.json", "data/dict/c-б.json", "data/dict/c-в.json", "data/dict/c-г.json", "data/dict/c-д.json", "data/dict/c-е.json", "data/dict/c-ж.json", "data/dict/c-з.json", "data/dict/c-и.json", "data/dict/c-й.json", "data/dict/c-к.json", "data/dict/c-л.json", "data/dict/c-м.json", "data/dict/c-н.json", "data/dict/c-о.json", "data/dict/c-п.json", "data/dict/c-р.json", "data/dict/c-с.json", "data/dict/c-т.json", "data/dict/c-у.json", "data/dict/c-ф.json", "data/dict/c-х.json", "data/dict/c-ц.json", "data/dict/c-ч.json", "data/dict/c-ш.json", "data/dict/c-щ.json", "data/dict/c-ъ.json", "data/dict/c-ы.json", "data/dict/c-э.json", "data/dict/c-ю.json", "data/dict/c-я.json", "data/dict/c-ё.json", "data/dict/f-_.json", "data/dict/f-а.json", "data/dict/f-б.json", "data/dict/f-в.json", "data/dict/f-г.json", "data/dict/f-д.json", "data/dict/f-е.json", "data/dict/f-ж.json", "data/dict/f-з.json", "data/dict/f-и.json", "data/dict/f-й.json", "data/dict/f-к.json", "data/dict/f-л.json", "data/dict/f-м.json", "data/dict/f-н.json", "data/dict/f-о.json", "data/dict/f-п.json", "data/dict/f-р.json", "data/dict/f-с.json", "data/dict/f-т.json", "data/dict/f-у.json", "data/dict/f-ф.json", "data/dict/f-х.json", "data/dict/f-ц.json", "data/dict/f-ч.json", "data/dict/f-ш.json", "data/dict/f-щ.json", "data/dict/f-ы.json", "data/dict/f-э.json", "data/dict/f-ю.json", "data/dict/f-я.json", "data/dict/f-ё.json", "data/dict/index.json"];   // its own cache, so an update that leaves the dictionary alone does not download it again
const fresh = f => new Request(f, { cache: 'no-cache' });   // ask the server, not the browser's short-term copy
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(fresh)).then(() => Promise.allSettled(MORE.map(f => c.add(fresh(f)))))).then(() => self.skipWaiting())); });
// The dictionary is saved in the background once the app is running, so every word card works without a connection
let saving = null;
self.addEventListener('message', e => {
  if (e.data !== 'save-dictionary') return;
  saving = saving || caches.open(DICT).then(async c => { for (const f of DICT_FILES) { try { if (!(await c.match(f))) await c.add(fresh(f)); } catch (x) {} } }).finally(() => { saving = null; });
  e.waitUntil(saving);
});
const AUDIO = 'ru-audio-1';   // recorded clips: kept across app updates
const MODELS = 'ru-models-1';   // the speech model and its runtime: large, so kept across app updates
// The speech encoder changed on 22 Dec 2026 under the same name: drop the old copy once, keep the rest of the model
const freshModel = () => caches.open(MODELS).then(async c => { if (await c.match('models/encoder-2')) return; await c.delete('models/whisper-base/onnx/encoder_model_quantized.onnx'); await c.put('models/encoder-2', new Response('ok')); });
self.addEventListener('activate', e => { e.waitUntil(freshModel().catch(() => {}).then(() => caches.keys()).then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== AUDIO && k !== MODELS && k !== DICT).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // A clip never changes once made (its name is a hash of the text): play the saved copy straight away, fetch once otherwise
  if (/\/data\/audio\/[^/]+\/[0-9a-f]{16}\.mp3$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(AUDIO).then(c => c.match(e.request.url).then(hit => hit || fetch(e.request.url).then(r => { if (r.ok && r.status === 200) c.put(e.request.url, r.clone()); return r; }))));
    return;
  }
  if (/\/(models|lib)\//.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(MODELS).then(c => c.match(e.request.url).then(hit => hit || fetch(fresh(e.request.url)).then(r => { if (r.ok && r.status === 200) c.put(e.request.url, r.clone()); return r; }))));
    return;
  }
  if (/\/data\/dict\//.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(DICT).then(c => c.match(e.request.url).then(hit => hit || fetch(fresh(e.request.url)).then(r => { if (r.ok) c.put(e.request.url, r.clone()); return r; }))));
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
