/* Russian practice — core model (pure, no DOM; unit-tested under Node) */
(function (root) {
  const STRESS = /́/g;

  function stripStress(s) { return String(s || '').replace(STRESS, ''); }

  // Comparable form: no stress, lower case, ё→е, punctuation/dashes removed, single spaces.
  function norm(s) {
    return stripStress(s).toLowerCase().replace(/ё/g, 'е')
      .replace(/[.,!?;:«»"“”„()\[\]…–—\-]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function words(s) { const n = norm(s); return n ? n.split(' ') : []; }

  function isCorrect(given, answers) {
    const g = norm(given);
    if (!g) return false;
    // Russian word order is flexible: the same words in another order also count
    const sorted = x => x.split(' ').sort().join(' ');
    return [].concat(answers).some(a => norm(a) === g || sorted(norm(a)) === sorted(g));
  }

  // Word-level alignment (LCS). Returns target words with ok flags, plus extra heard words.
  function diffWords(target, heard) {
    const raw = String(target || '').split(/\s+/).filter(Boolean);
    const t = raw.map(w => norm(w)).map((w, i) => ({ w, raw: raw[i] })).filter(x => x.w);
    const h = words(heard);
    const n = t.length, m = h.length;
    const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      L[i][j] = t[i].w === h[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const out = t.map(x => ({ word: x.raw, ok: false })), extra = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (t[i].w === h[j]) { out[i].ok = true; i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) i++;
      else { extra.push(h[j]); j++; }
    }
    while (j < m) extra.push(h[j++]);
    const hit = out.filter(x => x.ok).length;
    return { words: out, extra, score: n ? Math.round(100 * hit / n) : 0 };
  }

  // ---- Days (local calendar) ----
  function dayNumber(d) {
    d = d || new Date();
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  }

  // ---- Spaced repetition (SM-2 style) ----
  // card: {ivl, ease, due, reps, lapses, last}
  function newCard() { return { ivl: 0, ease: 2.5, due: 0, reps: 0, lapses: 0, last: 0 }; }
  // rating: 1 Again, 2 Hard, 3 Good, 4 Easy. Returns a new card; again:true means re-show this session.
  function review(card, rating, today) {
    const c = Object.assign(newCard(), card || {});
    let again = false;
    if (c.reps === 0 || c.ivl === 0) {               // new or relearning
      if (rating === 1) { c.ivl = 0; again = true; }
      else if (rating === 2) c.ivl = 1;
      else if (rating === 3) c.ivl = 1;
      else { c.ivl = 3; c.ease += 0.15; }
    } else {
      if (rating === 1) { c.lapses++; c.ease = Math.max(1.3, c.ease - 0.2); c.ivl = 0; again = true; }
      else if (rating === 2) { c.ease = Math.max(1.3, c.ease - 0.15); c.ivl = Math.max(c.ivl + 1, Math.round(c.ivl * 1.2)); }
      else if (rating === 3) { c.ivl = Math.max(c.ivl + 1, Math.round(c.ivl * c.ease)); }
      else { c.ease += 0.15; c.ivl = Math.max(c.ivl + 2, Math.round(c.ivl * c.ease * 1.3)); }
    }
    c.ivl = Math.min(c.ivl, 3650);
    c.reps++; c.last = today; c.due = today + c.ivl;
    return { card: c, again };
  }
  // Interval labels shown on buttons
  function preview(card, today) {
    return [1, 2, 3, 4].map(r => { const x = review(card, r, today); return x.again ? '<1d' : x.card.ivl + 'd'; });
  }
  // Build today's queue: due reviews first (oldest first), then up to `newLimit` new cards.
  function buildQueue(deckIds, cards, today, newLimit, newDoneToday) {
    const due = [], fresh = [];
    for (const id of deckIds) {
      const c = cards[id];
      if (!c) fresh.push(id);
      else if (c.due <= today) due.push(id);
    }
    due.sort((a, b) => cards[a].due - cards[b].due);
    return { due, fresh: fresh.slice(0, Math.max(0, newLimit - (newDoneToday || 0))) };
  }

  // ---- Keyboard ----
  // ЙЦУКЕН rows with the physical key under each letter (standard Russian layout on a QWERTY board)
  const JCUKEN = [
    [['ё', 'Backquote'], ['й', 'KeyQ'], ['ц', 'KeyW'], ['у', 'KeyE'], ['к', 'KeyR'], ['е', 'KeyT'], ['н', 'KeyY'], ['г', 'KeyU'], ['ш', 'KeyI'], ['щ', 'KeyO'], ['з', 'KeyP'], ['х', 'BracketLeft'], ['ъ', 'BracketRight']],
    [['ф', 'KeyA'], ['ы', 'KeyS'], ['в', 'KeyD'], ['а', 'KeyF'], ['п', 'KeyG'], ['р', 'KeyH'], ['о', 'KeyJ'], ['л', 'KeyK'], ['д', 'KeyL'], ['ж', 'Semicolon'], ['э', 'Quote']],
    [['я', 'KeyZ'], ['ч', 'KeyX'], ['с', 'KeyC'], ['м', 'KeyV'], ['и', 'KeyB'], ['т', 'KeyN'], ['ь', 'KeyM'], ['б', 'Comma'], ['ю', 'Period']]
  ];
  // Sound-alike mapping for people on an English keyboard (shown on the keys when chosen)
  const PHONETIC_KEYS = {
    KeyA: 'а', KeyB: 'б', KeyV: 'в', KeyG: 'г', KeyD: 'д', KeyE: 'е', Backquote: 'ё', KeyZ: 'з', KeyI: 'и', KeyJ: 'й',
    KeyK: 'к', KeyL: 'л', KeyM: 'м', KeyN: 'н', KeyO: 'о', KeyP: 'п', KeyR: 'р', KeyS: 'с', KeyT: 'т', KeyU: 'у',
    KeyF: 'ф', KeyH: 'х', KeyC: 'ц', Semicolon: 'ч', KeyW: 'ш', BracketRight: 'щ', Equal: 'ъ', KeyY: 'ы', KeyX: 'ь',
    Backslash: 'э', BracketLeft: 'ю', KeyQ: 'я', Quote: 'ж'
  };
  const CODE_LABEL = { Backquote: '`', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Equal: '=', Backslash: '\\' };
  function codeLabel(code) { return CODE_LABEL[code] || code.replace(/^Key/, ''); }
  function letterForCode(code, layout) {
    if (layout === 'phonetic') return PHONETIC_KEYS[code] || null;
    for (const row of JCUKEN) for (const [l, c] of row) if (c === code) return l;
    return null;
  }
  function codeForLetter(letter, layout) {
    letter = letter.toLowerCase();
    if (layout === 'phonetic') { for (const k in PHONETIC_KEYS) if (PHONETIC_KEYS[k] === letter) return k; return null; }
    for (const row of JCUKEN) for (const [l, c] of row) if (l === letter) return c;
    return null;
  }

  // ---- Daily plan (from the study outline) ----
  // getDay(): 0 Sun … 6 Sat
  function planFor(weekday, alphabetDone) {
    const first = alphabetDone ? ['grammar', 15] : ['alphabet', 15];
    const P = {
      weekday: { label: 'Weekday', items: [['words', 15], first, ['listening', 20], ['speaking', 10]] },
      fri: { label: 'Friday: tutor day', items: [['words', 15], ['listening', 15], ['speaking', 30]] },
      sat: { label: 'Saturday: long input', items: [['words', 15], ['listening', 60]] },
      sun: { label: 'Sunday: fluency (replay easy material)', items: [['words', 15], ['listening', 30], ['speaking', 10]] }
    };
    if (weekday === 5) return P.fri;
    if (weekday === 6) return P.sat;
    if (weekday === 0) return P.sun;
    return P.weekday;
  }

  root.RUCore = { stripStress, norm, words, isCorrect, diffWords, dayNumber, newCard, review, preview, buildQueue,
                  JCUKEN, PHONETIC_KEYS, codeLabel, letterForCode, codeForLetter, planFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RUCore;
})(typeof window !== 'undefined' ? window : globalThis);
