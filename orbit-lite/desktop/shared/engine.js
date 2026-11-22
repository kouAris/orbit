// Orbit music engine: everything elements need to know about the music, in one object.
//   OrbitEngine.music  — live state (read it in your element's frame())
//   OrbitEngine.lyricsAt(time) — the current lyric line
// Sources: Spotify through the local helper (http://127.0.0.1:8765) and the PC's system audio.
(function(){
'use strict';
const API = 'http://127.0.0.1:8765';
const NB = 64;                                   // spectrum bands, low → high, log-spaced 38 Hz … 13 kHz

const music = {
  reachable: null,   // is the helper running?
  configured: false, // has a Spotify Client ID been saved?
  connected: false,  // logged in to Spotify?
  playing: false,
  track: null,       // {id, title, artist, album, duration, cover: Image|null, accent: [r,g,b], lyrics: [...]|null}
  time: null,        // seconds into the track (interpolated between polls)
  device: null,
  queue: [],         // up next: [{id, title, artist, cover: Image|null}]
  spectrum: new Float32Array(NB), // 0…~1.2 per band, smoothed
  bass: 0,           // 0…1
  beat: false,       // true on the frame a beat is detected
  sinceBeat: 9,      // seconds since the last beat
  accent: [255, 170, 90], // colour from the album cover, eased between tracks
  audio: false,      // true when real system audio is being analysed
};
const listeners = {toast: [], track: [], status: []};
const emit = (ev, data) => listeners[ev].forEach(f => { try { f(data); } catch (e) { console.error(e); } });

/* ---------------- Spotify ---------------- */
const sp = {progress: 0, at: 0, backoff: 0, timer: null, itemId: null};
const tracks = new Map();
async function api(path){ const r = await fetch(API + path, {cache: 'no-store', signal: AbortSignal.timeout(8000)}); return r.json(); }
// The helper watches Spotify and pushes every change over /api/events (Server-Sent Events).
// If that stream drops (helper restarting), we fall back to asking /api/now until it is back.
const statusKey = () => JSON.stringify([music.reachable, music.configured, music.connected, music.playing, music.device, music.queue.map(q => q.id)]);
function apply(j){
  const before = statusKey();
  music.reachable = true; music.configured = !!j.configured; music.connected = !!j.connected;
  if (j.connected) {
    music.playing = !!j.is_playing; sp.progress = (j.progress_ms || 0) / 1000; sp.at = performance.now();
    music.device = j.device || null;
    music.queue = (j.queue || []).map(q => ({id: q.id || q.title, title: q.title, artist: q.artist, cover: thumb(q.image)}));
    setTrack(j.item ? trackFor(j.item) : null);
  } else { music.playing = false; setTrack(null); }
  if (statusKey() !== before) emit('status', music);
}
function offline(){
  const before = statusKey();
  music.reachable = false; music.connected = false; music.playing = false; setTrack(null);
  if (statusKey() !== before) emit('status', music);
}
let live = null;   // the EventSource from the helper
function listen(){
  if (live || typeof EventSource === 'undefined') return;
  live = new EventSource(API + '/api/events');
  live.onmessage = e => { clearTimeout(sp.timer); try { apply(JSON.parse(e.data)); } catch (err) {} };
  live.onerror = () => {
    live.close(); live = null; offline();
    clearTimeout(sp.timer); sp.timer = setTimeout(poll, 3000);   // try again in a moment
  };
}
async function poll(){
  clearTimeout(sp.timer);
  try { apply(await api('/api/now')); listen(); }
  catch (e) { offline(); sp.timer = setTimeout(poll, 3000); }
}
function setTrack(t){
  if ((t && t.id) === sp.itemId) return;
  sp.itemId = t && t.id; music.track = t; emit('track', t);
}
const thumbs = new Map();   // queue covers, loaded through the helper so their colours can be read
function thumb(url){
  if (!url) return null;
  let img = thumbs.get(url);
  if (!img) {
    img = new Image(); img.crossOrigin = 'anonymous'; img.src = API + '/api/cover?u=' + encodeURIComponent(url);
    thumbs.set(url, img); if (thumbs.size > 24) thumbs.delete(thumbs.keys().next().value);   // Lite: smaller cache
  }
  return img;
}
function hash(str){ let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }
function fallbackCover(seed){
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const hue = hash(seed) % 360, gr = g.createLinearGradient(0, 0, 256, 256);
  gr.addColorStop(0, `hsl(${hue},80%,45%)`); gr.addColorStop(1, `hsl(${(hue + 50) % 360},85%,25%)`);
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const img = new Image(); img.src = c.toDataURL(); return img;
}
function extractAccent(img){
  try {
    const c = document.createElement('canvas'); c.width = c.height = 28; const g = c.getContext('2d', {willReadFrequently: true});
    g.drawImage(img, 0, 0, 28, 28); const d = g.getImageData(0, 0, 28, 28).data; let r = 0, gg = 0, b = 0, ws = 0;
    for (let i = 0; i < d.length; i += 4) {
      const R = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2;
      const s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1)), w = s * s * (1 - Math.abs(l - .55) * 1.6);
      if (w > 0) { r += R * w; gg += G * w; b += B * w; ws += w; }
    }
    if (ws < .5) return [170, 195, 255];
    let rgb = [r / ws * 255, gg / ws * 255, b / ws * 255]; const mx = Math.max(...rgb); if (mx < 200) rgb = rgb.map(v => v * 220 / mx);
    return rgb.map(v => Math.min(255, v | 0));
  } catch (e) { return [255, 170, 90]; }
}
function trackFor(it){
  let t = tracks.get(it.id); if (t) return t;
  t = {id: it.id, title: it.title, artist: it.artist, album: it.album, duration: (it.duration_ms || 0) / 1000, cover: null, accent: [170, 195, 255], lyrics: null};
  tracks.set(it.id, t); if (tracks.size > 8) tracks.delete(tracks.keys().next().value);   // Lite: keep only recent songs' covers
  const setImg = img => { t.cover = img; t.accent = extractAccent(img); if (music.track === t) emit('track', t); };
  const fb = () => { const f = fallbackCover(t.title + t.artist); f.complete ? setImg(f) : (f.onload = () => setImg(f)); };
  if (it.image) { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => setImg(img); img.onerror = fb; img.src = API + '/api/cover?u=' + encodeURIComponent(it.image); }
  else fb();
  api('/api/lyrics?' + new URLSearchParams({title: t.title, artist: t.artist || '', album: t.album || '', duration: Math.round(t.duration)}))
    .then(j => { if (j.synced) { t.lyrics = parseLRC(j.synced); if (music.track === t) emit('track', t); } }).catch(() => {});
  return t;
}
async function control(action, extra){
  try {
    const r = await fetch(API + '/api/control', {method: 'POST', headers: {'Content-Type': 'text/plain'}, body: JSON.stringify({action, ...extra})});
    const j = await r.json(); if (!j.ok && j.message) emit('toast', j.message);
  } catch (e) { emit('toast', 'The Spotify helper is not running.'); }
  if (!live) setTimeout(poll, 350);   // with the live stream the helper pushes the new state itself
}

