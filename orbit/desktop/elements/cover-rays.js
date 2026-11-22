// Cover + rays: the album cover with light rays that follow the music.
Orbit.register({
  type: 'cover-rays',
  name: 'Cover + rays',
  description: 'Album cover with rays that move to the sound.',
  defaultSize: {w: 440, h: 440},
  keepAspect: true,
  props: [
    {key: 'coverSize', label: 'Cover size', type: 'range', min: .2, max: .8, step: .01, default: .42},
    {key: 'showCover', label: 'Show cover', type: 'toggle', default: true},
    {key: 'coverShape', label: 'Cover shape', type: 'select', options: [['circle', 'Circle'], ['rounded', 'Rounded square'], ['square', 'Square']], default: 'circle'},
    {key: 'spin', label: 'Spin cover', type: 'toggle', default: false},
    {key: 'ringStyle', label: 'Ring style', type: 'select', options: OrbitRings.STYLES, default: 'simple'},
    {key: 'ring', label: 'Ring around cover', type: 'toggle', default: true, showIf: {ringStyle: 'simple'}},
    {key: 'ringColor', label: 'Ring colour', type: 'select', options: [['cover', 'From album cover'], ['white', 'White'], ['custom', 'Custom']], default: 'cover', showIf: p => !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ringCustom', label: 'Custom ring colour', type: 'color', default: '#f2f2f2', showIf: p => p.ringColor === 'custom' && !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ringWidth', label: 'Ring thickness', type: 'range', min: .3, max: 3, step: .05, default: 1, showIf: p => !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ringOpacity', label: 'Ring opacity', type: 'range', min: .1, max: 1, step: .05, default: .85, showIf: p => !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ringReact', label: 'Ring reacts to the music', type: 'range', min: 0, max: 2, step: .05, default: 1, showIf: p => !['simple', 'none'].includes(p.ringStyle)},

    {key: 'rays', label: 'Number of rays', type: 'range', min: 16, max: 240, step: 2, default: 96},
    {key: 'layout', label: 'Ray layout', type: 'select', options: [['mirror', 'Mirrored (bass on top)'], ['full', 'Full circle'], ['bottom', 'Mirrored (bass at bottom)']], default: 'mirror'},
    {key: 'length', label: 'Ray length', type: 'range', min: .1, max: 2, step: .05, default: 1},
    {key: 'thickness', label: 'Ray thickness', type: 'range', min: .3, max: 3, step: .1, default: 1},
    {key: 'gap', label: 'Gap from cover', type: 'range', min: 0, max: .5, step: .01, default: .1},
    {key: 'roundEnds', label: 'Rounded ray ends', type: 'toggle', default: true},

    {key: 'colorMode', label: 'Colour', type: 'select', options: [['auto', 'From album cover'], ['custom', 'Custom'], ['rainbow', 'Rainbow']], default: 'auto'},
    {key: 'color', label: 'Custom colour', type: 'color', default: '#ffb35c', showIf: {colorMode: 'custom'}},
    {key: 'whiten', label: 'Ray brightness', type: 'range', min: 0, max: 1, step: .05, default: .5},
    {key: 'glow', label: 'Glow', type: 'range', min: 0, max: 2, step: .05, default: 1},

    {key: 'sensitivity', label: 'Sensitivity', type: 'range', min: .3, max: 3, step: .05, default: 1.1},
    {key: 'pulse', label: 'Pulse on the beat', type: 'toggle', default: true},
    {key: 'sparks', label: 'Sparks on the beat', type: 'toggle', default: true},
  ],

  create(root, {util}){
    const cv = util.canvas(root, .5);   // draw beyond the box so the glow isn't cut off
    let P = {}, geo = {W: 0, H: 0, ox: 0, oy: 0}, w = 0, h = 0, spin = 0;
    const sparks = [];
    const ringState = OrbitRings.state();

    function colorFor(music, i, n){
      if (P.colorMode === 'custom') return util.hexToRgb(P.color);
      if (P.colorMode === 'rainbow') { const hue = (i / n) * 360; const c = hsl(hue, .9, .6); return c; }
      return music.accent;
    }
    function hsl(h, s, l){ const a = s * Math.min(l, 1 - l), f = k => { const x = (k + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1))); }; return [f(0), f(8), f(4)]; }
    function shapePath(g, cx, cy, R){
      g.beginPath();
      if (P.coverShape === 'circle') g.arc(cx, cy, R, 0, Math.PI * 2);
      else if (g.roundRect) g.roundRect(cx - R, cy - R, 2 * R, 2 * R, P.coverShape === 'rounded' ? R * .22 : 0);
      else g.rect(cx - R, cy - R, 2 * R, 2 * R);
    }

    return {
      update(p){ P = p; },
      resize(nw, nh){ w = nw; h = nh; geo = cv.size(w, h); },
      frame(music, dt){
        const g = cv.ctx, {W, H, ox, oy} = geo;
        g.clearRect(0, 0, W, H);
        const cx = ox + w / 2, cy = oy + h / 2, half = Math.min(w, h) / 2;
        const pulse = P.pulse ? Math.max(0, 1 - music.sinceBeat / .35) : 0;
        const R = half * P.coverSize * (1 + (P.pulse ? music.bass * .07 : 0) + pulse * .035);
        const base = R * (1 + P.gap);
        const maxLen = Math.max(4, half - base) * P.length;
        const accent = P.colorMode === 'custom' ? util.hexToRgb(P.color) : music.accent;

        g.save(); g.globalCompositeOperation = 'lighter';
        if (P.glow > 0) {
          const gr = g.createRadialGradient(cx, cy, R * .4, cx, cy, R * (2 + music.bass) * (.6 + P.glow * .5));
          gr.addColorStop(0, util.rgba(accent, Math.min(1, (.45 + music.bass * .3) * P.glow)));
          gr.addColorStop(.4, util.rgba(accent, (.1 + music.bass * .12) * P.glow));
          gr.addColorStop(1, util.rgba(accent, 0));
          g.fillStyle = gr; g.fillRect(0, 0, W, H);
        }
        // rays
        const n = Math.max(4, P.rays | 0), half_n = P.layout === 'full' ? n : n / 2;
        const lw = Math.max(.8, Math.min(8, Math.PI * 2 * base / n * .42)) * P.thickness;
        g.lineCap = P.roundEnds ? 'round' : 'butt';
        const batches = new Map();
        for (let i = 0; i < n; i++) {
          let a, bandIndex;
          if (P.layout === 'full') { a = -Math.PI / 2 + i / n * Math.PI * 2; bandIndex = i; }
          else {
            const k = i % half_n, side = i < half_n ? 1 : -1;
            a = (P.layout === 'bottom' ? Math.PI / 2 : -Math.PI / 2) + side * (k + .5) / half_n * Math.PI;
            bandIndex = k;
          }
          const v = Math.min(1.3, util.band(music.spectrum, bandIndex, half_n) * P.sensitivity);
          const len = maxLen * (.04 + v * .8);
          const col = P.colorMode === 'rainbow' ? colorFor(music, bandIndex, half_n).map(x => x | 0).join() : 'a';
          if (!batches.has(col)) batches.set(col, new Path2D());
          const path = batches.get(col), c = Math.cos(a), s = Math.sin(a);
          path.moveTo(cx + c * base, cy + s * base); path.lineTo(cx + c * (base + len), cy + s * (base + len));
        }
        for (const [col, path] of batches) {
          const rgb = col === 'a' ? accent : col.split(',').map(Number);
          if (P.glow > 0) { g.strokeStyle = util.rgba(rgb, .3 * Math.min(1, P.glow)); g.lineWidth = lw * 3; g.stroke(path); }
          g.strokeStyle = util.rgba(util.mixWhite(rgb, P.whiten), .95); g.lineWidth = lw; g.stroke(path);
        }
        // sparks
        if (P.sparks && music.beat) for (let k = 0; k < 8; k++) { const a = Math.random() * Math.PI * 2, sp = (40 + Math.random() * 140) * half / 220; sparks.push({x: cx + Math.cos(a) * base, y: cy + Math.sin(a) * base, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, d: .6 + Math.random() * .6, r: .8 + Math.random() * 1.6}); }
        const sparkCol = util.mixWhite(accent, P.whiten);
        for (let k = sparks.length - 1; k >= 0; k--) {
          const p = sparks[k]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= p.d * dt;
          if (p.life <= 0 || !P.sparks) { sparks.splice(k, 1); continue; }
          g.fillStyle = util.rgba(sparkCol, p.life * .9); g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
        }
        g.restore();

        // cover
        if (P.showCover) {
          spin = P.spin && music.playing ? spin + dt * .45 : spin;
          g.save(); shapePath(g, cx, cy, R); g.clip();
          const img = music.track && music.track.cover;
          g.translate(cx, cy); g.rotate(P.spin ? spin : 0);
          if (img && img.complete && img.naturalWidth) {
            const s = Math.max(2 * R / img.naturalWidth, 2 * R / img.naturalHeight) * (P.spin && P.coverShape !== 'circle' ? 1.42 : 1);
            g.drawImage(img, -img.naturalWidth * s / 2, -img.naturalHeight * s / 2, img.naturalWidth * s, img.naturalHeight * s);
          } else {
            const gr = g.createRadialGradient(-R * .3, -R * .3, R * .1, 0, 0, R);
            gr.addColorStop(0, util.rgba(util.mixWhite(accent, .3), .95)); gr.addColorStop(1, util.rgba(accent.map(v => v * .25), .95));
            g.fillStyle = gr; g.fillRect(-R * 1.5, -R * 1.5, 3 * R, 3 * R);
          }
          g.setTransform(1, 0, 0, 1, 0, 0); g.setTransform(cv.el.width / W, 0, 0, cv.el.height / H, 0, 0);
          const sh = g.createRadialGradient(cx, cy, R * .7, cx, cy, R * 1.05); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.35)');
          g.fillStyle = sh; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
          g.restore();
          if (P.ring && P.ringStyle === 'simple') { g.strokeStyle = util.rgba(util.mixWhite(accent, .4), .9); g.lineWidth = 2; shapePath(g, cx, cy, R + 1); g.stroke(); }
        }
        // decorative ring styles (shared with the Queue element)
        if (!['simple', 'none'].includes(P.ringStyle)) {
          const col = P.ringColor === 'custom' ? util.hexToRgb(P.ringCustom) : P.ringColor === 'white' ? [245, 245, 245] : util.mixWhite(accent, .35);
          g.save(); g.translate(cx, cy);
          OrbitRings.draw(g, P.ringStyle, ringState, {R, col, k: R / 150 * P.ringWidth, opacity: P.ringOpacity, react: P.ringReact, music, dt, util});
          g.restore();
        }
      },
    };
  },
});
