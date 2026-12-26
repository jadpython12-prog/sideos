const { WebContentsView } = require('electron');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { spawn } = require('node:child_process');
const tabs = new Map();
const privateTabs = new Set();
const torTabs = new Set();
const privatePartition = 'sideos-private';
const torPartition = 'sideos-tor';
let torProcess = null;
let torDataDirectory = null;
let torState = 'idle';
let torPercent = 0;
let torError = '';
let torStartPromise = null;
let torSessionReady = null;
const torQueuedLoads = new Map();
let active = null;
let surface = null;
let owner = null;
let menuView = null;
let menuOpen = false;
function menu(window, rect) {
  if (!rect) {
    menuOpen = false;
    menuView?.setVisible(false);
    if (!window.isDestroyed()) window.webContents.send('browser:menu-closed');
    return;
  }
  if (!menuView) {
    menuView = new WebContentsView({ webPreferences: {
      preload: path.join(__dirname, 'browser-menu-preload.js'),
      sandbox: true, contextIsolation: true, nodeIntegration: false
    } });
    menuView.webContents.on('blur', () => { if (menuOpen && !window.isDestroyed()) menu(window, null); });
    menuView.webContents.loadFile(path.join(__dirname, 'browser-menu.html'));
  } else window.contentView.removeChildView(menuView);
  window.contentView.addChildView(menuView);
  const { width, height } = window.getContentBounds();
  const w = Math.min(190, width), h = Math.min(126, height);
  menuView.setBounds({ x: Math.max(0, Math.min(Math.round(rect.right) - w, width - w)),
    y: Math.max(0, Math.min(Math.round(rect.bottom), height - h)), width: w, height: h });
  menuView.setVisible(true);
  menuOpen = true;
  menuView.webContents.focus();
}
function report() {
  if (!owner || owner.isDestroyed()) return;
  const contents = tabs.get(active)?.webContents;
  owner.webContents.send('browser:state', {
    tabs: [...tabs].map(([id, view]) => ({
      id,
      title: view.webContents.getTitle() || 'New tab',
      private: privateTabs.has(id),
      tor: torTabs.has(id)
    })),
    active, private: privateTabs.has(active), tor: torTabs.has(active),
    torState, torPercent, torError, url: contents?.getURL() || '',
    back: contents?.navigationHistory.canGoBack() || false,
    forward: contents?.navigationHistory.canGoForward() || false
  });
}
function layout() {
  for (const [id, view] of tabs) {
    const visible = id === active && !!surface;
    if (visible) view.setBounds(surface);
    view.setVisible(visible);
  }
}
function findTorExecutable() {
  const candidates = [
    path.join(__dirname, 'Tor', 'tor.exe'),
    path.join(__dirname, 'tor', 'tor.exe'),
    path.join(__dirname, 'tor.exe')
  ];
  return candidates.find(candidate => fs.existsSync(candidate)) || null;
}
function stopTor() {
  if (torProcess && !torProcess.killed) {
    torProcess.kill();
  }
  torProcess = null;
  torStartPromise = null;
  torState = 'idle';
  torPercent = 0;
  torError = '';
  if (torDataDirectory) {
    try { fs.rmSync(torDataDirectory, { recursive: true, force: true }); } catch (_) {}
    torDataDirectory = null;
  }
  report();
}
function startTor() {
  if (torStartPromise) return torStartPromise;
  torState = 'connecting';
  torPercent = 0;
  torError = '';
  report();
  torStartPromise = new Promise((resolve, reject) => {
    const torExecutable = findTorExecutable();
    if (!torExecutable) {
      torState = 'error';
      torError = 'Tor Expert Bundle not found. Place tor.exe in ' + path.join(__dirname, 'Tor') + '.';
      report();
      reject(new Error(torError));
      return;
    }
    torDataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'sideos-tor-'));
    torProcess = spawn(torExecutable, [
      '--SocksPort', '127.0.0.1:9050',
      '--DataDirectory', torDataDirectory,
      '--RunAsDaemon', '0',
      '--Log', 'notice stdout'
    ], { cwd: path.dirname(torExecutable), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let settled = false;
    const parseOutput = data => {
      const text = data.toString();
      const match = text.match(/Bootstrapped\s+(\d{1,3})%/i);
      if (match) {
        torPercent = Math.min(100, Number(match[1]));
        if (torPercent < 100) torState = 'connecting';
        if (torPercent === 100) {
          torState = 'ready';
          if (!settled) {
            settled = true;
            resolve();
          }
          for (const [tabId, url] of torQueuedLoads) {
            const view = tabs.get(tabId);
            if (view && !view.webContents.isDestroyed()) view.webContents.loadURL(url).catch(() => {});
          }
          torQueuedLoads.clear();
        }
        report();
      }
    };
    torProcess.stdout.on('data', parseOutput);
    torProcess.stderr.on('data', parseOutput);
    torProcess.on('error', error => {
      torState = 'error';
      torError = 'Could not start Tor: ' + error.message;
      if (!settled) {
        settled = true;
        reject(new Error(torError));
      }
      report();
    });
    torProcess.on('exit', (code, signal) => {
      if (torState !== 'idle') {
        torState = 'error';
        torError = 'Tor stopped unexpectedly' + (signal ? ' (' + signal + ')' : ` (exit ${code})`) + '.';
        if (!settled) {
          settled = true;
          reject(new Error(torError));
        }
        report();
      }
    });
  }).catch(error => {
    torStartPromise = null;
    throw error;
  });
}
async function configureTorSession() {
  if (torSessionReady) return torSessionReady;
  const { session } = require('electron');
  const torSession = session.fromPartition(torPartition);
  torSessionReady = torSession.setProxy({
    mode: 'fixed_servers',
    proxyRules: 'socks5://127.0.0.1:9050',
    proxyBypassRules: '<-loopback>'
  }).then(() => torSession).catch(error => {
    torSessionReady = null;
    throw error;
  });
  return torSessionReady;
}
function create(window, privateMode = false, torMode = false) {
  if (!owner) {
    owner = window;
    window.once('closed', () => {
      for (const view of tabs.values()) if (!view.webContents.isDestroyed()) view.webContents.close();
      if (menuView && !menuView.webContents.isDestroyed()) menuView.webContents.close();
      menuView = null;
      tabs.clear(); active = null; surface = null; owner = null;
    });
  }
  const id = randomUUID();
  const webPreferences = { sandbox: true, contextIsolation: true, nodeIntegration: false };
  if (privateMode) webPreferences.partition = privatePartition;
  if (torMode) {
    webPreferences.partition = torPartition;
    webPreferences.disableDialogs = true;
  }
  const view = new WebContentsView({ webPreferences });
  tabs.set(id, view);
  view.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => {
    callback(false);
  });
  if (privateMode) privateTabs.add(id);
  if (torMode) torTabs.add(id);
  window.contentView.addChildView(view);
  active = id;
  const contents = view.webContents;
  if (torMode) {
    contents.setWebRTCIPHandlingPolicy('disable_non_proxied_udp');
    configureTorSession()
      .then(() => startTor())
      .catch(error => {
        torState = 'error';
        torError = error.message || 'Could not start Tor.';
        report();
      });
  }
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      const next = create(window, privateMode, torMode);
      if (torMode) {
        const nextEntry = [...tabs].find(([, tabView]) => tabView === next);
        if (nextEntry) {
          if (torState === 'ready') next.webContents.loadURL(url).catch(() => {});
          else if (torState === 'connecting') torQueuedLoads.set(nextEntry[0], url);
        }
      } else {
        next.webContents.loadURL(url).catch(() => {});
      }
    }
    return { action: 'deny' };
  });
  for (const event of ['did-navigate', 'did-navigate-in-page', 'did-finish-load', 'page-title-updated']) {
    contents.on(event, report);
  }
  layout();
  if (!torMode) {
    contents.loadURL('https://duckduckgo.com').catch(() => {});
  }
  report();
  return view;
}
function bounds(window, rect) {
  if (!rect) { surface = null; if (menuView) menu(window, null); layout(); return; }
  const { width, height } = window.getContentBounds();
  const x = Math.max(0, Math.round(rect.x)), y = Math.max(0, Math.round(rect.y));
  surface = { x, y, width: Math.max(0, Math.min(Math.round(rect.width), width - x)),
    height: Math.max(0, Math.min(Math.round(rect.height), height - y)) };
  if (!tabs.size) create(window);
  layout();
  report();
}
function navigate(window, action, url) {
  if (action === 'new') { create(window); return; }
  if (action === 'private') { create(window, true); return; }
  if (action === 'tor') { create(window, false, true); return; }
  if (action === 'tor-test') { url = 'https://check.torproject.org/'; action = 'go'; }
  if (action === 'switch' && tabs.has(url)) { active = url; layout(); report(); return; }
  if (action === 'close' && tabs.has(url)) {
    const view = tabs.get(url);
    const wasPrivate = privateTabs.delete(url);
    const wasTor = torTabs.delete(url);
    tabs.delete(url);
    torQueuedLoads.delete(url);
    window.contentView.removeChildView(view);
    view.webContents.close();
    if (wasPrivate && privateTabs.size === 0) {
      const session = require('electron').session.fromPartition(privatePartition);
      session.clearStorageData().catch(() => {});
      session.clearCache().catch(() => {});
    }
    if (wasTor && torTabs.size === 0) {
      stopTor();
      const session = require('electron').session.fromPartition(torPartition);
      session.clearStorageData().catch(() => {});
      session.clearCache().catch(() => {});
    }
    if (active === url) active = tabs.keys().next().value || null;
    if (!active && surface) create(window);
    layout(); report(); return;
  }
  if (!tabs.size) create(window);
  const contents = tabs.get(active).webContents;
  if (action === 'back' && contents.navigationHistory.canGoBack()) contents.navigationHistory.goBack();
  if (action === 'forward' && contents.navigationHistory.canGoForward()) contents.navigationHistory.goForward();
  if (action === 'reload') {
    if (torTabs.has(active) && torState !== 'ready') {
      throw new Error(torError || 'Tor is not connected. Pages cannot be loaded.');
    }
    contents.reload();
  }
  if (action === 'go') {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error('Enter a web address.');
    if (torTabs.has(active)) {
      if (torState !== 'ready') {
        if (torState === 'connecting') {
          torQueuedLoads.set(active, parsed.href);
          return;
        }
        throw new Error(torError || 'Tor is not connected. Pages cannot be loaded.');
      }
    }
    return contents.loadURL(parsed.href);
  }
}
function shutdown() {
  stopTor();
  torSessionReady = null;
  const session = require('electron').session;
  session.fromPartition(torPartition).clearStorageData().catch(() => {});
  session.fromPartition(privatePartition).clearStorageData().catch(() => {});
  torTabs.clear();
  torQueuedLoads.clear();
}
module.exports = { bounds, navigate, menu, shutdown };
