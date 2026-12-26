window.addEventListener('message', async event => {
  const panel = document.getElementById('performance-panel');
  if (!panel || event.source !== panel.contentWindow || event.data?.type !== 'performance-request') return;
  try {
    const data = await window.sideos.performance();
    event.source.postMessage({ type: 'performance-data', data }, '*');
  } catch (error) {
    event.source.postMessage({ type: 'performance-error', message: error.message }, '*');
  }
});
