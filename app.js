(function () {
  const C = window.RUCore;
  const STANDALONE = true;   // the build script sets this to true for the version hosted outside Claude
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TOUCH = matchMedia('(pointer: coarse)').matches;
  // Inside Claude the two original profiles stay (their progress is in the account). On the website nobody is built in:
  // a profile is listed once it is created, or if this browser already holds progress for it.
  const LEGACY = ['Albert', 'Test'];
  const lsKeys = () => { try { return Object.keys(localStorage); } catch (e) { return []; } };
  const isAlbertKey = k => /^ru\.[A-Za-z]+$/.test(k) && k !== 'ru.profiles' && k !== 'ru.profile';   // Albert kept the original un-prefixed keys
  const BASE_PROFILES = STANDALONE ? LEGACY.filter(p => lsKeys().some(k => p === 'Albert' ? isAlbertKey(k) : k.startsWith('ru.' + p + '.'))) : LEGACY;
  const customProfiles = (() => { try { const a = JSON.parse(localStorage.getItem('ru.profiles') || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string') : []; } catch (e) { return []; } })();
  const PROFILES = BASE_PROFILES.concat(customProfiles.filter(p => !BASE_PROFILES.includes(p)));
  const PROFILE = (() => { let p = null; try { p = localStorage.getItem('ru.profile'); } catch (e) {} return PROFILES.includes(p) ? p : (PROFILES[0] || ''); })();   // '' = nobody yet
  // A new profile name: 1-20 letters (Latin or Cyrillic), digits, spaces, - or _, not already used (case ignored).
  function checkProfileName(n, keep) {
    n = String(n || '').trim().replace(/\s+/g, ' ');
    if (!n) return [null, 'Type a name first.'];
    if (n.length > 20) return [null, 'Use 20 characters or fewer.'];
    if (!/^[\p{L}\p{N} _-]+$/u.test(n)) return [null, 'Use letters, numbers, spaces, - or _ only.'];
    if (PROFILES.some(p => p !== keep && p.toLowerCase() === n.toLowerCase())) return [null, 'That profile already exists.'];
    return [n, ''];
  }
  function switchProfile(p) { try { localStorage.setItem('ru.profile', p); } catch (e) {} location.reload(); }
  // Albert keeps the original keys (so earlier progress carries over); other profiles get their own prefix
  const PFX = PROFILE === 'Albert' ? 'ru.' : 'ru.' + (PROFILE || '~none') + '.';
  const ownKeys = () => lsKeys().filter(k => PFX === 'ru.' ? isAlbertKey(k) : k.startsWith(PFX));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(PFX + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { if (store.frozen) return true; try { localStorage.setItem(PFX + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    frozen: !PROFILE                // nothing is saved until a profile exists
  };
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const today = () => C.dayNumber();

  /* ---------- Phonetic layer ---------- */
  const PH = window.RuPhon || null;
  function phon(ru) {
    if (!PH || !ru) return '';
    try { const r = addStress(ru); return SET.translit ? PH.translit(r) : PH.phonetic(r); } catch (e) { return ''; }
  }
  // Text without stress marks (your own typing, video captions): borrow each known word's stress so the vowels reduce correctly
  function addStress(ru) {
    if (/\u0301/.test(ru) || typeof heardDict !== 'function') return ru;
    const d = heardDict();
    return ru.replace(/[А-Яа-яЁё-]+/g, w => {
      const hit = d[C.norm(w)]; if (!hit || C.stripStress(hit.ru).toLowerCase() !== w.toLowerCase()) return w;
      const st = hit.ru.replace(/^[^А-Яа-яЁё]+|[^А-Яа-яЁё\u0301]+$/g, '');
      return w[0] === w[0].toUpperCase() ? st[0].toUpperCase() + st.slice(1) : st;
    });
  }
  const show = ru => (SET.stress ? ru : C.stripStress(ru));

  /* ---------- Settings (tick boxes) ---------- */
  const SETTINGS = [
    ['#', 'Show text'],
    ['cy', 'Cyrillic', true],
    ['ph', 'Phonetic', true],
    ['en', 'English', true],
    ['stress', 'Stress marks (а́)', true],
    ['translit', 'Plain transliteration instead of phonetic', false],
    ['#', 'Display'],
    ['dark', 'Dark (night) mode', false],
    ['hc', 'High contrast', false],
    ['serif', 'Serif font for Russian (PT Serif)', false],
    ['#', 'Sound'],
    ['mute', 'Mute mode: nothing asks you to speak', false],
    ['auto', 'Play the Russian automatically', true],
    ['slow', 'Slower speech', false],
    ...(STANDALONE ? [] : [['claudeVoice', 'Claude voice (clearer, but slower to start)', false]]),
    ['webSpeech', 'Use the phone’s own speech recogniser instead (needs internet)', false],
    ['#', 'Keyboard'],
    ['kb', 'On-screen keyboard', true],
    ['labels', 'Computer key letters on keys', !TOUCH],
    ['soundKeys', 'Sound-alike keys (A=а, B=б, V=в …)', false],
    ['hint', 'Highlight next key', false],
    ['anim', 'Key press animation', true],
    ['#', 'Course'],
    ['alphaDone', 'I already know the alphabet', false],
    ['sayBar', 'Floating pronunciation bar', true],
    ['legend', 'Key legend under keyboard', !TOUCH],
    ['tapWords', 'Tap a word for its dictionary entry', true],
    ['guess', 'Guess a word’s meaning before the card shows', false]
  ];
  const SET = Object.assign(Object.fromEntries(SETTINGS.filter(s => s[0] !== '#').map(([k, , d]) => [k, d])), store.get('settings', {}));
  if (!SET.v2layers) { SET.v2layers = 1; SET.en = false; SET.ph = false; store.set('settings', SET); }   // show less at once: Cyrillic only, tap a line for the rest
  function applySettings() {
    document.body.classList.toggle('dark', !!SET.dark);
    document.body.classList.toggle('mute', !!SET.mute);
    document.body.classList.toggle('no-tap', !SET.tapWords);
    document.body.classList.toggle('hc', !!SET.hc);
    document.body.classList.toggle('serif', !!SET.serif);
    document.body.classList.toggle('no-cy', !SET.cy);
    document.body.classList.toggle('no-ph', !SET.ph);
    document.body.classList.toggle('no-en', !SET.en);
    $('keyboard').classList.toggle('labels', SET.labels);
    $('kbFrame').classList.toggle('anim', SET.anim);
    $('legend').style.display = SET.legend ? '' : 'none';
    showKeyboard(state.kbWanted);
    buildKeyboard();
  }
  function buildSettings() {
    const custom = STANDALONE || !BASE_PROFILES.includes(PROFILE);
    $('setMenu').innerHTML = `<div class="head">Profile</div><div class="profrow">${PROFILES.map(p => `<button data-prof="${esc(p)}" aria-pressed="${p === PROFILE}">${esc(p)}</button>`).join('')}<button id="profAdd" title="Create a new profile">+ New</button></div>` +
      `<div class="profnew hide" id="profNew"><input id="profName" maxlength="20" placeholder="Name" autocomplete="off"><button id="profOk">Add</button></div><div class="note err" id="profErr"></div>` +
      `<div class="profacts">${custom ? '<button id="profRen">Rename</button>' : ''}<button id="profReset">Reset progress</button>${custom ? '<button id="profDel">Delete</button>' : ''}</div>` + SETTINGS.map(([k, label]) => k === '#' ? `<div class="head">${label}</div>` :
      `<label><input type="checkbox" data-k="${k}"${SET[k] ? ' checked' : ''}>${label}</label>`).join('') +
      '<div class="note">Tap any line to show all three layers for it and hear it. Drag the dashed corner to resize the keys.</div>' +
      '<div class="head">Chat model</div><div id="chatSet"></div>' +
      '<label id="chkLink" style="border-top:1px solid var(--g5);margin-top:4px">Sound & microphone check</label>' +
      '<label id="xferLink">Move progress to another device</label>' +
      '<label id="credLink">Credits</label>';
    $('credLink').addEventListener('click', () => { $('setMenu').classList.add('hide'); state.mode = 'credits'; render(); });
    $('xferLink').addEventListener('click', () => { $('setMenu').classList.add('hide'); state.mode = 'transfer'; render(); });
    $('setMenu').querySelectorAll('[data-prof]').forEach(b => b.addEventListener('click', () => { if (b.dataset.prof !== PROFILE) switchProfile(b.dataset.prof); }));
    let nameMode = 'new';
    const openName = (mode, value) => {
      nameMode = mode; $('profOk').textContent = mode === 'new' ? 'Add' : 'Save';
      $('profNew').classList.remove('hide'); $('profName').value = value || ''; $('profErr').textContent = ''; $('profName').focus();
    };
    $('profAdd').addEventListener('click', () => (nameMode === 'new' && !$('profNew').classList.contains('hide')) ? $('profNew').classList.add('hide') : openName('new'));
    if (custom) $('profRen').addEventListener('click', () => openName('rename', PROFILE));
    const submitName = () => {
      const [n, err] = checkProfileName($('profName').value, nameMode === 'rename' ? PROFILE : null);
      $('profErr').textContent = err;
      if (!n) return;
      store.frozen = true;
      try {
        if (nameMode === 'new') localStorage.setItem('ru.profiles', JSON.stringify(customProfiles.concat([n])));
        else if (n !== PROFILE) {
          // Move this profile's saved data to the new name
          const np = 'ru.' + n + '.';
          ownKeys().forEach(k => { const to = n === 'Albert' ? 'ru.' + k.slice(PFX.length) : np + k.slice(PFX.length); localStorage.setItem(to, localStorage.getItem(k)); localStorage.removeItem(k); });
          localStorage.setItem('ru.profiles', JSON.stringify(customProfiles.filter(p => p !== PROFILE).concat([n])));
        }
      } catch (e) {}
      switchProfile(n);
    };
    $('profOk').addEventListener('click', submitName);
    $('profName').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') submitName(); });
    // Two taps to confirm anything that deletes progress
    const confirmTwice = (el, msg, fn) => el.addEventListener('click', () => {
      if (!el.dataset.sure) { el.dataset.sure = '1'; el.textContent = 'Tap again'; $('profErr').textContent = msg; return; }
      fn();
    });
    confirmTwice($('profReset'), `This clears ${esc(PROFILE)}'s progress (settings stay).`, async () => {
      store.frozen = true;
      try { ['progress'].forEach(k => localStorage.removeItem(PFX + k)); } catch (e) {}
      if (cloud.ok) { try { await cloud.db.doc('data/users/' + cloud.id + '/' + CLOUD_DOC).set({ xp: 0, cards: {}, newDone: { day: 0, n: 0 }, time: {}, units: {}, alpha: {}, speak: {}, listen: {}, days: [], updated: Date.now() }); } catch (err) {} }
      location.reload();
    });
    if (custom) confirmTwice($('profDel'), `This deletes ${esc(PROFILE)} and all its progress and settings.`, () => {
      store.frozen = true;
      try {
        ownKeys().forEach(k => localStorage.removeItem(k));
        localStorage.setItem('ru.profiles', JSON.stringify(customProfiles.filter(p => p !== PROFILE)));
      } catch (err) {}
      switchProfile(PROFILES.find(p => p !== PROFILE) || '');
    });
    $('chkLink').addEventListener('click', () => { $('setMenu').classList.add('hide'); state.mode = 'check'; renderCheck(); });
    $('setMenu').querySelectorAll('input[data-k]').forEach(i => i.addEventListener('change', () => {
      SET[i.dataset.k] = i.checked; store.set('settings', SET); applySettings();
      if (i.dataset.k === 'sayBar') SayBar.closed = !i.checked;
      if (i.dataset.k === 'mute') {   // stop anything listening or recording, and leave the Speaking page
        Ear.cancel(); if (state.read) state.read.shadow = false; if (Rec.on) Rec.toggle(() => {});
        return state.mode === 'speaking' ? setMode('today') : render();
      }
      if (['stress', 'translit', 'alphaDone', 'sayBar'].includes(i.dataset.k)) render();
    }));
  }

  /* ---------- Saved progress (this device, plus your account when available) ---------- */
  const P = Object.assign({ xp: 0, cards: {}, newDone: { day: 0, n: 0 }, time: {}, units: {}, alpha: {}, speak: {}, listen: {}, days: [] }, store.get('progress', {}));
  const LR = window.RULearner;
  try { LR.migrate(P, C.dayNumber()); } catch (e) { showCrash(e, 'migrate'); }
  let saveT = null;
  // Write progress. If another tab or window saved since we last looked, take in its answers first, so neither overwrites the other.
  const TAB = Math.random().toString(36).slice(2);
  let seenRev = store.get('rev', null), revN = 0;
  function keep() {
    const rev = store.get('rev', null);
    if (rev && rev !== seenRev) { try { mergeProgress(store.get('progress', {})); } catch (e) { Diag.log('merge: ' + (e && e.message)); } }
    const ok = store.set('progress', P);
    if (ok) { seenRev = TAB + '.' + (++revN); store.set('rev', seenRev); }
    saveWarn(!ok);
  }
  function saveWarn(bad) {
    let el = document.getElementById('saveWarn');
    if (!bad) { if (el) el.remove(); return; }
    if (el) return;
    el = document.createElement('div'); el.id = 'saveWarn'; el.setAttribute('role', 'alert');
    el.style.cssText = 'position:sticky;top:0;z-index:50;background:var(--bg);color:var(--ink);border:2px solid var(--ink);padding:10px;margin-bottom:8px';
    el.innerHTML = '<b>Your progress is not being saved.</b> This browser has no storage space left. Make a copy now, then free some space on the phone. ';
    const b = document.createElement('button'); b.textContent = 'Make a copy'; b.onclick = () => { state.mode = 'transfer'; render(); };
    el.appendChild(b); document.body.prepend(el);
  }
  function save() {
    P.updated = Date.now();
    keep();
    clearTimeout(saveT); saveT = setTimeout(cloudSave, 4000);
  }
  const cloud = { db: null, id: null, ok: false };
  const CLOUD_DOC = PROFILE === 'Albert' ? 'progress' : 'progress-' + (PROFILE.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'x');
  // Older or hand-edited progress can hold odd values (null, strings): treat them as empty rather than fail
  const obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
  const num = x => (Number.isFinite(+x) ? +x : 0);
  function mergeProgress(r) {
    r = obj(r); if (!Object.keys(r).length) return;
    ['cards', 'time', 'units', 'alpha', 'speak', 'listen'].forEach(k => { P[k] = obj(P[k]); });
    P.newDone = obj(P.newDone); P.days = Array.isArray(P.days) ? P.days : [];
    const later = (a, b) => !a || (num(b.last) > num(a.last)) || (num(b.last) === num(a.last) && num(b.reps) > num(a.reps));
    for (const [id, b] of Object.entries(obj(r.cards))) { if (b && typeof b === 'object' && later(P.cards[id] && typeof P.cards[id] === 'object' ? P.cards[id] : null, b)) P.cards[id] = b; }
    for (const [id, b] of Object.entries(obj(r.gcards))) { P.gcards = obj(P.gcards); if (b && typeof b === 'object' && later(P.gcards[id] || null, b)) P.gcards[id] = b; }
    for (const [d, t] of Object.entries(obj(r.time))) { const T = P.time[d] = obj(P.time[d]); for (const [m, s] of Object.entries(obj(t))) T[m] = Math.max(num(T[m]), num(s)); }
    for (const [u, b0] of Object.entries(obj(r.units))) { const a = obj(P.units[u]), b = obj(b0); P.units[u] = { best: Math.max(num(a.best), num(b.best)), passed: !!(a.passed || b.passed) }; }
    for (const [l, b0] of Object.entries(obj(r.alpha))) { const a = obj(P.alpha[l]), b = obj(b0); P.alpha[l] = { ok: Math.max(num(a.ok), num(b.ok)), miss: Math.max(num(a.miss), num(b.miss)) }; if (a.run != null || b.run != null) P.alpha[l].run = Math.max(num(a.run), num(b.run)); }
    for (const k of ['speak', 'listen', 'read', 'vid', 'tutorDone', 'pre', 'sum', 'wr']) if (r[k] != null) P[k] = Object.assign({}, obj(r[k]), obj(P[k]));
    const nd = obj(r.newDone);
    if (nd.day != null && nd.day === P.newDone.day) P.newDone.n = Math.max(num(P.newDone.n), num(nd.n));
    else if (nd.day != null && num(nd.day) > num(P.newDone.day)) P.newDone = { day: num(nd.day), n: num(nd.n) };
    P.log = Object.assign({}, obj(r.log), obj(P.log));
    P.days = [...new Set([...P.days, ...(Array.isArray(r.days) ? r.days : [])].filter(x => Number.isFinite(x)))].sort((a, b) => a - b).slice(-400);
    P.wordsRead = Math.max(num(P.wordsRead), num(r.wordsRead));
    const ls = obj(r.levelSet); if (ls.level && (!P.levelSet || num(ls.day) > num(P.levelSet.day))) P.levelSet = { level: ls.level, day: num(ls.day) };
    if (r.lr) mergeLR(r.lr);
  }
  // The learner record: combine both devices' answers, then rebuild the per-item stats by replaying them in day order
  function mergeLR(o) {
    o = obj(o); const A = LR.rec(P);
    const evs = x => (Array.isArray(x) ? x : []).filter(e => Array.isArray(e) && e.length >= 3 && Number.isFinite(+e[0]) && typeof e[1] === 'string');
    // the same answer can appear on both sides: keep the larger count of each [day, key, ok]
    const count = list => { const m = new Map(); list.forEach(e => { const k = +e[0] + '|' + e[1] + '|' + (e[2] ? 1 : 0); m.set(k, (m.get(k) || 0) + 1); }); return m; };
    const ea = evs(A.ev), eb = evs(o.ev), ca = count(ea), cb = count(eb), used = new Map(), out = [];
    ea.concat(eb).forEach(e => { const k = +e[0] + '|' + e[1] + '|' + (e[2] ? 1 : 0), n = used.get(k) || 0; if (n < Math.max(ca.get(k) || 0, cb.get(k) || 0)) { used.set(k, n + 1); out.push([+e[0], e[1], e[2] ? 1 : 0]); } });
    out.sort((a, b) => a[0] - b[0]);
    const T = { lr: { v: 1, ev: [], st: {}, tests: [] } };
    out.forEach(([d, k, ok]) => LR.log(T, k, ok, d, k.startsWith('gi:') ? ['g:' + k.split(':')[1]] : []));
    // stats the events can't explain (seeded from older progress, or events trimmed long ago): keep the fuller side
    const sa = obj(A.st), sb = obj(o.st);
    new Set(Object.keys(sa).concat(Object.keys(sb))).forEach(k => {
      const best = [sa[k], sb[k]].filter(s => s && typeof s === 'object').sort((x, y) => num(y.n) - num(x.n))[0];
      if (best && num(best.n) > num((T.lr.st[k] || {}).n)) T.lr.st[k] = best;
    });
    const tests = [], seen = new Set();
    (Array.isArray(A.tests) ? A.tests : []).concat(Array.isArray(o.tests) ? o.tests : []).forEach(t => { if (!t || typeof t !== 'object') return; const k = t.day + '|' + t.kind; if (!seen.has(k)) { seen.add(k); tests.push(t); } });
    T.lr.tests = tests.sort((a, b) => num(a.day) - num(b.day));
    T.lr.migrated = A.migrated || o.migrated || today();
    P.lr = T.lr;
  }
  async function cloudInit() {
    try {
      if (!window.claude || !claude.use) return;
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      if (!db || !user) return;
      const id = await user.id(); if (!id) return;
      cloud.db = db; cloud.id = id;
      const snap = await db.doc('data/users/' + id + '/' + CLOUD_DOC).get();
      if (snap.exists) { mergeProgress(snap.data()); keep(); render(); }
      cloud.ok = true;
      cloudSave();
    } catch (e) { /* stays on this device only */ }
  }
  async function cloudSave() {
    if (!cloud.ok) return;
    try {
      const d = today(), out = JSON.parse(JSON.stringify(P));
      delete out.speak;
      for (const k in out.time) if (+k < d - 120) delete out.time[k];
      for (const id in out.cards) out.cards[id].ease = Math.round(out.cards[id].ease * 100) / 100;
      await cloud.db.doc('data/users/' + cloud.id + '/' + CLOUD_DOC).set(out);
    } catch (e) {}
  }

  /* ---------- Time tracking for the daily plan ---------- */
  let lastAct = Date.now();
  ['pointerdown', 'keydown'].forEach(ev => document.addEventListener(ev, () => { lastAct = Date.now(); }, true));
  // Pages that aren't practice (planning, settings, credits…) don't count as study time or mark the day
  const NOT_STUDY = new Set(['today', 'progress', 'credits', 'transfer', 'check', 'tutor']);
  setInterval(() => {
    if (Voice.speaking || Vid.playing() || Ear.on) lastAct = Date.now();   // listening to audio or a video counts, not only taps
    if (!state.started || document.hidden || Date.now() - lastAct > 90000 || NOT_STUDY.has(state.mode)) return;
    const d = today(); P.time[d] = P.time[d] || {};
    const tk = state.mode === 'reading' && state.read && state.read.free ? 'free' : state.mode;   // free reading counts as fluency practice
    P.time[d][tk] = (P.time[d][tk] || 0) + 5;
    if (!P.days.includes(d)) P.days.push(d);
    keep();
    if (Math.random() < 0.08) { clearTimeout(saveT); saveT = setTimeout(cloudSave, 1000); }
  }, 5000);
  function LOG() { const d = today(); P.log = P.log || {}; for (const k in P.log) if (+k < d - 30) delete P.log[k]; return (P.log[d] = P.log[d] || { rev: 0, newW: 0, hard: [], dOk: 0, dN: 0, let: [], sN: 0, sSum: 0 }); }
  // Plan slots group several modes
  const SLOT = { speaking: ['speaking', 'roleplay', 'practice', 'freechat'], grammar: ['grammar'], reading: ['reading', 'listening', 'video'], coach: ['coach', 'ear'], review: ['review', 'words', 'grammar', 'coach', 'ear'], test: ['test'] };
  const mins = (d, m) => Math.floor((SLOT[m] || [m]).reduce((a, x) => a + ((P.time[d] || {})[x] || 0), 0) / 60);

  /* ---------- Touch: every button answers at once, even when its work takes a moment ---------- */
  const Press = {
    el: null, at: 0,
    down(e) { const b = e.target.closest && e.target.closest('button'); if (!b || b.disabled) return; Press.el = b; Press.at = performance.now(); b.classList.add('pressed'); setTimeout(() => b.classList.remove('pressed'), 140); },
  };
  document.addEventListener('pointerdown', Press.down, { capture: true, passive: true });
  document.addEventListener('touchstart', () => {}, { passive: true });   // iPhones only show pressed buttons when the page listens for touch

  /* ---------- Speech out ---------- */
  /* ---------- Recorded clips (standalone build ships data/audio) ---------- */
  const Clips = {
    set: null, a: null,
    key(t) {   // two 32-bit FNV-1a hashes of the UTF-8 text; matches build/make_audio.py
      const b = new TextEncoder().encode(t); let h1 = 0x811c9dc5, h2 = 0x2b992ddf;
      for (const x of b) { h1 = Math.imul(h1 ^ x, 16777619) >>> 0; h2 = Math.imul(h2 ^ x, 16777619) >>> 0; }
      return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
    },
    voices: null, primary: null, second: null,
    done: false, p: null,
    init() { return this.p || (this.p = this.load().then(() => { this.done = true; })); },
    async load() {
      try {
        const r = await fetch('data/audio/index.json');
        if (r.ok) {
          const j = await r.json();
          if (Array.isArray(j)) this.set = new Set(j);
          else { this.voices = {}; for (const v in j.voices) this.voices[v] = Object.assign({}, j.voices[v], { set: new Set(j.voices[v].keys) }); this.primary = j.primary; this.second = j.second; this.set = this.voices[this.primary] ? this.voices[this.primary].set : null; }
        }
      } catch (e) {}
      Diag.log('recorded clips: ' + (this.set ? this.set.size : 'none') + (this.voices ? ' · voices: ' + Object.keys(this.voices).join(', ') : ''));
    },
    // Which voice folder to use: a named voice if it has the clip, else the primary
    pick(text, voice, ks) { const k = this.key(ks ? text.normalize('NFC') : text); if (voice && this.voices && this.voices[voice] && this.voices[voice].set.has(k)) return voice; if (this.voices) return this.voices[this.primary] && this.voices[this.primary].set.has(k) ? this.primary : null; return this.set && this.set.has(k) ? '' : null; },
    url(text, voice, ks) { const v = this.pick(text, voice, ks); return v === null ? null : 'data/audio/' + (v ? v + '/' : '') + this.key(ks ? text.normalize('NFC') : text) + '.mp3'; },
    extraVoices() { return this.voices ? Object.keys(this.voices) : []; },
    has(lines, voices, ks) { return lines.every((l, i) => this.pick(l, voices && voices[i], ks) !== null); },
    // Fetch the next few recordings ahead of time, so a tap plays at once
    seen: new Set(),
    warm(list, ks) {
      if (document.hidden || (navigator.connection && navigator.connection.saveData)) return;
      this.init().then(() => list.filter(Boolean).slice(0, 5).forEach(t => { const u = this.url(ks ? t : Voice.clean(t), null, ks); if (!u || this.seen.has(u)) return; this.seen.add(u); fetch(u, { priority: 'low' }).then(r => r.ok ? r.blob() : this.seen.delete(u)).catch(() => this.seen.delete(u)); }));
    },
    stop() { if (this.a) { const o = this.a; this.a = null; try { o.onended = o.onerror = null; o.pause(); o.removeAttribute('src'); o.load(); } catch (e) {} } },   // release the media player (browsers cap how many may exist)
    play(lines, onLine, rate, isCurrent, voices, ks) {
      return new Promise(res => {
        let i = 0;
        const next = () => {
          if (!isCurrent() || i >= lines.length) return res();
          this.stop(); const a = new Audio(this.url(lines[i], voices && voices[i], ks)); this.a = a;
          a.playbackRate = rate; onLine && onLine(i); if (lines[i + 1]) this.warm([lines[i + 1]], ks);
          a.onended = () => { i++; next(); };
          a.onerror = () => { Diag.log('clip error: ' + lines[i].slice(0, 30)); res('err'); };
          a.play().then(() => { Voice.started(); Diag.log('clip play: ' + lines[i].slice(0, 30)); }).catch(e => { Diag.log('clip blocked: ' + e.name); res('err'); });
        };
        next();
      });
    }
  };
  const Voice = {
    t: null, cb: null, seq: 0, ruVoice: null, mode: '', lastKey: '', lastAt: 0,
    async init() {
      this.findVoice();
      try { window.speechSynthesis && speechSynthesis.addEventListener('voiceschanged', () => this.findVoice()); } catch (e) {}
      try { if (window.claude && claude.use) { this.t = await claude.use('tts'); if (this.t) { this.t.onLine(({ id }) => this.cb && this.cb(+id)); } } } catch (e) { this.t = null; }
    },
    findVoice() {
      try {
        const vs = speechSynthesis.getVoices().filter(v => /^ru/i.test(v.lang));
        this.ruVoice = vs.find(v => v.localService) || vs[0] || null;   // an on-device voice answers instantly
      } catch (e) { this.ruVoice = null; }
    },
    rate() { return SET.slow ? 0.75 : (state.rate || 1); },
    useClaude() { return !!this.t && (SET.claudeVoice || !this.ruVoice); },
    stop() { this.seq++; this.busy(null); this.speaking = false; Clips.stop(); try { this.t && this.mode === 'claude' && this.t.stop(); } catch (e) {} try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {} this.mode = ''; },
    // Mark the element being spoken so a slow start is visible
    busy(el) { this.started(); if (this.el) this.el.classList.remove('speaking'); this.el = el || null; if (el) el.classList.add('speaking'); },
    // Nothing heard yet after a moment: the line or button blinks until the sound starts
    started() { clearTimeout(this.lt); if (this.le) this.le.classList.remove('loading'); this.le = null; },
    waitOn(el) { this.started(); this.lt = setTimeout(() => { this.le = el; el.classList.add('loading'); }, 180); },
    clean: s => C.stripStress(s).replace(/[A-Za-z→?]*[A-Za-z→][A-Za-z→?]*/g, ' ').replace(/\s+/g, ' ').trim(),
    // lines: array of strings. onLine(i) fires as each starts. el: element to mark. Resolves when finished.
    async say(lines, onLine, el, opts) {
      const raw = lines;
      lines = [].concat(lines).map(this.clean).filter(s => /[а-яё]/i.test(s));
      if (!lines.length) return;
      // Ignore a repeat of the same request within a moment (double taps, tap + auto-speak)
      const key = [].concat(raw).join('|'), now = performance.now();
      if (key === this.lastKey && now - this.lastAt < 700) return;
      this.lastKey = key; this.lastAt = now;
      const my = ++this.seq; this.cb = onLine || null; this.busy(el); this.speaking = true;
      { const w = el || (Press.at > now - 600 && Press.el); if (w && w.isConnected) this.waitOn(w); }
      const done = () => { if (my === this.seq) { this.busy(null); this.speaking = false; } };
      if (!Clips.done) { await Clips.init(); if (my !== this.seq) return; }   // the list of recorded clips loads on the first line spoken
      const marked = opts && opts.keepStress ? [].concat(raw) : null;
      if (!SET.claudeVoice && Clips.has(marked || lines, opts && opts.voices, !!marked)) {
        try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {} Clips.stop();
        this.mode = 'clip';
        const r = await Clips.play(marked || lines, onLine, this.rate(), () => my === this.seq, opts && opts.voices, !!marked);
        if (r !== 'err' || my !== this.seq) return done();
      }
      if (this.useClaude()) {
        try { window.speechSynthesis && speechSynthesis.cancel(); } catch (e) {}
        this.mode = 'claude';
        try {
          // A new speak() replaces the one playing, so there is no stop() first (that could cancel the new one)
          if (lines.length === 1) { onLine && onLine(0); await this.t.speak(lines[0], { language: 'ru', rate: this.rate() }); }
          else await this.t.speak(lines.map((text, i) => ({ text, id: String(i), language: 'ru', rate: this.rate() })));
          return done();
        } catch (e) {
          if (my !== this.seq) return;                                   // replaced by a newer line
          const c = e && e.code;
          if (c === 'viewer_stopped' || c === 'busy') return done();
          if (c === 'not_granted') this.t = null;
        }
      } else if (this.mode === 'claude') { try { this.t.stop(); } catch (e) {} }
      if (my !== this.seq) return;
      this.mode = 'device';
      await this.device(lines, onLine, my);
      done();
    },
    device(lines, onLine, my) {
      return new Promise(res => {
        if (!window.speechSynthesis) { setMsgOnce('No voice is available on this device.'); return res(); }
        if (!this.ruVoice) this.findVoice();
        if (STANDALONE && !this.ruVoice && speechSynthesis.getVoices().length) setMsgOnce('This phone has no Russian voice installed, so nothing can be read aloud. See [*] > Sound & microphone check.');
        try { speechSynthesis.resume(); } catch (e) {}
        const was = speechSynthesis.speaking || speechSynthesis.pending;
        try { speechSynthesis.cancel(); } catch (e) {}
        let i = 0;
        const next = () => {
          if (my !== this.seq || i >= lines.length) return res();
          const u = new SpeechSynthesisUtterance(lines[i]);
          u.lang = 'ru-RU'; try { if (this.ruVoice) u.voice = this.ruVoice; } catch (e) {} u.rate = this.rate();
          onLine && onLine(i);
          u.onstart = () => Voice.started() || Diag.log('tts start: ' + lines[i].slice(0, 30));
          u.onend = () => { Diag.log('tts end'); i++; next(); };
          u.onerror = e => { Diag.log('tts error: ' + (e && e.error)); if (e && e.error && e.error !== 'interrupted' && e.error !== 'canceled') { if (!Voice.warned) { Voice.warned = true; const f = $('fb'), cur = f.textContent; fb((cur ? cur + ' · ' : '') + 'The phone voice failed (' + e.error + '). See [*] > Sound & microphone check.', cur ? (f.classList.contains('good') ? 'good' : 'bad') : 'bad'); } } res(); };
          Diag.log('tts speak (voice: ' + (this.ruVoice ? this.ruVoice.name + ' / ' + this.ruVoice.lang : 'none, lang ru-RU') + ')');
          this.keep = u;                                                  // stops Chrome dropping the utterance early
          speechSynthesis.speak(u);
        };
        // Chrome on Android drops a line spoken straight after cancel(); wait a beat only when something was playing
        was ? setTimeout(next, 60) : next();
      });
    }
  };
  let msgShown = false;
  function setMsgOnce(t) { if (!msgShown) { msgShown = true; fb(t, 'bad'); } }

  /* ---------- Diagnostics ---------- */
  const Diag = {
    lines: [],
    log(t) { const d = new Date(); this.lines.push(d.toTimeString().slice(0, 8) + '.' + String(d.getMilliseconds()).padStart(3, '0') + '  ' + t); if (this.lines.length > 80) this.lines.shift(); const el = $('diagLog'); if (el) el.textContent = this.lines.join('\n'); }
  };
  function renderCheck() {
    showKeyboard(false); tools([]); ctx([]); counter(''); fb('');
    const st = $('stage'); st.innerHTML = '';
    if (!Clips.done) Clips.init().then(() => { if (state.mode === 'check') renderCheck(); });
    let vs = []; try { vs = speechSynthesis.getVoices(); } catch (e) {}
    const ru = vs.filter(v => /^ru/i.test(v.lang));
    const info = [
      ['Running as', STANDALONE ? (matchMedia('(display-mode: standalone)').matches ? 'installed app' : 'website') : 'inside Claude'],
      ['Phone voices', vs.length ? vs.length + ' in total' : 'none reported yet'],
      ['Russian voices', ru.length ? ru.map(v => v.name + ' (' + v.lang + (v.localService ? ', on device' : ', online') + ')').join('; ') : 'NONE'],
      ['Recorded clips', Clips.set ? Clips.set.size + ' (used first)' : 'none'],
      ['Voice used', Voice.useClaude() ? 'Claude voice' : (Voice.ruVoice ? Voice.ruVoice.name : 'none')],
      ['Speech recognition', Ear.dict ? 'Claude dictation' : window.RUSpeech ? 'in the app (downloads once, about 120 MB)' : (Ear.SR ? 'browser' : 'not available')],
      ['Browser', navigator.userAgent.replace(/^Mozilla\/5\.0 /, '')]
    ];
    const box = document.createElement('div'); box.className = 'notes';
    box.innerHTML = '<h2>Sound & microphone check</h2><table class="t">' + info.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('') + '</table>' +
      '<ul>' +
      (STANDALONE && !ru.length ? '<li><b>No Russian voice.</b> Phone Settings → General management → Text-to-speech → Preferred engine: <b>Speech Services by Google</b> → ⚙ → Install voice data → <b>Russian</b>. Then close and reopen this app.</li>' : '') +
      '<li>Silent? Turn up the <b>media</b> volume (press a volume key, then the ⋯ or ▾ on the volume bar). Silent mode does not mute media, but media volume at zero does.</li>' +
      '<li>“Nothing heard”? Phone Settings → Apps → <b>Chrome</b> (or your browser) → Permissions → allow <b>Microphone</b>, then allow it for this site too.</li>' +
      '</ul><div class="row" id="chkBtns"></div><div class="meta">Event log (screenshot this if something fails):</div><pre id="diagLog" style="font-size:12px;white-space:pre-wrap;border:1px solid var(--ink);padding:6px;min-height:120px;text-align:left"></pre>';
    st.appendChild(box);
    const b = $('chkBtns');
    b.appendChild(btn(ICON.spk + ' Test Russian voice', 'Say a Russian phrase', () => { Diag.log('— test voice'); Voice.lastKey = ''; Voice.say('Привет! Как дела?'); }));
    b.appendChild(btn(ICON.spk + ' Test English voice', 'Checks that any sound comes out', () => { Diag.log('— test English voice'); try { speechSynthesis.cancel(); speechSynthesis.resume(); const u = new SpeechSynthesisUtterance('Testing, one, two, three.'); u.lang = 'en-AU'; u.onstart = () => Diag.log('tts start (English)'); u.onend = () => Diag.log('tts end (English)'); u.onerror = e => Diag.log('tts error (English): ' + e.error); speechSynthesis.speak(u); } catch (e) { Diag.log('tts exception: ' + e.message); } }));
    if (SET.mute) b.insertAdjacentHTML('beforeend', '<div class="meta">Mute mode is on, so the microphone is off. Turn it off in [*] to test it.</div>');
    if (Ear.available()) { const m = btn(ICON.mic + ' Test microphone', 'Say “привет” (pree-VYET, hi)', () => { Diag.log('— test mic'); Ear.start({ state: () => fb('Listening… say “привет” (pree-VYET, “hi”). Any word will do for this test.'), partial: t => fb('… ' + t), final: a => fb('Microphone works. Heard: ' + a.join(' / '), 'good'), end: e => { if (e) fb(earMsg(e), 'bad'); } }); }); m.className = 'micb'; b.appendChild(m); }
    Diag.log('voices: ' + vs.length + ', Russian: ' + ru.length);
    actions([{ label: 'Back', on: () => setMode('today') }]);
  }

  /* ---------- Floating pronunciation bar ---------- */
  // Russian form → stressed form, and → gloss, for showing what was heard
  let HEARD_DICT = null;
  function heardDict() {
    if (HEARD_DICT || !DATA.vocab) return HEARD_DICT || {};
    HEARD_DICT = {};
    const add = (ru, en) => { C.stripStress(ru).toLowerCase().split(/\s+/).length === 1 && (HEARD_DICT[C.norm(ru)] = HEARD_DICT[C.norm(ru)] || { ru, en }); };
    DATA.vocab.words.forEach(w => add(w.ru, w.en));
    (DATA.units ? DATA.units.units : []).forEach(u => u.words.forEach(w => add(w.ru, w.en)));
    return HEARD_DICT;
  }
  const SayBar = {
    ru: null, en: null, closed: false,
    set(ru, en) {
      if (!ru || !Ear.available()) return this.hide();
      if (this.ru !== ru) { this.ru = ru; this.en = en; $('sbHeard').innerHTML = '<span class="meta">Tap the microphone and say it.</span>'; }
      if (this.closed) return;
      $('sbTarget').innerHTML = ''; $('sbTarget').appendChild(line(ru, en, { speak: false }));
      $('sayBar').classList.remove('hide'); document.body.classList.add('sb-on');
    },
    hide() { $('sayBar').classList.add('hide'); document.body.classList.remove('sb-on'); this.ru = null; },
    // Show heard text in three layers, coloured against the target
    heard(text, final, score) {
      const d = heardDict(), ws = text.trim().split(/\s+/).filter(Boolean);
      const tgt = new Set(C.words(this.ru || ''));
      const parts = ws.map(w => { const k = C.norm(w), hit = d[k]; return { w, ok: tgt.has(k), ru: hit ? hit.ru : w, en: hit ? hit.en.split(/[;,]/)[0] : '?' }; });
      const cy = parts.map(p => `<span class="${final ? (p.ok ? 'w-ok' : 'w-bad') : ''}">${esc(p.w)}</span>`).join(' ');
      const ph = PH ? parts.map(p => esc(phon(p.ru))).join(' ') : '';
      const en = parts.map(p => esc(p.en)).join(' · ');
      $('sbHeard').innerHTML = `<div class="line peek"><div class="cy" lang="ru">${cy || '…'}${score != null ? `<span class="score">${score}%</span>` : ''}</div>${ph ? `<div class="ph">${ph}</div>` : ''}${en ? `<div class="en">${en}</div>` : ''}</div>`;
    },
    listen() {
      if (!this.ru) return;
      let res = null;
      Ear.start({ expected: this.ru, meter: 'sbMeter',
        state: () => { $('sbMic').classList.add('on'); this.heard('', false); $('sbHeard').innerHTML = '<span class="meta">Listening… say it now.</span>'; },
        partial: t => this.heard(t, false),
        final: alts => { res = scoreSpeech(this.ru, alts); },
        end: err => {
          $('sbMic').classList.remove('on');
          if (err === 'switch') { $('sbHeard').textContent = 'Tap the microphone again.'; return; }
          if (res) this.heard(res.heard, true, res.score);
          else $('sbHeard').innerHTML = `<span class="w-bad">${esc(earMsg(err || 'no-speech'))}</span>`;
        }
      });
    }
  };
  $('sbListen').addEventListener('click', () => SayBar.ru && Voice.say(SayBar.ru));
  $('sbMic').addEventListener('click', () => SayBar.listen());
  // the page always scrolls clear of the bar, however many lines it holds
  if (window.ResizeObserver) new ResizeObserver(() => { const h = $('sayBar').offsetHeight; if (h) document.documentElement.style.setProperty('--sbh', h + 'px'); }).observe($('sayBar'));
  if (window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--dockh', $('dock').offsetHeight + 'px')).observe($('dock'));
  $('sbClose').addEventListener('click', () => { SayBar.closed = true; $('sayBar').classList.add('hide'); document.body.classList.remove('sb-on'); fb('Pronunciation bar hidden. Turn it back on in [*] (Floating pronunciation bar).'); SET.sayBar = false; store.set('settings', SET); buildSettings(); });

  /* ---------- Dictionary card (tap a word) ---------- */
  // Offline dictionary, loaded in small per-letter pieces as needed (data/dict/c-<letter>.json, f-<letter>.json)
  const Dict = {
    lem: {}, forms: {}, got: {},
    shard(kind, k) {
      const b = /^[а-яё]/.test(k) ? k[0] : '_', id = kind + '-' + b;
      if (!this.got[id]) this.got[id] = loadJSON('data/dict/' + id + '.json').then(d => { if (!d) { delete this.got[id]; this.failed = true; return; } Object.assign(kind === 'c' ? this.lem : this.forms, d); });   // a failed download is tried again next time
      return this.got[id];
    },
    key: w => C.stripStress(w).toLowerCase().replace(/[^а-яё-]/g, ''),
    async entry(lk) { await this.shard('c', lk); return this.lem[lk]; },
    // returns list of entries {lk, e, via}
    async find(word) {
      this.failed = false;
      const k = this.key(word), k2 = k.replace(/ё/g, 'е'), out = [], seen = new Set();
      await Promise.all([this.shard('f', k), this.shard('c', k)]);
      const cands = [[k], [k2]];
      [].concat(this.forms[k] || this.forms[k2] || []).forEach(lk => cands.push([lk, k]));
      for (const [lk, via] of cands) { if (seen.has(lk)) continue; const e = await this.entry(lk); if (e) { seen.add(lk); out.push({ lk, e, via }); } }
      if (!out.length) { const h = heardDict()[C.norm(word)]; if (h) out.push({ lk: k, e: { ru: h.ru, en: h.en }, via: null }); }
      return out;
    }
  };
  const REG = { slang: 'Slang', colloquial: 'Casual / spoken', bookish: 'Bookish / formal', archaic: 'Old-fashioned' };
  const POS = { noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', pron: 'pronoun', prep: 'preposition', conj: 'conjunction', num: 'number', particle: 'particle', phrase: 'phrase', interj: 'interjection', name: 'name' };
  function vocabEntry(ru) { const k = C.norm(ru); return DATA.vocab ? DATA.vocab.words.find(w => C.norm(w.ru) === k) : null; }
  async function openWord(word, history) {
    history = history || [];
    const pop = $('wordPop'), body = $('wpBody');
    pop.classList.remove('hide'); document.body.classList.add('wp-on');
    body.innerHTML = `<div class="meta">Looking up “${esc(word)}”…</div>`;
    const hits = await Dict.find(word);
    body.innerHTML = '';
    const gv = SET.guess && !history.length && hits.length && DATA.vocab ? vocabEntry(hits[0].e.ru) : null;
    if (gv && !openWord.shown) {   // guess first: pick the meaning from three, then the full card
      const opts = shuffle([gv.en].concat(distractors(gv, 2)));
      body.innerHTML = `<div class="wpHead"><span class="wpWord" lang="ru">${esc(show(gv.ru))}</span></div><div class="meta">Guess first: which meaning?</div>`;
      const row = document.createElement('div'); row.className = 'row opts';
      opts.forEach(o => row.appendChild(btn(esc(o), 'Your guess', () => { const ok = o === gv.en; LR.log(P, 'w:' + gv.id, ok, today()); fb(ok ? 'Right.' : 'It means: ' + gv.en, ok ? 'good' : 'bad'); openWord.shown = true; openWord(word, history).then(() => { openWord.shown = false; }); })));
      body.appendChild(row); return;
    }
    if (history.length) body.appendChild(btn(ICON.prev + ' ' + esc(history[history.length - 1]), 'Back', () => openWord(history[history.length - 1], history.slice(0, -1))));
    if (!hits.length) {
      body.insertAdjacentHTML('beforeend', `<div class="wpHead"><span class="wpWord" lang="ru">${esc(word)}</span></div><div class="meta">${Dict.failed ? 'This part of the dictionary has not been saved on this phone yet. Connect to the internet and tap the word again.' : 'Not in the dictionary yet (it may be a name or a rare form).'}</div>`);
      const b = btn(ICON.spk + ' Hear it', 'Hear it', () => Voice.say(word)); body.appendChild(b); return;
    }
    hits.slice(0, 3).forEach(({ lk, e, via }, idx) => {
      const sec = document.createElement('div'); sec.className = 'wpEntry';
      const tags = [POS[e.pos] || e.pos, e.g ? ({ m: 'masculine', f: 'feminine', n: 'neuter', pl: 'plural only' }[e.g] || e.g) : '', e.aspect ? (e.aspect === 'pf' ? 'perfective' : 'imperfective') : ''].filter(Boolean).join(' · ');
      sec.innerHTML = `<div class="wpHead"><span class="wpWord" lang="ru">${esc(show(e.ru))}</span><button class="wpSpk" title="Hear it">${ICON.spk}</button>${e.reg && REG[e.reg] ? `<span class="tag tag-${esc(e.reg)}">${REG[e.reg]}</span>` : ''}</div>
        <div class="ph">${esc(phon(e.ru))}</div>
        ${via && via !== lk ? `<div class="meta">You tapped <b lang="ru">${esc(via)}</b>, a form of this word.</div>` : ''}
        ${tags ? `<div class="meta">${esc(tags)}</div>` : ''}
        ${e.doubt ? `<div class="wpNote"><b>Meaning not confirmed.</b> This entry was made automatically and may be wrong${e.en && e.en !== '?' ? '. Computer guess: ' + esc(e.en) : ''}.</div>` : `<div class="wpEn">${esc(e.en || '')}</div>${/mt|name/.test(e.how || '') ? '<div class="meta">Automatic translation, not checked.</div>' : ''}
        ${e.note ? `<div class="wpNote">${esc(e.note)}</div>` : ''}`}
        ${e.pair ? `<div class="meta">Aspect partner: <a href="#" class="wlink" data-w="${esc(e.pair)}" lang="ru">${esc(show(e.pair))}</a></div>` : ''}
        ${e.forms ? `<div class="wpForms" lang="ru">${esc(show(e.forms))}</div>` : ''}`;
      sec.querySelector('.wpSpk').addEventListener('click', ev => { ev.stopPropagation(); Voice.lastKey = ''; Voice.say(e.ru, null, ev.currentTarget); });
      if (e.ex && e.ex.length) { const h = document.createElement('div'); h.className = 'wpLab'; h.textContent = 'In use'; sec.appendChild(h); e.ex.slice(0, 3).forEach(x => sec.appendChild(line(x.ru, e.doubt ? '' : x.en))); }
      const chips = (lab, arr) => { if (!arr || !arr.length) return; const h = document.createElement('div'); h.className = 'wpLab'; h.textContent = lab; sec.appendChild(h); const c = document.createElement('div'); c.className = 'chips'; c.innerHTML = arr.slice(0, 10).map(w => `<a href="#" class="wlink chip" data-w="${esc(w)}" lang="ru">${esc(show(w))}</a>`).join(''); sec.appendChild(c); };
      chips('Similar words', e.syn); chips('Opposites', e.ant);
      const v = vocabEntry(e.ru);
      if (v) {
        const c = P.cards[v.id];
        const row = document.createElement('div'); row.className = 'row'; row.style.justifyContent = 'flex-start';
        row.innerHTML = `<span class="meta">${esc(v.level)} word · ${c ? (c.ivl >= 21 ? 'known' : 'learning, next review ' + (c.due <= today() ? 'today' : 'in ' + (c.due - today()) + ' d')) : 'not in your reviews yet'}</span>`;
        // the action sits in the header line beside the speaker; the status stays at the foot
        if (!c && idx === 0 && ['reading', 'listening', 'video'].includes(state.mode) && !history.length) { P.cards[v.id] = Object.assign(C.newCard(), { due: today() }); save(); row.querySelector('.meta').textContent = v.level + ' word · added to your words'; }
        else if (!c) sec.querySelector('.wpHead').appendChild(btn('+ Add to my words', 'Start reviewing this word', () => { P.cards[v.id] = Object.assign(C.newCard(), { due: today() }); save(); fb('Added to your words: ' + C.stripStress(v.ru), 'good'); openWord(word, history); }));
        sec.appendChild(row);
      }
      body.appendChild(sec);
      if (idx === 0 && SET.auto) { Voice.lastKey = ''; Voice.say(e.ru); }
    });
    body.querySelectorAll('.wlink').forEach(a => a.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); openWord(a.dataset.w, history.concat([word])); }));
  }
  function closeWord() { $('wordPop').classList.add('hide'); document.body.classList.remove('wp-on'); if (Vid.wasPlaying && state.mode === 'video' && Vid.player) { Vid.wasPlaying = false; try { Vid.player.playVideo(); } catch (e) {} } }
  // Wrap each Russian word in a tappable span
  function wordSpans(text) {
    return esc(text).replace(/[А-Яа-яЁё́]+(?:-[А-Яа-яЁё́]+)*/g, m => `<span class="tw">${m}</span>`);
  }
  document.addEventListener('click', e => {
    const w = e.target.closest && e.target.closest('.tw');
    if (!w || !SET.tapWords) return;
    e.stopPropagation(); e.preventDefault();
    if (state.mode === 'video') Vid.pauseForWord();
    openWord(w.textContent);
  }, true);

  /* ---------- Credits & references ---------- */
  /* ---------- Move progress between devices: a transfer code, or a readable text file holding it ---------- */
  const XF = {
    b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
    unb64(t) { const s = atob(t); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; },
    async pipe(u8, T) { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new T('gzip'))).arrayBuffer()); },
    async encode() {
      const raw = new TextEncoder().encode(JSON.stringify({ app: 'ru', v: 1, profile: PROFILE, at: Date.now(), progress: P, settings: SET }));
      if (window.CompressionStream) { try { return 'RU1:' + this.b64(await this.pipe(raw, CompressionStream)); } catch (e) {} }
      return 'RU0:' + this.b64(raw);
    },
    async decode(text) {
      text = String(text || '');
      const m = text.match(/BEGIN PROGRESS CODE-+\s*([\s\S]*?)\s*-+END PROGRESS CODE/); if (m) text = m[1];
      text = text.replace(/\s+/g, '');
      const h = text.slice(0, 4), body = text.slice(4);
      if (h !== 'RU1:' && h !== 'RU0:') throw new Error('That doesn’t look like a Russian Practice progress code.');
      const bad = () => new Error('That code is incomplete or damaged. Copy the whole code again, from RU1: to the very end.');
      let u8; try { u8 = this.unb64(body); } catch (e) { throw bad(); }
      if (h === 'RU1:') { if (!window.DecompressionStream) throw new Error('This browser can’t open compressed codes. Try Chrome.'); try { u8 = await this.pipe(u8, DecompressionStream); } catch (e) { throw bad(); } }
      let j; try { j = JSON.parse(new TextDecoder().decode(u8)); } catch (e) { throw bad(); }
      if (!j || j.app !== 'ru' || !j.progress) throw new Error('That code is for a different app.');
      return j;
    },
    summary(p) {
      const cards = Object.values(obj(p.cards)).filter(c => c && typeof c === 'object'), known = cards.filter(c => c.ivl >= 21).length;
      const secs = Object.values(obj(p.time)).reduce((a, d) => a + Object.values(obj(d)).reduce((x, y) => x + num(y), 0), 0);
      const total = DATA.vocab ? DATA.vocab.words.length : 0, units = DATA.units ? DATA.units.units.length : 0;
      return [
        `Words: ${cards.length - known} learning, ${known} known${total ? ' (of ' + total.toLocaleString('en-AU') + ')' : ''}`,
        `Grammar units passed: ${Object.values(obj(p.units)).filter(u => u && u.passed).length}${units ? ' of ' + units : ''}`,
        `Alphabet letters practised: ${Object.keys(obj(p.alpha)).length}`,
        `Days practised: ${Array.isArray(p.days) ? p.days.length : 0}`,
        `Time practised: ${Math.floor(secs / 3600)} h ${Math.floor(secs % 3600 / 60)} min`
      ];
    }
  };
  async function renderTransfer() {
    showKeyboard(false); tools([]); ctx([]); counter(''); fb(''); SayBar.hide();
    const st = $('stage'); st.innerHTML = '';
    const box = document.createElement('div'); box.className = 'notes xfer'; st.appendChild(box);
    const code = await XF.encode();
    const when = new Date(), stamp = when.toISOString().slice(0, 10);
    box.innerHTML = `<h2>Move ${esc(PROFILE)}’s progress</h2>
      <p class="meta">Progress is saved on each device separately. To carry it over, copy the code (or save it as a file) here, then paste or open it on the other device. Loading adds to what is already there; nothing is lost.</p>
      <h3>This device</h3><ul>${XF.summary(P).map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      <div class="row" id="xfOut" style="justify-content:flex-start"></div>
      <textarea id="xfCode" readonly rows="3" spellcheck="false" aria-label="Your progress code"></textarea>
      <h3>Load progress from another device</h3>
      <textarea id="xfIn" rows="3" spellcheck="false" placeholder="Paste a progress code here"></textarea>
      <div class="row" id="xfInRow" style="justify-content:flex-start"></div>
      <input type="file" id="xfFile" accept=".txt,text/plain" class="hide">
      <div class="note" id="xfMsg"></div>`;
    $('xfCode').value = code;
    const msg = (t, ok) => { const m = $('xfMsg'); m.textContent = t; m.className = 'note ' + (ok ? 'good' : 'err'); };
    $('xfOut').append(
      btn('Copy code', 'Copy the code to paste on another device', async () => {
        try { await navigator.clipboard.writeText(code); P.backupAt = Date.now(); save(); msg('Copied. Paste it on the other device: [*] > Move progress.', true); }
        catch (e) { const t = $('xfCode'); t.focus(); t.select(); try { document.execCommand('copy'); msg('Copied.', true); } catch (x) { msg('Select the code in the box and copy it by hand.'); } }
      }),
      btn('Save as text file', 'Download a readable file holding the code', async () => {
        const txt = [`Russian Practice — progress for ${PROFILE}`, `Saved ${when.toLocaleString('en-AU')}`, '', ...XF.summary(P), '',
          'To load it: open the app on the other device, choose this profile, then [*] > Move progress to another device → Open a saved file (or paste the code below).', '',
          '-----BEGIN PROGRESS CODE-----', ...(code.match(/.{1,76}/g) || []), '-----END PROGRESS CODE-----', ''].join('\n');
        const name = `Russian progress ${PROFILE} ${stamp}.txt`;
        if (!STANDALONE) {                                          // inside Claude the page saves through the downloads capability
          try { const dl = window.claude && claude.use ? await claude.use('downloads') : null;
            if (dl) { await dl.save({ filename: name, data: new Blob([txt], { type: 'text/plain' }) }); msg('Saved.', true); return; } } catch (e) { msg('Not saved. You can copy the code instead.'); return; }
        }
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' }));
        a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000); P.backupAt = Date.now(); save(); msg('Saved to your downloads.', true);
      }));
    const load = async text => {
      try {
        const j = await XF.decode(text), before = Object.keys(P.cards).length;
        mergeProgress(j.progress);
        for (const k in obj(j.progress)) if (!(k in P) && j.progress[k] != null) P[k] = j.progress[k];       // anything the merge doesn't cover (plans, notes…)
        save(); try { cloudSave(); } catch (e) {}
        msg(`Loaded ${j.profile}’s progress from ${new Date(j.at).toLocaleDateString('en-AU')}: ${Object.keys(P.cards).length - before} new words added, the rest combined.`, true);
        setTimeout(() => { state.mode = 'today'; render(); }, 2500);
      } catch (e) { msg(e && e.message && !/JSON|atob|decod/i.test(e.message) ? e.message : 'That code is incomplete or damaged. Copy it again.'); }
    };
    $('xfInRow').append(btn('Load code', 'Add the pasted progress to this profile', () => load($('xfIn').value)),
      btn('Open a saved file', 'Load a progress .txt file', () => $('xfFile').click()));
    $('xfFile').addEventListener('change', async ev => { const f = ev.target.files[0]; if (f) load(await f.text()); ev.target.value = ''; });
    box.querySelectorAll('textarea').forEach(t => t.addEventListener('keydown', e => e.stopPropagation()));
  }
  async function renderCredits() {
    showKeyboard(false); tools([]); ctx([]); counter(''); fb(''); SayBar.hide();
    const st = $('stage'); st.innerHTML = '<div class="notes"><h2>Credits</h2><div class="meta">Loading…</div></div>';
    const [c] = await Promise.all([loadJSON('data/credits.json'), need('reading', 'listening')]);
    if (state.mode !== 'credits') return;
    const l = DATA.listening, r = DATA.reading;
    const rows = ((c && c.sections) || []).slice();
    // The literary texts in the app, one line each (public domain; the rest were written for the app)
    const lit = [...new Set([].concat(l ? l.items : [], r ? r.items : []).map(x => x.source).filter(x => x && !/^Original/i.test(x)))].sort((a, b) => a.localeCompare(b, 'ru'));
    if (lit.length) { const i = rows.findIndex(x => x.title === 'Texts'); rows.splice(i < 0 ? rows.length : i + 1, 0, { title: 'Literary texts used', items: lit, plain: true }); }
    st.innerHTML = '';
    const box = document.createElement('div'); box.className = 'notes credits';
    box.innerHTML = '<h2>Credits</h2>' + rows.map(sec =>
      `<h3>${esc(sec.title)}</h3><ul${sec.plain ? ' class="plain" lang="ru"' : ''}>` + sec.items.map(it => {
        const t = typeof it === 'string' ? { text: it } : it;
        return `<li>${esc(t.text)}${t.url && /^https:\/\//.test(t.url) ? ` <a href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.url.replace(/^https:\/\/(www\.)?/, ''))}</a>` : ''}${t.license ? ` <span class="meta">${esc(t.license)}</span>` : ''}${t.note ? `<div class="meta">${esc(t.note)}</div>` : ''}</li>`;
      }).join('') + '</ul>').join('');
    st.appendChild(box);
    actions([{ label: 'Back', on: () => setMode('today') }]);
  }

  /* ---------- Speech in (voice recognition) ---------- */
  /* ---------- Sound bars while the microphone is open: a small text-art spectrum, so you can see that you are being heard ---------- */
  const Meter = {
    N: 18, H: 5, host: null, iv: null, an: null, peak: [],
    rows(v) { const o = []; for (let y = this.H; y > 0; y--) o.push(v.map(x => x >= y ? '#' : ' ').join(' ')); o.push(v.map(x => x > 0 ? '#' : '_').join(' ')); return o.join('\n'); },
    open(id) { this.close(); this.host = $(id || 'meter'); if (!this.host) return; this.heard = false; this.t0 = Date.now(); this.peak = Array(this.N).fill(0); this.host.innerHTML = '<pre aria-hidden="true"></pre><div class="mtxt" role="status"></div>'; this.host.classList.add('on'); this.draw(Array(this.N).fill(0), 'opening the microphone…'); },
    draw(v, t) { if (!this.host) return; this.host.firstChild.textContent = this.rows(v); if (t != null && this.host.lastChild.textContent !== t) this.host.lastChild.textContent = t; },
    // an: an AnalyserNode on the microphone. Columns are pitch bands, low on the left; their height follows the loudness above the room's own noise
    listen(an) {
      if (!this.host) return; this.an = an; an.smoothingTimeConstant = 0.5; this.t0 = Date.now();
      const f = new Float32Array(an.frequencyBinCount), hz = an.context.sampleRate / an.fftSize, lo = 110, hi = 5000, N = this.N;
      const edge = i => Math.max(1, Math.round(lo * Math.pow(hi / lo, i / N) / hz)), floor = Array(N).fill(null);
      const tick = () => {
        an.getFloatFrequencyData(f);
        const v = []; for (let i = 0; i < N; i++) {
          const a = edge(i), b = Math.max(a + 1, edge(i + 1)); let m = -120; for (let k = a; k < b && k < f.length; k++) if (f[k] > m) m = f[k];
          floor[i] = floor[i] == null ? Math.min(m, -70) : m < floor[i] ? m : floor[i] + 0.05;
          const h = Math.max(0, Math.min(this.H, Math.round((m - Math.max(floor[i] + 10, -85)) / 9)));
          this.peak[i] = Math.max(h, this.peak[i] - 1); v.push(this.peak[i]);
        }
        this.draw(v);
      };
      clearInterval(this.iv); this.iv = setInterval(tick, 80); tick(); this.draw(this.peak, 'not hearing you yet');
    },
    // From the recorder, ten times a second: is this loud enough to count as speech?
    level(loud, spoke) {
      if (!this.host || !this.an) return; if (loud) this.last = Date.now(); if (spoke >= 200) this.heard = true;
      const t = Date.now(); this.host.lastChild.textContent = loud || (this.heard && t - this.last < 500) ? 'hearing you' : this.heard ? 'pause: checking starts soon' : t - this.t0 > 2500 ? 'can’t hear you: speak up or hold the phone closer' : 'not hearing you yet';
      this.host.classList.toggle('hot', !!loud);
    },
    wait(t) { clearInterval(this.iv); this.iv = null; this.an = null; if (!this.host) return; this.host.classList.remove('hot'); this.draw(Array(this.N).fill(0), t); },
    close() { clearInterval(this.iv); this.iv = null; this.an = null; if (this.host) { this.host.classList.remove('on', 'hot'); this.host.innerHTML = ''; } this.host = null; }
  };
  const Ear = {
    dict: null, rec: null, on: false, useDict: false,
    SR: window.SpeechRecognition || window.webkitSpeechRecognition || null,
    async init() { try { if (window.claude && claude.use) this.dict = await claude.use('dictation'); } catch (e) {} },
    blocked: false,
    available() { return !SET.mute && !this.blocked && !!(this.SR || this.dict || this.whisperOk()); },
    whisperOk() { return !!(window.RUSpeech && RUSpeech.supported()); },
    useWhisper() { return !SET.mute && this.whisperOk() && !(SET.webSpeech && (this.SR || this.dict)); },
    // Offline: record, then Whisper on this device (downloads once)
    async whisper(cb) {
      const g = this.gen, off = () => { if (g === this.gen) this.on = false; };
      this.on = true; this.lastSamples = null; cb.state(true); Meter.open(cb.meter);
      try {
        if (!RUSpeech.ready()) RUSpeech.load((f, label) => fb(`${label} ${asciiBar(f)}`)).catch(() => {});
        const say = t => { if (g === this.gen) fb(t); };
        if (RUSpeech.ready()) say('Tap the microphone again to stop early.');
        const guess = { expected: cb.expected, rivals: cb.rivals || rivalsFor(cb.expected), mode: cb.mode };
        const samples = await RUSpeech.record(0, { expected: cb.expected, guess, meter: an => g === this.gen && Meter.listen(an), level: (x, loud, spoke) => g === this.gen && Meter.level(loud, spoke) });
        if (!samples || g !== this.gen) { off(); return; }   // cancelled
        this.lastSamples = samples; Meter.wait(RUSpeech.ready() ? (Meter.heard ? 'got it: checking what you said…' : 'very quiet: checking anyway…') : 'got it: getting speech recognition ready…');
        say(RUSpeech.ready() ? 'Listening back…' : 'Got it. Waiting for the speech model to finish downloading…');
        const r = await RUSpeech.recognize(samples, guess);
        off(); if (g === this.gen) Meter.close();
        if (r.nospeech || !r.text) return cb.end('no-speech');   // silence or noise: nothing is scored
        if (!/[а-яё0-9]/i.test(r.text)) return cb.end('unclear');   // Whisper guessed English: not a fair try, so not scored
        cb.final([r.text]); cb.end(null);
      } catch (e) { off(); if (g === this.gen) Meter.close(); Diag.log('whisper error: ' + (e && e.message)); if (e && e.name === 'NotAllowedError') this.blocked = true; cb.end(e && e.name === 'NotAllowedError' ? 'not-allowed' : 'unavailable'); }
    },
    gen: 0,
    cancel() { Meter.close(); if (!this.on) return; this.gen++; try { window.RUSpeech && RUSpeech.cancel(); } catch (e) {} this.stop(); this.on = false; },
    // Must be called straight from a click. cb.partial(text), cb.final(alternatives[]), cb.end(err)
    start(cb) {
      if (this.on) return this.stop();
      Voice.stop();
      const g = ++this.gen, real = cb; cb = {}; ['state', 'partial', 'final', 'end'].forEach(k => { cb[k] = (...a) => { if (g === this.gen && real[k]) return real[k](...a); }; }); ['expected', 'rivals', 'mode', 'meter'].forEach(k => { cb[k] = real[k]; });   // a cancelled recording reports nothing
      if (this.useWhisper()) return this.whisper(cb);
      if (this.dict) this.useDict = true;   // the page's frame blocks the browser's own microphone API, so prefer Claude dictation
      if (this.SR && !this.useDict) {
        try {
          const r = new this.SR(); this.rec = r;
          r.lang = 'ru-RU'; r.interimResults = true; r.maxAlternatives = 4; r.continuous = false;
          let finals = null, failed = false, lastAlts = null;
          r.onresult = e => {
            const res = e.results[e.results.length - 1];
            const alts = Array.from(res).map(a => a.transcript).filter(Boolean);
            if (!alts.length) return;
            lastAlts = alts;
            if (res.isFinal) finals = alts; else cb.partial(alts[0]);
            Diag.log('rec result' + (res.isFinal ? ' (final)' : '') + ': ' + alts[0]);
          };
          ['start', 'audiostart', 'soundstart', 'speechstart', 'speechend', 'audioend', 'nomatch'].forEach(ev => r.addEventListener(ev, () => Diag.log('rec ' + ev)));
          r.onerror = e => {
            Diag.log('rec error: ' + e.error + (e.message ? ' — ' + e.message : ''));
            if (e.error === 'no-speech' && lastAlts) return;
            if ((e.error === 'not-allowed' || e.error === 'service-not-allowed') && this.dict) { this.useDict = true; this.on = false; cb.end('switch'); return; }
            if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || e.error === 'audio-capture') this.blocked = true;
            failed = true; this.on = false; cb.end(e.error);
          };
          r.onend = () => { Diag.log('rec end'); this.on = false; if (failed) return; finals = finals || lastAlts; if (finals) cb.final(finals); cb.end(finals ? null : 'no-speech'); };
          r.start(); this.on = true; cb.state(true); Diag.log('rec start requested (ru-RU)');
          return;
        } catch (e) { if (!this.dict) { cb.end('unavailable'); return; } this.useDict = true; }
      }
      if (this.dict) {
        const d = this.dict; let text = '';
        this.on = true; cb.state(true);
        d.onPartial(({ text: t }) => cb.partial((text + ' ' + t).trim()));
        d.onFinal(({ text: t }) => { text = (text + ' ' + t).trim(); });
        d.onState(({ state: s }) => { if (s === 'idle' && this.on) { this.on = false; if (text) cb.final([text]); cb.end(text ? null : 'no-speech'); } });
        d.start().catch(err => { this.on = false; const c = err && err.code || 'unavailable'; if (c !== 'dismissed') this.blocked = true; cb.end(c); });
      }
    },
    stop() { try { window.RUSpeech && RUSpeech.stop(); } catch (e) {} try { this.rec && this.rec.stop(); } catch (e) {} try { this.useDict && this.dict && this.dict.stop(); } catch (e) {} }
  };

  /* ---------- Record and compare (standalone only) ---------- */
  const Rec = {
    mr: null, url: null, on: false, timer: null,
    available() { return STANDALONE && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); },
    clear() { if (this.url) { try { URL.revokeObjectURL(this.url); } catch (e) {} } this.url = null; },
    async toggle(done) {
      if (this.on) { try { this.mr.stop(); } catch (e) {} return; }
      Voice.stop(); Ear.stop();
      let stream;
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
      catch (e) { fb('Microphone permission was refused. Allow it in the browser’s site settings.', 'bad'); return; }
      const chunks = [], mr = new MediaRecorder(stream); this.mr = mr; let ac = null;
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); const an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(stream).connect(an); Meter.open(); Meter.listen(an); Meter.host.lastChild.textContent = 'recording'; } catch (e) {}
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = () => {
        clearTimeout(this.timer); stream.getTracks().forEach(t => t.stop()); Meter.close(); try { ac && ac.close(); } catch (e) {}
        this.clear(); this.url = URL.createObjectURL(new Blob(chunks, { type: mr.mimeType || 'audio/webm' }));
        this.on = false; done();
      };
      mr.start(); this.on = true;
      this.timer = setTimeout(() => { if (this.on) { try { mr.stop(); } catch (e) {} } }, 15000);
      done();
    },
    play() { return new Promise(r => { if (!this.url) return r(); const a = new Audio(this.url); a.onended = r; a.onerror = r; a.play().catch(r); }); }
  };

  /* ---------- Data ---------- */
  const DATA = { sounds: null, alphabet: null, vocab: null, units: null, listening: null, ear: null, meaning: null, pretest: null, roleplays: null };
  // Start-up downloads, shown as ASCII bars on the start screen; files already saved on the device load at once
  const LOAD = {};
  function loadDraw() { try { loadDraw0(); } catch (e) {} }   // the progress display must never stop the lessons loading
  function loadDraw0() {
    const el = document.getElementById('loadBox'); if (!el) return;
    const rows = Object.entries(LOAD), bar = (f, w) => { const k = Math.max(0, Math.min(w, Math.round((+f || 0) * w))); return '[' + '#'.repeat(k) + '.'.repeat(w - k) + ']'; };   // gzipped files can report a smaller size than what arrives
    const tot = rows.reduce((a, [, x]) => a + (x.total || 0), 0), got = rows.reduce((a, [, x]) => a + x.got, 0), done = rows.every(([, x]) => x.done);
    const mb = b => (b / 1048576).toFixed(1).padStart(4) + ' MB';
    const spin = g => { const i = Math.floor(g / 65536) % 10; return '[' + '.'.repeat(i) + '<=>' + '.'.repeat(9 - i) + ']'; };   // size unknown (compressed): show movement
    el.textContent = done ? '' :
      rows.map(([n, x]) => `${n.padEnd(11)} ${!x.done && !x.total ? spin(x.got) : bar(x.done ? 1 : x.got / x.total, 12)} ${x.done ? (x.cached ? 'saved' : 'done ') : mb(x.got)}`).join('\n') +
      `\n${'total'.padEnd(11)} ${bar(tot ? got / tot : 0, 12)} ${mb(got)}${tot ? ' of ' + mb(tot).trim() : ''}`;
  }
  async function loadJSON(p) {
    const name = p.replace(/^data\//, '').replace(/\.json$/, ''), x = LOAD[name] = { got: 0, total: 0, done: false };
    try {
      const t0 = performance.now(), r = await fetch(p); if (!r.ok) throw 0;
      x.total = +r.headers.get('content-length') || 0;
      if (!r.body || !r.body.getReader) { const j = await r.json(); x.done = true; loadDraw(); return j; }
      const rd = r.body.getReader(), parts = [];
      for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); x.got += value.length; loadDraw(); }
      x.done = true; x.cached = performance.now() - t0 < 60; loadDraw();
      const buf = new Uint8Array(x.got); let o = 0; parts.forEach(c => { buf.set(c, o); o += c.length; });
      return JSON.parse(new TextDecoder().decode(buf));
    } catch (e) { x.done = true; loadDraw(); return null; }
  }

  // Larger files load the first time they are needed, not at start-up
  const LAZY = { reading: 'data/reading.json', listening: 'data/listening.json' }, lazyP = {};
  function need(...names) {
    return Promise.all(names.map(n => DATA[n] || (lazyP[n] = lazyP[n] || loadJSON(LAZY[n]).then(j => { delete lazyP[n]; if (j) { DATA[n] = j; lvIndexSave(); } return j; }))));
  }
  function lazyGate(name, mode, again, label) {
    if (DATA[name]) return false;
    ctx([]); tools([]); msg('Loading ' + label + '…');
    need(name).then(([j]) => { if (state.mode !== mode) return; if (j) again(); else msg('The ' + label + ' could not be loaded. Check your connection and try again.'); });
    return true;
  }
  // Each text's level, kept so the level rings stay right before the texts themselves have loaded
  const LVIDX_KEY = 'ru.lvidx';
  function lvIndex() { try { return JSON.parse(localStorage.getItem(LVIDX_KEY) || 'null') || {}; } catch (e) { return {}; } }
  function lvIndexSave() {
    const o = lvIndex();
    if (DATA.reading) o.r = Object.fromEntries(DATA.reading.items.map(x => [x.id, String(x.level).replace('+', '')]));
    if (DATA.listening) o.l = Object.fromEntries(DATA.listening.items.map(x => [x.id, x.level]));
    try { localStorage.setItem(LVIDX_KEY, JSON.stringify(o)); } catch (e) {}
  }

  /* ---------- State ---------- */
  const MODES = [['today', 'Today'], ['progress', 'Progress'], ['coach', 'Coach'], ['review', 'Review'], ['alphabet', 'Alphabet'], ['words', 'Words'], ['grammar', 'Grammar'], ['reading', 'Reading'], ['listening', 'Listening'], ['video', 'Video library'], ['speaking', 'Speaking'], ['practice', 'Tutor'], ['ear', 'Ear training']];
  const state = Object.assign({ mode: 'today', started: false, input: '', kbWanted: false, rate: 1,
    alpha: { task: 'see', set: 'all', count: 1, letters: [], idx: 0, score: 0, wrong: false, review: false, missed: [] },
    words: { dir: 'ru-en', newPer: 10, queue: [], cur: null, revealed: false, doneToday: 0, typedOk: null },
    gram: { unit: 0, part: 'notes', items: [], idx: 0, ok: 0, n: 0, checked: false, chosen: null },
    lis: { item: 0, how: 'read', idx: 0, ok: 0, n: 0, checked: false, playing: -1 },
    spk: { src: 'words', lines: [], idx: 0, result: null, partial: '' }
  }, {});
  const saved = store.get('ui', {});
  ['mode', 'rate'].forEach(k => { if (saved[k] != null) state[k] = saved[k]; });
  if (saved.alpha) Object.assign(state.alpha, saved.alpha, { letters: [], idx: 0, score: 0, missed: [] });
  if (saved.words) Object.assign(state.words, { dir: saved.words.dir || 'ru-en', newPer: saved.words.newPer || 10, deck: saved.words.deck || 'main' });
  if (saved.gram) Object.assign(state.gram, { unit: saved.gram.unit || 0, part: saved.gram.part || 'notes' });
  if (saved.lis) Object.assign(state.lis, { item: saved.lis.item || 0, how: saved.lis.how || 'read' });
  if (saved.spk) state.spk.src = saved.spk.src || 'words';
  function saveUI() {
    store.set('ui', Object.assign(store.get('ui', {}), { mode: state.mode, rate: state.rate, alpha: { task: state.alpha.task, set: state.alpha.set, count: state.alpha.count },
      words: { dir: state.words.dir, newPer: state.words.newPer, deck: state.words.deck }, gram: { unit: state.gram.unit, part: state.gram.part },
      lis: { item: state.lis.item, how: state.lis.how }, spk: { src: state.spk.src } }));
  }

  /* ---------- Small UI helpers ---------- */
  // ASCII progress bar, e.g. [#######.............] 35%
  const asciiBar = (f, w = 20) => { f = Math.max(0, Math.min(1, +f || 0)); const k = Math.round(f * w); return '[' + '#'.repeat(k) + '.'.repeat(w - k) + '] ' + Math.round(f * 100) + '%'; };
  // Typed-out heading (monospace width per character; motion off if the user prefers less)
  const typed = t => `<span class="type" style="--n:${[...t].length};font-family:ui-monospace,Consolas,monospace" onanimationend="this.classList.add('done')">${esc(t)}</span>`;
  function fb(text, cls) { const f = $('fb'); f.className = cls || ''; f.textContent = text || ''; }
  function counter(t) { $('counter').textContent = t || ''; }
  function actions(btns) {
    const a = $('actions'); a.innerHTML = '';
    (btns || []).forEach(b => {
      const el = document.createElement('button');
      el.innerHTML = b.html || esc(b.label);
      if (b.title) el.title = b.title;
      if (b.id) el.id = b.id;
      if (b.cls) el.className = b.cls;
      if (b.disabled) el.disabled = true;
      el.addEventListener('click', e => { e.currentTarget.blur(); b.on(); });
      a.appendChild(el);
    });
  }
  // A Russian line with its three layers. opts: {big, hideEn, hideRu, hidePh, speak:true}
  function line(ru, en, opts) {
    opts = opts || {};
    const d = document.createElement('div');
    d.className = 'line' + (opts.big ? ' big' : '');
    const cy = ru ? `<div class="cy${opts.hideRu ? ' conceal' : ''}" lang="ru">${wordSpans(show(ru))}</div>` : '';
    const p = ru ? phon(ru) : '';
    const ph = p ? `<div class="ph${opts.hidePh || opts.hideRu ? ' conceal' : ''}">${esc(p)}</div>` : '';
    const e = en ? `<div class="en${opts.hideEn ? ' conceal' : ''}">${esc(en)}</div>` : '';
    d.innerHTML = cy + ph + e;
    if (!SET.cy && !SET.ph && !SET.en) d.classList.add('empty');
    if (opts.force) d.classList.add('peek');
    d.addEventListener('click', () => { if (!opts.force) d.classList.toggle('peek'); if (ru && opts.speak !== false) Voice.say(ru, null, d); });
    return d;
  }
  function select(label, opts, value, onChange) {
    const l = document.createElement('label');
    l.innerHTML = (label ? esc(label) + ' ' : '') + '<select>' + opts.map(o => Array.isArray(o.group)
      ? `<optgroup label="${esc(o.label)}">` + o.group.map(g => `<option value="${esc(g[0])}">${esc(g[1])}</option>`).join('') + '</optgroup>'
      : `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('') + '</select>';
    const s = l.querySelector('select'); s.value = String(value);
    s.addEventListener('change', () => { onChange(s.value); s.blur(); });
    return l;
  }
  function ctx(els) { const c = $('ctx'); c.innerHTML = ''; els.forEach(e => e && c.appendChild(e)); }
  function tools(els) { const t = $('tools'); t.innerHTML = ''; t.classList.toggle('hide', !els || !els.length); (els || []).forEach(e => t.appendChild(e)); }
  function btn(html, title, on, id) { const b = document.createElement('button'); b.innerHTML = html; if (title) b.title = title; if (id) b.id = id; b.addEventListener('click', e => { e.currentTarget.blur(); on(); }); return b; }
  // Typed icons, hidden from screen readers (each button has a title or a word)
  const ICON = Object.fromEntries(Object.entries({ play: '&gt;', stop: '[]', prev: '&lt;', next: '&gt;', mic: '(o)', spk: '&lt;))' }).map(([k, t]) => [k, `<span class="ic" aria-hidden="true">${t}</span>`]));

  /* ---------- Typed answers ---------- */
  function setInput(v) { state.input = v; drawInput(); }
  function drawInput(cls) {
    const a = $('answer');
    a.className = cls || '';
    a.innerHTML = state.input ? `<span lang="ru">${esc(state.input)}</span><span class="caret"></span>` : '<span class="caret"></span>';
    paintKeys();
  }
  function typeChar(ch) {
    if (!state.kbWanted || state.inputLocked) return false;
    setInput(state.input + ch);
    const h = handlers();
    if (h && h.typed) h.typed();
    return true;
  }
  function backspace() { if (!state.kbWanted || state.inputLocked) return; setInput(state.input.slice(0, -1)); }
  function showKeyboard(on) {
    state.kbWanted = on;
    $('answer').classList.toggle('hide', !on);
    $('kbFrame').classList.toggle('hide', !(on && SET.kb));
    $('legend').classList.toggle('hide', !(on && SET.kb));
  }
  let keyEls = {}, kbKW = store.get('kbKW', null);
  function buildKeyboard() {
    const kb = $('keyboard'); kb.innerHTML = ''; keyEls = {};
    const layout = SET.soundKeys ? 'phonetic' : 'jcuken';
    const avail = Math.min($('main').clientWidth - 24, 900);
    const rows = layout === 'phonetic' ? phoneticRows() : C.JCUKEN.map(r => r.map(([l, c]) => [l, c]));
    // Size keys so the longest row always fits the screen (the narrow Fold cover screen included).
    const n = Math.max(...rows.map(r => r.length)), fit = Math.floor((avail - (n - 1) * 4) / n);
    const KW = Math.max(16, Math.min(kbKW || Math.min(54, fit), fit));
    kb.style.fontSize = Math.round(KW * 0.5) + 'px';
    rows.forEach(r => {
      const row = document.createElement('div'); row.className = 'krow';
      r.forEach(([l, code]) => row.appendChild(makeKey(l, code ? C.codeLabel(code) : '', KW, KW, () => typeChar(l))));
      kb.appendChild(row);
    });
    const last = document.createElement('div'); last.className = 'krow';
    last.appendChild(makeKey('<-', '', KW * 2, KW, backspace, 'wide'));
    last.appendChild(makeKey('space', '', KW * 5, KW, () => typeChar(' '), 'wide'));
    last.appendChild(makeKey('Enter', '', KW * 2.4, KW, () => { const h = handlers(); h && h.enter && h.enter(); }, 'wide'));
    kb.appendChild(last);
    $('legend').textContent = layout === 'phonetic'
      ? 'Sound-alike keys: letters sit on the English key with the nearest sound. Enter = check / next. Backspace deletes.'
      : 'Standard Russian (ЙЦУКЕН) layout: the small grey letter is the key on an English keyboard. Enter = check / next.';
    paintKeys();
  }
  function phoneticRows() {
    const order = [['Backquote', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash'],
      ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Quote'],
      ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB', 'KeyN', 'KeyM', 'Equal']];
    return order.map(r => r.filter(c => C.PHONETIC_KEYS[c]).map(c => [C.PHONETIC_KEYS[c], c]));
  }
  function makeKey(label, code, w, h, fn, extra) {
    const d = document.createElement('div');
    d.className = 'key' + (extra ? ' ' + extra : '');
    d.style.width = Math.round(w) + 'px'; d.style.height = Math.round(h * 1.15) + 'px';
    d.innerHTML = `<span class="l">${esc(label)}</span>${code ? `<span class="kc">${esc(code)}</span>` : ''}`;
    d.addEventListener('pointerdown', e => { e.preventDefault(); if (!state.started) return start(); flash(d); fn(); });
    if (label.length === 1) keyEls[label] = d;
    return d;
  }
  function flash(d) { d.classList.add('down'); clearTimeout(d._t); d._t = setTimeout(() => d.classList.remove('down'), 130); }
  function keyFx(letter, ok) { const k = keyEls[letter]; if (!k) return; k.classList.remove('ok', 'bad'); void k.offsetWidth; k.classList.add(ok ? 'ok' : 'bad'); clearTimeout(k._f); k._f = setTimeout(() => k.classList.remove('ok', 'bad'), 320); }
  function paintKeys() {
    Object.values(keyEls).forEach(k => k.classList.remove('target'));
    if (!SET.hint || !state.kbWanted) return;
    const h = handlers(); const t = h && h.expected && h.expected();
    if (!t) return;
    const typed = C.stripStress(state.input).toLowerCase(), want = C.stripStress(t).toLowerCase();
    if (want.startsWith(typed) && want.length > typed.length) { const k = keyEls[want[typed.length]]; if (k) k.classList.add('target'); }
  }
  window.addEventListener('resize', () => { clearTimeout(window._rz); window._rz = setTimeout(buildKeyboard, 150); });
  (function kbGrip() {
    const g = $('kbGrip'); let sx, kw0;
    g.addEventListener('pointerdown', e => { e.preventDefault(); g.setPointerCapture(e.pointerId); sx = e.clientX; const k = Object.values(keyEls)[0]; kw0 = k ? k.offsetWidth : 40; $('kbFrame').classList.add('resizing'); });
    g.addEventListener('pointermove', e => { if (!g.hasPointerCapture(e.pointerId)) return; const kw = Math.max(18, Math.round(kw0 + (e.clientX - sx) / 13)); if (kw !== kbKW) { kbKW = kw; buildKeyboard(); } });
    g.addEventListener('pointerup', () => { $('kbFrame').classList.remove('resizing'); store.set('kbKW', kbKW); });
    g.addEventListener('dblclick', () => { kbKW = null; store.set('kbKW', null); buildKeyboard(); });
  })();

  /* ================= Mode: Today ================= */
  const MODE_LABEL = { alphabet: 'Alphabet', words: 'Words (flashcards)', grammar: 'Grammar (incl. mixed review)', listening: 'Listening', reading: 'Graded reading', ear: 'Ear training', speaking: 'Speaking / conversation' };
  function alphabetDone() {
    if (SET.alphaDone) return true;
    const L = DATA.alphabet ? DATA.alphabet.letters : [];
    return L.length > 0 && L.every(x => letterRun(x.l) >= 3);
  }
  function renderToday() {
    showKeyboard(false); tools([]);
    ctx([]);
    const d = today(), wd = new Date().getDay();
    P.short = P.short || {};
    const gd = gramDue().length;
    const due0 = DATA.vocab ? C.buildQueue(DATA.vocab.words.map(w => w.id), P.cards, d, state.words.newPer, P.newDone.day === d ? P.newDone.n : 0) : { due: [] };
    const ad = newToday(due0.due.length);
    const plan = LR.planCore({ newPer: ad.n, newWhy: ad.why, alphaDone: alphabetDone(), weekday: wd, dueWords: due0.due.length, gramDue: gd, weak: coachList(), short: P.short[d], levelCheckDue: LR.levelCheckDue(P, d, wd) });
    if (SET.mute) plan.items = plan.items.map(x => (x[0] === 'speaking' ? ['practice', x[1], 'Tutor', 'Typed answers (mute mode)'] : x));
    const st = $('stage'); st.innerHTML = '';
    // A weekly nudge to keep a copy: progress lives only in this browser
    const since = P.backupAt || (P.days && P.days.length ? (P.days[0] - d) * 864e5 + Date.now() : Date.now());
    if (STANDALONE && Object.keys(P.cards).length >= 10 && Date.now() - since > 7 * 864e5) {
      const n = document.createElement('div'); n.className = 'backupNote';
      n.innerHTML = '<span>Your progress is only saved in this browser. Keep a copy in case it’s cleared.</span>';
      n.append(btn('Back up now', 'Save a copy of your progress', () => { state.mode = 'transfer'; render(); }),
        btn('Later', 'Remind me next week', () => { P.backupAt = Date.now(); save(); n.remove(); }));
      st.appendChild(n);
    }
    // First visit: a three-line guide, hidden once dismissed or once practice has started
    if (!P.seenGuide && !(P.days || []).length && !Object.keys(P.cards).length) {
      const g = document.createElement('div'); g.className = 'backupNote';
      g.innerHTML = '<span><b>New here?</b> Each day, work down the list below; the timers fill as you practise. ' + (alphabetDone() ? 'Start with <b>Words</b> and the <b>Tutor</b>. ' : 'Start with <b>Alphabet</b>: words, reading and grammar make more sense once you can read the letters. ') + 'Tap any Russian word to see its dictionary card, and use [*] to turn the Cyrillic, phonetic and English lines on or off.</span>';
      g.append(btn('Start with the alphabet', 'Open Alphabet', () => { P.seenGuide = 1; save(); setMode('alphabet'); }), btn('Got it', 'Hide this', () => { P.seenGuide = 1; save(); g.remove(); }));
      st.appendChild(g);
    }
    const box = document.createElement('div'); box.className = 'notes';
    const total = plan.items.reduce((a, [, m]) => a + m, 0);
    const doneMin = plan.items.reduce((a, [m, t]) => a + Math.min(t, mins(d, m)), 0);
    const testDone = m => m === 'test' && LR.rec(P).tests.some(t => t.day === d);
    box.innerHTML = `<h2>Today: ${esc(plan.label)}</h2>` +
      `<div class="bx mkd"><div class="bxT"><span>core</span><span>${doneMin} / ${total} min</span></div><table class="plan">` + plan.items.map(([m, t, title, why], i) => {
        const got = mins(d, m), pct = testDone(m) ? 100 : Math.min(100, Math.round(100 * got / t)), done = got >= t || testDone(m);
        const next = !done && plan.items.slice(0, i).every(([m2, t2]) => mins(d, m2) >= t2 || testDone(m2));   // figure and ground: the next step stands out
        return `<tr${next ? ' class="next"' : ''}><td><span class="tt"><i>${done ? '[x] ' : '[ ] '}</i>${esc(title || MODE_LABEL[m] || m)}</span>${why ? `<div class="meta">${esc(why)}</div>` : ''}</td><td>${got} / ${t} min</td><td>${bar(pct, 16)}</td>` +
          `<td>${done ? '<span class="done">done</span>' : `<button data-go="${m}">start</button>`}</td></tr>`;
      }).join('') + '</table></div>' + optionalHTML(d);
    const due = DATA.vocab ? C.buildQueue(DATA.vocab.words.map(w => w.id), P.cards, d, ad.n, P.newDone.day === d ? P.newDone.n : 0) : { due: [], fresh: [] };
    const learned = Object.keys(P.cards).length;
    const passed = Object.values(P.units).filter(u => u.passed).length;
    const kv = document.createElement('div'); kv.className = 'kv';
    kv.innerHTML = `<span>Time today: <b>${doneMin}</b> / ${total} min</span><span>Words due: <b>${due.due.length}</b> · new: <b>${due.fresh.length}</b></span>` +
      `<span>Grammar due for review: <b>${gd}</b></span><span>Words started: <b>${learned}</b></span><span>Grammar units passed: <b>${passed}</b>${DATA.units ? ' / ' + DATA.units.units.length : ''}</span>`;
    box.appendChild(kv);
    { const ls = levelStats(), cl = currentLevel(ls); const pr = document.createElement('div'); pr.className = 'kv'; pr.innerHTML = `${bar(ls[cl].pct, 10)}<span>Working at <b>${cl}</b>: ${ls[cl].pct}% of this level's words, grammar and listening</span>`; const b = btn('See progress', 'All levels', () => setMode('progress')); pr.appendChild(b); box.appendChild(pr); }
    // Habit: an if-then plan and a minimum day
    P.plan = P.plan || { cue: '', time: '' };
    const hb = document.createElement('div'); hb.className = 'habit';
    hb.innerHTML = `<div class="planrow"><span>My plan: after</span><input id="hbCue" placeholder="e.g. dinner" maxlength="40"><span>at</span><input id="hbTime" type="time"><span>I’ll study Russian.</span></div>`;
    const sh = btn(P.short[d] ? 'Back to the full plan' : 'Short day: just 5 minutes', 'On busy days a minimum session still counts', () => { if (P.short[d]) delete P.short[d]; else P.short[d] = 1; save(); renderToday(); });
    hb.appendChild(sh);
    box.appendChild(hb);
    hb.querySelector('#hbCue').value = P.plan.cue || ''; hb.querySelector('#hbTime').value = P.plan.time || '';
    hb.querySelectorAll('input').forEach(i => i.addEventListener('change', () => { P.plan.cue = $('hbCue').value.trim(); P.plan.time = $('hbTime').value; save(); }));
    hb.appendChild(btn('Review a day or lesson', 'Go back over any day or lesson', () => setMode('review')));
    hb.appendChild(btn('Tutor notes (this week)', 'What you found hard this week, to take to a tutor', () => setMode('tutor')));
    if (gd) { const g = btn(`Review ${gd} grammar item${gd > 1 ? 's' : ''}`, 'Spaced, mixed grammar review', () => { state.gram.part = 'mixed'; setMode('grammar'); }); hb.appendChild(g); }
    const ph = document.createElement('div'); ph.className = 'meta';
    ph.innerHTML = 'Minutes count automatically while you practise in each mode. ' +
      (alphabetDone() ? 'Core first, in order: it is built each day from what is due and what you find hardest. Sundays are for review and a short test.' : 'Phase: weeks 1–2, learn the alphabet before grammar (tick “I already know the alphabet” in settings to skip).');
    box.appendChild(ph);
    st.appendChild(box);
    box.appendChild(recapBox());
    st.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
      let m = b.dataset.go;
      // each row opens what it says: reading picks the suggested text (95–98% known; easy reading: 98%+), grammar the weak unit or the next one
      if (m === 'freeread' || m === 'reading') { state.read = Object.assign(state.read || { item: -1 }, { free: m === 'freeread', id: null, suggest: true }); m = 'reading'; }
      if (m === 'grammar') gramStep();
      if (m === 'test') state.testKind = LR.levelCheckDue(P, d, wd) ? 'level' : 'week';
      if (m === 'review') state.rev = { range: 'week' };
      if (m === 'video') state.vid = { i: -1 };
      setMode(m);
    }));
    fb(''); actions([]);
    counter(`${doneMin} / ${total} min`);
  }

  // Today's grammar step: a weak unit first; otherwise the first unit not yet passed (its notes, or the drill once the notes have been read)
  function gramStep() {
    const U = DATA.units ? DATA.units.units : []; if (!U.length) return;
    const g = state.gram, w = coachList().find(x => x.kind === 'g'), wi = w ? U.findIndex(u => u.id === w.id) : -1;
    if (wi >= 0) { g.unit = wi; g.part = 'drill'; }
    else {
      let i = U.findIndex(u => !(P.units[u.id] || {}).passed); if (i < 0) i = Math.min(g.unit, U.length - 1);
      const u = U[i]; g.unit = i; g.part = (P.units[u.id] || {}).best != null ? 'drill' : 'notes';
    }
    g.custom = null; saveUI();
  }
  /* ---------- Optional half hour: ranked by what you've done least this week ---------- */
  function optionalHTML(d) {
    const week = {}; for (let x = d - 6; x <= d; x++) Object.entries(P.time[x] || {}).forEach(([m, s]) => week[m] = (week[m] || 0) + s / 60);
    const boosts = {};
    if (LR.weak(P, 'snd:').length) boosts.ear = 'A weak sound to work on';
    if (!LR.touched(P, d - 6, d, 'tut:').length) boosts.practice = 'No tutor conversation this week yet';
    if (!(week.video > 0)) boosts.video = 'No video this week yet';
    const pool = [['reading', 'More reading', 'input'], ['freeread', 'Easy reading: no questions, just read', 'fluency'], ['listening', 'Listening', 'input'], ['video', 'A video', 'input'], ['practice', 'Full tutor conversation', 'output'], ['ear', 'Ear training', 'study'], ['freechat', 'Chat on this device', 'output']];
    week.freeread = week.free || 0;
    // Most videos are B1–B2: below B1 they go to the end of the list
    const low = LV_RANK[currentLevel(levelStats()).replace('+', '')] < 2;
    if (low) delete boosts.video;
    let opt = LR.planOptional(pool, week, boosts);
    if (low) opt = opt.filter(o => o.mode !== 'video').concat(opt.filter(o => o.mode === 'video'));
    opt = opt.slice(0, 4);
    return `<div class="bx mkd"><div class="bxT"><span>optional</span><span>30 min</span></div><table class="plan">` + opt.map(o =>
      `<tr class="nob"><td><span class="tt"><i>  - </i>${esc(o.title)}</span>${o.why ? `<div class="meta">${esc(o.why)}</div>` : ''}</td><td>${Math.round(week[o.mode] || 0)} min this week</td><td></td><td><button data-go="${o.mode}">open</button></td></tr>`).join('') + '</table></div>';
  }

  /* ---------- Coach: weak spots, with advice and a drill for each ---------- */
  const soundById = id => (DATA.sounds ? DATA.sounds.sounds.find(x => x.id === id) : null);
  const WEAKMAX = { w: 10, let: 6, say: 5, tut: 3, gi: 5 };   // the worst few of each kind, so the list stays short enough to clear
  function coachList() {
    const seen = {};
    return LR.weak(P, '', 9999).filter(x => !(SET.mute && x.key.startsWith('say:'))).map(x => {
      const [kind, id] = [x.key.split(':')[0], x.key.slice(x.key.indexOf(':') + 1)];
      let label = null;
      if (kind === 'snd') { const s = soundById(id); label = s ? 'Sound: ' + s.title : null; }
      else if (kind === 'let') label = 'Letter ' + id;
      else if (kind === 'w') { const w = wordById(id); label = w ? 'Word: ' + C.stripStress(w.ru) : null; }
      else if (kind === 'g') { const u = DATA.units && DATA.units.units.find(u => u.id === id); label = u ? 'Grammar: ' + u.title : null; }
      else if (kind === 'tut') { const [did, step] = id.split(':'), I = DATA.dialogues ? DATA.dialogues.items : null, dl = I && (I.find(d => d.id === did) || I[+did]); label = 'Tutor: ' + (dl ? dl.title : 'conversation ' + did) + (step != null ? ', step ' + (+step + 1) : ''); }
      else if (kind === 'rd' || kind === 'read' || kind === 'shadow') { const t = DATA.reading && DATA.reading.items.find(t => t.id === id); label = 'Text: ' + (t ? t.title : id); }
      else if (kind === 'lis') { const t = DATA.listening && DATA.listening.items.find(t => t.id === id); label = 'Listening: ' + (t ? t.title : id); }
      else if (kind === 'say') { const w = id.split(' '); label = 'Saying: ' + w.slice(0, 5).join(' ') + (w.length > 5 ? ' …' : ''); }
      else if (kind === 'mean') { const m = DATA.meaning && DATA.meaning.sets.find(m => m.id === id); label = m ? 'Meaning first: ' + m.title : null; }
      if (!label || (seen[kind] = (seen[kind] || 0) + 1) > (WEAKMAX[kind] || 5)) return null;
      return Object.assign(x, { kind, id, label });
    }).filter(Boolean);
  }
  // Titles for the coach's list live in files that load on first use
  function coachNeeds() {
    if (coachNeeds.tried) return null; coachNeeds.tried = true;   // once per visit: if a file can't load, the list shows plain labels
    const ks = LR.weak(P).map(x => x.key.split(':')[0]), want = [];
    if (ks.includes('tut') && !DATA.dialogues) want.push(loadJSON('data/dialogues.json').then(j => { if (j) DATA.dialogues = j; }));
    if (ks.some(k => ['rd', 'read', 'shadow'].includes(k)) && !DATA.reading) want.push(need('reading'));
    if (ks.includes('lis') && !DATA.listening) want.push(need('listening'));
    return want.length ? Promise.all(want) : null;
  }
  function coachGo(x) {
    if (x.kind === 'snd') { state.coach = { sound: x.id }; return renderCoach(); }
    if (x.kind === 'let') return setMode('alphabet');
    if (x.kind === 'w') { state.words.custom = coachList().filter(y => y.kind === 'w').map(y => y.id); state.words.cur = null; return setMode('words'); }
    if (x.kind === 'g') { const i = DATA.units.units.findIndex(u => u.id === x.id); state.gram.unit = Math.max(0, i); state.gram.part = 'drill'; saveUI(); return setMode('grammar'); }
    if (x.kind === 'mean') { const i = DATA.meaning.sets.findIndex(m => m.id === x.id); state.gram.part = 'meaning'; state.gram.mset = Math.max(0, i); saveUI(); return setMode('grammar'); }
    if (x.kind === 'tut') { const [did, step] = x.id.split(':'), I = DATA.dialogues ? DATA.dialogues.items : []; let i = I.findIndex(d => d.id === did); if (i < 0 && I[+did]) i = +did; if (i >= 0) state.tut = { i, step: 0, log: [], tries: 0, first: 0, help: false }; return setMode('practice'); }
    if (['rd', 'read', 'shadow'].includes(x.kind)) { const i = DATA.reading ? DATA.reading.items.findIndex(t => t.id === x.id) : -1; state.read = Object.assign(state.read || {}, { item: i, free: false, id: null, suggest: false }); return setMode('reading'); }
    if (x.kind === 'lis') { const i = DATA.listening ? DATA.listening.items.findIndex(t => t.id === x.id) : -1; if (i >= 0) { state.lis.item = i; state.lis.how = 'dict'; } return setMode('listening'); }
    if (x.kind === 'say') { SayBar.closed = false; SayBar.set(x.id, ''); Voice.lastKey = ''; Voice.say(x.id); fb('Listen, then tap Say on the bar below and read it aloud.'); }
  }
  function soundCard(s) {
    const c = document.createElement('div'); c.className = 'notes';
    const word = w => `<button class="sw" data-say="${esc(w)}" lang="ru">${esc(show(w))}</button>`;
    const mic = (w, rival) => (s.same || C.norm(w) === C.norm(rival) || !Ear.available() ? '' : `<button class="micb" data-mic="${esc(w)}" data-rival="${esc(rival)}" title="Say it">${ICON.mic}</button>`);
    c.innerHTML = `<h2>${esc(s.title)}</h2><p>${esc(s.tip)}</p>` +
      (s.pairs.length ? `<div class="meta">${s.same ? 'These pairs sound the same: tap to hear' : 'Pairs: tap each to compare'}</div><div class="row">${s.pairs.map(p => word(p[0]) + mic(p[0], p[1]) + ' / ' + word(p[1]) + mic(p[1], p[0])).join(' &nbsp; ')}</div>` : '') +
      `<div class="meta">${Ear.available() ? 'Say these: tap to hear, then (o) to check yourself' : 'Examples: tap to hear'}</div><div class="row">${s.ex.map(w => word(w) + (Ear.available() ? `<button class="micb" data-mic="${esc(w)}" title="Say it">${ICON.mic}</button>` : '')).join(' ')}</div>`;
    c.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => { Voice.lastKey = ''; Voice.say(b.dataset.say, null, null, { keepStress: true }); }));
    c.querySelectorAll('[data-mic]').forEach(b => b.addEventListener('click', () => sayCheck(b.dataset.mic, null, b.dataset.rival ? [b.dataset.rival] : null)));
    const i = s.ear && DATA.ear ? DATA.ear.sets.findIndex(x => x.id === s.ear) : -1;
    if (i >= 0) c.appendChild(btn('Ear drill: ' + esc(DATA.ear.sets[i].title), 'Minimal pairs for this sound', () => { state.ear = { set: i }; setMode('ear'); }));
    return c;
  }
  function renderCoach() {
    showKeyboard(false); tools([]); fb(''); actions([]);
    const K = state.coach = state.coach || {}, st = $('stage'); st.innerHTML = '';
    const sounds = DATA.sounds ? DATA.sounds.sounds : [];
    ctx([sounds.length ? select('', [['', 'All sound tips…']].concat(sounds.map(s => [s.id, s.title])), K.sound || '', v => { K.sound = v || null; renderCoach(); }) : null]);
    if (K.sound && soundById(K.sound)) { st.appendChild(soundCard(soundById(K.sound))); actions([{ label: 'Back to weak spots', on: () => { K.sound = null; renderCoach(); } }]); counter('Coach'); return; }
    const wait = coachNeeds(); if (wait) { st.innerHTML = '<div class="meta">Loading…</div>'; wait.then(() => { if (state.mode === 'coach') renderCoach(); }); return; }
    const list = coachList().slice(0, 5), box = document.createElement('div'); box.className = 'notes';
    box.innerHTML = `<h2>Your weak spots</h2>` + (list.length ? '<div class="meta">Anything you get right less than 70% of the time over your last tries. It leaves this list once you reach 85% over 20 more.</div>' :
      '<pre id="coachArt" class="art" aria-hidden="true"></pre><div class="meta">None yet. Something shows up here once you have tried it 5 times and got under 70% of it. The ear drills below are a quick way to find out which sounds are hard for you.</div>');
    const tb = document.createElement('table'); tb.className = 'plan';
    list.forEach(x => { const tr = document.createElement('tr'); tr.innerHTML = `<td>${esc(x.label)}</td><td>${Math.round(x.acc * 100)}% of last ${Math.min(20, x.n)}</td>`; const td = document.createElement('td'); td.appendChild(btn('Drill', 'Practise this', () => coachGo(x))); tr.appendChild(td); tb.appendChild(tr); });
    box.appendChild(tb);
    if (DATA.ear) {
      const untried = DATA.ear.sets.map((x, i) => [x, i]).filter(([x]) => !(LR.rec(P).st['snd:' + x.id] || {}).n).slice(0, 4);
      if (untried.length) { const h = document.createElement('div'); h.className = 'meta'; h.textContent = 'Sounds not checked yet:'; box.appendChild(h); untried.forEach(([x, i]) => box.appendChild(btn(esc(x.title), 'Ear drill', () => { state.ear = { set: i }; setMode('ear'); }))); }
    }
    st.appendChild(box);
    if (window.RUArt && $('coachArt')) RUArt.mount($('coachArt'));
    counter(list.length ? list.length + ' weak spot' + (list.length > 1 ? 's' : '') : 'Coach');
  }

  /* ---------- Review: any day, the week, or one lesson ---------- */
  const dayName = n => new Date(n * 864e5).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });   // day numbers are UTC dates, so clock changes don't matter
  function renderReview() {
    showKeyboard(false); tools([]); fb('');
    const R = state.rev = state.rev || { range: 'week' }, d = today(), st = $('stage'); st.innerHTML = '';
    const days = LR.daysWithWork(P).filter(x => x >= d - 30);
    const units = DATA.units ? DATA.units.units.map((u, i) => [u, i]).filter(([u]) => P.units[u.id] || LR.rec(P).st['g:' + u.id]) : [];
    ctx([select('', [['week', 'This week'], ['day:' + d, 'Today'], ['day:' + (d - 1), 'Yesterday']].concat(days.filter(x => x < d - 1).map(x => ['day:' + x, dayName(x)])).concat(units.map(([u, i]) => ['unit:' + i, 'Lesson: ' + u.title])), R.range, v => { R.range = v; renderReview(); })]);
    const box = document.createElement('div'); box.className = 'notes';
    if (R.range.startsWith('unit:')) {
      const i = +R.range.slice(5), u = DATA.units.units[i];
      box.innerHTML = `<h2>${esc(u.title)}</h2><div class="meta">Re-read the notes, then do the drill again. Items you miss come back in mixed review.</div>`;
      box.append(btn('Notes', 'Re-read', () => { state.gram.unit = i; state.gram.part = 'notes'; saveUI(); setMode('grammar'); }), btn('Drill', 'Do it again', () => { state.gram.unit = i; state.gram.part = 'drill'; saveUI(); setMode('grammar'); }));
      st.appendChild(box); actions([]); counter('Review'); return;
    }
    const [from, to] = R.range === 'week' ? [d - 6, d] : [+R.range.slice(4), +R.range.slice(4)];
    const wMiss = LR.missed(P, from, to, 'w:').map(k => k.slice(2)), wAll = LR.touched(P, from, to, 'w:').map(k => k.slice(2));
    const words = [...new Set(wMiss.concat(wAll))].filter(id => wordById(id));
    const gram = [...new Set(LR.missed(P, from, to, 'gi:').concat(LR.touched(P, from, to, 'gi:')))].map(k => 'g:' + k.slice(3)).filter(id => gramIndex()[id]);
    const snd = LR.missed(P, from, to, 'snd:').map(k => k.slice(4)).filter(soundById);
    box.innerHTML = `<h2>Review: ${R.range === 'week' ? 'this week' : esc(dayName(from))}</h2><div class="meta">${words.length} words (${wMiss.length} missed), ${gram.length} grammar items, ${snd.length} sounds with misses.</div>`;
    if (words.length) box.appendChild(btn(`Words (${words.length})`, 'Missed ones first', () => { state.words.custom = words.slice(0, 60); state.words.cur = null; setMode('words'); }));
    if (gram.length) box.appendChild(btn(`Grammar (${Math.min(25, gram.length)})`, 'Those drill items again', () => { state.gram.custom = gram.slice(0, 25); state.gram.part = 'mixed'; setMode('grammar'); }));
    snd.forEach(id => box.appendChild(btn('Sound: ' + esc(soundById(id).title), 'Tips and drill', () => { state.coach = { sound: id }; setMode('coach'); })));
    if (!words.length && !gram.length && !snd.length) box.insertAdjacentHTML('beforeend', '<div class="meta">Nothing logged for this day yet.</div>');
    if (R.range === 'week') box.appendChild(btn('Then: the test', 'A short test on this week', () => { state.testKind = LR.levelCheckDue(P, d, new Date().getDay()) ? 'level' : 'week'; setMode('test'); }));
    st.appendChild(box); actions([]); counter('Review');
  }

  /* ---------- Weekly test and level check ---------- */
  const testData = () => ({ words: DATA.vocab.words, pretest: DATA.pretest || {}, ear: DATA.ear ? DATA.ear.sets : [], units: DATA.units.units });
  function renderTest() {
    showKeyboard(false); tools([]); ctx([]); fb(''); SayBar.hide();
    if (!DATA.vocab || !DATA.units) return msg('The test data did not load.');
    const d = today(), saved = store.get('test', null);
    if (!state.test && saved && saved.day === d && !saved.saved) { state.test = saved; state.testKind = saved.kind; }   // a reload or closed app picks up where it stopped
    const kind = state.testKind || 'week';
    let T = state.test;
    if (!T || T.kind !== kind || T.day !== d) {
      T = state.test = { kind, day: d, i: 0, ok: 0, parts: {}, answered: false, chosen: null };
      if (kind === 'level') { const cl = currentLevel(levelStats()); T.lv = { level: LR.LV.includes(cl) ? cl : 'C1', seen: {} }; T.items = LR.levelItems(testData(), T.lv.level, d); T.bOk = 0; }
      else T.items = LR.weekTest(P, testData(), d);
    }
    testDraw();
  }
  function testDraw() {
    const T = state.test; if (SET.mute) T.items = T.items.filter((x, j) => j < T.i || x.type !== 'say');
    const it = T.items[T.i], st = $('stage'); st.innerHTML = ''; store.set('test', T);
    if (!it) return testEnd();
    counter(T.kind === 'level' ? `Level ${T.lv.level} · ${T.i + 1} of 5` : `${T.i + 1} of ${T.items.length}`);
    const card = document.createElement('div'); card.className = 'card';
    const mark = (ok, chosen) => { if (T.answered) return; T.answered = true; T.chosen = chosen; if (ok) { T.ok++; T.bOk = (T.bOk || 0) + 1; } const p = T.parts[it.part] = T.parts[it.part] || [0, 0]; p[1]++; if (ok) p[0]++; LR.log(P, it.key, ok, today()); store.set('test', T); save(); testDraw(); };
    if (it.type === 'say') {
      card.innerHTML = `<div class="sub" style="margin-top:0">Say it aloud</div><div class="cy" lang="ru" style="font-size:26px">${esc(show(it.ru))}</div><div class="meta">${esc(it.en)}</div>`;
      st.appendChild(card);
      if (T.answered) fb(T.chosen ? 'Good.' : 'Keep practising this one.', T.chosen ? 'good' : 'bad');
      actions(T.answered ? [{ label: 'Next (Enter)', on: testNext }] : (Ear.available() ? [{ html: ICON.mic + ' Say it', on: () => sayCheck(it.ru, r => r && mark(r.score >= 70, r.score >= 70)) }] : []).concat([{ label: 'Skip', on: () => { T.i++; testDraw(); } }]));
      return;
    }
    card.innerHTML = it.type === 'ear' ? '<div class="sub" style="margin-top:0">Which word did you hear?</div>' : `<div class="cy"${it.ru ? ' lang="ru"' : ''} style="font-size:${it.ru ? 24 : 17}px">${esc(it.ru ? show(it.q) : it.q)}</div>`;
    const row = document.createElement('div'); row.className = 'row opts';
    it.opts.forEach((o, i) => {
      const b = document.createElement('button'); b.innerHTML = `<small>${i + 1}</small>&nbsp;${esc(/[а-яё]/i.test(o) ? show(o) : o)}`; if (/[а-яё]/i.test(o)) b.lang = 'ru';
      if (T.answered) b.className = o === it.ans ? 'ok' : (o === T.chosen ? 'bad' : '');
      b.addEventListener('click', () => mark(o === it.ans, o)); row.appendChild(b);
    });
    card.appendChild(row); st.appendChild(card);
    const play = () => { Voice.lastKey = ''; Voice.say(it.ru, null, null, { keepStress: true }); };
    actions((it.type === 'ear' ? [{ html: ICON.spk + ' Replay', on: play }] : []).concat(T.answered ? [{ label: 'Next (Enter)', on: testNext }] : []));
    if (it.type === 'ear' && !T.answered && state.started) play();
  }
  function testNext() {
    const T = state.test; T.i++; T.answered = false; T.chosen = null; fb('');
    if (T.kind === 'level' && T.i >= T.items.length) {
      T.lv = LR.levelStep(T.lv, T.bOk || 0);
      if (!T.lv.done) { T.items = LR.levelItems(testData(), T.lv.level, T.day); T.i = 0; T.bOk = 0; }
    }
    testDraw();
  }
  function testEnd() {
    const T = state.test, st = $('stage');
    const answered = Object.values(T.parts).reduce((a, p) => a + p[1], 0);   // skipped items don't count
    if (T.kind === 'level' && T.lv.result && !T.saved) P.levelSet = { level: T.lv.result, day: T.day };
    if (!T.saved && !LR.rec(P).tests.some(t => t.day === T.day && t.kind === T.kind)) { LR.saveTest(P, T.kind === 'level' ? { day: T.day, kind: 'level', result: T.lv.result || T.lv.level, seen: T.lv.seen } : { day: T.day, kind: 'week', score: T.ok, n: answered, parts: T.parts }); }
    if (!T.saved) { T.saved = 1; store.set('test', null); save(); }
    const name = { w: 'Words', g: 'Grammar', e: 'Hearing sounds', s: 'Speaking' };
    st.innerHTML = T.kind === 'level' ? `<div class="notes"><h2>${typed('Level check: ' + (T.lv.result || T.lv.level))}</h2><div class="meta">${Object.entries(T.lv.seen).map(([l, n]) => `${l}: ${n}/5`).join(' · ')}. The tutor, chat and Reading now start at this level.</div></div>`
      : `<div class="notes"><h2>${typed(`Weekly test: ${T.ok} / ${answered}`)}</h2><table class="plan plain">${Object.entries(T.parts).map(([k, [a, b]]) => `<tr><td>${name[k]}</td><td>${a} / ${b}</td></tr>`).join('')}</table><div class="meta">Anything you missed comes back in your reviews and the coach.</div></div>`;
    counter('Done'); actions([{ label: 'Back to Today', on: () => setMode('today') }, { label: 'Coach', on: () => setMode('coach') }]);
  }

  /* ---------- Progression (A1 → C2) ---------- */
  const LEVELS = [
    ['A1', 'Beginner', 'Introduce yourself, ask simple questions, shop, order food, read signs.'],
    ['A2', 'Elementary', 'Talk about your day, family, work and plans; travel; simple past and future.'],
    ['B1', 'Intermediate', 'Hold everyday conversations, tell a story, give opinions, follow slow podcasts.'],
    ['B2', 'Upper intermediate', 'Follow films and news with effort, discuss abstract topics, read modern prose.'],
    ['C1', 'Advanced', 'Read 19th-century classics with a dictionary — Chekhov, Turgenev, Dostoevsky.'],
    ['C2', 'Mastery', 'Read Dostoevsky unaided. Beyond this app: native books, films and conversation.']
  ];
  // A word counts 1 once its interval is 3+ weeks, 0.5 while learning
  const wordScore = id => { const c = P.cards[id]; return !c ? 0 : c.ivl >= 21 ? 1 : c.reps > 0 ? 0.5 : 0; };
  function levelStats() {
    const out = {};
    LEVELS.forEach(([lv]) => out[lv] = { w: [0, 0], g: [0, 0], l: [0, 0] });
    out.A1.a = [DATA.alphabet ? learnedCount() : 0, DATA.alphabet ? 33 : 0];
    (DATA.vocab ? DATA.vocab.words : []).forEach(w => { const o = out[w.level]; if (o) { o.w[1]++; o.w[0] += wordScore(w.id); } });
    (DATA.units ? DATA.units.units : []).forEach(u => { const o = out[u.level]; if (o) { o.g[1]++; if ((P.units[u.id] || {}).passed) o.g[0]++; } });
    const ix = (DATA.listening && DATA.reading) ? {} : lvIndex();
    const lis = DATA.listening ? DATA.listening.items.map(it => [it.id, it.level]) : Object.entries(ix.l || {});
    const rd = DATA.reading ? DATA.reading.items.map(it => [it.id, String(it.level).replace('+', '')]) : Object.entries(ix.r || {});
    lis.forEach(([id, lv]) => { const o = out[lv]; if (o) { o.l[1]++; if (P.listen[id]) o.l[0]++; } });
    rd.forEach(([id, lv]) => { const o = out[lv]; if (o) { o.r = o.r || [0, 0]; o.r[1]++; if ((P.read || {})[id]) o.r[0]++; } });
    LEVELS.forEach(([lv]) => { const o = out[lv], parts = [o.a, o.w, o.g, o.l, o.r].filter(x => x && x[1]); o.pct = parts.length ? Math.round(100 * parts.reduce((a, x) => a + x[0] / x[1], 0) / parts.length) : 0; o.has = parts.length > 0; });
    return out;
  }
  // The level you work at: how full each level is, or the last level check if that placed you higher
  function currentLevel(st) {
    let cur = 'A1'; for (const [lv] of LEVELS) { if (!st[lv].has) break; cur = lv; if (st[lv].pct < 80) break; }
    const set = P.levelSet && P.levelSet.level, ix = lv => LEVELS.findIndex(x => x[0] === lv);
    return set && ix(set) > ix(cur) ? set : cur;
  }
  const bar = (pct, w = 20) => { const k = Math.round(Math.max(0, Math.min(100, pct)) * w / 100); return `<span class="tb">[${'#'.repeat(k)}${'.'.repeat(w - k)}]</span>`; };
  // The last 14 days as columns of typed characters: one row is 12 minutes, the date below
  function dayChart(d) {
    const days = Array.from({ length: 14 }, (_, i) => { const x = d - 13 + i; return { n: new Date(x * 864e5).getUTCDate(), m: Math.round(Object.values(P.time[x] || {}).reduce((a, b) => a + b, 0) / 60) }; });
    const rows = [5, 4, 3, 2, 1].map(r => days.map(x => (x.m > (r - 1) * 12 ? '##' : '  ')).join(' '));
    return `<pre class="tb" role="img" aria-label="Minutes a day, oldest first: ${days.map(x => x.m).join(', ')}">${rows.join('\n')}\n${days.map(() => '--').join('-')}\n${days.map(x => String(x.n).padStart(2)).join(' ')}</pre>`;
  }
  function renderProgressPage() {
    showKeyboard(false); tools([]); ctx([]); fb('');
    const st = levelStats(), cur = currentLevel(st), d = today();
    const pc = (a, b) => (b ? Math.round(100 * a / b) : 0);
    const box = document.createElement('div'); box.className = 'notes';
    box.innerHTML = `<h2>${esc(PROFILE)} — progress</h2><div class="meta">Nothing is locked: every level fills up as you learn, and you can work at any level at any time. You are mostly working at <b>${cur}</b>.</div>
      <div class="path">${LEVELS.map(([lv, name, can]) => { const o = st[lv]; return `<div class="lvl${lv === cur ? ' cur' : ''}">
        <div class="lbody"><div class="lh"><b>${lv}</b> ${esc(name)}</div><div>${bar(o.pct)} ${o.pct}%</div><div class="meta">${esc(can)}</div>
        ${o.has ? `<div class="minis">${[['a', 'Alphabet'], ['w', 'Words'], ['g', 'Grammar'], ['r', 'Reading'], ['l', 'Listening']].filter(([k]) => o[k] && o[k][1]).map(([k, n]) => `<div class="tb">${n.padEnd(10)}${bar(pc(o[k][0], o[k][1]), 10)} ${Math.round(o[k][0])}/${o[k][1]}</div>`).join('')}</div>` : '<div class="meta">No app content at this level yet: native books, films and conversation.</div>'}</div>
      </div>`; }).join('')}</div>
      <h3 style="font-size:15px;margin:14px 0 4px">Last 14 days (minutes)</h3>${dayChart(d)}
      <div class="meta">How it is measured: a word counts fully once you have remembered it for 3+ weeks and half while you are still learning it; a grammar unit counts when its drill is passed (80%); a listening or reading text when you finish it; a letter when you get it right 3 times in a row.</div>`;
    const wk = coachList().slice(0, 5), tests = LR.rec(P).tests.slice(-6).reverse();
    box.insertAdjacentHTML('beforeend', `<h3 style="font-size:15px;margin:14px 0 4px">Weak spots</h3>` + (wk.length ? '<table class="plan plain">' + wk.map(x => `<tr><td>${esc(x.label)}</td><td>${Math.round(x.acc * 100)}%</td></tr>`).join('') + '</table>' : '<div class="meta">None found yet.</div>') +
      `<h3 style="font-size:15px;margin:14px 0 4px">Tests</h3>` + (tests.length ? '<table class="plan plain">' + tests.map(t => `<tr><td>${esc(dayName(t.day))}</td><td>${t.kind === 'level' ? 'Level check' : 'Weekly test'}</td><td>${t.kind === 'level' ? esc(t.result) : t.score + ' / ' + t.n}</td></tr>`).join('') + '</table>' : '<div class="meta">Your first weekly test is on Sunday.</div>'));
    box.appendChild(btn('Open the coach', 'Advice and drills for your weak spots', () => setMode('coach')));
    if (STANDALONE && window.caches) box.appendChild(saveBox());
    const st0 = $('stage'); st0.innerHTML = ''; st0.appendChild(box);
    counter(`Level ${cur}`);
    actions([]);
  }

  /* ---------- Save on this phone: recordings per level and the speech model, into the caches the service worker reads ---------- */
  const Save = {
    packs: null, job: null, have: {},
    CACHE: { audio: 'ru-audio-1', speech: 'ru-models-1', native: 'ru-audio-1', data: 'ru-data-1' },
    abs: p => new URL(p, location.href).href,
    list(pk) {   // [[url, bytes or 0]]
      if (pk.kind === 'data') return pk.files.map(([p, b, v]) => [this.abs(p + '?v=' + v), b]);
      if (pk.kind === 'speech' || pk.kind === 'native') return pk.files.map(([p, b]) => [this.abs(p), b]);
      const out = []; for (const [v, ks] of Object.entries(pk.voices)) for (let i = 0; i < ks.length; i += 16) out.push([this.abs('data/audio/' + v + '/' + ks.slice(i, i + 16) + '.mp3'), 0]);
      return out;
    },
    async load() {
      if (!this.packs) {
        try { const r = await fetch('data/audio/packs.json'); if (!r.ok) throw 0; const j = await r.json(); this.packs = j.audio.map(x => Object.assign(x, { kind: 'audio' })).concat([Object.assign(j.speech, { id: 'speech', kind: 'speech', n: j.speech.files.length })]); }
        catch (e) { this.packs = []; }
        try {
          const r = await fetch('data/saved.json'); if (!r.ok) throw 0; const j = await r.json(), sum = l => l.reduce((a, x) => a + x[1], 0); this.built = j.built;
          this.base = [{ id: 'lessons', kind: 'data', auto: 1, label: 'Lessons and texts', files: j.lessons }, { id: 'dict', kind: 'data', auto: 1, label: 'Dictionary', files: j.dict }].map(x => Object.assign(x, { bytes: sum(x.files), n: x.files.length }));
          if (j.native.length) this.packs.push({ id: 'native', kind: 'native', label: 'White Nights, read aloud', files: j.native, bytes: sum(j.native), n: j.native.length });
        } catch (e) { this.base = this.base || []; }
      }
      for (const kind of ['audio', 'speech', 'native', 'data']) { if (this.job && this.job.pk.kind === kind) continue; try { const c = await caches.open(this.CACHE[kind]); this.have[kind] = new Set((await c.keys()).map(r => r.url)); } catch (e) { this.have[kind] = new Set(); } }
      return this.packs;
    },
    saved(pk) { const h = this.have[pk.kind] || new Set(), L = this.list(pk); return L.filter(([u]) => h.has(u)).length / (L.length || 1); },
    // Downloads what is missing, six at a time; stopping keeps what has arrived, so it carries on where it left off
    async run(pk) {
      if (this.job) return;
      const draw = note => this.draw && this.draw(note);   // whichever Progress page is open now
      try { navigator.storage && navigator.storage.persist && await navigator.storage.persist(); } catch (e) {}
      const c = await caches.open(this.CACHE[pk.kind]), h = this.have[pk.kind], L = this.list(pk);
      const todo = L.filter(([u]) => !h.has(u)), job = this.job = { pk, stop: false, err: 0 };
      draw();
      let i = 0, last = 0;
      const worker = async () => {
        while (!job.stop && i < todo.length) {
          const [u] = todo[i++];
          try { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw 0; await c.put(u, r); h.add(u); } catch (e) { job.err++; if (job.err > 20) job.stop = true; }
          if (Date.now() - last > 300) { last = Date.now(); draw(); }
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
      this.job = null; draw(job.err ? `${job.err} file${job.err > 1 ? 's' : ''} didn’t arrive. Tap Save again to carry on.` : '');
    }
  };
  /* The checklist on the start screen: what is on this phone, what is still to come */
  async function startList() {
    const el = $('dlBox'); if (!el || !STANDALONE || !window.caches) return;
    const mb = b => (b < 10485760 ? (b / 1048576).toFixed(1) : String(Math.round(b / 1048576))) + ' MB', shut = () => { try { return localStorage.getItem('ru.dl.shut') === '1'; } catch (e) { return false; } };
    let info = null, chat = false, more = false;
    const look = async () => {
      await Save.load();
      try { const r = await (await caches.open('ru-data-1')).match(Save.abs('update-info')); info = r ? await r.json() : null; } catch (e) {}
      await FreeChat.checkF16(); chat = await FreeChat.saved(FreeChat.pick());
    };
    const draw = err => {
      if (state.started || !el.isConnected) return;
      const all = (Save.base || []).concat(Save.packs.filter(p => p.kind === 'speech'), Save.packs.filter(p => p.kind === 'audio'), Save.packs.filter(p => p.kind === 'native')); if (!all.length) return;
      const st = all.map(pk => [pk, Save.saved(pk)]), done = st.filter(([, f]) => f >= 1).length + chat;
      el.innerHTML = `<button class="dlHead" aria-expanded="${!shut()}"><span>On this phone</span><span class="meta">${done} of ${all.length + 1} saved ${shut() ? '[+]' : '[–]'}</span></button>`;
      el.firstChild.addEventListener('click', () => { try { localStorage.setItem('ru.dl.shut', shut() ? '0' : '1'); } catch (e) {} draw(); });
      if (shut()) return;
      const list = document.createElement('div'); list.className = 'dlList'; el.appendChild(list); more = false;
      const row = (mark, name, size, right) => { const r = document.createElement('div'); r.className = 'dlRow'; r.innerHTML = `<span class="mk" aria-hidden="true">${mark}</span><span class="nm">${name}</span><span class="sz">${size}</span>`; const c = document.createElement('span'); c.className = 'go'; if (typeof right === 'string') c.textContent = right; else c.appendChild(right); r.appendChild(c); list.appendChild(r); };
      st.forEach(([pk, f]) => {
        const run = Save.job && Save.job.pk === pk, part = f > 0 && f < 1; if (pk.auto && f < 1) more = true;
        const size = part || run ? `${Math.floor(f * 100)}% of ${mb(pk.bytes)}` : mb(pk.bytes);
        let right = f >= 1 ? 'saved' : pk.auto ? (Save.online ? 'online' : 'arriving') : null;
        if (!right) { right = btn(run ? 'Stop' : part ? 'Rest' : 'Get', run ? 'Stop; what has arrived stays saved' : 'Download and keep on this phone', () => { if (run) { Save.job.stop = true; return; } Save.draw = n => draw(n); Save.run(pk); }); if (Save.job && !run) right.disabled = true; }
        row(f >= 1 ? '[x]' : part || run ? '[-]' : '[ ]', esc(pk.label), size, right);
      });
      row(chat ? '[x]' : '[ ]', 'Chat model ', FreeChat.size(), chat ? 'saved' : 'in Chat');
      list.lastChild.querySelector('.nm').appendChild(aboutChat());
      list.lastChild.insertAdjacentHTML('beforeend', '<em>A small AI that runs on this phone, so you can chat freely in Russian. Only Chat needs it; the Tutor doesn’t. Tap * for more.</em>');
      const day = t => new Date(t).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
      list.insertAdjacentHTML('beforeend', `<div class="meta dlNote">Anything not saved downloads by itself the first time you use it.${info ? `<br>${info.first ? 'First download' : 'Last update'} ${day(info.at)}: ${info.first ? mb(info.bytes) : info.files ? `${info.files} changed file${info.files > 1 ? 's' : ''}, ${info.bytes < 104858 ? 'under 0.1 MB' : mb(info.bytes)}` : 'only the app itself, nothing large'}.` : ''}</div>${err ? `<div class="note err">${esc(err)}</div>` : ''}`);
    };
    for (const ev of ['pointerdown', 'click']) el.addEventListener(ev, e => { if (e.target.closest('button')) e.stopPropagation(); });   // elsewhere on the list, a tap still means 'start'
    await look(); draw();
    for (let i = 0; i < 90 && !state.started; i++) { await new Promise(r => setTimeout(r, 2000)); if (state.started || (!more && !Save.job && i > 3)) break; if (!Save.job) { await look(); draw(); } }   // until everything automatic has arrived
  }
  function saveBox() {
    const box = document.createElement('div'); box.className = 'savebox';
    box.innerHTML = '<h3 style="font-size:15px;margin:14px 0 4px">Save on this phone</h3><div class="meta">Optional. Recordings and speech recognition normally download as you use them. Saving a set now means it works later without a connection. You can stop at any time and carry on later.</div><div class="packs meta">Checking what is saved…</div>';
    const mb = b => (b / 1048576 < 10 ? (b / 1048576).toFixed(1) : Math.round(b / 1048576)) + ' MB';
    const bar = f => asciiBar(f);
    const draw = note => {
      const el = box.querySelector('.packs'); if (!el || !box.isConnected) return;
      if (!Save.packs.length) { el.textContent = 'There is nothing to save in this copy of the app.'; return; }
      el.className = 'packs'; el.innerHTML = '';
      Save.packs.forEach(pk => {
        const f = Save.saved(pk), running = Save.job && Save.job.pk === pk, row = document.createElement('div'); row.className = 'pack';
        const name = pk.kind === 'speech' ? 'Speech recognition (checks what you say)' : pk.label + ` <span class="meta">· ${pk.n.toLocaleString('en-AU')} ${pk.kind === 'native' ? 'chapters' : 'clips'}</span>`;
        row.innerHTML = `<div class="pk"><div>${name}</div><pre aria-label="${Math.floor(f * 100)} percent saved">${bar(f)}  ${mb(pk.bytes * f)} of ${mb(pk.bytes)}</pre></div>`;
        if (running) row.appendChild(btn('Stop', 'Stop; what has arrived stays saved', () => { Save.job.stop = true; }));
        else if (f < 1) { const b = btn(f > 0 ? 'Carry on' : 'Save', 'Download and keep on this phone', () => Save.run(pk)); if (Save.job) b.disabled = true; row.appendChild(b); }
        else row.insertAdjacentHTML('beforeend', '<span class="meta">saved</span>');
        el.appendChild(row);
      });
      if (note) el.insertAdjacentHTML('beforeend', `<div class="note err">${esc(note)}</div>`);
      if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { if (!box.isConnected || !e.usage) return; let u = box.querySelector('.use'); if (!u) { u = document.createElement('div'); u.className = 'meta use'; el.appendChild(u); } u.textContent = `This app is using ${mb(e.usage)} on this phone.`; }).catch(() => {});
    };
    Save.draw = draw; Save.load().then(() => draw());
    return box;
  }

  /* ---------- Tutor notes: this week's difficulties ---------- */
  function tutorData() {
    const d = today(), words = new Set(), gram = new Set(), say = new Set(), letters = new Set();
    let mins = 0;
    for (let x = d - 6; x <= d; x++) {
      const g = (P.log || {})[x]; mins += Object.values(P.time[x] || {}).reduce((a, b) => a + b, 0) / 60;
      if (!g) continue;
      (g.hard || []).forEach(i => words.add(i)); (g.gmiss || []).forEach(i => gram.add(i)); (g.smiss || []).forEach(i => say.add(i)); (g.let || []).forEach(i => letters.add(i));
    }
    return { mins: Math.round(mins), words: [...words].map(wordById).filter(Boolean), gram: [...gram].map(i => gramIndex()[i]).filter(Boolean), say: [...say], letters: [...letters] };
  }
  function renderTutor() {
    state.mode = 'tutor'; $('modeName').textContent = 'Tutor notes';
    showKeyboard(false); tools([]); ctx([]); fb(''); SayBar.hide(); counter('');
    const t = tutorData(), st = $('stage'); st.innerHTML = '';
    const box = document.createElement('div'); box.className = 'notes';
    const fill = it => (it.type === 'translate' ? [].concat(it.answer)[0] : it.ru.replace(/_{2,}/, [].concat(it.answer)[0]));
    box.innerHTML = `<h2>Tutor notes — last 7 days</h2><div class="meta">${t.mins} minutes studied. Show this to your tutor, or practise these out loud together.</div>`;
    const sec = (title, arr, f) => { if (!arr.length) return; const h = document.createElement('h3'); h.style.cssText = 'font-size:15px;margin:12px 0 4px'; h.textContent = title; box.appendChild(h); arr.slice(0, 30).forEach(x => box.appendChild(f(x))); };
    sec('Words you forgot', t.words, w => line(w.ru, w.en));
    sec('Grammar you missed', t.gram, it => { const l = line(fill(it), it.en); l.insertAdjacentHTML('afterbegin', `<div class="meta">${esc(it._unit || '')}</div>`); return l; });
    sec('Lines that were hard to say', t.say, r => line(r, ''));
    if (t.letters.length) { const p = document.createElement('div'); p.innerHTML = `<h3 style="font-size:15px;margin:12px 0 4px">Letters missed</h3><div class="cy" lang="ru">${t.letters.map(esc).join(' ')}</div>`; box.appendChild(p); }
    if (!t.words.length && !t.gram.length && !t.say.length) box.insertAdjacentHTML('beforeend', '<div class="meta">Nothing hard recorded this week yet.</div>');
    st.appendChild(box);
    const text = ['Russian practice — last 7 days (' + t.mins + ' min)', '', 'Words I forgot:', ...t.words.map(w => '- ' + C.stripStress(w.ru) + ' — ' + w.en), '', 'Grammar I missed:', ...t.gram.map(it => '- ' + C.stripStress(fill(it)) + (it.en ? ' (' + it.en + ')' : '')), '', 'Hard to say:', ...t.say.map(r => '- ' + C.stripStress(r))].join('\n');
    actions([{ label: 'Copy as text', on: () => { try { navigator.clipboard.writeText(text).then(() => fb('Copied — paste it into a message to your tutor.', 'good'), () => fb('Could not copy here.', 'bad')); } catch (e) { fb('Could not copy here.', 'bad'); } } }, { label: 'Back', on: () => setMode('today') }]);
  }

  /* ---------- End-of-session recap ---------- */
  function recapItems() {
    const g = (P.log || {})[today()]; if (!g || !DATA.vocab) return [];
    const d = today();
    const fresh = Object.keys(P.cards).filter(id => P.cards[id].reps <= 2 && P.cards[id].last === d && !g.hard.includes(id));
    return [...g.hard, ...fresh].map(wordById).filter(Boolean).slice(0, 15);
  }
  function recapBox() {
    const g = (P.log || {})[today()], el = document.createElement('div');
    el.innerHTML = '<h2 style="margin-top:14px">Recap</h2>';
    if (!g || !(g.rev || g.dN || g.sN || g.let.length)) { el.insertAdjacentHTML('beforeend', '<div class="meta">Nothing practised yet today. Come back here when you finish for a summary and a quick recap of what you found hard.</div>'); return el; }
    const rows = [];
    if (g.rev) rows.push(`Words reviewed: <b>${g.rev}</b> (${g.newW} new, ${g.hard.length} forgotten)`);
    if (g.dN) rows.push(`Grammar answers: <b>${g.dOk} of ${g.dN}</b> right (${Math.round(100 * g.dOk / g.dN)}%)`);
    if (g.sN) rows.push(`Pronunciation checks: <b>${g.sN}</b>, average ${Math.round(g.sSum / g.sN)}%`);
    if (g.let.length) rows.push(`Letters missed: <b lang="ru">${g.let.map(esc).join(' ')}</b>`);
    el.insertAdjacentHTML('beforeend', '<ul>' + rows.map(r => `<li>${r}</li>`).join('') + '</ul>');
    const items = recapItems();
    if (items.length) {
      const b = btn(`Recap ${items.length} words from today`, 'Run back through the words you forgot or met for the first time', () => recapRun(items, 0, false));
      el.appendChild(b);
    }
    return el;
  }
  function recapRun(items, i, shown) {
    const st = $('stage'); st.innerHTML = ''; fb('');
    counter(`Recap ${Math.min(i + 1, items.length)} / ${items.length}`);
    if (i >= items.length) { st.innerHTML = '<div id="msg">Recap done.</div>'; actions([{ label: 'Back to Today', on: render }]); return; }
    const x = items[i], card = document.createElement('div'); card.className = 'card';
    const tag = document.createElement('div'); tag.className = 'sub'; tag.style.marginTop = '0'; tag.textContent = 'Do you remember it? Say the meaning, then check.';
    card.appendChild(tag); card.appendChild(line(x.ru, x.en, { big: true, hideEn: !shown, force: shown }));
    st.appendChild(card);
    actions([{ html: ICON.spk, title: 'Hear it', on: () => Voice.say(x.ru) }, ...sayAction(x.ru, x.en),
      shown ? { html: 'Next ' + ICON.next, on: () => recapRun(items, i + 1, false) } : { label: 'Show answer', on: () => recapRun(items, i, true) },
      { label: 'Stop', on: render }]);
    if (!shown && SET.auto) Voice.say(x.ru);
  }

  /* ================= Mode: Alphabet ================= */
  function alphaPool() {
    const L = DATA.alphabet.letters;
    const a = state.alpha;
    if (a.review && a.missed.length) return L.filter(x => a.missed.includes(x.l));
    return a.set === 'all' ? L : L.filter(x => x.group === a.set);
  }
  function alphaNew() {
    const a = state.alpha, pool = alphaPool();
    // weight letters you miss more
    const pick = () => { const w = pool.map(x => { const s = P.alpha[x.l] || { ok: 0, miss: 0 }; return 1 + 2 * s.miss / (1 + s.ok); });
      let r = Math.random() * w.reduce((p, q) => p + q, 0); for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; } return pool[0]; };
    const out = []; let prev = a.letters.length ? a.letters[a.letters.length - 1].l : null;
    for (let i = 0; i < (a.task === 'sound' || a.task === 'say' ? 1 : a.count); i++) { let x = pick(), g = 0; while (pool.length > 1 && x.l === prev && g++ < 10) x = pick(); out.push(x); prev = x.l; }
    a.letters = out; a.idx = 0; a.wrong = false; a.choice = null;
    setInput('');
    renderAlphaStage();
    if (state.started && (a.task === 'hear' || (a.task === 'sound' && SET.auto))) alphaSpeak();
  }
  function alphaSpeak() { const a = state.alpha; Voice.say(a.letters.map(x => x.name)); }
  function renderAlphabet() {
    const a = state.alpha;
    ctx([
      select('Task', [['see', 'See -> type'], ['hear', 'Hear -> type'], ['sound', 'See -> pick sound']].concat(Ear.available() ? [['say', 'See -> say']] : []).concat([['chart', 'Chart']]), a.task, v => { a.task = v; saveUI(); renderAlphabet(); }),
      a.task === 'chart' ? null : select('Letters', [['all', 'All 33'], ['same', 'Like English'], ['false', 'False friends'], ['new', 'New shapes'], ['sign', 'Signs']], a.set, v => { a.set = v; a.review = false; saveUI(); alphaNew(); }),
      a.task === 'chart' || a.task === 'sound' || a.task === 'say' ? null : select('Count', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], a.count, v => { a.count = +v; saveUI(); alphaNew(); }),
      a.task === 'chart' ? null : (() => { const b = btn(`Review mistakes (${a.missed.length})`, 'Practise only the letters you missed', () => { a.review = !a.review && a.missed.length > 0; renderAlphabet(); }); b.setAttribute('aria-pressed', a.review); if (!a.missed.length && !a.review) b.disabled = true; return b; })()
    ]);
    tools([]);
    if (a.task === 'chart') return renderChart();
    if (a.task === 'say' && !Ear.available()) a.task = 'see';
    showKeyboard(a.task === 'see' || a.task === 'hear');
    renderProgress();
    alphaNew();
  }
  function renderChart() {
    showKeyboard(false); fb(''); actions([]);
    const st = $('stage'); st.innerHTML = '';
    const g = document.createElement('div'); g.className = 'chart';
    DATA.alphabet.letters.forEach(x => {
      const c = document.createElement('div'); c.className = 'cell' + (letterRun(x.l) >= 3 ? ' learned' : '');
      c.innerHTML = `<div class="g" lang="ru">${x.u}${x.l}</div><div class="n">${esc(phon(x.name) || x.name)}</div><div class="s">${esc(x.sound)}</div>`;
      c.title = `${x.ex} — ${x.en}`;
      c.addEventListener('click', () => { Voice.say([x.name, x.ex], null, c); fb(`${show(x.ex)}${SET.ph ? '  [' + phon(x.ex) + ']' : ''}${SET.en ? '  — ' + x.en : ''}`); });
      g.appendChild(c);
    });
    st.appendChild(g);
    counter(`Learned ${learnedCount()}/33`);
    renderProgress();
  }
  function renderAlphaStage() {
    const a = state.alpha, st = $('stage'); st.innerHTML = '';
    const row = document.createElement('div'); row.id = 'letters';
    a.letters.forEach((x, i) => {
      const done = i < a.idx, cur = i === a.idx;
      const el = document.createElement('div');
      el.className = 'letter' + (done ? ' done' : '') + (cur && a.letters.length > 1 ? ' target' : '') + (cur && a.wrong ? ' wrong' : '');
      const hidden = a.task === 'hear' && !done;
      el.innerHTML = `<div class="glyph${hidden ? ' q' : ''}" lang="ru">${hidden ? '?' : x.u + x.l}</div>`;
      if (done || a.task !== 'hear') {
        const ln = line(x.ex, x.en, { speak: true });
        el.appendChild(ln);
        if (a.task === 'sound') { if (!a.choice) ln.classList.add('hide'); else { const t = document.createElement('div'); t.className = 'sub'; t.textContent = 'Example word with this letter:'; el.appendChild(t); el.appendChild(ln); } }
      }
      if ((done || a.task !== 'hear') && (a.task !== 'sound' || a.choice)) {
        const info = document.createElement('div'); info.className = 'line info';
        info.innerHTML = `<div class="ph">${esc(phon(x.name) || x.name)}</div><div class="en">${esc(x.sound)}</div>`;
        el.insertBefore(info, el.children[1] || null);
      }
      el.querySelector('.glyph').addEventListener('click', e => Voice.say(x.name, null, e.currentTarget));
      row.appendChild(el);
    });
    st.appendChild(row);
    const sub = document.createElement('div'); sub.className = 'sub'; sub.style.textAlign = 'center';
    sub.textContent = a.task === 'hear' ? 'Listen, then type the letter(s). Tap ? or Replay to hear again.'
      : a.task === 'sound' ? 'Which sound does this letter make?' : a.task === 'say' ? 'Say the word aloud. Tap Listen first if you need to.' : 'Type the letter(s) shown. Tap a letter to hear its name.';
    st.appendChild(sub);
    if (a.task === 'sound') {
      const x = a.letters[0];
      const others = shuffle(DATA.alphabet.letters.filter(y => y.l !== x.l && y.sound !== x.sound)).slice(0, 3);
      const opts = a.opts && a.opts.key === x.l ? a.opts.list : (a.opts = { key: x.l, list: shuffle([x, ...others]) }).list;
      const box = document.createElement('div'); box.className = 'row opts';
      opts.forEach((y, i) => {
        const b = document.createElement('button'); b.style.fontSize = '15px';
        b.innerHTML = `<small>${i + 1}</small>&nbsp;sounds like ${esc(y.sound)}`;
        if (a.choice) b.className = y.l === x.l ? 'ok' : (a.choice === y.l ? 'bad' : '');
        b.addEventListener('click', () => alphaChoose(y.l));
        box.appendChild(b);
      });
      st.appendChild(box);
      actions(a.choice ? [{ label: 'Next (Enter)', on: alphaNew }] : [{ html: ICON.spk + ' Hear it', on: alphaSpeak }]);
    } else if (a.task === 'say') {
      const x = a.letters[0];
      actions([{ html: ICON.spk + ' Listen', on: () => Voice.say(x.ex) }, { html: ICON.mic + ' Speak', cls: 'micb', on: () => sayCheck(x.ex, r => { if (!r) return; const ok = r.score === 100; if (ok && !a.wrong) a.score++; alphaMark(x.l, ok && !a.wrong); if (ok) { clearTimeout(a.timer); a.timer = setTimeout(() => { if (state.mode === 'alphabet' && a.task === 'say') alphaNew(); }, 1100); } else { a.wrong = true; } }) }, { html: 'Skip ' + ICON.next, on: alphaNew }]);
    } else {
      actions([{ html: ICON.spk + ' Replay', on: alphaSpeak }, { label: 'Peek', title: 'Show the answer (counts as a miss)', on: alphaPeek }]);
    }
    counter(`Learned ${learnedCount()}/33`);
  }
  // A letter is learned after 3 correct answers in a row; a miss resets its run.
  const letterRun = l => { const s = P.alpha[l]; return !s ? 0 : s.run != null ? s.run : Math.min(3, s.ok); };
  const learnedCount = () => (DATA.alphabet ? DATA.alphabet.letters.filter(x => letterRun(x.l) >= 3).length : 0);
  function renderProgress() {
    let el = $('aprog');
    if (state.mode !== 'alphabet') { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'aprog'; $('legend').after(el); }
    const d = today(), n = learnedCount();
    el.innerHTML = `<div class="cap">Letters learned: <b>${n} of 33</b> (3 right in a row each) · Today: ${mins(d, 'alphabet')} of 15 min · This session: ${state.alpha.score} right, ${state.alpha.missN || 0} missed</div><div class="cells">` +
      DATA.alphabet.letters.map(x => { const r = Math.min(3, letterRun(x.l)); return `<span class="r${r}" title="${r} of 3" lang="ru">${x.u}</span>`; }).join('') +
      '</div><div class="cap">White = not yet · grey = 1–2 right · black = learned</div>';
  }
  function alphaMark(l, ok) {
    const s = P.alpha[l] || { ok: 0, miss: 0 };
    s.run = ok ? Math.min(3, letterRun(l) + 1) : 0;
    if (!ok) { state.alpha.missN = (state.alpha.missN || 0) + 1; const lg = LOG(); if (!lg.let.includes(l)) lg.let.push(l); }
    if (ok) s.ok++; else s.miss++;
    P.alpha[l] = s; LR.log(P, 'let:' + l, ok, today());
    const m = state.alpha.missed;
    if (!ok && !m.includes(l)) m.push(l);
    if (ok && state.alpha.review && s.ok > 0) { const i = m.indexOf(l); if (i >= 0 && !state.alpha.wrong) m.splice(i, 1); }
    save(); renderProgress();
  }
  function alphaChoose(l) {
    const a = state.alpha; if (a.choice) return;
    const x = a.letters[0]; a.choice = l;
    const ok = l === x.l; if (ok) a.score++;
    alphaMark(x.l, ok);
    fb((ok ? 'Correct. ' : 'Not quite. ') + `${x.u}${x.l} sounds like ${x.sound}. Russian example: ${C.stripStress(x.ex)} (${x.en}).`, ok ? 'good' : 'bad');
    renderAlphaStage();
    Voice.say(x.ex);
  }
  function alphaPeek() {
    const a = state.alpha, x = a.letters[a.idx]; if (!x) return;
    a.wrong = true; alphaMark(x.l, false);
    fb(`${x.u}${x.l} — ${x.sound}`, 'bad');
    renderAlphaStage(); Voice.say(x.name);
  }
  function alphaTyped() {
    const a = state.alpha, x = a.letters[a.idx];
    const ch = state.input.slice(-1).toLowerCase(); setInput('');
    if (!x || ch === ' ') return;
    if (ch === x.l || (x.l === 'ё' && ch === 'ё')) {
      keyFx(ch, true);
      if (!a.wrong) { a.score++; alphaMark(x.l, true); }
      a.idx++; a.wrong = false; fb('');
      if (a.task === 'see') Voice.say(x.name);
      if (a.idx >= a.letters.length) { renderAlphaStage(); clearTimeout(a.timer); const tk = a.task; a.timer = setTimeout(() => { if (state.mode === 'alphabet' && a.task === tk) alphaNew(); }, tk === 'hear' ? 900 : 650); }
      else renderAlphaStage();
    } else {
      keyFx(ch, false);
      if (!a.wrong) alphaMark(x.l, false);
      a.wrong = true; fb(`That was ${ch}. Try again.`, 'bad');
      renderAlphaStage();
    }
  }

  /* ================= Mode: Words (spaced repetition) ================= */
  let WMAP = null;
  const wordById = id => { if (!WMAP) { WMAP = {}; (DATA.vocab ? DATA.vocab.words : []).forEach(w => WMAP[w.id] = w); slangWords().forEach(w => WMAP[w.id] = w); } return WMAP[id]; };
  const slangWords = () => (DATA.slang ? DATA.slang.items.map((x, i) => Object.assign({ id: 's' + String(i + 1).padStart(3, '0'), pos: x.reg }, x)) : []);
  const deckIds = () => (state.words.deck === 'slang' ? slangWords() : DATA.vocab.words).map(w => w.id);
  function renderWords() {
    const w = state.words;
    ctx([
      select('', [['ru-en', 'Russian -> English'], ['en-ru', 'English -> Russian (type)']], w.dir, v => { w.dir = v; saveUI(); w.cur = null; renderWords(); }),
      DATA.slang ? select('', [['main', `All words${DATA.vocab ? ' (' + DATA.vocab.words.length.toLocaleString('en-AU') + ')' : ''}`], ['slang', 'Slang & modern phrases']], w.deck || 'main', v => { w.deck = v; w.cur = null; saveUI(); renderWords(); }) : null,
      select('New/day', [5, 10, 15, 20, 30].concat([5, 10, 15, 20, 30].includes(w.newPer) ? [] : [w.newPer]).sort((a, b) => a - b).map(n => [n, String(n)]), w.newPer, v => { w.newPer = +v; saveUI(); wordsQueue(); wordsNext(); })
    ]);
    tools([]);
    if (!DATA.vocab) return msg('The word list did not load.');
    wordsQueue();
    if (!w.cur) wordsNext(); else drawWord();
  }
  // How many new words today: the setting, adapted to recall and backlog, plus any asked for with "Learn 10 more"
  function newToday(due) {
    const w = state.words, d = today(), a = w.deck === 'slang' ? { n: w.newPer, why: '' } : LR.adaptNew(P, d, w.newPer, due);
    return P.extraNew && P.extraNew.day === d ? { n: a.n + P.extraNew.n, why: a.why } : a;
  }
  function wordsQueue() {
    const w = state.words, d = today();
    if (P.newDone.day !== d) P.newDone = { day: d, n: 0 };
    if (w.custom && w.custom.length) { w.queue = w.custom.splice(0); w.dueN = w.queue.length; w.newN = 0; return; }
    const ids = deckIds(), nDue = ids.filter(id => P.cards[id] && P.cards[id].due <= d).length;
    const q = C.buildQueue(ids, P.cards, d, newToday(nDue).n, P.newDone.n);
    if (w.deck !== 'slang' && q.fresh.length) q.fresh = themedFresh(q.fresh.length, d);   // new words in one theme a day (blocking helps vocabulary)
    w.queue = [...q.due, ...q.fresh].filter(id => id !== (w.cur && w.cur.id));
    w.dueN = q.due.length; w.newN = q.fresh.length;
  }
  // Today's new words: the most useful unlearned word sets the theme; others from that theme among the next few hundred
  function themedFresh(n, d) {
    const LVI = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4 };   // easier levels first, then frequency (words the texts need early were moved down a level)
    const un = DATA.vocab.words.filter(x => !P.cards[x.id]).sort((a, b) => (LVI[a.level] ?? 5) - (LVI[b.level] ?? 5) || a.rank - b.rank).slice(0, 400);
    if (!un.length) return [];
    P.newTheme = P.newTheme && P.newTheme.day === d ? P.newTheme : { day: d, theme: un[0].theme };
    const th = un.filter(x => x.theme === P.newTheme.theme), rest = un.filter(x => x.theme !== P.newTheme.theme);
    return th.concat(rest).slice(0, n).map(x => x.id);
  }
  function wordsNext() {
    const w = state.words;
    w.cur = null; w.revealed = false; w.typedOk = null; w.hinted = false;
    const id = w.queue.shift();
    if (id) w.cur = { id, again: w.again && w.again.includes(id) };
    else if (w.again && w.again.length) w.cur = { id: w.again.shift(), again: true };
    setInput('');
    drawWord();
    if (w.cur && SET.auto && w.dir === 'ru-en') Voice.say(wordById(w.cur.id).ru);
    const x = w.cur && wordById(w.cur.id); Clips.warm([x && x.ru, x && x.ex && x.ex.ru, ...w.queue.slice(0, 3).map(id => (wordById(id) || {}).ru)]);
  }
  function wordsCount() {
    const w = state.words, d = today();
    const ids = deckIds(), due = ids.filter(id => P.cards[id] && P.cards[id].due <= d).length + (w.again ? w.again.length : 0);   // this deck only
    const nw = Math.max(0, newToday(0).n - (P.newDone.day === d ? P.newDone.n : 0));
    counter(`Due ${due} · New ${Math.min(nw, ids.filter(id => !P.cards[id]).length)} · Done ${w.doneToday}`);
  }
  function drawWord() {
    SayBar.hide();
    const w = state.words, st = $('stage'); st.innerHTML = '';
    wordsCount();
    if (!w.cur) {
      showKeyboard(false); fb('');
      st.innerHTML = '<div id="msg">All done for today.</div>';
      actions([{ label: 'Learn 10 more new words', on: () => { const d = today(), lim = newToday(0).n; P.extraNew = { day: d, n: (P.extraNew && P.extraNew.day === d ? P.extraNew.n : 0) + 10 + Math.max(0, P.newDone.n - lim) }; save(); wordsQueue(); wordsNext(); } }]);
      return;
    }
    const x = wordById(w.cur.id), c = P.cards[x.id];
    const card = document.createElement('div'); card.className = 'card';
    const tag = document.createElement('div'); tag.className = 'sub'; tag.style.marginTop = '0';
    tag.textContent = (c ? (w.cur.again ? 'Again' : 'Review') : 'New') + ' · ' + [x.pos, x.g ? ({ m: 'masc.', f: 'fem.', n: 'neut.', pl: 'plural' }[x.g] || '') : '', x.level].filter(Boolean).join(' · ');
    card.appendChild(tag);
    if (w.dir === 'ru-en') {
      card.appendChild(line(x.ru, x.en, { big: true, hideEn: !w.revealed, force: w.revealed }));
      showKeyboard(false);
    } else {
      card.appendChild(line(x.ru, x.en, { big: true, hideRu: !w.revealed, force: true }));
      showKeyboard(!w.revealed);
    }
    if (w.revealed && x.note) { const n = document.createElement('div'); n.className = 'wpNote'; n.textContent = (REG[x.reg] ? REG[x.reg] + ': ' : '') + x.note; card.appendChild(n); }
    if (w.revealed && x.ex) { const e = line(x.ex.ru, x.ex.en); e.style.marginTop = '10px'; card.appendChild(e); }
    if (w.revealed) {   // aspect partner and, where the word list has none, an example from the dictionary
      const id = x.id;
      Dict.entry(Dict.key(x.ru)).then(e => {
        if (!e || !state.words.cur || state.words.cur.id !== id || !state.words.revealed) return;
        if (x.aspect || e.aspect) {
          const a = document.createElement('div'); a.className = 'sub';
          a.innerHTML = `${(x.aspect || e.aspect) === 'pf' ? 'Perfective (completed action)' : 'Imperfective (process / repeated)'}${e.pair ? ` · pair: <span lang="ru">${wordSpans(show(e.pair))}</span>` : ''}`;
          card.appendChild(a);
        }
        if (!x.ex && e.ex && e.ex[0]) { const l2 = line(e.ex[0].ru, e.ex[0].en); l2.style.marginTop = '10px'; card.appendChild(l2); }
      });
    }
    st.appendChild(card);
    if (!w.revealed) {
      fb('');
      actions(w.dir === 'ru-en'
        ? [{ html: ICON.spk, title: 'Hear it', on: () => Voice.say(x.ru) }, ...sayAction(x.ru, x.en), { label: 'Show answer (Space)', on: wordsReveal }]
        : [{ label: 'Check (Enter)', on: wordsReveal }, { label: "Don't know", on: () => { setInput(''); wordsReveal(); } }]);
    } else {
      const pv = C.fsrsPreview(c, today());
      const names = ['Again', 'Hard', 'Good', 'Easy'];
      actions([...sayAction(x.ru, x.en), ...names.map((n, i) => ({ html: `${n}<br><small>${i + 1} · ${pv[i]}</small>`, on: () => wordsRate(i + 1) }))]);
    }
  }
  function wordsReveal() {
    const w = state.words; if (!w.cur || w.revealed) return;
    const x = wordById(w.cur.id);
    if (w.dir === 'en-ru') {
      w.typedOk = C.isCorrect(state.input, [x.ru]);
      if (!w.typedOk && state.input.trim() && !w.hinted) { w.hinted = true; fb('Not quite. ' + hintFor(state.input, [x.ru]) + ' Try again, or press Check again to see it.', 'bad'); drawInput('wrong'); return; }
      fb(state.input ? (w.typedOk ? 'Correct.' : `You typed “${state.input}”.`) : '', w.typedOk ? 'good' : 'bad');
    }
    w.revealed = true; drawWord();
    if (w.dir === 'en-ru') Voice.say(x.ru);
  }
  function wordsRate(r) {
    const w = state.words; if (!w.cur || !w.revealed) return;
    const d = today(), id = w.cur.id, wasNew = !P.cards[id];
    const res = C.fsrsReview(P.cards[id], r, d);
    P.cards[id] = res.card; LR.log(P, 'w:' + id, r > 1, d);
    if (wasNew) { if (P.newDone.day !== d) P.newDone = { day: d, n: 0 }; P.newDone.n++; }
    { const g = LOG(); g.rev++; if (wasNew) g.newW++; if (r === 1 && !g.hard.includes(id)) g.hard.push(id); }
    w.again = (w.again || []).filter(x => x !== id);
    if (res.again) { w.again.push(id); if (w.queue.length > 3) { w.queue.splice(3, 0, id); w.again.pop(); } }
    w.doneToday++;
    save(); fb('');
    wordsNext();
  }

  /* ================= Mode: Grammar ================= */
  function unitOpts() {
    const U = DATA.units ? DATA.units.units : [];
    return U.map((u, i) => [i, `${i + 1}. ${u.title}${(P.units[u.id] || {}).passed ? ' [x]' : ''}`]);
  }
  function renderGrammar() {
    const g = state.gram;
    if (!DATA.units) { ctx([]); return msg('The grammar units did not load.'); }
    g.unit = Math.min(g.unit, DATA.units.units.length - 1);
    ctx([
      select('', unitOpts(), g.unit, v => { g.unit = +v; g.part = 'notes'; saveUI(); renderGrammar(); }),
      select('', [['notes', 'Notes'], ['drill', 'Drill'], ['mixed', `Mixed review (${gramDue().length} due)`]].concat(DATA.meaning ? [['meaning', 'Meaning first']] : []), g.part, v => { g.part = v; saveUI(); renderGrammar(); }),
      g.part === 'meaning' && DATA.meaning ? select('', DATA.meaning.sets.map((x, i) => [i, `${x.level} · ${x.title}`]), g.mset || 0, v => { g.mset = +v; renderGrammar(); }) : null
    ]);
    tools([]);
    if (g.part === 'notes') gramNotes(); else if (g.part === 'mixed') gramMixed(); else if (g.part === 'meaning') meaningStart(); else gramStart();
  }
  function gramNotes() {
    const u = DATA.units.units[state.gram.unit];
    P.pre = P.pre || {};
    if (DATA.pretest && DATA.pretest[u.id] && !P.pre[u.id] && !state.gram.skipPre) return pretest(u);
    showKeyboard(false); fb('');
    const st = $('stage'); st.innerHTML = '';
    const box = document.createElement('div'); box.className = 'notes';
    box.innerHTML = `<h2>${esc(u.title)}</h2><div class="meta">${esc(u.level || '')}${u.basedOn ? ' · topic order after ' + esc(u.basedOn) : ''}</div>` +
      '<ul>' + (u.explain || []).map(t => `<li>${esc(stressAware(t))}</li>`).join('') + '</ul>';
    (u.tables || []).forEach(t => {
      const w = document.createElement('div'); w.className = 'tscroll';
      w.innerHTML = `<table class="t">${t.caption ? `<caption>${esc(t.caption)}</caption>` : ''}<tr>${(t.head || []).map(h => `<th>${esc(stressAware(h))}</th>`).join('')}</tr>` +
        (t.rows || []).map(r => `<tr>${r.map(c => `<td lang="ru">${esc(stressAware(c))}</td>`).join('')}</tr>`).join('') + '</table>';
      box.appendChild(w);
    });
    if (u.words && u.words.length) {
      const h = document.createElement('div'); h.className = 'meta'; h.textContent = 'Key words (tap to hear)'; box.appendChild(h);
      const wl = document.createElement('div'); wl.className = 'wlist';
      u.words.forEach(x => wl.appendChild(line(x.ru, x.en)));
      box.appendChild(wl);
    }
    st.appendChild(box);
    writingTasks(u, box);
    const best = (P.units[u.id] || {}).best;
    counter(best != null ? `Best drill: ${best}%` : '');
    actions([{ label: 'Start drill', on: () => { state.gram.part = 'drill'; saveUI(); renderGrammar(); } }]);
  }
  const stressAware = s => (SET.stress ? s : C.stripStress(s));
  function gramStart() {
    const g = state.gram, u = DATA.units.units[g.unit]; g.mode = 'unit';
    g.items = shuffle((u.drills || []).map((d, i) => Object.assign({}, d, { _id: 'g:' + u.id + ':' + i }))); g.tried = false; g.idx = 0; g.ok = 0; g.n = 0; g.checked = false; g.chosen = null;
    gramDraw();
  }
  // All grammar drill items, by id
  function gramIndex() {
    if (gramIndex.m) return gramIndex.m;
    const m = {}; (DATA.units ? DATA.units.units : []).forEach(u => (u.drills || []).forEach((d, i) => { m['g:' + u.id + ':' + i] = Object.assign({}, d, { _id: 'g:' + u.id + ':' + i, _unit: u.title }); }));
    return (gramIndex.m = m);
  }
  const gramDue = () => C.buildMixedReview ? C.buildMixedReview(Object.keys(P.gcards || {}).filter(id => gramIndex()[id]), P.gcards || {}, today(), null) : [];
  function gramMixed() {
    const g = state.gram, ids = (g.custom && g.custom.length ? g.custom.splice(0) : gramDue()).slice(0, 25);
    g.mode = 'mixed'; g.items = ids.map(id => Object.assign({}, gramIndex()[id])); g.idx = 0; g.ok = 0; g.n = 0; g.checked = false; g.chosen = null; g.tried = false;
    if (!g.items.length) { showKeyboard(false); SayBar.hide(); $('stage').innerHTML = '<div id="msg">No grammar due for review. Items from every drill you do come back here over the following days and weeks, mixed across units.</div>'; actions([]); counter(''); return; }
    gramDraw();
  }
  /* Meaning first: understand case and aspect before producing them */
  function meaningStart() {
    const g = state.gram, set = DATA.meaning.sets[g.mset || 0];
    g.mi = { set, items: shuffle(set.items), idx: 0, ok: 0, done: false, chosen: null };
    meaningDraw();
  }
  function meaningDraw() {
    const m = state.gram.mi, it = m.items[m.idx], st = $('stage'); showKeyboard(false); SayBar.hide(); st.innerHTML = '';
    counter(`Correct: ${m.ok} / ${m.idx + (m.chosen ? 1 : 0)}`);
    if (!it) { st.innerHTML = `<div id="msg">Set finished: ${m.ok} of ${m.items.length}.</div>`; actions([{ label: 'Again', on: meaningStart }]); return; }
    if (m.idx === 0 && m.set.explain) { const e = document.createElement('div'); e.className = 'notes'; e.innerHTML = '<ul>' + [].concat(m.set.explain).map(x => `<li>${esc(stressAware(x))}</li>`).join('') + '</ul>'; st.appendChild(e); }
    const card = document.createElement('div'); card.className = 'card';
    card.appendChild(line(it.ru, m.chosen ? it.en : null, { big: true, force: !!m.chosen }));
    const q = document.createElement('div'); q.className = 'sub'; q.style.fontSize = '16px'; q.textContent = it.question; card.appendChild(q);
    st.appendChild(card);
    const box = document.createElement('div'); box.className = 'row opts';
    it.options.forEach((o, i) => {
      const b = document.createElement('button'); b.innerHTML = `<small>${i + 1}</small>&nbsp;${esc(stressAware(o))}`; b.style.fontSize = '15px';
      if (m.chosen) b.className = o === it.answer ? 'ok' : (o === m.chosen ? 'bad' : '');
      b.addEventListener('click', () => { if (m.chosen) return; m.chosen = o; if (o === it.answer) m.ok++; LR.log(P, 'mean:' + (m.set.id || state.gram.mset || 0), o === it.answer, today()); save(); fb(o === it.answer ? 'Correct.' : 'Not this time.' + (it.why ? ' ' + it.why : ''), o === it.answer ? 'good' : 'bad'); Voice.say(it.ru); meaningDraw(); });
      box.appendChild(b);
    });
    st.appendChild(box);
    actions(m.chosen ? [{ label: 'Next (Enter)', on: () => { m.idx++; m.chosen = null; fb(''); meaningDraw(); } }] : []);
  }
  /* Writing tasks: write, then compare with a model (or have Claude correct it inside Claude) */
  function writingTasks(u, box) {
    const W = DATA.writing && DATA.writing[u.id]; if (!W || !W.length) return;
    P.wr = P.wr || {};
    const h = document.createElement('h3'); h.style.cssText = 'font-size:15px;margin:14px 0 4px'; h.textContent = 'Write'; box.appendChild(h);
    W.forEach((t, i) => {
      const id = u.id + ':' + i, d = document.createElement('div'); d.className = 'wtask';
      d.innerHTML = `<div><b>${esc(t.task)}</b>${t.focus ? ` <span class="meta">— ${esc(t.focus)}</span>` : ''}</div><textarea lang="ru" rows="3" placeholder="Write in Russian (switch your keyboard to Russian)…"></textarea><div class="row" style="justify-content:flex-start"></div><div class="wout"></div>`;
      const ta = d.querySelector('textarea'), row = d.querySelector('.row'), out = d.querySelector('.wout');
      ta.value = (P.wr[id] && P.wr[id].text) || '';
      ta.addEventListener('change', () => { const had = (P.wr[id] || {}).text || ''; P.wr[id] = Object.assign(P.wr[id] || {}, { text: ta.value, day: today() }); if (ta.value.trim() && ta.value.trim() !== had.trim()) LR.log(P, 'wr:' + id, true, today()); save(); });
      row.appendChild(btn('Show model answer', 'Compare yours with a model', () => { out.innerHTML = ''; out.appendChild(line(t.model, t.model_en)); }));
      if (SAMPLE !== false && window.claude) row.appendChild(btn('Check with Claude', 'Claude corrects your text (inside Claude only)', async () => {
        if (!ta.value.trim()) return fb('Write something first.', 'bad');
        if (SAMPLE === null) { try { SAMPLE = (await claude.use('sample')) || false; } catch (e) { SAMPLE = false; } }
        if (!SAMPLE) return fb('Checking needs this page opened inside Claude.', 'bad');
        out.innerHTML = '<div class="meta">Checking…</div>';
        try {
          const r = await SAMPLE.json(`You are a kind, precise Russian teacher. Learner level about ${t.level || u.level}. Task: ${t.task}. Grammar focus: ${t.focus || u.title}.
Learner's text:
${ta.value}
Return JSON: {"corrected": "the text corrected minimally, with stress marks (U+0301) on words of 2+ syllables", "en": "English translation of the corrected text", "notes": ["each correction explained in one short English line"], "praise": "one short line on what was good"}`);
          out.innerHTML = ''; out.appendChild(line(String(r.corrected || ''), String(r.en || '')));
          const ul = document.createElement('ul'); ul.innerHTML = [].concat(r.notes || []).map(x => `<li>${esc(String(x))}</li>`).join('') + (r.praise ? `<li class="meta">${esc(String(r.praise))}</li>` : ''); out.appendChild(ul);
          P.wr[id] = Object.assign(P.wr[id] || {}, { text: ta.value, day: today(), checked: 1 }); save();
        } catch (e) { out.innerHTML = ''; fb('Could not reach Claude: ' + ((e && e.code) || 'error'), 'bad'); }
      }));
      box.appendChild(d);
    });
  }
  /* Try first: guess before the lesson, then read the explanation */
  function pretest(u) {
    const qs = DATA.pretest[u.id], st = $('stage'); showKeyboard(false); SayBar.hide();
    const T = state.gram.pt = state.gram.pt && state.gram.pt.u === u.id ? state.gram.pt : { u: u.id, i: 0, chosen: null };
    const q = qs[T.i]; st.innerHTML = '';
    if (!q) { P.pre[u.id] = today(); save(); state.gram.pt = null; return gramNotes(); }
    const box = document.createElement('div'); box.className = 'notes';
    box.innerHTML = `<h2>${esc(u.title)}</h2><div class="meta">Try first (${T.i + 1} of ${qs.length}): guess before the lesson — mistakes here help you learn it.</div>`;
    const card = document.createElement('div'); card.className = 'card'; card.innerHTML = `<div class="cy" lang="ru" style="font-size:22px">${wordSpans(stressAware(q.q))}</div>`;
    box.appendChild(card); st.appendChild(box);
    const row = document.createElement('div'); row.className = 'row opts';
    q.options.forEach((o, i) => { const b = document.createElement('button'); b.innerHTML = `<small>${i + 1}</small>&nbsp;${esc(stressAware(o))}`; b.style.fontSize = '15px'; if (T.chosen) b.className = o === q.answer ? 'ok' : (o === T.chosen ? 'bad' : ''); b.addEventListener('click', () => { if (T.chosen) return; T.chosen = o; fb((o === q.answer ? 'Good guess. ' : 'Answer: ' + stressAware(q.answer) + '. ') + (q.why || ''), o === q.answer ? 'good' : 'bad'); pretest(u); }); row.appendChild(b); });
    st.appendChild(row);
    actions(T.chosen ? [{ label: 'Next', on: () => { T.i++; T.chosen = null; fb(''); pretest(u); } }] : [{ label: 'Skip to the lesson', on: () => { P.pre[u.id] = today(); save(); fb(''); gramNotes(); } }]);
    counter('Try first');
  }
  function gramItem() { const g = state.gram; return g.items[g.idx]; }
  function gramDraw() {
    SayBar.hide();
    const g = state.gram, it = gramItem(), st = $('stage'); st.innerHTML = '';
    counter(`Correct: ${g.ok} / ${g.n}`);
    if (!it) return gramEnd();
    const card = document.createElement('div'); card.className = 'card';
    const tag = document.createElement('div'); tag.className = 'sub'; tag.style.marginTop = '0';
    tag.textContent = `${g.idx + 1} of ${g.items.length} · ` + (g.mode === 'mixed' && it._unit ? it._unit + ' · ' : '') + ({ fill: 'Fill the gap', choose: 'Choose', translate: 'Translate into Russian' }[it.type] || '');
    card.appendChild(tag);
    if (it.type === 'translate') {
      card.appendChild(line(g.checked ? it.ru || [].concat(it.answer)[0] : null, it.en, { big: true, speak: g.checked, force: true }));
    } else {
      const prompt = g.checked ? it.ru.replace(/_{2,}/, [].concat(it.answer)[0]) : it.ru;
      card.appendChild(line(prompt, it.en, { big: true, speak: g.checked, force: g.checked || !/_{2,}/.test(it.ru) }));   // no gap: the question is in the English line
      if (g.checked) { const aw = new Set(C.norm([].concat(it.answer)[0]).split(' ')); card.querySelectorAll('.line .cy span').forEach(sp => { if (aw.has(C.norm(sp.textContent))) sp.style.fontWeight = '700'; }); }   // signal only the target form
      if (it.hint && !g.checked) { const h = document.createElement('div'); h.className = 'sub'; h.lang = 'ru'; h.textContent = '(' + stressAware(it.hint) + ')'; card.appendChild(h); }
    }
    st.appendChild(card);
    if (it.type === 'choose') {
      showKeyboard(false);
      const box = document.createElement('div'); box.className = 'row opts';
      it._opts = it._opts || shuffle(it.options);
      it._opts.forEach((o, i) => {
        const b = document.createElement('button'); b.lang = 'ru';
        b.innerHTML = `<small>${i + 1}</small>&nbsp;${esc(stressAware(o))}`;
        if (g.checked) b.className = C.norm(o) === C.norm(it.answer) ? 'ok' : (g.chosen === o ? 'bad' : '');
        else if ((it._crossed || []).includes(o)) { b.className = 'bad'; b.disabled = true; }
        b.addEventListener('click', () => gramChoose(o));
        box.appendChild(b);
      });
      st.appendChild(box);
      actions(g.checked ? [...sayAction(it.ru.replace(/_{2,}/, it.answer), it.en), { label: 'Next (Enter)', on: gramNext }] : []);
    } else {
      showKeyboard(!g.checked);
      actions(g.checked ? [...sayAction(it.type === 'translate' ? [].concat(it.answer)[0] : it.ru.replace(/_{2,}/, [].concat(it.answer)[0]), it.en), { label: 'Next (Enter)', on: gramNext }]
        : [{ label: 'Check (Enter)', on: gramCheck }, { label: 'Show answer', on: () => { setInput(''); gramCheck(true); } }]);
    }
  }
  // A nudge for a wrong typed answer: what is right so far, without giving it away
  function hintFor(given, answers) {
    const a = C.norm([].concat(answers)[0]), g = C.norm(given);
    if (!g) return 'Starts with “' + a.slice(0, 2) + '…”.';
    let i = 0; while (i < a.length && a[i] === g[i]) i++;
    const aw = a.split(' '), gw = g.split(' ');
    if (aw.length !== gw.length) return `The answer has ${aw.length} word${aw.length > 1 ? 's' : ''}.`;
    const bad = aw.findIndex((w, k) => w !== gw[k]);
    const w = aw[bad], v = gw[bad] || '';
    let j = 0; while (j < w.length && w[j] === v[j]) j++;
    if (j >= Math.max(2, w.length - 3)) return `Nearly — check the ending of “${v}”.`;
    return `Word ${bad + 1} isn’t right. It starts with “${w.slice(0, Math.max(1, j + 1))}…”.`;
  }
  // Every grammar answer also feeds the spaced review: 3 first try, 2 second try, 1 missed
  function gramRecord(it, rating) {
    if (!it || !it._id) return;
    if (rating === 1) { const lg = LOG(); lg.gmiss = lg.gmiss || []; if (!lg.gmiss.includes(it._id)) lg.gmiss.push(it._id); }
    P.gcards = P.gcards || {};
    const f = C.fsrsReview || C.review;
    P.gcards[it._id] = f(P.gcards[it._id], rating, today()).card;
    LR.log(P, 'gi:' + it._id.slice(2), rating > 1, today(), ['g:' + it._id.split(':')[1]]);
  }
  function gramChoose(o) {
    const g = state.gram, it = gramItem(); if (g.checked) return;
    const ok = C.norm(o) === C.norm(it.answer);
    if (!ok && !g.tried) {   // first miss: cross it out and let them try again
      g.tried = true; it._crossed = (it._crossed || []).concat([o]);
      fb('Not quite — try again.' + (it.hint ? ' Hint: ' + stressAware(it.hint) : ''), 'bad'); gramDraw(); return;
    }
    g.chosen = o; g.checked = true; g.n++;
    gramRecord(it, ok ? (g.tried ? 2 : 3) : 1);
    if (ok && !g.tried) g.ok++;
    { const lg = LOG(); lg.dN++; if (ok) lg.dOk++; }
    fb(ok ? (g.tried ? 'Correct on the second try.' : 'Correct.') : 'Answer: ' + stressAware(it.answer), ok ? 'good' : 'bad');
    gramDraw();
    Voice.say(it.ru.replace(/_{2,}/, it.answer));
  }
  function gramCheck(giveUp) {
    const g = state.gram, it = gramItem(); if (g.checked) return;
    if (!giveUp && !state.input.trim()) { fb('Type an answer first, or tap Show answer.', 'bad'); return; }
    const ok = !giveUp && C.isCorrect(state.input, it.answer);
    if (!ok && !giveUp && !g.tried) {   // first miss: give a hint, keep the typing
      g.tried = true; fb('Not quite. ' + hintFor(state.input, it.answer) + ' Try again.', 'bad'); drawInput('wrong'); return;
    }
    g.checked = true; g.n++;
    gramRecord(it, ok ? (g.tried ? 2 : 3) : 1);
    if (ok && !g.tried) g.ok++;
    { const lg = LOG(); lg.dN++; if (ok) lg.dOk++; }
    fb(ok ? (g.tried ? 'Correct on the second try.' : 'Correct.') : 'Answer: ' + stressAware([].concat(it.answer)[0]), ok ? 'good' : 'bad');
    drawInput(ok ? 'right' : (giveUp ? '' : 'wrong'));
    gramDraw();
    Voice.say(it.type === 'translate' ? [].concat(it.answer)[0] : it.ru.replace(/_{2,}/, [].concat(it.answer)[0]));
  }
  function gramNext() { const g = state.gram; g.idx++; g.checked = false; g.chosen = null; g.tried = false; setInput(''); fb(''); gramDraw(); }
  function gramEnd() {
    const g = state.gram, u = DATA.units.units[g.unit];
    if (g.mode === 'mixed') { save(); showKeyboard(false); $('stage').innerHTML = `<div id="msg">Mixed review done: ${g.ok} of ${g.n} right first time.</div>`; fb(''); actions([{ label: 'More', on: gramMixed }]); return; }
    const pct = g.n ? Math.round(100 * g.ok / g.n) : 0;
    const rec = P.units[u.id] || { best: 0, passed: false };
    rec.best = Math.max(rec.best, pct); rec.passed = rec.passed || pct >= 80;
    P.units[u.id] = rec; save();
    showKeyboard(false);
    $('stage').innerHTML = `<div id="msg">Unit drill finished: ${pct}%. ${pct >= 80 ? 'Passed.' : 'Pass mark is 80%.'}</div>`;
    fb('');
    const nextU = g.unit + 1 < DATA.units.units.length;
    actions([{ label: 'Drill again', on: gramStart }, { label: 'Back to notes', on: () => { g.part = 'notes'; renderGrammar(); } }]
      .concat(nextU && pct >= 80 ? [{ label: 'Next unit', on: () => { g.unit++; g.part = 'notes'; saveUI(); renderGrammar(); } }] : []));
  }

  /* ================= Mode: Ear training (high-variability perception) ================= */
  function renderEar() {
    const E = state.ear = state.ear || { set: 0 };
    if (!DATA.ear) { ctx([]); return msg('The ear-training sets did not load.'); }
    ctx([select('', DATA.ear.sets.map((x, i) => [i, x.title + (P.ear && P.ear[x.id] ? ` (${P.ear[x.id].ok}/${P.ear[x.id].n})` : '')]), E.set, v => { E.set = +v; renderEar(); })]);
    tools([]); showKeyboard(false);
    E.items = shuffle(DATA.ear.sets[E.set].items); E.idx = 0; E.ok = 0; E.chosen = null;
    earDraw(); if (state.started) earPlay();
  }
  // A different voice each time (high-variability training)
  async function earPlay() { const E = state.ear, it = E.items[E.idx]; if (!it) return; if (!Clips.done) { await Clips.init(); if (state.ear !== E || E.items[E.idx] !== it) return; } const vs = Clips.extraVoices().filter(v => Clips.pick(it.ru, v, true) === v); Voice.lastKey = ''; Voice.say(it.ru, null, null, { keepStress: true, voices: [vs.length ? vs[Math.floor(Math.random() * vs.length)] : null] }); }
  function earDraw() {
    const E = state.ear, set = DATA.ear.sets[E.set], it = E.items[E.idx], st = $('stage'); st.innerHTML = '';
    counter(`Right: ${E.ok} / ${E.idx + (E.chosen ? 1 : 0)}`);
    if (!it) { st.innerHTML = `<div id="msg">Set done: ${E.ok} of ${E.items.length}. Short, regular sessions work best (about 10 minutes).</div>`; actions([{ label: 'Again', on: renderEar }]); return; }
    if (E.idx === 0 && set.explain) { const e = document.createElement('div'); e.className = 'notes'; e.innerHTML = '<ul>' + [].concat(set.explain).map(x => `<li>${esc(stressAware(x))}</li>`).join('') + '</ul>'; st.appendChild(e); }
    const card = document.createElement('div'); card.className = 'card';
    card.innerHTML = `<div class="sub" style="margin-top:0">Which word did you hear?</div>`;
    const row = document.createElement('div'); row.className = 'row opts';
    it.opts.forEach((o, i) => {
      const b = document.createElement('button'); b.lang = 'ru'; b.style.fontSize = '24px'; b.innerHTML = `<small>${i + 1}</small>&nbsp;${esc(o)}`;
      if (E.chosen) b.className = o === it.ru ? 'ok' : (o === E.chosen ? 'bad' : '');
      b.addEventListener('click', () => {
        if (E.chosen) { Voice.lastKey = ''; Voice.say(o, null, null, { keepStress: true }); return; }   // after answering, tap either to compare
        E.chosen = o; const ok = o === it.ru; if (ok) E.ok++;
        P.ear = P.ear || {}; const r = P.ear[set.id] = P.ear[set.id] || { ok: 0, n: 0 }; r.n++; if (ok) r.ok++; LR.log(P, 'snd:' + set.id, ok, today()); save();
        fb(ok ? 'Right.' : 'It was ' + it.ru + (it.en ? ' (' + it.en + ')' : '') + '. Tap each word to compare.', ok ? 'good' : 'bad');
        earDraw();
      });
      row.appendChild(b);
    });
    card.appendChild(row); st.appendChild(card);
    if (E.chosen && it.en) { const m = document.createElement('div'); m.className = 'meta'; m.style.textAlign = 'center'; m.textContent = it.en; st.appendChild(m); }
    actions([{ html: ICON.spk + ' Replay', on: earPlay }].concat(E.chosen ? [{ label: 'Next (Enter)', on: () => { E.idx++; E.chosen = null; fb(''); earDraw(); earPlay(); } }] : []));
  }

  /* ================= Mode: Tutor (scripted conversations; free chat on this device) ================= */
  const LV_RANK = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4 };
  async function renderPractice() {
    showKeyboard(false);
    if (!DATA.dialogues) {
      msg('Loading the tutor…'); DATA.dialogues = await loadJSON('data/dialogues.json');
      if (state.mode !== 'practice') return;
      if (!DATA.dialogues) return msg('The tutor could not be loaded. Check your connection and try again.');
    }
    const I = DATA.dialogues.items; P.tutorDone = P.tutorDone || {};
    const lvl = currentLevel(levelStats()).replace('+', '');
    const T = state.tut = state.tut || { i: Math.max(0, I.findIndex(x => x.level === lvl && !P.tutorDone[x.id])), step: 0, log: [], tries: 0, first: 0, help: false };
    const opts = ['A1', 'A2', 'B1', 'B2', 'C1'].map(l => ({ label: l, group: I.map((x, i) => [i, x]).filter(([, x]) => x.level === l).map(([i, x]) => [i, `${x.title}${P.tutorDone[x.id] ? ' [x]' : ''}`]) })).filter(g => g.group.length);
    ctx([select('', opts, T.i, v => { state.tut = { i: +v, step: 0, log: [], tries: 0, first: 0, help: false }; render(); })]);
    tools([btn('Chat on this device &gt;', 'Open conversation with the chat model on this device', () => { FreeChat.sc = null; setMode('freechat'); }), btn('Role-play &gt;', 'Act out a situation with the chat model on this device', () => setMode('roleplay'))]);
    const d = I[T.i], turns = d.turns, st = $('stage'); st.innerHTML = '';
    if (!T.log.length) T.log.push({ who: 'bot', ru: turns[0].bot.ru, en: turns[0].bot.en, speak: true });
    const head = document.createElement('div'); head.className = 'notes';
    head.innerHTML = `<h2>${esc(d.title)}</h2><div class="meta">${esc(d.level)} · You talk to ${esc(d.role)}.</div><div class="wpNote"><b>Your task:</b> ${esc(d.goal)}</div>`;
    st.appendChild(head);
    const chat = document.createElement('div'); chat.className = 'chat'; chat.id = 'tutChat';
    T.log.forEach(m => {
      if (m.note) { const f = document.createElement('div'); f.className = 'fix'; f.innerHTML = m.note; chat.appendChild(f); return; }
      const el = line(m.ru, m.en); el.classList.add(m.who === 'bot' ? 'bot' : 'me'); chat.appendChild(el);
    });
    st.appendChild(chat);
    const cur = turns[T.step];
    const done = !cur || !cur.hint;
    if (done) {
      // finished: the last tutor line has been shown
      if (!P.tutorDone[d.id]) { P.tutorDone[d.id] = today(); save(); }
      const asks = turns.filter(t => t.hint).length;
      const end = document.createElement('div'); end.className = 'notes';
      end.innerHTML = `<h2>Done</h2><div class="meta">Right first time: ${T.first} of ${asks}. Phrases from this conversation (tap to hear):</div>`;
      const wl = document.createElement('div'); wl.className = 'wlist';
      turns.filter(t => t.hint).forEach(t => wl.appendChild(line(t.say[0].ru.replace(/\{(name|place|any)\}/g, '…'), t.say[0].en.replace(/\{(name|place|any)\}/g, '…'))));
      end.appendChild(wl); st.appendChild(end);
      const nxt = I.findIndex((x, i) => i !== T.i && !P.tutorDone[x.id] && LV_RANK[x.level] >= LV_RANK[d.level]);
      actions([{ label: 'Practise again', on: () => { state.tut = { i: T.i, step: 0, log: [], tries: 0, first: 0, help: false }; render(); } }]
        .concat(nxt >= 0 ? [{ label: 'Next: ' + I[nxt].title, on: () => { state.tut = { i: nxt, step: 0, log: [], tries: 0, first: 0, help: false }; render(); } }] : []));
      counter(`${Object.keys(P.tutorDone).length} / ${I.length} done`);
      speakLast(T); chat.lastChild && chat.lastChild.scrollIntoView({ block: 'nearest' });
      return;
    }
    const card = document.createElement('div'); card.className = 'notes'; card.id = 'tutTurn';
    card.innerHTML = `<div class="wpLab">Your turn</div><div>${esc(cur.hint)}</div>`;
    if (T.help || T.tries >= 2) { const wl = document.createElement('div'); wl.className = 'wlist'; cur.say.forEach(a => wl.appendChild(line(a.ru.replace(/\{(name|place|any)\}/g, '…'), a.en.replace(/\{(name|place|any)\}/g, '…')))); card.appendChild(wl); }
    const form = document.createElement('form'); form.className = 'say';
    form.innerHTML = '<input id="tutIn" lang="ru" autocomplete="off" placeholder="Answer in Russian' + (Ear.available() ? ' (type or tap the mic)' : '') + '…"><button type="submit">Send</button>';
    form.addEventListener('submit', e => { e.preventDefault(); const t = $('tutIn').value.trim(); if (t) tutorAnswer(t); });
    st.appendChild(card);
    actions((Ear.available() ? [{ html: ICON.mic + ' Speak', cls: 'micb', on: () => Ear.start({ state: () => fb('Listening…'), partial: t => { $('tutIn').value = t; }, final: a => { $('tutIn').value = a[0]; }, end: err => { fb(''); if (!err && $('tutIn').value.trim()) tutorAnswer($('tutIn').value.trim()); else if (err) fb(earMsg(err), 'bad'); } }) }] : [])
      .concat([{ label: T.help ? 'Hide help' : 'Help', on: () => { T.help = !T.help; render(); } },
        { label: 'Skip', on: () => { T.log.push({ who: 'me', ru: cur.say[0].ru.replace(/\{(name|place|any)\}/g, '…'), en: '(skipped) ' + cur.say[0].en }); tutorNext(T, turns); } },
        { label: 'Start over', on: () => { state.tut = { i: T.i, step: 0, log: [], tries: 0, first: 0, help: false }; render(); } }]));
    counter(`${Object.keys(P.tutorDone).length} / ${I.length} done`);
    speakLast(T);
    $('actions').prepend(form); card.scrollIntoView({ block: 'nearest' });
  }
  function speakLast(T) { const m = T.log.filter(x => !x.note).slice(-1)[0]; if (m && m.who === 'bot' && m.speak) { m.speak = false; Voice.say(m.ru); } }
  function tutorNext(T, turns) {
    T.step++; T.tries = 0; T.help = false;
    const nb = turns[T.step]; if (nb) T.log.push({ who: 'bot', ru: nb.bot.ru, en: nb.bot.en, speak: true });
    render();
  }
  function tutorAnswer(text) {
    const T = state.tut, d = DATA.dialogues.items[T.i], turns = d.turns, cur = turns[T.step];
    const r = C.tutorMatch(text, cur);   // Latin letters, typos and word order are handled in core
    const model = cur.say[r.best] || cur.say[0];
    const shown = /[a-z]/i.test(text) && r.why !== 'english' && C.latinToCyrillic ? C.latinToCyrillic(text) : text;   // a Latin-letter reply appears once, in Cyrillic
    T.log.push({ who: 'me', ru: shown, en: '' });
    LR.log(P, 'tut:' + (d.id || T.i) + ':' + T.step, r.ok, today()); save();
    if (r.ok) {
      if (!T.tries) T.first++;
      const slot = /\{(name|place|any)\}/.test(model.ru);
      if (r.cov < 1 || (!slot && C.norm(text) !== C.norm(model.ru))) T.log.push({ note: '[x] Good. A natural way to say it: <b lang="ru">' + esc(C.stripStress(model.ru).replace(/\{(name|place|any)\}/g, '…')) + '</b>' });
      tutorNext(T, turns); return;
    }
    T.tries++;
    const hint = esc(cur.hint);
    const why = { english: 'Answer in Russian (Latin letters are fine).', echo: 'That’s their line — reply to it.', negation: 'Check the meaning: ' + hint, other: 'That answers a different question: ' + hint }[r.why] || 'Not quite. Try again: ' + hint;
    let note = why;
    if (T.tries === 1) {   // for the second try: name one word the answer needs
      const stem = (r.missing || [])[0], ws = C.stripStress(model.ru).replace(/\{(name|place|any)\}/g, ' ').split(/\s+/).filter(Boolean);
      const w = stem ? ws.find(x => C.norm(x).startsWith(C.norm(stem))) : null;
      if (w) note += ' Try using <b lang="ru">' + esc(w.replace(/[.,!?;:«»"]/g, '')) + '</b>.';
    } else if (T.tries >= 2) note = why + ' Here are some answers that work: pick one and answer.';
    T.log.push({ note });
    render();
  }

  /* Free chat with a small language model that runs inside the browser (WebGPU). Nothing leaves the device after the download. */
  const FreeChat = {
    engine: null, loading: null, model: null, msgs: [], busy: false, f16: null,
    // Which model to run: the medium one everywhere. It lists Russian among its languages; the small one lists only English.
    MODELS: [
      ['Qwen2.5-1.5B-Instruct-q4f16_1-MLC', 'Medium: about 1 GB', true, 'about 1 GB'],
      ['Qwen2.5-3B-Instruct-q4f16_1-MLC', 'Large: about 2 GB, computers', true, 'about 2 GB'],
      ['gemma3-1b-it-q4f16_1-MLC', 'Small: about 0.7 GB, weaker Russian', true, 'about 0.7 GB'],
      ['Qwen2.5-1.5B-Instruct-q4f32_1-MLC', 'Medium: about 1 GB', false, 'about 1 GB'],   // the last two are for graphics chips without 16-bit support
      ['Qwen2.5-0.5B-Instruct-q4f32_1-MLC', 'Small: about 0.6 GB, weaker Russian', false, 'about 0.6 GB'],
    ],
    async checkF16() { if (this.f16 === null) { try { const a = await navigator.gpu.requestAdapter(); this.f16 = !!(a && a.features.has('shader-f16')); } catch (e) { this.f16 = false; } } return this.f16; },
    fits() { return this.MODELS.filter(m => m[2] === (this.f16 !== false)); },
    pick() { const u = store.get('ui', {}).fcModel, L = this.fits(); return (L.find(m => m[0] === u) || L[0])[0]; },
    small() { const L = this.fits(); return L[L.length - 1][0]; },
    choose(id) {
      const u = store.get('ui', {}); u.fcModel = id; store.set('ui', u);
      if (this.engine && this.model !== id) { const e = this.engine; this.engine = this.loading = null; try { Promise.resolve(e.unload()).catch(() => {}); } catch (x) {} }   // free the old one's memory; the next chat opens the new one
    },
    size(id) { return this.MODELS.find(m => m[0] === (id || this.pick()))[3]; },
    // which models are saved in this browser, and removing one that is no longer used
    async files(id) { const out = []; try { for (const n of await caches.keys()) if (/^webllm\//.test(n)) { const c = await caches.open(n); for (const q of await c.keys()) if (q.url.includes('/' + id + '/')) out.push([c, q]); } } catch (e) {} return out; },
    async saved(id) { return (await this.files(id)).length > 3; },
    async remove(id) { for (const [c, q] of await this.files(id)) await c.delete(q); },
    about: `<h2>About the Chat model</h2>
      <h3>What it is</h3><p>Qwen2.5 1.5B, a small open AI language model made by the Qwen team at Alibaba. “1.5B” means about 1.5 billion numbers that were set during training. That is tiny next to the models behind the big chat services, which is why it fits on a phone.</p>
      <h3>What it learned from</h3><p>A very large amount of text: up to 18 trillion tokens (word pieces) for this family of models, with extra weight on general knowledge, code and mathematics. It was then trained further to follow instructions. Its makers list Russian among more than 29 languages. They have not published a full list of the texts.</p>
      <h3>How it works</h3><p>It guesses the next piece of a word, again and again, from patterns in that text. It has no dictionary or grammar book inside it, and it does not look things up.</p>
      <h3>How this app uses it</h3><p>It runs inside your browser, on your device’s graphics chip. Each time you write, it is given a short instruction (your level, speak Russian, keep it to one or two sentences) and up to 12 recent messages. Nothing you say leaves the device, and it does not learn from your chats. A new chat starts from nothing.</p>
      <h3>What to watch for</h3><p>It can make mistakes in Russian and miss yours, and it can state wrong facts with confidence. Use it for relaxed practice. For checked sentences and corrections, use the Tutor: that is written by hand and does not use this model.</p>
      <h3>The other sizes</h3><p>Large is the same family with 3 billion numbers: better Russian, but it needs a computer. Small is Gemma 3 1B by Google: a lighter download, but officially English only.</p>
      <p class="meta">Read more from the makers: <a href="https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct" target="_blank" rel="noopener">Qwen2.5 1.5B</a>, <a href="https://ai.google.dev/gemma/docs/core/model_card_3" target="_blank" rel="noopener">Gemma 3</a></p>`,
    supported() { return !!navigator.gpu; },
    sc: null,   // a role-play scenario, when one is chosen
    system(lvl) {
      const sc = this.sc;
      if (sc) return `Role-play in Russian with an English-speaking learner at about CEFR ${lvl}. You are ${sc.role}. The learner's task: ${sc.goal}. Stay in role and speak Russian only, 1-2 short sentences at a time, with words simple enough for ${lvl}. If the learner makes a mistake, repeat their idea back correctly in your reply. If they write English, give them the Russian phrase they need in one short line. When the task is done, say so and give two short tips in English.`;
      return `You are a friendly Russian conversation partner for an English-speaking learner at about CEFR ${lvl}. Speak Russian only, in 1-2 short sentences, using simple words for ${lvl}. Ask one question at a time about everyday topics. If the learner makes a mistake, repeat their idea back correctly in your reply. If they write English, give them the Russian phrase they need in one short line, then continue in Russian.`;
    },
    async load(onProgress) {
      if (this.engine) return this.engine;
      if (!this.loading) this.loading = (async () => {
        // the chat program is part of this site (lib/web-llm.js); only the model itself downloads from the model host
        const webllm = await import(STANDALONE ? new URL('lib/web-llm.js', location.href).href : 'https://esm.run/@mlc-ai/web-llm');
        await this.checkF16(); this.model = this.pick();
        this.engine = await webllm.CreateMLCEngine(this.model, { initProgressCallback: p => onProgress && onProgress(p) });
        return this.engine;
      })().catch(e => { this.loading = null; throw e; });
      return this.loading;
    },
    async reply(lvl) {
      const hist = this.msgs.slice(-12); while (hist.length && hist[0].role !== 'assistant') hist.shift();
      const messages = [{ role: 'user', content: this.system(lvl) + '\n\nStart the conversation now, in Russian.' }].concat(hist);
      const r = await this.engine.chat.completions.create({ messages, temperature: 0.6, max_tokens: 120 });
      return (r.choices[0].message.content || '').trim();
    },
  };
  // A note in the same pop-up as the dictionary
  function openNote(html) { const b = $('wpBody'); b.innerHTML = `<div class="notes note-pop">${html}</div>`; $('wordPop').classList.remove('hide'); b.parentElement.scrollTop = 0; $('wpClose').focus({ preventScroll: true }); }
  const aboutChat = () => { const b = btn('*', 'About the Chat model', () => openNote(FreeChat.about)); b.classList.add('ast'); b.setAttribute('aria-label', 'About the Chat model'); return b; };
  { const u = store.get('ui', {}); if (!u.fcMedium) { u.fcMedium = 1; delete u.fcModel; store.set('ui', u); } }   // Dec 2026: everyone moves to the medium model once
  // The same choice in Settings, filled in each time the menu opens
  async function chatSetting() {
    const el = $('chatSet'); if (!el) return;
    if (!FreeChat.supported()) { el.innerHTML = '<div class="note">This browser cannot run the Chat model. The Tutor works everywhere.</div>'; return; }
    await FreeChat.checkF16(); el.innerHTML = '';
    const row = document.createElement('div'); row.className = 'chatRow'; el.appendChild(row);
    const l = select('', FreeChat.fits().map(m => [m[0], m[1]]), FreeChat.pick(), v => { FreeChat.choose(v); chatSetting(); if (state.mode === 'freechat') render(); }), sel = l.querySelector('select');
    sel.setAttribute('aria-label', 'Chat model'); row.append(l, aboutChat());
    const n = document.createElement('div'); n.className = 'note'; el.appendChild(n);
    if (FreeChat.loading && !FreeChat.engine) { sel.disabled = true; n.textContent = 'Loading now. You can change it once it has opened.'; return; }
    const id = FreeChat.pick(), y = await FreeChat.saved(id); n.textContent = y ? 'Saved in this browser.' : `Downloads (${FreeChat.size()}) when you start it in Chat.`;
  }
  function renderFreeChat() {
    showKeyboard(false);
    tools([btn('&lt; Tutor', 'Back to the scripted tutor', () => setMode('practice'))]); ctx([]);
    const lvl = currentLevel(levelStats()), st = $('stage'); st.innerHTML = '';
    const head = document.createElement('div'); head.className = 'notes';
    head.innerHTML = `<h2>${FreeChat.sc ? 'Role-play: ' + esc(FreeChat.sc.title) : 'Chat on this device'} </h2><div class="meta">A small AI model runs inside this browser. No limits, and nothing you say leaves the device. Its Russian can be wrong. Tap * for more about it.</div>`;
    head.firstChild.appendChild(aboutChat());
    st.appendChild(head);
    if (!FreeChat.supported()) { const n = document.createElement('div'); n.className = 'meta'; n.textContent = 'This browser has no WebGPU, so the on-device model cannot run here. Update to iOS 26+ (Safari) or use Chrome on Android or a computer. The scripted tutor works everywhere.'; st.appendChild(n); actions([]); counter(''); return; }
    const chat = document.createElement('div'); chat.className = 'chat';
    if (!FreeChat.msgs.length) FreeChat.msgs.push({ role: 'assistant', content: 'Привет! Давай поговорим по-русски. Как у тебя дела?' });
    FreeChat.msgs.forEach(m => { const el = line(m.content, ''); el.classList.add(m.role === 'assistant' ? 'bot' : 'me'); chat.appendChild(el); });
    st.appendChild(chat);
    if (!FreeChat.engine) {
      const cur = FreeChat.pick();
      if (!FreeChat.loading) st.appendChild(select('Model', FreeChat.fits().map(m => [m[0], m[1]]), cur, v => { FreeChat.choose(v); render(); }));
      if (FreeChat.f16 === null) FreeChat.checkF16().then(() => { if (state.mode === 'freechat' && !FreeChat.loading) render(); });
      const b = document.createElement('div'); b.className = 'meta'; b.id = 'fcProg'; b.textContent = FreeChat.loading ? 'Loading…' : `Downloads once (${FreeChat.size()}), then stays in this browser. Use Wi-Fi.`; st.appendChild(b);
      const go = async () => {
        if (FreeChat.loading) return;
        const p = FreeChat.load(p => { const e = $('fcProg'); if (e) e.innerHTML = `<span class="tb">${asciiBar(p.progress || 0)}</span><br>${esc(/cache/i.test(p.text || '') ? 'Opening the saved model' : /shader|GPU/i.test(p.text || '') ? 'Getting it ready' : 'Downloading the model')}`; });
        render();
        try { await p; if (state.mode === 'freechat') render(); }
        catch (e) {
          Diag.log('chat model: ' + ((e && e.message) || e));
          if (state.mode !== 'freechat') return; render();
          const small = FreeChat.small();
          if (FreeChat.pick() === small) return fb('The model could not start on this device. The Tutor works everywhere.', 'bad');
          fb('This model could not start. The connection may have dropped, or it may need more memory than this device has.', 'bad');
          $('actions').appendChild(btn('Use the small one', FreeChat.size(small) + ', weaker Russian', () => { FreeChat.choose(small); go(); }));
        }
      };
      actions([{ label: FreeChat.loading ? 'Loading…' : 'Download and start', on: go }]);
      FreeChat.saved(cur).then(y => { if (!y || FreeChat.loading || !b.isConnected) return; b.textContent = 'Saved in this browser: no download needed.'; const a = $('actions').querySelector('button'); if (a) a.textContent = 'Start'; });
      FreeChat.MODELS.filter(m => m[0] !== cur).forEach(m => FreeChat.saved(m[0]).then(y => {   // an unused model takes up room: offer to clear it
        if (!y || FreeChat.loading || !b.isConnected) return;
        const d = document.createElement('div'); d.className = 'meta'; d.textContent = `The ${m[1].split(':')[0].toLowerCase()} model is also saved here (${m[3]}). `;
        d.appendChild(btn('Remove it', 'Free the space', async () => { await FreeChat.remove(m[0]); d.textContent = 'Removed.'; })); b.after(d);
      }));
      counter(''); return;
    }
    const form = document.createElement('form'); form.className = 'say';
    form.innerHTML = '<input id="fcIn" lang="ru" autocomplete="off" placeholder="Write in Russian' + (Ear.available() ? ' (or tap the mic)' : '') + '…"><button type="submit">Send</button>';
    const send = async t => {
      if (FreeChat.busy) return; FreeChat.busy = true; FreeChat.msgs.push({ role: 'user', content: t }); LR.log(P, 'chat:' + today(), true, today()); save(); render(); fb('…');
      try { const a = await FreeChat.reply(lvl); FreeChat.msgs.push({ role: 'assistant', content: a }); fb(''); }
      catch (e) { fb('The model stopped: ' + ((e && e.message) || e), 'bad'); }
      FreeChat.busy = false; if (state.mode === 'freechat') { render(); const last = FreeChat.msgs[FreeChat.msgs.length - 1]; if (last.role === 'assistant') Voice.say(last.content); }
    };
    form.addEventListener('submit', e => { e.preventDefault(); const t = $('fcIn').value.trim(); if (t) send(t); });
    actions((Ear.available() ? [{ html: ICON.mic + ' Speak', cls: 'micb', on: () => Ear.start({ state: () => fb('Listening…'), partial: t => { $('fcIn').value = t; }, final: a => { $('fcIn').value = a[0]; }, end: err => { fb(''); if (!err && $('fcIn').value.trim()) send($('fcIn').value.trim()); else if (err) fb(earMsg(err), 'bad'); } }) }] : [])
      .concat([{ label: 'New chat', on: () => { FreeChat.msgs = []; render(); } }]));
    $('actions').prepend(form); counter(''); chat.lastChild && chat.lastChild.scrollIntoView({ block: 'nearest' });
  }

  /* ================= Role-play prompt: take a scenario into Claude ================= */
  let SAMPLE = null;   // Claude sampling, used by the writing check when the page runs inside Claude
  // Not a core mode: reached from Speaking. Builds a prompt at the learner's level to paste into a Claude chat.

  function renderRoleplay() {
    showKeyboard(false); tools([]); fb('');
    if (!DATA.roleplays) { ctx([]); return msg('The role-play scenarios did not load.'); }
    const I = DATA.roleplays.items, lvl = currentLevel(levelStats()), base = lvl.replace('+', '');
    const R = state.rp = state.rp || { i: Math.max(0, I.findIndex(x => x.level === base)) };
    const opts = I.map((x, i) => [String(i), `${x.level} · ${x.title}`]); if (R.i < 0) R.i = 0;
    ctx([select('', opts, String(R.i), v => { R.i = +v; renderRoleplay(); })]);
    const sc = R.i >= 0 ? I[R.i] : null, st = $('stage'); st.innerHTML = '';
    const box = document.createElement('div'); box.className = 'notes';
    box.innerHTML = `<h2>Role-play</h2><div class="meta">Your level here: about ${esc(lvl)}. The chat model on this device plays the other person; nothing leaves the phone.</div>` +
      (sc ? `<h2 style="margin-top:12px">${esc(sc.title)}</h2><div class="meta">${esc(sc.level)} · You talk to ${esc(sc.role)}.</div><div class="wpNote"><b>Your task:</b> ${esc(sc.goal)}</div><ul class="checks">${sc.success.map(x => `<li>[ ] ${esc(x)}</li>`).join('')}</ul>` : '');
    if (sc && sc.targets && sc.targets.length) { const h = document.createElement('div'); h.className = 'wpLab'; h.textContent = 'Useful phrases (tap to hear)'; box.appendChild(h); const wl = document.createElement('div'); wl.className = 'wlist'; sc.targets.forEach(t => wl.appendChild(line(t.ru, t.en))); box.appendChild(wl); }
    st.appendChild(box);
    counter('');
    actions([{ label: 'Start the role-play', on: () => { FreeChat.sc = sc; FreeChat.msgs = []; setMode('freechat'); } },
      { label: 'Back to Tutor', on: () => setMode('practice') }]);
  }

  /* Native human recordings (LibriVox) for a literary text, if any */
  function nativeBox(item) {
    if (!DATA.native) return null;
    const hay = (item.title || '') + ' ' + (item.source || '');
    const w = DATA.native.works.find(x => x.match.some(m => hay.includes(m)));
    if (!w) return null;
    const d = document.createElement('div'); d.className = 'native';
    d.innerHTML = `<div><b>Native recording</b> — ${esc(w.title)}, read by ${esc(w.reader)} <span class="meta">(${esc(w.license)}; whole chapters)</span></div>`;
    const row = document.createElement('div'); row.className = 'row'; row.style.justifyContent = 'flex-start';
    if (STANDALONE) {
      const sel = document.createElement('select'); sel.innerHTML = w.parts.map((p, i) => `<option value="${i}">${esc(p[0])}</option>`).join('');
      const au = document.createElement('audio'); au.controls = true; au.preload = 'none'; au.src = w.parts[0][1]; au.style.maxWidth = '100%';
      sel.addEventListener('change', () => { au.src = w.parts[+sel.value][1]; au.play().catch(() => {}); });
      row.appendChild(sel); d.appendChild(row); d.appendChild(au);
    } else {
      w.parts.forEach(p => { const a = document.createElement('a'); a.href = p[1]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = p[0]; row.appendChild(a); });
      d.appendChild(row);
    }
    return d;
  }

  /* ================= Mode: Graded reading ================= */
  function renderReading() {
    const R = state.read = state.read || { item: (store.get('ui', {}).read ?? -1) };
    if (lazyGate('reading', 'reading', renderReading, 'the reading texts')) return;
    const I = DATA.reading.items;
    if (R.suggest) { R.suggest = false; const sg = readingSuggest(R.free); if (sg != null) R.item = sg; }
    if (R.item < 0) { const lv0 = currentLevel(levelStats()).replace('+', ''); R.item = Math.max(0, I.findIndex(x => x.level === lv0 && !(P.read || {})[x.id])); }
    R.item = Math.min(R.item, I.length - 1);
    P.read = P.read || {};
    const LV_ORDER = ['A1', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1', 'C2'];
    const lv = [...new Set(I.map(x => x.level))].sort((a, b) => LV_ORDER.indexOf(a) - LV_ORDER.indexOf(b));
    const opts = lv.map(l => ({ label: l, group: I.map((x, i) => [i, x]).filter(([, x]) => x.level === l).map(([i, x]) => { const c = coverage(x); return [i, `${x.title}${P.read[x.id] ? ' [x]' : ''}${c != null ? ` · ${c}% known` : ''}`]; }) }));
    const sugg = (() => { let best = null; I.forEach((x, i) => { if (P.read[x.id]) return; const c = coverage(x); if (c == null) return; const d = Math.abs(c - 96); if (!best || d < best.d) best = { i, d, c }; }); return best; })();
    ctx([select('', opts, R.item, v => { R.item = +v; const u = store.get('ui', {}); u.read = R.item; store.set('ui', u); renderReading(); }),
      sugg ? btn('Suggest next', `Unread text where you know about ${sugg.c}% of the words (aim: 95–98%)`, () => { R.item = sugg.i; renderReading(); }) : null,
      btn(R.free ? 'Easy reading: on' : 'Easy reading', 'Easy texts with no questions, just reading (' + (P.wordsRead || 0) + ' words read so far)', () => { R.free = !R.free; R.id = null; if (R.free) { const f = readingSuggest(true); if (f != null) R.item = f; } renderReading(); })]);
    const it = I[R.item]; showKeyboard(false); fb('');
    if (R.id !== it.id) Object.assign(R, { id: it.id, phase: (P.read[it.id] || R.free) ? 'read' : 'pre', page: 0, pre: null, cz: null });
    const easy = /^A/.test(it.level), PER = 4, pages = easy ? Math.ceil(it.lines.length / PER) : 1;
    const shown = easy ? it.lines.slice(R.page * PER, R.page * PER + PER) : it.lines;
    const highlight = i => document.querySelectorAll('#stage .reader .line').forEach((el, j) => el.classList.toggle('now', j === i));
    tools(R.phase !== 'read' ? [] : [
      btn(ICON.play + ' Read to me', 'Play the lines; each lights up as it is read', () => Voice.say(shown.map(l => l.ru), i => { highlight(i); SayBar.set(shown[i].ru, shown[i].en); })),
      ...(SET.mute ? [] : [btn('Listen, repeat', 'Each line, then a pause to say it yourself', () => shadowRun(shown, 0))]),
      btn(ICON.stop + ' Stop', 'Stop', () => { R.shadow = false; Voice.stop(); })]);
    const st = $('stage'); st.innerHTML = '';
    const box = document.createElement('div'); box.className = 'notes reading';
    const c = coverage(it);
    box.innerHTML = `<h2>${esc(it.title)}</h2><div class="meta">${esc(it.level)} · ${esc(it.source || '')}${c != null ? ` · you know about ${c}% of the words` : ''}</div>`;
    if (R.phase === 'pre') {   // key words first, guessed before reading
      const kw = R.pre = R.pre || keyWords(it, 4).map(w => ({ w, opts: glossOpts(w), pick: null }));
      if (!kw.length) { R.phase = 'read'; return renderReading(); }
      box.insertAdjacentHTML('beforeend', '<div class="meta">Before you read: guess what these key words mean. Wrong guesses are fine; they help the text stick.</div>');
      kw.forEach(k => {
        const d = document.createElement('div'); d.className = 'card';
        d.innerHTML = `<div class="cy" lang="ru">${esc(show(k.w.ru))}</div>`;
        d.querySelector('.cy').addEventListener('click', () => { Voice.lastKey = ''; Voice.say(k.w.ru); });
        const row = document.createElement('div'); row.className = 'row opts';
        k.opts.forEach(o => { const b = btn(esc(o), 'Your guess', () => { if (k.pick) return; k.pick = o; if (!P.cards[k.w.id]) P.cards[k.w.id] = Object.assign(C.newCard(), { due: today() }); save(); renderReading(); }); if (k.pick) b.className = o === k.w.en ? 'ok' : (o === k.pick ? 'bad' : ''); row.appendChild(b); });
        d.appendChild(row); box.appendChild(d);
      });
      st.appendChild(box); counter('Key words');
      actions([{ label: 'Start reading', on: () => { R.phase = 'read'; renderReading(); } }]);
      return;
    }
    if (R.phase === 'recall') {   // after reading: fill the gaps from memory, then an optional summary
      const cz = R.cz = R.cz || clozeItems(it, 4);
      box.insertAdjacentHTML('beforeend', '<div class="meta">From memory: which word fills each gap?</div>');
      cz.forEach(q => {
        const d = document.createElement('div'); d.className = 'card';
        d.innerHTML = `<div class="cy" lang="ru" style="font-size:19px">${esc(show(q.gap))}</div>`;
        const row = document.createElement('div'); row.className = 'row opts';
        q.opts.forEach(o => { const b = btn(esc(show(o)), 'Choose', () => { if (q.pick) return; q.pick = o; LR.log(P, 'rd:' + it.id, o === q.ans, today()); save(); renderReading(); }); b.lang = 'ru'; if (q.pick) b.className = o === q.ans ? 'ok' : (o === q.pick ? 'bad' : ''); row.appendChild(b); });
        d.appendChild(row); box.appendChild(d);
      });
      const sm = document.createElement('div'); sm.className = 'planrow';
      sm.innerHTML = '<span>In one line (optional): what was it about?</span><input id="rdSum" maxlength="200" style="flex:1;max-width:none">';
      box.appendChild(sm); st.appendChild(box);
      P.sum = P.sum || {}; $('rdSum').value = P.sum[it.id] || '';
      $('rdSum').addEventListener('change', () => { P.sum[it.id] = $('rdSum').value.trim(); save(); });
      counter(`${cz.filter(q => q.pick === q.ans).length} / ${cz.length}`);
      actions([{ label: 'Done', on: () => finishText(it, I, R) }, { label: 'Read it again', on: () => { R.phase = 'read'; R.page = 0; renderReading(); } }]);
      return;
    }
    box.insertAdjacentHTML('beforeend', `<div class="meta">${R.free ? 'Easy reading: just read; no questions.' : 'Read for meaning first. Tap a word for its card; tap a line to hear it and see its translation.'}${pages > 1 ? ` Page ${R.page + 1} of ${pages}.` : ''}</div>`);
    if (R.page === 0) { const nb = nativeBox(it); if (nb) box.appendChild(nb); }
    const rd = document.createElement('div'); rd.className = 'reader';
    shown.forEach(l => { const el = line(l.ru, l.en); el.addEventListener('click', () => SayBar.set(l.ru, l.en)); rd.appendChild(el); });
    box.appendChild(rd); st.appendChild(box); Clips.warm(shown.map(l => l.ru));
    sayAction(shown[0].ru, shown[0].en);
    counter(`${Object.keys(P.read).length} / ${I.length} read`);
    const done = () => { if (R.free) return finishText(it, I, R); R.phase = 'recall'; renderReading(); };
    actions(R.page < pages - 1 ? [{ label: 'Next page', on: () => { R.page++; renderReading(); } }].concat(R.page ? [{ label: 'Back', on: () => { R.page--; renderReading(); } }] : [])
      : (R.page ? [{ label: 'Back', on: () => { R.page--; renderReading(); } }] : []).concat([{ label: 'Finished reading', on: done }]));
  }
  function finishText(it, I, R) {
    P.read[it.id] = today(); P.wordsRead = (P.wordsRead || 0) + (it.words || 0); LR.log(P, 'read:' + it.id, true, today()); save();
    const sg = readingSuggest(R.free); R.item = sg != null ? sg : Math.min(I.length - 1, R.item + 1); R.id = null; renderReading();
  }
  // Unread text nearest 96% known words (free reading: 98%+, easiest first)
  function readingSuggest(free) {
    let best = null; DATA.reading.items.forEach((x, i) => { if (P.read[x.id]) return; const c = coverage(x); if (c == null) return; const d = free ? (c >= 98 ? 100 - c : 50 + 98 - c) : Math.abs(c - 96); if (best == null || d < best.d) best = { i, d }; });
    return best ? best.i : null;
  }
  // Words of the text you don't know yet, most useful first
  function keyWords(it, n) {
    const L = DATA.lemmas && DATA.lemmas[it.id]; if (!L || !DATA.vocab) return [];
    const VK = keyWords.m || (keyWords.m = Object.fromEntries(DATA.vocab.words.map(w => [Dict.key(w.ru), w])));
    return Object.keys(L.l).map(k => VK[k]).filter(w => w && !P.cards[w.id] && !COMMON.has(Dict.key(w.ru))).sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9)).slice(0, n);
  }
  function glossOpts(w) { return shuffle([w.en].concat(distractors(w, 2))); }
  // Wrong meanings for a word: the same part of speech (nouns with nouns), same level where possible, all different
  function distractors(w, n) {
    const W = DATA.vocab.words, ok = x => x.en && x.en !== w.en && x.id !== w.id;
    const tiers = [W.filter(x => ok(x) && x.pos === w.pos && x.level === w.level), W.filter(x => ok(x) && x.pos === w.pos), W.filter(x => ok(x) && x.level === w.level)];
    const out = new Set();
    for (const pool of tiers) { for (const x of shuffle(pool).slice(0, 40)) { if (out.size >= n) break; out.add(x.en); } if (out.size >= n) break; }
    return [...out];
  }
  // Gaps from the text itself: a longer word blanked, two other words from the same text as choices
  function clozeItems(it, n) {
    const words = s => (s.match(/[А-ЯЁа-яё\u0301-]{4,}/g) || []);
    const all = [...new Set(it.lines.flatMap(l => words(l.ru)))];
    return shuffle(it.lines.filter(l => words(l.ru).length)).slice(0, n).map(l => {
      const ws = words(l.ru), ans = ws.sort((a, b) => b.length - a.length)[Math.floor(Math.random() * Math.min(2, ws.length))];
      const others = shuffle(all.filter(x => C.stripStress(x).toLowerCase() !== C.stripStress(ans).toLowerCase())).slice(0, 2);
      return { gap: l.ru.replace(ans, '_____'), ans, opts: shuffle([ans].concat(others)), pick: null };
    });
  }
  // Listen, pause, repeat: each line, then a gap about as long as the line to say it yourself
  function shadowRun(lines, i) {
    const R = state.read; if (i === 0) R.shadow = true;
    if (R.shadow && i >= lines.length && state.mode === 'reading' && R.id) { LR.log(P, 'shadow:' + R.id, true, today()); save(); }
    if (!R.shadow || i >= lines.length || state.mode !== 'reading') { R.shadow = false; return; }
    document.querySelectorAll('#stage .reader .line').forEach((el, j) => el.classList.toggle('now', j === i));
    const t0 = Date.now(), est = C.stripStress(lines[i].ru).length * 65;   // speech length estimate, in case the voice returns early
    Voice.lastKey = '';
    Promise.resolve(Voice.say(lines[i].ru)).then(() => { const el = Date.now() - t0, len = Math.max(el, est); setTimeout(() => shadowRun(lines, i + 1), Math.max(0, est - el) + Math.max(1500, len * 1.1)); });
  }

  /* ================= Mode: Video library ================= */
  // YouTube's own player (IFrame API), with the Russian captions shown in our caption bar under it, synced to the playback time.
  const Vid = {
    api: null, player: null, timer: 0, item: null, cur: -1, wasPlaying: false,
    loadApi() {
      if (this.api) return this.api;
      this.api = new Promise(res => {
        if (window.YT && window.YT.Player) return res(window.YT);
        const prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => { if (prev) try { prev(); } catch (e) {} res(window.YT); };
        const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = () => res(null);
        document.head.appendChild(s);
        setTimeout(() => res(window.YT && window.YT.Player ? window.YT : null), 15000);
      });
      return this.api;
    },
    stop() { clearInterval(this.timer); this.timer = 0; if (this.player) { try { this.player.destroy(); } catch (e) {} } this.player = null; this.item = null; this.cur = -1; },
    playing() { try { return this.player && this.player.getPlayerState() === 1; } catch (e) { return false; } },
    pauseForWord() { if (this.playing()) { this.wasPlaying = true; try { this.player.pauseVideo(); } catch (e) {} } },
    // index of the caption line showing at time t (seconds): the last line that has started
    at(t) { const L = this.item.lines; let lo = 0, hi = L.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (L[m][0] <= t + 0.05) { r = m; lo = m + 1; } else hi = m - 1; } return r; },
    seek(i) { const L = this.item.lines; if (!this.player || !L[i]) return; this.player.seekTo(Math.max(0, L[i][0] - 0.2), true); this.player.playVideo(); },
    tick() {
      if (!this.player || !this.item || !this.player.getCurrentTime) return;
      let t; try { t = this.player.getCurrentTime(); } catch (e) { return; }
      const i = this.at(t);
      if (i !== this.cur) this.show(i);
    },
    show(i) {
      this.cur = i;
      const bar = $('capbar'), L = this.item.lines;
      if (bar) {
        if (i < 0) bar.innerHTML = '<div class="meta">Captions start when the speaking does.</div>';
        else {
          const tx = L[i][1], p = phon(tx);
          bar.innerHTML = `<span class="when">${fmtT(L[i][0])}</span>` + (SET.cy || !SET.ph ? `<div class="cy" lang="ru">${wordSpans(show(tx))}</div>` : '') + (SET.ph && p ? `<div class="ph">${esc(p)}</div>` : '') + (SET.en && L[i][2] ? `<div class="en">${esc(L[i][2])}</div>` : '');
        }
      }
      document.querySelectorAll('#vlist .vl.now').forEach(e => e.classList.remove('now'));
      const row = document.querySelector(`#vlist .vl[data-i="${i}"]`);
      if (row) { row.classList.add('now'); const box = $('vlist'); if (box && !box.matches(':hover')) { const top = row.offsetTop - box.offsetTop; if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTop = Math.max(0, top - box.clientHeight / 3); } }
    },
  };
  function fmtT(s) { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; }
  // Key words and questions for a video whose captions stay inside YouTube's player
  function vidStudy(it) {
    const d = document.createElement('div'); d.className = 'notes vstudy';
    d.innerHTML = `<h3>Key words</h3><div class="meta">Tap a word for its card.</div><table class="t vwords">${it.words.map(([ru, en]) => `<tr><td lang="ru">${wordSpans(show(ru))}</td><td>${esc(en)}</td></tr>`).join('')}</table><h3>After watching</h3>`;
    let right = 0, done = 0;
    it.q.forEach(([q, ...o]) => {
      const box = document.createElement('div'); box.className = 'vq'; box.innerHTML = `<div class="cy" lang="ru">${wordSpans(show(q))}</div>`;
      const row = document.createElement('div'); row.className = 'row opts';
      shuffle(o).forEach(x => { const b = btn(esc(show(x)), '', () => {
        if (row.dataset.done) return; row.dataset.done = 1; done++;
        [...row.children].forEach(y => { if (y.dataset.a === o[0]) y.classList.add('ok'); }); if (x !== o[0]) b.classList.add('bad'); else right++;
        if (done === it.q.length) { it.score = [right, done]; fb(`${right} of ${done} right.` + (right < done ? ' Watch again and listen for the ones you missed.' : ''), right === done ? 'good' : ''); }
      }); b.lang = 'ru'; b.dataset.a = x; row.appendChild(b); });
      box.appendChild(row); d.appendChild(box);
    });
    return d;
  }
  async function renderVideo() {
    const V = state.vid = state.vid || { i: -1, id: store.get('ui', {}).vidId };
    if (!DATA.videos) {
      msg('Loading the video library…');
      DATA.videos = await loadJSON('data/videos.json');
      if (state.mode !== 'video') return;
      if (!DATA.videos) return msg('The video library could not be loaded. Check your connection and try again.');
    }
    const I = DATA.videos.items;
    // First choice: an unwatched video nearest your level, the easier one on a tie (A-level videos first for beginners)
    if (V.id) { V.i = I.findIndex(x => x.id === V.id); V.id = null; }   // remembered by id, so adding videos never moves the place
    if (V.i < 0) {
      P.vid = P.vid || {};
      const rk = l => ['A1', 'A1+', 'A2', 'A2+', 'B1', 'B1+', 'B2', 'B2+', 'C1'].indexOf(l), me = rk(currentLevel(levelStats()));
      const score = x => (P.vid[x.id] ? 100 : 0) + Math.abs(rk(x.level) - me) * 2 + (rk(x.level) > me ? 1 : 0);
      V.i = I.reduce((b, x, i) => score(x) < score(I[b]) ? i : b, 0);
    }
    V.i = Math.max(0, Math.min(V.i, I.length - 1));
    P.vid = P.vid || {};
    const groups = [...new Set(I.map(x => x.era))];
    const opts = groups.map(g => ({ label: g, group: I.map((x, i) => [i, x]).filter(([, x]) => x.era === g).map(([i, x]) => [i, `${x.date.slice(0, 4)} · ${x.title}${P.vid[x.id] ? ' [x]' : ''}`]) }));
    ctx([select('', opts, V.i, v => { V.i = +v; const u = store.get('ui', {}); u.vidId = I[V.i].id; delete u.vid; store.set('ui', u); render(); })]);
    const it = I[V.i]; showKeyboard(false); fb('');
    Vid.stop(); Vid.item = it;
    const ui = store.get('ui', {});
    const st = $('stage'); st.innerHTML = '';
    const box = document.createElement('div'); box.className = 'notes vhead';
    box.innerHTML = `<h2>${esc(it.title)}</h2><div class="meta" lang="ru">${esc(it.title_ru)}</div>
      <div class="meta">${esc(it.date)} · ${esc(it.level)} · ${fmtT(it.len)} · ${esc(it.channel)}</div>
      <div class="meta">${it.words ? "The player shows YouTube's own Russian captions; turn them off with CC. Look at the key words first, then watch and answer the questions." : `Captions are YouTube's automatic Russian ones with punctuation added by machine, and a machine English line: expect the odd wrong word. Tap a word to look it up (the video pauses); tap a line below to jump there.`}</div>`;
    st.appendChild(box);
    const wrap = document.createElement('div'); wrap.className = 'vwrap'; wrap.id = 'vwrap';
    if (ui.vidW) wrap.style.setProperty('--vw', ui.vidW + 'px');
    wrap.innerHTML = '<div id="ytp"><div class="vmsg">Loading the video…</div></div><div class="vgrip" title="Drag to resize the video"></div>';
    st.appendChild(wrap);
    if (it.words) st.appendChild(vidStudy(it));
    const bar = document.createElement('div'); bar.className = 'capbar'; bar.id = 'capbar'; if (it.lines.length) st.appendChild(bar);
    const list = document.createElement('div'); list.className = 'vlist'; list.id = 'vlist';
    list.innerHTML = it.lines.map((l, i) => `<div class="vl" data-i="${i}"><span class="t">${fmtT(l[0])}</span><span class="x"><span lang="ru">${wordSpans(show(l[1]))}</span>${SET.en && l[2] ? `<span class="ven">${esc(l[2])}</span>` : ''}</span></div>`).join('');
    list.addEventListener('click', e => { const r = e.target.closest('.vl'); if (r) Vid.seek(+r.dataset.i); });
    if (it.lines.length) st.appendChild(list);
    Vid.show(-1);
    // resizing: drag the corner (desktop) or use the − / + buttons
    const setW = w => { const max = Math.min(window.innerWidth - 16, 1400); w = Math.max(220, Math.min(max, Math.round(w))); wrap.style.setProperty('--vw', w + 'px'); const u = store.get('ui', {}); u.vidW = w; store.set('ui', u); };
    const grip = wrap.querySelector('.vgrip');
    grip.addEventListener('pointerdown', e => {
      e.preventDefault(); grip.setPointerCapture(e.pointerId); wrap.classList.add('drag');
      const x0 = e.clientX, w0 = wrap.getBoundingClientRect().width;
      const mv = ev => setW(w0 + 2 * (ev.clientX - x0));
      const up = () => { wrap.classList.remove('drag'); grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); };
      grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
    });
    const step = d => setW(wrap.getBoundingClientRect().width * d);
    let slow = false, cc = !!it.words;
    // Ask for the Russian captions by name each time playing starts: adverts reset them, and automatic ones are never on by default
    const ccOn = () => { try { Vid.player.loadModule('captions'); Vid.player.setOption('captions', 'track', it.auto || !it.words ? { languageCode: 'ru', kind: 'asr' } : { languageCode: 'ru' }); } catch (e) {} };
    const jump = d => { try { Vid.player.seekTo(Math.max(0, Vid.player.getCurrentTime() + d), true); } catch (e) {} };
    const grp = (...bs) => { const g = document.createElement('span'); g.className = 'grp'; bs.forEach(b => g.appendChild(b)); return g; };   // groups wrap as a whole on narrow screens
    tools([it.words ? grp(
      btn('−10 s', 'Back ten seconds', () => jump(-10)),
      btn('&gt;||', 'Play / pause', () => { if (!Vid.player) return; Vid.playing() ? Vid.player.pauseVideo() : Vid.player.playVideo(); }),
      btn('+10 s', 'On ten seconds', () => jump(10))) : grp(
      btn('&lt;&lt;', 'Play the current line again', () => Vid.seek(Math.max(0, Vid.cur))),
      btn('|&lt;', 'Previous line', () => Vid.seek(Math.max(0, Vid.cur - 1))),
      btn('&gt;||', 'Play / pause', () => { if (!Vid.player) return; Vid.playing() ? Vid.player.pauseVideo() : Vid.player.playVideo(); }),
      btn('&gt;|', 'Next line', () => Vid.seek(Math.min(it.lines.length - 1, Vid.cur + 1)))), grp(
      btn('0.75×', 'Slower playback', () => { slow = !slow; try { Vid.player.setPlaybackRate(slow ? 0.75 : 1); } catch (e) {} document.getElementById('vSlow').classList.toggle('on', slow); }, 'vSlow'),
      btn('CC', "Show YouTube's own captions inside the video too", () => { cc = !cc; try { if (cc) ccOn(); else Vid.player.unloadModule('captions'); } catch (e) {} $('vCC').classList.toggle('on', cc); }, 'vCC')), grp(
      btn('−', 'Smaller video', () => step(0.85)),
      btn('+', 'Bigger video', () => step(1.18)))
    ]);
    if (cc) $('vCC').classList.add('on');
    counter(`${Object.keys(P.vid).length} / ${I.length} watched`);
    actions([{ label: 'Watched', on: () => { P.vid[it.id] = today(); LR.log(P, 'vid:' + it.id, true, today()); save(); V.i = Math.min(I.length - 1, V.i + 1); const u = store.get('ui', {}); u.vidId = I[V.i].id; delete u.vid; store.set('ui', u); render(); } }]);
    const YTA = await Vid.loadApi();
    if (state.mode !== 'video' || Vid.item !== it) return;
    if (!YTA) { $('ytp').innerHTML = `<div class="vmsg"><div>The video player could not load here.${STANDALONE ? ' Check your connection.' : ' Open the app from its own web address to watch videos.'}<br><a href="https://www.youtube.com/watch?v=${encodeURIComponent(it.id)}" target="_blank" rel="noopener">Open on YouTube</a></div></div>`; return; }
    Vid.player = new YTA.Player('ytp', {
      videoId: it.id, host: 'https://www.youtube-nocookie.com',
      playerVars: { rel: 0, playsinline: 1, modestbranding: 1, cc_load_policy: it.words ? 1 : 0, cc_lang_pref: 'ru', iv_load_policy: 3, hl: 'en' },
      events: {
        onReady: () => { clearInterval(Vid.timer); Vid.timer = setInterval(() => Vid.tick(), 200); },
        onStateChange: e => { if (e.data !== 1) return; Vid.wasPlaying = false; if (cc) { ccOn(); setTimeout(() => cc && Vid.item === it && ccOn(), 1500); } },
        onError: e => { $('vwrap').querySelector('iframe') && ($('vwrap').insertAdjacentHTML('beforeend', `<div class="vmsg" style="background:#000">This video can't be played here (YouTube error ${e.data}). <a href="https://www.youtube.com/watch?v=${encodeURIComponent(it.id)}" target="_blank" rel="noopener">Open on YouTube</a></div>`)); },
      },
    });
  }

  /* ================= Mode: Listening ================= */
  // Share of a text's running words you already know (from your reviewed words), via the dictionary's form index
  function knownLemmas() {
    const s = new Set(); if (!DATA.vocab) return s;
    DATA.vocab.words.forEach(w => { const c = P.cards[w.id]; if (c && (c.ivl >= 3 || c.reps >= 2)) s.add(Dict.key(w.ru)); });
    return s;
  }
  const COMMON = new Set('и в не на я он с что а по это она как к но они мы у вы так же от за ты бы из о то для да нет ну вот'.split(' '));
  function coverage(item) {
    const L = DATA.lemmas && DATA.lemmas[item.id]; if (!L) return null;
    const K = coverage.k || (coverage.k = knownLemmas());
    let k = 0; const com = K.size >= 50; for (const w in L.l) if ((com && COMMON.has(w)) || K.has(w)) k += L.l[w];
    return L.n ? Math.round(100 * k / L.n) : null;
  }
  function suggestText() {
    const I = DATA.listening.items; let best = null;
    I.forEach((x, i) => { if (P.listen[x.id]) return; const c = coverage(x); if (c == null) return; const d = Math.abs(c - 95); if (!best || d < best.d) best = { i, d, c }; });
    return best;
  }
  function lisOpts() {
    const I = DATA.listening ? DATA.listening.items : [];
    const levels = [...new Set(I.map(x => x.level))];
    return levels.map(lv => ({ label: lv, group: I.map((x, i) => [i, x]).filter(([, x]) => x.level === lv).map(([i, x]) => { const c = coverage(x); return [i, `${x.title}${P.listen[x.id] ? ' [x]' : ''}${c != null ? ` · ${c}% known` : ''}`]; }) }));
  }
  function renderListening() {
    const L = state.lis;
    coverage.k = null;
    if (lazyGate('listening', 'listening', renderListening, 'the listening texts')) return;
    L.item = Math.min(L.item, DATA.listening.items.length - 1);
    ctx([
      select('', lisOpts(), L.item, v => { L.item = +v; L.idx = 0; saveUI(); renderListening(); }),
      (() => { const sg = suggestText(); return sg ? btn('Suggest a text', `Unread text where you know about ${sg.c}% of the words (aim: ~95%)`, () => { L.item = sg.i; L.idx = 0; saveUI(); renderListening(); }) : null; })(),
      select('', [['read', 'Read along'], ['dict', 'Dictation']], L.how, v => { L.how = v; L.idx = 0; saveUI(); renderListening(); }),
      select('Speed', [[0.7, '0.7×'], [0.85, '0.85×'], [1, '1×']], state.rate, v => { state.rate = +v; saveUI(); })
    ]);
    L.idx = 0; L.ok = 0; L.n = 0; L.checked = false;
    if (L.how === 'read') lisRead(); else { lisDict(); if (state.started) Voice.say(DATA.listening.items[L.item].lines[0].ru); }
  }
  function lisRead() {
    const L = state.lis, it = DATA.listening.items[L.item];
    showKeyboard(false); fb('');
    L.sel = 0;
    tools([btn(ICON.play + ' Play all', 'Play every line', lisPlayAll, 'btnPlayAll'), btn(ICON.stop + ' Stop', 'Stop', () => { Voice.stop(); lisMark(-1); })]
      .concat(Ear.available() ? [btn(ICON.mic + ' Shadow', 'Hear the tapped line, then say it straight after; moves to the next line', () => lisShadow(it))] : []));
    sayAction(it.lines[0].ru, it.lines[0].en);
    const st = $('stage'); st.innerHTML = '';
    const box = document.createElement('div'); box.className = 'notes';
    box.innerHTML = `<h2>${esc(it.title)}</h2><div class="meta">${esc(it.level)} · ${esc(it.source || '')}${it.license && it.license !== it.source ? ' · ' + esc(it.license) : ''}</div>`;
    { const nb = nativeBox(it); if (nb) box.appendChild(nb); }
    it.lines.forEach((ln, i) => {
      const el = line(ln.ru, ln.en);
      if (ln.who) el.querySelector('.cy') && el.querySelector('.cy').insertAdjacentHTML('afterbegin', `<b>${esc(ln.who)}:</b> `);
      el.dataset.i = i;
      el.addEventListener('click', () => { L.sel = i; lisMark(i); SayBar.set(ln.ru, ln.en); });
      box.appendChild(el);
    });
    st.appendChild(box);
    counter(`${it.lines.length} lines`);
    actions([{ label: 'Mark as listened', on: () => { P.listen[it.id] = today(); LR.log(P, 'lis:' + it.id, true, today()); save(); renderListening(); } }]);
  }
  // Shadowing: hear the line, repeat it straight away, then move on
  async function lisShadow(it) {
    const L = state.lis, ln = it.lines[L.sel || 0]; if (!ln) return;
    lisMark(L.sel || 0); SayBar.closed = false; SayBar.set(ln.ru, ln.en);
    Voice.lastKey = ''; await Voice.say(ln.ru);
    SayBar.listen();
    L.sel = Math.min(it.lines.length - 1, (L.sel || 0) + 1);
  }
  function lisMark(i) { document.querySelectorAll('#stage .line').forEach(el => el.classList.toggle('now', +el.dataset.i === i)); }
  function lisPlayAll() {
    const it = DATA.listening.items[state.lis.item];
    Voice.say(it.lines.map(l => l.ru), i => { lisMark(i); SayBar.set(it.lines[i].ru, it.lines[i].en); const el = document.querySelector(`#stage .line[data-i="${i}"]`); el && el.scrollIntoView({ block: 'nearest' }); }, null, { voices: it.lines.map(l => (l.who === 'B' ? Clips.second : null)) }).then(() => lisMark(-1));
  }
  function lisDict() {
    const L = state.lis, it = DATA.listening.items[L.item], ln = it.lines[L.idx];
    tools([btn(ICON.play + ' Replay', 'Hear the line again', () => Voice.say(ln.ru))]);
    const st = $('stage'); st.innerHTML = '';
    counter(`Line ${Math.min(L.idx + 1, it.lines.length)} / ${it.lines.length} · Correct ${L.ok}`);
    if (!ln) {
      showKeyboard(false);
      st.innerHTML = `<div id="msg">Dictation finished: ${L.ok} of ${L.n} lines exactly right.</div>`;
      P.listen[it.id] = today(); save();
      actions([{ label: 'Again', on: renderListening }]); return;
    }
    const card = document.createElement('div'); card.className = 'card';
    const tag = document.createElement('div'); tag.className = 'sub'; tag.style.marginTop = '0';
    tag.textContent = `${it.title} · type what you hear`;
    card.appendChild(tag);
    if (L.checked) {
      const r = C.diffWords(ln.ru, state.input);
      const d = document.createElement('div'); d.className = 'cy'; d.lang = 'ru'; d.style.fontSize = '24px';
      d.innerHTML = r.words.map(w => `<span class="${w.ok ? 'w-ok' : 'w-bad'}">${esc(stressAware(w.word))}</span>`).join(' ');
      card.appendChild(d);
      card.appendChild(line(null, ln.en));
      const p = phon(ln.ru); if (p) { const pp = document.createElement('div'); pp.className = 'ph'; pp.textContent = p; card.appendChild(pp); }
    } else {
      const q = document.createElement('div'); q.className = 'sub'; q.textContent = '🔊 Listen (Replay above), then type the line.';
      card.appendChild(q);
    }
    st.appendChild(card);
    showKeyboard(!L.checked);
    actions(L.checked ? [{ label: 'Next (Enter)', on: () => { L.idx++; L.checked = false; setInput(''); fb(''); lisDict(); Voice.say((it.lines[L.idx] || {}).ru || ''); } }]
      : [{ label: 'Check (Enter)', on: lisCheck }, { label: 'Show', on: () => { lisCheck(true); } }]);
  }
  function lisCheck(giveUp) {
    const L = state.lis, ln = DATA.listening.items[L.item].lines[L.idx];
    if (L.checked) return;
    if (!giveUp && !state.input.trim()) { fb('Type what you heard first, or tap Show to see the line.', 'bad'); return; }
    L.checked = true; L.n++;
    const r = C.diffWords(ln.ru, giveUp ? '' : state.input);
    if (r.score === 100) L.ok++;
    if (!giveUp) LR.logWords(P, r.words, today(), 'lis:' + DATA.listening.items[L.item].id);
    fb(giveUp ? '' : `${r.score}% of words right.`, r.score === 100 ? 'good' : 'bad');
    lisDict();
  }

  /* ================= Mode: Speaking ================= */
  function spkLines() {
    const s = state.spk, out = [];
    if (s.src === 'words' && DATA.vocab) {
      const ids = Object.keys(P.cards).sort((a, b) => P.cards[b].last - P.cards[a].last).slice(0, 40);
      const list = (ids.length ? ids.map(wordById) : DATA.vocab.words.slice(0, 30)).filter(Boolean);
      list.forEach(w => out.push({ ru: w.ru, en: w.en }));
      list.forEach(w => w.ex && out.push({ ru: w.ex.ru, en: w.ex.en }));
    } else if (s.src === 'listening' && DATA.listening) {
      DATA.listening.items[state.lis.item].lines.forEach(l => out.push({ ru: l.ru, en: l.en }));
    } else if (s.src === 'grammar' && DATA.units) {
      const u = DATA.units.units[state.gram.unit];
      (u.drills || []).forEach(d => { const ru = d.type === 'translate' ? [].concat(d.answer)[0] : d.ru.replace(/_{2,}/, [].concat(d.answer)[0]); out.push({ ru, en: d.en }); });
    } else if (s.src === 'alphabet' && DATA.alphabet) {
      DATA.alphabet.letters.forEach(x => out.push({ ru: x.ex, en: x.en }));
    }
    return s.src === 'listening' ? out : shuffle(out);
  }
  function renderSpeaking() {
    const s = state.spk;
    if (s.src === 'listening' && lazyGate('listening', 'speaking', renderSpeaking, 'the listening texts')) return;
    const curL = DATA.listening ? DATA.listening.items[state.lis.item] : null, curU = DATA.units ? DATA.units.units[state.gram.unit] : null;
    ctx([select('From', [['words', 'My words'], ['grammar', 'Grammar: ' + (curU ? curU.title : '')], ['listening', 'Listening: ' + (curL ? curL.title : 'current text')], ['alphabet', 'Alphabet words']], s.src,
      v => { s.src = v; saveUI(); renderSpeaking(); })]);
    tools([btn('Tutor &gt;', 'Practise conversations with the tutor', () => setMode('practice'))]);
    showKeyboard(false);
    s.lines = spkLines(); s.idx = 0; s.result = null; s.scores = [];
    spkDraw();
  }
  function spkDraw() {
    const s = state.spk, ln = s.lines[s.idx], st = $('stage'); st.innerHTML = '';
    const avg = s.scores.length ? Math.round(s.scores.reduce((a, b) => a + b, 0) / s.scores.length) : null;
    counter(`${Math.min(s.idx + 1, s.lines.length)} / ${s.lines.length}${avg != null ? ' · Avg ' + avg + '%' : ''}`);
    if (!ln) { st.innerHTML = '<div id="msg">Nothing to practise here yet.</div>'; actions([]); return; }
    const card = document.createElement('div'); card.className = 'card';
    if (s.result) {
      const d = document.createElement('div'); d.className = 'cy'; d.lang = 'ru'; d.style.fontSize = '30px';
      d.innerHTML = s.result.words.map(w => `<span class="${w.ok ? 'w-ok' : 'w-bad'}">${esc(stressAware(w.word))}</span>`).join(' ');
      card.appendChild(d);
      card.appendChild(line(null, ln.en));
      const p = phon(ln.ru); if (p && SET.ph) { const pp = document.createElement('div'); pp.className = 'ph'; pp.textContent = p; card.appendChild(pp); }
      const h = document.createElement('div'); h.className = 'heard'; h.textContent = `Heard: “${s.result.heard || '…'}” — ${s.result.score}%`;
      card.appendChild(h);
    } else {
      card.appendChild(line(ln.ru, ln.en, { big: true }));
      if (s.partial) { const h = document.createElement('div'); h.className = 'heard'; h.textContent = s.partial; card.appendChild(h); }
    }
    st.appendChild(card);
    const avail = Ear.available();
    const b = [{ html: ICON.spk + ' Listen', on: () => Voice.say(ln.ru) }];
    if (avail) b.push({ html: ICON.mic + (Ear.on ? ' Stop' : ' Speak'), id: 'micBtn', title: 'Read the line aloud', on: spkListen });
    else b.push({ label: 'Said it', title: 'Mark yourself', on: () => { s.scores.push(100); spkNext(); } }, { label: 'Not yet', on: () => { s.scores.push(0); spkNext(); } });
    if (Rec.available()) {
      b.push({ html: Rec.on ? ICON.stop + ' Stop' : '(o) Record', cls: Rec.on ? 'micb on' : '', title: 'Record yourself, then compare with the model voice', on: () => Rec.toggle(() => { fb(Rec.on ? 'Recording… tap Stop when done.' : 'Recorded. Tap Compare to hear the model, then yourself.'); spkDraw(); }) });
      if (Rec.url && !Rec.on) b.push({ html: ICON.play + ' Compare', title: 'Model voice, then your recording', on: async () => { await Voice.say(ln.ru); await new Promise(r => setTimeout(r, 250)); await Rec.play(); } });
    }
    b.push({ html: 'Next ' + ICON.next, on: spkNext });
    actions(b);
    if (Ear.on) $('micBtn') && $('micBtn').classList.add('on');
    if (!avail) fb('Voice recognition is not available here (it works in Chrome and the Claude desktop app). Listen, repeat aloud, and mark yourself.');
  }
  // Score what was heard against a Russian line (best of the recogniser's alternatives)
  // Speech recognisers write numbers as digits ("70-е", "9.3"): swap each run of digits for the number words of the target line, in order
  const NUM_RX = /^(ноль|нул|од[ин]|одн|дв[аеуо]|дву|тр[иеё]|четыр|пят|шест|сем|восем|девят|десят|одиннадцат|двенадцат|тринадцат|четырнадцат|пятнадцат|шестнадцат|семнадцат|восемнадцат|девятнадцат|двадцат|тридцат|сорок|пятьдесят|шестьдесят|семьдесят|восемьдесят|девяност|сто|сот|двест|трист|четырест|пятьсот|тысяч|миллион|миллиард|половин|запят)/;
  function numbersToWords(ru, heard) {
    if (!/\d/.test(heard)) return heard;
    const tw = C.stripStress(ru).toLowerCase().replace(/[^а-яё\s-]/g, ' ').split(/\s+/).filter(Boolean), runs = [];
    for (let i = 0; i < tw.length; i++) if (NUM_RX.test(tw[i])) { const r = [tw[i]]; while (i + 1 < tw.length && NUM_RX.test(tw[i + 1])) r.push(tw[++i]); runs.push(r.join(' ')); }
    let k = 0;
    return heard.replace(/\d+(?:[.,]\d+)?(?:-[а-яё]+)?/gi, m => (k < runs.length ? runs[k++] : m));
  }
  function scoreSpeech(ru, alts) {
    let best = null;
    if (C.norm(ru).split(' ').length === 1) alts = alts.map(t => C.norm(t).split(' ').length >= 3 ? C.norm(t).split(' ')[0] : t);   // one word asked for, a string of guesses heard: only the first counts
    // An unstressed last vowel sounds the same as its partner (о́зеро / о́зера, отноше́ние / отноше́ния): don't mark that wrong for a single word
    if (C.norm(ru).split(' ').length === 1 && !/[аоеияэ]\u0301[^А-Яа-яё]*$/i.test(ru.normalize('NFC')) && /\u0301|ё/.test(ru)) {
      const t = C.norm(ru), same = (a, b) => ['оа', 'еияэ'].some(g => g.includes(a) && g.includes(b));
      alts = alts.map(h => { const x = C.norm(h); return x !== t && x.length === t.length && x.slice(0, -1) === t.slice(0, -1) && same(x.slice(-1), t.slice(-1)) ? C.stripStress(ru) : h; });
    }
    alts = alts.map(t => numbersToWords(ru, t));
    alts.forEach(t => {
      // Dictation may return Latin letters; then compare against the transliteration
      const latin = !/[а-яё]/i.test(t) && /[a-z]/i.test(t) && PH;
      const r = latin ? C.diffWords(PH.translit(ru).replace(/'/g, ''), t.replace(/'/g, '')) : C.diffWords(ru, t);
      if (latin) r.words = C.diffWords(ru, '').words.map((w, i) => ({ word: w.word, ok: !!(r.words[i] && r.words[i].ok) }));
      if (!best || r.score > best.score) best = Object.assign(r, { heard: t });
    });
    if (best) { if (best.score < 70) { const lg = LOG(); lg.smiss = lg.smiss || []; if (!lg.smiss.includes(ru) && lg.smiss.length < 40) lg.smiss.push(ru); } const k = C.norm(ru); P.speak[k] = Math.max(P.speak[k] || 0, best.score); LR.logWords(P, best.words, today(), 'say:' + k.slice(0, 40)); const lg = LOG(); lg.sN++; lg.sSum += best.score; save(); }
    return best;
  }
  // "Say it" anywhere: listen, score, report in the feedback line. done(result) is optional.
  // Words easily mistaken for this one (ear-training sets and sound-card pairs): the recogniser must prefer the target over these
  function rivalsFor(ru) {
    if (!ru) return [];
    if (!rivalsFor.m && DATA.ear && DATA.sounds) {
      const m = rivalsFor.m = {}, add = l => l.forEach(a => l.forEach(b => { const x = C.norm(a), y = C.norm(b); if (x !== y) (m[x] = m[x] || new Set()).add(b); }));   // norm() ignores stress and ё, which the recogniser cannot tell apart
      DATA.ear.sets.forEach(q => q.items.forEach(i => add(i.opts || []))); DATA.sounds.sounds.forEach(q => { if (!q.same) q.pairs.forEach(add); });
    }
    return [...((rivalsFor.m || {})[C.norm(ru)] || [])];
  }
  function sayCheck(ru, done, rivals) {
    if (!ru || !Ear.available()) return;
    let result = null;
    Ear.start({
      expected: ru, rivals,
      state: () => { fb('Listening… say it aloud.'); document.querySelectorAll('.micb').forEach(b => b.classList.add('on')); },
      partial: t => fb('… ' + t),
      final: alts => { result = scoreSpeech(ru, alts); },
      end: err => {
        document.querySelectorAll('.micb').forEach(b => b.classList.remove('on'));
        if (err === 'switch') return fb('Tap the microphone again.');
        if (result) fb(`Heard “${result.heard}” — ${result.score}%` + (result.score === 100 ? '. Good.' : result.score >= 70 ? '. Close.' : '. Listen and try again.'), result.score >= 70 ? 'good' : 'bad');
        else if (Ear.blocked) { fb('The microphone is not available here.', 'bad'); render(); return; }
        else fb(earMsg(err || 'no-speech'), 'bad');
        done && done(result);
      }
    });
  }
  const EAR_MSG = { 'no-speech': 'Nothing heard.', 'unclear': 'That wasn’t clear enough to check. Try again.', 'audio-capture': 'No microphone found.', 'not-allowed': 'Microphone permission is blocked for this site.', 'service-not-allowed': 'Speech recognition is turned off on this phone.', network: 'Speech recognition needs an internet connection.', 'language-not-supported': 'Russian speech recognition is not installed on this phone.' };
  const earMsg = e => (EAR_MSG[e] || ('Speech recognition error: ' + e + '.')) + ' See [*] > Sound & microphone check.';
  // Screens hand their current line to the floating bar instead of showing a button
  const sayAction = (ru, en) => { setTimeout(() => SayBar.set(ru, en)); return []; };
  function spkListen() {
    const s = state.spk, ln = s.lines[s.idx]; if (!ln) return;
    s.result = null; s.partial = '';
    Ear.start({
      expected: ln.ru,
      state: () => { fb('Listening… read the line aloud.'); spkDraw(); },
      partial: t => { s.partial = t; const h = document.querySelector('#stage .heard'); if (h) h.textContent = t; else spkDraw(); },
      final: alts => { s.result = scoreSpeech(ln.ru, alts); if (s.result) s.scores.push(s.result.score); },
      end: err => {
        s.partial = '';
        if (err === 'switch') { fb('Switched to Claude dictation. Tap Speak again.'); return spkDraw(); }
        if (err && !s.result) { spkDraw(); fb(earMsg(err), 'bad'); return; }
        else if (s.result) fb(s.result.score === 100 ? 'Perfect.' : s.result.score >= 70 ? 'Close. Red words were missed.' : 'Try again. Tap Listen first.', s.result.score >= 70 ? 'good' : 'bad');
        spkDraw();
      }
    });
    if (Ear.on) $('micBtn') && $('micBtn').classList.add('on');
  }
  function spkNext() { const s = state.spk; Rec.clear(); s.idx++; s.result = null; s.partial = ''; fb(''); if (s.idx >= s.lines.length) { s.lines = spkLines(); s.idx = 0; } spkDraw(); if (SET.auto) { const l = s.lines[s.idx]; l && Voice.say(l.ru); } }

  /* ---------- Mode switching ---------- */
  function msg(t) { $('stage').innerHTML = `<div id="msg">${esc(t)}</div>`; showKeyboard(false); actions([]); counter(''); }
  function handlers() {
    switch (state.mode) {
      case 'alphabet': return { typed: alphaTyped, enter: () => state.alpha.choice && alphaNew(), expected: () => { const x = state.alpha.letters[state.alpha.idx]; return x && state.alpha.task === 'see' ? x.l : null; } };
      case 'words': return { enter: () => (state.words.revealed ? wordsRate(state.words.typedOk === false ? 1 : 3) : wordsReveal()), expected: () => state.words.cur && state.words.dir === 'en-ru' ? wordById(state.words.cur.id).ru : null };
      case 'grammar': return { enter: () => (state.gram.part === 'meaning' ? (state.gram.mi && state.gram.mi.chosen && (state.gram.mi.idx++, state.gram.mi.chosen = null, fb(''), meaningDraw())) : !['drill', 'mixed'].includes(state.gram.part) ? null : state.gram.checked ? gramNext() : gramCheck()), expected: () => { const it = gramItem(); return it && state.gram.part === 'drill' ? [].concat(it.answer)[0] : null; } };
      case 'ear': return { enter: () => { const E = state.ear; if (E && E.chosen) { E.idx++; E.chosen = null; fb(''); earDraw(); earPlay(); } } };
      case 'test': return { enter: () => { const T = state.test; if (T && T.answered) testNext(); } };
      case 'listening': return { enter: () => { if (state.lis.how !== 'dict') return; const b = [...document.querySelectorAll('#actions button')][0]; b && b.click(); }, expected: () => null };
      default: return null;
    }
  }
  // If something breaks, say so on screen with ways out, instead of a blank page
  function showCrash(e, where) {
    const msg = (e && (e.stack || e.message)) || String(e);
    try { Diag.log('crash ' + (where || '') + ': ' + msg); } catch (x) {}
    let box = document.getElementById('crash');
    if (!box) { box = document.createElement('div'); box.id = 'crash'; box.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:9999;background:#fff;color:#111;border:2px solid #111;padding:10px;font:13px/1.4 ui-monospace,Consolas,monospace;max-height:45vh;overflow:auto'; document.body.appendChild(box); }
    box.innerHTML = '<b>Something went wrong.</b> Please send a screenshot of this.<br>' + String(msg).replace(/[<&]/g, c => c === '<' ? '&lt;' : '&amp;').slice(0, 600) + '<br>';
    const b1 = document.createElement('button'); b1.textContent = 'Reload'; b1.onclick = () => location.reload();
    const b2 = document.createElement('button'); b2.textContent = 'Reset app files (keeps progress)'; b2.onclick = async () => { try { for (const k of await caches.keys()) if (k.startsWith('ru-') && k !== 'ru-audio-1' && k !== 'ru-models-1') await caches.delete(k); for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (x) {} location.reload(); };
    const b3 = document.createElement('button'); b3.textContent = 'Close'; b3.onclick = () => box.remove();
    [b1, b2, b3].forEach(b => { b.style.margin = '6px 6px 0 0'; box.appendChild(b); });
  }
  window.__appReady = 1;
  window.addEventListener('error', e => showCrash(e.error || e.message, 'error'));
  window.addEventListener('unhandledrejection', e => showCrash(e.reason, 'promise'));
  function render() {
    document.body.dataset.mode = state.mode;
    Voice.stop(); clearTimeout(state.alpha.timer); Vid.stop();
    SayBar.hide(); if (state.mode !== 'alphabet' && $('aprog')) $('aprog').remove();
    if (state.mode === 'check') { $('modeName').textContent = 'Check'; return renderCheck(); }
    if (state.mode === 'tutor') return renderTutor();
    if (state.mode === 'credits') { $('modeName').textContent = 'Credits'; return renderCredits(); }
    if (state.mode === 'transfer') { $('modeName').textContent = 'Move progress'; return renderTransfer(); }
    if (state.mode === 'roleplay') { $('modeName').textContent = 'Role-play'; return renderRoleplay(); }
    if (state.mode === 'freechat') { $('modeName').textContent = FreeChat.sc ? 'Role-play' : 'Chat'; return renderFreeChat(); }
    if (state.mode === 'test') { $('modeName').textContent = state.testKind === 'level' ? 'Level check' : 'Weekly test'; return renderTest(); }
    $('modeName').textContent = MODES.find(m => m[0] === state.mode)[1];
    fb(''); setInput(''); state.inputLocked = false;
    if (state.mode !== 'listening') tools([]);
    try { ({ today: renderToday, progress: renderProgressPage, ear: renderEar, reading: renderReading, roleplay: renderRoleplay, alphabet: renderAlphabet, words: renderWords, grammar: renderGrammar, listening: renderListening, speaking: renderSpeaking, video: renderVideo, practice: renderPractice, coach: renderCoach, review: renderReview })[state.mode](); } catch (e) { showCrash(e, 'render ' + state.mode); }
    try { renderProgress(); } catch (e) { showCrash(e, 'progress'); }
    buildMenu();
  }
  // The phone's Back button returns to the previous page instead of closing the app; an open word card closes first
  const NAV = STANDALONE && !!window.history.pushState;
  function setMode(m) { if (NAV && m !== state.mode) window.history.pushState({ ru: m }, ''); goMode(m); }
  if (NAV) {
    window.history.replaceState({ ru: state.mode }, '');
    window.addEventListener('popstate', e => {
      if (!$('wordPop').classList.contains('hide')) { closeWord(); window.history.pushState({ ru: state.mode }, ''); return; }
      const m = e.state && e.state.ru; if (m && m !== state.mode) goMode(m);
    });
  }
  // Left open past midnight: Today and its plan move to the new day
  let shownDay = today();
  const newDay = () => { if (document.hidden || today() === shownDay) return; shownDay = today(); if (state.started && ['today', 'review', 'progress'].includes(state.mode)) render(); };
  document.addEventListener('visibilitychange', newDay); setInterval(newDay, 60000);
  const SPEAKS = ['speaking', 'practice', 'ear', 'freechat', 'listening', 'coach'];
  function goMode(m) { if (SET.mute && m === 'speaking') m = 'today'; Ear.cancel(); if (SPEAKS.includes(m) && Ear.useWhisper()) setTimeout(() => state.mode === m && RUSpeech.warm(), 600); if (m === 'coach') coachNeeds.tried = false; state.mode = m; saveUI(); closeMenu(); render(); }
  function buildMenu() {
    $('modeMenu').innerHTML = MODES.map(([k, n], i) => (i === 1 ? '<hr>' : '') + (SET.mute && k === 'speaking' ? `<div class="item off" aria-disabled="true">${n} (muted)</div>` : `<div class="item${k === state.mode ? ' sel' : ''}" data-m="${k}">${n}</div>`)).join('');
    $('modeMenu').querySelectorAll('[data-m]').forEach(it => it.addEventListener('click', e => { e.stopPropagation(); setMode(it.dataset.m); }));
  }
  function closeMenu() { $('modeMenu').classList.add('hide'); }
  $('modeBtn').addEventListener('click', e => { e.stopPropagation(); $('modeMenu').classList.toggle('hide'); $('setMenu').classList.add('hide'); $('modeBtn').blur(); });
  $('setBtn').addEventListener('click', e => { e.stopPropagation(); $('setMenu').classList.toggle('hide'); closeMenu(); chatSetting(); $('setBtn').blur(); });
  document.addEventListener('pointerdown', e => {
    if (!$('setWrap').contains(e.target)) $('setMenu').classList.add('hide');
    if (!$('modeWrap').contains(e.target)) closeMenu();
  });

  /* ---------- Start ---------- */
  function start() {
    if (state.started) return;
    state.started = true;
    $('start').style.display = 'none';
    try { window.speechSynthesis && speechSynthesis.getVoices(); } catch (e) {}
    if (state.mode === 'alphabet' && state.alpha.task === 'hear') alphaSpeak();
    if (state.mode === 'words' && state.words.cur && SET.auto && state.words.dir === 'ru-en') Voice.say(wordById(state.words.cur.id).ru);
  }
  // Start screen: choose who is practising (each profile keeps its own progress), then start
  function buildPicker() {
    if (window.RUArt) SET.dark ? RUArt.banner($('artBox')) : RUArt.mount($('artBox'));   // a different scene each time
    const pk = $('pick'); let justPicked = false;
    try { justPicked = sessionStorage.getItem('ru.picked') === '1'; sessionStorage.removeItem('ru.picked'); } catch (e) {}
    if (!PROFILE) {
      pk.innerHTML = `<div class="pkTitle">Create your profile</div>
        <form id="pkNew"><input id="pkName" maxlength="20" placeholder="Your name" autocomplete="off"><button type="submit">Start</button></form><div id="pkMsg" class="meta"></div>
        <div class="meta">Your progress is saved in this browser. To move it to another device later: [*] > Move progress to another device.</div>`;
      pk.addEventListener('pointerdown', e => e.stopPropagation());
      $('pkNew').addEventListener('submit', e => {
        e.preventDefault();
        const [n, err] = checkProfileName($('pkName').value);
        if (!n) { $('pkMsg').textContent = err; return; }
        try { localStorage.setItem('ru.profiles', JSON.stringify(customProfiles.concat([n]))); sessionStorage.setItem('ru.picked', '1'); } catch (x) {}
        switchProfile(n);
      });
      setTimeout(() => { try { $('pkName').focus(); } catch (e) {} }, 50);
      return;
    }
    if (justPicked) { pk.innerHTML = `<div class="pkTitle">Tap anywhere to start as <b>${esc(PROFILE)}</b></div>`; $('start').addEventListener('pointerdown', e => { e.preventDefault(); start(); }); return; }
    pk.innerHTML = `<div class="pkList" role="group" aria-label="Choose a profile">${PROFILES.map(p => `<button data-p="${esc(p)}" class="${p === PROFILE ? 'cur' : ''}">${esc(p)}</button>`).join('')}</div>
      <form id="pkNew"><input id="pkName" maxlength="20" placeholder="New profile name" autocomplete="off"><button type="submit">+ Create</button></form><div id="pkMsg" class="meta"></div>
      <div class="meta">Each profile keeps its own progress and settings. Manage profiles later in [*].</div>`;
    pk.querySelectorAll('[data-p]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      if (b.dataset.p === PROFILE) return start();
      try { sessionStorage.setItem('ru.picked', '1'); } catch (x) {}
      switchProfile(b.dataset.p);
    }));
    $('pkNew').addEventListener('submit', e => {
      e.preventDefault();
      const [n, err] = checkProfileName($('pkName').value);
      if (!n) { $('pkMsg').textContent = err; return; }
      try { localStorage.setItem('ru.profiles', JSON.stringify(customProfiles.concat([n]))); sessionStorage.setItem('ru.picked', '1'); } catch (x) {}
      switchProfile(n);
    });
  }
  buildPicker();

  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(SELECT|INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (!state.started) { if (!PROFILE) return; if (!$('wordPop').classList.contains('hide')) { if (e.key === 'Escape') closeWord(); return; } e.preventDefault(); start(); return; }
    if (e.key === 'Escape' && !$('wordPop').classList.contains('hide')) { closeWord(); return; }
    if (e.key === 'Escape') { $('setMenu').classList.add('hide'); closeMenu(); return; }
    const h = handlers();
    if (e.key === 'Enter') { e.preventDefault(); h && h.enter && h.enter(); return; }
    if (state.kbWanted) {
      if (e.key === 'Backspace') { e.preventDefault(); backspace(); return; }
      if (e.code === 'Space') { e.preventDefault(); if (state.mode === 'alphabet') alphaPeek(); else typeChar(' '); return; }
      let ch = null;
      if (/^[а-яё]$/i.test(e.key)) ch = e.key.toLowerCase();
      else ch = C.letterForCode(e.code, SET.soundKeys ? 'phonetic' : 'jcuken');
      if (!ch && /^[-',.?!]$/.test(e.key)) ch = e.key;
      if (ch) { e.preventDefault(); if (e.repeat) return; if (keyEls[ch]) flash(keyEls[ch]); typeChar(ch); }
      return;
    }
    if (/^[1-4]$/.test(e.key)) {
      const n = +e.key;
      if (state.mode === 'words' && state.words.revealed) { wordsRate(n); return; }
      if (state.mode === 'grammar' && state.gram.part === 'drill') { const it = gramItem(); if (it && it.type === 'choose' && it._opts && it._opts[n - 1]) gramChoose(it._opts[n - 1]); return; }
      if (state.mode === 'ear' && state.ear && state.ear.items) { const it = state.ear.items[state.ear.idx]; const b = document.querySelectorAll('#stage .opts button')[n - 1]; if (it && b) b.click(); return; }
      if (state.mode === 'alphabet' && state.alpha.task === 'sound' && state.alpha.opts) { const y = state.alpha.opts.list[n - 1]; y && alphaChoose(y.l); return; }
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (state.mode === 'words' && !state.words.revealed) wordsReveal();
      else if (state.mode === 'speaking') spkListen();
    }
  });

  /* ---------- Boot ---------- */
  async function boot() {
    const wd = setTimeout(() => { const pend = Object.entries(LOAD).filter(([, x]) => !x.done).map(([n]) => n); showCrash('Start-up is taking too long. Still waiting for: ' + (pend.join(', ') || 'nothing (stuck after loading)'), 'watchdog'); }, 25000);
    const [a, v, u, ear, mean, pre, rp, sl, lem, wr, nat, snd] = await Promise.all(['data/alphabet.json', 'data/vocab.json', 'data/units.json', 'data/ear.json', 'data/meaning.json', 'data/pretest.json', 'data/roleplays.json', 'data/slang.json', 'data/lemmas.json', 'data/writing.json', 'data/native.json', 'data/sounds.json'].map(loadJSON));
    Object.assign(DATA, { alphabet: a, vocab: v, units: u, ear, meaning: mean, pretest: pre, roleplays: rp, slang: sl, lemmas: lem, writing: wr, native: nat, sounds: snd });
    $('profTag').textContent = PROFILE;
    $('wpClose').addEventListener('click', closeWord);
    $('wordPop').addEventListener('click', e => { if (e.target.id === 'wordPop') closeWord(); });
    $('sbListen').innerHTML = ICON.spk; $('sbMic').innerHTML = ICON.mic + ' Say';
    SayBar.closed = !SET.sayBar;
    if (!MODES.some(m => m[0] === state.mode) || (SET.mute && state.mode === 'speaking')) state.mode = 'today';
    buildSettings(); applySettings(); render(); clearTimeout(wd);
    if (STANDALONE && 'serviceWorker' in navigator) {
      const sw = navigator.serviceWorker, had = !!sw.controller;
      // An update that arrives while the start screen is showing: load it now, so new code never runs with old lessons. Never mid-practice.
      sw.addEventListener('controllerchange', () => { if (had && $('start').style.display !== 'none' && document.activeElement !== $('pkName')) location.reload(); });
      sw.register('sw.js').catch(() => { Save.online = true; });
      startList().catch(() => {}); sw.addEventListener('controllerchange', () => startList().catch(() => {}), { once: true });
      sw.ready.then(r => r.active && r.active.postMessage('save-dictionary')).catch(() => {});
    }
    Voice.init();
    // no saved text levels yet (first run after an update): fetch the texts quietly so the level rings are complete
    if (!lvIndex().r && (P.days || []).length) setTimeout(() => need('reading', 'listening').then(() => { if (['today', 'progress'].includes(state.mode)) render(); }), 3000); Ear.init().then(() => { if (!Ear.dict) return; if (state.mode === 'speaking') spkDraw(); else if (state.mode !== 'alphabet' || state.alpha.score === 0) render(); }); cloudInit();
  }
  boot().catch(e => { showCrash(e, 'start-up'); try { buildSettings(); buildMenu(); } catch (x) {} });
  window.RU = { state, P, SET, DATA, C, LR, Voice, Ear, Vid, FreeChat, render, setMode, typeChar, coachList, sayCheck, need, Save, mergeProgress };
})();