/* ---------------- lyrics ---------------- */
function parseLRC(text){
  const lines = []; const om = text.match(/\[offset:\s*([+-]?\d+)\]/i); const off = om ? +om[1] / 1000 : 0;
  for (const raw of text.split(/\r?\n/)) {
    const tags = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)]; if (!tags.length) continue;
    let body = raw.replace(/\[\d+:\d+(?:\.\d+)?\]/g, '').trim(); let words = null;
    if (/<\d+:\d+(?:\.\d+)?>/.test(body)) {
      words = []; const re = /<(\d+):(\d+(?:\.\d+)?)>([^<]*)/g; let m;
      while ((m = re.exec(body))) { const t = +m[1] * 60 + +m[2] - off; for (const w of m[3].trim().split(/\s+/).filter(Boolean)) words.push({w, t}); }
      body = body.replace(/<\d+:\d+(?:\.\d+)?>/g, ' ').replace(/\s+/g, ' ').trim();
    }
    for (const tg of tags) lines.push({t: +tg[1] * 60 + +tg[2] - off, text: body, words});
  }
  lines.sort((a, b) => a.t - b.t);
  lines.forEach((Ln, i) => {
    if (Ln.words && Ln.words.length) return;
    const ws = Ln.text.split(/\s+/).filter(Boolean), next = lines[i + 1] ? lines[i + 1].t : Ln.t + 4;
    const span = Math.min(Math.max(.2, next - Ln.t) * .7, ws.length * .42);
    Ln.words = ws.map((w, j) => ({w, t: Ln.t + span * j / Math.max(1, ws.length)}));
  });
  return lines;
}
// {index, line, next} for the given time, or null between lines / long after the last word.
function lyricsAt(time){
  const lines = music.track && music.track.lyrics;
  if (!lines || !lines.length || time == null) return null;
  let i = -1; for (let k = 0; k < lines.length; k++) { if (lines[k].t <= time + .05) i = k; else break; }
  if (i < 0) return {index: -1, line: null, next: lines[0]};
  const Ln = lines[i], last = Ln.words.length ? Ln.words[Ln.words.length - 1].t : Ln.t;
  if (time - last > 7 || !Ln.text) return {index: -1, line: null, next: lines[i + 1] || null};
  return {index: i, line: Ln, next: lines[i + 1] || null};
}

