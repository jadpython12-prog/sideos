const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const securityScanner = require('./security-scanner');
const browser = require('./browser-view');

let mainWindow;
let tray;
let quitting = false;
app.setName('SideOSv2');
const v2Data = path.join(app.getPath('appData'), 'SideOSv2');
require('node:fs').mkdirSync(v2Data, { recursive: true });
app.setPath('userData', v2Data);

let dimWindow;
function getDimWindow() {
  if (dimWindow && !dimWindow.isDestroyed()) return dimWindow;
  const area = require('electron').screen.getPrimaryDisplay().workArea;
  dimWindow = new BrowserWindow({
    ...area, show: false, frame: false, transparent: true,
    backgroundColor: '#00000000', focusable: false, skipTaskbar: true,
    resizable: false, movable: false, alwaysOnTop: true,
    webPreferences: { sandbox: true }
  });
  dimWindow.setIgnoreMouseEvents(true);
  dimWindow.loadURL('data:text/html,<html><body style="margin:0;background:rgba(0,0,0,0.42)"></body></html>');
  dimWindow.on('closed', () => { dimWindow = null; });
  return dimWindow;
}

let slideTimer;
let opening = false;
let slideHome;
let expanded = false;
function panelBounds() {
  const area = require("electron").screen.getPrimaryDisplay().workArea;
  return { x: area.x, y: area.y, width: expanded ? area.width : Math.min(240, area.width), height: area.height };
}

function animatePanel(open) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  clearInterval(slideTimer);
  opening = open;
  if (open && !mainWindow.isVisible()) {
    const area = require('electron').screen.getPrimaryDisplay().workArea;
    slideHome = panelBounds();
    mainWindow.setBounds({ ...slideHome, x: slideHome.x - slideHome.width });
    const dim = getDimWindow();
    dim.setOpacity(0);
    dim.showInactive();
    mainWindow.setAlwaysOnTop(true);
    mainWindow.show();
    mainWindow.moveTop();
    mainWindow.focus();
  }
  if (!slideHome) slideHome = mainWindow.getBounds();
  const home = slideHome;
  const from = mainWindow.getBounds().x;
  const to = open ? home.x : home.x - home.width;
  const began = Date.now();
  slideTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) { clearInterval(slideTimer); return; }
    const t = Math.min(1, (Date.now() - began) / 170);
    const eased = 1 - Math.pow(1 - t, 3);
    mainWindow.setBounds({ ...home, x: Math.round(from + (to - from) * eased) });
    if (dimWindow && !dimWindow.isDestroyed()) dimWindow.setOpacity(open ? eased : 1 - eased);
    if (t >= 1) {
      clearInterval(slideTimer);
      if (!open) {
        mainWindow.hide();
        if (dimWindow && !dimWindow.isDestroyed()) dimWindow.hide();
      }
    }
  }, 16);
}

function togglePanel() {
  animatePanel(!opening);
}

function showPanel() {
  if (!opening) animatePanel(true);
  else if (mainWindow && !mainWindow.isDestroyed()) mainWindow.focus();
}

function createTray() {
  const { Tray, Menu, globalShortcut, dialog } = require('electron');
  tray = new Tray(path.join(__dirname, 'tray-icon.png'));
  tray.setToolTip('SideOSv2 — Alt+Q');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Show SideOSv2', click: showPanel },
    { label: 'Toggle panel', click: togglePanel },
    { type: 'separator' },
    { label: 'Quit SideOSv2', click: () => app.quit() }
  ]));
  tray.on('click', togglePanel);
  if (!globalShortcut.register('Alt+Q', togglePanel)) {
    tray.setToolTip('SideOSv2 — Alt+Q unavailable');
    dialog.showMessageBox({ type: 'warning', message: 'Alt+Q is already in use.', detail: 'Use the tray icon to open SideOSv2.' });
  }
}

