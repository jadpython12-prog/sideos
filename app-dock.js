const path = require('node:path');
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const run = promisify(execFile);
const sessions = new Map();
const { randomUUID } = require('node:crypto');
const helper = process.resourcesPath && __dirname.includes('app.asar')
  ? path.join(process.resourcesPath, 'app.asar.unpacked', 'app-dock.exe')
  : path.join(__dirname, 'app-dock.exe');
let building;
async function prepare() {
  if (process.platform !== 'win32') throw new Error('App Dock requires Windows.');
  if (!building) building = (async () => {
    try { await fs.access(helper); return; } catch {}
    if (__dirname.includes('app.asar')) throw new Error('App Dock helper is missing from this build.');
    const compiler = path.join(process.env.WINDIR, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    await run(compiler, ['/nologo', '/target:exe', '/out:' + helper, path.join(__dirname, 'app-dock.cs')], { windowsHide: true });
  })().catch(error => { building = null; throw error; });
  return building;
}
async function call(action, arg) {
  await prepare();
  const { stdout } = await run(helper, [action, String(arg)], { windowsHide: true, timeout: 10000 });
  return stdout.trim();
}
async function launch(location) {
  const pid = Number(await call('launch', location));
  if (!pid) throw new Error('Windows launched the app without a trackable process.');
  const id = randomUUID();
  sessions.set(id, { id, pid, name: path.parse(location).name, created: Date.now() });
}
async function list() {
  const result = [];
  for (const [id, session] of sessions) {
    const state = await call('state', session.pid);
    if (state === 'missing' && (session.closing || Date.now() - session.created > 30000)) {
      sessions.delete(id);
      continue;
    }
    result.push({ id, name: session.name, state });
  }
  return result;
}
async function action(id, command) {
  const session = sessions.get(id);
  if (!session || !['focus', 'maximize', 'restore', 'close'].includes(command)) throw new Error('Window unavailable.');
  const state = await call(command, session.pid);
  if (command === 'close') {
    sessions.delete(id);
    return;
  }
  if (state === 'missing') throw new Error('This app window cannot be tracked.');
}
module.exports = { launch, list, action };
