// Speech recognition: Whisper (base, 8-bit) running in the browser via Transformers.js, served from this site.
// The model downloads once from the app's own address (about 80 MB, kept on the device), then works without a network and without limits.
//
// API
//   RUSpeech.load(onProgress)               start/await the model download (onProgress(fraction, label))
//   RUSpeech.record(maxMs, opts)            record from the microphone; resolves to 16 kHz samples, or null if cancel() was called.
//       opts.expected  the line to be read: sets the pause that ends a recording and the longest recording (slow readers included)
//       maxMs          optional cap; by default it comes from opts.expected (5 s to 30 s)
//   RUSpeech.cancel()                       stop recording and throw the audio away (leaving the screen)
//   RUSpeech.stop()                         stop recording and keep the audio
//   RUSpeech.recognize(samples, opts)       {text, heard, accept, conf, mode, nospeech, ms}
//       opts.expected  the line the learner was asked to say (turns on the check)
//       opts.rivals    words it must NOT be mistaken for (the other word of a minimal pair)
//       opts.mode      'word' | 'sentence' (default: 'word' for one or two words)
//     nospeech  true when the clip holds no speech: text and heard are '' (score nothing, log nothing)
//     heard     Whisper's own transcript
//     text      what to score: in word mode the expected word when the audio fits it about as well as anything
//               Whisper heard (and better than every rival); otherwise the transcript. In sentence mode always the transcript,
//               so a wrong ending is still marked wrong.
//     accept    word mode: true/false; sentence mode: null (the app scores the words)
//   RUSpeech.transcribe(samples)            plain transcript ('' for no speech)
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
    check: true,       // word mode: compare the likelihood of the expected word with what Whisper heard
    margin: 0.6,       // accept when log P(expected) is within this many nats per token of Whisper's own transcript
    rivalGap: 0.0,     // and beats each rival (nats per token)
    ctx: true,         // encode only the part of the 30 s window the clip needs (the shipped encoder takes any length)
    ctxMin: 500,       // words: at least 5 s of window
    ctxMinS: 1000,     // sentences: at least 10 s
    ctxPad: 1.0,       // plus 1 s beyond the clip
    noRepeat: 3,       // no repeated 3-token runs while decoding clips shorter than loopSec
    loopSec: 5,
    minSpeech: 0.12,   // seconds of voiced frames needed
    minRange: 3.2,     // loudest frame / quiet frames: below this it is steady noise, not speech
    noSpeechP: 0.6     // Whisper's own "no speech" probability above this: no speech
  }, root.RU_SPEECH_CFG || {});

  // ---- audio ----
  function rmsOf(x, a, b) { let e = 0; for (let i = a; i < b; i++) e += x[i] * x[i]; return Math.sqrt(e / Math.max(1, b - a)); }
  // Find the speech (20 ms frames above the noise floor), keep padSec either side, level it. Returns {x, voiced (s), range}
  function prepare(x, cfg) {
    x = Float32Array.from(x);
    let m = 0; for (let i = 0; i < x.length; i++) m += x[i]; m /= Math.max(1, x.length);
    for (let i = 0; i < x.length; i++) x[i] -= m;
    const F = 320, n = Math.floor(x.length / F); let voiced = 0, range = 0;
    if (n > 5) {
      const e = []; for (let i = 0; i < n; i++) e.push(rmsOf(x, i * F, i * F + F));
      const s = e.slice().sort((a, b) => a - b), floor = Math.max(s[Math.floor(n * 0.1)], 1e-5), peak = s[n - 1];
      range = peak / floor;
      const th = Math.max(floor * 3, floor + (peak - floor) * 0.08, 3e-4);
      let a = -1, b = -1; for (let i = 0; i < n; i++) if (e[i] > th) { voiced++; if (a < 0) a = i; b = i; }
      voiced *= F / SR;
      if (cfg.trim && a >= 0) { const p = Math.round(cfg.padSec * SR / F); x = x.slice(Math.max(0, a - p) * F, Math.min(n, b + 1 + p) * F); }
    }
    if (cfg.norm && x.length) {
      let pk = 0; for (let i = 0; i < x.length; i++) pk = Math.max(pk, Math.abs(x[i]));
      if (pk > 1e-5) { const g = Math.min(0.9 / pk, 100); for (let i = 0; i < x.length; i++) x[i] *= g; }
    }
    if (x.length < SR) { const y = new Float32Array(SR); y.set(x, Math.floor((SR - x.length) / 2)); x = y; }   // at least 1 s
    return { x, voiced, range };
  }
  const plain = t => String(t || '').normalize('NFC').replace(/[\u0300\u0301]/g, '');
  const normW = t => plain(t).toLowerCase().replace(/ё/g, 'е').replace(/[^a-zа-я0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
  const nWords = t => normW(t).split(' ').filter(Boolean).length;
  // What Whisper writes for silence and noise (learnt from subtitles)
  const HALLU = /^(продолжение следует|субтитры.*|редактор субтитров.*|спасибо за просмотр|подписывайтесь.*|веселая музыка|музыка|динамичная музыка|спокойная музыка|аплодисменты|смех|тишина|шум|звонок|время)$/;
  // Short windows can make Whisper repeat itself ("лица лица лица"): keep one copy, unless the expected line repeats too
  function unloop(t, exp) {
    const w = t.trim().split(/\s+/).filter(Boolean), k = x => normW(x);
    for (let n = 1; n <= 4; n++) {
      for (let i = 0; i + 2 * n <= w.length; i++) {
        const a = w.slice(i, i + n).map(k).join(' ');
        if (!a) continue;
        let j = i + n; while (j + n <= w.length && w.slice(j, j + n).map(k).join(' ') === a) j += n;
        if (j > i + n && !(exp && normW(exp).includes(a + ' ' + a))) w.splice(i + n, j - i - n);
      }
    }
    return w.join(' ');
  }
  // How Whisper writes a line: capital first letter (the end punctuation is summed over in _score)
  function spellings(t) {
    t = plain(t).trim().replace(/[.!?…]+$/, ''); const cap = t.charAt(0).toUpperCase() + t.slice(1), out = [cap];
    if (/ё/i.test(t)) out.push(cap.replace(/ё/g, 'е').replace(/Ё/g, 'Е'));
    return out;
  }
  // Recording limits for a line: a pause long enough for commas and full stops read slowly, and room for slow reading
  function plan(expected) {
    const w = nWords(expected || ''), ch = plain(expected || '').replace(/\s/g, '').length;
    if (!expected) return { maxMs: 12000, pauseMs: 1500 };
    if (w <= 2) return { maxMs: 5000, pauseMs: 900 };
    return { maxMs: Math.min(30000, Math.max(6000, 3000 + ch * 180)), pauseMs: w <= 5 ? 1300 : 1800 };
  }

  const S = {
    pipe: null, loading: null, rec: null, stream: null, chunks: [], cfg: CFG, plan,
    supported() { return !!(root.navigator && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && root.MediaRecorder && (root.AudioContext || root.webkitAudioContext)); },
    ready() { return !!this.pipe || !!this.up; },
    // ---- the model runs in a worker when the browser allows it (never while testing with a stand-in model) ----
    w: null, up: false, jobs: {}, n: 0,
    useWorker() { return !!(root.document && root.Worker && !root.RU_TF && !root.RU_NO_WORKER && !this.noWorker); },
    ask(op, m, move) {
      if (!this.w) {
        this.w = new Worker(HERE + 'speech-worker.js', { type: 'module' });
        this.w.onmessage = e => { const d = e.data; if (d.progress != null) { this.onProg && this.onProg(d.progress, d.label); return; } const j = this.jobs[d.id]; delete this.jobs[d.id]; if (j) d.err ? j[1](new Error(d.err)) : j[0](d.out); };
        this.w.onerror = e => { if (e.preventDefault) e.preventDefault(); const js = Object.values(this.jobs); this.jobs = {}; try { this.w.terminate(); } catch (x) {} this.w = null; this.up = false; this.noWorker = true; js.forEach(j => j[1](new Error('worker'))); };
      }
      return new Promise((res, rej) => { const id = ++this.n; this.jobs[id] = [res, rej]; this.w.postMessage(Object.assign({ id, op, noCache: !!(navigator.serviceWorker && navigator.serviceWorker.controller) }, m)); });
    },
    // Is the whole model on this device already?
    async saved() { try { const c = await caches.open('ru-models-1'); for (const f of ['decoder_model_merged_quantized', 'encoder_model_quantized']) if (!await c.match(HERE + 'models/' + MODEL + '/onnx/' + f + '.onnx')) return false; return true; } catch (e) { return false; } },
    // Open the model ahead of time, quietly, when it is already saved
    async warm() { if (this.ready() || this.loading || !this.useWorker() || !await this.saved()) return; this.load().catch(() => {}); },
    // onProgress(fraction 0..1, label)
    load(onProgress) {
      if (onProgress) this.onProg = onProgress;
      if (this.ready()) return Promise.resolve(this.pipe);
      if (this.loading) return this.loading;
      if (this.useWorker()) return this.loading = this.ask('load').then(() => { this.up = true; this.loading = null; }, e => { this.loading = null; if (this.noWorker) return this.load(onProgress); throw e; });   // no worker here: run it in the page
      this.loading = (async () => {
        const T = root.RU_TF || await import(TF_URL);
        if (root.RU_TF_SETUP) root.RU_TF_SETUP(T);   // test benches point it at other model folders
        else {
          T.env.allowLocalModels = false; T.env.allowRemoteModels = true; T.env.remoteHost = HERE + 'models/'; T.env.remotePathTemplate = '{model}/';   // 'remote' here means this site's own models/ folder
          T.env.backends.onnx.wasm.wasmPaths = root.RU_ORT_WASM || HERE + 'lib/ort/';
          if (this.noCache || (root.navigator && navigator.serviceWorker && navigator.serviceWorker.controller)) T.env.useBrowserCache = false;   // the service worker already keeps the files: no second copy
        }
        const files = {}, have = await this.saved();
        const prog = p => { if (p.status === 'progress' && p.file) { files[p.file] = [p.loaded || 0, p.total || 0]; const v = Object.values(files), t = v.reduce((a, x) => a + x[1], 0); this.onProg && this.onProg(t ? v.reduce((a, x) => a + x[0], 0) / t : 0, have ? 'Opening speech recognition (already on this phone)' : 'Downloading speech recognition (once only)'); } };
        this.T = T;
        const pipe = await T.pipeline('automatic-speech-recognition', MODEL, { device: root.RU_DEVICE || 'wasm', dtype: DTYPE, progress_callback: prog });
        const tk = pipe.tokenizer, id = s => tk.convert_tokens_to_ids(s);
        this.ids = { sot: id('<|startoftranscript|>'), ru: id('<|ru|>'), tr: id('<|transcribe|>'), nts: id('<|notimestamps|>'), eot: id('<|endoftext|>'), nosp: id('<|nocaptions|>') ?? id('<|nospeech|>') };
        this.ids.punct = ['.', '!', '?', '...'].map(p => tk.encode(p, { add_special_tokens: false })).filter(a => a.length === 1).map(a => a[0]);
        this.pipe = pipe;
        this.onProg && this.onProg(1, 'Ready');
        return pipe;
      })().catch(e => { this.loading = null; throw e; });
      return this.loading;
    },
    // Record from the microphone until stop(), a pause after speech, or the time limit. Resolves to 16 kHz mono samples (null after cancel()).
    async record(maxMs, opts) {
      opts = opts || {}; const pl = plan(opts.expected);
      maxMs = maxMs || pl.maxMs; const pause = opts.pauseMs || pl.pauseMs;
      this.cancelled = false;
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.chunks = [];
      const rec = this.rec = new MediaRecorder(this.stream);
      const done = new Promise(r => { rec.onstop = r; });
      rec.ondataavailable = e => e.data && e.data.size && this.chunks.push(e.data);
      rec.start();
      const t = setTimeout(() => this.stop(), maxMs);
      // Stop by itself after a pause once you've spoken. The level that counts as speech follows the room's noise.
      let ac2 = null, iv = null, specOf = null;
      try {
        const AC = root.AudioContext || root.webkitAudioContext; ac2 = new AC(); const an = ac2.createAnalyser(); an.fftSize = 1024;
        ac2.createMediaStreamSource(this.stream).connect(an); const buf = new Float32Array(an.fftSize);
        this.early = null; let spec = null, spokeAt = 0; specOf = () => spec && !spec.dead ? spec : null;
        let spoke = 0, quiet = 0, floor = null, waited = 0;
        opts.meter && opts.meter(an);
        const need = plain(opts.expected || '').replace(/[^а-яёa-z]/gi, '').length * 45;   // roughly the voiced time the line takes: until most of it has been said, a pause between sentences gets longer
        iv = setInterval(() => {
          an.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x * x; const r = Math.sqrt(e / buf.length);
          floor = floor == null ? r : Math.min(Math.max(floor, 0.002), r * 0.2 + floor * 0.8);
          const loud = r > Math.max(0.012, floor * 3.5);
          waited += 100; opts.level && opts.level(r, loud, spoke);
          if (loud) { if (spec) { spec.dead = true; spec = null; } spoke += 100; quiet = 0; } else if (spoke >= 200 && (quiet += 100) >= (spoke < need ? Math.max(pause, 3000) : pause)) this.stop();
          // Most of the line said and a short pause: check it now instead of after the full pause. If you carry on talking, that check is thrown away
          if (opts.guess && !loud && !spec && quiet >= 500 && spoke >= Math.max(200, need) && spokeAt !== spoke && this.up && !Object.keys(this.jobs).length) {
            spokeAt = spoke; const s0 = spec = { dead: false };
            (async () => {
              const got = new Promise(r => rec.addEventListener('dataavailable', () => r(), { once: true })); rec.requestData(); await got;
              const x = await this.decode(new Blob(this.chunks, { type: rec.mimeType })); if (s0.dead || this.cancelled) return;
              s0.samples = x; s0.job = this.recognize(x, opts.guess); const r = await s0.job;
              if (!s0.dead && r.text && normW(r.text) === normW(opts.guess.expected || '\n')) this.stop();   // exactly right: no need to wait any longer
            })().catch(() => { s0.job = null; });
          }
          if (!spoke && waited >= (opts.waitMs || 6000)) this.stop();   // nobody spoke
        }, 100);
      } catch (e) {}
      await done; clearTimeout(t); clearInterval(iv); try { ac2 && ac2.close(); } catch (e) {}
      this.stream.getTracks().forEach(x => x.stop()); this.stream = null;
      if (this.cancelled) { this.chunks = []; return null; }
      if (specOf && specOf() && specOf().job) { this.early = specOf(); return this.early.samples; }
      return this.decode(new Blob(this.chunks, { type: rec.mimeType }));
    },
    stop() { try { if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); } catch (e) {} },
    cancel() { this.cancelled = true; this.stop(); },
    recording() { return !!(this.rec && this.rec.state === 'recording'); },
    async decode(blob) {
      const AC = root.AudioContext || root.webkitAudioContext, ac = new AC({ sampleRate: SR });
      try { const buf = await ac.decodeAudioData(await blob.arrayBuffer()); return buf.getChannelData(0).slice(); } finally { ac.close(); }
    },
    // ---- model steps ----
    async _encode(x, cfg) {
      const p = this.pipe, f = await p.processor(x); let feats = f.input_features;
      const [b, m, full] = feats.dims;
      let n = cfg.ctx ? Math.ceil((x.length / SR + cfg.ctxPad) * 100) : full;
      n = Math.min(full, Math.max(cfg.ctxMin, n)); n += n % 2;
      if (n < full) {
        const d = feats.data, y = new Float32Array(m * n);
        for (let i = 0; i < m; i++) y.set(d.subarray(i * full, i * full + n), i * n);
        feats = new this.T.Tensor('float32', y, [b, m, n]);
      }
      const out = await p.model.sessions.model.run({ input_features: feats.ort_tensor });
      return { feats, enc: new this.T.Tensor(out.last_hidden_state) };
    },
    async _generate(st, maxNew, noRepeat) {
      const p = this.pipe, pre = [this.ids.sot, this.ids.ru, this.ids.tr, this.ids.nts];
      const out = await p.model.generate({ inputs: st.feats, encoder_outputs: st.enc, decoder_input_ids: [pre], max_new_tokens: maxNew, no_repeat_ngram_size: noRepeat || 0, language: null, task: null, return_timestamps: false });
      const seq = Array.from((out.sequences || out).tolist()[0], Number).slice(pre.length).filter(t => t < this.ids.eot);
      return p.tokenizer.decode(seq, { skip_special_tokens: true }).trim();
    },
    async _logits(st, ids) {
      const dec = new this.T.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]);
      const out = await this.pipe.model.forward({ encoder_outputs: st.enc, decoder_input_ids: dec });
      return { d: out.logits.data, vs: out.logits.dims[2] };
    },
    // Whisper's own probability that the clip holds no speech
    async _noSpeech(st) {
      if (this.ids.nosp == null) return 0;
      const { d, vs } = await this._logits(st, [this.ids.sot]); let mx = -Infinity, s = 0;
      for (let j = 0; j < vs; j++) if (d[j] > mx) mx = d[j];
      for (let j = 0; j < vs; j++) s += Math.exp(d[j] - mx);
      return Math.exp(d[this.ids.nosp] - mx) / s;
    },
    // log P(tokens, then the end | audio); the end may be <eot> or . ! ? (summed)
    async _score(st, tokens) {
      const pre = [this.ids.sot, this.ids.ru, this.ids.tr, this.ids.nts], { d, vs } = await this._logits(st, pre.concat(tokens));
      const ends = [this.ids.eot].concat(this.ids.punct); let tot = 0;
      for (let k = 0; k <= tokens.length; k++) {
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
        const r = await this._score(st, this.pipe.tokenizer.encode(' ' + v, { add_special_tokens: false }));
        if (!best || r.lp > best.lp) best = r;
      }
      return best;
    },
    // samples: Float32Array at 16 kHz
    async recognize(samples, opts) {
      if (this.early && this.early.samples === samples) { const j = this.early.job; this.early = null; try { return await j; } catch (e) {} }   // already being checked
      if (this.useWorker()) { try { await this.load(); if (this.up) return await this.ask('recognize', { samples, opts: JSON.parse(JSON.stringify(opts || {})) }); } catch (e) { if (!this.noWorker) throw e; } }
      opts = opts || {}; const cfg = Object.assign({}, this.cfg, opts.cfg || {}), t0 = Date.now();
      await this.load();
      const exp = opts.expected ? plain(opts.expected) : '';
      const mode = opts.mode || (exp && nWords(exp) <= 2 ? 'word' : 'sentence');
      const res = { heard: '', text: '', accept: null, conf: null, mode, nospeech: false };
      const done = () => { res.ms = Date.now() - t0; return res; };
      const P = prepare(samples || [], cfg), x = P.x;
      if (P.voiced < cfg.minSpeech || P.range < cfg.minRange) { res.nospeech = true; return done(); }
      // Short window for words (fast); at least 10 s for sentences, which keeps their accuracy at a third of the 30 s cost
      const st = await this._encode(x, mode === 'word' ? cfg : Object.assign({}, cfg, { ctxMin: cfg.ctxMinS }));
      const maxNew = Math.min(220, 12 + Math.round(x.length / SR * 9));
      const heard = unloop(await this._generate(st, maxNew, x.length < SR * cfg.loopSec ? cfg.noRepeat : 0), exp);
      const hw = normW(heard), isExp = !!exp && normW(exp) === hw;
      if (!hw || (!isExp && (HALLU.test(hw) || await this._noSpeech(st) > cfg.noSpeechP))) { res.nospeech = true; return done(); }
      res.heard = res.text = heard;
      if (!exp || mode !== 'word') return done();
      // Word mode: does the clip fit the expected word about as well as what Whisper wrote, and better than its rivals?
      let ok = isExp, per = 0;
      const rivals = (opts.rivals || []).filter(r => normW(r) && normW(r) !== normW(exp));
      if (rivals.some(r => normW(r) === hw)) ok = false;
      else if (cfg.check) {
        const e = await this._best(st, exp);
        if (!ok) {
          const f = await this._score(st, this.pipe.tokenizer.encode(' ' + heard.replace(/[.!?…]+$/, ''), { add_special_tokens: false }));
          per = (e.lp - f.lp) / Math.max(e.n, f.n); ok = per >= -cfg.margin;
        }
        for (const r of rivals) { const rv = await this._best(st, r); if (e.lp - rv.lp < cfg.rivalGap * Math.max(e.n, rv.n)) ok = false; }
      }
      res.accept = ok; res.conf = ok ? +Math.max(0.5, Math.min(1, 1 + per)).toFixed(2) : +Math.max(0, Math.min(0.49, 0.5 + per / 4)).toFixed(2);
      if (ok) res.text = exp;
      return done();
    },
    async transcribe(samples) { return (await this.recognize(samples)).heard; }
  };
  S._prepare = prepare; S._unloop = unloop;
  root.RUSpeech = S;
})(typeof window !== 'undefined' ? window : globalThis);
