// Works without a connection: the app itself tries the network first (so updates arrive) and falls back to the saved copy.
// build.py fills in the __NAMES__.
const CACHE = 'ru-0f449946a5', KEEP = 'ru-data-1', AUDIO = 'ru-audio-1', MODELS = 'ru-models-1';   // the last three are kept across updates
const FILES = ["./", "index.html", "app.js", "core.js", "phonetic.js", "learner.js", "speech.js", "speech-worker.js", "art.js", "icon-192.png", "manifest.webmanifest"];
const VER = {"data/alphabet.json": "d9e45c6c8b", "data/credits.json": "e631d90bc6", "data/dialogues.json": "ee30b4081b", "data/ear.json": "2eecebdb86", "data/lemmas.json": "e3011c0e93", "data/listening.json": "3edb616c91", "data/meaning.json": "500394c586", "data/native.json": "b1c25e873c", "data/pretest.json": "d3fc2d8411", "data/reading.json": "71e3901317", "data/roleplays.json": "3a19da39b5", "data/slang.json": "b452b39995", "data/sounds.json": "01836e67df", "data/units.json": "e2fc020162", "data/videos.json": "e351f5a215", "data/vocab.json": "5c1511e984", "data/writing.json": "7bb3c68933", "fonts/pt-mono-cyrillic-400-normal.woff2": "6329dde4ad", "fonts/pt-mono-latin-400-normal.woff2": "346f34bbae", "fonts/pt-sans-cyrillic-400-normal.woff2": "265519710e", "fonts/pt-sans-cyrillic-700-normal.woff2": "9e7a52a37b", "fonts/pt-sans-latin-400-normal.woff2": "a922c09873", "fonts/pt-sans-latin-700-normal.woff2": "e8c04e18e1", "fonts/pt-serif-cyrillic-400-normal.woff2": "2d73e1c04c", "fonts/pt-serif-cyrillic-700-normal.woff2": "845fc18b82", "fonts/pt-serif-latin-400-normal.woff2": "12e1e0d369", "fonts/pt-serif-latin-700-normal.woff2": "0480db0094", "data/audio/index.json": "4a3224afbc", "data/audio/packs.json": "12af67a5fe", "data/dict/c-а.json": "6fa32ad705", "data/dict/c-б.json": "b1b50e3d81", "data/dict/c-в.json": "6090637b05", "data/dict/c-г.json": "a7fb177258", "data/dict/c-д.json": "8f49fdbdb9", "data/dict/c-е.json": "d4589f67e5", "data/dict/c-ж.json": "52e97de2a7", "data/dict/c-з.json": "12fbc4b3aa", "data/dict/c-и.json": "022e6ba9fe", "data/dict/c-й.json": "5f5ec925f2", "data/dict/c-к.json": "d7461be32a", "data/dict/c-л.json": "3982642fe0", "data/dict/c-м.json": "d50c9277f5", "data/dict/c-н.json": "9e54aa49bf", "data/dict/c-о.json": "c85ee563fe", "data/dict/c-п.json": "fddac8dc8e", "data/dict/c-р.json": "9b56d97ec1", "data/dict/c-с.json": "9b1105577c", "data/dict/c-т.json": "e78e6e068b", "data/dict/c-у.json": "be8519784b", "data/dict/c-ф.json": "a96274c186", "data/dict/c-х.json": "af28b3bcf5", "data/dict/c-ц.json": "b072839967", "data/dict/c-ч.json": "3b64f8bd21", "data/dict/c-ш.json": "4ebd075153", "data/dict/c-щ.json": "f0cf09c961", "data/dict/c-ъ.json": "7f0b83838f", "data/dict/c-ы.json": "0ed4f349d2", "data/dict/c-э.json": "febbe35664", "data/dict/c-ю.json": "d7b1151d57", "data/dict/c-я.json": "58e80ede7e", "data/dict/c-ё.json": "ab785aaafe", "data/dict/f-_.json": "1016bcf93a", "data/dict/f-а.json": "78a9713389", "data/dict/f-б.json": "cbd65a61b9", "data/dict/f-в.json": "7b0858528e", "data/dict/f-г.json": "9db9a99927", "data/dict/f-д.json": "e8051505da", "data/dict/f-е.json": "a3292ac230", "data/dict/f-ж.json": "5ad537349c", "data/dict/f-з.json": "3069378c16", "data/dict/f-и.json": "9bbcf20a7a", "data/dict/f-й.json": "7f7a8f4307", "data/dict/f-к.json": "482c3dcdc0", "data/dict/f-л.json": "b66c4690f3", "data/dict/f-м.json": "b20b96587e", "data/dict/f-н.json": "b7c06f9df7", "data/dict/f-о.json": "feb2298e4e", "data/dict/f-п.json": "3ac10907fe", "data/dict/f-р.json": "b9fef697ad", "data/dict/f-с.json": "34748f6d7e", "data/dict/f-т.json": "bd44fd0fdb", "data/dict/f-у.json": "48252746a8", "data/dict/f-ф.json": "4ee360fd58", "data/dict/f-х.json": "c8f474d6ad", "data/dict/f-ц.json": "f35332a5c9", "data/dict/f-ч.json": "15e8a071e1", "data/dict/f-ш.json": "c1c484702c", "data/dict/f-щ.json": "f3c4f2012e", "data/dict/f-ы.json": "7d9bf31d96", "data/dict/f-э.json": "3484a048a8", "data/dict/f-ю.json": "cd9e38635c", "data/dict/f-я.json": "66eb2d3667", "data/dict/f-ё.json": "92734d1ae4", "data/dict/index.json": "f18c04346a", "data/saved.json": "153a61ec41"};   // lessons, dictionary, fonts: path -> version. A file is downloaded again only when its version changes
const BASE = new URL('./', self.location).href;
const fresh = f => new Request(f, { cache: 'no-cache' });   // ask the server, not the browser's short-term copy
const keyOf = p => BASE + p + '?v=' + VER[p];
const sha = async b => [...new Uint8Array(await crypto.subtle.digest('SHA-1', b))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 10);
const kind = p => p.endsWith('.json') ? 'application/json' : 'font/woff2';
const got = { files: 0, bytes: 0, first: false }, busy = {};

