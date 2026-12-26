const { app, shell, nativeImage, dialog } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { extractIcon } = require('./pe-icon');
const { category } = require('./app-categories');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const runFile = promisify(execFile);
const packagedApps = new Map();
const entries = new Map();
const appIds = new Map();
const customFile = () => path.join(app.getPath('userData'), 'custom-apps.json');
async function customApps() {
  try {
    const saved = JSON.parse(await fs.readFile(customFile(), 'utf8'));
    return Array.isArray(saved) ? saved.filter(p => typeof p === 'string') : [];
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}
async function add(window) {
  const choice = await dialog.showOpenDialog(window, {
    title: 'Add apps', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Applications', extensions: ['exe', 'lnk', 'url'] }]
  });
  if (choice.canceled) return false;
  const saved = await customApps();
  for (const file of choice.filePaths) {
    if (!saved.some(p => p.toLowerCase() === file.toLowerCase())) saved.push(file);
  }
  await fs.writeFile(customFile(), JSON.stringify(saved, null, 2));
  return true;
}

async function list() {
  entries.clear();
  if (process.platform !== 'win32') return [];
  const locations = [
    process.env.APPDATA && path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    process.env.ProgramData && path.join(process.env.ProgramData, 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    app.getPath('desktop')
  ].filter(Boolean);
  const seen = new Set();
  const seenPaths = new Set();
  async function include(location) {
    try {
      const key = location.toLowerCase();
      if (seenPaths.has(key)) return;
      const stat = await fs.stat(location);
      if (!stat.isFile() || !/\.(exe|lnk|url)$/i.test(location)) return;
      const name = path.parse(location).name;
      if (seen.has(name.toLowerCase())) return;
      let target = /\.exe$/i.test(location) ? location : '';
      let steamShortcut = false;
      let targetStat = stat;
      if (/\.lnk$/i.test(location)) {
        try {
          const link = shell.readShortcutLink(location);
          target = link.target || '';
          if (link.target) targetStat = await fs.stat(link.target).catch(() => stat);
        } catch {}
      } else if (/\.url$/i.test(location)) {
        const contents = await fs.readFile(location, 'utf8').catch(() => '');
        steamShortcut = /steam:\/\//i.test(contents);
      }
      seenPaths.add(key);
      seen.add(name.toLowerCase());
      const id = appIds.get(key) || randomUUID();
      appIds.set(key, id);
      entries.set(id, location);
      result.push({ id, name, category: category(name, target, steamShortcut), size: targetStat.size, date: stat.birthtimeMs || stat.mtimeMs });
    } catch {}
  }
  async function visit(directory) {
    let children;
    try { children = await fs.readdir(directory, { withFileTypes: true }); } catch { return; }
    for (const child of children) {
      const location = path.join(directory, child.name);
      if (child.isDirectory()) { await visit(location); continue; }
      if (!child.isFile() || !/\.(lnk|url|exe)$/i.test(child.name)) continue;
      await include(location);
    }
  }
  const result = [];
  for (const location of await customApps()) await include(location);
  for (const location of locations) await visit(location);
  // Start also lists packaged applications that have no .lnk shortcut.
  try {
    const { stdout } = await runFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; Get-StartApps | ConvertTo-Json -Compress'],
      { windowsHide: true, timeout: 20000, maxBuffer: 8 * 1024 * 1024 });
    const data = JSON.parse(stdout.replace(/^\uFEFF/, ''));
    for (const app of Array.isArray(data) ? data : [data]) {
      if (!app?.Name || !app.AppID || seen.has(app.Name.toLowerCase())) continue;
      const key = 'start:' + app.AppID;
      const id = appIds.get(key) || randomUUID();
      appIds.set(key, id);
      packagedApps.set(id, app.AppID);
      seen.add(app.Name.toLowerCase());
      result.push({ id, name: app.Name, category: category(app.Name), size: 0, date: 0 });
    }
  } catch (error) { console.warn('Could not read Windows Start apps:', error.message); }
  return result;
}

async function launch(id) {
  const appId = packagedApps.get(id);
  if (appId) {
    await runFile('explorer.exe', ['shell:AppsFolder\\' + appId], { windowsHide: true });
    return;
  }
  const location = entries.get(id);
  if (!location) throw new Error('App unavailable. Refresh the list.');
  return require('./app-dock').launch(location);
}

async function icon(id) {
  if (packagedApps.has(id)) return null;
  const location = entries.get(id);
  if (!location) return null;
  async function extract(file, index = 0) {
    if (!file) return null;
    try {
      file = file.replace(/%([^%]+)%/g, (match, key) => process.env[key] || match);
      if (!/\.(exe|dll|ico)$/i.test(file)) return null;
      const data = await fs.readFile(file);
      const icon = /\.ico$/i.test(file) ? { mime: 'image/x-icon', data } : index === 0 ? extractIcon(data) : null;
      return icon ? 'data:' + icon.mime + ';base64,' + icon.data.toString('base64') : null;
    } catch { return null; }
  }
  try {
    let image;
    if (/\.lnk$/i.test(location)) {
      try {
        const link = shell.readShortcutLink(location);
        const resource = await extract(link.icon, link.iconIndex || 0);
        if (resource) return resource;
        const target = await extract(link.target);
        if (target) return target;
        if (link.icon && /\.(ico|png)$/i.test(link.icon)) image = nativeImage.createFromPath(link.icon);
        if ((!image || image.isEmpty()) && link.target) image = await app.getFileIcon(link.target, { size: 'large' });
      } catch {}
    } else if (/\.url$/i.test(location)) {
      const contents = await fs.readFile(location, 'utf8');
      const file = contents.match(/^IconFile=(.+)$/im)?.[1]?.trim();
      const index = Number(contents.match(/^IconIndex=(-?\d+)/im)?.[1] || 0);
      const resource = await extract(file && file.replace(/%([^%]+)%/g, (match, key) => process.env[key] || match), index);
      if (resource) return resource;
    } else if (/\.exe$/i.test(location)) {
      const resource = await extract(location);
      if (resource) return resource;
    }
    if (/visual studio code/i.test(path.basename(location))) {
      for (const base of [process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Programs'), process.env.ProgramFiles].filter(Boolean)) {
        const code = await extract(path.join(base, 'Microsoft VS Code', 'Code.exe'));
        if (code) return code;
      }
    }
    if (/paint\.net/i.test(path.basename(location)) && process.env.ProgramFiles) {
      const paint = await extract(path.join(process.env.ProgramFiles, 'Paint.NET', 'paintdotnet.exe'));
      if (paint) return paint;
    }
    if (!image || image.isEmpty()) image = await app.getFileIcon(location, { size: 'large' });
    return image.isEmpty() ? null : image.toDataURL();
  } catch { return null; }
}

module.exports = { list, launch, icon, add };
