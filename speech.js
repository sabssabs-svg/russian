// Speech recognition: Whisper running in the browser via Transformers.js, served from this site.
// The model downloads once from the app's own address (kept on the device), then works without a network and without limits.
//
// API
//   RUSpeech.load(onProgress)            start/await the model download (onProgress(fraction, label))
//   RUSpeech.record(maxMs, opts)         record from the microphone; stops by itself after a short pause; resolves to 16 kHz samples
//   RUSpeech.transcribe(samples)         plain transcript (string)
//   RUSpeech.recognize(samples, opts)    {text, heard, accept, conf, mode, ms}
//       opts.expected   the line the learner was asked to say (enables the check)
//       opts.rivals     words it must NOT be mistaken for (e.g. the other word of a minimal pair)
//       opts.mode       'word' | 'sentence' (default: from the expected text's length)
//     text   = what to score: the expected line when the audio clearly fits it, else what was heard
//     heard  = Whisper's own free transcript
//     accept = true / false (null with no expected text); conf 0..1
// Tested with tools/asr_lab (see tools/asr_lab/RESULTS.md).
(function (root) {
  const HERE = (root.location ? new URL('.', root.location.href).href : './');
  const TF_URL = root.RU_TF_URL || HERE + 'lib/transformers.min.js';
  const MODEL = root.RU_WHISPER || 'whisper-base';
  const DTYPE = root.RU_DTYPE || 'q8';
  const SR = 16000;
  const CFG = Object.assign({
    trim: true,        // cut leading/trailing silence
    norm: true,        // bring the voice to a steady level
    padSec: 0.4,       // silence kept around the speech
    prompt: false,     // give Whisper the expected text as context
    check: true,       // compare the likelihood of the expected text with what was heard
    margin: 1.0,       // word mode: accept when log P(expected) is within this many nats per token of the free transcript
    marginS: 0.6,      // sentence mode
    rivalGap: 0.3      // expected must beat each rival by this (nats per token)
  }, root.RU_SPEECH_CFG || {});

  // ---- audio helpers ----
  function rmsOf(x, a, b) { let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i]; return Math.sqrt(e / Math.max(1, b - a)); }
  // Find the speech: 20 ms frames, threshold above the noise floor; keep padSec either side
  function prepare(x, cfg) {
    x = Float32Array.from(x);
    let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= Math.max(1, x.length);
    for (let i = 0; i < x.length; i++) x[i] -= m;
    const F = 320, n = Math.floor(x.length / F);
    if (cfg.trim && n > 5) {
      const e = []; for (let i = 0; i < n; i++) e.push(rmsOf(x, i * F, i * F + F));
      const s = e.slice().sort((a, b) => a - b), floor = s[Math.floor(n * 0.1)], peak = s[n - 1];
      const th = Math.max(floor * 3, floor + (peak - floor) * 0.08, 1e-4);
      let a = -1, b = -1; for (let i = 0; i < n; i++) if (e[i] > th) { if (a < 0) a = i; b = i; }
      if (a >= 0) { const p = Math.round(cfg.padSec * SR / F); x = x.slice(Math.max(0, a - p) * F, Math.min(n, b + 1 + p) * F); }
    }
    if (cfg.norm && x.length) {
      let pk = 0; for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]));
      if (pk > 1e-5) { const g = Math.min(0.9 / pk, 100); for (let i = 0; i < x.length; i++) x[i] *= g; }
    }
    if (x.length < SR) { const y = new Float32Array(SR); y.set(x, Math.floor((SR - x.length) / 2)); x = y; }   // at least 1 s
    return x;
  }
  const plain = t => String(t || '').normalize('NFC').replace(/[\u0300\u0301]/g, '');
  const normW = t => plain(t).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  const nWords = t => normW(t).split(' ').filter(Boolean).length;
  // Whisper's writing of a line: capital first letter (the sentence's end punctuation is summed over in _score)
  function spellings(t) {
    t = plain(t).trim().replace(/[.!?…]+$/, ''); const cap = t.charAt(0).toUpperCase() + t.slice(1), out = [cap];
    if (/ё/i.test(t)) out.push(cap.replace(/ё/g, 'е').replace(/Ё/g, 'Е'));
    return out;
  }

  const S = {
    pipe: null, loading: null, rec: null, stream: null, chunks: [], cfg: CFG,
    supported() { return !!(root.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && root.MediaRecorder && (root.AudioContext || root.webkitAudioContext)); },
    ready() { return !!this.pipe; },
    // onProgress(fraction 0..1, label)
    load(onProgress) {
      if (this.pipe) return Promise.resolve(this.pipe);
      if (this.loading) return this.loading;
      this.loading = (async () => {
        const T = root.RU_TF || await import(TF_URL);
        if (root.RU_TF_SETUP) root.RU_TF_SETUP(T);
        else {
          T.env.allowLocalModels = false; T.env.allowRemoteModels = true; T.env.remoteHost = HERE + 'models/'; T.env.remotePathTemplate = '{model}/';   // 'remote' here means this site's own models/ folder
          T.env.backends.onnx.wasm.wasmPaths = root.RU_ORT_WASM || HERE + 'lib/ort/';
        }
        const files = {};
        const prog = p => { if (p.status === 'progress' && p.file) { files[p.file] = [p.loaded || 0, p.total || 0]; const v = Object.values(files), t = v.reduce((a, x) => a + x[1], 0); onProgress && onProgress(t ? v.reduce((a, x) => a + x[0], 0) / t : 0, 'Downloading the speech model'); } };
        this.T = T;
        this.pipe = await T.pipeline('automatic-speech-recognition', MODEL, { device: root.RU_DEVICE || 'wasm', dtype: DTYPE, progress_callback: prog });
        const tk = this.pipe.tokenizer, id = s => tk.convert_tokens_to_ids(s);
        this.ids = { sot: id('<|startoftranscript|>'), ru: id('<|ru|>'), tr: id('<|transcribe|>'), nts: id('<|notimestamps|>'), prev: id('<|startofprev|>'), eot: id('<|endoftext|>') };
        this.ids.punct = ['.', '!', '?', '...'].map(p => this.pipe.tokenizer.encode(p, { add_special_tokens: false })).filter(a => a.length === 1).map(a => a[0]);
        onProgress && onProgress(1, 'Ready');
        return this.pipe;
      })().catch(e => { this.loading = null; throw e; });
      return this.loading;
    },
    // Record from the microphone until stop(), a pause after speech, or maxMs; resolves to 16 kHz mono samples
    async record(maxMs, opts) {
      opts = opts || {};
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.chunks = [];
      const rec = this.rec = new MediaRecorder(this.stream);
      const done = new Promise(r => { rec.onstop = r; });
      rec.ondataavailable = e => e.data && e.data.size && this.chunks.push(e.data);
      rec.start();
      const t = setTimeout(() => this.stop(), maxMs || 8000);
      // Stop by itself after a pause once you've spoken. The level that counts as speech follows the room's noise.
      let ac2 = null, iv = null;
      try {
        const AC = root.AudioContext || root.webkitAudioContext; ac2 = new AC(); const an = ac2.createAnalyser(); an.fftSize = 1024;
        ac2.createMediaStreamSource(this.stream).connect(an); const buf = new Float32Array(an.fftSize);
        let spoke = 0, quiet = 0, floor = null, waited = 0; const pause = opts.pauseMs || 1000;
        iv = setInterval(() => {
          an.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x * x; const r = Math.sqrt(e / buf.length);
          floor = floor == null ? r : Math.min(Math.max(floor, 0.002), r * 0.2 + floor * 0.8);
          const loud = r > Math.max(0.012, floor * 3.5);
          waited += 100; opts.level && opts.level(r);
          if (loud) { spoke += 100; quiet = 0; } else if (spoke >= 200 && (quiet += 100) >= pause) this.stop();
          if (!spoke && waited >= (opts.waitMs || 6000)) this.stop();
        }, 100);
      } catch (e) {}
      await done; clearTimeout(t); clearInterval(iv); try { ac2 && ac2.close(); } catch (e) {}
      this.stream.getTracks().forEach(x => x.stop()); this.stream = null;
      return this.decode(new Blob(this.chunks, { type: rec.mimeType }));
    },
    stop() { try { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); } catch (e) {} },
    recording() { return !!(this.rec && this.rec.state === 'recording'); },
    async decode(blob) {
      const AC = root.AudioContext || root.webkitAudioContext, ac = new AC({ sampleRate: SR });
      try { const buf = await ac.decodeAudioData(await blob.arrayBuffer()); return buf.getChannelData(0).slice(); } finally { ac.close(); }
    },
    // ---- model steps ----
    async _encode(x) {
      const p = this.pipe, f = await p.processor(x);
      const out = await p.model.sessions.model.run({ input_features: f.input_features.ort_tensor });
      return { feats: f.input_features, enc: new this.T.Tensor(out.last_hidden_state) };
    },
    async _generate(st, prefix, maxNew) {
      const p = this.pipe;
      const out = await p.model.generate({ inputs: st.feats, encoder_outputs: st.enc, decoder_input_ids: [prefix], max_new_tokens: maxNew, language: null, task: null, return_timestamps: false });
      const seq = Array.from((out.sequences || out).tolist()[0], Number).slice(prefix.length).filter(t => t < this.ids.eot);
      return { tokens: seq, text: p.tokenizer.decode(seq, { skip_special_tokens: true }).trim() };
    },
    // log P(tokens, then the end | audio): the end may be <eot> or a full stop/!/? (their probabilities are summed). Returns {lp, n}
    async _score(st, tokens, open) {
      const pre = [this.ids.sot, this.ids.ru, this.ids.tr, this.ids.nts], ids = pre.concat(tokens), V = this.T;
      const dec = new V.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
      const out = await this.pipe.model.forward({ encoder_outputs: st.enc, decoder_input_ids: dec });
      const d = out.logits.data, vs = out.logits.dims[2]; let tot = 0;
      const ends = open ? null : [this.ids.eot].concat(this.ids.punct);
      for (let k = 0; k <= tokens.length; k++) {
        if (k === tokens.length && !ends) break;
        const row = (pre.length - 1 + k) * vs; let mx = -Infinity;
        for (let j = 0; j < vs; j++) if (d[row + j] > mx) mx = d[row + j];
        let s = 0; for (let j = 0; j < vs; j++) s += Math.exp(d[row + j] - mx);
        const lse = mx + Math.log(s);
        if (k < tokens.length) tot += d[row + tokens[k]] - lse;
        else { let p = 0; for (const e of ends) p += Math.exp(d[row + e] - lse); tot += Math.log(p + 1e-12); }
      }
      return { lp: tot, n: tokens.length + 1 };
    },
    async _best(st, line) {
      let best = null;
      for (const v of spellings(line)) {
        const tk = this.pipe.tokenizer.encode(' ' + v, { add_special_tokens: false });
        const r = await this._score(st, tk); r.avg = r.lp / r.n; r.text = v;
        if (!best || r.lp > best.lp) best = r;
      }
      return best;
    },
    // samples: Float32Array at 16 kHz
    async recognize(samples, opts) {
      opts = opts || {}; const cfg = Object.assign({}, this.cfg, opts.cfg || {}), t0 = Date.now();
      await this.load();
      const x = prepare(samples, cfg), st = await this._encode(x);
      const exp = opts.expected ? plain(opts.expected) : '';
      const mode = opts.mode || (exp && nWords(exp) <= 2 ? 'word' : 'sentence');
      const maxNew = Math.min(220, 12 + Math.round(x.length / SR * 9));
      const base = [this.ids.sot, this.ids.ru, this.ids.tr, this.ids.nts];
      let prefix = base;
      if (exp && cfg.prompt) prefix = [this.ids.prev].concat(this.pipe.tokenizer.encode(' ' + exp, { add_special_tokens: false }), base);
      let free = await this._generate(st, prefix, maxNew);
      const res = { heard: free.text, text: free.text, accept: null, conf: null, mode };
      if (exp) {
        const same = normW(free.text) === normW(exp);
        if (same && !cfg.always) { res.accept = true; res.conf = 1; res.text = exp; }
        else if (cfg.check) {
          // How much less likely is the expected line than what Whisper heard by itself?
          const e = await this._best(st, exp);
          const fr = cfg.prompt ? await this._generate(st, base, maxNew) : free;
          const ft = fr.text.trim().replace(/[.!?…]+$/, '');
          const f = ft ? await this._score(st, this.pipe.tokenizer.encode(' ' + ft, { add_special_tokens: false })) : { lp: -50, n: 1 };
          const per = (e.lp - f.lp) / Math.max(e.n, f.n);
          let ok = same || per >= -(mode === 'word' ? cfg.margin : cfg.marginS);
          const dbg = res.dbg = { e: [e.lp, e.n], f: [f.lp, f.n], r: [] };
          for (const r of opts.rivals || []) {
            if (normW(r) === normW(exp)) continue;
            const rv = await this._best(st, r); dbg.r.push([rv.lp, rv.n]);
            if (normW(free.text) === normW(r) || e.lp - rv.lp < cfg.rivalGap * Math.max(e.n, rv.n)) ok = false;
          }
          res.gap = +per.toFixed(3);
          res.conf = +Math.max(0, Math.min(1, 1 + per / 3)).toFixed(2);
          res.accept = ok; if (ok) res.text = exp;
        } else res.accept = false;
      }
      res.ms = Date.now() - t0;
      return res;
    },
    async transcribe(samples) { return (await this.recognize(samples)).heard; }
  };
  S._prepare = prepare; S._normW = normW;
  root.RUSpeech = S;
})(typeof window !== 'undefined' ? window : globalThis);
