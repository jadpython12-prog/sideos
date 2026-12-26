const { ipcMain } = require('electron');
const os = require('node:os');
let terminal;

function registerTerminal(getWindow) {
  function start(mode, cols, rows) {
    const pty = require('node-pty');
    const windows = process.platform === 'win32';
    const shell = windows ? (mode === 'cmd' ? 'cmd.exe' : 'powershell.exe') : (process.env.SHELL || '/bin/sh');
    const args = !windows ? [] : mode === 'cmd' ? ['/Q', '/K', 'prompt ~$G '] :
      ['-NoLogo', '-NoExit', '-Command',
        'function prompt { $p = (Get-Location).Path; if ($p -eq $HOME) { "~$ " } else { "~/" + (Split-Path -Leaf $p) + " $ " } }'];
    const session = pty.spawn(shell, args, {
      name: 'xterm-256color', cols, rows, cwd: os.homedir(), env: process.env
    });
    terminal = session;
    session.onData(data => {
      if (terminal === session) getWindow()?.webContents.send('terminal:data', data);
    });
    session.onExit(({ exitCode }) => {
      if (terminal !== session) return;
      terminal = null;
      getWindow()?.webContents.send('terminal:exit', exitCode);
    });
  }

  ipcMain.handle('terminal:language', (_event, text) => require('./sideos-language').execute(text));
  ipcMain.handle('terminal:stop', () => stopTerminal());

  ipcMain.handle('terminal:start', (_event, cols, rows) => {
    if (!terminal) start('ps', cols, rows);
  });
  ipcMain.handle('terminal:switch', (_event, mode, cols, rows) => {
    if (mode !== 'ps' && mode !== 'cmd') return;
    if (process.platform !== 'win32') throw new Error('Shell switching is available on Windows.');
    const previous = terminal;
    terminal = null;
    previous?.kill();
    start(mode, cols, rows);
  });
  ipcMain.on('terminal:input', (_event, data) => terminal?.write(data));
  ipcMain.on('terminal:resize', (_event, cols, rows) => terminal?.resize(cols, rows));
}

function stopTerminal() {
  const previous = terminal;
  terminal = null;
  previous?.kill();
}

module.exports = { registerTerminal, stopTerminal };

