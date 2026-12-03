// Narrow, typed bridge between the renderer and the main process.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('sweep', {
  minimize: () => ipcRenderer.send('win:minimize'),
  toggleMaximize: () => ipcRenderer.send('win:toggleMaximize'),
  close: () => ipcRenderer.send('win:close'),
  resizeStart: (edge) => ipcRenderer.send('win:resizeStart', edge),
  resizeEnd: () => ipcRenderer.send('win:resizeEnd'),
  onWindowState: (cb) => {
    const fn = (_e, s) => cb(s)
    ipcRenderer.on('win:state', fn)
    return () => ipcRenderer.removeListener('win:state', fn)
  },

  info: () => ipcRenderer.invoke('sys:info'),
  elevate: () => ipcRenderer.invoke('sys:elevate'),
  pickFolders: () => ipcRenderer.invoke('sys:pickFolders'),
  openPath: (p) => ipcRenderer.invoke('sys:openPath', p),
  readLog: (p) => ipcRenderer.invoke('sys:readLog', p),
  createShortcut: () => ipcRenderer.invoke('sys:createShortcut'),

  update: {
    state: () => ipcRenderer.invoke('update:state'),
    check: () => ipcRenderer.invoke('update:check'),
    download: () => ipcRenderer.invoke('update:download'),
    install: () => ipcRenderer.invoke('update:install'),
    openReleases: () => ipcRenderer.invoke('update:openReleases'),
    onState: (cb) => {
      const fn = (_e, s) => cb(s)
      ipcRenderer.on('update:state', fn)
      return () => ipcRenderer.removeListener('update:state', fn)
    },
  },

  start: (opts) => ipcRenderer.invoke('run:start', opts),
  cancel: () => ipcRenderer.invoke('run:cancel'),
  onEvent: (cb) => {
    const fn = (_e, evt) => cb(evt)
    ipcRenderer.on('run:event', fn)
    return () => ipcRenderer.removeListener('run:event', fn)
  },
})
