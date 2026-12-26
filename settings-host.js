window.addEventListener('message', async event => {
  const panel = document.getElementById('settings-panel');
  if (event.source !== panel?.contentWindow || event.data?.type !== 'settings-open') return;
  try {
    await window.sideos.openSettings(event.data.page);
  } catch (error) {
    event.source.postMessage({ type: 'settings-error', message: error.message }, '*');
  }
});
