const fullScanButton = document.getElementById('full-scan-button');
const targetScanButton = document.getElementById('target-scan-button');
const fullScanStatus = document.getElementById('full-scan-status');
const targetScanStatus = document.getElementById('target-scan-status');
const historyContainer = document.getElementById('scan-history');
const historyEmpty = document.getElementById('scan-history-empty');

const pendingRequests = new Map();
let requestSequence = 0;
let scanInProgress = false;
let hostReady = false;

function sendRequest(requestId, pending) {
  parent.postMessage({
    type: 'security-request',
    requestId,
    action: pending.action,
    args: pending.args
  }, '*');
}

function request(action, ...args) {
  return new Promise((resolve, reject) => {
    const requestId = ++requestSequence;
    const pending = { resolve, reject, action, args, accepted: false };
    pending.timer = setTimeout(() => {
      if (pending.accepted) return;
      pendingRequests.delete(requestId);
      reject(new Error('The security panel did not respond. Restart SideOS and try again.'));
    }, 5000);
    pendingRequests.set(requestId, pending);
    if (hostReady) sendRequest(requestId, pending);
  });
}

window.addEventListener('message', event => {
  if (event.source !== parent) return;
  if (event.data?.type === 'security-ready') {
    if (hostReady) return;
    hostReady = true;
    for (const [requestId, pending] of pendingRequests) sendRequest(requestId, pending);
    return;
  }
  if (event.data?.type === 'security-accepted') {
    const pending = pendingRequests.get(event.data.requestId);
    if (!pending) return;
    pending.accepted = true;
    clearTimeout(pending.timer);
    return;
  }
  if (event.data?.type === 'security-progress') {
    const statusElement = event.data.kind === 'target' ? targetScanStatus : fullScanStatus;
    statusElement.textContent = 'Scanning…';
    return;
  }
  if (event.data?.type !== 'security-response') return;
  const pending = pendingRequests.get(event.data.requestId);
  if (!pending) return;
  pendingRequests.delete(event.data.requestId);
  clearTimeout(pending.timer);
  if (event.data.error) pending.reject(new Error(event.data.error));
  else pending.resolve(event.data.result);
});

function setScanning(scanning) {
  scanInProgress = scanning;
  fullScanButton.disabled = scanning;
  targetScanButton.disabled = scanning;
}

function renderHistory(history) {
  historyContainer.replaceChildren();
  historyEmpty.hidden = history.length > 0;

  for (const scan of history) {
    const item = document.createElement('div');
    const heading = document.createElement('p');
    heading.textContent = `${scan.name} - ${scan.type} - ${new Date(scan.date).toLocaleString()}`;
    const result = document.createElement('p');
    result.textContent = `Defender result: ${scan.defenderResult}`;
    item.append(heading, result);

    if (scan.files?.length) {
      const fileHeading = document.createElement('p');
      fileHeading.textContent = `Files and SHA256 hashes (${scan.files.length})`;
      const list = document.createElement('ul');

      for (const file of scan.files) {
        const row = document.createElement('li');
        const hash = document.createElement('p');
        hash.textContent = `${file.name}: ${file.sha256}`;
        const checkButton = document.createElement('button');
        checkButton.type = 'button';
        checkButton.textContent = 'Check on VirusTotal';
        checkButton.addEventListener('click', async () => {
          try {
            await request('openVirusTotal', file.sha256);
          } catch (error) {
            console.error('Could not open VirusTotal:', error);
            window.alert('Could not open the VirusTotal page.');
          }
        });
        row.append(hash, checkButton);
        list.append(row);
      }
      item.append(fileHeading, list);
    }

    historyContainer.append(item);
  }
}

async function runScan(kind, statusElement) {
  if (scanInProgress) return;
  setScanning(true);
  statusElement.textContent = kind === 'target' ? 'Choose a file or folder…' : 'Scanning…';

  try {
    const result = await request('scan', kind);
    if (result.cancelled) {
      statusElement.textContent = 'Scan cancelled.';
    } else if (result.error) {
      statusElement.textContent = result.error.message;
    } else {
      statusElement.textContent = 'Done';
    }
    renderHistory(result.history);
  } catch (error) {
    console.error('Security scan failed:', error);
    statusElement.textContent = error.message || 'Security scan failed.';
  } finally {
    setScanning(false);
  }
}

fullScanButton.addEventListener('click', () => runScan('full', fullScanStatus));
targetScanButton.addEventListener('click', () => runScan('target', targetScanStatus));

document.getElementById('open-settings').addEventListener('click', async () => {
  try {
    await request('openWindowsSecurity');
  } catch (error) {
    console.error('Could not open Windows Security:', error);
    window.alert('Could not open Windows Security.');
  }
});

request('history')
  .then(renderHistory)
  .catch(error => console.error('Could not load recent security scans:', error));
