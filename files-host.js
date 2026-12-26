window.addEventListener('message', async event => {
  const panel = document.getElementById('files-panel');
  if (event.source !== panel?.contentWindow || event.data?.type !== 'files-request') return;
  const { requestId, action, args = [] } = event.data;
  try {
    const api = window.sideos.files;
    if (!['roots', 'children', 'action', 'search'].includes(action)) throw new Error('Unknown action');
    const result = await api[action](...args);
    event.source.postMessage({ type: 'files-response', requestId, result }, '*');
  } catch (error) {
    event.source.postMessage({ type: 'files-response', requestId, error: error.message }, '*');
  }
});

