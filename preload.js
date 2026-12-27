const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('sideos', {
  vm: {
    search: () => ipcRenderer.invoke('vm:search'),
    stopSearch: () => ipcRenderer.invoke('vm:stop-search'),
    select: file => ipcRenderer.invoke('vm:select', file),
    onSearch: callback => ipcRenderer.on('vm:search-event', (_event, data) => callback(data)),
    selected: () => ipcRenderer.invoke('vm:selected'),
    choose: () => ipcRenderer.invoke('vm:choose'),
    launch: () => ipcRenderer.invoke('vm:launch')
  },
  onCollapse: callback => ipcRenderer.on('window:collapse', () => callback()),
  setExpanded: value => ipcRenderer.invoke('window:set-expanded', value),
  toggleFullscreen: () => ipcRenderer.invoke('window:toggle-fullscreen'),
  onFullscreen: callback => ipcRenderer.on('window:fullscreen', (_event, state) => callback(state)),
  currencyRate: (base, quote) => ipcRenderer.invoke('currency:rate', base, quote),
  browser: {
    menu: rect => ipcRenderer.invoke('browser:menu', rect),
    onMenuClosed: callback => ipcRenderer.on('browser:menu-closed', () => callback()),
    bounds: rect => ipcRenderer.invoke('browser:bounds', rect),
    navigate: (action, url) => ipcRenderer.invoke('browser:navigate', action, url),
    onState: callback => ipcRenderer.on('browser:state', (_event, state) => callback(state))
  },
  terminal: {
      command: text => ipcRenderer.invoke('terminal:language', text),
      stop: () => ipcRenderer.invoke('terminal:stop'),
    start: (cols, rows) => ipcRenderer.invoke('terminal:start', cols, rows),
    switchShell: (mode, cols, rows) => ipcRenderer.invoke('terminal:switch', mode, cols, rows),
    input: data => ipcRenderer.send('terminal:input', data),
    resize: (cols, rows) => ipcRenderer.send('terminal:resize', cols, rows),
    onData: callback => ipcRenderer.on('terminal:data', (_event, data) => callback(data)),
    onExit: callback => ipcRenderer.on('terminal:exit', (_event, code) => callback(code))
  },
  openSettings: page => ipcRenderer.invoke('settings:open', page),
  apps: {
    steamCatalog: query => ipcRenderer.invoke('store:steam', query),
    store: id => ipcRenderer.invoke('apps:store', id),
    dockList: () => ipcRenderer.invoke('apps:dock-list'),
    dockAction: (id, command) => ipcRenderer.invoke('apps:dock-action', id, command),
    add: () => ipcRenderer.invoke('apps:add'),
    list: () => ipcRenderer.invoke('apps:list'),
    icon: id => ipcRenderer.invoke('apps:icon', id),
    launch: id => ipcRenderer.invoke('apps:launch', id)
  },
  media: {
    list: () => ipcRenderer.invoke('media:list'),
    thumbnail: id => ipcRenderer.invoke('media:thumbnail', id),
    action: (kind, id) => ipcRenderer.invoke('media:action', kind, id)
  },
  files: {
    search: query => ipcRenderer.invoke('files:search', query),
    roots: () => ipcRenderer.invoke('files:roots'),
    children: id => ipcRenderer.invoke('files:children', id),
    action: (kind, id, name) => ipcRenderer.invoke('files:action', kind, id, name)
  },
  performance: () => ipcRenderer.invoke('performance:sample'),
  security: {
    openWindowsSecurity: () => ipcRenderer.invoke('security:open-windows-security'),
    scan: kind => ipcRenderer.invoke('security:scan', kind),
    history: () => ipcRenderer.invoke('security:history'),
    openVirusTotal: hash => ipcRenderer.invoke('security:open-virus-total', hash),
    onScanProgress: callback => ipcRenderer.on('security:scan-progress', (_event, progress) => callback(progress))
  },
  groups: (action, id, value) => ipcRenderer.invoke('groups:action', action, id, value),
  pins: {
    list: () => ipcRenderer.invoke('pins:list'),
    choose: kind => ipcRenderer.invoke('pins:choose', kind),
    remove: id => ipcRenderer.invoke('pins:remove', id),
    rename: (id, name) => ipcRenderer.invoke('pins:rename', id, name),
    open: id => ipcRenderer.invoke('pins:open', id)
  },
  hidePanel: () => ipcRenderer.invoke('window:hide-panel'),
  quit: () => ipcRenderer.invoke('app:quit'),
  saveText: data => ipcRenderer.invoke('editor:save', data)
});












