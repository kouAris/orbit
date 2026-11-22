// Orbit desktop overlay — Electron main process.
//  * overlay window: transparent, click-through, covers the primary screen's work area, shows the placed elements
//  * editor window:  palette + preview of the screen + settings of the selected element (tray › Edit layout)
//  * layout is saved to %APPDATA%/orbit-widget/layout.json; element types live in ./elements/*.js
const {app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, session, desktopCapturer, shell, screen} = require('electron');
const path = require('path');
const fs = require('fs');
const {spawn, execFile} = require('child_process');

const HELPER = 'http://127.0.0.1:8765';
const ORBIT_DIR = path.join(__dirname, '..');        // where server.py lives
const ELEMENTS_DIR = path.join(__dirname, 'elements');

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Lite: don't keep a spare renderer process waiting in the background
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess');
// BENCH: extra Chromium switches from ORBIT_FLAGS="name=value,name2" (only for measuring)
for (const f of (process.env.ORBIT_FLAGS || '').split(',').filter(Boolean)) { const [k, v] = f.split('='); v === undefined ? app.commandLine.appendSwitch(k) : app.commandLine.appendSwitch(k, v); }
if (!app.requestSingleInstanceLock()) app.quit();

/* ---------------- stored state ---------------- */
const file = name => path.join(app.getPath('userData'), name);
let S = {mode: 'desktop'};
let layout = null;
// (a UTF-8 "BOM" at the start, added by some editors / PowerShell, is ignored)
function readJSON(p, fallback){ try { return JSON.parse(fs.readFileSync(p, 'utf8').replace(/^﻿/, '')); } catch (e) { return fallback; } }
// Safe write: write a temp file, flush it to disk, then swap it in (a crash can't leave a half-written file).
function writeJSON(p, obj){
  try {
    const tmp = p + '.tmp', fd = fs.openSync(tmp, 'w');
    try { fs.writeSync(fd, JSON.stringify(obj, null, 2)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, p);
    return true;
  } catch (e) { console.error('[orbit] save failed', p, e.message); return false; }
}
// The layout is kept twice (layout.json + layout.backup.json) so one bad file never loses it.
const validLayout = l => l && Array.isArray(l.items);
function loadLayout(){
  const main = file('layout.json'), backup = file('layout.backup.json');
  for (const p of [main, backup, main + '.tmp']) {
    const l = readJSON(p, null);
    if (validLayout(l)) {
      if (p !== main) { console.warn('[orbit] layout.json unreadable, restored from', path.basename(p)); writeJSON(main, l); }
      return cleanLayout(l);
    }
  }
  // nothing readable: keep any damaged file aside instead of overwriting it
  if (fs.existsSync(main)) { try { fs.renameSync(main, file(`layout.broken-${Date.now()}.json`)); } catch (e) {} }
  return null;
}
// Several named layouts live in layouts.json ({active, layouts: {name: layout}}), kept twice like before.
// The old single layout.json is read once to migrate it, then left alone as an extra copy.
let store = null;
const STORE = () => file('layouts.json'), STORE_BAK = () => file('layouts.backup.json');
const validStore = s => s && typeof s.active === 'string' && s.layouts && typeof s.layouts === 'object'
  && Object.keys(s.layouts).length > 0 && Object.values(s.layouts).every(validLayout);
function loadStore(){
  for (const p of [STORE(), STORE_BAK(), STORE() + '.tmp']) {
    const s = readJSON(p, null);
    if (!validStore(s)) continue;
    for (const n of Object.keys(s.layouts)) s.layouts[n] = cleanLayout(s.layouts[n]);
    if (!s.layouts[s.active]) s.active = Object.keys(s.layouts)[0];
    if (p !== STORE()) { console.warn('[orbit] layouts.json unreadable, restored from', path.basename(p)); writeJSON(STORE(), s); }
    return s;
  }
  if (fs.existsSync(STORE())) { try { fs.renameSync(STORE(), file(`layouts.broken-${Date.now()}.json`)); } catch (e) {} }
  const old = loadLayout();                      // migrate the single layout from earlier versions
  return old ? {active: 'Main', layouts: {Main: old}} : null;
}
function saveLayout(){
  if (!store || !layout) return;
  store.layouts[store.active] = layout;
  if (writeJSON(STORE(), store)) writeJSON(STORE_BAK(), store);
}
const layoutNames = () => Object.keys(store.layouts);
const layoutsInfo = () => ({active: store.active, names: layoutNames()});
const cleanName = s => String(s || '').trim().replace(/\s+/g, ' ').slice(0, 40);
function uniqueName(base){ let n = base, i = 2; while (store.layouts[n]) n = `${base} ${i++}`; return n; }
function announceLayouts(replaced){
  if (overlay && !overlay.isDestroyed()) overlay.webContents.send('layout', layout);
  if (editor && !editor.isDestroyed()) {
    editor.webContents.send('layouts', layoutsInfo());
    if (replaced) editor.webContents.send('load-layout', {name: store.active, layout});
  }
  buildTray();
}
function switchLayout(name){
  if (!store.layouts[name] || name === store.active) return;
  saveLayout();
  store.active = name; layout = store.layouts[name];
  saveLayout(); announceLayouts(true);
}
function defaultLayout(){
  const {width: W, height: H} = screen.getPrimaryDisplay().workArea;
  const s = Math.round(Math.min(W, H) * .46);
  return {version: 1, items: [
    {id: 'cover', type: 'cover-rays', x: Math.round(W * .6 - s / 2), y: Math.round(H * .48 - s / 2), w: s, h: s, z: 1, opacity: 1, props: {}},
    {id: 'lyrics', type: 'lyrics', x: Math.round(W * .05), y: Math.round(H * .26), w: Math.round(W * .32), h: Math.round(H * .3), z: 2, opacity: 1, props: {}},
  ]};
}
function cleanLayout(l){
  const items = (l && Array.isArray(l.items) ? l.items : []).filter(i => i && typeof i.id === 'string' && typeof i.type === 'string').map(i => ({
    id: i.id, type: i.type, name: typeof i.name === 'string' ? i.name.slice(0, 80) : undefined,
    x: +i.x || 0, y: +i.y || 0, w: Math.max(40, +i.w || 200), h: Math.max(40, +i.h || 200), z: +i.z || 0,
    opacity: Math.min(1, Math.max(0, i.opacity ?? 1)), props: i.props && typeof i.props === 'object' ? i.props : {},
  }));
  return {version: 1, items};
}

/* ---------------- keep the overlay under other apps (Windows) ---------------- */
let pushToBottom = () => {};
try {
  const koffi = require('koffi');
  const SetWindowPos = koffi.load('user32.dll').func('bool __stdcall SetWindowPos(intptr_t hWnd, intptr_t hWndInsertAfter, int X, int Y, int cx, int cy, uint32_t uFlags)');
  pushToBottom = w => { const b = w.getNativeWindowHandle(); SetWindowPos(b.length >= 8 ? b.readBigInt64LE(0) : BigInt(b.readInt32LE(0)), 1, 0, 0, 0, 0, 0x13); };
} catch (e) { console.warn('[orbit] koffi unavailable:', e.message); }

/* ---------------- Spotify helper (server.py) ---------------- */
let helperProc = null;
async function helperUp(){ try { return (await fetch(HELPER + '/api/config', {signal: AbortSignal.timeout(1500)})).ok; } catch (e) { return false; } }
async function ensureHelper(){
  if (await helperUp()) return;
  // the Spotify login is kept in the user's profile (never inside the app folder)
  const env = {...process.env, ORBIT_DATA_DIR: path.join(app.getPath('userData'), 'spotify')};
  const run = (cmd, args) => new Promise(res => {
    const p = spawn(cmd, args, {cwd: ORBIT_DIR, windowsHide: true, stdio: 'ignore', env});
    p.once('error', () => res(null)); setTimeout(() => res(p.exitCode === null ? p : null), 1500);
  });
  // installed app: the bundled orbit-helper.exe; from source: server.py with Python
  const bundled = path.join(process.resourcesPath || '', 'helper', 'orbit-helper.exe');
  helperProc = (app.isPackaged && fs.existsSync(bundled) && await run(bundled, ['--no-browser']))
    || await run('py', ['-3', 'server.py', '--no-browser']) || await run('python', ['server.py', '--no-browser']);
}

/* ---------------- wallpaper for the editor preview ---------------- */
function wallpaperDataUrl(maxWidth = 1600){
  return new Promise(res => {
    execFile('reg', ['query', 'HKCU\\Control Panel\\Desktop', '/v', 'WallPaper'], {windowsHide: true}, (err, out) => {
      const candidates = [];
      const m = !err && /WallPaper\s+REG_SZ\s+(.+)/i.exec(out || ''); if (m) candidates.push(m[1].trim());
      candidates.push(path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Themes', 'TranscodedWallpaper'));
      for (const p of candidates) {
        try {
          if (!p || !fs.existsSync(p)) continue;
          let img = nativeImage.createFromPath(p); if (img.isEmpty()) continue;
          if (img.getSize().width > maxWidth) img = img.resize({width: maxWidth, quality: 'best'});
          return res('data:image/jpeg;base64,' + img.toJPEG(92).toString('base64'));
        } catch (e) {}
      }
      res(null);
    });
  });
}

/* ---------------- windows ---------------- */
let overlay = null, editor = null, tray = null, bottomTimer = null, now = {title: '', artist: '', playing: false, connected: false};
const listElements = () => { try { return fs.readdirSync(ELEMENTS_DIR).filter(f => f.endsWith('.js') && !f.startsWith('_')).sort(); } catch (e) { return []; } };
const webPrefs = () => ({preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false});
const startCapture = w => { if (process.env.ORBIT_NO_CAPTURE) return; w.webContents.executeJavaScript('window.startCapture && window.startCapture()', true).catch(() => {}); }; // user gesture = no dialog

function createOverlay(){
  const wa = screen.getPrimaryDisplay().workArea;
  overlay = new BrowserWindow({
    ...wa, transparent: true, backgroundColor: '#00000000', frame: false, hasShadow: false, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, show: false, title: 'Orbit overlay',
    webPreferences: webPrefs(),
  });
  // clicks pass through to the desktop; mouse moves are still forwarded so buttons can light up and take clicks
  overlay.setIgnoreMouseEvents(true, {forward: true});
  overlay.loadFile(path.join(__dirname, 'overlay.html'));
  overlay.webContents.on('did-finish-load', () => startCapture(overlay));
  overlay.once('ready-to-show', applyMode);
}
function fitOverlay(){ if (overlay && !overlay.isDestroyed()) overlay.setBounds(screen.getPrimaryDisplay().workArea); }

function openEditor(){
  if (editor && !editor.isDestroyed()) { editor.show(); editor.focus(); return; }
  const wa = screen.getPrimaryDisplay().workArea;
  editor = new BrowserWindow({
    width: Math.min(1440, wa.width - 80), height: Math.min(880, wa.height - 60), minWidth: 980, minHeight: 600,
    backgroundColor: '#0c0e13', title: 'Orbit layout', autoHideMenuBar: true, show: false, webPreferences: webPrefs(),
  });
  editor.loadFile(path.join(__dirname, 'editor.html'));
  editor.webContents.on('did-finish-load', () => startCapture(editor));
  editor.once('ready-to-show', () => editor.show());
  editor.on('closed', () => { editor = null; });
}

function applyMode(){
  if (!overlay || overlay.isDestroyed()) return;
  clearInterval(bottomTimer);
  if (S.mode === 'hidden') { overlay.hide(); buildTray(); return; }
  if (!overlay.isVisible()) overlay.showInactive();
  if (S.mode === 'top') overlay.setAlwaysOnTop(true, 'screen-saver');
  else { overlay.setAlwaysOnTop(false); const sink = () => { if (overlay && !overlay.isDestroyed()) pushToBottom(overlay); }; sink(); bottomTimer = setInterval(sink, 1500); }
  buildTray();
}
function setMode(m){
  if (!['desktop', 'top', 'hidden'].includes(m)) return;
  S.mode = m; writeJSON(file('settings.json'), S); applyMode();
  if (editor && !editor.isDestroyed()) editor.webContents.send('mode', m);
}

/* ---------------- tray ---------------- */
function trayIcon(){
  const size = 32, buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const d = Math.hypot(x - 15.5, y - 15.5), i = (y * size + x) * 4; let a = 0, r = 255, g = 180, b = 90;
    if (d < 7) { a = 255; g = 120; b = 60; } else if (d < 15 && Math.abs(Math.sin(Math.atan2(y - 15.5, x - 15.5) * 8)) > .55) a = Math.round(255 * Math.max(0, 1 - (d - 8) / 7));
    buf[i] = b; buf[i + 1] = g; buf[i + 2] = r; buf[i + 3] = a;
  }
  return nativeImage.createFromBitmap(buf, {width: size, height: size}).resize({width: 16, height: 16});
}
function control(action){ if (overlay) overlay.webContents.send('control', action); }
function buildTray(){
  if (!tray) { tray = new Tray(trayIcon()); tray.on('double-click', openEditor); }
  const label = !now.connected ? 'Spotify not connected' : now.title ? `${now.playing ? '▶' : '❚❚'}  ${now.title}${now.artist ? ' — ' + now.artist : ''}` : 'Nothing playing';
  tray.setToolTip('Orbit' + (now.title ? ' · ' + now.title : ''));
  tray.setContextMenu(Menu.buildFromTemplate([
    {label: label.length > 60 ? label.slice(0, 57) + '…' : label, enabled: false},
    {label: now.playing ? 'Pause' : 'Play', enabled: now.connected, click: () => control(now.playing ? 'pause' : 'play')},
    {label: 'Next', enabled: now.connected, click: () => control('next')},
    {label: 'Previous', enabled: now.connected, click: () => control('previous')},
    {type: 'separator'},
    {label: 'Edit layout…', click: openEditor},
    {label: 'Layouts', submenu: layoutNames().map(n => ({label: n, type: 'radio', checked: n === store.active, click: () => switchLayout(n)}))},
    {label: 'On the desktop (behind apps)', type: 'radio', checked: S.mode === 'desktop', click: () => setMode('desktop')},
    {label: 'Always on top', type: 'radio', checked: S.mode === 'top', click: () => setMode('top')},
    {label: 'Hidden', type: 'radio', checked: S.mode === 'hidden', click: () => setMode('hidden')},
    {type: 'separator'},
    {label: 'Spotify settings…', click: () => shell.openExternal(HELPER + '/')},
    {label: 'Restart audio capture', click: () => { if (overlay) startCapture(overlay); if (editor) startCapture(editor); }},
    {label: 'Quit Orbit', click: () => app.quit()},
  ]));
}

/* ---------------- messages from the pages ---------------- */
ipcMain.handle('init', async e => {
  const isEditor = editor && e.sender === editor.webContents;
  const d = screen.getPrimaryDisplay();
  // the editor gets a lighter copy for its preview; the overlay gets screen resolution for the Animated background element
  const full = Math.min(3840, Math.round(d.bounds.width * d.scaleFactor));
  return {layout, layouts: layoutsInfo(), sharp: !!process.env.ORBIT_SHARP, mode: S.mode, elements: listElements(), screen: {bounds: d.bounds, workArea: d.workArea}, wallpaper: await wallpaperDataUrl(isEditor ? 1600 : full)};
});
ipcMain.on('set-layout', (e, l, name) => {
  if (!editor || e.sender !== editor.webContents) return;   // only the editor changes the layout
  if (name && name !== store.active) return;                 // a late save for a layout we already left
  layout = cleanLayout(l); saveLayout();
  if (overlay && !overlay.isDestroyed()) overlay.webContents.send('layout', layout);
});
// managing the named layouts (from the editor)
const fromEditor = e => editor && e.sender === editor.webContents;
ipcMain.handle('layouts:switch', (e, name) => { if (fromEditor(e)) switchLayout(name); return layoutsInfo(); });
ipcMain.handle('layouts:create', (e, {name, copy}) => {
  if (!fromEditor(e)) return {ok: false};
  saveLayout();
  const n = uniqueName(cleanName(name) || (copy ? store.active + ' copy' : 'New layout'));
  store.layouts[n] = copy ? JSON.parse(JSON.stringify(layout)) : {version: 1, items: []};
  switchLayout(n);
  return {ok: true, ...layoutsInfo()};
});
ipcMain.handle('layouts:rename', (e, {from, to}) => {
  if (!fromEditor(e)) return {ok: false};
  to = cleanName(to);
  if (!to) return {ok: false, error: 'Give the layout a name.'};
  if (to !== from && store.layouts[to]) return {ok: false, error: `A layout called “${to}” already exists.`};
  if (!store.layouts[from]) return {ok: false, error: 'That layout no longer exists.'};
  // rebuild in the same order with the new name
  store.layouts = Object.fromEntries(Object.entries(store.layouts).map(([k, v]) => [k === from ? to : k, v]));
  if (store.active === from) store.active = to;
  saveLayout(); announceLayouts(false);
  return {ok: true, ...layoutsInfo()};
});
ipcMain.handle('layouts:delete', (e, name) => {
  if (!fromEditor(e)) return {ok: false};
  if (layoutNames().length <= 1) return {ok: false, error: 'You need at least one layout.'};
  if (!store.layouts[name]) return {ok: false};
  delete store.layouts[name];
  const wasActive = store.active === name;
  if (wasActive) { store.active = layoutNames()[0]; layout = store.layouts[store.active]; }
  saveLayout(); announceLayouts(wasActive);
  return {ok: true, ...layoutsInfo()};
});
ipcMain.on('set-mode', (e, m) => setMode(m));
// the overlay asks to catch clicks only while the mouse is over a clickable element (e.g. control buttons)
ipcMain.on('clickable', (e, on) => {
  if (!overlay || e.sender !== overlay.webContents) return;
  overlay.setIgnoreMouseEvents(!on, {forward: true});
});
ipcMain.on('now', (e, n) => {
  if (!overlay || e.sender !== overlay.webContents) return;
  const changed = ['title', 'artist', 'playing', 'connected'].some(k => n[k] !== now[k]); now = n; if (changed) buildTray();
});
ipcMain.on('open-spotify', () => shell.openExternal(HELPER + '/'));
ipcMain.on('open-elements', () => shell.openPath(ELEMENTS_DIR));
ipcMain.on('reload-all', () => { for (const w of [overlay, editor]) if (w && !w.isDestroyed()) w.webContents.reloadIgnoringCache(); });

/* ---------------- lifecycle ---------------- */
app.on('second-instance', openEditor);
app.whenReady().then(async () => {
  S = {...S, ...readJSON(file('settings.json'), {})};
  const saved = loadStore();
  store = saved || {active: 'Main', layouts: {Main: defaultLayout()}};
  layout = store.layouts[store.active];
  if (!saved || !fs.existsSync(STORE())) saveLayout();   // first run or migration: write layouts.json now
  await ensureHelper();
  session.defaultSession.setDisplayMediaRequestHandler((req, cb) => {
    // Lite: we only want the system sound ("loopback"). Using the requesting page as the image source instead of
    // the whole screen avoids a full-screen capture pipeline in the GPU (measured: about −350 MB).
    if (process.env.ORBIT_CAP !== 'screen') return cb({video: req.frame, audio: 'loopback'});
    desktopCapturer.getSources({types: ['screen'], thumbnailSize: {width: 0, height: 0}}).then(src => cb(src.length ? {video: src[0], audio: 'loopback'} : {})).catch(() => cb({}));
  });
  createOverlay(); buildTray();
  if (!saved) openEditor();   // first run: show the editor so the layout can be set up
  screen.on('display-metrics-changed', fitOverlay);
});
app.on('window-all-closed', e => e.preventDefault());
app.on('before-quit', () => { saveLayout(); clearInterval(bottomTimer); if (helperProc) try { helperProc.kill(); } catch (e) {} });
