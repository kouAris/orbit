// Word path: a line travels across the box and breaks into a new direction on every sung word.
// It reaches each turn exactly when the word is sung, and the word falls onto that point.
// The path and the words stay until the lyric line ends, then fade; the next line starts where the last one stopped.
Orbit.register({
  type: 'word-path',
  name: 'Word path',
  description: 'A line that turns on every word; each word falls on its turn.',
  defaultSize: {w: 900, h: 520},
  props: [
    {key: 'minLen', label: 'Shortest segment (px)', type: 'range', min: 20, max: 400, step: 5, default: 110},
    {key: 'maxLen', label: 'Longest segment (px)', type: 'range', min: 40, max: 900, step: 5, default: 320},
    {key: 'pxPerSec', label: 'Segment length per second between words', type: 'range', min: 40, max: 800, step: 10, default: 340},
    {key: 'minTurn', label: 'Smallest turn (°)', type: 'range', min: 0, max: 170, step: 5, default: 35},
    {key: 'maxTurn', label: 'Biggest turn (°)', type: 'range', min: 10, max: 180, step: 5, default: 140},
    {key: 'margin', label: 'Keep away from the edges (px)', type: 'range', min: 0, max: 200, step: 5, default: 50},

    {key: 'thickness', label: 'Line thickness', type: 'range', min: .5, max: 12, step: .5, default: 3},
    {key: 'corners', label: 'Corners', type: 'select', options: [['sharp', 'Sharp'], ['round', 'Rounded']], default: 'sharp'},
    {key: 'colorMode', label: 'Line colour', type: 'select', options: [['auto', 'From album cover'], ['custom', 'Custom'], ['white', 'White']], default: 'auto'},
    {key: 'color', label: 'Custom colour', type: 'color', default: '#ffb35c', showIf: {colorMode: 'custom'}},
    {key: 'glow', label: 'Glow', type: 'range', min: 0, max: 1.5, step: .05, default: .8},
    {key: 'head', label: 'Glowing head', type: 'toggle', default: true},
    {key: 'dots', label: 'Dot on each turn', type: 'toggle', default: true},

    {key: 'font', label: 'Font', type: 'font', default: 'Anton'},
    {key: 'size', label: 'Word size (px)', type: 'range', min: 12, max: 160, step: 1, default: 46},
    {key: 'uppercase', label: 'Uppercase', type: 'toggle', default: true},
    {key: 'textColor', label: 'Word colour', type: 'color', default: '#f4f6fb'},
    {key: 'placement', label: 'Where the word lands', type: 'select', options: [['land', 'Sitting on the point'], ['outside', 'Outside the turn'], ['center', 'Centred on the point']], default: 'land'},
    {key: 'drop', label: 'Word entrance', type: 'select', options: [['fall', 'Falls and bounces'], ['pop', 'Pops in'], ['fade', 'Fades in']], default: 'fall'},
    {key: 'wordGlow', label: 'Newest word glow', type: 'toggle', default: true},
    {key: 'shadow', label: 'Word shadow', type: 'range', min: 0, max: 1, step: .05, default: .6},
    {key: 'fade', label: 'Fade-out when the line ends (s)', type: 'range', min: .1, max: 3, step: .1, default: .8},
  ],

  create(root, {engine, util, editor}){
    const uid = 'wp' + Math.random().toString(36).slice(2, 8);
    const cv = util.canvas(root, .1);
    const layer = document.createElement('div'); layer.className = uid; layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    const style = document.createElement('style');
    root.append(style, layer);
    let P = {}, w = 0, h = 0, geo = {W: 0, H: 0, ox: 0, oy: 0};
    let cur = null;                // the lyric line being drawn now
    const old = [];                // lines fading out
    let lastEnd = null;            // where the previous line stopped, so the next one continues from there

    function css(){
      const sh = P.shadow;
      const from = {fall: 'translateY(-1.6em) scale(1.05)', pop: 'scale(1.6)', fade: 'none'}[P.drop];
      const ease = P.drop === 'fall' ? 'cubic-bezier(.3,1.6,.5,1)' : 'cubic-bezier(.2,.8,.2,1)';
      style.textContent = `
        .${uid} .w{position:absolute;left:0;top:0;white-space:nowrap;font-family:'${P.font.replace(/'/g, '')}','Anton','Impact',sans-serif;
          font-size:${P.size}px;line-height:1;color:${P.textColor};text-transform:${P.uppercase ? 'uppercase' : 'none'};
          text-shadow:${sh ? `0 2px ${6 * sh}px rgba(0,0,0,${.75 * sh}),0 0 ${24 * sh}px rgba(0,0,0,${.45 * sh})` : 'none'}}
        .${uid} .w>span{display:inline-block;opacity:0;transform:${from};filter:blur(${P.drop === 'fade' ? 0 : 6}px);
          transition:opacity .3s ease,transform .5s ${ease},filter .35s ease,text-shadow .5s}
        .${uid} .w.on>span{opacity:1;transform:none;filter:none}
        .${uid} .grp{position:absolute;inset:0;transition:opacity ${P.fade}s ease}`;
    }

    /* ---------- building one line's route ---------- */
    function rng(seed){ let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function hash(s){ let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.charCodeAt(0), 16777619); return x >>> 0; }
    function build(line, key){
      const R = rng(hash(key)), m = Math.min(P.margin, w / 3, h / 3);
      const inside = (x, y) => x >= m && x <= w - m && y >= m && y <= h - m;
      let p = lastEnd && inside(lastEnd.x, lastEnd.y) ? {...lastEnd} : {x: m + R() * (w - 2 * m) * .4, y: h * (.3 + R() * .4)};
      let dir = lastEnd ? lastEnd.dir : (R() - .5) * 1.2;
      const words = line.words.filter(x => x.w);
      const tStart = words.length ? Math.min(line.t, words[0].t - .45) : line.t;
      const verts = [];
      const recent = cur ? cur.verts : [];   // the line that is fading out
      let prevT = tStart;
      words.forEach((wd, i) => {
        const gap = Math.max(0, wd.t - prevT); prevT = wd.t;
        const len = Math.max(P.minLen, Math.min(P.maxLen, gap * P.pxPerSec));
        let best = null;
        for (let k = 0; k < 40; k++) {
          const turn = (P.minTurn + R() * Math.max(0, P.maxTurn - P.minTurn)) * Math.PI / 180 * (R() < .5 ? -1 : 1);
          const a = (i === 0 && !lastEnd) ? R() * Math.PI * 2 : dir + turn;
          const q = {x: p.x + Math.cos(a) * len, y: p.y + Math.sin(a) * len};
          const out = Math.max(0, m - q.x, q.x - (w - m), m - q.y, q.y - (h - m));
          // stay inside, keep away from words already on screen, and drift toward the open middle of the box
          let clear = 1e4; for (const v of verts.concat(recent)) clear = Math.min(clear, Math.hypot(v.x - q.x, v.y - q.y));
          const toMid = Math.hypot(q.x - w / 2, q.y - h / 2) / Math.hypot(w / 2, h / 2);
          const score = -out * 10 + Math.min(clear, P.size * 5) - toMid * P.size * 2 + R() * P.size * .5;
          if (!best || score > best.score) best = {q, a, score};
        }
        best.q.x = Math.max(m, Math.min(w - m, best.q.x)); best.q.y = Math.max(m, Math.min(h - m, best.q.y));
        verts.push({x: best.q.x, y: best.q.y, t: wd.t, word: wd.w, inDir: best.a});
        p = best.q; dir = best.a;
      });
      verts.forEach((v, i) => { v.outDir = verts[i + 1] ? verts[i + 1].inDir : v.inDir; });
      const start = lastEnd && inside(lastEnd.x, lastEnd.y) ? {...lastEnd} : null;
      const s = {key, tStart, start: start || {x: verts[0] ? verts[0].x - Math.cos(verts[0].inDir) * P.minLen : w / 2, y: verts[0] ? verts[0].y - Math.sin(verts[0].inDir) * P.minLen : h / 2}, verts};
      if (verts.length) { const L = verts[verts.length - 1]; lastEnd = {x: L.x, y: L.y, dir: L.inDir}; }
      // words, placed at their turn
      s.grp = document.createElement('div'); s.grp.className = 'grp'; layer.appendChild(s.grp);
      verts.forEach(v => {
        const el = document.createElement('div'); el.className = 'w';
        const sp = document.createElement('span'); sp.textContent = v.word; el.appendChild(sp); s.grp.appendChild(el);
        const tw = el.offsetWidth, th = el.offsetHeight;
        let x = v.x - tw / 2, y;
        if (P.placement === 'center') y = v.y - th / 2;
        else if (P.placement === 'outside') {
          // push the word away from the bend, on the outer side of the corner
          let ex = Math.cos(v.inDir) - Math.cos(v.outDir), ey = Math.sin(v.inDir) - Math.sin(v.outDir), n = Math.hypot(ex, ey);
          if (n < .2) { ex = -Math.sin(v.inDir); ey = Math.cos(v.inDir); n = 1; }
          ex /= n; ey /= n;
          const off = 10 + Math.abs(ex) * tw / 2 + Math.abs(ey) * th / 2;
          x = v.x + ex * off - tw / 2; y = v.y + ey * off - th / 2;
        } else y = v.y - th - Math.max(4, P.thickness * 2);
        x = Math.max(0, Math.min(w - tw, x)); y = Math.max(0, Math.min(h - th, y));
        el.style.transform = `translate(${x}px,${y}px)`;
        v.el = el;
      });
      return s;
    }

    /* ---------- drawing ---------- */
    function color(music){ return P.colorMode === 'custom' ? util.hexToRgb(P.color) : P.colorMode === 'white' ? [244, 246, 251] : util.mixWhite(music.accent, .3); }
    function headAt(s, time){
      const pts = [s.start, ...s.verts], T = [s.tStart, ...s.verts.map(v => v.t)];
      if (time <= T[0]) return {n: 0, x: pts[0].x, y: pts[0].y};
      for (let i = 1; i < pts.length; i++) {
        if (time < T[i]) { const f = (time - T[i - 1]) / Math.max(1e-3, T[i] - T[i - 1]); return {n: i, x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f}; }
      }
      const L = pts[pts.length - 1]; return {n: pts.length, x: L.x, y: L.y};
    }
    function draw(g, s, time, alpha, music, ox, oy){
      const col = color(music), pts = [s.start, ...s.verts], hd = headAt(s, time);
      if (alpha <= 0 || (hd.n === 0 && time < s.tStart)) return;
      const path = new Path2D(); path.moveTo(ox + pts[0].x, oy + pts[0].y);
      for (let i = 1; i < hd.n && i < pts.length; i++) path.lineTo(ox + pts[i].x, oy + pts[i].y);
      path.lineTo(ox + hd.x, oy + hd.y);
      g.lineJoin = P.corners === 'round' ? 'round' : 'miter'; g.lineCap = 'round'; g.miterLimit = 6;
      if (P.glow > 0) { g.strokeStyle = util.rgba(col, .25 * alpha * Math.min(1, P.glow)); g.lineWidth = P.thickness * (3 + 3 * P.glow); g.stroke(path); }
      g.strokeStyle = util.rgba(col, .95 * alpha); g.lineWidth = P.thickness; g.stroke(path);
      g.fillStyle = util.rgba(util.mixWhite(col, .5), alpha);
      if (P.dots) for (let i = 1; i < hd.n && i < pts.length; i++) { g.beginPath(); g.arc(ox + pts[i].x, oy + pts[i].y, P.thickness * 1.3 + 1.5, 0, Math.PI * 2); g.fill(); }
      if (P.head && alpha >= 1) {
        const r = P.thickness * 2 + 3 + music.bass * 4;
        const gr = g.createRadialGradient(ox + hd.x, oy + hd.y, 0, ox + hd.x, oy + hd.y, r * 4);
        gr.addColorStop(0, util.rgba(util.mixWhite(col, .7), .9)); gr.addColorStop(.25, util.rgba(col, .5)); gr.addColorStop(1, util.rgba(col, 0));
        g.fillStyle = gr; g.beginPath(); g.arc(ox + hd.x, oy + hd.y, r * 4, 0, Math.PI * 2); g.fill();
      }
      // words appear when the head reaches their turn (and disappear again if the song is rewound)
      let newest = null;
      s.verts.forEach(v => { const on = time >= v.t; if (on !== v.el.classList.contains('on')) v.el.classList.toggle('on', on); if (on) newest = v; });
      if (P.wordGlow && newest !== s.newest) {
        if (s.newest) s.newest.el.firstChild.style.textShadow = '';
        if (newest) newest.el.firstChild.style.textShadow = `0 0 26px ${util.rgba(col, 1)},0 2px 6px rgba(0,0,0,.6)`;
        s.newest = newest;
      }
    }
    function retire(now){ if (!cur) return; cur.fadeAt = now; cur.grp.style.opacity = 0; old.push(cur); cur = null; }
    function clearAll(){ for (const s of [cur, ...old]) if (s) s.grp.remove(); cur = null; old.length = 0; lastEnd = null; }

    if (document.fonts) document.fonts.ready.then(() => clearAll());   // re-place words once the web font has loaded

    // sample line for the editor when nothing is playing
    const DEMO = 'THE LINE BREAKS ON EVERY WORD I SING'.split(' ');
    function demoState(){
      const now = performance.now() / 1000, cyc = Math.floor(now / 6), t = now - cyc * 6;
      return {time: t, line: {t: 0, text: DEMO.join(' '), words: DEMO.map((w, i) => ({w, t: .5 + i * .55}))}, key: 'demo' + cyc};
    }

    return {
      update(p){ P = p; css(); clearAll(); },
      resize(nw, nh){ w = nw; h = nh; geo = cv.size(w, h); clearAll(); },
      frame(music){
        const now = performance.now() / 1000;
        let time = music.time, line = null, key = null;
        const st = engine.lyricsAt(time);
        if (st && st.line) { line = st.line; key = (music.track ? music.track.id : '') + ':' + line.t + ':' + line.text; }
        else if (editor && !(music.track && music.track.lyrics)) { const d = demoState(); time = d.time; line = d.line; key = d.key; }
        if (!cur || cur.key !== key) { retire(now); if (line && w && h) cur = build(line, key); }
        const g = cv.ctx, {W, H, ox, oy} = geo;
        g.clearRect(0, 0, W, H);
        for (let i = old.length - 1; i >= 0; i--) {
          const s = old[i], a = 1 - (now - s.fadeAt) / P.fade;
          if (a <= 0) { s.grp.remove(); old.splice(i, 1); continue; }
          draw(g, s, Infinity, a, music, ox, oy);
        }
        if (cur) draw(g, cur, time ?? 0, 1, music, ox, oy);
      },
      destroy(){ clearAll(); cv.el.remove(); layer.remove(); style.remove(); },
    };
  },
});
