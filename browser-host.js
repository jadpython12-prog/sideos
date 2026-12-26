const browserPanel = document.getElementById('browser-panel');
const browserSurface = document.getElementById('browser-surface');
const browserAddress = document.getElementById('browser-address');
window.syncBrowserBounds = () => {
  const rect = browserSurface.getBoundingClientRect();
  window.sideos.browser.bounds(browserPanel.hidden ? null : {
    x: rect.x, y: rect.y, width: rect.width, height: rect.height
  }).catch(console.error);
};
const navigateBrowser = (action, url) => window.sideos.browser.navigate(action, url).catch(error => console.error(error));
const newTabButton = document.getElementById('browser-new');
let menuOpen = false;
newTabButton.addEventListener('click', () => {
  const rect = newTabButton.getBoundingClientRect();
  menuOpen = !menuOpen;
  newTabButton.setAttribute('aria-expanded', String(menuOpen));
  window.sideos.browser.menu(menuOpen ? { right: rect.right, bottom: rect.bottom } : null).catch(console.error);
});
window.sideos.browser.onMenuClosed(() => {
  menuOpen = false;
  newTabButton.setAttribute('aria-expanded', 'false');
});
document.getElementById('browser-toolbar').addEventListener('submit', event => {
  event.preventDefault();
  const input = browserAddress.value.trim();
  if (!input) return;
  let url;
  if (/^https?:\/\//i.test(input)) url = input;
  else if (/^[^\s/]+\.[^\s/]+(?:\/.*)?$/.test(input)) url = 'https://' + input;
  else url = 'https://duckduckgo.com/?q=' + encodeURIComponent(input);
  navigateBrowser('go', url);
  browserAddress.blur();
});
for (const action of ['back', 'forward', 'reload']) {
  document.getElementById('browser-' + action).addEventListener('click', () => navigateBrowser(action));
}
document.getElementById('browser-tor-test').addEventListener('click', () => navigateBrowser('tor-test'));
window.sideos.browser.onState(state => {
  const tabs = document.getElementById('browser-tabs');
  tabs.replaceChildren();
  for (const tab of state.tabs || []) {
    const item = document.createElement('div');
    item.className = 'browser-tab' + (tab.id === state.active ? ' active' : '') +
      (tab.private ? ' private' : '') + (tab.tor ? ' tor' : '');
    if (tab.private) {
      const badge = document.createElement('span');
      badge.className = 'private-badge';
      badge.textContent = 'INCOGNITO';
      item.append(badge);
    }
    if (tab.tor) {
      const badge = document.createElement('span');
      badge.className = 'tor-badge';
      badge.textContent = 'TOR';
      item.append(badge);
    }
    const title = document.createElement('button');
    title.className = 'tab-title';
    title.textContent = tab.title;
    title.setAttribute('role', 'tab');
    title.setAttribute('aria-selected', String(tab.id === state.active));
    title.addEventListener('click', () => navigateBrowser('switch', tab.id));
    const close = document.createElement('button');
    close.className = 'tab-close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Close ' + tab.title);
    close.addEventListener('click', () => navigateBrowser('close', tab.id));
    item.append(title, close);
    tabs.append(item);
  }
  const panel = document.getElementById('browser-panel');
  const indicator = document.getElementById('browser-private-indicator');
  const torIndicator = document.getElementById('browser-tor-indicator');
  const torTest = document.getElementById('browser-tor-test');
  panel.classList.toggle('private-active', !!state.private);
  panel.classList.toggle('tor-active', !!state.tor);
  indicator.hidden = !state.private;
  torTest.hidden = !state.tor;
  torIndicator.hidden = !state.tor;
  if (state.tor) {
    if (state.torState === 'ready') torIndicator.textContent = 'TOR 100%';
    else if (state.torState === 'error') {
      const detail = String(state.torError || 'Tor failed')
        .replace(/^Tor Expert Bundle not found\.?\s*/, '')
        .slice(0, 80);
      torIndicator.textContent = detail ? 'TOR ERROR: ' + detail : 'TOR ERROR';
    }
    else torIndicator.textContent = 'TOR CONNECTING ' + state.torPercent + '%';
    torIndicator.title = state.torError || '';
  }
  browserAddress.placeholder = state.tor ? 'Search or enter an address through Tor' :
    state.private ? 'Search or enter an address in Incognito' : 'Search or enter an address';
  if (document.activeElement !== browserAddress) browserAddress.value = state.url;
  document.getElementById('browser-back').disabled = !state.back;
  document.getElementById('browser-forward').disabled = !state.forward;
});
new ResizeObserver(() => window.syncBrowserBounds()).observe(browserSurface);
window.addEventListener('resize', window.syncBrowserBounds);
