const { contextBridge, ipcRenderer } = require('electron');

// Expose secure window control and auto-update API to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
  minimize: () => ipcRenderer.send('window-minimize'),
  maximize: () => ipcRenderer.send('window-maximize'),
  close: () => ipcRenderer.send('window-close'),
  onUpdateStatus: (callback) => ipcRenderer.on('update-status', (event, status, version) => callback(status, version)),
  onUpdateProgress: (callback) => ipcRenderer.on('update-progress', (event, percent) => callback(percent)),
  onUpdateReady: (callback) => ipcRenderer.on('update-ready', (event, data) => callback(data)),
  downloadUpdate: (targetUrl) => ipcRenderer.send('download-update', targetUrl),
  installUpdate: () => ipcRenderer.send('install-update'),
  checkForUpdates: () => ipcRenderer.send('check-for-updates'),
  updatePresence: (trackData) => ipcRenderer.send('update-presence', trackData),
  saveThemeBackground: (payload) => ipcRenderer.invoke('save-theme-background', payload),
  toggleMiniPlayer: () => ipcRenderer.send('toggle-mini-player'),
  onMiniPlayerToggled: (callback) => ipcRenderer.on('mini-player-toggled', (event, active) => callback(active)),
  onMiniPlayerPhase: (callback) => ipcRenderer.on('mini-player-phase', (event, payload) => callback(payload)),
  notifyMiniPlayerPhaseAck: (token) => ipcRenderer.send('mini-player-phase-ack', token),
  onWindowMaximizedStatus: (callback) => ipcRenderer.on('window-maximized-status', (event, maximized) => callback(maximized)),
  fetchLyrics: (payload) => ipcRenderer.invoke('fetch-lyrics', payload),
  searchLyricsCandidates: (payload) => ipcRenderer.invoke('search-lyrics-candidates', payload),
  fetchLyricsByCandidate: (candidate) => ipcRenderer.invoke('fetch-lyrics-by-candidate', candidate),
  aiAsrStatus: () => ipcRenderer.invoke('ai-asr-status'),
  aiAsrDownload: () => ipcRenderer.invoke('ai-asr-download'),
  aiAsrCancelDownload: () => ipcRenderer.invoke('ai-asr-cancel-download'),
  aiAsrDeleteModel: () => ipcRenderer.invoke('ai-asr-delete-model'),
  aiAsrFetchAudio: (payload) => ipcRenderer.invoke('ai-asr-fetch-audio', payload),
  onAiAsrDownloadProgress: (callback) => ipcRenderer.on('ai-asr-download-progress', (event, data) => callback(data)),
  nativeAuthRequest: (payload) => ipcRenderer.invoke('native-auth-request', payload),
  onOpenShareLink: (callback) => ipcRenderer.on('open-share-link', (event, link) => callback(link)),
  consumePendingShareLink: () => ipcRenderer.invoke('consume-pending-share-link')
});
