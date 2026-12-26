window.addEventListener('message', async event => {
  const panel = document.getElementById('media-panel');
  if (event.source !== panel?.contentWindow || event.data?.type !== 'media-request') return;
  const { requestId, action, args = [] } = event.data;
  try {
    if (!['list', 'thumbnail', 'action'].includes(action)) throw new Error('Unknown action');
    const result = await window.sideos.media[action](...args);
    event.source.postMessage({ type: 'media-response', requestId, result }, '*');
  } catch (error) {
    event.source.postMessage({ type: 'media-response', requestId, error: error.message }, '*');
  }
});
