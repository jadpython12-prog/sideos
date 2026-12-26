const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('tabMenu', {
  choose: choice => ipcRenderer.invoke('browser:menu-choice', choice)
});
