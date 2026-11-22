// Light line: a glowing line (like an LED strip) to put along the bottom of the screen, just above the taskbar.
// Four effects, each can be switched off: pulse on the bass, light waves on the beat, spectrum, song progress.
Orbit.register({
  type: 'light-line',
  name: 'Light line',
  description: 'A glowing line for the bottom of the screen that moves with the music.',
  defaultSize: {w: 1920, h: 90},
  dockBottom: true,   // added full width at the bottom of the screen (right above the taskbar)
  props: [
    {key: 'lineY', label: 'Line position in the box', type: 'select', options: [['bottom', 'Bottom'], ['middle', 'Middle'], ['top', 'Top']], default: 'bottom'},
    {key: 'thickness', label: 'Thickness', type: 'range', min: 1, max: 14, step: .5, default: 3},
    {key: 'colorMode', label: 'Colour', type: 'select', options: [['cover', 'Gradient from album cover'], ['accent', 'Album cover colour'], ['custom', 'Custom'], ['rainbow', 'Rainbow']], default: 'cover'},
    {key: 'color', label: 'Custom colour', type: 'color', default: '#5ad1ff', showIf: {colorMode: 'custom'}},
    {key: 'glow', label: 'Glow', type: 'range', min: 0, max: 2, step: .05, default: 1},
    {key: 'fadeEnds', label: 'Fade out at both ends', type: 'toggle', default: false},

    {key: 'pulse', label: 'Pulse on the bass', type: 'toggle', default: true},
    {key: 'pulseAmt', label: 'Pulse strength', type: 'range', min: .1, max: 2, step: .05, default: 1, showIf: {pulse: true}},

    {key: 'waves', label: 'Light waves on the beat', type: 'toggle', default: true},
    {key: 'waveFrom', label: 'Waves start from', type: 'select', options: [['center', 'The centre'], ['edges', 'Both edges'], ['left', 'The left'], ['random', 'Random spots']], default: 'center', showIf: {waves: true}},
    {key: 'waveSpeed', label: 'Wave speed', type: 'range', min: .2, max: 3, step: .05, default: 1, showIf: {waves: true}},
    {key: 'waveLength', label: 'Wave length', type: 'range', min: 30, max: 600, step: 10, default: 180, showIf: {waves: true}},

    {key: 'spectrum', label: 'Spectrum (the line ripples with the sound)', type: 'toggle', default: true},
    {key: 'specLayout', label: 'Spectrum layout', type: 'select', options: [['center', 'Bass in the middle'], ['edges', 'Bass at both edges'], ['ltr', 'Bass on the left']], default: 'center', showIf: {spectrum: true}},
    {key: 'specHeight', label: 'Spectrum height (px)', type: 'range', min: 4, max: 200, step: 1, default: 34, showIf: {spectrum: true}},
    {key: 'specDir', label: 'Ripples go', type: 'select', options: [['up', 'Up'], ['both', 'Up and down'], ['down', 'Down']], default: 'up', showIf: {spectrum: true}},
    {key: 'sensitivity', label: 'Sensitivity', type: 'range', min: .3, max: 3, step: .05, default: 1.1, showIf: {spectrum: true}},

    {key: 'progress', label: 'Song progress', type: 'toggle', default: true},
    {key: 'unplayed', label: 'Brightness of the part still to play', type: 'range', min: 0, max: 1, step: .05, default: .35, showIf: {progress: true}},
    {key: 'progressDot', label: 'Glowing dot at the current position', type: 'toggle', default: true, showIf: {progress: true}},
  ],

  create(root, {util, editor}){
    const cv = util.canvas(root);
    let P = {}, w = 0, h = 0, geo = {}, t = 0, lastBeat = -1;
    const waves = [];   // {x, dir, age, s}

    const hsl = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = k => { const x = (k + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1))); }; return [f(0), f(8), f(4)]; };
    const hueOf = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; const hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (hh * 60 + 360) % 360; };

    // horizontal colour gradient for the line
    function gradient(g, music, alpha){
      const gr = g.createLinearGradient(0, 0, w, 0);
      let stops;
      if (P.colorMode === 'custom') { const c = util.hexToRgb(P.color); stops = [c, c, c]; }
      else if (P.colorMode === 'accent') { const c = music.accent; stops = [c, c, c]; }
      else if (P.colorMode === 'rainbow') { const o = (t * 25) % 360; stops = [0, 1, 2, 3, 4].map(i => hsl((o + i * 72) % 360, .9, .6)); }
      else { const hh = hueOf(music.accent); stops = [hsl((hh + 330) % 360, .85, .6), music.accent, hsl((hh + 35) % 360, .85, .62)]; }
      // sample the colours every 10 % so the ends can fade smoothly
      const colorAt = pos => { const f = pos * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(f)), k = f - i; return stops[i].map((v, j) => v + (stops[i + 1][j] - v) * k); };
      for (let s = 0; s <= 10; s++) {
        const pos = s / 10, fade = P.fadeEnds ? Math.min(1, Math.min(pos, 1 - pos) / .15) : 1;
        gr.addColorStop(pos, util.rgba(colorAt(pos), alpha * fade));
      }
      return gr;
    }
    // where the spectrum reads a band for horizontal position u (0…1)
    function bandAt(music, u){
      let d = u;
      if (P.specLayout === 'center') d = Math.abs(u - .5) * 2;
      else if (P.specLayout === 'edges') d = 1 - Math.abs(u - .5) * 2;
      return Math.min(1.3, util.band(music.spectrum, d * .85, 1) * P.sensitivity);
    }

    return {
      update(p){ P = p; },
      resize(nw, nh){ w = nw; h = nh; geo = cv.size(w, h); },
      frame(music, dt){
        const g = cv.ctx; t += dt;
        g.clearRect(0, 0, geo.W, geo.H);
        if (!w) return;
        const live = !!music.track || editor;
        const pulse = P.pulse ? music.bass * P.pulseAmt : 0;
        const T = P.thickness * (1 + pulse * .6);
        const room = T * (2 + 3 * P.glow) + 2;
        const baseY = P.lineY === 'top' ? room : P.lineY === 'middle' ? h / 2 : h - Math.min(room, h / 2) * .5 - T / 2;
        const amp = P.spectrum ? P.specHeight : 0, dirSign = P.specDir === 'down' ? 1 : -1;

        // the line's shape: flat, or rippling with the spectrum
        const N = Math.max(24, Math.min(240, Math.round(w / 8)));
        const pts = [];
        for (let i = 0; i <= N; i++) {
          const u = i / N, x = u * w;
          let y = baseY;
          if (amp) {
            const v = bandAt(music, u) * amp;
            // "both": a travelling wave whose height follows the sound; otherwise the line bends up (or down)
            y = P.specDir === 'both' ? baseY + v * .6 * Math.sin(u * Math.PI * 28 + t * 4) : baseY + dirSign * v;
          }
          pts.push([x, y]);
        }
        const path = new Path2D();
        path.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; path.quadraticCurveTo(pts[i][0], pts[i][1], mx, my); }
        path.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
        const yAt = x => { const f = Math.max(0, Math.min(N, x / w * N)), i = Math.floor(f), k = f - i, a = pts[i], b = pts[Math.min(N, i + 1)]; return a[1] + (b[1] - a[1]) * k; };

        // song progress: the part already played is bright, the rest dimmer
        const prog = P.progress && music.track && music.track.duration && music.time != null ? Math.min(1, music.time / music.track.duration) : (P.progress && editor ? .42 : null);
        const px = prog == null ? w : prog * w;
        const brightness = .55 + Math.min(.45, pulse * .45);
        g.lineCap = 'round'; g.lineJoin = 'round';
        const stroke = (alpha, clipFrom, clipTo) => {
          if (clipTo <= clipFrom) return;
          g.save(); g.beginPath(); g.rect(clipFrom, 0, clipTo - clipFrom, h); g.clip();
          g.globalCompositeOperation = 'lighter';
          if (P.glow > 0) {
            g.strokeStyle = gradient(g, music, .12 * alpha * P.glow); g.lineWidth = T * (4 + 4 * P.glow); g.stroke(path);
            g.strokeStyle = gradient(g, music, .28 * alpha * Math.min(1, P.glow)); g.lineWidth = T * 2.4; g.stroke(path);
          }
          g.strokeStyle = gradient(g, music, .95 * alpha); g.lineWidth = T; g.stroke(path);
          g.globalCompositeOperation = 'source-over';
          g.strokeStyle = `rgba(255,255,255,${.55 * alpha})`; g.lineWidth = Math.max(.6, T * .35); g.stroke(path);   // hot white core
          g.restore();
        };
        const a = live ? brightness : .35;
        stroke(a, 0, px);
        if (prog != null) stroke(a * P.unplayed, px, w);

        // light waves running along the line on each beat
        if (P.waves && music.beat && t - lastBeat > .18) {
          lastBeat = t;
          const s = Math.min(1.3, .5 + music.bass);
          if (P.waveFrom === 'center') waves.push({x: w / 2, dir: 1, age: 0, s}, {x: w / 2, dir: -1, age: 0, s});
          else if (P.waveFrom === 'edges') waves.push({x: 0, dir: 1, age: 0, s}, {x: w, dir: -1, age: 0, s});
          else if (P.waveFrom === 'left') waves.push({x: 0, dir: 1, age: 0, s});
          else { const x = Math.random() * w; waves.push({x, dir: 1, age: 0, s}, {x, dir: -1, age: 0, s}); }
          while (waves.length > 24) waves.shift();
        }
        if (P.waves) {
          g.save(); g.globalCompositeOperation = 'lighter';
          const speed = Math.max(w, 900) * .55 * P.waveSpeed;
          for (let i = waves.length - 1; i >= 0; i--) {
            const wv = waves[i]; wv.age += dt;
            const head = wv.x + wv.dir * wv.age * speed, life = 1 - wv.age / (w / speed * 1.1);
            if (life <= 0 || head < -P.waveLength || head > w + P.waveLength) { waves.splice(i, 1); continue; }
            const tail = head - wv.dir * P.waveLength, x0 = Math.min(head, tail), x1 = Math.max(head, tail);
            const gr = g.createLinearGradient(tail, 0, head, 0);
            const col = util.mixWhite(P.colorMode === 'custom' ? util.hexToRgb(P.color) : music.accent, .55);
            // a comet of light: transparent tail, bright head
            gr.addColorStop(0, util.rgba(col, 0)); gr.addColorStop(.75, util.rgba(col, .55 * life * wv.s)); gr.addColorStop(1, util.rgba(util.mixWhite(col, .6), .95 * life * wv.s));
            g.beginPath();
            for (let x = x0; x <= x1; x += 4) { const y = yAt(x); x === x0 ? g.moveTo(x, y) : g.lineTo(x, y); }
            g.lineCap = 'butt';
            g.strokeStyle = gr; g.globalAlpha = .22; g.lineWidth = T * 4; g.stroke();    // soft halo
            g.globalAlpha = 1; g.lineWidth = Math.max(1, T * 1.1); g.stroke();          // bright core
            g.lineCap = 'round';
          }
          g.restore();
        }

        // glowing dot at the current position
        if (prog != null && P.progressDot) {
          const y = yAt(px), r = T * 1.6 + 2 + pulse * 3;
          const col = util.mixWhite(P.colorMode === 'custom' ? util.hexToRgb(P.color) : music.accent, .4);
          g.save(); g.globalCompositeOperation = 'lighter';
          const gr = g.createRadialGradient(px, y, 0, px, y, r * 5);
          gr.addColorStop(0, util.rgba(col, .9)); gr.addColorStop(.3, util.rgba(col, .35)); gr.addColorStop(1, util.rgba(col, 0));
          g.fillStyle = gr; g.beginPath(); g.arc(px, y, r * 5, 0, Math.PI * 2); g.fill();
          g.restore();
          g.fillStyle = '#fff'; g.beginPath(); g.arc(px, y, r * .55, 0, Math.PI * 2); g.fill();
        }
      },
      destroy(){ cv.el.remove(); },
    };
  },
});