let fullscreenBounds = null;
function setSideosFullscreen(enabled) {
  if (!mainWindow || mainWindow.isDestroyed() || enabled === !!fullscreenBounds) return;
  if (enabled) {
    fullscreenBounds = mainWindow.getBounds();
    const display = require('electron').screen.getDisplayMatching(fullscreenBounds);
    mainWindow.setBounds(display.bounds);
  } else {
    const previous = fullscreenBounds;
    fullscreenBounds = null;
    mainWindow.setBounds(previous);
  }
  mainWindow.webContents.send('window:fullscreen', !!fullscreenBounds);
}
let pins = [];
let groups = [];
let groupsFile;
async function saveGroups() { await fs.writeFile(groupsFile, JSON.stringify(groups, null, 2), "utf8"); }
let pinsFile;
let editorPath;
let securityScansFile;
let securityScanHistory = [];

async function savePins() {
  await fs.writeFile(pinsFile, JSON.stringify(pins, null, 2), 'utf8');
}

async function saveSecurityScan(record) {
  securityScanHistory = [record, ...securityScanHistory].slice(0, 30);
  await fs.writeFile(securityScansFile, JSON.stringify(securityScanHistory, null, 2), 'utf8');
  return securityScanHistory;
}

const { registerTerminal, stopTerminal } = require('./terminal-session');

