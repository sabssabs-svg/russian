// Learner record: every answer from every mode lands here; the plan, coach and tests read from it.
// Pure logic (no DOM), so Node tests can run it. Stored inside the profile as P.lr.
(function (root) {
  const H = 20, MIN = 5, WEAK = 0.7, FIXED = 0.85, EVMAX = 4000;
  const ratio = h => (h.length ? h.split('').filter(c => c === '1').length / h.length : 1);

  function rec(P) { const R = P.lr = P.lr || { v: 1, ev: [], st: {}, tests: [] }; R.ev = R.ev || []; R.st = R.st || {}; R.tests = R.tests || []; return R; }

  // One attempt at one thing. key: 'w:<word id>', 'g:<unit id>', 'gi:<drill id>', 'snd:<sound id>', 'let:<letter>', 'tut:<dialogue>', 'test:<kind>'
  // One word, letter or line is a single small thing: 5 tries with at most 1 slip clears it. Sounds and grammar units are broad, so they keep the longer rule.
  const SMALL = /^(w|let|say|tut):/;
  function bump(R, key, ok, day) {
    const s = R.st[key] = R.st[key] || { n: 0, ok: 0, h: '' };
    s.n++; if (ok) s.ok++; s.d = day;
    s.h = (s.h + (ok ? '1' : '0')).slice(-H);
    if (s.w) {   // weak: fixed after 85% over the next 20 tries
      s.r = ((s.r || '') + (ok ? '1' : '0')).slice(-H);
      if (SMALL.test(key) ? s.r.length >= MIN && ratio(s.r.slice(-MIN)) >= 0.8 : s.r.length >= H && ratio(s.r) >= FIXED) { s.w = 0; s.fx = day; s.h = s.h.slice(-MIN); delete s.r; }
    } else if (s.h.length >= MIN && ratio(s.h) < WEAK) { s.w = 1; s.since = day; s.r = ''; }
    return s;
  }
  function log(P, key, ok, day, tags) {
    const R = rec(P);
    R.ev.push([day, key, ok ? 1 : 0]);
    if (R.ev.length > EVMAX) R.ev.splice(0, R.ev.length - EVMAX);
    bump(R, key, ok, day);
    (tags || []).forEach(t => t && t !== key && bump(R, t, ok, day));
  }
  const acc = s => ratio(s.h || '');

  // Weak spots, worst first. prefix filters ('snd:', 'w:', 'g:', 'let:')
  function weak(P, prefix, limit) {
    const R = rec(P);
    return Object.entries(R.st).filter(([k, s]) => s.w && (!prefix || k.startsWith(prefix)))
      .map(([k, s]) => ({ key: k, acc: acc(s), n: s.n, since: s.since }))
      .sort((a, b) => a.acc - b.acc || b.n - a.n).slice(0, limit || 99);
  }
  // Everything touched in a day range (for "review a day")
  function touched(P, from, to, prefix) {
    const seen = new Set();
    rec(P).ev.forEach(([d, k]) => { if (d >= from && d <= to && (!prefix || k.startsWith(prefix))) seen.add(k); });
    return [...seen];
  }
  function missed(P, from, to, prefix) {
    const m = new Set();
    rec(P).ev.forEach(([d, k, ok]) => { if (!ok && d >= from && d <= to && (!prefix || k.startsWith(prefix))) m.add(k); });
    return [...m];
  }
  function daysWithWork(P) { return [...new Set(rec(P).ev.map(e => e[0]))].sort((a, b) => b - a); }

  // Sounds in a word that English speakers often get wrong (used to tag speaking and dictation results)
  // most specific first: a wrong word counts against its first (rarest) sound only
  const SOUND_RX = [['y-i', /ы/], ['sh-shch', /щ/], ['ts-s', /ц/], ['kh-k', /х/], ['zh-sh', /ж/], ['e-e', /э/], ['hard-soft', /[бвдзлмнпрстф]ь/], ['ch', /ч/], ['r-l', /р/], ['y-glide', /(^|[аеёиоуыэюяъь])[еёюя]/]];
  function soundsIn(word) {
    const w = String(word || '').toLowerCase().normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
    const v = w.replace(/^что/, 'што');   // что, чтобы: ч said as ш
    return SOUND_RX.filter(([, rx]) => rx.test(v)).map(([id]) => 'snd:' + id);
  }
  // Tag each word of a diff result: wrong words count against their sounds, right words for them
  function logWords(P, words, day, src) {
    (words || []).forEach(x => { const t = soundsIn(x.word); if (!t.length) return; (x.ok ? t : t.slice(0, 1)).forEach(k => log(P, k, x.ok, day, [])); });
    if (src) log(P, src, (words || []).every(x => x.ok), day, []);
  }

  // Bring older progress into the record once (letters, ear sets, word lapses)
  function migrate(P, day) {
    const R = rec(P); if (R.migrated) return;
    const seed = (key, ok, total) => { const n = Math.min(total, H); if (!n) return; const good = Math.round(ok / Math.max(1, total) * n);
      for (let i = 0; i < n; i++) bump(R, key, i >= n - good ? 1 : 0, day); };
    const obj = x => (x && typeof x === 'object' ? x : {});   // older profiles can hold odd values: skip them rather than fail
    Object.entries(obj(P.alpha)).forEach(([l, s]) => { s = obj(s); seed('let:' + l, +s.ok || 0, (+s.ok || 0) + (+s.miss || 0)); });
    Object.entries(obj(P.ear)).forEach(([id, s]) => { s = obj(s); seed('snd:' + id, +s.ok || 0, +s.n || 0); });
    Object.entries(obj(P.cards)).forEach(([id, c]) => { c = obj(c); if ((+c.lapses || 0) >= 2) seed('w:' + id, 2, 2 + (+c.lapses)); });
    R.migrated = day;
  }

  // ---- The day's plan: 30 min core in a fixed order, then a ranked optional list ----
  // ctx: { alphaDone, weekday, dueWords, gramDue, weak: [...], short, levelCheckDue, testDone }
  function planCore(ctx) {
    if (ctx.short) return { label: 'Short day (minimum)', items: [['words', 5, 'Reviews', 'A minimum day still counts']] };
    if (!ctx.alphaDone) return { label: 'Alphabet stage', items: [['alphabet', 15, 'Letters', 'Learn to read first'], ['ear', 8, 'Ear training', 'Hear the sounds apart'], ['listening', 7, 'Listening', 'Get used to the sound of Russian']] };
    if (ctx.weekday === 0) {
      const check = !!ctx.levelCheckDue;
      return { label: 'Sunday: review and test', items: [
        ['review', check ? 15 : 20, 'Weekly review', "This week's words, missed grammar and weak sounds"],
        ['test', check ? 15 : 10, check ? 'Level check' : 'Weekly test', check ? 'Every 4th Sunday: see which level fits now' : '20 quick questions on this week']] };
    }
    // Adapts within fixed bounds, so the day stays 30 minutes and every part keeps a place:
    // more weak spots -> longer drill (3-8 min); a review backlog -> more reviews, less new (Words 8-12, Grammar 3-7)
    const behind = (ctx.dueWords || 0) > 60;
    const weak = ctx.weak || [], w = weak[0], nWeak = weak.length;
    const drill = nWeak >= 3 ? 8 : nWeak ? 5 : 3;
    let words = behind ? 12 : 8, gram = 30 - words - drill - 6 - 4;
    if (gram < 3) { words -= 3 - gram; gram = 3; }
    const gw = weak.find(x => x.kind === 'g'), sw = weak.find(x => x.kind === 'snd');
    return { label: 'Core 30 minutes', items: [
      ['words', words, 'Reviews and new words', (ctx.dueWords || 0) + ' words due' + (behind ? ', so fewer new words today' : '') + (ctx.newPer ? ` · ${ctx.newPer} new` + (ctx.newWhy ? ` (${ctx.newWhy})` : '') : '')],
      ['coach', drill, 'Weak spot', w ? 'Drill: ' + w.label + (nWeak > 1 ? ` (+${nWeak - 1} more)` : '') : 'Nothing weak yet: a quick sound check'],
      ['grammar', gram, 'Grammar step', gw ? 'First: ' + gw.label.replace('Grammar: ', '') + ', then new' : ctx.gramDue ? ctx.gramDue + ' grammar items due, then the next unit' : 'Next unit'],
      ['reading', 6, 'Listen and read', 'A text where you know 95–98% of the words'],
      ['speaking', 4, 'Speak', sw ? 'Shadow lines, then check: ' + sw.label.replace('Sound: ', '') : 'Tutor or shadowing']] };
  }
  // New words per day, nudged to keep word recall near 85-90% (Wilson et al. 2019; FSRS default 90% retention):
  // recall under 80% over the last week -> 5 fewer; over 92% with a small backlog -> 5 more; within the user's range 5-20.
  function adaptNew(P, day, base, due) {
    if ((due || 0) > 60) return { n: Math.max(3, Math.floor(base / 2)), why: '' };   // a backlog: halve the new words until it clears
    const ev = rec(P).ev.filter(([d, k]) => d > day - 7 && k.startsWith('w:'));
    if (ev.length < 40) return { n: base, why: '' };
    const acc = ev.reduce((a, e) => a + e[2], 0) / ev.length;
    if (acc < 0.8) return { n: Math.max(5, base - 5), why: 'recall ' + Math.round(acc * 100) + '% this week' };
    if (acc > 0.92 && (due || 0) < 40) return { n: Math.max(base, Math.min(20, base + 5)), why: 'recall ' + Math.round(acc * 100) + '% this week' };
    return { n: base, why: '' };
  }
  // Nation's four strands: roughly equal time for meaning-focused input, output, language-focused study and fluency
  const STRAND = { reading: 'input', listening: 'input', video: 'input', speaking: 'output', practice: 'output', freechat: 'output', roleplay: 'output',
    words: 'study', grammar: 'study', alphabet: 'study', ear: 'study', coach: 'study', review: 'study', test: 'study', free: 'fluency', shadow: 'fluency' };
  function strands(mins) { const o = { input: 0, output: 0, study: 0, fluency: 0 }; Object.entries(mins).forEach(([m, v]) => { if (STRAND[m]) o[STRAND[m]] += v; }); return o; }
  // pool: [[mode, title]]; mins: minutes this week per mode; boosts: {mode: reason}
  // pool: [[mode, title, strand?]]; ranked by the least-used strand this week, then least-used mode
  function planOptional(pool, mins, boosts) {
    const st = strands(mins);
    return pool.map(([m, t, sd]) => ({ mode: m, title: t, why: (boosts || {})[m] || '', score: st[sd || STRAND[m]] * 0.5 + (mins[m] || 0) - ((boosts || {})[m] ? 60 : 0) }))
      .sort((a, b) => a.score - b.score);
  }
  function levelCheckDue(P, day, weekday) {
    if (weekday !== 0) return false;
    const last = rec(P).tests.filter(t => t.kind === 'level').map(t => t.day).sort((a, b) => b - a)[0];
    const first = (P.days || []).slice().sort((a, b) => a - b)[0];
    if (last == null) return first != null && day - first >= 21;
    return day - last >= 28;
  }

  // ---- Tests ----
  // A simple seeded shuffle so a test is the same if reopened the same day
  function rng(seed) { let s = seed >>> 0 || 1; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296; }
  function pick(arr, n, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
  // Russian → English choice with three wrong answers from the same level
  function wordItem(w, byLevel, r) {
    const pool = [...new Set((byLevel[w.level] || []).map(x => x.en))].filter(e => e !== w.en);
    const opts = pick([w.en].concat(pick(pool, 3, r)), 4, r);
    return { type: 'mc', key: 'w:' + w.id, q: w.ru, ru: true, opts, ans: w.en, part: 'w', level: w.level };
  }
  function gramItems(unitId, pretest, n, r) { return pick(pretest[unitId] || [], n, r).map(q => ({ type: 'mc', key: 'g:' + unitId, q: q.q, ru: /[а-яё]/i.test(q.q), opts: q.options, ans: q.answer, part: 'g' })); }
  // data: { words, pretest, ear, units }
  function weekTest(P, data, day) {
    const r = rng(day * 7 + 3), byLevel = {};
    data.words.forEach(w => (byLevel[w.level] = byLevel[w.level] || []).push(w));
    const wmap = Object.fromEntries(data.words.map(w => [w.id, w]));
    let wids = touched(P, day - 7, day, 'w:').map(k => k.slice(2)).filter(id => wmap[id]);
    if (wids.length < 10) wids = wids.concat(Object.keys(P.cards || {}).filter(id => wmap[id] && !wids.includes(id)));
    if (wids.length < 10) wids = wids.concat(data.words.slice(0, 40).map(w => w.id).filter(id => !wids.includes(id)).slice(0, 10 - wids.length));   // a new learner: the first words
    const items = pick(wids, 10, r).map(id => wordItem(wmap[id], byLevel, r));
    let units = [...new Set(touched(P, day - 7, day, 'gi:').concat(touched(P, day - 7, day, 'g:')).map(k => k.split(':')[1]))].filter(u => data.pretest[u]);
    if (!units.length) units = Object.keys(P.units || {}).filter(u => data.pretest[u]);
    if (!units.length) units = Object.keys(data.pretest).slice(0, 2);
    const g = []; pick(units, 6, r).forEach(u => g.push(...gramItems(u, data.pretest, Math.max(1, Math.ceil(6 / Math.min(6, units.length))), r)));
    items.push(...g.slice(0, 6));
    const ws = weak(P, 'snd:').map(x => x.key.slice(4));
    const sets = data.ear.filter(s => ws.includes(s.id)).concat(pick(data.ear.filter(s => !ws.includes(s.id)), data.ear.length, r));
    pick(sets.slice(0, 3), 3, r).forEach(s => pick(s.items, 1, r).forEach(it => items.push({ type: 'ear', key: 'snd:' + s.id, ru: it.ru, opts: it.opts, ans: it.ru, en: it.en, part: 'e' })));
    const sw = items.find(x => x.part === 'w'); if (sw) items.push({ type: 'say', key: 'test:say', ru: sw.q, en: sw.ans, part: 's' });
    return items;
  }
  // Level check: 5 questions per level; 4+ right moves up, 2 or fewer moves down, otherwise stop there
  const LV = ['A1', 'A2', 'B1', 'B2', 'C1'];
  function levelItems(data, level, day) {
    const r = rng(day * 13 + LV.indexOf(level) + 1), byLevel = {};
    data.words.forEach(w => (byLevel[w.level] = byLevel[w.level] || []).push(w));
    const items = pick(byLevel[level] || [], 3, r).map(w => wordItem(w, byLevel, r));
    const us = data.units.filter(u => u.level === level && data.pretest[u.id]).map(u => u.id);
    pick(us, 2, r).forEach(u => items.push(...gramItems(u, data.pretest, 1, r)));
    while (items.length < 5 && byLevel[level] && byLevel[level].length > 3) items.push(wordItem(pick(byLevel[level], 1, r)[0], byLevel, r));
    return items;
  }
  // st: { level, seen: {A1: score}, done }. Returns the next state after a block of 5 at st.level scored `score`
  function levelStep(st, score) {
    const seen = Object.assign({}, st.seen, { [st.level]: score }), i = LV.indexOf(st.level);
    const up = score >= 4 && i < LV.length - 1 && seen[LV[i + 1]] == null, down = score <= 2 && i > 0 && seen[LV[i - 1]] == null;
    if (up) return { level: LV[i + 1], seen, done: false };
    if (down) return { level: LV[i - 1], seen, done: false };
    const passed = LV.filter(l => seen[l] != null && seen[l] >= 3);
    const result = passed.length ? passed[passed.length - 1] : 'A1';
    return { level: st.level, seen, done: true, result };
  }
  function saveTest(P, t) { rec(P).tests.push(t); }

  root.RULearner = { adaptNew, strands, STRAND, rec, log, logWords, weak, touched, missed, daysWithWork, soundsIn, migrate, acc, planCore, planOptional, levelCheckDue, weekTest, levelItems, levelStep, saveTest, LV };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.RULearner;
})(typeof window !== 'undefined' ? window : globalThis);
