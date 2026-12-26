const { app, dialog } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const config = () => path.join(app.getPath('userData'), 'virtual-os.json');
let searchId = 0;
const found = new Set();
function stopSearch() { searchId++; }
async function search(window) {
  const generation = ++searchId;
  found.clear();
  const send = (type, file) => {
    if (!window.isDestroyed()) window.webContents.send('vm:search-event', { type, file });
  };
  const roots = [];
  for (let code = 65; code <= 90; code++) {
    const root = String.fromCharCode(code) + ':\\';
    try { if ((await fs.stat(root)).isDirectory()) roots.push(root); } catch {}
  }
  const stack = roots.reverse();
  while (stack.length && generation === searchId) {
    const directory = stack.pop();
    let entries;
    try { entries = await fs.readdir(directory, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if (generation !== searchId) return;
      if (entry.isSymbolicLink()) continue;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) stack.push(file);
      else if (entry.isFile() && /\.vbox$/i.test(entry.name)) {
        found.add(file);
        send('found', file);
      }
    }
  }
  if (generation === searchId) send('done');
}
async function selectFound(file) {
  if (!found.has(file)) throw new Error('Choose a VM from the search results.');
  await fs.writeFile(config(), JSON.stringify({ file }));
  return file;
}
async function selected() {
  try { return JSON.parse(await fs.readFile(config(), 'utf8')).file || null; }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
async function choose(window) {
  const result = await dialog.showOpenDialog(window, {
    title: 'Select a VirtualBox VM', properties: ['openFile'],
    filters: [{ name: 'VirtualBox machine', extensions: ['vbox'] }]
  });
  if (result.canceled) return selected();
  const file = result.filePaths[0];
  await fs.writeFile(config(), JSON.stringify({ file }));
  return file;
}
async function launch() {
  const file = await selected();
  if (!file) throw new Error('Choose a VirtualBox VM first.');
  const xml = await fs.readFile(file, 'utf8');
  const uuid = xml.match(/<Machine\b[^>]*\buuid="\{?([0-9a-f-]{36})\}?"/i)?.[1];
  if (!uuid) throw new Error('This VirtualBox configuration has no machine ID.');
  const exe = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Oracle', 'VirtualBox', 'VBoxManage.exe');
  try { await run(exe, ['startvm', uuid, '--type', 'gui'], { windowsHide: true, timeout: 60000 }); }
  catch (error) {
    if (error.code === 'ENOENT') throw new Error('VirtualBox was not found. Install VirtualBox first.');
    throw new Error(error.stderr?.trim() || 'Could not start this VM. Make sure it is registered in VirtualBox.');
  }
}
module.exports = { selected, choose, launch, search, stopSearch, selectFound };
