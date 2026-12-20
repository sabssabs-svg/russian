// Offline speech recognition: Whisper (base) running in the browser via Transformers.js.
// Downloads once (about 80 MB, kept by the browser), then works without a network and without limits.
(function (root) {
  const TF_URL = root.RU_TF_URL || 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
  const MODEL = root.RU_WHISPER || 'onnx-community/whisper-base';
  const S = {
    pipe: null, loading: null, rec: null, stream: null, chunks: [],
    supported() { return !!(root.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && root.MediaRecorder && (root.AudioContext || root.webkitAudioContext)); },
    ready() { return !!this.pipe; },
    // onProgress(fraction 0..1, label)
    load(onProgress) {
      if (this.pipe) return Promise.resolve(this.pipe);
      if (this.loading) return this.loading;
      this.loading = (async () => {
        const T = await import(TF_URL);
        if (root.RU_ORT_WASM) T.env.backends.onnx.wasm.wasmPaths = root.RU_ORT_WASM;
        const files = {};
        const prog = p => { if (p.status === 'progress' && p.file) { files[p.file] = [p.loaded || 0, p.total || 0]; const v = Object.values(files), t = v.reduce((a, x) => a + x[1], 0); onProgress && onProgress(t ? v.reduce((a, x) => a + x[0], 0) / t : 0, 'Downloading the speech model'); } };
        let gpu = false; try { gpu = !!(root.navigator && navigator.gpu && await navigator.gpu.requestAdapter()); } catch (e) {}   // a GPU that actually answers
        try {
          this.pipe = await T.pipeline('automatic-speech-recognition', MODEL, { device: gpu ? 'webgpu' : 'wasm', dtype: gpu ? { encoder_model: 'fp32', decoder_model_merged: 'q4' } : 'q8', progress_callback: prog });
        } catch (e) {   // WebGPU can fail on some devices: plain CPU still works
          this.pipe = await T.pipeline('automatic-speech-recognition', MODEL, { device: 'wasm', dtype: 'q8', progress_callback: prog });
        }
        onProgress && onProgress(1, 'Ready');
        return this.pipe;
      })().catch(e => { this.loading = null; throw e; });
      return this.loading;
    },
    // Record from the microphone until stop() or maxMs; resolves to 16 kHz mono samples
    async record(maxMs) {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      this.chunks = [];
      const rec = this.rec = new MediaRecorder(this.stream);
      const done = new Promise(r => { rec.onstop = r; });
      rec.ondataavailable = e => e.data && e.data.size && this.chunks.push(e.data);
      rec.start();
      const t = setTimeout(() => this.stop(), maxMs || 8000);
      await done; clearTimeout(t);
      this.stream.getTracks().forEach(x => x.stop()); this.stream = null;
      return this.decode(new Blob(this.chunks, { type: rec.mimeType }));
    },
    stop() { try { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); } catch (e) {} },
    recording() { return !!(this.rec && this.rec.state === 'recording'); },
    async decode(blob) {
      const AC = root.AudioContext || root.webkitAudioContext, ac = new AC({ sampleRate: 16000 });
      try { const buf = await ac.decodeAudioData(await blob.arrayBuffer()); return buf.getChannelData(0).slice(); } finally { ac.close(); }
    },
    // samples: Float32Array at 16 kHz. Returns the Russian text heard.
    async transcribe(samples) {
      const p = await this.load();
      const out = await p(samples, { language: 'russian', task: 'transcribe', chunk_length_s: 30 });
      return String((out && out.text) || '').trim();
    }
  };
  // ---- Sound checker: which sound inside a word was off (wav2vec2 phoneme model, ~240 MB, desktop first) ----
  const PH_MODEL = root.RU_PHON_MODEL || 'onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX';
  const P = {
    model: null, loading: null, inv: null,
    ready() { return !!this.model; },
    load(onProgress, vocabUrl) {
      if (this.model) return Promise.resolve(this.model);
      if (this.loading) return this.loading;
      this.loading = (async () => {
        const T = this.T = await import(TF_URL);
        if (root.RU_ORT_WASM) T.env.backends.onnx.wasm.wasmPaths = root.RU_ORT_WASM;
        const V = await (await fetch(vocabUrl || 'data/phon_vocab.json')).json(); this.inv = {}; for (const k in V) this.inv[V[k]] = k;
        const files = {};
        const prog = p => { if (p.status === 'progress' && p.file) { files[p.file] = [p.loaded || 0, p.total || 0]; const v = Object.values(files), t = v.reduce((a, x) => a + x[1], 0); onProgress && onProgress(t ? v.reduce((a, x) => a + x[0], 0) / t : 0, 'Downloading the sound checker'); } };
        this.model = await T.AutoModelForCTC.from_pretrained(PH_MODEL, { device: 'wasm', dtype: 'q4', progress_callback: prog });
        onProgress && onProgress(1, 'Ready');
        return this.model;
      })().catch(e => { this.loading = null; throw e; });
      return this.loading;
    },
    // samples (16 kHz) -> list of IPA phonemes
    async phonemes(samples) {
      const m = await this.load(), T = this.T;
      let mu = 0; for (const x of samples) mu += x; mu /= samples.length;
      let va = 0; for (const x of samples) va += (x - mu) ** 2; const sd = Math.sqrt(va / samples.length + 1e-7);
      const x = new Float32Array(samples.length); for (let i = 0; i < x.length; i++) x[i] = (samples[i] - mu) / sd;
      const o = await m({ input_values: new T.Tensor('float32', x, [1, x.length]) });
      const [, n, c] = o.logits.dims, d = o.logits.data, out = []; let prev = -1;
      for (let t = 0; t < n; t++) { let bi = 0, bv = -1e9; for (let j = 0; j < c; j++) { const v = d[t * c + j]; if (v > bv) { bv = v; bi = j; } } if (bi !== prev && this.inv[bi] && !/^<.*>$/.test(this.inv[bi])) out.push(this.inv[bi]); prev = bi; }
      return out;
    },
    // Align expected and heard phonemes; returns { score 0-100, diffs: [{ exp, got, sound }] }
    compare(exp, got) {
      const base = p => p.replace(/[ːˈˌ]/g, ''), same = (a, b) => base(a) === base(b);
      const n = exp.length, m = got.length, D = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => i + j));
      for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (same(exp[i - 1], got[j - 1]) ? 0 : 1));
      const diffs = []; let i = n, j = m;
      while (i > 0 || j > 0) {
        if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (same(exp[i - 1], got[j - 1]) ? 0 : 1)) { if (!same(exp[i - 1], got[j - 1])) diffs.unshift({ exp: exp[i - 1], got: got[j - 1] }); i--; j--; }
        else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { diffs.unshift({ exp: exp[i - 1], got: '' }); i--; }
        else { diffs.unshift({ exp: '', got: got[j - 1] }); j--; }
      }
      diffs.forEach(x => { x.sound = soundOf(x.exp) || soundOf(x.got); });
      const miss = diffs.filter(x => x.exp).length;   // extra sounds (noise, repeats) don't count against you; missed or wrong expected sounds do
      return { score: n ? Math.max(0, Math.round(100 * (1 - miss / n))) : 0, diffs: diffs.filter(x => x.exp) };
    }
  };
  // Which trouble sound (data/sounds.json id) an IPA phoneme belongs to
  function soundOf(p) {
    p = (p || '').replace(/[ːˈˌ]/g, '');
    if (/^ɨ$/.test(p)) return 'y-i';
    if (/^ɕ/.test(p)) return 'sh-shch';
    if (/^[ʂʐʃʒ]$/.test(p)) return 'zh-sh';
    if (/^ts/.test(p)) return 'ts-s';
    if (/^x/.test(p)) return 'kh-k';
    if (/^tɕ|^tʃ/.test(p)) return 'ch';
    if (/^[rɾ]/.test(p)) return 'r-l';
    if (/^ɫ|^ɭ$|^l$/.test(p)) return 'r-l';
    if (/ʲ$/.test(p)) return 'hard-soft';
    if (/^[ʌə]$/.test(p)) return 'reduce-o';
    if (/^ɪ$/.test(p)) return 'reduce-e';
    return null;
  }
  S.phon = P; S.soundOf = soundOf;
  root.RUSpeech = S;
})(typeof window !== 'undefined' ? window : globalThis);
