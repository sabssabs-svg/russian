// Text art: a static building in front, a slow text animation behind (snow, stars, aurora, rain).
// A different pairing each time; still frame only if the phone asks for less motion.
(function (root) {
  const SCENES = {
    'St Basil’s': [
      '         +           +           +         ',
      '        (_)    +    (_)    +    (_)        ',
      '       (___)  (_)  (___)  (_)  (___)       ',
      '        |#|  (___)  |#|  (___)  |#|        ',
      '        |#|   |#|  /___\\  |#|   |#|        ',
      '     ___|#|___|#|__|_|_|__|#|___|#|___     ',
      '    |___________________________________|  ',
    ],
    'Spasskaya Tower': [
      '                    *                     ',
      '                   /_\\                    ',
      '                  |___|                   ',
      '                  |(o)|                   ',
      '                 /_____\\                  ',
      '                 |  |  |                  ',
      '            _____|  |  |_____             ',
      '     ______|_W_W_|__|__|_W_W_|______      ',
    ],
    'Ostankino Tower': [
      '                    |                     ',
      '                    |                     ',
      '                   [=]                    ',
      '                    #                     ',
      '                   [#]                    ',
      '                   /#\\                    ',
      '                  / # \\                   ',
      '     ____________/__#__\\____________      ',
    ],
    'Winter Palace': [
      '        .   ^   .   ^   .   ^   .         ',
      '     ___|___|___|___|___|___|___|___      ',
      '    |_|_|_|_|_|_|_|_|_|_|_|_|_|_|_|_|     ',
      '    | | | | | | | |   | | | | | | | |     ',
      '    |_|_|_|_|_|_|_|_|_|_|_|_|_|_|_|_|     ',
      '    | | | | | | | |[ ]| | | | | | | |     ',
      '  __|_|_|_|_|_|_|_|___|_|_|_|_|_|_|_|__   ',
    ],
    'Vostok on the pad': [
      '                    ^                     ',
      '                   /_\\                    ',
      '                   | |                    ',
      '                   |C|                    ',
      '                  /| |\\                   ',
      '                 / | | \\                  ',
      '                /__|_|__\\                 ',
      '     _____________/^^^\\_____________      ',
    ],
  };
  const W = 44;
  const BACK = {
    snow: (t, x, y, H) => { const r = h => { const v = Math.sin(h) * 43758.5453; return v - Math.floor(v); };   // one flake per column, each its own speed and drift
      if (r(x * 7.1) < 0.45) return ' '; const sp = 0.15 + r(x * 3.3) * 0.25, yy = Math.floor((r(x * 1.7) * H + t * sp) % H); return y === yy ? (r(x * 9.9) > 0.7 ? '*' : '.') : ' '; },
    stars: (t, x, y) => { const s = Math.sin(x * 91.3 + y * 47.7) * 9631.7; const f = s - Math.floor(s); if (f < 0.94) return ' '; const tw = Math.sin(t * 0.25 + f * 40); return tw > 0.6 ? '*' : tw > -0.2 ? '.' : ' '; },
    aurora: (t, x, y) => { if (y > 3) return ' '; const v = Math.sin(x * 0.25 + t * 0.12) + Math.sin(x * 0.07 - t * 0.05); return Math.abs(v - (y - 1.5)) < 0.35 ? (y % 2 ? '~' : '-') : ' '; },
    rain: (t, x, y, H) => { const r = h => { const v = Math.sin(h) * 43758.5453; return v - Math.floor(v); };
      if (r(x * 5.3) < 0.6) return ' '; const yy = Math.floor((r(x * 2.1) * H + t * (0.6 + r(x) * 0.4)) % H); return y === yy ? '\'' : ' '; },
  };
  function frame(fg, back, t) {
    const H = fg.length + 2, out = [];
    for (let y = 0; y < H; y++) {
      const row = fg[y - 2] || ''; let line = '';
      const a = row.search(/\S/), z = row.replace(/\s+$/, '').length;   // inside the building's outline stays clear of snow and stars
      for (let x = 0; x < W; x++) { const c = row[x]; line += c && c !== ' ' ? c : (a >= 0 && x > a && x < z ? ' ' : BACK[back](t, x, y, H)); }
      out.push(line);   // every row the full width, so the picture never shifts as the background moves
    }
    return out.join('\n');
  }
  const RUArt = {
    timer: null,
    // el: a <pre>; title appears under the art in quiet text
    mount(el, opts) {
      if (!el) return;
      this.stop();
      const names = Object.keys(SCENES), name = (opts && opts.scene) || names[Math.floor(Math.random() * names.length)];
      const backs = Object.keys(BACK), back = (opts && opts.back) || backs[Math.floor(Math.random() * backs.length)];
      const still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.setAttribute('aria-hidden', 'true'); el.title = name;
      let t = 0; const draw = () => { el.textContent = frame(SCENES[name], back, t); t += 1; };
      draw();
      if (!still) this.timer = setInterval(() => { if (!document.body.contains(el)) return this.stop(); draw(); }, 140);
      return { name, back };
    },
    // Dark mode's start screen: the letters РУС between two strips of dots
    banner(el) {
      this.stop(); if (!el) return;
      const L = { Р: ['#### ', '#   #', '#### ', '#    ', '#    '], У: ['#   #', ' # # ', '  #  ', ' #   ', '#    '], С: [' ####', '#    ', '#    ', '#    ', ' ####'] };
      const rows = [0, 1, 2, 3, 4].map(y => '     ' + [...'РУС'].map(c => [...L[c][y]].map(z => z + z).join('')).join('  ') + '     '), strip = ':'.repeat(rows[0].length);
      el.title = 'РУС'; el.textContent = [strip, '', ...rows, '', strip].join('\n');
    },
    stop() { clearInterval(this.timer); this.timer = null; },
    scenes: Object.keys(SCENES), backs: Object.keys(BACK), frame, SCENES,
  };
  root.RUArt = RUArt;
})(typeof window !== 'undefined' ? window : globalThis);