/* ---------------- system audio ---------------- */
let actx = null, analyser = null, freq = null, stream = null, bins = [];
async function startCapture(){
  try {
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = await navigator.mediaDevices.getDisplayMedia({video: true, audio: true});
    stream.getVideoTracks().forEach(t => t.stop());
    if (!stream.getAudioTracks().length) throw new Error('no audio track');
    if (!actx) {
      actx = new AudioContext(); analyser = actx.createAnalyser(); analyser.fftSize = 4096; analyser.smoothingTimeConstant = .72;
      freq = new Uint8Array(analyser.frequencyBinCount);
      const nyq = actx.sampleRate / 2, len = analyser.frequencyBinCount, lo = 38, hi = 13000;
      for (let i = 0; i < NB; i++) {
        const f0 = lo * Math.pow(hi / lo, i / NB), f1 = lo * Math.pow(hi / lo, (i + 1) / NB), b0 = Math.floor(f0 / nyq * len);
        bins.push([b0, Math.min(len, Math.max(b0 + 1, Math.ceil(f1 / nyq * len)))]);
      }
    }
    actx.createMediaStreamSource(stream).connect(analyser);
    if (actx.state === 'suspended') await actx.resume();
  } catch (e) { stream = null; emit('toast', 'Could not listen to system audio, so visuals will pulse on their own.'); }
}

/* ---------------- per-frame update ---------------- */
let bassAvg = 0, lastT = 0;
const target = new Float32Array(NB);
function tick(ts){
  const t = ts / 1000, dt = Math.min(.1, lastT ? t - lastT : 1 / 60); lastT = t;
  const tr = music.track;
  music.time = tr ? Math.min(tr.duration || Infinity, sp.progress + (music.playing ? (performance.now() - sp.at) / 1000 : 0)) : null;

  let heard = false;
  if (analyser && stream) {
    analyser.getByteFrequencyData(freq);
    const nyq = actx.sampleRate / 2, len = freq.length; let bs = 0, bn = 0, tot = 0;
    for (let i = Math.floor(25 / nyq * len); i <= Math.ceil(150 / nyq * len); i++) { bs += freq[i]; bn++; }
    music.bass = bn ? bs / bn / 255 : 0;
    for (let i = 0; i < NB; i++) { const [a, b] = bins[i]; let m = 0; for (let k = a; k < b; k++) if (freq[k] > m) m = freq[k]; target[i] = Math.pow(m / 255, 1.7) * (.75 + .7 * i / NB); tot += target[i]; }
    heard = tot / NB > .01;
  }
  music.audio = heard;
  if (!heard && music.playing) { // music is playing but no sound reaches us: a believable pulse
    const ph = (t * 118 / 60) % 1, k = Math.exp(-ph * 7); music.bass = .22 + .5 * k;
    for (let i = 0; i < NB; i++) { const low = 1 - i / NB, wob = .5 + .5 * Math.sin(t * 2.3 + i * .45) * Math.sin(t * .9 + i * .13); target[i] = (.1 + .55 * k * low * low + .3 * wob * (.35 + .4 * (1 - low))) * .75; }
  } else if (!heard) {
    for (let i = 0; i < NB; i++) target[i] = .035 + .025 * Math.sin(t * 1.6 + i * .5);
    music.bass *= .9;
  }
  for (let i = 0; i < NB; i++) { const s = music.spectrum, v = target[i]; s[i] = v > s[i] ? s[i] + (v - s[i]) * .65 : s[i] * .88 + v * .12; }
  bassAvg = bassAvg * .95 + music.bass * .05;
  music.beat = music.bass > .38 && music.bass > bassAvg * 1.22 && music.sinceBeat > .22;
  music.sinceBeat = music.beat ? 0 : music.sinceBeat + dt;
  const want = tr ? tr.accent : [150, 190, 255];
  for (let i = 0; i < 3; i++) music.accent[i] += (want[i] - music.accent[i]) * .04;
  return dt;
}

window.OrbitEngine = {
  music, tick, poll, control, startCapture, parseLRC, lyricsAt,
  on: (ev, f) => { if (listeners[ev]) listeners[ev].push(f); },
  bands: NB, helper: API,
};
})();
