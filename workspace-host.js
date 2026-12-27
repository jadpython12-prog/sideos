window.addEventListener('message', async event => {
  const panel = document.getElementById('workspace-panel');
  if (!panel || event.source !== panel.contentWindow || event.data?.type !== 'workspace-request') return;
  const { requestId, action, args = [] } = event.data;
  const actions = {
    groups: () => window.sideos.groups(...args),
    list: () => window.sideos.pins.list(),
    choose: () => window.sideos.pins.choose(args[0]),
    remove: () => window.sideos.pins.remove(args[0]),
    rename: () => window.sideos.pins.rename(args[0], args[1]),
    open: () => window.sideos.pins.open(args[0])
  };
  try {
    if (!window.sideos || !Object.hasOwn(actions, action)) throw new Error('Desktop app required.');
    const result = await actions[action]();
    event.source.postMessage({ type: 'workspace-response', requestId, result }, '*');
  } catch (error) {
    event.source.postMessage({ type: 'workspace-response', requestId, error: error.message }, '*');
  }
});

// The iframe may finish loading before this deferred host script runs.
const workspaceFrame = document.getElementById('workspace-panel');
function announceWorkspaceReady() {
  workspaceFrame?.contentWindow?.postMessage({ type: 'workspace-ready' }, '*');
}
workspaceFrame?.addEventListener('load', announceWorkspaceReady);
announceWorkspaceReady();

const securityPanel = document.getElementById('dashboard-panel');
function announceSecurityReady() {
  securityPanel.contentWindow.postMessage({ type: 'security-ready' }, '*');
}

securityPanel.addEventListener('load', announceSecurityReady);
announceSecurityReady();
setTimeout(announceSecurityReady, 500);
setTimeout(announceSecurityReady, 1500);

window.addEventListener('message', async event => {
  if (event.source !== securityPanel.contentWindow || event.data?.type !== 'security-request') return;

  const { requestId, action, args = [] } = event.data;
  event.source.postMessage({ type: 'security-accepted', requestId }, '*');
  try {
    const security = window.sideos.security;
    const actions = {
      history: () => security.history(),
      scan: () => security.scan(args[0]),
      openWindowsSecurity: () => security.openWindowsSecurity(),
      openVirusTotal: () => security.openVirusTotal(args[0])
    };
    if (!Object.hasOwn(actions, action)) throw new Error('Unknown security action.');
    const result = await actions[action]();
    event.source.postMessage({ type: 'security-response', requestId, result }, '*');
  } catch (error) {
    event.source.postMessage({ type: 'security-response', requestId, error: error.message }, '*');
  }
});

window.sideos.security.onScanProgress(progress => {
  securityPanel.contentWindow.postMessage({
    type: 'security-progress',
    kind: progress.kind
  }, '*');
});
