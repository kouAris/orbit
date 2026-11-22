// Animated background: your Windows wallpaper, the album cover, or a generated scene,
// brought to life by the music with a WebGL shader: zoom on the bass, cover tint, ripples on the beat,
// light / flash and a pulsing vignette.  Use "Send to back" so it sits behind the other elements.
// Note: it is drawn in the overlay, so while it is visible it covers the desktop icons.
Orbit.register({
  type: 'background',
  name: 'Animated background',
  description: 'Your wallpaper (or a generated scene) moving with the music. Covers desktop icons.',
  defaultSize: {w: 1920, h: 1080},
  fullScreen: true,   // added covering the whole screen, behind everything else
  props: [
    {key: 'source', label: 'Picture', type: 'select', options: [
      ['wallpaper', 'My Windows wallpaper'], ['cover', 'Album cover (big)'],
      ['planet', 'Generated: planet in space'], ['waves', 'Generated: colour waves'], ['blobs', 'Generated: floating colours']], default: 'wallpaper'},
    {key: 'sceneSpeed', label: 'Scene speed', type: 'range', min: 0, max: 3, step: .05, default: 1, showIf: p => p.source === 'waves' || p.source === 'blobs'},

    {key: 'recolor', label: 'Recolour one colour with the album cover', type: 'toggle', default: false},
    {key: 'recolorFrom', label: 'Colour to replace', type: 'color', default: '#00b3ad', showIf: {recolor: true}},
    {key: 'recolorRange', label: 'How close a colour must be (°)', type: 'range', min: 4, max: 70, step: 1, default: 24, showIf: {recolor: true}},
    {key: 'recolorMinSat', label: 'Ignore greyish pixels below', type: 'range', min: 0, max: .9, step: .01, default: .2, showIf: {recolor: true}},
    {key: 'recolorBoost', label: 'New colour intensity', type: 'range', min: .3, max: 2.5, step: .05, default: 1.15, showIf: {recolor: true}},
    {key: 'recolorAmt', label: 'Recolour strength', type: 'range', min: 0, max: 1, step: .05, default: 1, showIf: {recolor: true}},

    {key: 'zoom', label: 'Zoom on the bass', type: 'range', min: 0, max: 1, step: .02, default: .35},
    {key: 'tint', label: 'Album cover tint', type: 'range', min: 0, max: 1, step: .02, default: .3},
    {key: 'tintStyle', label: 'Tint style', type: 'select', options: [['soft', 'Soft colour wash'], ['duotone', 'Duotone (cover colours)'], ['glow', 'Coloured light from the edges']], default: 'soft'},
    {key: 'ripple', label: 'Ripples on the beat', type: 'range', min: 0, max: 1, step: .02, default: .5},
    {key: 'rippleFrom', label: 'Ripples start from', type: 'select', options: [['center', 'The centre'], ['random', 'Random spots']], default: 'center', showIf: p => p.ripple > 0},
    {key: 'light', label: 'Brighter on loud parts', type: 'range', min: 0, max: 1, step: .02, default: .35},
    {key: 'flash', label: 'Flash on the beat', type: 'range', min: 0, max: 1, step: .02, default: .25},
    {key: 'vignette', label: 'Pulsing vignette', type: 'range', min: 0, max: 1, step: .02, default: .45},
    {key: 'darken', label: 'Darken (to make text stand out)', type: 'range', min: 0, max: .8, step: .02, default: .1},
    {key: 'blur', label: 'Blur', type: 'range', min: 0, max: 1, step: .02, default: 0},
  ],

  create(root, {util}){
    const c = document.createElement('canvas');
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    root.appendChild(c);
    const gl = c.getContext('webgl', {premultipliedAlpha: false, antialias: false});
    let P = {}, w = 0, h = 0, t = 0, srcKey = '', imgW = 1, imgH = 1, dynamic = false, lastBeat = -1;
    const ripples = [];           // {x, y, age, strength}
    const scene = document.createElement('canvas'), sg = scene.getContext('2d');
    if (!gl) { root.textContent = 'WebGL is not available'; return {}; }

    /* ---------- shader ---------- */
    const VS = 'attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
    const FS = `precision mediump float;
      uniform sampler2D tex; uniform vec2 res, img; uniform float zoom, tintAmt, tintStyle, bright, flash, vig, ripAmt, darken, blur;
      uniform vec3 tint, tint2; uniform vec4 rip[4];
      uniform float rcOn, rcHue, rcTol, rcMinSat, rcBoost, rcAmt;
      varying vec2 uv;
      vec3 rgb2hsv(vec3 c){ vec4 K = vec4(0., -1. / 3., 2. / 3., -1.); vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
        vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r)); float d = q.x - min(q.w, q.y); float e = 1e-10;
        return vec3(abs(q.z + (q.w - q.y) / (6. * d + e)), d / (q.x + e), q.x); }
      vec3 hsv2rgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1., 2. / 3., 1. / 3.)) * 6. - 3.); return c.z * mix(vec3(1.), clamp(p - 1., 0., 1.), c.y); }
      // pixels close to the chosen hue take the cover's hue, keeping their own light and shade
      vec3 recolor(vec3 c){
        vec3 h = rgb2hsv(c);
        float dh = abs(h.x - rcHue); dh = min(dh, 1. - dh);
        float m = (1. - smoothstep(rcTol * .55, rcTol, dh)) * smoothstep(rcMinSat, rcMinSat + .12, h.y) * smoothstep(.03, .1, h.z);
        vec3 a = rgb2hsv(tint);
        vec3 nc = hsv2rgb(vec3(a.x, clamp(mix(h.y, a.y, .5) * rcBoost, 0., 1.), clamp(h.z * mix(1., rcBoost, .35), 0., 1.)));
        return mix(c, nc, m * rcAmt);
      }
      vec3 pick(vec2 p){
        float ra = res.x / res.y, ia = img.x / img.y;
        vec2 s = ra > ia ? vec2(1., ia / ra) : vec2(ra / ia, 1.);
        vec2 tc = clamp((p - .5) * s + .5, 0., 1.);
        if (blur < .01) return texture2D(tex, tc).rgb;
        vec2 o = blur * .012 * vec2(1., ra);
        vec3 c = texture2D(tex, tc).rgb * .2;
        c += texture2D(tex, tc + vec2(o.x, 0.)).rgb * .1; c += texture2D(tex, tc - vec2(o.x, 0.)).rgb * .1;
        c += texture2D(tex, tc + vec2(0., o.y)).rgb * .1; c += texture2D(tex, tc - vec2(0., o.y)).rgb * .1;
        c += texture2D(tex, tc + o).rgb * .1; c += texture2D(tex, tc - o).rgb * .1;
        c += texture2D(tex, tc + vec2(o.x, -o.y)).rgb * .1; c += texture2D(tex, tc + vec2(-o.x, o.y)).rgb * .1;
        return c;
      }
      void main(){
        vec2 p = uv; float aspect = res.x / res.y; vec2 off = vec2(0.); float shine = 0.;
        for (int i = 0; i < 4; i++) {
          vec4 r = rip[i]; if (r.w <= 0.) continue;
          vec2 d = (p - r.xy) * vec2(aspect, 1.); float dist = length(d);
          float band = dist - r.z * .75;
          float env = exp(-band * band * 90.) * r.w * max(0., 1. - r.z / 1.8);
          off += normalize(d + 1e-5) * sin(band * 55.) * env * .014 * ripAmt / vec2(aspect, 1.);
          shine += env * max(0., sin(band * 55.)) * ripAmt;
        }
        p = (p + off - .5) / zoom + .5;
        vec3 c = pick(p);
        if (rcOn > .5) c = recolor(c);
        float l = dot(c, vec3(.299, .587, .114));
        if (tintStyle < .5) c = mix(c, c * .45 + tint * l * 1.25, tintAmt);
        else if (tintStyle < 1.5) c = mix(c, mix(tint2 * .35, tint * 1.1, smoothstep(.05, .85, l)), tintAmt);
        else { vec2 q = uv - .5; c += tint * tintAmt * .6 * smoothstep(.15, .75, length(q * vec2(aspect, 1.) / aspect * 1.6)); }
        c *= bright; c += tint * flash * .35 + vec3(shine * .12);
        c *= 1. - darken;
        vec2 q = uv - .5; c *= clamp(1. - dot(q, q) * vig * 2.6, 0., 1.);
        gl_FragColor = vec4(c, 1.);
      }`;
    function sh(type, src){ const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; }
    const prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {}; for (const n of ['res', 'img', 'zoom', 'tintAmt', 'tintStyle', 'bright', 'flash', 'vig', 'ripAmt', 'darken', 'blur', 'tint', 'tint2', 'rip', 'rcOn', 'rcHue', 'rcTol', 'rcMinSat', 'rcBoost', 'rcAmt']) U[n] = gl.getUniformLocation(prog, n);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    const upload = src => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src); };

    /* ---------- picture sources ---------- */
    let wallImg = null;
    function useImage(img){ imgW = img.naturalWidth || img.width; imgH = img.naturalHeight || img.height; upload(img); }
    function sceneSize(){ const s = Math.min(1, 960 / Math.max(1, w)); scene.width = Math.max(2, Math.round(w * s)); scene.height = Math.max(2, Math.round(h * s)); imgW = scene.width; imgH = scene.height; }
    function hsl2rgb(h, s, l){ const a = s * Math.min(l, 1 - l), f = k => { const x = (k + h / 30) % 12; return 255 * (l - a * Math.max(-1, Math.min(x - 3, 9 - x, 1))); }; return [f(0), f(8), f(4)]; }
    function rgb2hue([r, g, b]){ r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (hh * 60 + 360) % 360; }
    function drawPlanet(){
      sceneSize(); const W = scene.width, H = scene.height, g = sg;
      let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      g.fillStyle = '#020306'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < W * H / 1400; i++) { g.fillStyle = `rgba(220,230,255,${rnd() * .7 + .1})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, rnd() * rnd() * 1.3 + .3, 0, 7); g.fill(); }
      const R = Math.max(W, H * 1.4) * .78, cx = W * .5, cy = H * .5 + R * .72;
      const ag = g.createRadialGradient(cx, cy, R * .97, cx, cy, R * 1.09); ag.addColorStop(0, 'rgba(110,160,255,.42)'); ag.addColorStop(1, 'rgba(90,140,255,0)');
      g.fillStyle = ag; g.beginPath(); g.arc(cx, cy, R * 1.09, 0, 7); g.fill();
      g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
      const b = g.createRadialGradient(cx - R * .3, cy - R * .95, R * .05, cx, cy - R * .2, R * 1.1);
      b.addColorStop(0, '#6f8398'); b.addColorStop(.25, '#34465e'); b.addColorStop(.55, '#142033'); b.addColorStop(1, '#03060b');
      g.fillStyle = b; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
      g.filter = 'blur(4px)';
      for (let i = 0; i < 300; i++) { const a = -Math.PI / 2 + (rnd() - .5) * 2, d = R * (.5 + Math.sqrt(rnd()) * .5), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d, rx = (8 + rnd() * 70) * R / 900; g.fillStyle = `rgba(235,242,255,${.03 + rnd() * .1})`; g.beginPath(); g.ellipse(x, y, rx, rx * (.15 + rnd() * .35), a + Math.PI / 2, 0, 7); g.fill(); }
      g.filter = 'none';
      const s2 = g.createLinearGradient(0, cy - R, 0, cy - R * .35); s2.addColorStop(0, 'rgba(0,0,0,.05)'); s2.addColorStop(1, 'rgba(0,0,0,.9)'); g.fillStyle = s2; g.fillRect(cx - R, cy - R, 2 * R, 2 * R);
      g.restore();
      g.strokeStyle = 'rgba(185,210,255,.7)'; g.lineWidth = 1.5; g.shadowColor = '#78aaff'; g.shadowBlur = 16; g.beginPath(); g.arc(cx, cy, R, Math.PI * 1.05, Math.PI * 1.95); g.stroke(); g.shadowBlur = 0;
      upload(scene);
    }
    function drawWaves(music){
      const W = scene.width, H = scene.height, g = sg, hue = rgb2hue(music.accent);
      g.fillStyle = '#05060a'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 5; k++) {
        const col = hsl2rgb((hue + (k - 2) * 22 + 360) % 360, .75, .5), base = H * (.35 + k * .11);
        const amp = H * (.05 + util.band(music.spectrum, k * 3 + 2, 20) * .18), f = .004 + k * .0015, ph = t * (.4 + k * .15) * P.sceneSpeed;
        const gr = g.createLinearGradient(0, base - amp * 2, 0, H); gr.addColorStop(0, util.rgba(col, .55)); gr.addColorStop(1, util.rgba(col, 0));
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, H);
        for (let x = 0; x <= W; x += 8) g.lineTo(x, base + Math.sin(x * f * (960 / W) + ph) * amp + Math.sin(x * f * 2.3 * (960 / W) - ph * 1.3) * amp * .4);
        g.lineTo(W, H); g.closePath(); g.fill();
      }
      g.globalCompositeOperation = 'source-over';
      upload(scene);
    }
    const blobs = Array.from({length: 6}, (_, i) => ({ax: .2 + Math.random() * .6, ay: .2 + Math.random() * .6, fx: .05 + Math.random() * .08, fy: .04 + Math.random() * .07, ph: Math.random() * 7, hue: (i - 2.5) * 26, r: .25 + Math.random() * .2}));
    function drawBlobs(music){
      const W = scene.width, H = scene.height, g = sg, hue = rgb2hue(music.accent), s = P.sceneSpeed;
      g.fillStyle = '#06070b'; g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (const b of blobs) {
        const x = W * (b.ax + .25 * Math.sin(t * b.fx * 6 * s + b.ph)), y = H * (b.ay + .25 * Math.cos(t * b.fy * 6 * s + b.ph * 1.7));
        const r = Math.max(W, H) * b.r * (1 + music.bass * .25), col = hsl2rgb((hue + b.hue + 360) % 360, .8, .5);
        const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, util.rgba(col, .6)); gr.addColorStop(1, util.rgba(col, 0));
        g.fillStyle = gr; g.fillRect(0, 0, W, H);
      }
      g.globalCompositeOperation = 'source-over';
      upload(scene);
    }
    function ensureSource(music){
      const coverSrc = music.track && music.track.cover && music.track.cover.complete ? music.track.cover.src : '';
      const key = P.source + '|' + (P.source === 'cover' ? coverSrc : P.source === 'wallpaper' ? !!window.orbitWallpaper : '') + '|' + (P.source === 'planet' ? w + 'x' + h : '');
      if (key === srcKey) return;
      srcKey = key; dynamic = P.source === 'waves' || P.source === 'blobs';
      if (dynamic) { sceneSize(); return; }
      if (P.source === 'planet') return drawPlanet();
      if (P.source === 'cover') { if (coverSrc) useImage(music.track.cover); else { sceneSize(); sg.fillStyle = '#0a0b10'; sg.fillRect(0, 0, scene.width, scene.height); upload(scene); } return; }
      if (window.orbitWallpaper) {
        if (!wallImg || wallImg.src !== window.orbitWallpaper) { wallImg = new Image(); wallImg.onload = () => { srcKey = ''; }; wallImg.src = window.orbitWallpaper; }
        if (wallImg.complete && wallImg.naturalWidth) useImage(wallImg);
        else { sceneSize(); sg.fillStyle = '#10131a'; sg.fillRect(0, 0, scene.width, scene.height); upload(scene); srcKey = ''; }
      } else drawPlanet();   // no wallpaper found: fall back to the planet
    }

    return {
      update(p){ P = p; srcKey = ''; },
      resize(nw, nh){ w = nw; h = nh; const d = Math.min(devicePixelRatio || 1, Orbit.maxDpr) * (nw * nh > 2.5e6 ? .75 : 1); c.width = Math.max(2, nw * d); c.height = Math.max(2, nh * d); gl.viewport(0, 0, c.width, c.height); srcKey = ''; },
      frame(music, dt){
        if (!w) return;
        t += dt;
        ensureSource(music);
        if (dynamic) (P.source === 'waves' ? drawWaves : drawBlobs)(music);
        // ripples start on beats
        if (P.ripple > 0 && music.beat && t - lastBeat > .25) {
          lastBeat = t;
          const rnd = P.rippleFrom === 'random';
          ripples.push({x: rnd ? .2 + Math.random() * .6 : .5, y: rnd ? .2 + Math.random() * .6 : .5, age: 0, s: Math.min(1.2, .5 + music.bass)});
          if (ripples.length > 4) ripples.shift();
        }
        const rip = new Float32Array(16);
        ripples.forEach((r, i) => { r.age += dt * .9; rip.set([r.x, r.y, r.age, r.age < 1.8 ? r.s : 0], i * 4); });
        const tint = music.accent.map(v => v / 255), hue = rgb2hue(music.accent), t2 = hsl2rgb((hue + 200) % 360, .6, .25).map(v => v / 255);
        const flash = Math.max(0, 1 - music.sinceBeat / .25) * P.flash;
        gl.uniform2f(U.res, w, h); gl.uniform2f(U.img, imgW, imgH);
        gl.uniform1f(U.zoom, 1.02 + music.bass * .12 * P.zoom + (P.ripple > 0 ? .01 : 0));
        gl.uniform1f(U.tintAmt, P.tint); gl.uniform1f(U.tintStyle, {soft: 0, duotone: 1, glow: 2}[P.tintStyle]);
        gl.uniform1f(U.bright, 1 + (music.bass * .5 + music.spectrum[20] * .3) * P.light);
        gl.uniform1f(U.flash, flash); gl.uniform1f(U.vig, P.vignette * (.7 + music.bass * .6));
        gl.uniform1f(U.ripAmt, P.ripple); gl.uniform1f(U.darken, P.darken); gl.uniform1f(U.blur, P.blur);
        gl.uniform3fv(U.tint, tint); gl.uniform3fv(U.tint2, t2); gl.uniform4fv(U.rip, rip);
        gl.uniform1f(U.rcOn, P.recolor ? 1 : 0); gl.uniform1f(U.rcHue, rgb2hue(util.hexToRgb(P.recolorFrom)) / 360);
        gl.uniform1f(U.rcTol, P.recolorRange / 360); gl.uniform1f(U.rcMinSat, P.recolorMinSat);
        gl.uniform1f(U.rcBoost, P.recolorBoost); gl.uniform1f(U.rcAmt, P.recolorAmt);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      destroy(){ const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); c.remove(); },
    };
  },
});
