// Offline support: try the network first (so updates arrive), fall back to the saved copy.
const CACHE = 'ru-9a7d591588';
const FILES = ['./', 'index.html', 'app.js', 'core.js', 'phonetic.js', 'learner.js', 'speech.js', 'art.js', 'data/alphabet.json', 'data/vocab.json', 'data/units.json', 'data/listening.json', 'data/reading.json', 'icon-192.png', 'manifest.webmanifest', 'fonts/pt-sans-cyrillic-400-normal.woff2', 'fonts/pt-sans-cyrillic-700-normal.woff2', 'fonts/pt-sans-latin-400-normal.woff2', 'fonts/pt-sans-latin-700-normal.woff2', 'fonts/pt-serif-cyrillic-400-normal.woff2', 'fonts/pt-serif-cyrillic-700-normal.woff2', 'fonts/pt-serif-latin-400-normal.woff2', 'fonts/pt-serif-latin-700-normal.woff2'];
const MORE = ["data/credits.json", "data/dialogues.json", "data/ear.json", "data/lemmas.json", "data/meaning.json", "data/native.json", "data/pretest.json", "data/roleplays.json", "data/slang.json", "data/sounds.json", "data/videos.json", "data/writing.json", "data/audio/index.json", "data/audio/packs.json"];
const DICT = 'ru-dict-d3e3f84601', DICT_FILES = ["data/dict/c-а.json", "data/dict/c-б.json", "data/dict/c-в.json", "data/dict/c-г.json", "data/dict/c-д.json", "data/dict/c-е.json", "data/dict/c-ж.json", "data/dict/c-з.json", "data/dict/c-и.json", "data/dict/c-й.json", "data/dict/c-к.json", "data/dict/c-л.json", "data/dict/c-м.json", "data/dict/c-н.json", "data/dict/c-о.json", "data/dict/c-п.json", "data/dict/c-р.json", "data/dict/c-с.json", "data/dict/c-т.json", "data/dict/c-у.json", "data/dict/c-ф.json", "data/dict/c-х.json", "data/dict/c-ц.json", "data/dict/c-ч.json", "data/dict/c-ш.json", "data/dict/c-щ.json", "data/dict/c-ъ.json", "data/dict/c-ы.json", "data/dict/c-э.json", "data/dict/c-ю.json", "data/dict/c-я.json", "data/dict/c-ё.json", "data/dict/f-_.json", "data/dict/f-а.json", "data/dict/f-б.json", "data/dict/f-в.json", "data/dict/f-г.json", "data/dict/f-д.json", "data/dict/f-е.json", "data/dict/f-ж.json", "data/dict/f-з.json", "data/dict/f-и.json", "data/dict/f-й.json", "data/dict/f-к.json", "data/dict/f-л.json", "data/dict/f-м.json", "data/dict/f-н.json", "data/dict/f-о.json", "data/dict/f-п.json", "data/dict/f-р.json", "data/dict/f-с.json", "data/dict/f-т.json", "data/dict/f-у.json", "data/dict/f-ф.json", "data/dict/f-х.json", "data/dict/f-ц.json", "data/dict/f-ч.json", "data/dict/f-ш.json", "data/dict/f-щ.json", "data/dict/f-ы.json", "data/dict/f-э.json", "data/dict/f-ю.json", "data/dict/f-я.json", "data/dict/f-ё.json", "data/dict/index.json"];   // its own cache, so an update that leaves the dictionary alone does not download it again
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
// Lines re-recorded with corrected stress on 23 Dec 2026 keep their names: drop the old copies once
const RECLIPS = ["872f35acc1542aa2.mp3", "09375e801b51cf22.mp3", "b89ac0bbd214b549.mp3", "b89ac0bbd214b549.mp3", "c3384723eff55849.mp3", "7958378d1993876f.mp3", "461aff2c0459f236.mp3", "87f691930c1c9335.mp3", "55c4aeb73347c3cd.mp3", "de1d11886ae0a0a2.mp3", "e4b1f5fd8aa95b03.mp3", "93bba0184e23b902.mp3", "9f8ff9f2283da940.mp3", "f71b8317004addd9.mp3", "eb0e1125544a3aeb.mp3", "0cdcfff6f329b6c4.mp3", "c8bf828ac8153eb8.mp3", "16417865ae62a813.mp3", "1ff9153d3e5adccf.mp3", "7640ae48f3e6ef16.mp3", "b6ff2b8a8f04da68.mp3", "6c2b4df430072c8e.mp3", "39f1f106a21d5c84.mp3", "35247805bda51e1f.mp3", "68f8e3d95bbf2cfb.mp3", "cf5bfc2d2db84b9b.mp3", "3e375de5b88a4ef7.mp3", "dea18c03ba7b3fcd.mp3", "c7551871cf9a2a83.mp3", "26267f4c4c54ca26.mp3", "7ef90775995100d3.mp3", "81b5a6d86bf3219a.mp3", "8bdc0c97105d87f1.mp3", "002872ca28adf2a4.mp3", "84faed123eb9477c.mp3", "e1d5b93a28365efc.mp3", "ffff69f218f88070.mp3", "bb6b8ceca734d2ce.mp3", "538bee397b04018b.mp3", "ad8dc44baaaf7d41.mp3", "39318b1bbe18f13d.mp3", "e946eb445a689eda.mp3", "ee2a0896162d2208.mp3", "ac7e05d7d9360b65.mp3", "fea522ab19c8a8c9.mp3", "96181023ee29aa2d.mp3", "9c2d92a334ce368d.mp3", "0812e3ea813e2188.mp3", "85115bf83f9f2246.mp3", "63be6569afab9977.mp3", "90def2199bde3b7b.mp3", "40e28286d8d25254.mp3", "07d82fcee63e764c.mp3", "d2cc559a62cca9b0.mp3", "ffd4c7e0e178a162.mp3", "e216c58829c1ed2a.mp3", "9989fd14671b0066.mp3", "b57556e7407c50b9.mp3", "cadd927de40a4c5b.mp3", "7d295ae6f1408188.mp3", "754543dc6b4a9542.mp3", "92a8ed7f979f3045.mp3", "1c69f6189bb7cf26.mp3", "1d48314f58856e1d.mp3"];
const freshClips = () => caches.open(AUDIO).then(async c => { if (await c.match('data/audio/reclips-2')) return; for (const k of RECLIPS) await c.delete('data/audio/st-m1/' + k); await c.put('data/audio/reclips-2', new Response('ok')); });
self.addEventListener('activate', e => { e.waitUntil(Promise.all([freshModel().catch(() => {}), freshClips().catch(() => {})]).then(() => caches.keys()).then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== AUDIO && k !== MODELS && k !== DICT).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // A clip never changes once made (its name is a hash of the text): play the saved copy straight away, fetch once otherwise
  if (/\/data\/audio\/[^/]+\/[0-9a-f]{16}\.mp3$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(AUDIO).then(c => c.match(e.request.url).then(hit => hit || fetch(e.request.url).then(r => { if (r.ok && r.status === 200) c.put(e.request.url, r.clone()); return r; }))));
    return;
  }
  // Whole-chapter human readings: played in pieces, and the full file is saved on first play so it works without a connection later
  if (/\/data\/native\/[^/]+\.mp3$/.test(new URL(e.request.url).pathname)) {
    e.respondWith(caches.open(AUDIO).then(async c => {
      const hit = await c.match(e.request.url), rg = /bytes=(\d+)-(\d*)/.exec(e.request.headers.get('range') || '');
      if (!hit) { e.waitUntil(fetch(e.request.url).then(r => r.ok && r.status === 200 ? c.put(e.request.url, r) : 0).catch(() => {})); return fetch(e.request); }
      if (!rg) return hit;
      const b = await hit.blob(), from = +rg[1], to = rg[2] ? Math.min(+rg[2], b.size - 1) : b.size - 1;
      return new Response(b.slice(from, to + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, 'Content-Range': `bytes ${from}-${to}/${b.size}` } });
    }));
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
