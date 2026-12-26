window.addEventListener('message', async event => {
  const panel = document.getElementById('apps-panel');
  if (event.source !== panel?.contentWindow || event.data?.type !== 'apps-request') return;
  const { requestId, action, args = [] } = event.data;
  try {
    if (!['list', 'launch', 'icon', 'add', 'dockList', 'dockAction', 'store', 'steamCatalog', 'browse'].includes(action)) throw new Error('Unknown action');
    let result;
    if (action === 'browse') {
      const [source, id] = args;
      const urls = { epic: 'https://store.epicgames.com/', ubisoft: 'https://store.ubisoft.com/' };
      const url = source === 'steam' && Number.isSafeInteger(id) && id > 0
        ? 'https://store.steampowered.com/app/' + id + '/'
        : source === 'steamSearch' && typeof id === 'string'
          ? 'https://store.steampowered.com/search/?term=' + encodeURIComponent(id.slice(0, 100)) : urls[source];
      if (!url) throw new Error('Unknown store page.');
      Array.from(document.querySelectorAll('.sidebar button')).find(b => b.textContent.trim() === 'Browser')?.click();
      await window.sideos.browser.navigate('go', url);
    } else result = await window.sideos.apps[action](...args);
    event.source.postMessage({ type: 'apps-response', requestId, result }, '*');
  } catch (error) {
    event.source.postMessage({ type: 'apps-response', requestId, error: error.message }, '*');
  }
});
