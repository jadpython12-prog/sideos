const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { shell } = require('electron');

let cwd = os.homedir();

function tokenize(text) {
  return Array.from(text.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g), match => match[1] ?? match[2] ?? match[3]);
}

function resolve(value) {
  if (value === '~') return os.homedir();
  if (value.startsWith('~' + path.sep) || value.startsWith('~/')) return path.resolve(os.homedir(), value.slice(2));
  return path.resolve(cwd, value);
}

function displayCwd() {
  const relative = path.relative(os.homedir(), cwd);
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative) ? '~/' + relative.split(path.sep).join('/') : cwd === os.homedir() ? '~' : cwd;
}

async function execute(text) {
  const [raw, ...args] = tokenize(String(text));
  const command = raw?.toLowerCase();
  const result = output => ({ output, prompt: displayCwd() + ' $ ' });
  const need = (n, usage) => { if (args.length < n) throw new Error('Usage: ' + usage); };
  if (!command) return result('');
  try {
    if (command === 'help') return result([
      'file create|delete <file>', 'folder create|delete <folder>',
      'move <source> <directory>', 'rename <old> <new>', 'open <path>',
      'dir [directory]  (change directory; without a path, list files)',
      'directoryTo <directory>', 'search <Google query>', 'show pc|ip|wifi',
      'ps | cmd | sideos  (switch modes)'
    ].join('\n'));
    if (command === 'file' || command === 'folder') {
      need(2, command + ' create|delete <path>');
      const operation = args[0].toLowerCase();
      const location = resolve(args.slice(1).join(' '));
      if (operation === 'create') {
        if (command === 'file') await fs.writeFile(location, '', { flag: 'wx' });
        else await fs.mkdir(location);
      } else if (operation === 'delete') {
        if (command === 'file') await fs.unlink(location);
        else await fs.rmdir(location);
      } else throw new Error('Unknown action. Use create or delete.');
      return result(command + ' ' + operation + ' completed.');
    }
    if (command === 'move' || command === 'rename') {
      need(2, command + ' <old> <new>');
      const source = resolve(args[0]);
      const target = command === 'move' ? path.join(resolve(args[1]), path.basename(source)) : resolve(args[1]);
      try { await fs.lstat(target); throw new Error('Destination already exists.'); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      await fs.rename(source, target);
      return result('Done.');
    }
    if (command === 'open') {
      need(1, 'open <path>');
      const error = await shell.openPath(resolve(args.join(' ')));
      if (error) throw new Error(error);
      return result('Opened.');
    }
    if (command === 'dir' || command === 'directoryto') {
      if (!args.length && command === 'dir') {
        const entries = await fs.readdir(cwd, { withFileTypes: true });
        return result(entries.map(entry => (entry.isDirectory() ? '[folder] ' : '         ') + entry.name).join('\n') || 'Directory empty.');
      }
      need(1, command + ' <directory>');
      const location = resolve(args.join(' '));
      if (!(await fs.stat(location)).isDirectory()) throw new Error('Not a directory.');
      cwd = location;
      return result('');
    }
    if (command === 'search') {
      need(1, 'search <query>');
      await shell.openExternal('https://www.google.com/search?q=' + encodeURIComponent(args.join(' ')));
      return result('Opened Google search.');
    }
    if (command === 'show') {
      need(1, 'show pc|ip|wifi');
      const topic = args[0].toLowerCase();
      if (topic === 'pc') return result([
        'OS: ' + os.type() + ' ' + os.release(), 'CPU: ' + (os.cpus()[0]?.model || 'Unknown'),
        'Cores: ' + os.cpus().length, 'RAM: ' + (os.totalmem() / 1024 ** 3).toFixed(1) + ' GB'
      ].join('\n'));
      const interfaces = Object.entries(os.networkInterfaces());
      if (topic === 'ip') return result(interfaces.flatMap(([name, addresses]) =>
        (addresses || []).filter(a => !a.internal).map(a => name + ': ' + a.address)).join('\n') || 'No active addresses.');
      if (topic === 'wifi') {
        const wifi = interfaces.filter(([name]) => /wi-?fi|wireless|wlan/i.test(name));
        return result(wifi.flatMap(([name, addresses]) => (addresses || []).map(a => name + ': ' + a.address)).join('\n') || 'No Wi-Fi interface found.');
      }
      throw new Error('Unknown show command. Use pc, ip, or wifi.');
    }
    return result('Unknown command. Type help.');
  } catch (error) {
    return result('Error: ' + error.message);
  }
}

module.exports = { execute };
