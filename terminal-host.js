const terminalHostPanel = document.getElementById('terminal-panel');
const sendTerminal = message => terminalHostPanel.contentWindow.postMessage(message, '*');

window.sideos?.terminal.onData(data => sendTerminal({ type: 'terminal-data', data }));
window.sideos?.terminal.onExit(code => sendTerminal({ type: 'terminal-exit', code }));

window.addEventListener('message', async event => {
  if (event.source !== terminalHostPanel.contentWindow || !window.sideos) return;
  const message = event.data;
  try {
    if (message?.type === 'terminal-command') {
      const result = await window.sideos.terminal.command(message.text);
      sendTerminal({ type: 'terminal-result', result });
    } else if (message?.type === 'terminal-switch') {
      if (message.mode === 'sideos') {
        await window.sideos.terminal.stop();
        sendTerminal({ type: 'terminal-sideos' });
      } else {
        await window.sideos.terminal.switchShell(message.mode, message.cols, message.rows);
      }
    } else if (message?.type === 'terminal-input') {
      window.sideos.terminal.input(message.data);
    } else if (message?.type === 'terminal-resize') {
      window.sideos.terminal.resize(message.cols, message.rows);
    }
  } catch (error) {
    sendTerminal({ type: 'terminal-error', message: error.message });
  }
});
