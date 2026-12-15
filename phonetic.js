/* RuPhon — Russian transliteration and English-reader phonetic respelling.
   Input may carry stress as U+0301 after the stressed vowel (сло́во). No dependencies.
   Browser: window.RuPhon. Node: module.exports. */
(function (root) {
  'use strict';
  var ACUTE = '́';
  var VOWELS = 'аеёиоуыэюя';
  var IOT = 'еёюя';
  var CONS = 'бвгджзйклмнпрстфхцчшщ';
  var HARD_ONLY = 'жшц';
  var SOFT_ONLY = 'чщй';
  var WORD_RE = /[А-Яа-яЁё́]+(?:-[А-Яа-яЁё́]+)*/g;

  function isVowel(ch) { return VOWELS.indexOf(ch) !== -1; }
  function stripStress(s) { return String(s).replace(/[́̀]/g, ''); }
  function hasStress(s) { return /[́ёЁ]/.test(String(s)); }

  /* ---------- transliteration ---------- */
  var TR = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ё': 'yo', 'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y',
    'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh',
    'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch', 'ъ': '', 'ы': 'y', 'ь': "'", 'э': 'e', 'ю': 'yu', 'я': 'ya' };

  function translit(s) {
    s = stripStress(s);
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s[i], lo = ch.toLowerCase();
      if (!(lo in TR)) { out += ch; continue; }
      var t = TR[lo];
      if (lo === 'е') {
        var prev = i > 0 ? s[i - 1].toLowerCase() : '';
        if (!prev || !/[а-яё]/.test(prev) || isVowel(prev) || prev === 'ь' || prev === 'ъ') t = 'ye';
      }
      if (ch !== lo && t) {
        var nextUpper = i + 1 < s.length && s[i + 1] !== s[i + 1].toLowerCase();
        t = nextUpper ? t.toUpperCase() : t[0].toUpperCase() + t.slice(1);
      }
      out += t;
    }
    return out;
  }

  /* ---------- letter array with stress flags ---------- */
  function toLetters(word) {
    var arr = [];
    for (var i = 0; i < word.length; i++) {
      var ch = word[i];
      if (ch === ACUTE) { if (arr.length) arr[arr.length - 1].st = true; continue; }
      if (ch === '-') continue;
      arr.push({ ch: ch.toLowerCase(), st: ch.toLowerCase() === 'ё' });
    }
    return arr;
  }
  function bareOf(arr) { return arr.map(function (x) { return x.ch; }).join(''); }

  // Replace a regex match in the letter array; stress flags of vowels carry over in order.
  function rewrite(arr, re, repl) {
    var bare = bareOf(arr), m, out = arr;
    re.lastIndex = 0;
    var parts = [], last = 0;
    var g = new RegExp(re.source, 'g');
    while ((m = g.exec(bare)) !== null) {
      if (m[0] === '') { g.lastIndex++; continue; }
      parts.push(arr.slice(last, m.index));
      var old = arr.slice(m.index, m.index + m[0].length);
      var flags = old.filter(function (x) { return isVowel(x.ch); }).map(function (x) { return x.st; });
      var rep = typeof repl === 'function' ? repl.apply(null, m) : m[0].replace(new RegExp(re.source), repl);
      var vi = 0, piece = [];
      for (var k = 0; k < rep.length; k++) {
        var c = rep[k], st = false;
        if (isVowel(c)) { st = vi < flags.length ? flags[vi] : false; vi++; }
        piece.push({ ch: c, st: st || c === 'ё' });
      }
      parts.push(piece);
      last = m.index + m[0].length;
    }
    if (!parts.length) return arr;
    parts.push(arr.slice(last));
    out = [].concat.apply([], parts);
    return out;
  }

  var OGO_KEEP = /^(не)?(много|строго|дорого|убого|полого|отлого|нагого|благого|отого)$/;

  function spellingRules(arr) {
    var bare = bareOf(arr);
    // что / чтобы / ничто / что-то ... : ч -> ш
    arr = rewrite(arr, /^(ни)?чт(о|обы)(то|нибудь|либо)?$/, function (m) { return m.replace('чт', 'шт'); });
    // чн -> шн in a fixed list
    if (/^(конечн|скучн|нарочн|яичниц|скворечн|прачечн|горчичник|двоечник|троечник|ску́чн)/.test(bare)) arr = rewrite(arr, /чн/, 'шн');
    // г -> в in сегодня and in -ого/-его endings
    if (/^пожалуйста$/.test(bare)) arr = rewrite(arr, /уйст/, 'ст');
    if (/^сегодня/.test(bare)) arr = rewrite(arr, /^сегодн/, 'севодн');
    if (/(ого|его)$/.test(bare) && bare.length > 3 && !OGO_KEEP.test(bare)) arr = rewrite(arr, /(о|е)го$/, '$1во');
    else if (bare === 'его') arr = rewrite(arr, /^его$/, 'ево');
    // -ться / -тся -> ца
    arr = rewrite(arr, /ть?ся$/, 'ца');
    // silent consonants
    arr = rewrite(arr, /вств/, 'ств');
    arr = rewrite(arr, /лнц/, 'нц');
    arr = rewrite(arr, /рдц/, 'рц');
    arr = rewrite(arr, /здн/, 'зн');
    arr = rewrite(arr, /стн/, 'сн');
    arr = rewrite(arr, /стл/, 'сл');
    // сч, зч, жч -> щ
    arr = rewrite(arr, /[сзж]ч/, 'щ');
    // гк / гч -> хк / хч (легко, мягкий)
    arr = rewrite(arr, /г([кч])/, 'х$1');
    return arr;
  }

  /* ---------- segments ---------- */
  var VOICED = { 'б': 'п', 'в': 'ф', 'г': 'к', 'д': 'т', 'ж': 'ш', 'з': 'с' };
  var VOICELESS = { 'п': 'б', 'ф': 'в', 'к': 'г', 'т': 'д', 'ш': 'ж', 'с': 'з' };
  function isObstruent(c) { return c in VOICED || c in VOICELESS || 'хцчщ'.indexOf(c) !== -1; }
  function isVoiceless(c) { return c in VOICELESS || 'хцчщ'.indexOf(c) !== -1; }
  var LAT = { 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'ж': 'zh', 'з': 'z', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n',
    'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh', 'щ': 'shch' };
  var VBASE = { 'а': 'a', 'о': 'o', 'у': 'u', 'ы': 'y', 'э': 'E', 'и': 'i', 'е': 'e', 'ё': 'o', 'ю': 'u', 'я': 'a' };

  function segments(arr) {
    var seg = [];
    for (var i = 0; i < arr.length; i++) {
      var ch = arr[i].ch, next = i + 1 < arr.length ? arr[i + 1].ch : '', prev = i > 0 ? arr[i - 1].ch : '';
      if (CONS.indexOf(ch) !== -1) {
        var soft = SOFT_ONLY.indexOf(ch) !== -1 || (HARD_ONLY.indexOf(ch) === -1 && 'еёиюяь'.indexOf(next) !== -1);
        seg.push({ t: 'C', c: ch, soft: soft, sign: next === 'ь' && HARD_ONLY.indexOf(ch) === -1 && ch !== 'й' && 'чщ'.indexOf(ch) === -1 });
      } else if (isVowel(ch)) {
        var afterSep = prev === 'ь' || prev === 'ъ';
        var glide = (IOT.indexOf(ch) !== -1 && (!prev || isVowel(prev) || afterSep)) || (ch === 'и' && afterSep);
        if (glide) seg.push({ t: 'J' });
        seg.push({ t: 'V', v: VBASE[ch], letter: ch, st: arr[i].st, iot: IOT.indexOf(ch) !== -1 });
      }
      // ь, ъ produce no segment
    }
    // voicing assimilation, right to left
    for (var j = seg.length - 1; j >= 0; j--) {
      var s = seg[j];
      if (s.t !== 'C' || !isObstruent(s.c)) continue;
      var n = seg[j + 1];
      if (!n) { if (s.c in VOICED) s.c = VOICED[s.c]; continue; }
      if (n.t !== 'C' || !isObstruent(n.c)) continue;
      if (isVoiceless(n.c)) { if (s.c in VOICED) s.c = VOICED[s.c]; }
      else if (n.c !== 'в' && s.c in VOICELESS) s.c = VOICELESS[s.c];
    }
    return seg;
  }

  var ONSET2 = /^(pr|br|tr|dr|kr|gr|fr|vr|khr|pl|bl|kl|gl|fl|vl|sl|st|sp|sk|zd|zg|zv|sv)$/;

  function syllabify(seg) {
    var vi = [];
    seg.forEach(function (s, i) { if (s.t === 'V') vi.push(i); });
    if (!vi.length) return [seg];
    var cuts = [];
    for (var k = 0; k < vi.length - 1; k++) {
      var a = vi[k], b = vi[k + 1], cl = seg.slice(a + 1, b), n = cl.length;
      var onset;
      if (n <= 1) onset = n;
      else {
        onset = 1;
        var last = cl[n - 1], pen = cl[n - 2];
        if (last.t === 'C' && pen.t === 'C' && !pen.sign && pen.c !== 'й' && ONSET2.test(LAT[pen.c] + LAT[last.c])) onset = 2;
        if (last.t === 'J') onset = 1;
      }
      cuts.push(b - onset);
    }
    var out = [], start = 0;
    cuts.forEach(function (c) { out.push(seg.slice(start, c)); start = c; });
    out.push(seg.slice(start));
    return out;
  }

  function renderVowel(s, ctx) {
    var v = s.v, full = ctx.full, hardOnly = ctx.hardOnly, chsh = ctx.chsh;
    if (full) {
      if (v === 'a') return 'ah';
      if (v === 'o') return ctx.open ? 'oh' : 'o';
      if (v === 'u') return 'oo';
      if (v === 'y') return 'ih';
      if (v === 'E' || v === 'e') return ctx.open ? 'eh' : 'e';
      if (v === 'i') return hardOnly ? 'ih' : 'ee';
    }
    // unstressed
    if (v === 'u') return 'oo';
    if (v === 'y') return 'ih';
    if (v === 'i') return hardOnly ? 'ih' : 'ee';
    if (v === 'E') return 'e';
    var soft = s.iot || chsh;
    if (v === 'a' || v === 'o') {
      if (soft && !(v === 'o' && !s.iot && !chsh)) {
        if (hardOnly) return ctx.final ? 'uh' : 'ih';
        return ctx.final ? 'uh' : 'ee';
      }
      if (hardOnly && v === 'o' && !ctx.final) return 'uh';
      return ctx.initial ? 'a' : 'uh';
    }
    if (v === 'e') {
      if (hardOnly) return ctx.final ? 'eh' : 'ih';
      return ctx.final ? 'eh' : 'ee';
    }
    return v;
  }

  function phonWord(word) {
    var arr = spellingRules(toLetters(word));
    var seg = segments(arr);
    var nVow = seg.filter(function (s) { return s.t === 'V'; }).length;
    var known = arr.some(function (x) { return x.st; });
    var mono = nVow <= 1;
    var syl = syllabify(seg);
    var flat = [].concat.apply([], syl);
    var parts = syl.map(function (sy) {
      var txt = '', stressed = false;
      sy.forEach(function (s, i) {
        var gi = flat.indexOf(s), prev = flat[gi - 1], next = flat[gi + 1];
        if (s.t === 'C') {
          if (s._skip) return;
          var l = LAT[s.c];
          if (s.soft && next && next.t === 'C' && s.sign) l += "'";
          if (s.soft && !next && s.sign) l += "'";
          txt += l;
          s._r = l;
        } else if (s.t === 'J') {
          txt += 'y';
        } else {
          if (s.st) stressed = true;
          var ctx = {
            full: mono || !known || s.st,
            open: i === sy.length - 1,
            final: !next,
            initial: !prev,
            hardOnly: prev && prev.t === 'C' && HARD_ONLY.indexOf(prev.c) !== -1,
            chsh: prev && prev.t === 'C' && 'чщ'.indexOf(prev.c) !== -1
          };
          var r = renderVowel(s, ctx);
          if (next && next.t === 'C' && next.c === 'й') {
            if (r === 'ee' || r === 'ih') r = 'i';
            else if (r === 'ah' || r === 'uh') r = 'a';
            else if (r === 'eh') r = 'e';
            if (r === 'a' && (!flat[gi + 2] || flat[gi + 2].t !== 'V')) { r = 'ai'; next._skip = true; }
          }
          var softPrev = prev && ((prev.t === 'C' && prev.soft && SOFT_ONLY.indexOf(prev.c) === -1) || false);
          if (softPrev && !/^(ee|ih|i)/.test(r)) r = 'y' + r;
          // iotated vowel at start / after vowel already has its J glide
          txt += r;
        }
      });
      return { txt: txt, up: stressed && known && !mono };
    });
    return parts.map(function (p) { return p.up ? p.txt.toUpperCase() : p.txt; }).join('-');
  }

  function phonetic(s) {
    return String(s).replace(WORD_RE, function (w) { return phonWord(w); });
  }

  var api = { translit: translit, phonetic: phonetic, stripStress: stripStress, hasStress: hasStress };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.RuPhon = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
