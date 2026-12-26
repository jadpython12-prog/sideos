const term = new Terminal({
  theme: { background: '#000000', foreground: '#ffffff', cursor: '#ffffff' },
  fontFamily: 'Consolas, "Cascadia Mono", monospace', fontSize: 16, cursorBlink: true
});
const fit = new FitAddon.FitAddon();
term.loadAddon(fit);
term.open(document.getElementById('terminal'));

let mode = 'sideos';
let started = false;
let line = '';
let prompt = '~ $ ';
let busy = false;

function send(message) {
  window.parent.postMessage(message, '*');
}

function promptLine() {
  term.write(prompt);
}

function welcome() {
  term.writeln('SideOS Terminal');
  term.writeln("Type 'help' to see available commands.");
  term.writeln('');
}

window.addEventListener('message', event => {
  if (event.source !== window.parent) return;
  const message = event.data;
  if (message?.type === 'terminal-activate') {
    fit.fit();
    if (!started) {
      started = true;
      welcome();
      promptLine();
    }
    term.focus();
  } else if (message?.type === 'terminal-result') {
    busy = false;
    prompt = message.result.prompt;
    if (message.result.output) term.writeln(message.result.output.replace(/\r?\n/g, '\r\n'));
    promptLine();
  } else if (message?.type === 'terminal-sideos') {
    mode = 'sideos';
    line = '';
    term.writeln('SideOS mode. Type help for commands.');
    promptLine();
  } else if (message?.type === 'terminal-data') {
    term.write(message.data);
  } else if (message?.type === 'terminal-exit' || message?.type === 'terminal-error') {
    mode = 'sideos';
    busy = false;
    line = '';
    term.writeln('\r\n' + (message.message || 'Shell ended. Returned to SideOS mode.'));
    promptLine();
  }
});

term.onData(data => {
  if (!started || busy) return;
  if (mode !== 'sideos') {
    if (data === '\r') {
      const command = line.trim().toLowerCase();
      line = '';
      if (command === 'sideos' || command === 'ps' || command === 'cmd') {
        mode = command;
        term.write('\r\n');
        send({ type: 'terminal-switch', mode, cols: term.cols, rows: term.rows });
        return;
      }
    } else if (data === '\x7f') line = line.slice(0, -1);
    else if (data.length === 1 && data >= ' ' && data <= '~') line += data;
    else line = '';
    send({ type: 'terminal-input', data });
    return;
  }

  for (const char of data) {
    if (char === '\r' || char === '\n') {
      const command = line.trim();
      line = '';
      term.write('\r\n');
      if (['ps', 'cmd'].includes(command.toLowerCase())) {
        mode = command.toLowerCase();
        send({ type: 'terminal-switch', mode, cols: term.cols, rows: term.rows });
        break;
      }
      if (!command) { promptLine(); continue; }
      busy = true;
      send({ type: 'terminal-command', text: command });
      break;
    } else if (char === '\x7f' || char === '\b') {
      if (line.length) { line = line.slice(0, -1); term.write('\b \b'); }
    } else if (char === '\x03') {
      line = '';
      term.write('^C\r\n');
      promptLine();
    } else if (char >= ' ' && char !== '\x7f') {
      line += char;
      term.write(char);
    }
  }
});
term.onResize(({ cols, rows }) => {
  if (started) send({ type: 'terminal-resize', cols, rows });
});
new ResizeObserver(() => {
  if (document.getElementById('terminal').clientWidth) fit.fit();
}).observe(document.getElementById('terminal'));
