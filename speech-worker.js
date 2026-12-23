// Runs the speech model away from the page, so nothing freezes while it listens back. Same code as the page: speech.js
import './speech.js';
const R = self.RUSpeech;
self.onmessage = async e => {
  const { id, op, samples, opts, noCache } = e.data;
  try {
    if (noCache) R.noCache = true;
    const out = op === 'load' ? (await R.load((f, label) => self.postMessage({ progress: f, label })), true) : await R.recognize(samples, opts);
    self.postMessage({ id, out });
    if (op === 'load') { const x = new Float32Array(16000); for (let i = 0; i < x.length; i++) x[i] = Math.sin(i / 9) * 0.1 * (i % 4000 > 1500); try { await R._generate(await R._encode(x, R.cfg), 2, 0); } catch (e) {} }   // a short trial run, so the first real one is as fast as the rest
  } catch (x) { self.postMessage({ id, err: String(x && x.message || x) }); }
};
