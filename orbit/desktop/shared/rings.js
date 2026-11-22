// Orbit ring styles: decorative, music-reactive rings drawn around a circle (used by Queue and Cover + rays).
//   const st = OrbitRings.state();                       // one per element (keeps each style's motion)
//   OrbitRings.draw(ctx, styleKey, st, {R, col, k, opacity, react, music, dt, util});
// ctx must already be translated so (0,0) is the centre of the circle; R is the circle's radius in px,
// col an [r,g,b] colour, k the line-width scale, react how strongly it follows the music (0…2).
(function(){
'use strict';
const STYLES = [
  ['simple', 'Thin light ring'], ['sketch', 'Hand-drawn'], ['loops', 'Circle + organic loops'], ['hud', 'Dashed rings (HUD)'],
  ['gauge', 'Tech gauge'], ['sphere', 'Orbit sphere'], ['neon', 'Neon pulse'], ['blob', 'Sound blob'], ['enso', 'Ink brush (ensō)'], ['none', 'None'],
];
const TAU = Math.PI * 2;
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

function state(){
  const r = rng(4242);
  return {
    t: 0, lastBeat: -9,
    boil: {t: 0, seed: 1},
    loops: Array.from({length: 3}, () => ({base: .9 + r() * .08, h: [2, 3, 4].map(n => ({n, a: .03 + r() * .09, ph: r() * 7, sp: (r() - .5) * .6})), w: .8 + r() * .6, a: .35 + r() * .35})),
    hud: [
      {r: 1.06, kind: 'dash', sp: .12, w: 1}, {r: 1.12, kind: 'arcs', sp: -.2, w: 1.4, n: 3}, {r: 1.19, kind: 'dash', sp: .3, w: 1, dash: .5},
      {r: 1.27, kind: 'arc', sp: -.08, w: 2.2, len: 2.2}, {r: 1.33, kind: 'dot', sp: .15, w: 1.6}, {r: 1.4, kind: 'arcs', sp: .1, w: 1.2, n: 2},
      {r: 1.47, kind: 'dot', sp: -.05, w: 1.2}, {r: 1.47, kind: 'arc', sp: -.05, w: 2.6, len: .9, off: 2.4},
    ].map((h, i) => ({...h, ang: i * 1.3})),
    gauge: {a1: 0, a2: 2, a3: 4},
    sphere: makeSphere(r),
    neon: {ripples: []},
    blob: {rot: 0},
    enso: {seed: 7, prog: 1, last: -9},
  };
}
function makeSphere(r){
  const unit = () => { const z = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
  const orbits = Array.from({length: 8}, (_, i) => {
    const n = unit();
    // two vectors perpendicular to the orbit's normal
    const t = Math.abs(n[0]) < .9 ? [1, 0, 0] : [0, 1, 0];
    const u = norm(cross(n, t)), v = cross(n, u);
    const thick = i < 4;
    return {u, v, rad: 1.02 + r() * .14, from: r() * TAU, len: 3.2 + r() * 2.9, w: thick ? 1.6 + r() * 1.2 : .5 + r() * .5,
      dots: Array.from({length: 2 + Math.floor(r() * 4)}, () => r()), thick};
  });
  const pts = Array.from({length: 70}, () => { const p = unit(), s = 1.0 + r() * .14; return {p: p.map(x => x * s), size: .6 + r() * 1.6}; });
  return {orbits, pts, rot: 0};
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };

/* ---------------- helpers ---------------- */
function arc(g, r, a0, a1){ g.beginPath(); g.arc(0, 0, r, a0, a1); g.stroke(); }
function curve(g, fr, from, len, step = .03){
  g.beginPath();
  for (let a = 0; a <= len + 1e-6; a += step) { const th = from + a, r = fr(th); a === 0 ? g.moveTo(r * Math.cos(th), r * Math.sin(th)) : g.lineTo(r * Math.cos(th), r * Math.sin(th)); }
}

/* ---------------- styles ---------------- */
const S = {};

S.simple = (g, st, o) => {
  g.strokeStyle = o.util.rgba(o.col, .55 * o.opacity); g.lineWidth = 2 * o.k / Math.max(.3, o.R / 150);
  arc(g, o.R + 1, 0, TAU);
};

// pencil strokes redrawn ~9×/s (stop-motion "boil"), faster on loud parts
S.sketch = (g, st, {R, col, k, opacity, pulse: react, dt, util}) => {
  const b = st.boil; b.t += dt;
  if (b.t > .11 / (1 + react)) { b.t = 0; b.seed++; }
  const r = rng(b.seed * 7919);
  for (let s = 0; s < 4; s++) {
    const amp = .012 + r() * .018 + react * .015, p1 = r() * 7, p2 = r() * 7, p3 = r() * 7;
    const ox = (r() - .5) * R * .04, oy = (r() - .5) * R * .04, from = r() * TAU;
    g.save(); g.translate(ox, oy);
    curve(g, th => R * (1.02 + amp * Math.sin(2 * th + p1) + amp * .6 * Math.sin(3 * th + p2) + amp * .35 * Math.sin(5 * th + p3)), from, TAU + .2 + r() * .5);
    g.strokeStyle = util.rgba(col, (.5 + r() * .5) * opacity); g.lineWidth = (.9 + r() * 2.4) * k; g.stroke();
    g.restore();
  }
};

// a clean circle + freeform loops that slowly ripple and swell on the bass
S.loops = (g, st, {R, col, k, opacity, pulse: react, dt, util}) => {
  g.strokeStyle = util.rgba(col, opacity); g.lineWidth = 2.6 * k;
  arc(g, R * (1.01 + react * .015), 0, TAU);
  for (const L of st.loops) {
    for (const h of L.h) h.ph += dt * h.sp * (1 + react * 2);
    curve(g, th => R * (L.base + L.h.reduce((s, h) => s + h.a * (1 + react * .9) * Math.sin(h.n * th + h.ph), 0)), 0, TAU, .025);
    g.closePath(); g.strokeStyle = util.rgba(col, L.a * opacity); g.lineWidth = 1.3 * L.w * k; g.stroke();
  }
};

// concentric dashed / dotted / arc rings turning at their own speeds
S.hud = (g, st, {R, col, k, opacity, react, pulse, music, dt, util}) => {
  for (const h of st.hud) {
    h.ang += dt * h.sp * (1 + pulse * 2.5);
    const r = R * h.r;
    g.strokeStyle = util.rgba(col, opacity * (h.kind === 'dot' ? .75 : .9)); g.lineWidth = h.w * k;
    if (h.kind === 'dash') { g.setLineDash([R * .05 * (h.dash || 1), R * .035]); arc(g, r, h.ang, h.ang + TAU); g.setLineDash([]); }
    else if (h.kind === 'dot') { g.setLineDash([.1, R * .03]); g.lineWidth = h.w * 1.4 * k; arc(g, r, h.ang, h.ang + Math.PI * 1.6); g.setLineDash([]); }
    else if (h.kind === 'arcs') {
      for (let i = 0; i < h.n; i++) {
        const band = util.band(music.spectrum, (i + 1) / (h.n + 1), 1), a0 = h.ang + i * TAU / h.n;
        arc(g, r, a0, a0 + (TAU / h.n) * (.35 + Math.min(.5, band * react * .5)));
      }
    } else arc(g, r, h.ang + (h.off || 0), h.ang + (h.off || 0) + h.len * (1 + pulse * .3));
  }
};

// tech gauge: partial arcs, a graduated band with numbers, thick blocks, squares and triangle markers
S.gauge = (g, st, {R, col, k, opacity, react, pulse, music, dt, util}) => {
  const s = st.gauge, c = a => util.rgba(col, a * opacity);
  s.a1 += dt * (.05 + pulse * .12); s.a2 -= dt * (.03 + pulse * .08); s.a3 += dt * (.02 + pulse * .06);
  g.lineCap = 'butt';
  // inner arcs with blocks
  g.strokeStyle = c(.9); g.lineWidth = 1.2 * k; arc(g, R * 1.05, s.a1, s.a1 + 4.4);
  g.lineWidth = 7 * k; arc(g, R * 1.05, s.a1 + 3.3, s.a1 + 3.55);
  g.lineWidth = 1 * k; arc(g, R * 1.1, s.a1 + 4.9, s.a1 + 5.9);
  g.lineWidth = 4 * k; arc(g, R * 1.1, s.a1 + 5.25, s.a1 + 5.45);
  g.setLineDash([1.5 * k, 2 * k]); g.lineWidth = 3 * k; arc(g, R * 1.1, s.a1 + 5.5, s.a1 + 5.8); g.setLineDash([]);
  // graduated band: ticks follow the spectrum
  const rT = R * 1.2, start = s.a2, span = 5.3, n = 110;
  g.lineWidth = 1.7 * k; g.strokeStyle = c(.85);
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const u = i / n, a = start + u * span, len = R * (.03 + Math.min(.07, util.band(music.spectrum, Math.abs(u - .5) * 1.6, 1) * .06 * (.4 + react)));
    g.moveTo(Math.cos(a) * rT, Math.sin(a) * rT); g.lineTo(Math.cos(a) * (rT + len), Math.sin(a) * (rT + len));
  }
  g.stroke();
  // small numbers along the band
  g.fillStyle = c(.8); g.font = `${Math.max(8, R * .055)}px ui-monospace,Consolas,monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i <= n; i += 22) {
    const u = i / n, a = start + u * span, v = (.25 + u * .15 + music.bass * .04).toFixed(3), rr = rT + R * .17;
    g.save(); g.translate(Math.cos(a) * rr, Math.sin(a) * rr); g.rotate(a + Math.PI / 2); g.fillText(v, 0, 0); g.restore();
  }
  // triangle markers: one shows the song's position
  const prog = music.track && music.track.duration && music.time != null ? Math.min(1, music.time / music.track.duration) : .3;
  for (const u of [prog, Math.min(1, prog + .06)]) {
    const a = start + u * span, r0 = rT - R * .02, sz = R * .035;
    g.save(); g.rotate(a); g.beginPath(); g.moveTo(r0, 0); g.lineTo(r0 - sz * 1.4, -sz); g.lineTo(r0 - sz * 1.4, sz); g.closePath(); g.fillStyle = c(.95); g.fill(); g.restore();
  }
  // thick outer bars + little squares
  g.strokeStyle = c(.95); g.lineWidth = 5 * k * (1 + pulse * .3);
  arc(g, R * 1.38, s.a3 + .4, s.a3 + 1.4); arc(g, R * 1.38, s.a3 + 3.6, s.a3 + 4.1 + music.bass * .4);
  g.fillStyle = c(.95);
  for (const q of [.15, 2.2, 2.32, 5]) { g.save(); g.rotate(s.a3 + q); g.fillRect(R * 1.38 - 3 * k, -3 * k, 6 * k, 6 * k); g.restore(); }
  // outer thin arc
  g.strokeStyle = c(.8); g.lineWidth = 1.3 * k; arc(g, R * 1.5, -s.a1 * .5 + 1.8, -s.a1 * .5 + 5.2);
  g.lineCap = 'round';
};

// orbit sphere: tilted orbits with dots, turning in 3D around the circle
S.sphere = (g, st, {R, col, k, opacity, react, pulse, music, dt, util}) => {
  const s = st.sphere; s.rot += dt * (.18 + pulse * .6);
  const cy = Math.cos(s.rot), sy = Math.sin(s.rot), tilt = .45, ct = Math.cos(tilt), stt = Math.sin(tilt), SR = R * 1.1;
  const proj = p => { const x = p[0] * cy + p[2] * sy, z0 = -p[0] * sy + p[2] * cy, y = p[1] * ct - z0 * stt, z = p[1] * stt + z0 * ct; return [x * SR, y * SR, z]; };
  const depth = z => (z + 1.2) / 2.2;   // 0 back … 1 front
  for (const o of s.orbits) {
    const pt = t => proj([(o.u[0] * Math.cos(t) + o.v[0] * Math.sin(t)) * o.rad, (o.u[1] * Math.cos(t) + o.v[1] * Math.sin(t)) * o.rad, (o.u[2] * Math.cos(t) + o.v[2] * Math.sin(t)) * o.rad]);
    const steps = 48;
    let prev = pt(o.from);
    for (let i = 1; i <= steps; i++) {
      const p = pt(o.from + o.len * i / steps), d = depth((p[2] + prev[2]) / 2);
      g.strokeStyle = util.rgba(col, opacity * (.18 + .82 * d) * (o.thick ? 1 : .6));
      g.lineWidth = o.w * k * (.5 + .7 * d);
      g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(p[0], p[1]); g.stroke();
      prev = p;
    }
    // dots on the orbit, a bigger one at the end of the thick ones
    for (const u of o.dots.concat(o.thick ? [1] : [])) {
      const p = pt(o.from + o.len * u), d = depth(p[2]), rr = (u === 1 ? 3.2 : 1.8) * k * (.6 + .6 * d) * (1 + music.bass * .5 * react);
      g.fillStyle = util.rgba(col, opacity * (.3 + .7 * d)); g.beginPath(); g.arc(p[0], p[1], rr, 0, TAU); g.fill();
    }
  }
  for (const q of s.pts) {
    const p = proj(q.p), d = depth(p[2]);
    g.fillStyle = util.rgba(col, opacity * (.15 + .7 * d)); g.beginPath(); g.arc(p[0], p[1], q.size * k * (.5 + .6 * d), 0, TAU); g.fill();
  }
};

// neon double ring that glows on the bass, with rings of light rippling out on each beat
S.neon = (g, st, {R, col, k, opacity, react, music, dt, util}) => {
  const n = st.neon;
  if (music.beat && st.t - st.lastBeat > .2) { st.lastBeat = st.t; n.ripples.push({age: 0, s: Math.min(1.2, .5 + music.bass)}); if (n.ripples.length > 6) n.ripples.shift(); }
  g.save(); g.globalCompositeOperation = 'lighter';
  const glow = (r, w, a) => {
    g.strokeStyle = util.rgba(col, a * .12 * opacity); g.lineWidth = w * 7; arc(g, r, 0, TAU);
    g.strokeStyle = util.rgba(col, a * .3 * opacity); g.lineWidth = w * 2.6; arc(g, r, 0, TAU);
    g.strokeStyle = util.rgba(util.mixWhite(col, .65), a * opacity); g.lineWidth = w; arc(g, r, 0, TAU);
  };
  const flick = .9 + .1 * Math.sin(st.t * 23) * Math.sin(st.t * 7);
  glow(R * (1.03 + music.bass * .02 * react), 2.2 * k, Math.min(1, (.55 + music.bass * .5 * react)) * flick);
  glow(R * 1.1, .9 * k, .45 + music.bass * .3 * react);
  for (let i = n.ripples.length - 1; i >= 0; i--) {
    const rp = n.ripples[i]; rp.age += dt;
    if (rp.age > .9) { n.ripples.splice(i, 1); continue; }
    glow(R * (1.03 + rp.age * .75), 1.3 * k, (1 - rp.age / .9) * .8 * rp.s);
  }
  g.restore();
};

// outlines that bulge with the spectrum (bass at the top)
S.blob = (g, st, {R, col, k, opacity, react, pulse, music, dt, util}) => {
  const b = st.blob; b.rot += dt * .12 * (1 + pulse);
  const layers = [{off: 1.07, amp: .2, a: .95, w: 1.8, d: 1}, {off: 1.01, amp: .1, a: .45, w: 1, d: -1}, {off: 1.14, amp: .28, a: .3, w: .8, d: .6}];
  for (const L of layers) {
    const N = 120, pts = [];
    for (let i = 0; i < N; i++) {
      const th = i / N * TAU, u = ((th + Math.PI / 2) / TAU + 1) % 1, dd = Math.min(u, 1 - u) * 2;
      const v = Math.min(1.3, util.band(music.spectrum, dd * .8, 1) * (.4 + react));
      const r = R * (L.off + L.amp * v + .012 * Math.sin(5 * th + st.t * 1.5 * L.d));
      const a = th + b.rot * L.d * .3;
      pts.push([r * Math.cos(a), r * Math.sin(a)]);
    }
    g.beginPath();
    for (let i = 0; i <= N; i++) {
      const p = pts[i % N], q = pts[(i + 1) % N], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      i === 0 ? g.moveTo(mx, my) : g.quadraticCurveTo(p[0], p[1], mx, my);
    }
    g.closePath(); g.strokeStyle = util.rgba(col, L.a * opacity); g.lineWidth = L.w * k; g.stroke();
  }
};

// one thick, tapered brush stroke (ensō) that repaints itself on a new beat
S.enso = (g, st, {R, col, k, opacity, react, music, dt, util}) => {
  const e = st.enso;
  if ((music.beat && st.t - e.last > 2.2) || st.t - e.last > 8) { e.last = st.t; e.seed++; e.prog = 0; }
  e.prog = Math.min(1, e.prog + dt / .45);
  const r = rng(e.seed * 3571), a0 = r() * TAU, sweep = TAU - (.35 + r() * .35), wob = r() * 7;
  const maxW = R * .085 * (k / Math.max(.3, R / 150)) * (1 + music.bass * .35 * react);
  const N = 90, upto = Math.max(2, Math.round(N * e.prog));
  const at = i => {
    const u = i / N, th = a0 + u * sweep;
    const rr = R * (1.07 + .018 * Math.sin(3 * u * Math.PI + wob) + .01 * Math.sin(9 * u + wob));
    const w = maxW * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08 + .04)), .55) * (1 - .5 * u) + maxW * .06;
    return {th, rr, w};
  };
  g.beginPath();
  for (let i = 0; i <= upto; i++) { const p = at(i); const x = Math.cos(p.th) * (p.rr + p.w / 2), y = Math.sin(p.th) * (p.rr + p.w / 2); i === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
  for (let i = upto; i >= 0; i--) { const p = at(i); g.lineTo(Math.cos(p.th) * (p.rr - p.w / 2), Math.sin(p.th) * (p.rr - p.w / 2)); }
  g.closePath(); g.fillStyle = util.rgba(col, .92 * opacity); g.fill();
  // dry-brush streaks at the end of the stroke
  for (let j = 0; j < 7; j++) {
    const off = (r() - .5), from = Math.floor(N * (.55 + r() * .15)), to = Math.min(upto, Math.floor(N * (.85 + r() * .15)));
    if (to <= from) continue;
    g.beginPath();
    for (let i = from; i <= to; i++) { const p = at(i), rr = p.rr + off * p.w * 1.3; i === from ? g.moveTo(Math.cos(p.th) * rr, Math.sin(p.th) * rr) : g.lineTo(Math.cos(p.th) * rr, Math.sin(p.th) * rr); }
    g.strokeStyle = util.rgba(col, (.2 + r() * .35) * opacity); g.lineWidth = Math.max(.6, maxW * .07); g.stroke();
  }
};

function draw(g, style, st, o){
  const fn = S[style]; if (!fn) return;
  st.t += o.dt;
  // react = the setting (0…2); pulse = how much the music is pushing right now
  const opts = {...o, pulse: o.music.bass * o.react};
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  try { fn(g, st, opts); } finally { g.setLineDash([]); g.restore(); }
}

window.OrbitRings = {STYLES, state, draw};
})();
