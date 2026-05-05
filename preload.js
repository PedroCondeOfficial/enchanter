const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  listScripts:      ()       => ipcRenderer.invoke('scripts:list'),
  saveScript:       (script) => ipcRenderer.invoke('scripts:save', script),
  deleteScript:     (name)   => ipcRenderer.invoke('scripts:delete', name),
  getScriptsFolder: ()       => ipcRenderer.invoke('scripts:get-folder'),
  pickScriptsFolder:()       => ipcRenderer.invoke('scripts:pick-folder'),
})
