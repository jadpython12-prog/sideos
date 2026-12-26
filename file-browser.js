const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { shell, dialog } = require('electron');
const { randomUUID } = require('node:crypto');
const { copyFile, pasteFiles } = require('./copy-file');

const entries = new Map();
const ids = new Map();
const recent = [];

async function entry(location) {
  let stat;
  try { stat = await fs.lstat(location); } catch { return null; }
  let id = ids.get(location);
  if (!id) { id = randomUUID(); ids.set(location, id); }
  const item = {
    id, name: path.basename(location) || location, path: location,
    folder: stat.isDirectory(), size: stat.isFile() ? stat.size : null,
    date: stat.mtimeMs, type: stat.isDirectory() ? 'Folder' : path.extname(location).slice(1).toUpperCase() || 'File',
    link: stat.isSymbolicLink()
  };
  entries.set(id, item);
  return item;
}

async function roots(pins) {
  const home = os.homedir();
  const result = [];
  if (process.platform === 'win32') {
    result.push({ name: (path.parse(home).root || 'C:'), locked: true,
      children: [{ name: 'Windows', locked: true }, { name: 'Program Files', locked: true },
        { name: 'Program Files (x86)', locked: true }, await entry(home)].filter(Boolean) });
    for (let code = 68; code <= 90; code++) {
      const drive = String.fromCharCode(code) + ':\\';
      const item = await entry(drive);
      if (item?.folder) result.push(item);
    }
  } else result.push(await entry(home));
  const downloads = await entry(path.join(home, 'Downloads'));
  const pinned = [];
  for (const pin of pins) {
    const relative = pin.path ? path.relative(home, pin.path) : '..';
    const inHome = relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
    const otherDrive = pin.path && process.platform === 'win32' && /^[D-Z]:/i.test(pin.path);
    if (pin.path && (inHome || otherDrive)) { const item = await entry(pin.path); if (item) pinned.push(item); }
  }
  const biggest = [...entries.values()].filter(item => !item.folder && !item.link && item.size != null)
    .sort((a, b) => b.size - a.size).slice(0, 20);
  return { roots: result.filter(Boolean), downloads, pinned, biggest, recent: recent.map(id => entries.get(id)).filter(Boolean) };
}

function get(id) {
  const item = entries.get(id);
  if (!item || item.link) throw new Error('Item is unavailable.');
  return item;
}

async function children(id) {
  const item = get(id);
  if (!item.folder) return [];
  const names = await fs.readdir(item.path);
  const items = [];
  for (const name of names) {
    const child = await entry(path.join(item.path, name));
    if (child) items.push(child);
  }
  return items;
}

function validName(name) {
  if (typeof name !== 'string' || !name.trim() || name === '.' || name === '..' || /[\\/:*?"<>|\x00-\x1f]/.test(name)) {
    throw new Error('Enter a valid name.');
  }
  return name.trim();
}

async function action(kind, id, name, pins, window) {
  const item = get(id);
  if (kind === 'open') {
    const error = await shell.openPath(item.path);
    if (error) throw new Error(error);
    recent.unshift(id);
    if (recent.length > 30) recent.pop();
  } else if (kind === 'copy') {
    await copyFile(item.path);
  } else if (kind === 'paste') {
    if (!item.folder) throw new Error('Select a folder to paste into.');
    return await pasteFiles(item.path);
  } else if (kind === 'delete') {
    const answer = await dialog.showMessageBox(window, {
      type: 'warning', buttons: ['Cancel', 'Move to Recycle Bin'], defaultId: 0, cancelId: 0,
      message: 'Move "' + item.name + '" to the Recycle Bin?'
    });
    if (answer.response !== 1) return false;
    await shell.trashItem(item.path);
    entries.delete(id); ids.delete(item.path);
  } else if (kind === 'rename') {
    const target = path.join(path.dirname(item.path), validName(name));
    try { await fs.lstat(target); throw new Error('A file with that name already exists.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    await fs.rename(item.path, target);
    entries.delete(id); ids.delete(item.path);
    await entry(target);
  } else if (['folder', 'txt', 'md'].includes(kind)) {
    const directory = item.folder ? item.path : path.dirname(item.path);
    let filename = validName(name);
    if (kind !== 'folder' && !filename.toLowerCase().endsWith('.' + kind)) filename += '.' + kind;
    const target = path.join(directory, filename);
    if (kind === 'folder') await fs.mkdir(target);
    else await fs.writeFile(target, '', { flag: 'wx' });
    await entry(target);
  } else throw new Error('Unknown action.');
  return true;
}

module.exports = { roots, children, action };


let searchGeneration = 0;
async function searchFiles(query, pins) {
  const generation = ++searchGeneration;
  const needle = String(query || '').trim().toLowerCase();
  if (!needle) return [];
  const locations = await roots(pins);
  const stack = locations.roots.flatMap(root => root.children || [root])
    .filter(item => item && !item.locked && !item.link && item.path && item.folder)
    .map(item => item.path);
  const matches = [];
  while (stack.length && matches.length < 500 && generation === searchGeneration) {
    const directory = stack.pop();
    let names;
    try { names = await fs.readdir(directory, { withFileTypes: true }); } catch { continue; }
    for (const dirent of names) {
      if (generation !== searchGeneration) return [];
      if (dirent.isSymbolicLink()) continue;
      const location = path.join(directory, dirent.name);
      if (dirent.isDirectory()) stack.push(location);
      if (dirent.name.toLowerCase().includes(needle)) {
        const item = await entry(location);
        if (item) matches.push(item);
        if (matches.length >= 500) break;
      }
    }
  }
  return matches;
}

module.exports.searchFiles = searchFiles;
