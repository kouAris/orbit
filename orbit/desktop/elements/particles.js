// Particles: glowing dust that drifts and bursts on the bass, in the album cover's colours.
Orbit.register({
  type: 'particles',
  name: 'Particles',
  description: 'Glowing dust that floats and bursts on the bass.',
  defaultSize: {w: 900, h: 600},
  props: [
    {key: 'count', label: 'Number of particles', type: 'range', min: 10, max: 600, step: 10, default: 160},
    {key: 'motion', label: 'Movement', type: 'select', options: [['rise', 'Rise slowly'], ['drift', 'Drift around'], ['orbit', 'Orbit the centre'], ['fall', 'Fall like snow']], default: 'drift'},
    {key: 'speed', label: 'Speed', type: 'range', min: .1, max: 4, step: .1, default: 1},
    {key: 'size', label: 'Particle size', type: 'range', min: .5, max: 8, step: .1, default: 2.2},
    {key: 'burst', label: 'Burst on the bass', type: 'range', min: 0, max: 3, step: .05, default: 1.2},
    {key: 'burstFrom', label: 'Burst from', type: 'select', options: [['center', 'The centre'], ['everywhere', 'Where they are']], default: 'center'},
    {key: 'colorMode', label: 'Colour', type: 'select', options: [['auto', 'From album cover'], ['mix', 'Cover + white'], ['custom', 'Custom'], ['rainbow', 'Rainbow']], default: 'mix'},
    {key: 'color', label: 'Custom colour', type: 'color', default: '#9fd0ff', showIf: {colorMode: 'custom'}},
    {key: 'glow', label: 'Glow', type: 'range', min: 0, max: 1, step: .05, default: .6},
    {key: 'twinkle', label: 'Twinkle', type: 'range', min: 0, max: 1, step: .05, default: .5},
    {key: 'links', label: 'Connect nearby particles', type: 'toggle', default: false},
    {key: 'linkDist', label: 'Connection distance', type: 'range', min: 20, max: 200, step: 5, default: 90, showIf: {links: true}},
    {key: 'edgeFade', label: 'Fade near the edges', type: 'toggle', default: true},
  ],

  create(root, {util}){
    const cv = util.canvas(root);
    let P = {}, w = 0, h = 0, geo = {}, parts = [], t = 0;

    function spawn(p = {}){
      return Object.assign(p, {x: Math.random() * w, y: Math.random() * h, vx: 0, vy: 0, s: .4 + Math.random() * .9, ph: Math.random() * 7, hueOff: Math.random(), white: Math.random() < .45});
    }
    function ensure(){ while (parts.length < P.count) parts.push(spawn()); parts.length = Math.min(parts.length, P.count); }
    function hsl(h, s, l){ const a = s * Math.min(l, 1 - l), f = k => { const x = (k + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1))); }; return [f(0), f(8), f(4)]; }

    return {
      update(p){ P = p; if (w) ensure(); },
      resize(nw, nh){ w = nw; h = nh; geo = cv.size(w, h); parts = []; ensure(); },
      frame(music, dt){
        const g = cv.ctx; t += dt;
        g.clearRect(0, 0, geo.W, geo.H);
        const cx = w / 2, cy = h / 2, sp = P.speed * 30, kick = music.beat ? P.burst : 0;
        const base = P.colorMode === 'custom' ? util.hexToRgb(P.color) : music.accent;
        for (const p of parts) {
          // drift field
          let ax = 0, ay = 0;
          if (P.motion === 'rise') ay = -sp * .6 * p.s;
          else if (P.motion === 'fall') { ay = sp * .5 * p.s; ax = Math.sin(t * .7 + p.ph) * sp * .25; }
          else if (P.motion === 'orbit') { const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy) || 1; ax = -dy / d * sp * .8 * p.s; ay = dx / d * sp * .8 * p.s; }
          else { ax = Math.sin(t * .3 + p.ph * 3 + p.y * .01) * sp * .5; ay = Math.cos(t * .25 + p.ph * 2 + p.x * .01) * sp * .5; }
          // burst on the beat
          if (kick) {
            const ox = P.burstFrom === 'center' ? cx : p.x - Math.cos(p.ph) * 10, oy = P.burstFrom === 'center' ? cy : p.y - Math.sin(p.ph) * 10;
            const dx = p.x - ox, dy = p.y - oy, d = Math.hypot(dx, dy) || 1, f = kick * 260 * (P.burstFrom === 'center' ? Math.max(.25, 1 - d / Math.max(w, h)) : .5);
            p.vx += dx / d * f; p.vy += dy / d * f;
          }
          p.vx += (ax - p.vx) * Math.min(1, dt * 1.8); p.vy += (ay - p.vy) * Math.min(1, dt * 1.8);
          p.x += p.vx * dt; p.y += p.vy * dt;
          // wrap around the box
          if (p.x < -10) p.x = w + 10; else if (p.x > w + 10) p.x = -10;
          if (p.y < -10) p.y = h + 10; else if (p.y > h + 10) p.y = -10;
        }
        if (P.links) {
          g.lineWidth = .7;
          const L = P.linkDist, L2 = L * L, n = Math.min(parts.length, 260);
          for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
            const a = parts[i], b = parts[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
            if (d2 < L2) { g.strokeStyle = util.rgba(util.mixWhite(base, .4), (1 - d2 / L2) * .35); g.beginPath(); g.moveTo(geo.ox + a.x, geo.oy + a.y); g.lineTo(geo.ox + b.x, geo.oy + b.y); g.stroke(); }
          }
        }
        g.globalCompositeOperation = 'lighter';
        for (const p of parts) {
          let col = base;
          if (P.colorMode === 'rainbow') col = hsl((p.hueOff * 360 + t * 20) % 360, .85, .62);
          else if (P.colorMode === 'mix' && p.white) col = util.mixWhite(base, .75);
          const tw = 1 - P.twinkle * (.5 + .5 * Math.sin(t * 3 + p.ph * 5));
          let a = (.35 + .65 * tw) * (.6 + music.bass * .6);
          if (P.edgeFade) { const e = Math.min(p.x, w - p.x, p.y, h - p.y) / Math.min(80, w / 4, h / 4); a *= Math.max(0, Math.min(1, e)); }
          const r = P.size * p.s * (1 + music.bass * .5), x = geo.ox + p.x, y = geo.oy + p.y;
          if (P.glow > 0) {
            const gr = g.createRadialGradient(x, y, 0, x, y, r * (3 + 4 * P.glow));
            gr.addColorStop(0, util.rgba(col, a * .5 * P.glow)); gr.addColorStop(1, util.rgba(col, 0));
            g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * (3 + 4 * P.glow), 0, Math.PI * 2); g.fill();
          }
          g.fillStyle = util.rgba(util.mixWhite(col, .35), Math.min(1, a)); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      },
      destroy(){ cv.el.remove(); },
    };
  },
});