// Make sure this version of a file is saved. An older cache holding the very same file is used before the network
function keep(p, download) {
  const id = p + !!download;
  return busy[id] || (busy[id] = keep0(p, download).finally(() => { delete busy[id]; }));
}
async function keep0(p, download) {
  const c = await caches.open(KEEP), k = keyOf(p);
  if (await c.match(k)) return true;
  const put = async b => { await c.put(k, new Response(b, { headers: { 'Content-Type': kind(p) } })); const me = new Request(k).url, path = me.split('?')[0]; for (const r of await c.keys()) if (r.url !== me && r.url.split('?')[0] === path) await c.delete(r); };
  for (const n of await caches.keys()) {
    if (!/^ru-(dict-)?[0-9a-f]{10}$/.test(n)) continue;
    const r = await (await caches.open(n)).match(BASE + p); if (!r) continue;
    const b = await r.arrayBuffer(); if (await sha(b) === VER[p]) { await put(b); return true; }
  }
  if (!download) return false;
  const r = await fetch(fresh(BASE + p)); if (!r.ok) throw new Error(p + ' ' + r.status);
  const b = await r.arrayBuffer(); if (await sha(b) !== VER[p]) throw new Error(p + ': the server still has the older copy');
  got.files++; got.bytes += b.byteLength; await put(b); return true;
}
const each = async (list, download) => { let i = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < list.length) { try { await keep(list[i++], download); } catch (e) {} } })); };
const isDict = p => p.startsWith('data/dict/');
// What the last update downloaded, for the list on the start screen
const note = async () => { const c = await caches.open(KEEP); await c.put(BASE + 'update-info', new Response(JSON.stringify({ at: Date.now(), hash: CACHE, files: got.files, bytes: got.bytes, first: got.first }))); };

self.addEventListener('install', e => { e.waitUntil((async () => {
  got.first = !(await caches.keys()).some(k => k.startsWith('ru-'));
  const c = await caches.open(CACHE); await c.addAll(FILES.map(fresh));
  await each(Object.keys(VER).filter(p => !isDict(p)), true); await note();
  await self.skipWaiting();
})()); });

