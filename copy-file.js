const { clipboard, ClipboardItem } = require('electron');
const { pathToFileURL, fileURLToPath } = require('node:url');
const fs = require('node:fs/promises');
const path = require('node:path');

async function copyFile(location) {
  const uri = pathToFileURL(location).href;
  await clipboard.write([new ClipboardItem({ 'text/uri-list': uri })]);
}

async function pasteFiles(directory) {
  const contents = await clipboard.read();
  const item = contents.find(entry => entry.types.includes('text/uri-list'));
  if (!item) throw new Error('No files on the clipboard.');
  const uris = await (await item.getType('text/uri-list')).text();
  const sources = uris.split(/\r?\n/).filter(uri => uri.startsWith('file://')).map(uri => fileURLToPath(uri));
  if (!sources.length) throw new Error('No files on the clipboard.');
  let count = 0;
  for (const source of sources) {
    const relative = path.relative(source, directory);
    if (!relative || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative))) {
      throw new Error('Cannot paste a folder into itself.');
    }
    const stat = await fs.lstat(source);
    const base = path.basename(source);
    const ext = stat.isDirectory() ? '' : path.extname(base);
    const stem = base.slice(0, base.length - ext.length);
    let target = path.join(directory, base);
    for (let n = 1; ; n++) {
      try { await fs.lstat(target); }
      catch (error) { if (error.code === 'ENOENT') break; throw error; }
      target = path.join(directory, `${stem} - Copy${n === 1 ? '' : ' (' + n + ')'}${ext}`);
    }
    await fs.cp(source, target, { recursive: true, force: false, errorOnExist: true });
    count++;
  }
  return count;
}

module.exports = { copyFile, pasteFiles };
