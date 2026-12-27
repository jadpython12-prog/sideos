const buttons = document.querySelectorAll('.sidebar button:not(#exit-button):not(#back-button):not(#tools-toggle)');
const appsPanel = document.getElementById('apps-panel');
const workspacePanel = document.getElementById('workspace-panel');
const editorPanel = document.getElementById('editor-panel');
const terminalPanel = document.getElementById('terminal-panel');
const settingsPanel = document.getElementById('settings-panel');
const sideosSettingsPanel = document.getElementById('sideos-settings-panel');
const mediaPanel = document.getElementById('media-panel');
const filesPanel = document.getElementById('files-panel');
const performancePanel = document.getElementById('performance-panel');

function selectTab(button) {
  buttons.forEach(item => {
    item.classList.toggle('selected', item === button);
    item.setAttribute('aria-pressed', String(item === button));
  });
  document.getElementById('app-shell').classList.toggle('sidebar-only', !button);
  window.sideos.setExpanded(!!button).then(() => window.syncBrowserBounds?.());
  const label = button?.textContent.trim() || '';
  if (label !== 'Virtual OS') window.stopVirtualOSSearch?.();
  document.getElementById('virtual-os-panel').hidden = label !== 'Virtual OS';
  if (label === 'Virtual OS') window.openVirtualOS?.();
  document.getElementById('calculator-panel').hidden = label !== 'Calculator';
  document.getElementById('browser-panel').hidden = label !== 'Browser';
  window.syncBrowserBounds?.();
  appsPanel.hidden = label !== 'Apps';
  if (!appsPanel.hidden) appsPanel.contentWindow.postMessage({ type: 'apps-active' }, '*');
  workspacePanel.hidden = label !== 'Workspaces';
  editorPanel.hidden = label !== 'Text Editor';
  terminalPanel.hidden = label !== 'Terminal';
  settingsPanel.hidden = button?.id !== 'windows-settings-tab';
  sideosSettingsPanel.hidden = button?.id !== 'sideos-settings-tab';
  mediaPanel.hidden = label !== 'Media';
  mediaPanel.contentWindow.postMessage({ type: mediaPanel.hidden ? 'media-idle' : 'media-active' }, '*');
  filesPanel.hidden = label !== 'Files';
  if (!filesPanel.hidden) filesPanel.contentWindow.postMessage({ type: 'files-active' }, '*');
  performancePanel.hidden = label !== 'Performance';
  performancePanel.contentWindow.postMessage({ type: performancePanel.hidden ? 'performance-idle' : 'performance-active' }, '*');
  if (!terminalPanel.hidden) terminalPanel.contentWindow.postMessage({ type: 'terminal-activate' }, '*');
}

function refreshVisibleLibraries() {
  for (const [panel, type] of [[appsPanel, 'apps-active'], [mediaPanel, 'media-active'], [filesPanel, 'files-active']]) {
    if (!panel.hidden) panel.contentWindow.postMessage({ type }, '*');
  }
}
window.addEventListener('focus', refreshVisibleLibraries);
setInterval(() => { if (!document.hidden) refreshVisibleLibraries(); }, 30000);

buttons.forEach(button => button.addEventListener('click', () => selectTab(button.classList.contains('selected') ? null : button)));
appsPanel.addEventListener('load', () => {
  if (!appsPanel.hidden) appsPanel.contentWindow.postMessage({ type: 'apps-active' }, '*');
});
selectTab(null);
function collapsePanel() {
  selectTab(null);
  document.querySelector(".sidebar").focus({ preventScroll: true });
}
window.sideos.onCollapse(collapsePanel);
document.getElementById('back-button').addEventListener('click', collapsePanel);
document.getElementById('exit-button').addEventListener('click', () => window.sideos.hidePanel());
terminalPanel.addEventListener('load', () => {
  if (!terminalPanel.hidden) terminalPanel.contentWindow.postMessage({ type: 'terminal-activate' }, '*');
});

performancePanel.addEventListener('load', () => { if (!performancePanel.hidden) performancePanel.contentWindow.postMessage({ type: 'performance-active' }, '*'); });



mediaPanel.addEventListener('load', () => { if (!mediaPanel.hidden) mediaPanel.contentWindow.postMessage({ type: 'media-active' }, '*'); });





const toolsToggle = document.getElementById('tools-toggle');
const toolsList = document.getElementById('tools-list');
function setToolsOpen(open) {
  toolsList.hidden = !open;
  toolsToggle.setAttribute('aria-expanded', String(open));
}
toolsToggle.addEventListener('click', () => setToolsOpen(toolsList.hidden));
