// TEMPLATE — copy this file, rename it (e.g. my-bars.js; files starting with "_" are ignored),
// change `type` and `name`, then press "Reload elements" in the editor. It appears in the palette.
Orbit.register({
  type: 'my-element',            // unique id, letters/dashes
  name: 'My element',            // shown in the palette
  description: 'What it shows.', // shown under the name
  defaultSize: {w: 400, h: 200}, // size when added, in screen pixels
  keepAspect: false,             // true = resizing keeps the shape (Shift flips it)

  // Settings shown in the editor's right panel. Types: range, number, color, select, toggle, text, font.
  // `showIf: {otherKey: value}` only shows a setting when another one has that value.
  props: [
    {key: 'color', label: 'Colour', type: 'color', default: '#ffffff'},
    {key: 'bars', label: 'Bars', type: 'range', min: 4, max: 64, step: 1, default: 24},
    {key: 'style', label: 'Style', type: 'select', options: [['solid', 'Solid'], ['outline', 'Outline']], default: 'solid'},
    {key: 'useCover', label: 'Use album colour', type: 'toggle', default: true},
  ],

  // root: a <div> filling the element's box. Put your canvas / HTML inside it.
  // engine: OrbitEngine (engine.music, engine.lyricsAt(time)); util: helpers (see README); editor: true inside the editor preview.
  create(root, {engine, util, editor}){
    const cv = util.canvas(root);   // util.canvas(root, 0.5) draws 50% beyond the box (for glows)
    let P = {}, geo = {W: 0, H: 0};

    return {
      update(props){ P = props; },              // settings changed
      resize(w, h){ geo = cv.size(w, h); },      // box resized
      frame(music, dt){                          // every frame (~60/s)
        const g = cv.ctx, {W, H} = geo;
        g.clearRect(0, 0, W, H);
        const col = P.useCover ? music.accent : util.hexToRgb(P.color);
        const bw = W / P.bars;
        for (let i = 0; i < P.bars; i++) {
          const v = Math.min(1, util.band(music.spectrum, i, P.bars) * 1.2);
          const bh = Math.max(2, v * H);
          if (P.style === 'solid') { g.fillStyle = util.rgba(col, .9); g.fillRect(i * bw + 1, H - bh, bw - 2, bh); }
          else { g.strokeStyle = util.rgba(col, .9); g.strokeRect(i * bw + 1.5, H - bh + .5, bw - 3, bh - 1); }
        }
      },
      destroy(){ cv.el.remove(); },              // element removed
    };
  },
});
