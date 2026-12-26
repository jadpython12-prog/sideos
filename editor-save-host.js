window.addEventListener('message', async event => {
  const panel = document.getElementById('editor-panel');
  if (!panel || event.source !== panel.contentWindow || event.data?.type !== 'editor-save') return;
  try {
    if (!window.sideos) {
      event.source.postMessage({ type: 'editor-save-result', status: 'unavailable' }, '*');
      return;
    }
    const name = await window.sideos.saveText(event.data);
    event.source.postMessage({
      type: 'editor-save-result', status: name ? 'saved' : 'cancelled', name
    }, '*');
  } catch (error) {
    event.source.postMessage({ type: 'editor-save-result', status: 'error', message: error.message }, '*');
  }
});
