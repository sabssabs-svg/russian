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
    const raw = String(target || '').split(/\s+/).filter(w => norm(w));
    const t = []; raw.forEach((r, i) => norm(r).split(' ').forEach(w => t.push({ w, i })));   // кто-то -> кто + то: both must be heard
    const h = words(heard);
    const n = t.length, m = h.length;
    const L = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      L[i][j] = t[i].w === h[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    const hit = new Array(n).fill(false), extra = [];
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (t[i].w === h[j]) { hit[i] = true; i++; j++; }
      else if (L[i + 1][j] >= L[i][j + 1]) i++;
      else { extra.push(h[j]); j++; }
    }
    while (j < m) extra.push(h[j++]);
    const out = raw.map((r, k) => ({ word: r, ok: t.every((x, q) => x.i !== k || hit[q]) }));
    const ok = out.filter(x => x.ok).length;
    return { words: out, extra, score: raw.length ? Math.round(100 * ok / raw.length) : 0 };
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

  // ---- FSRS-5 scheduler ----
  // Default published FSRS-5 parameters (open-spaced-repetition).
  const FSRS_W = [0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192,
                  1.01925, 1.9395, 0.11, 0.29605, 2.2698, 0.2315, 2.9898, 0.51655, 0.6621];
  const FSRS_RETENTION = 0.9, FSRS_MAX_IVL = 3650;
  const DECAY = -0.5, FACTOR = 19 / 81;       // R(t,S) = (1 + FACTOR·t/S)^DECAY, so R(S,S) = 0.9
  const clampD = d => Math.min(10, Math.max(1, d));
  const clampS = s => Math.max(0.1, Math.min(36500, s));

  function retrievability(elapsed, s) { return Math.pow(1 + FACTOR * Math.max(0, elapsed) / s, DECAY); }
  function fsrsInterval(s) {
    const i = s / FACTOR * (Math.pow(FSRS_RETENTION, 1 / DECAY) - 1);
    return Math.min(FSRS_MAX_IVL, Math.max(1, Math.round(i)));
  }
  function initD(g) { return clampD(FSRS_W[4] - Math.exp(FSRS_W[5] * (g - 1)) + 1); }
  function nextD(d, g) {
    const dp = d - FSRS_W[6] * (g - 3) * (10 - d) / 9;               // linear damping (FSRS-5)
    return clampD(FSRS_W[7] * initD(4) + (1 - FSRS_W[7]) * dp);      // mean reversion
  }
  function recallS(d, s, r, g) {
    const hard = g === 2 ? FSRS_W[15] : 1, easy = g === 4 ? FSRS_W[16] : 1;
    return clampS(s * (1 + Math.exp(FSRS_W[8]) * (11 - d) * Math.pow(s, -FSRS_W[9]) *
      (Math.exp(FSRS_W[10] * (1 - r)) - 1) * hard * easy));
  }
  function forgetS(d, s, r) {
    const sf = FSRS_W[11] * Math.pow(d, -FSRS_W[12]) * (Math.pow(s + 1, FSRS_W[13]) - 1) * Math.exp(FSRS_W[14] * (1 - r));
    return clampS(Math.min(sf, s / Math.exp(FSRS_W[17] * FSRS_W[18])));
  }
  function shortTermS(s, g) { return clampS(s * Math.exp(FSRS_W[17] * (g - 3 + FSRS_W[18]))); }

  function fsrsNewCard() {
    return { ivl: 0, due: 0, reps: 0, lapses: 0, last: 0, s: 0, d: 0, state: 'new', step: 0 };
  }
  // Convert any stored card (SM-2, FSRS or missing) to an FSRS card. Never moves the due date.
  function fsrsMigrate(card) {
    if (!card) return fsrsNewCard();
    const c = Object.assign(fsrsNewCard(), card);
    if (typeof card.s === 'number' && card.s > 0 && typeof card.d === 'number' && card.state) return c;
    if (!c.reps) { c.state = 'new'; c.s = 0; c.d = 0; c.step = 0; return c; }
    const ease = typeof card.ease === 'number' ? card.ease : 2.5;
    c.d = clampD(5 - (ease - 2.5) * 8);                // ease 2.5 → 5, 1.3 → 10, 3.0 → 1
    if (c.ivl > 0) { c.state = 'review'; c.s = clampS(c.ivl); }
    else { c.state = c.lapses ? 'relearning' : 'learning'; c.s = c.lapses ? 1 : FSRS_W[2]; }
    c.step = 0;
    if (typeof card.last !== 'number' || (!card.last && c.due)) c.last = c.due - c.ivl;
    delete c.ease;
    return c;
  }
  // rating: 1 Again, 2 Hard, 3 Good, 4 Easy. today = integer day number.
  // Returns {card, again}; again:true means re-show later in this session (card due today).
  // Relearning (after a lapse): re-show this session → due +1 → due +2 → normal FSRS intervals.
  function fsrsReview(card, rating, today) {
    const c = fsrsMigrate(card), g = Math.min(4, Math.max(1, rating | 0));
    const elapsed = c.state === 'new' ? 0 : Math.max(0, today - c.last);
    let again = false, ivl;
    const schedule = n => { ivl = n; };
    if (c.state === 'new') {
      c.s = FSRS_W[g - 1]; c.d = initD(g);
      if (g === 1) { c.state = 'learning'; c.step = 0; again = true; schedule(0); }
      else { c.state = 'review'; c.step = 0; schedule(g === 4 ? fsrsInterval(c.s) : 1); }
    } else if (c.state === 'learning') {
      c.d = nextD(c.d, g);
      c.s = elapsed < 1 ? shortTermS(c.s, g) : recallS(c.d, c.s, retrievability(elapsed, c.s), g);
      if (g === 1) { again = true; schedule(0); }
      else { c.state = 'review'; c.step = 0; schedule(g === 4 ? Math.max(2, fsrsInterval(c.s)) : 1); }
    } else if (c.state === 'relearning') {
      if (g === 1) {                                    // failed again: restart the sequence
        c.d = nextD(c.d, g); c.s = shortTermS(c.s, 1); c.step = 0; again = true; schedule(0);
      } else if (c.step === 0) {                        // same-session re-show passed → tomorrow
        c.step = 1; schedule(1);
      } else {
        c.d = nextD(c.d, g);
        c.s = elapsed < 1 ? shortTermS(c.s, g) : recallS(c.d, c.s, retrievability(elapsed, c.s), g);
        if (c.step === 1 && g !== 4) { c.step = 2; schedule(2); }
        else { c.state = 'review'; c.step = 0; schedule(Math.max(3, fsrsInterval(c.s))); }   // graduate: normal FSRS
      }
    } else {                                            // review
      const r = retrievability(elapsed, c.s);
      if (g === 1) {
        c.lapses++; c.s = forgetS(c.d, c.s, r); c.d = nextD(c.d, 1);
        c.state = 'relearning'; c.step = 0; again = true; schedule(0);
      } else if (elapsed < 1) {
        c.s = shortTermS(c.s, g); c.d = nextD(c.d, g); schedule(fsrsInterval(c.s));
      } else {
        const d2 = nextD(c.d, g);
        const sH = recallS(d2, c.s, r, 2), sG = recallS(d2, c.s, r, 3), sE = recallS(d2, c.s, r, 4);
        let iH = fsrsInterval(sH), iG = fsrsInterval(sG), iE = fsrsInterval(sE);
        iH = Math.min(iH, iG); iG = Math.max(iG, iH + 1); iE = Math.max(iE, iG + 1);   // Hard < Good < Easy
        c.d = d2; c.s = g === 2 ? sH : g === 3 ? sG : sE;
        schedule(Math.min(FSRS_MAX_IVL, g === 2 ? iH : g === 3 ? iG : iE));
      }
    }
    c.ivl = ivl; c.reps++; c.last = today; c.due = today + ivl;
    return { card: c, again };
  }
  function ivlLabel(n) {
    if (n < 1) return '<1d';
    if (n < 30) return n + 'd';
    if (n < 365) return (Math.round(n / 3.0437) / 10) + 'mo';
    return (Math.round(n / 36.525) / 10) + 'y';
  }
  // Interval labels for the four buttons [Again, Hard, Good, Easy]
  function fsrsPreview(card, today) {
    return [1, 2, 3, 4].map(r => { const x = fsrsReview(card, r, today); return x.again ? '<1d' : ivlLabel(x.card.ivl); });
  }

  // ---- Mixed (interleaved) review for generic items, e.g. grammar drills "g:u05:12" ----
  function itemGroup(id) { const p = String(id).split(':'); return p.length >= 3 ? p.slice(0, -1).join(':') : p.length === 2 ? p[0] : String(id); }
  // Due items (most overdue first, up to limit), ordered so consecutive items come from different groups where possible.
  function buildMixedReview(itemIds, cards, today, limit) {
    let due = itemIds.filter(id => cards[id] && cards[id].due <= today);
    due.sort((a, b) => cards[a].due - cards[b].due);
    if (limit != null) due = due.slice(0, Math.max(0, limit));
    const groups = new Map();
    for (const id of due) { const k = itemGroup(id); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(id); }
    const out = []; let lastKey = null;
    while (out.length < due.length) {
      let best = null;
      for (const [k, list] of groups) {
        if (!list.length || (k === lastKey && groups.size > 1)) continue;
        if (!best || list.length > groups.get(best).length ||
            (list.length === groups.get(best).length && cards[list[0]].due < cards[groups.get(best)[0]].due)) best = k;
      }
      if (best === null) best = lastKey;                 // only one group left
      out.push(groups.get(best).shift()); lastKey = best;
      if (!groups.get(best).length) groups.delete(best);
    }
    return out;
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
  // Daily plan (60 min). Slots: words, alphabet, grammar (incl. mixed review, meaning, writing), listening, reading, ear, speaking (incl. conversation)
  function planFor(weekday, alphabetDone) {
    if (!alphabetDone) return { label: 'Weeks 1–2: alphabet and sounds', items: [['alphabet', 20], ['ear', 10], ['listening', 15], ['speaking', 10], ['words', 5]] };   // letters first; a few words once they can be read
    const P = {
      weekday: { label: 'Weekday', items: [['words', 15], ['grammar', 15], ['reading', 10], ['listening', 5], ['ear', 5], ['speaking', 10]] },
      fri: { label: 'Friday: tutor day', items: [['words', 15], ['grammar', 10], ['speaking', 35]] },
      sat: { label: 'Saturday: long reading and listening', items: [['words', 15], ['reading', 25], ['listening', 20]] },
      sun: { label: 'Sunday: review and fluency', items: [['words', 15], ['grammar', 10], ['listening', 25], ['ear', 10]] }
    };
    if (weekday === 5) return P.fri;
    if (weekday === 6) return P.sat;
    if (weekday === 0) return P.sun;
    return P.weekday;
  }


  // ---- Scripted tutor: does a learner's reply fit the step? ----
  // turn.keys: groups of stems; every group needs one stem that starts a word (or, if it has a space, appears as a phrase).
  // turn.say: model answers; {name} {place} {any} stand for any words. Returns {ok, best, cov}: best = closest model, cov = share of its words used.
  //
  // Tolerances (all deterministic): Latin-letter input in any common scheme (sh/š, ya/ja, ' for ь), missing ь/ъ,
  // э/е, ы/и, й/и, one typo in a key word (two in long ones), a missing space, any word order, extra words.
  // Rejected even when a key word is present: the key word negated when no model negates it (or the reverse),
  // a leading «нет» when every model says yes, words from turn.not (an answer to another question), English, a copy of the tutor's own line, over 600 characters.
  // Extra fields: why ('english' | 'echo' | 'negation' | 'other' | 'long' | 'keys'), missing (one stem per unmet key group).
  const LAT2 = [['tsya', 'тся'], ['tsja', 'тся'], ['shch', 'щ'], ['šč', 'щ'], ['sch', 'щ'], ['shh', 'щ'], ['zh', 'ж'], ['kh', 'х'], ['ch', 'ч'], ['sh', 'ш'], ['ts', 'ц'],
    ['yo', 'ё'], ['jo', 'ё'], ['yu', 'ю'], ['ju', 'ю'], ['ya', 'я'], ['ja', 'я'], ['ye', 'е'], ['je', 'е'], ['yy', 'ый'], ['iy', 'ий'], ['ij', 'ий']];
  const LAT1 = { a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', e: 'е', z: 'з', i: 'и', j: 'й', k: 'к', l: 'л', m: 'м', n: 'н', o: 'о', p: 'п', r: 'р',
    s: 'с', t: 'т', u: 'у', f: 'ф', h: 'х', x: 'х', c: 'ц', w: 'в', q: 'к', 'ž': 'ж', 'č': 'ч', 'š': 'ш', 'ë': 'ё', 'è': 'э', 'é': 'э', "'": 'ь', '’': 'ь', '`': 'ь' };
  function latToCyr(w) {
    let out = '';
    for (let i = 0; i < w.length;) {
      if (i === 0 && w[0] === 'e' && /^e(t|k[sz])/.test(w)) { out += 'э'; i++; continue; }   // eto, ekzamen
      const two = LAT2.find(([l]) => w.startsWith(l, i));
      if (two) { out += two[1]; i += two[0].length; continue; }
      const c = w[i];
      if (c === 'y') out += /[aeiouyаеёиоуыэюя]/.test(w[i - 1] || '') && !/[aeiou]/.test(w[i + 1] || '') ? 'й' : 'ы';
      else out += LAT1[c] || c;
      i++;
    }
    return out;
  }
  // common English words that are not also a transliterated Russian word (so not my/мы, im/им, no/но, to/то, on/он, ok/ок, is/из)
  const ENGLISH = new Set(('the you your from please thank thanks would like have has i\'m it\'s its of for with what where when which who yes this that are ' +
    'was were be will can want need go me hello hi sorry how much many why because it and in at but not don\'t dont know agree name here there very ' +
    'good well think we they she our one two three ticket size some any just does did get his her surname let\'s lets about before after better ' +
    'take example see seen talk wanted bother').split(' '));
  const englishy = w => ENGLISH.has(w) || /th|w|q|'s$/.test(w);
  const loose = s => s.replace(/ё/g, 'е').replace(/щ/g, 'сч').replace(/['’`ьъ]/g, '').replace(/э/g, 'е').replace(/ы/g, 'и').replace(/й/g, 'и');
  function lev(a, b) {   // edit distance (with adjacent swaps)
    const m = a.length, n = b.length, d = [];
    for (let i = 0; i <= m; i++) { d[i] = [i]; for (let j = 1; j <= n; j++) d[i][j] = i ? 0 : j; }
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[m][n];
  }
  // does word w (loose) start with stem k (loose)? Allows one typo in stems of 4+ letters (two from 7), and an added aspect prefix
  const VPREF = /^(пере|про|при|под|по|за|на|вы|у|с)/;
  function stemHit(w, k) {
    if (w.startsWith(k)) return true;
    // a verb with an aspect prefix added (позвонил for звонил): strip one prefix and try again
    if (k.length >= 3 && VPREF.test(w) && !VPREF.test(k)) { const r = w.replace(VPREF, ''); if (r.startsWith(k)) return true; }
    if (k.length < 4 || w.length < k.length - 1 || w[0] !== k[0]) return false;
    if (k.length === 4 && (w[1] !== k[1] || (w.slice(0, 3) === k.slice(0, 3) && w[3] !== k[3] && w.length > 4))) return false;   // short stems: stricter
    const e = k.length >= 7 ? 2 : 1;
    for (let L = k.length - e; L <= k.length + e; L++) if (L <= w.length && lev(w.slice(0, L), k) <= e) return true;
    return false;
  }
  // Latin-letter text → Cyrillic (for showing a learner's Latin reply in Russian letters)
  function latinToCyrillic(text) { return String(text || '').replace(/[a-zšžčëè'’`]+/gi, w => { const c = latToCyr(w.toLowerCase()); return w[0] !== w[0].toLowerCase() ? c[0].toUpperCase() + c.slice(1) : c; }); }
  const NEG = new Set(['не', 'ни']);
  const PRED = /(ю|гу|ешь|ет|ем|ете|ут|ют|ит|им|ите|ат|ят|ть|ти|л|ла|ло|ли|лся|лась|лись|ен|на|но|ны|ся|сь|ен|ов|ова|ово|овы)$/;   // verbs and short adjectives
  function tutorMatch(text, turn) {
    const raw = String(text || '');
    const res = (ok, why, extra) => Object.assign({ ok, why, best: 0, cov: 0, missing: [] }, extra || {});
    if (raw.length > 600) return res(false, 'long');
    let t = norm(raw);
    if (!t) return res(false, 'keys');
    let ws = t.split(' ');
    const latin = ws.filter(w => /[a-zšžčëè]/.test(w));
    if (latin.length) {
      const en = latin.filter(w => englishy(w.replace(/[’`]/g, "'"))).length;
      if (en && en * 4 >= latin.length) return res(false, 'english');
    }
    const lw = ws.map(w => loose(/[a-zšžčëè]/.test(w) ? latToCyr(w) : w));   // working words (Cyrillic, loose)
    const said = (turn.say || []).map(m => norm(stripStress(m.ru).replace(/\{(name|place|any)\}/g, ' ')).split(' ').filter(Boolean).map(loose));
    // missing space: «менязовут» → «меня зовут», «яне» → «я не» (a model word followed by a model word or key)
    const mset = new Set([].concat(...said));
    const isKey = w => (turn.keys || []).some(g => g.some(k => k.length >= 3 && !k.includes(' ') && stemHit(w, loose(norm(k)))));
    const known = w => mset.has(w) || isKey(w) || [...mset].some(m => m.length >= 3 && w.startsWith(m));
    for (let i = 0; i < lw.length; i++) {
      const w = lw[i];
      if (mset.has(w)) continue;
      for (let j = Math.min(w.length - 2, 12); j >= 1; j--) {
        const a = w.slice(0, j), b = w.slice(j);
        if (a !== 'не' && mset.has(a) && known(b)) { lw.splice(i, 1, a, b); ws.splice(i, 1, a, b); break; }
      }
    }
    const negAt = i => i > 0 && NEG.has(lw[i - 1]);
    const modelsNeg = (turn.keys || []).some(g => g.some(k => /^(не|ни|нет|никогда)( |$)/.test(k)));   // the keys ask for a «не»
    const lt = ' ' + lw.join(' ') + ' ';
    // polarity of a stem in the model answers: a set of true (negated) / false
    const pol = k => { const s = new Set(); said.forEach(m => m.forEach((x, j) => { if (x.startsWith(k)) s.add(j > 0 && NEG.has(m[j - 1])); })); return s; };
    const has = k0 => {
      if (k0 === '{any}') return true;
      const k = loose(norm(k0));
      if (!k) return false;
      if (k.includes(' ')) return lt.includes(' ' + k) || lw.some(w => w.includes(k.replace(/ /g, '')));   // or written as one word
      if (/^[a-z0-9+]+$/.test(k)) return ws.some(w => /^[0-9+]/.test(k) ? w.startsWith(k) : w === k || (k.length > 1 && w.startsWith(k) && /\d/.test(w)));   // sizes (whole word), flight codes, numbers
      const P = pol(k);
      for (let i = 0; i < lw.length; i++) {
        if (!stemHit(lw[i], k)) continue;
        if (P.size ? P.has(negAt(i)) : (!negAt(i) || modelsNeg)) return true;
      }
      return false;
    };
    const groups = turn.keys || [];
    const miss = groups.filter(g => !g.some(has)).map(g => g[0]);
    let best = 0, cov = 0;
    said.forEach((mw, i) => {
      if (!mw.length) return;
      const hit = mw.filter(x => lw.some(w => w.slice(0, 4) === x.slice(0, 4))).length / mw.length;
      if (hit > cov) { cov = hit; best = i; }
    });
    const out = { best, cov: Math.round(cov * 100) / 100, missing: miss };
    if (miss.length) return res(false, groups.some(g => g.some(k => k.includes(' ') ? false : !has(k) && lw.some(w => stemHit(w, loose(norm(k)))))) ? 'negation' : 'keys', out);
    // negation flipped against the model answers: «не X» where the models only have X (a key word, or any word
    // of 4+ letters the models use), or X where the models only have «не X». Phrase keys such as «не работа» opt out.
    const p5 = w => w.slice(0, 5);
    const negPhrase = groups.some(g => g.some(k => /^не /.test(k) && has(k)));
    const keyHit = w => groups.some(g => g.some(k => k.length >= 3 && !k.includes(' ') && k !== '{any}' && stemHit(w, loose(norm(k)))));
    for (let i = 0; i < lw.length && !negPhrase; i++) {
      const w = lw[i], kh = w.length >= 3 && keyHit(w);
      if (ws[i].length < 4 && !kh) continue;
      const P = new Set();
      said.forEach(m => m.forEach((x, j) => { if (x.length >= 3 && p5(x) === p5(w)) P.add(j > 0 && NEG.has(m[j - 1])); }));
      const n = negAt(i);
      if (P.size ? !P.has(n) && (n || PRED.test(w)) : (n && kh && !modelsNeg)) return res(false, 'negation', out);
    }
    // an answer to a different question (turn.not), unless a key of 3+ letters is there too
    if (turn.not && turn.not.some(k => lw.some((w, i) => !negAt(i) && stemHit(w, loose(norm(k)))))) {
      const strong = groups.some(g => g.some(k => k.length >= 3 && k !== '{any}' && !k.includes(' ') && lw.some(w => w.startsWith(loose(norm(k))) && !turn.not.some(n => stemHit(w, loose(norm(n)))))));
      if (!strong) return res(false, 'other', out);
    }
    // «Нет, …» when every model answer is a yes
    if (lw[0] === 'нет' && !said.some(m => m.includes('нет') || m.includes('не')) && said.some(m => m[0] === 'да')) return res(false, 'negation', out);
    // a copy of the tutor's own line (more of it than of any model answer)
    if (turn.bot && turn.bot.ru) {
      const bw = norm(stripStress(turn.bot.ru)).split(' ').map(loose), p4 = w => w.slice(0, 4), share = (a, b) => a.filter(w => b.some(x => p4(x) === p4(w))).length / a.length;
      const inBot = share(lw, bw), ofBot = share(bw, lw), inModel = Math.max(0, ...said.map(m => share(lw, m)));
      if (lw.length >= Math.min(2, bw.length) && inBot >= 0.8 && ofBot >= 0.6 && inModel < inBot) return res(false, 'echo', out);
    }
    return res(true, '', out);
  }

  root.RUCore = { tutorMatch, latinToCyrillic, stripStress, norm, words, isCorrect, diffWords, dayNumber, newCard, review, preview, buildQueue,
                  fsrsNewCard, fsrsMigrate, fsrsReview, fsrsPreview, fsrsInterval, retrievability, buildMixedReview, itemGroup,
                  FSRS_W, FSRS_RETENTION, FSRS_MAX_IVL,
                  JCUKEN, PHONETIC_KEYS, codeLabel, letterForCode, codeForLetter, planFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RUCore;
})(typeof window !== 'undefined' ? window : globalThis);
