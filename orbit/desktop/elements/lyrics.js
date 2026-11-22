// Lyrics: synced lyrics that land word by word.
Orbit.register({
  type: 'lyrics',
  name: 'Lyrics',
  description: 'Synced lyrics, word by word.',
  defaultSize: {w: 620, h: 300},
  props: [
    {key: 'font', label: 'Font', type: 'font', default: 'Anton'},
    {key: 'sizeMode', label: 'Text size', type: 'select', options: [['fit', 'Fit to box'], ['fixed', 'Fixed']], default: 'fit'},
    {key: 'size', label: 'Size (px)', type: 'range', min: 14, max: 220, step: 1, default: 80, showIf: {sizeMode: 'fixed'}},
    {key: 'weight', label: 'Weight', type: 'select', options: [['400', 'Regular'], ['600', 'Semibold'], ['800', 'Bold'], ['900', 'Black']], default: '400'},
    {key: 'uppercase', label: 'Uppercase', type: 'toggle', default: true},
    {key: 'smallWords', label: 'Smaller short words', type: 'toggle', default: true},
    {key: 'lineHeight', label: 'Line spacing', type: 'range', min: .8, max: 1.6, step: .02, default: .98},
    {key: 'align', label: 'Horizontal align', type: 'select', options: [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], default: 'left'},
    {key: 'valign', label: 'Vertical align', type: 'select', options: [['bottom', 'Bottom'], ['center', 'Middle'], ['top', 'Top']], default: 'bottom'},

    {key: 'color', label: 'Text colour', type: 'color', default: '#f4f6fb'},
    {key: 'highlight', label: 'Newest word glow', type: 'select', options: [['auto', 'From album cover'], ['custom', 'Custom'], ['none', 'None']], default: 'auto'},
    {key: 'highlightColor', label: 'Glow colour', type: 'color', default: '#ffb35c', showIf: {highlight: 'custom'}},
    {key: 'shadow', label: 'Shadow', type: 'range', min: 0, max: 1, step: .05, default: .6},

    {key: 'animation', label: 'Animation', type: 'select', options: [['pop', 'Word pop'], ['rise', 'Word rise'], ['fade', 'Word fade'], ['line', 'Whole line'], ['none', 'None']], default: 'pop'},
    {key: 'showNext', label: 'Show next line', type: 'toggle', default: false},
    {key: 'nextOpacity', label: 'Next line opacity', type: 'range', min: .1, max: 1, step: .05, default: .35, showIf: {showNext: true}},
    {key: 'placeholder', label: 'Text when there are no lyrics', type: 'text', default: ''},
  ],

  create(root, {engine, util, editor}){
    root.style.overflow = 'visible';
    const box = document.createElement('div');
    box.style.cssText = 'position:absolute;inset:0;display:flex;flex-direction:column;';
    root.appendChild(box);
    const style = document.createElement('style');
    root.appendChild(style);
    const uid = 'ly' + Math.random().toString(36).slice(2, 8);
    box.className = uid;
    let P = {}, w = 0, h = 0, cur = null, key = null, words = [], newest = -1, fit = 80;

    function css(){
      const sh = P.shadow > 0 ? `0 2px ${6 * P.shadow}px rgba(0,0,0,${.7 * P.shadow}),0 0 ${26 * P.shadow}px rgba(0,0,0,${.5 * P.shadow})` : 'none';
      const anim = {
        pop: ['translateY(.3em) scale(1.18)', 'blur(10px)'], rise: ['translateY(.6em)', 'blur(4px)'],
        fade: ['none', 'none'], line: ['none', 'none'], none: ['none', 'none'],
      }[P.animation] || ['none', 'none'];
      const dur = P.animation === 'none' ? 0 : P.animation === 'line' ? .5 : .4;
      style.textContent = `
        .${uid}{justify-content:${{top: 'flex-start', center: 'center', bottom: 'flex-end'}[P.valign]};text-align:${P.align}}
        .${uid} .ln{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 .22em;justify-content:${{left: 'flex-start', center: 'center', right: 'flex-end'}[P.align]};
          font-family:'${P.font.replace(/'/g, '')}','Anton','Impact',sans-serif;font-weight:${P.weight};line-height:${P.lineHeight};
          text-transform:${P.uppercase ? 'uppercase' : 'none'};color:${P.color};transition:opacity .6s,transform .6s,filter .6s}
        .${uid} .ln.out{position:absolute;opacity:0;transform:translateY(-.35em);filter:blur(10px)}
        .${uid} .ln.nx{opacity:${P.nextOpacity};font-size:.55em;margin-top:.25em}
        .${uid} .w{display:inline-block;text-shadow:${sh};transition:opacity ${dur}s cubic-bezier(.2,.8,.2,1),transform ${dur + .05}s cubic-bezier(.2,.8,.2,1),filter ${dur}s,text-shadow .6s}
        .${uid} .cur .w{opacity:${P.animation === 'none' ? 1 : 0};transform:${anim[0]};filter:${anim[1]}}
        .${uid} .cur .w.on,.${uid} .nx .w{opacity:1;transform:none;filter:none}
        .${uid} .w.sm{font-size:.48em}`;
    }
    function glowColor(music){
      if (P.highlight === 'none') return null;
      return P.highlight === 'custom' ? P.highlightColor : util.rgba(music.accent, 1);
    }
    function makeLine(line, cls){
      const el = document.createElement('div'); el.className = 'ln ' + cls;
      const list = line.words.map(({w: word, t}) => {
        const s = document.createElement('span');
        s.className = 'w' + (P.smallWords && word.replace(/[^\p{L}\p{N}]/gu, '').length <= 3 && line.words.length > 2 ? ' sm' : '');
        s.textContent = word; el.appendChild(s); return {s, t};
      });
      return {el, list};
    }
    function show(state){
      for (const old of box.querySelectorAll('.ln')) {
        if (!old.classList.contains('cur')) { old.remove(); continue; }
        // freeze the outgoing line where it is, then let it float away
        Object.assign(old.style, {left: old.offsetLeft + 'px', top: old.offsetTop + 'px', width: old.offsetWidth + 'px', fontSize: getComputedStyle(box).fontSize});
        old.classList.add('out'); old.classList.remove('cur'); setTimeout(() => old.remove(), 650);
      }
      words = []; newest = -1;
      let text = null;
      if (state && state.line) {
        const c = makeLine(state.line, 'cur'); box.appendChild(c.el); words = c.list;
        if (P.animation === 'line') words.forEach(o => o.t = state.line.t);
        if (P.showNext && state.next && state.next.text) box.appendChild(makeLine(state.next, 'nx').el);
      } else if (P.showNext && state && state.next && state.next.text) {
        box.appendChild(makeLine(state.next, 'nx').el);
      } else if (P.placeholder || editor) {
        text = P.placeholder || (editor ? 'Lyrics appear here' : '');
        if (text) { const c = makeLine({words: text.split(/\s+/).map(w => ({w, t: 0}))}, 'cur'); c.list.forEach(o => o.s.classList.add('on')); box.appendChild(c.el); if (editor && !P.placeholder) c.el.style.opacity = .45; }
      }
      sizeText();
    }
    function sizeText(){
      if (P.sizeMode === 'fixed') { box.style.fontSize = P.size + 'px'; return; }
      // largest size (up to a sensible max) at which the current lines fit the box
      let lo = 10, hi = Math.max(12, Math.min(h * .9, 260)), best = lo;
      const cur = box.querySelector('.ln.cur') || box.querySelector('.ln');
      if (!cur) { box.style.fontSize = (fit = Math.min(hi, 80)) + 'px'; return; }
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2; box.style.fontSize = mid + 'px';
        const lines = [...box.querySelectorAll('.ln:not(.out)')];
        const tall = lines.reduce((a, l) => a + l.scrollHeight, 0), wide = Math.max(0, ...lines.map(l => l.scrollWidth));
        if (tall <= h && wide <= w + 1) { best = mid; lo = mid; } else hi = mid;
      }
      fit = best; box.style.fontSize = best + 'px';
    }

    return {
      update(p){ P = p; css(); key = '__redo'; },
      resize(nw, nh){ w = nw; h = nh; sizeText(); },
      frame(music){
        const state = engine.lyricsAt(music.time);
        const k = (music.track ? music.track.id : '') + ':' + (state ? state.index + '|' + (state.next ? state.next.t : '') : 'x');
        if (k !== key) { key = k; show(state); }
        let nw = -1;
        for (let i = 0; i < words.length; i++) if (words[i].t <= (music.time ?? -1) + .02) { if (!words[i].s.classList.contains('on')) words[i].s.classList.add('on'); nw = i; }
        if (nw !== newest) {
          newest = nw; const gc = glowColor(music);
          words.forEach((o, i) => { o.s.style.textShadow = i === nw && gc ? `0 0 26px ${gc}, 0 2px 6px rgba(0,0,0,${.7 * P.shadow})` : ''; });
        }
      },
      destroy(){ box.remove(); style.remove(); },
    };
  },
});
