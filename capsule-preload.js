const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('capsuleAPI', {
  sendAction: (payload) => ipcRenderer.send('capsule-action', payload),
  setPointerCapture: (interactive) => ipcRenderer.send('capsule-pointer-capture', Boolean(interactive)),
  startDrag: () => ipcRenderer.send('capsule-drag-start'),
  moveDrag: () => ipcRenderer.send('capsule-drag-move'),
  endDrag: () => ipcRenderer.send('capsule-drag-end'),
  dragDelta: (dx, dy) => ipcRenderer.send('capsule-drag-delta', { dx, dy }),
  snapAnchor: () => ipcRenderer.send('capsule-snap-anchor'),
  toggleGhost: () => ipcRenderer.send('capsule-toggle-ghost'),
  onStateUpdate: (callback) => ipcRenderer.on('capsule-state-update', (_event, data) => callback(data)),
  onThemeUpdate: (callback) => ipcRenderer.on('capsule-theme-update', (_event, data) => callback(data)),
  onGhostChanged: (callback) => ipcRenderer.on('capsule-ghost-changed', (_event, ghost) => callback(Boolean(ghost))),
  onDockSettled: (callback) => ipcRenderer.on('capsule-dock-settled', (_event, payload) => callback(payload || {})),
  onLifecyclePhase: (callback) => ipcRenderer.on('capsule-lifecycle-phase', (_event, phase) => callback(phase))
});