async function start() {
  await fs.mkdir(app.getPath('userData'), { recursive: true });
  pinsFile = path.join(app.getPath('userData'), 'workspace-pins.json');
  groupsFile = path.join(app.getPath('userData'), 'workspace-groups.json');
  try {
    groups = JSON.parse(await fs.readFile(groupsFile, 'utf8'));
    if (!Array.isArray(groups)) groups = [];
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read workspace groups:', error);
    groups = [];
  }
  securityScansFile = path.join(app.getPath('userData'), 'security-scans.json');
  try {
    pins = JSON.parse(await fs.readFile(pinsFile, 'utf8'));
    if (!Array.isArray(pins)) pins = [];
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read workspace pins:', error);
    pins = [];
  }
  try {
    securityScanHistory = JSON.parse(await fs.readFile(securityScansFile, 'utf8'));
    if (!Array.isArray(securityScanHistory)) {
      console.error('Could not read recent security scans: expected a list.');
      securityScanHistory = [];
    }
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not read recent security scans:', error);
    securityScanHistory = [];
  }

  const settingsPages = new Set(['about', 'themes', 'display', 'sound', 'bluetooth', 'personalization',
    'appsfeatures', 'yourinfo', 'dateandtime', 'gaming-gamebar', 'easeofaccess']);
  for (const [, , page] of require('./settings-extra.json')) settingsPages.add(page);
  ipcMain.handle('settings:open', async (_event, page) => {
    if (process.platform !== 'win32') throw new Error('Windows Settings is available on Windows.');
    if (!settingsPages.has(page)) throw new Error('Unknown settings page.');
    await shell.openExternal('ms-settings:' + page);
  });
  const media = require('./media-library');
  const virtualOS = require('./virtual-os');
  ipcMain.handle('vm:selected', () => virtualOS.selected());
  ipcMain.handle('vm:choose', () => virtualOS.choose(mainWindow));
  ipcMain.handle('vm:launch', () => virtualOS.launch());
  ipcMain.handle('vm:search', () => { virtualOS.search(mainWindow).catch(() => {}); });
  ipcMain.handle('vm:stop-search', () => virtualOS.stopSearch());
  ipcMain.handle('vm:select', (_event, file) => virtualOS.selectFound(file));
  ipcMain.handle('currency:rate', (_event, base, quote) => require('./currency-rates').rate(base, quote));
  ipcMain.handle('browser:bounds', (_event, rect) => browser.bounds(mainWindow, rect));
  ipcMain.handle('browser:menu', (_event, rect) => browser.menu(mainWindow, rect));
  ipcMain.handle('browser:menu-choice', (_event, choice) => {
    browser.menu(mainWindow, null);
    if (choice === 'normal') browser.navigate(mainWindow, 'new');
    if (choice === 'private') browser.navigate(mainWindow, 'private');
    if (choice === 'tor') browser.navigate(mainWindow, 'tor');
  });
  ipcMain.handle('browser:navigate', (_event, action, url) => browser.navigate(mainWindow, action, url));
  const apps = require('./app-library');
  ipcMain.handle('apps:list', () => apps.list());
  ipcMain.handle('apps:launch', (_event, id) => apps.launch(id));
  ipcMain.handle('apps:icon', (_event, id) => apps.icon(id));
  ipcMain.handle('apps:add', () => apps.add(mainWindow));
  ipcMain.handle('store:steam', (_event, query) => require('./store-catalog').steam(query));
  ipcMain.handle('apps:store', (_event, id) => {
    const stores = {
      steam: 'https://store.steampowered.com/about/',
      epic: 'https://www.unrealengine.com/download',
      ubisoft: 'https://www.ubisoft.com/en-us/ubisoft-connect'
    };
    if (!Object.hasOwn(stores, id)) throw new Error('Unknown store.');
    return shell.openExternal(stores[id]);
  });
  const dock = require('./app-dock');
  ipcMain.handle('apps:dock-list', () => dock.list());
  ipcMain.handle('apps:dock-action', (_event, id, command) => dock.action(id, command));
  ipcMain.handle('media:list', () => media.list());
  ipcMain.handle('media:thumbnail', (_event, id) => media.thumbnail(id));
  ipcMain.handle('media:action', (_event, kind, id) => media.action(kind, id, mainWindow));
  const files = require('./file-browser');
  ipcMain.handle('files:search', (_event, query) => files.searchFiles(query, pins));
  ipcMain.handle('files:roots', () => files.roots(pins));
  ipcMain.handle('files:children', (_event, id) => files.children(id));
  ipcMain.handle('files:action', (_event, kind, id, name) => files.action(kind, id, name, pins, mainWindow));
  registerTerminal(() => mainWindow);
  ipcMain.handle('performance:sample', () => require('./performance-stats').sample());
  ipcMain.handle('security:open-windows-security', () => shell.openExternal('ms-settings:windowsdefender'));
  ipcMain.handle('security:history', () => securityScanHistory);
  ipcMain.handle('security:open-virus-total', (_event, hash) => {
    if (typeof hash !== 'string' || !/^[a-f0-9]{64}$/i.test(hash)) {
      throw new Error('Invalid SHA256 hash.');
    }
    return shell.openExternal(`https://www.virustotal.com/gui/file/${hash}`);
  });
  ipcMain.handle('security:scan', async (_event, kind) => {
    if (kind !== 'full' && kind !== 'target') throw new Error('Invalid security scan type.');

    let targetPath;
    let targetKind;
    if (kind === 'target') {
      mainWindow.focus();
      const choice = await dialog.showMessageBox(mainWindow, {
        type: 'question',
        buttons: ['Choose a file', 'Choose a folder', 'Cancel'],
        defaultId: 0,
        cancelId: 2,
        title: 'Choose scan target',
        message: 'Select a file or folder to scan.'
      });
      if (choice.response === 2) return { cancelled: true, history: securityScanHistory };

      targetKind = choice.response === 0 ? 'file' : 'folder';
      const selection = await dialog.showOpenDialog(mainWindow, {
        properties: [targetKind === 'file' ? 'openFile' : 'openDirectory']
      });
      if (selection.canceled || !selection.filePaths[0]) {
        return { cancelled: true, history: securityScanHistory };
      }
      targetPath = selection.filePaths[0];
    }

    const scanType = kind === 'full'
      ? 'Full computer scan'
      : targetKind === 'file' ? 'File scan' : 'Folder scan';
    const record = {
      name: kind === 'full' ? 'This PC' : path.basename(targetPath) || targetPath,
      type: scanType,
      date: new Date().toISOString(),
      defenderResult: 'Scanning',
      files: []
    };
    mainWindow.webContents.send('security:scan-progress', { kind });

    try {
      if (kind === 'target') {
        let stats;
        try {
          stats = await fs.stat(targetPath);
        } catch (error) {
          if (error.code === 'ENOENT') {
            throw new securityScanner.SecurityScanError('FILE_NOT_FOUND', 'The selected file or folder was not found.');
          }
          throw error;
        }
        if (targetKind === 'file' && !stats.isFile()) {
          throw new securityScanner.SecurityScanError('INVALID_TARGET', 'The selected item is not a file.');
        }
        if (targetKind === 'folder' && !stats.isDirectory()) {
          throw new securityScanner.SecurityScanError('INVALID_TARGET', 'The selected item is not a folder.');
        }

        if (targetKind === 'file') {
          record.files = [{
            name: path.basename(targetPath),
            sha256: await securityScanner.hashFile(targetPath)
          }];
        } else {
          record.files = await securityScanner.hashFolder(targetPath);
        }
        await securityScanner.runDefenderScan('CustomScan', targetPath);
      } else {
        await securityScanner.runDefenderScan('FullScan');
      }
      record.defenderResult = 'Completed';
    } catch (error) {
      if (!(error instanceof securityScanner.SecurityScanError)) throw error;
      record.defenderResult = error.code === 'SCAN_CANCELLED'
        ? 'Cancelled'
        : `Failed: ${error.message}`;
      const history = await saveSecurityScan(record);
      return {
        cancelled: error.code === 'SCAN_CANCELLED',
        error: { code: error.code, message: error.message },
        history
      };
    }

    return { history: await saveSecurityScan(record) };
  });
  ipcMain.handle('groups:action', async (_event, action, id, value) => {
    const group = groups.find(entry => entry.id === id);
    if (action === 'list') return groups;
    if (action === 'create') {
      const name = typeof value === 'string' ? value.trim().slice(0, 100) : '';
      if (!name) throw new Error('Enter a group name.');
      groups.push({ id: randomUUID(), name, items: [] });
    } else {
      if (!group) throw new Error('Group not found.');
      if (action === 'remove-group') groups = groups.filter(entry => entry.id !== id);
      else if (action === 'rename-group') {
        const name = typeof value === 'string' ? value.trim().slice(0, 100) : '';
        if (!name) throw new Error('Enter a group name.');
        group.name = name;
      } else if (action === 'choose') {
        if (value !== 'file' && value !== 'folder') throw new Error('Invalid item type.');
        const result = await dialog.showOpenDialog(mainWindow, {
          properties: value === 'folder' ? ['openDirectory'] : ['openFile', 'multiSelections']
        });
        if (result.canceled) return groups;
        for (const location of result.filePaths) {
          if (group.items.some(item => item.path === location)) continue;
          const stats = await fs.stat(location);
          group.items.push({ id: randomUUID(), path: location, name: path.basename(location) || location,
            kind: stats.isDirectory() ? 'folder' : 'file', size: stats.isFile() ? stats.size : null });
        }
      } else {
        const item = group.items.find(entry => entry.id === (action === 'rename-item' ? value?.id : value));
        if (!item) throw new Error('Item not found.');
        if (action === 'open') {
          const error = await shell.openPath(item.path);
          if (error) throw new Error(error);
          return groups;
        }
        if (action === 'rename-item') {
          const name = typeof value.name === 'string' ? value.name.trim().slice(0, 100) : '';
          if (!name) throw new Error('Enter a name.');
          item.name = name;
        }
        else if (action === 'remove') group.items = group.items.filter(entry => entry.id !== value);
        else throw new Error('Unknown group action.');
      }
    }
    await saveGroups();
    return groups;
  });
  ipcMain.handle('pins:list', () => pins);
  ipcMain.handle('pins:choose', async (_event, kind) => {
    if (kind !== 'file' && kind !== 'folder') return pins;
    const result = await dialog.showOpenDialog(mainWindow, {
      properties: kind === 'folder' ? ['openDirectory'] : ['openFile', 'multiSelections']
    });
    if (result.canceled) return pins;
    for (const location of result.filePaths) {
      if (pins.some(pin => pin.path === location)) continue;
      const stats = await fs.stat(location);
      pins.push({
        id: randomUUID(), path: location, name: path.basename(location) || location,
        kind: stats.isDirectory() ? 'folder' : 'file', size: stats.isFile() ? stats.size : null
      });
    }
    await savePins();
    return pins;
  });
  ipcMain.handle('pins:remove', async (_event, id) => {
    pins = pins.filter(pin => pin.id !== id);
    await savePins();
    return pins;
  });
  ipcMain.handle('pins:rename', async (_event, id, name) => {
    const pin = pins.find(item => item.id === id);
    if (pin && typeof name === 'string' && name.trim()) {
      pin.name = name.trim();
      await savePins();
    }
    return pins;
  });
  ipcMain.handle('pins:open', async (_event, id) => {
    const pin = pins.find(item => item.id === id);
    if (!pin) throw new Error('Pin not found.');
    const error = await shell.openPath(pin.path);
    if (error) throw new Error(error);
  });
  ipcMain.handle('editor:save', async (_event, data) => {
    if (!editorPath || data.saveAs) {
      const result = await dialog.showSaveDialog(mainWindow, {
        defaultPath: data.name || 'untitled.txt'
      });
      if (result.canceled || !result.filePath) return null;
      await fs.writeFile(result.filePath, String(data.text ?? ''), 'utf8');
      editorPath = result.filePath;
    } else {
      await fs.writeFile(editorPath, String(data.text ?? ''), 'utf8');
    }
    return path.basename(editorPath);
  });

  ipcMain.handle('window:hide-panel', () => animatePanel(false));
  ipcMain.handle('app:quit', () => app.quit());
  ipcMain.handle('window:toggle-fullscreen', () => setSideosFullscreen(!fullscreenBounds));

  ipcMain.handle('window:set-expanded', (_event, value) => {
    expanded = value === true;
    if (!mainWindow || mainWindow.isDestroyed()) return;
    clearInterval(slideTimer);
    slideHome = panelBounds();
    if (fullscreenBounds) { fullscreenBounds = slideHome; return; }
    mainWindow.setBounds(slideHome);
  });

  const { Menu, screen } = require('electron');
  Menu.setApplicationMenu(null);
  const area = screen.getPrimaryDisplay().workArea;

  const width = Math.min(240, area.width);
  const height = area.height;

  mainWindow = new BrowserWindow({
    show: false, frame: false, transparent: true, resizable: false, maximizable: false,
    backgroundColor: "#00000000",
    width, height,
    x: area.x,
    y: area.y,
    title: 'SideOS',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('before-input-event', (_event, input) => {
    if (input.type === 'keyDown' && input.key === 'Escape' && !input.isAutoRepeat) {
      if (fullscreenBounds) setSideosFullscreen(false);
      else if (expanded) mainWindow.webContents.send('window:collapse');
      else animatePanel(false);
    }
  });
  mainWindow.on('close', event => {
    if (!quitting) { event.preventDefault(); animatePanel(false); }
  });
  await mainWindow.loadFile('index.html');
  createTray();
}

app.whenReady().then(start);
app.on('window-all-closed', () => { if (quitting) app.quit(); });










app.on('before-quit', () => {
  quitting = true;
  clearInterval(slideTimer);
  if (dimWindow && !dimWindow.isDestroyed()) dimWindow.destroy();
  require('electron').globalShortcut.unregisterAll();
  if (tray) { tray.destroy(); tray = null; }
  stopTerminal();
  browser.shutdown();
});








