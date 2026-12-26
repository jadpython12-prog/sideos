const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { pathToFileURL } = require('node:url');
const { app, nativeImage, shell, dialog } = require('electron');
const { randomUUID } = require('node:crypto');
const { copyFile } = require('./copy-file');

const items = new Map();
const mediaIds = new Map();
const images = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.avif', '.svg']);
const videos = new Set(['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v']);

async function list() {
  const home = os.homedir();
  const bases = [app.getPath('pictures'), app.getPath('videos'), path.join(home, 'Screenshots'), app.getPath('downloads'), app.getPath('desktop')];
  const result = [];
  const seen = new Set();
  const stack = [...bases];
  while (stack.length) {
    const dir = stack.pop();
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      const location = path.join(dir, entry.name);
      if (seen.has(location) || entry.isSymbolicLink()) continue;
      seen.add(location);
      if (entry.isDirectory()) { stack.push(location); continue; }
      const ext = path.extname(entry.name).toLowerCase();
      const kind = images.has(ext) ? 'image' : videos.has(ext) ? 'video' : null;
      if (!kind || !entry.isFile()) continue;
      try {
        const stat = await fs.stat(location);
        const id = mediaIds.get(location) || randomUUID();
        mediaIds.set(location, id);
        items.set(id, location);
        result.push({ id, name: entry.name, kind, size: stat.size, date: stat.mtimeMs, url: pathToFileURL(location).href });
      } catch {}
    }
  }
  return result.sort((a, b) => b.date - a.date);
}

async function thumbnail(id) {
  const location = items.get(id);
  if (!location) return null;
  try {
    const image = await nativeImage.createThumbnailFromPath(location, { width: 360, height: 240 });
    return image.isEmpty() ? null : image.toDataURL();
  } catch { return null; }
}

async function action(kind, id, window) {
  const location = items.get(id);
  if (!location) throw new Error('Media item unavailable.');
  if (kind === 'open') {
    const error = await shell.openPath(location);
    if (error) throw new Error(error);
  } else if (kind === 'copy') await copyFile(location);
  else if (kind === 'location') shell.showItemInFolder(location);
  else if (kind === 'delete') {
    const answer = await dialog.showMessageBox(window, {
      type: 'warning', message: 'Move "' + path.basename(location) + '" to the Recycle Bin?',
      buttons: ['Cancel', 'Move to Recycle Bin'], defaultId: 0, cancelId: 0
    });
    if (answer.response !== 1) return false;
    await shell.trashItem(location);
    items.delete(id);
    return true;
  } else throw new Error('Unknown action.');
  return false;
}

module.exports = { list, thumbnail, action };


