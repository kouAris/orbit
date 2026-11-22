// Karaoke lyrics: the whole line is shown, and it fills with colour as it is sung.
Orbit.register({
  type: 'karaoke',
  name: 'Karaoke lyrics',
  description: 'The full line, filling with colour as it is sung.',
  defaultSize: {w: 1000, h: 220},
  props: [
    {key: 'font', label: 'Font', type: 'font', default: 'Inter'},
    {key: 'weight', label: 'Weight', type: 'select', options: [['400', 'Regular'], ['600', 'Semibold'], ['800', 'Bold'], ['900', 'Black']], default: '800'},
    {key: 'sizeMode', label: 'Text size', type: 'select', options: [['fit', 'Fit to box'], ['fixed', 'Fixed']], default: 'fit'},
    {key: 'size', label: 'Size (px)', type: 'range', min: 12, max: 200, step: 1, default: 56, showIf: {sizeMode: 'fixed'}},
    {key: 'uppercase', label: 'Uppercase', type: 'toggle', default: false},
    {key: 'lineHeight', label: 'Line spacing', type: 'range', min: .8, max: 1.8, step: .02, default: 1.12},
    {key: 'align', label: 'Horizontal align', type: 'select', options: [['center', 'Centre'], ['left', 'Left'], ['right', 'Right']], default: 'center'},
    {key: 'valign', label: 'Vertical align', type: 'select', options: [['center', 'Middle'], ['bottom', 'Bottom'], ['top', 'Top']], default: 'center'},

    {key: 'baseColor', label: 'Text colour (not sung yet)', type: 'color', default: '#ffffff'},
    {key: 'baseOpacity', label: 'Not-sung opacity', type: 'range', min: .05, max: 1, step: .05, default: .35},
    {key: 'fillMode', label: 'Sung colour', type: 'select', options: [['auto', 'From album cover'], ['white', 'White'], ['custom', 'Custom']], default: 'white'},
    {key: 'fillColor', label: 'Custom colour', type: 'color', default: '#ffd84a', showIf: {fillMode: 'custom'}},
    {key: 'smooth', label: 'Fill style', type: 'select', options: [['sweep', 'Smooth sweep'], ['word', 'Word by word']], default: 'sweep'},
    {key: 'shadow', label: 'Shadow', type: 'range', min: 0, max: 1, step: .05, default: .6},

    {key: 'showNext', label: 'Show next line', type: 'toggle', default: true},
    {key: 'nextScale', label: 'Next line size', type: 'range', min: .3, max: 1, step: .05, default: .62, showIf: {showNext: true}},
    {key: 'nextOpacity', label: 'Next line opacity', type: 'range', min: .1, max: 1, step: .05, default: .4, showIf: {showNext: true}},
    {key: 'transition', label: 'Line change', type: 'select', options: [['slide', 'Slide up'], ['fade', 'Fade'], ['none', 'Instant']], default: 'slide'},
    {key: 'placeholder', label: 'Text when there are no lyrics', type: 'text', default: ''},
  ],

  create(root, {engine, util, editor}){
    const uid = 'kk' + Math.random().toString(36).slice(2, 8);
    const style = document.createElement('style');
    const box = document.createElement('div'); box.className = uid;
    root.append(style, box);
    let P = {}, w = 0, h = 0, key = null, words = [], fillCss = '#fff';

    function css(){
      const base = util.hexToRgb(P.baseColor), sh = P.shadow;
      const move = P.transition === 'slide' ? '.45em' : '0';
      style.textContent = `
        .${uid}{position:absolute;inset:0;display:flex;flex-direction:column;
          justify-content:${{top: 'flex-start', center: 'center', bottom: 'flex-end'}[P.valign]};text-align:${P.align};
          font-family:'${P.font.replace(/'/g, '')}','Inter','Segoe UI',sans-serif;font-weight:${P.weight};line-height:${P.lineHeight};
          text-transform:${P.uppercase ? 'uppercase' : 'none'};${sh ? `filter:drop-shadow(0 2px ${5 * sh}px rgba(0,0,0,${.8 * sh}))` : ''}}
        .${uid} .ln{transition:${P.transition === 'none' ? 'none' : 'opacity .45s ease,transform .5s cubic-bezier(.2,.8,.2,1)'}}
        .${uid} .ln.enter{opacity:0;transform:translateY(${move})}
        .${uid} .ln.out{position:absolute;opacity:0;transform:translateY(-${move})}
        .${uid} .nx{font-size:${P.nextScale}em;opacity:${P.nextOpacity};margin-top:.3em;color:${util.rgba(base, 1)}}
        .${uid} .w{display:inline-block;-webkit-background-clip:text;background-clip:text;color:transparent}`;
      baseCss = util.rgba(base, P.baseOpacity);
    }
    let baseCss = 'rgba(255,255,255,.35)';
    // set the gradient directly (Chrome doesn't repaint clipped text reliably when only a CSS variable changes)
    const paint = (o, p) => { o.s.style.backgroundImage = `linear-gradient(90deg,${fillCss} 0%,${fillCss} ${p}%,${baseCss} ${p}%,${baseCss} 100%)`; };
    function lineEl(line, cls){
      const el = document.createElement('div'); el.className = 'ln ' + cls;
      const list = [];
      line.words.forEach((wd, i) => {
        if (i) el.appendChild(document.createTextNode(' '));
        const s = document.createElement('span'); s.textContent = wd.w;
        if (cls === 'cur') { s.className = 'w'; list.push({s, t: wd.t}); }
        el.appendChild(s);
      });
      return {el, list};
    }
    function show(state, lines){
      for (const old of box.querySelectorAll('.ln')) {
        if (!old.classList.contains('cur') || P.transition === 'none') { old.remove(); continue; }
        Object.assign(old.style, {left: old.offsetLeft + 'px', top: old.offsetTop + 'px', width: old.offsetWidth + 'px'});
        old.classList.add('out'); old.classList.remove('cur'); setTimeout(() => old.remove(), 550);
      }
      words = [];
      let cur = state && state.line;
      if (!cur && (P.placeholder || editor)) cur = {words: (P.placeholder || 'Karaoke lyrics fill up as they are sung').split(' ').map((w, i) => ({w, t: -1}))};
      if (cur) {
        const c = lineEl(cur, 'cur'); box.appendChild(c.el); words = c.list;
        // fill end for each word = next word's start (last word: a short tail)
        words.forEach((o, i) => { o.end = words[i + 1] ? words[i + 1].t : o.t + Math.min(.8, Math.max(.25, ((state && state.next ? state.next.t : o.t + 1) - o.t) * .6)); });
        if (P.transition !== 'none') { c.el.classList.add('enter'); void c.el.offsetWidth; c.el.classList.remove('enter'); }   // reflow, then animate in
      }
      if (P.showNext && state && state.next && state.next.text) box.appendChild(lineEl(state.next, 'nx').el);
      sizeText();
    }
    function sizeText(){
      if (P.sizeMode === 'fixed') { box.style.fontSize = P.size + 'px'; return; }
      let lo = 10, hi = Math.max(12, Math.min(h * .8, 220)), best = lo;
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2; box.style.fontSize = mid + 'px';
        const ls = [...box.querySelectorAll('.ln:not(.out)')];
        const tall = ls.reduce((a, l) => a + l.offsetHeight, 0) * 1.05, wide = Math.max(0, ...ls.map(l => l.scrollWidth));
        if (tall <= h && wide <= w + 1) { best = mid; lo = mid; } else hi = mid;
      }
      box.style.fontSize = best + 'px';
    }

    return {
      update(p){ P = p; css(); key = '__redo'; },
      resize(nw, nh){ w = nw; h = nh; sizeText(); },
      frame(music){
        const time = music.time ?? -1, state = engine.lyricsAt(music.time);
        const k = (music.track ? music.track.id : '') + ':' + (state ? state.index + '|' + (state.next ? state.next.t : '') : 'x');
        if (k !== key) { key = k; show(state); }
        fillCss = P.fillMode === 'custom' ? P.fillColor : P.fillMode === 'auto' ? util.rgba(util.mixWhite(music.accent, .15), 1) : '#ffffff';
        for (const o of words) {
          let p = o.t < 0 ? 100 : time <= o.t ? 0 : time >= o.end ? 100 : (time - o.t) / (o.end - o.t) * 100;
          if (P.smooth === 'word') p = p > 0 ? 100 : 0;
          const v = Math.round(p * 10) / 10 + '|' + fillCss + '|' + baseCss;
          if (o.last !== v) { paint(o, Math.round(p * 10) / 10); o.last = v; }
        }
      },
      destroy(){ box.remove(); style.remove(); },
    };
  },
});