// The speech encoder changed on 22 Dec 2026 under the same name: drop the old copy once, keep the rest of the model
const freshModel = async () => { const c = await caches.open(MODELS); if (await c.match('models/encoder-2')) return; await c.delete('models/whisper-base/onnx/encoder_model_quantized.onnx'); await c.put('models/encoder-2', new Response('ok')); };
// Lines re-recorded with corrected stress on 23 Dec 2026 keep their names: drop the old copies once
const RECLIPS = ["872f35acc1542aa2.mp3", "09375e801b51cf22.mp3", "b89ac0bbd214b549.mp3", "b89ac0bbd214b549.mp3", "c3384723eff55849.mp3", "7958378d1993876f.mp3", "461aff2c0459f236.mp3", "87f691930c1c9335.mp3", "55c4aeb73347c3cd.mp3", "de1d11886ae0a0a2.mp3", "e4b1f5fd8aa95b03.mp3", "93bba0184e23b902.mp3", "9f8ff9f2283da940.mp3", "f71b8317004addd9.mp3", "eb0e1125544a3aeb.mp3", "0cdcfff6f329b6c4.mp3", "c8bf828ac8153eb8.mp3", "16417865ae62a813.mp3", "1ff9153d3e5adccf.mp3", "7640ae48f3e6ef16.mp3", "b6ff2b8a8f04da68.mp3", "6c2b4df430072c8e.mp3", "39f1f106a21d5c84.mp3", "35247805bda51e1f.mp3", "68f8e3d95bbf2cfb.mp3", "cf5bfc2d2db84b9b.mp3", "3e375de5b88a4ef7.mp3", "dea18c03ba7b3fcd.mp3", "c7551871cf9a2a83.mp3", "26267f4c4c54ca26.mp3", "7ef90775995100d3.mp3", "81b5a6d86bf3219a.mp3", "8bdc0c97105d87f1.mp3", "002872ca28adf2a4.mp3", "84faed123eb9477c.mp3", "e1d5b93a28365efc.mp3", "ffff69f218f88070.mp3", "bb6b8ceca734d2ce.mp3", "538bee397b04018b.mp3", "ad8dc44baaaf7d41.mp3", "39318b1bbe18f13d.mp3", "e946eb445a689eda.mp3", "ee2a0896162d2208.mp3", "ac7e05d7d9360b65.mp3", "fea522ab19c8a8c9.mp3", "96181023ee29aa2d.mp3", "9c2d92a334ce368d.mp3", "0812e3ea813e2188.mp3", "85115bf83f9f2246.mp3", "63be6569afab9977.mp3", "90def2199bde3b7b.mp3", "40e28286d8d25254.mp3", "07d82fcee63e764c.mp3", "d2cc559a62cca9b0.mp3", "ffd4c7e0e178a162.mp3", "e216c58829c1ed2a.mp3", "9989fd14671b0066.mp3", "b57556e7407c50b9.mp3", "cadd927de40a4c5b.mp3", "7d295ae6f1408188.mp3", "754543dc6b4a9542.mp3", "92a8ed7f979f3045.mp3", "1c69f6189bb7cf26.mp3", "1d48314f58856e1d.mp3"];
const freshClips = async () => { const c = await caches.open(AUDIO); if (await c.match('data/audio/reclips-2')) return; for (const k of RECLIPS) await c.delete('data/audio/st-m1/' + k); await c.put('data/audio/reclips-2', new Response('ok')); };
self.addEventListener('activate', e => { e.waitUntil((async () => {
  await freshModel().catch(() => {}); await freshClips().catch(() => {});
  await each(Object.keys(VER).filter(isDict), false);   // dictionary pieces that did not change move across without a download
  // Only this app's own old caches go. The Chat model keeps its files in caches of its own (webllm/…): never touch those
  for (const k of await caches.keys()) if ((k.startsWith('ru-') && ![CACHE, KEEP, AUDIO, MODELS].includes(k)) || k === 'transformers-cache') await caches.delete(k);
  await self.clients.claim();
})()); });

// The dictionary is saved in the background once the app is running, so every word card works without a connection
self.addEventListener('message', e => { if (e.data === 'save-dictionary') e.waitUntil(each(Object.keys(VER).filter(isDict), true).then(() => got.files && note())); });

const saved = (e, cache) => caches.open(cache).then(c => c.match(e.request.url).then(hit => hit || fetch(cache === MODELS ? fresh(e.request.url) : e.request.url).then(r => { if (r.ok && r.status === 200) c.put(e.request.url, r.clone()); return r; })));
const whole = {};
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || !url.href.startsWith(BASE)) return;
  const p = decodeURIComponent(url.href.slice(BASE.length).split(/[?#]/)[0]);
  if (VER[p]) {
    if (url.search) return;   // the page asks for the live copy on purpose
    e.respondWith((async () => {
      const c = await caches.open(KEEP), hit = await c.match(keyOf(p)); if (hit) return hit;
      try { await keep(p, true); const r = await c.match(keyOf(p)); if (r) return r; } catch (x) {}
      try { const r = await fetch(e.request); if (r.ok) return r; } catch (x) {}
      return await c.match(BASE + p, { ignoreSearch: true }) || Response.error();
    })());
    return;
  }
  // A clip never changes once made (its name is a hash of the text): play the saved copy straight away, fetch once otherwise
  if (/^data\/audio\/[^/]+\/[0-9a-f]{16}\.mp3$/.test(p)) { e.respondWith(saved(e, AUDIO)); return; }
  // Whole-chapter human readings: fetched whole once, then served in the pieces the player asks for
  if (/^data\/native\/[^/]+\.mp3$/.test(p)) {
    e.respondWith((async () => {
      const c = await caches.open(AUDIO), hit = await c.match(e.request.url), rg = /bytes=(\d+)-(\d*)/.exec(e.request.headers.get('range') || '');
      if (!hit) {
        if (!whole[p]) { whole[p] = fetch(e.request.url).then(r => r.ok && r.status === 200 ? c.put(e.request.url, r) : 0).catch(() => {}).finally(() => { delete whole[p]; }); e.waitUntil(whole[p]); }
        return fetch(e.request);
      }
      if (!rg) return hit;
      const b = await hit.blob(), from = +rg[1], to = rg[2] ? Math.min(+rg[2], b.size - 1) : b.size - 1;
      return new Response(b.slice(from, to + 1), { status: 206, headers: { 'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, 'Content-Range': `bytes ${from}-${to}/${b.size}` } });
    })());
    return;
  }
  if (/^(models|lib)\//.test(p)) { e.respondWith(saved(e, MODELS)); return; }
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || caches.open(CACHE).then(c => c.match('index.html')))));
});
