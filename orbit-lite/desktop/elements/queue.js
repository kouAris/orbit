// Queue: the song playing now, then what's up next in Spotify.
// "Cover ball" layout: a big spinning cover with the songs curving around it.
// Interactive: click the ball (or the current song) to pause / play, click a queued song to skip to it.
// When the song changes, the current one fades away and every song slides one place up the curve.
Orbit.register({
  type: 'queue',
  name: 'Queue',
  description: 'Now playing and the next songs. Click to pause or skip; animated song changes.',
  defaultSize: {w: 820, h: 600},
  props: [
    {key: 'shape', label: 'Layout', type: 'select', options: [['orb', 'Cover ball + songs around it'], ['arc', 'Curved songs only'], ['list', 'Straight list']], default: 'orb'},
    {key: 'side', label: 'Ball / curve on the', type: 'select', options: [['left', 'Left (songs on the right)'], ['right', 'Right (songs on the left)']], default: 'left', showIf: p => p.shape !== 'list'},

    {key: 'ballSize', label: 'Ball size', type: 'range', min: .3, max: 1, step: .01, default: .9, showIf: {shape: 'orb'}},
    {key: 'spin', label: 'Spin the cover', type: 'toggle', default: true, showIf: {shape: 'orb'}},
    {key: 'spinTime', label: 'Seconds per turn', type: 'range', min: 3, max: 90, step: 1, default: 24, showIf: p => p.shape === 'orb' && p.spin},
    {key: 'ringStyle', label: 'Ring style', type: 'select', options: OrbitRings.STYLES, default: 'simple', showIf: {shape: 'orb'}},
    {key: 'ballRing', label: 'Light ring around the ball', type: 'toggle', default: true, showIf: p => p.shape === 'orb' && p.ringStyle === 'simple'},
    {key: 'ringColor', label: 'Ring colour', type: 'select', options: [['white', 'White'], ['cover', 'From album cover'], ['custom', 'Custom']], default: 'white', showIf: p => p.shape === 'orb' && !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ringCustom', label: 'Custom ring colour', type: 'color', default: '#f2f2f2', showIf: p => p.shape === 'orb' && p.ringColor === 'custom' && !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ringWidth', label: 'Ring thickness', type: 'range', min: .3, max: 3, step: .05, default: 1, showIf: p => p.shape === 'orb' && !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ringOpacity', label: 'Ring opacity', type: 'range', min: .1, max: 1, step: .05, default: .85, showIf: p => p.shape === 'orb' && !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ringReact', label: 'Ring reacts to the music', type: 'range', min: 0, max: 2, step: .05, default: 1, showIf: p => p.shape === 'orb' && !['simple', 'none'].includes(p.ringStyle)},
    {key: 'ballGlow', label: 'Ball glow', type: 'range', min: 0, max: 1, step: .05, default: .45, showIf: {shape: 'orb'}},
    {key: 'arcGap', label: 'Distance from the ball', type: 'range', min: -40, max: 250, step: 2, default: 34, showIf: {shape: 'orb'}},

    {key: 'radius', label: 'Curve radius', type: 'range', min: 120, max: 1400, step: 10, default: 460, showIf: {shape: 'arc'}},
    {key: 'startAngle', label: 'Start angle', type: 'range', min: -90, max: 40, step: 1, default: -38, showIf: p => p.shape !== 'list'},
    {key: 'tilt', label: 'Tilt with the curve', type: 'range', min: 0, max: 1, step: .05, default: .55, showIf: p => p.shape !== 'list'},

    {key: 'interactive', label: 'Clickable (pause, skip to a song)', type: 'toggle', default: true},
    {key: 'animTime', label: 'Song change animation (s)', type: 'range', min: .2, max: 2, step: .05, default: .75},
    {key: 'moreHint', label: 'Show “+N” when more songs are hidden', type: 'toggle', default: true},
    {key: 'resetAfter', label: 'Scroll back to the top after (s, 0 = never)', type: 'range', min: 0, max: 60, step: 1, default: 8, showIf: {interactive: true}},

    {key: 'showCurrent', label: 'Show the song playing now', type: 'toggle', default: true},
    {key: 'count', label: 'Upcoming songs', type: 'range', min: 0, max: 10, step: 1, default: 5},
    {key: 'nowLabel', label: 'Label above the current song', type: 'text', default: 'Now playing'},
    {key: 'nextLabel', label: 'Heading before upcoming songs', type: 'text', default: '', showIf: {shape: 'list'}},

    {key: 'covers', label: 'Show covers', type: 'toggle', default: true},
    {key: 'coverShape', label: 'Cover shape', type: 'select', options: [['rounded', 'Rounded square'], ['circle', 'Circle'], ['square', 'Square']], default: 'rounded', showIf: {covers: true}},
    {key: 'coverSize', label: 'Cover size', type: 'range', min: 20, max: 120, step: 1, default: 40, showIf: {covers: true}},
    {key: 'bigCurrent', label: 'Bigger row for the song playing now', type: 'toggle', default: true},

    {key: 'font', label: 'Font', type: 'font', default: 'Inter'},
    {key: 'titleWeight', label: 'Title weight', type: 'select', options: [['600', 'Semibold'], ['800', 'Bold'], ['900', 'Black']], default: '800'},
    {key: 'titleSize', label: 'Title size', type: 'range', min: 9, max: 48, step: 1, default: 17},
    {key: 'showArtist', label: 'Show artist', type: 'toggle', default: true},
    {key: 'artistSize', label: 'Artist size', type: 'range', min: 8, max: 40, step: 1, default: 13, showIf: {showArtist: true}},
    {key: 'textWidth', label: 'Max text width', type: 'range', min: 80, max: 600, step: 5, default: 230},
    {key: 'uppercase', label: 'Uppercase titles', type: 'toggle', default: false},
    {key: 'color', label: 'Text colour', type: 'color', default: '#f4f6fb'},
    {key: 'dimNext', label: 'Fade later songs', type: 'range', min: 0, max: .15, step: .01, default: .05},
    {key: 'highlight', label: 'Label + glow colour', type: 'select', options: [['auto', 'From album cover'], ['custom', 'Custom'], ['none', 'None']], default: 'auto'},
    {key: 'highlightColor', label: 'Custom colour', type: 'color', default: '#ffc23d', showIf: {highlight: 'custom'}},

    {key: 'gap', label: 'Row spacing', type: 'range', min: 0, max: 60, step: 1, default: 24},
    {key: 'background', label: 'Background', type: 'select', options: [['none', 'None'], ['glass', 'Frosted glass'], ['solid', 'Solid']], default: 'none', showIf: {shape: 'list'}},
    {key: 'bgColor', label: 'Background colour', type: 'color', default: '#0e121c', showIf: p => p.shape === 'list' && p.background !== 'none'},
    {key: 'bgOpacity', label: 'Background opacity', type: 'range', min: 0, max: 1, step: .05, default: .55, showIf: p => p.shape === 'list' && p.background !== 'none'},
    {key: 'radiusBox', label: 'Corner radius', type: 'range', min: 0, max: 40, step: 1, default: 16, showIf: p => p.shape === 'list' && p.background !== 'none'},
    {key: 'shadow', label: 'Text shadow', type: 'range', min: 0, max: 1, step: .05, default: .7},
    {key: 'emptyText', label: 'Text when nothing is playing', type: 'text', default: ''},
  ],

  create(root, {engine, util, editor}){
    const uid = 'q' + Math.random().toString(36).slice(2, 8);
    const style = document.createElement('style');
    const bg = document.createElement('div'); bg.className = uid + '-bg';
    const box = document.createElement('div'); box.className = uid;
    const ball = document.createElement('div'); ball.className = uid + '-ball';
    const spinner = document.createElement('div'); spinner.className = 'spin'; ball.appendChild(spinner);
    const heading = document.createElement('div'); heading.className = 'nexthd';
    const empty = document.createElement('div'); empty.className = 'empty';
    const more = document.createElement('div'); more.className = 'more'; more.setAttribute('data-orbit-click', '');
    const ringCv = document.createElement('canvas'); ringCv.className = uid + '-ring';   // decorative rings around the ball
    const ringCtx = ringCv.getContext('2d');
    root.append(style, bg, ball, ringCv, box);
    box.append(heading, empty, more);

    let P = {}, W = 0, H = 0, key = null, spinDeg = 0, discSrc = null, playing = null;
    let scroll = 0, lastScroll = 0, wheelAcc = 0, total = 0, lastTrack = null;
    const rows = new Map();     // key -> row {el, cv, hd, t, a, cls, qi, h, tf, song}
    const ICON = {play: 'M8 5v14l11-7z', pause: 'M6 5h4v14H6zm8 0h4v14h-4z', prev: 'M6 6h2v12H6zm3.5 6 8.5 6V6z', next: 'M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z'};
    // a previous / play-pause / next bar; one lives in the ball, one under the current song (curve / list layouts)
    function controlBar(extraClass){
      const bar = document.createElement('div'); bar.className = uid + '-ctl ' + (extraClass || '');
      const mk = (name, cls, fn) => {
        const b = document.createElement('button'); b.className = cls; b.setAttribute('data-orbit-click', '');
        b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${ICON[name]}"/></svg>`;
        b.addEventListener('click', e => { e.stopPropagation(); if (clickable() && engine.music.connected) fn(b); });
        bar.appendChild(b); return b;
      };
      mk('prev', 'side', () => engine.control('previous'));
      bar.pp = mk('play', 'pp', () => toggle());
      mk('next', 'side', () => engine.control('next'));
      return bar;
    }
    const ballBar = controlBar(); ball.appendChild(ballBar);
    const rowBar = controlBar('rctl');
    const clickable = () => P.interactive && !editor;

    const SAMPLE = [
      {id: 's1', title: 'Song playing now', artist: 'Artist name'}, {id: 's2', title: 'Next song', artist: 'Another artist'},
      {id: 's3', title: 'Third song', artist: 'Artist'}, {id: 's4', title: 'Fourth song', artist: 'Artist'},
      {id: 's5', title: 'Fifth song', artist: 'Artist'}, {id: 's6', title: 'Sixth song', artist: 'Artist'},
    ];

    /* ---------------- look ---------------- */
    const bigCover = () => P.bigCurrent ? Math.round(P.coverSize * 1.5) : P.coverSize;
    const curTitle = () => P.bigCurrent ? Math.round(P.titleSize * 1.4) : P.titleSize;
    const labelSize = () => Math.max(8, Math.round(P.artistSize * .8));
    // row heights from the settings (not measured, so they're right even mid-animation)
    function rowHeight(cls){
      const barH = cls === 'cur' && P.shape !== 'orb' && clickable() ? Math.max(12, P.titleSize) * 2.15 + 6 : 0;   // room for the buttons
      const textH = (cls === 'cur' && P.nowLabel ? labelSize() * 1.25 + 2 : 0) + (cls === 'cur' ? curTitle() : P.titleSize) * 1.15 + (P.showArtist ? P.artistSize * 1.25 + 1 : 0) + barH;
      return Math.max(P.covers ? (cls === 'cur' ? bigCover() : P.coverSize) : 0, textH);
    }
    function css(){
      const T = P.animTime, sh = P.shadow, right = P.shape !== 'list' && P.side === 'right';
      const radius = P.coverShape === 'circle' ? '50%' : P.coverShape === 'rounded' ? '20%' : '0';
      const tsh = n => sh ? `0 1px ${n * sh}px rgba(0,0,0,${.8 * sh}),0 0 ${18 * sh}px rgba(0,0,0,${.45 * sh})` : 'none';
      const ease = 'cubic-bezier(.22,.9,.24,1)';
      const bgc = util.hexToRgb(P.bgColor);
      style.textContent = `
        .${uid}-bg{position:absolute;inset:0;border-radius:${P.radiusBox}px;display:${P.shape === 'list' && P.background !== 'none' ? 'block' : 'none'};
          background:${util.rgba(bgc, P.bgOpacity)};${P.background === 'glass' ? 'backdrop-filter:blur(18px) saturate(1.3);' : ''}}
        .${uid}{position:absolute;inset:${P.shape === 'list' && P.background !== 'none' ? 14 : 0}px;
          font-family:'${P.font.replace(/'/g, '')}','Inter','Segoe UI',sans-serif;color:${P.color}}
        .${uid} .row{position:absolute;left:0;top:0;display:flex;align-items:center;gap:12px;white-space:nowrap;
          ${right ? 'flex-direction:row-reverse;text-align:right;transform-origin:right center;' : 'transform-origin:left center;'}
          opacity:var(--op,1);will-change:transform,opacity;
          transition:transform ${T}s ${ease},opacity ${T * .8}s ease,filter ${T * .8}s ease;
          ${clickable() ? 'pointer-events:auto;cursor:pointer;' : ''}}
        .${uid} .row.enter{opacity:0;filter:blur(6px)}
        .${uid} .row.out{opacity:0;filter:blur(8px);pointer-events:none}
        .${uid} .row.clip{opacity:0;pointer-events:none}
        ${clickable() ? `.${uid} .row.nx:hover{opacity:1}
        .${uid} .row:hover .cv{transform:scale(1.08)}
        .${uid} .row:active .cv{transform:scale(.94)}` : ''}
        ${clickable() ? `.${uid} .row::before{content:'';position:absolute;left:-10px;right:-10px;top:${-P.gap / 2 - 1}px;bottom:${-P.gap / 2 - 1}px}` : ''}
        .${uid} .more{position:absolute;left:0;top:0;font-size:${Math.max(10, P.artistSize)}px;font-weight:700;letter-spacing:.04em;opacity:0;
          padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.15);white-space:nowrap;
          text-shadow:${tsh(4)};transition:transform ${T}s ${ease},opacity .3s ease;${clickable() ? 'pointer-events:auto;cursor:pointer;' : ''}}
        .${uid} .more.on{opacity:.75}
        ${clickable() ? `.${uid} .more:hover{opacity:1;background:rgba(255,255,255,.18)}` : ''}
        .${uid} .row.tap .cv{animation:${uid}tap .45s ease}
        @keyframes ${uid}tap{40%{transform:scale(.9);box-shadow:0 0 0 3px var(--hl,#fff),0 0 30px var(--hlg,transparent)}}
        .${uid} .cv{width:${P.coverSize}px;height:${P.coverSize}px;flex:none;border-radius:${radius};background:#222 center/cover no-repeat;
          box-shadow:0 2px 10px rgba(0,0,0,.4);display:${P.covers ? 'block' : 'none'};
          transition:width ${T}s ${ease},height ${T}s ${ease},box-shadow ${T}s ease,transform .2s ease}
        .${uid} .cur .cv{width:${bigCover()}px;height:${bigCover()}px;box-shadow:0 0 0 2px var(--hl,transparent),0 0 26px var(--hlg,transparent)}
        .${uid} .tx{min-width:0;max-width:${P.textWidth}px}
        .${uid} .hd{font-size:${labelSize()}px;line-height:1.25;letter-spacing:.14em;text-transform:uppercase;font-weight:800;color:var(--hl,${P.color});
          text-shadow:${tsh(4)};max-height:0;opacity:0;overflow:hidden;transition:max-height ${T}s ${ease},opacity ${T}s ease,margin ${T}s ease}
        .${uid} .cur .hd{max-height:2em;opacity:1;margin-bottom:2px}
        .${uid} .t{font-size:${P.titleSize}px;font-weight:${P.titleWeight};line-height:1.15;overflow:hidden;text-overflow:ellipsis;
          ${P.uppercase ? 'text-transform:uppercase;letter-spacing:.02em;' : ''}text-shadow:${tsh(5)};transition:font-size ${T}s ${ease}}
        .${uid} .cur .t{font-size:${curTitle()}px}
        .${uid} .a{font-size:${P.artistSize}px;opacity:.68;overflow:hidden;text-overflow:ellipsis;margin-top:1px;text-shadow:${tsh(4)};
          display:${P.showArtist ? 'block' : 'none'};transition:opacity ${T}s ease}
        .${uid} .cur .a{opacity:.85}
        .${uid} .nexthd{position:absolute;left:0;top:0;font-size:${labelSize()}px;letter-spacing:.16em;text-transform:uppercase;font-weight:600;opacity:.6;
          text-shadow:${tsh(4)};display:none;transition:transform ${T}s ${ease}}
        .${uid} .empty{position:absolute;left:0;top:0;opacity:.55;font-size:${P.titleSize}px;text-shadow:${tsh(4)};display:none}

        .${uid}-ball{position:absolute;border-radius:50%;display:${P.shape === 'orb' ? 'block' : 'none'};overflow:hidden;
          box-shadow:0 0 ${Math.round(90 * P.ballGlow)}px ${Math.round(10 * P.ballGlow)}px var(--hlg,transparent),0 10px 40px rgba(0,0,0,.45);
          transition:filter .5s ease,transform .25s ease;${clickable() ? 'pointer-events:auto;cursor:pointer;' : ''}}
        .${uid}-ball.paused{filter:brightness(.72) saturate(.8)}
        ${clickable() ? `.${uid}-ball:hover{transform:scale(1.015)}.${uid}-ball:active{transform:scale(.985)}` : ''}
        .${uid}-ball .spin{position:absolute;inset:0;border-radius:50%;will-change:transform}
        .${uid}-ball .disc{position:absolute;inset:0;border-radius:50%;background:#1a1d26 center/cover no-repeat;
          transition:opacity ${T * 1.2}s ease,transform ${T * 1.2}s ${ease},filter ${T * 1.2}s ease}
        .${uid}-ball .disc.enter{opacity:0;transform:scale(1.18);filter:blur(10px)}
        .${uid}-ball .disc.leave{opacity:0;transform:scale(.85);filter:blur(10px)}
        .${uid}-ball::after{content:'';position:absolute;inset:0;border-radius:50%;pointer-events:none;
          box-shadow:inset 0 -30px 60px rgba(0,0,0,.25);${P.ballRing && P.ringStyle === 'simple' ? 'border:2px solid rgba(255,255,255,.45);' : ''}}
        .${uid}-ring{position:absolute;pointer-events:none;display:${P.shape === 'orb' && !['simple', 'none'].includes(P.ringStyle) ? 'block' : 'none'}}
        /* previous / play-pause / next, shown while the mouse is over the element */
        .${uid}-ctl{display:flex;align-items:center;gap:.4em}
        .${uid}-ctl button{font-size:inherit;border:1px solid rgba(255,255,255,.22);padding:0;border-radius:50%;cursor:pointer;color:#fff;
          background:rgba(10,10,14,.5);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;
          width:1.55em;height:1.55em;box-shadow:0 4px 14px rgba(0,0,0,.35);transition:transform .15s ease,background .2s ease,opacity .25s ease}
        .${uid}-ctl button.pp{width:2.15em;height:2.15em;background:rgba(255,255,255,.9);color:#111;border-color:transparent}
        .${uid}-ctl button svg{width:48%;height:48%;fill:currentColor}
        .${uid}-ctl button:hover{transform:scale(1.12);background:rgba(30,30,38,.7)}
        .${uid}-ctl button.pp:hover{background:#fff}
        .${uid}-ctl button:active{transform:scale(.92)}
        .${uid}-ball .${uid}-ctl{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.85);opacity:0;pointer-events:none;
          transition:opacity .25s ease,transform .25s ease}
        .${uid}-ball.hov .${uid}-ctl{opacity:1;transform:translate(-50%,-50%) scale(1)}
        .${uid}-ball.hov .${uid}-ctl button{pointer-events:auto}
        /* paused and the mouse elsewhere: only the play button stays visible */
        .${uid}-ball.paused:not(.hov) .${uid}-ctl{opacity:.9;transform:translate(-50%,-50%) scale(1)}
        .${uid}-ball.paused:not(.hov) .${uid}-ctl .side{opacity:0}
        .${uid}-ball.tap .${uid}-ctl button.pp{animation:${uid}pop .4s ease}
        @keyframes ${uid}pop{50%{transform:scale(1.2)}}
        /* without the ball: the same buttons appear under the current song */
        .${uid} .rctl{margin-top:6px;font-size:${Math.max(12, P.titleSize)}px;opacity:0;transition:opacity .25s ease;${right ? 'justify-content:flex-end;' : ''}}
        .${uid}.hov .cur .rctl{opacity:1}
        .${uid}.hov .cur .rctl button{pointer-events:auto}
        .${uid} .rctl button{pointer-events:none}`;
    }

    /* ---------------- clicks ---------------- */
    function toggle(){
      const m = engine.music; if (!m.connected) return;
      const next = !m.playing; m.playing = next; engine.control(next ? 'play' : 'pause');
      ball.classList.remove('tap'); void ball.offsetWidth; ball.classList.add('tap');
    }
    ball.addEventListener('click', e => { e.stopPropagation(); if (clickable()) toggle(); });

    // Hover: the overlay forwards mouse moves even while clicks pass through, so we can tell when the
    // mouse is over the ball or the songs and show the buttons.
    let hov = false;
    function setHover(on){ if (on === hov) return; hov = on; ball.classList.toggle('hov', on); box.classList.toggle('hov', on); }
    const inside = (r, x, y, pad) => x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
    const onMove = e => {
      if (!clickable()) return setHover(false);
      const x = e.clientX, y = e.clientY;
      let on = P.shape === 'orb' && inside(ball.getBoundingClientRect(), x, y, 8);
      if (!on) for (const r of rows.values()) if (!r.el.classList.contains('out') && inside(r.el.getBoundingClientRect(), x, y, P.gap / 2 + 4)) { on = true; break; }
      setHover(on);
    };
    window.addEventListener('mousemove', onMove);
    document.addEventListener('mouseleave', () => setHover(false));

    /* ---------------- scrolling the queue ---------------- */
    function scrollBy(n){
      const max = Math.max(0, total - P.count), s = Math.max(0, Math.min(max, scroll + n));
      lastScroll = performance.now();
      if (s !== scroll) { scroll = s; key = null; }
    }
    // mouse wheel / touchpad over the songs (one step per wheel notch)
    box.addEventListener('wheel', e => {
      if (!clickable()) return;
      e.preventDefault();
      wheelAcc += e.deltaY;
      // about 100 per mouse notch; touchpads send many small deltas that add up
      if (Math.abs(wheelAcc) >= 60) { scrollBy(Math.sign(wheelAcc) * Math.max(1, Math.round(Math.abs(wheelAcc) / 100))); wheelAcc = 0; }
    }, {passive: false});
    more.addEventListener('click', e => { e.stopPropagation(); if (clickable()) scrollBy(Math.max(1, P.count)); });

    /* ---------------- rows ---------------- */
    function makeRow(){
      const el = document.createElement('div'); el.className = 'row enter';
      const cv = document.createElement('div'); cv.className = 'cv';
      const tx = document.createElement('div'); tx.className = 'tx';
      const hd = document.createElement('div'); hd.className = 'hd';
      const t = document.createElement('div'); t.className = 't';
      const a = document.createElement('div'); a.className = 'a';
      tx.append(hd, t, a); el.append(cv, tx);
      el.setAttribute('data-orbit-click', '');
      const r = {el, cv, hd, t, a, tx, cls: '', qi: 0, isNew: true};
      el.addEventListener('click', e => {
        e.stopPropagation();
        if (!clickable()) return;
        if (r.cls === 'cur') return toggle();
        if (!engine.music.connected || !r.qi) return;
        el.classList.remove('tap'); void el.offsetWidth; el.classList.add('tap');
        engine.control('skipto', {count: r.qi});
      });
      box.appendChild(el);
      return r;
    }
    function fill(r, w){
      r.qi = w.qi; r.song = w.song;
      if (r.cls !== w.cls) { r.el.classList.toggle('cur', w.cls === 'cur'); r.el.classList.toggle('nx', w.cls === 'nx'); r.cls = w.cls; }
      if (r.t.textContent !== (w.song.title || '')) r.t.textContent = w.song.title || '';
      if (r.a.textContent !== (w.song.artist || '')) r.a.textContent = w.song.artist || '';
      if (r.hd.textContent !== P.nowLabel) r.hd.textContent = P.nowLabel;
      // without the ball, the control bar sits under the current song
      if (w.cls === 'cur' && P.shape !== 'orb' && clickable() && rowBar.parentNode !== r.tx) r.tx.appendChild(rowBar);
      const src = w.song.cover && w.song.cover.src;
      const bgImg = src ? `url("${src}")` : `linear-gradient(135deg,hsl(${(w.qi * 47 + 200) % 360},60%,45%),hsl(${(w.qi * 47 + 250) % 360},60%,25%))`;
      if (r.bgImg !== bgImg) { r.cv.style.backgroundImage = bgImg; r.bgImg = bgImg; }
      r.el.style.setProperty('--op', w.cls === 'cur' ? 1 : Math.max(.15, 1 - P.dimNext * w.qi));
      r.el.title = clickable() ? (w.cls === 'cur' ? 'Pause / play' : `Skip to “${w.song.title}”`) : '';
    }
    function leave(r, down){
      // the outgoing song drifts away (up, or down when scrolling back) and fades
      r.el.classList.add('out');
      r.el.style.transform = (r.tf || '') + ` translate(0,${(down ? 1 : -1) * Math.max(20, r.h || 30)}px) scale(.9)`;
      setTimeout(() => r.el.remove(), P.animTime * 1000 + 150);
    }
    function reconcile(current, next, off){
      const want = [], seen = new Map();
      const keyOf = s => { const id = s.id || s.title; const n = (seen.get(id) || 0) + 1; seen.set(id, n); return id + '#' + n; };
      if (P.showCurrent && current) want.push({key: keyOf(current), song: current, cls: 'cur', qi: 0});
      // keys for the whole queue, so we know whether a hidden song went above or below the visible window
      const allKeys = next.map(keyOf);
      allKeys.slice(off, off + P.count).forEach((k, i) => want.push({key: k, song: next[off + i], cls: 'nx', qi: off + i + 1}));
      const keys = new Set(want.map(w => w.key));
      for (const [k, r] of rows) if (!keys.has(k)) {
        const pos = allKeys.indexOf(k);
        leave(r, pos >= off + P.count);   // scrolled out at the bottom: drift down
        rows.delete(k);
      }
      want.forEach((w, i) => { let r = rows.get(w.key); if (!r) { r = makeRow(); rows.set(w.key, r); } fill(r, w); r.order = i; });
      empty.textContent = P.emptyText || '';
      empty.style.display = !want.length && P.emptyText ? 'block' : 'none';
      const hidden = Math.max(0, next.length - off - P.count);
      more.textContent = '+' + hidden;
      more.title = clickable() ? 'Scroll the queue (or use the mouse wheel)' : '';
      more.dataset.n = hidden;
      place();
    }
    function ordered(){ return [...rows.values()].sort((a, b) => a.order - b.order); }

    /* ---------------- positions ---------------- */
    function place(){
      const list = ordered();
      list.forEach(r => { r.h = rowHeight(r.cls); });
      const right = P.shape !== 'list' && P.side === 'right';
      const IW = W - (P.shape === 'list' && P.background !== 'none' ? 28 : 0), IH = H - (P.shape === 'list' && P.background !== 'none' ? 28 : 0);
      heading.style.display = 'none';
      const showMore = P.moreHint && +more.dataset.n > 0 && list.length > 0;
      const moreH = Math.max(10, P.artistSize) * 1.3 + 10;
      if (P.shape === 'list') {
        let y = 0; const nh = P.nextLabel ? labelSize() * 1.4 + 4 : 0;
        list.forEach(r => {
          if (r.cls === 'nx' && nh && heading.style.display === 'none') { heading.textContent = P.nextLabel; heading.style.display = 'block'; heading.style.transform = `translate(0,${y}px)`; y += nh; }
          setPos(r, `translate(0px,${y}px)`, y + r.h > IH + 1); y += r.h + P.gap;
        });
        more.style.transform = `translate(0px,${y}px)`;
        more.classList.toggle('on', showMore && y + moreH <= IH + 1);
        return;
      }
      let R, cx, cy;
      // positions along the curve; one extra slot after the last song for the "+N" hint
      const spread = R0 => { let a = P.startAngle * Math.PI / 180; const out = list.map((r, i) => { if (i) a += (list[i - 1].h / 2 + P.gap + r.h / 2) / R0; return a; }); out.more = a + ((list.length ? list[list.length - 1].h / 2 : 0) + P.gap + moreH / 2) / R0; return out; };
      let angles;
      if (P.shape === 'orb') {
        const d = Math.max(20, Math.min(H * P.ballSize, W * .8)), rr = d / 2;
        cx = right ? W - rr : rr; cy = H / 2;
        Object.assign(ball.style, {left: (cx - rr) + 'px', top: (cy - rr) + 'px', width: d + 'px', height: d + 'px'});
        ballBar.style.fontSize = Math.max(12, d * .11) + 'px';   // buttons scale with the ball
        // ring canvas: bigger than the ball so the outer rings fit
        const S = Math.round(d * 1.75), dpr = Math.min(devicePixelRatio || 1, Orbit.maxDpr);
        if (ringGeo.S !== S || ringGeo.dpr !== dpr) { ringCv.width = S * dpr; ringCv.height = S * dpr; ringCv.style.width = ringCv.style.height = S + 'px'; }
        ringCv.style.left = (cx - S / 2) + 'px'; ringCv.style.top = (cy - S / 2) + 'px';
        ringGeo = {S, R: rr, dpr};
        R = Math.max(10, rr + P.arcGap); angles = spread(R);
      } else {
        if (!list.length) return;
        R = P.radius; angles = spread(R);
        const maxCos = Math.max(...angles.map(Math.cos));
        cx = right ? W + R * maxCos : -R * maxCos; cy = list[0].h / 2 - R * Math.sin(angles[0]);
      }
      list.forEach((r, i) => {
        const ang = angles[i], y = cy + R * Math.sin(ang) - r.h / 2, rot = ang * P.tilt * 180 / Math.PI;
        const x = right ? cx - R * Math.cos(ang) - r.el.offsetWidth : cx + R * Math.cos(ang);
        setPos(r, `translate(${x}px,${y}px) rotate(${right ? -rot : rot}deg)`, y + r.h > H + 1);
      });
      // "+N" pill in the next slot on the curve (indented to line up with the covers)
      const am = angles.more, my = cy + R * Math.sin(am) - moreH / 2, mrot = am * P.tilt * 180 / Math.PI;
      const indent = P.covers ? Math.max(0, (P.coverSize - 30) / 2) : 0;
      const mx = right ? cx - R * Math.cos(am) - more.offsetWidth - indent : cx + R * Math.cos(am) + indent;
      more.style.transform = `translate(${mx}px,${my}px) rotate(${right ? -mrot : mrot}deg)`;
      more.style.transformOrigin = right ? 'right center' : 'left center';
      more.classList.toggle('on', showMore && my + moreH <= H + 1);
    }
    function setPos(r, tf, clipped){
      r.tf = tf;
      if (r.isNew) {   // appear in place: no slide from the corner
        r.el.style.transition = 'none'; r.el.style.transform = tf; void r.el.offsetWidth; r.el.style.transition = '';
        r.el.classList.remove('enter'); r.isNew = false;
      } else r.el.style.transform = tf;
      r.el.classList.toggle('clip', !!clipped);
    }

    /* ---------------- the ball's cover (crossfades between songs) ---------------- */
    function setDisc(src){
      if (src === discSrc) return;
      discSrc = src;
      for (const old of spinner.querySelectorAll('.disc:not(.leave)')) { old.classList.add('leave'); setTimeout(() => old.remove(), P.animTime * 1200 + 150); }
      const d = document.createElement('div'); d.className = 'disc enter';
      d.style.backgroundImage = src ? `url("${src}")` : 'none';
      spinner.appendChild(d); void d.offsetWidth; d.classList.remove('enter');
    }

    /* ---------------- ring styles around the ball ---------------- */
    let ringGeo = {S: 0, R: 0, dpr: 1};
    const ringState = OrbitRings.state();
    function drawRing(music, dt){
      const g = ringCtx, {S, R, dpr} = ringGeo;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, ringCv.width, ringCv.height);
      if (P.shape !== 'orb' || ['simple', 'none'].includes(P.ringStyle) || !S) return;
      const col = P.ringColor === 'cover' ? util.mixWhite(music.accent, .25) : P.ringColor === 'custom' ? util.hexToRgb(P.ringCustom) : [245, 245, 245];
      g.setTransform(dpr, 0, 0, dpr, S / 2 * dpr, S / 2 * dpr);
      OrbitRings.draw(g, P.ringStyle, ringState, {R, col, k: R / 150 * P.ringWidth, opacity: P.ringOpacity, react: P.ringReact, music, dt, util});
    }
    function clearRows(){ for (const r of rows.values()) r.el.remove(); rows.clear(); key = null; }

    return {
      update(p){ P = p; css(); clearRows(); ballBar.style.display = clickable() ? '' : 'none'; if (!clickable()) rowBar.remove(); },
      resize(w, h){ W = w; H = h; place(); },
      frame(music, dt){
        const live = !!music.track;
        const current = live ? music.track : (editor ? SAMPLE[0] : null);
        const next = live ? music.queue : (editor ? SAMPLE.slice(1) : []);
        total = next.length;
        // back to the top when the song changes, or after a while without scrolling
        const tid = current && current.id;
        if (tid !== lastTrack) { lastTrack = tid; scroll = 0; }
        if (scroll && P.resetAfter > 0 && performance.now() - lastScroll > P.resetAfter * 1000) scroll = 0;
        scroll = Math.min(scroll, Math.max(0, total - P.count));
        const k = [current && current.id, current && current.cover && current.cover.src, scroll, ...next.map(s => s.id + (s.cover ? 1 : 0)), live].join('|');
        if (k !== key) { key = k; reconcile(current, next, scroll); }
        // play / pause icon on both button bars (every layout)
        const isPlaying = music.playing || (editor && !live);
        if (isPlaying !== playing) {
          playing = isPlaying;
          ball.classList.toggle('paused', !isPlaying && live);
          for (const b of [ballBar, rowBar]) b.pp.querySelector('path').setAttribute('d', ICON[isPlaying ? 'pause' : 'play']);
        }
        drawRing(music, dt || 0);
        // ball
        if (P.shape === 'orb') {
          const src = current && current.cover && current.cover.src;
          setDisc(src || (current ? '' : null));
          if (P.spin && isPlaying) { spinDeg = (spinDeg + 360 * (dt || 0) / P.spinTime) % 360; spinner.style.transform = `rotate(${spinDeg}deg)`; }
          ball.style.opacity = current ? (live ? 1 : .6) : .25;
          ball.toggleAttribute('data-orbit-click', clickable() && live);
        }
        box.style.opacity = live ? 1 : (editor ? .6 : 1);
        if (P.highlight === 'none') { root.style.removeProperty('--hl'); root.style.removeProperty('--hlg'); }
        else {
          const c = P.highlight === 'custom' ? util.hexToRgb(P.highlightColor) : util.mixWhite(music.accent, .25);
          root.style.setProperty('--hl', util.rgba(c, 1)); root.style.setProperty('--hlg', util.rgba(c, .5));
        }
      },
      destroy(){ window.removeEventListener('mousemove', onMove); clearRows(); box.remove(); ball.remove(); ringCv.remove(); bg.remove(); style.remove(); },
    };
  },
});
