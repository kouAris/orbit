// Orbit element host: the registry element files plug into, and the Stage that places them on screen.
(function(){
'use strict';

/* ---------------- registry ---------------- */
const types = new Map();
const PROP_TYPES = ['range', 'number', 'color', 'select', 'toggle', 'text', 'font'];
function register(def){
  if (!def || typeof def.type !== 'string' || typeof def.create !== 'function') { console.error('[orbit] element is missing "type" or "create"', def); return; }
  def.name = def.name || def.type;
  def.props = (def.props || []).filter(p => p && p.key && PROP_TYPES.includes(p.type));
  def.defaultSize = def.defaultSize || {w: 400, h: 300};
  types.set(def.type, def);
}
function defaults(def){ const o = {}; for (const p of def.props) o[p.key] = p.default; return o; }

/* ---------------- helpers for element authors ---------------- */
const util = {
  rgba: (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`,
  mixWhite: (c, k) => c.map(v => v + (255 - v) * k),
  hexToRgb: hex => { const m = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return [255, 255, 255]; const n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; },
  // Read band `i` of `count` from the engine's 64-band spectrum (linear interpolation).
  band: (spectrum, i, count) => { const x = i / Math.max(1, count - 1) * (spectrum.length - 1), k = Math.floor(x), f = x - k; return spectrum[k] * (1 - f) + (spectrum[Math.min(spectrum.length - 1, k + 1)] || 0) * f; },
  // A canvas that fills `parent` (optionally bigger by `bleed` on each side) and stays sharp.
  canvas: (parent, bleed = 0) => {
    const c = document.createElement('canvas');
    c.style.cssText = `position:absolute;left:${-bleed * 100}%;top:${-bleed * 100}%;width:${100 + bleed * 200}%;height:${100 + bleed * 200}%;pointer-events:none`;
    parent.appendChild(c);
    const g = c.getContext('2d');
    // Lite: pixel density capped by Orbit.maxDpr (1 by default)
    return {el: c, ctx: g, size(w, h){ const d = Math.min(devicePixelRatio || 1, window.Orbit ? window.Orbit.maxDpr : 2); const W = w * (1 + bleed * 2), H = h * (1 + bleed * 2); c.width = Math.max(1, W * d); c.height = Math.max(1, H * d); g.setTransform(d, 0, 0, d, 0, 0); return {W, H, ox: w * bleed, oy: h * bleed}; }};
  },
};

/* ---------------- loading element files ---------------- */
function loadScript(src){ return new Promise(res => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => { console.error('[orbit] could not load', src); res(false); }; document.head.appendChild(s); }); }
async function loadElements(files){ for (const f of files) await loadScript('elements/' + encodeURIComponent(f)); }

/* ---------------- stage ---------------- */
// Keeps one live instance per layout item inside `container`. Item coords are screen pixels.
class Stage {
  constructor(container, {editor = false} = {}){ this.c = container; this.editor = editor; this.live = new Map(); }
  apply(layout){
    const seen = new Set();
    for (const item of (layout && layout.items) || []) {
      const def = types.get(item.type); if (!def) continue;
      seen.add(item.id);
      let L = this.live.get(item.id);
      if (!L || L.type !== item.type) {
        if (L) this.remove(item.id);
        const el = document.createElement('div'); el.className = 'orbit-item'; el.dataset.id = item.id;
        el.style.cssText = 'position:absolute;pointer-events:none';
        const root = document.createElement('div'); root.style.cssText = 'position:absolute;inset:0';
        el.appendChild(root); this.c.appendChild(el);
        let inst = {};
        try { inst = def.create(root, {engine: window.OrbitEngine, util, editor: this.editor}) || {}; } catch (e) { console.error(`[orbit] ${item.type} create() failed`, e); }
        L = {type: item.type, el, root, inst, props: null, w: 0, h: 0};
        this.live.set(item.id, L);
      }
      const s = L.el.style;
      s.left = item.x + 'px'; s.top = item.y + 'px'; s.width = item.w + 'px'; s.height = item.h + 'px';
      s.zIndex = item.z || 0; s.opacity = item.opacity ?? 1;
      const props = {...defaults(def), ...(item.props || {})};
      const pj = JSON.stringify(props);
      if (pj !== L.props) { L.props = pj; this.call(L, 'update', props); }
      if (item.w !== L.w || item.h !== L.h) { L.w = item.w; L.h = item.h; this.call(L, 'resize', item.w, item.h); }
    }
    for (const id of [...this.live.keys()]) if (!seen.has(id)) this.remove(id);
  }
  remove(id){ const L = this.live.get(id); if (!L) return; this.call(L, 'destroy'); L.el.remove(); this.live.delete(id); }
  frame(music, dt){ for (const L of this.live.values()) this.call(L, 'frame', music, dt); }
  call(L, fn, ...args){
    if (typeof L.inst[fn] !== 'function' || L.broken) return;
    try { L.inst[fn](...args); } catch (e) { L.broken = true; console.error(`[orbit] ${L.type}.${fn}() failed; element paused`, e); }
  }
}

// maxDpr: highest pixel density for canvases. 1 saves GPU memory on scaled screens (125 %, 150 %…);
// set ORBIT_SHARP=1 when starting the app to get full sharpness back.
window.Orbit = {register, types, defaults, util, loadElements, Stage, maxDpr: 1};
})();
