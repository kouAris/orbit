// Narrow bridge between the Orbit pages and the main process.
const {contextBridge, ipcRenderer} = require('electron');
const CHANNELS = ['layout', 'mode', 'poll', 'toast', 'control', 'layouts', 'load-layout'];
contextBridge.exposeInMainWorld('orbit', {
  init: () => ipcRenderer.invoke('init'),
  on: (channel, cb) => { if (CHANNELS.includes(channel)) ipcRenderer.on(channel, (e, data) => cb(data)); },
  setLayout: (layout, name) => ipcRenderer.send('set-layout', layout, name),
  switchLayout: name => ipcRenderer.invoke('layouts:switch', name),
  createLayout: (name, copy) => ipcRenderer.invoke('layouts:create', {name, copy}),
  renameLayout: (from, to) => ipcRenderer.invoke('layouts:rename', {from, to}),
  deleteLayout: name => ipcRenderer.invoke('layouts:delete', name),
  setMode: mode => ipcRenderer.send('set-mode', mode),
  now: info => ipcRenderer.send('now', info),
  setClickable: on => ipcRenderer.send('clickable', !!on),
  openSpotifySettings: () => ipcRenderer.send('open-spotify'),
  openElementsFolder: () => ipcRenderer.send('open-elements'),
  reloadAll: () => ipcRenderer.send('reload-all'),
});
