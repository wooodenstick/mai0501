/**
 * MAI Desktop Overlay Preload Script
 * Secure IPC bridge between Main process and Renderer
 */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('maiDesktop', {
  setIgnoreMouseEvents: (ignore, forward = true) => {
    ipcRenderer.send('set-ignore-mouse-events', ignore, { forward });
  },
  onSettingsUpdate: (callback) => {
    ipcRenderer.on('settings-updated', (event, data) => callback(data));
  },
  onResetPosition: (callback) => {
    ipcRenderer.on('reset-position', () => callback());
  },
  onRestarting: (callback) => {
    ipcRenderer.on('restarting', (event, data) => callback(data));
  },
  onPresence: callback=>ipcRenderer.on('presence',(_,data)=>callback(data)),
  reportPose: data=>ipcRenderer.send('pose',data),
  onMemory: callback=>ipcRenderer.on('shared-memory',(_,data)=>callback(data)),
  onLifeCommand: callback => ipcRenderer.on('life',(_event,action)=>callback(action)),
  saveMemory: memory => ipcRenderer.send('memory',memory),
  getInitialData: () => {
    return ipcRenderer.invoke('get-initial-data');
  },
  saveSettings: (settings) => {
    ipcRenderer.send('save-settings', settings);
  }
});
