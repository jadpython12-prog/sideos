const $ = id => document.getElementById(id);
let apps = [];
let category = 'All';
let loaded = false;
let loading = false;
let sequence = 0;
const pending = new Map();
const icons = new Map();
let dockLoading = false;
async function refreshDock() {
  if (dockLoading) return;
  dockLoading = true;
  try {
    const sessions = await request('dockList');
    const list = $('dock-list');
    list.replaceChildren();
    if (!sessions.length) list.textContent = 'No running apps.';
    for (const session of sessions) {
      const row = document.createElement('div');
      row.className = 'dock-row';
      const name = document.createElement('strong');
      name.textContent = session.name + (session.state === 'missing' ? ' · Waiting for window' : '');
      row.append(name);
      for (const [command, label] of [['focus', 'Focus'], [session.state === 'maximized' ? 'restore' : 'maximize', session.state === 'maximized' ? '❐ Restore' : '⛶ Maximize'], ['close', '× Close']]) {
        const button = document.createElement('button');
        button.textContent = label;
        button.disabled = session.state === 'missing';
        button.addEventListener('click', async () => {
          if (command === 'close') {
            row.remove();
            if (!list.children.length) list.textContent = 'No running apps.';
          }
          try {
            await request('dockAction', session.id, command);
            await refreshDock();
          }
          catch (error) { $('status').textContent = error.message; await refreshDock(); }
        });
        row.append(button);
      }
      list.append(row);
    }
  } catch (error) { $('dock-list').textContent = error.message; }
  finally { dockLoading = false; }
}
function request(action, ...args) {
  return new Promise((resolve, reject) => {
    const requestId = ++sequence;
    pending.set(requestId, { resolve, reject });
    parent.postMessage({ type: 'apps-request', requestId, action, args }, '*');
  });
}
window.addEventListener('message', event => {
  if (event.source !== parent) return;
  const message = event.data;
  if (message?.type === 'apps-active') { load(); refreshDock(); }
  if (message?.type !== 'apps-response') return;
  const task = pending.get(message.requestId);
  if (!task) return;
  pending.delete(message.requestId);
  if (message.error) task.reject(new Error(message.error)); else task.resolve(message.result);
});
function size(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 ** 2).toFixed(1) + ' MB';
}
function render() {
  const query = $('search').value.trim().toLowerCase();
  const key = $('sort').value;
  const direction = $('order').value === 'asc' ? 1 : -1;
  const visible = apps.filter(item => (category === 'All' || item.category === category) && item.name.toLowerCase().includes(query));
  visible.sort((a, b) => direction * (typeof a[key] === 'string' ? a[key].localeCompare(b[key]) : a[key] - b[key]));
  $('grid').replaceChildren();
  for (const item of visible) {
    const card = document.createElement('button');
    card.className = 'card';
    card.setAttribute('aria-label', 'Run ' + item.name);
    card.innerHTML = '<span class="art"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg><span class="play" aria-hidden="true">▶</span></span>';
    if (!icons.has(item.id)) icons.set(item.id, request('icon', item.id).catch(() => null));
    icons.get(item.id).then(url => {
      if (!url) return;
      const image = document.createElement('img');
      image.className = 'app-icon';
      image.alt = '';
      image.src = url;
      card.querySelector('svg').replaceWith(image);
    });
    const name = document.createElement('strong');
    name.textContent = item.name;
    const meta = document.createElement('small');
    meta.textContent = item.category + ' · ' + size(item.size);
    card.append(name, meta);
    card.addEventListener('click', async () => {
      try { await request('launch', item.id); await refreshDock(); }
      catch (error) { $('status').textContent = error.message; }
    });
    $('grid').append(card);
  }
  $('status').textContent = visible.length ? '' : 'No apps found.';
}
async function load() {
  if (loading) return;
  loading = true;
  $('status').textContent = 'Loading apps…';
  try {
    const next = await request('list');
    if (JSON.stringify(next) !== JSON.stringify(apps) || !loaded) {
      apps = next;
      icons.clear();
      loaded = true;
      render();
    } else $('status').textContent = apps.length ? '' : 'No apps found.';
  }
  catch (error) { $('status').textContent = error.message; }
  finally { loading = false; }
}
$('categories').addEventListener('click', event => {
  if (!event.target.dataset.category) return;
  category = event.target.dataset.category;
  document.querySelectorAll('[data-category]').forEach(button => button.classList.toggle('selected', button.dataset.category === category));
  render();
});
$('search').addEventListener('input', () => {
  $('search-store').hidden = !$('search').value.trim();
  render();
});
$('search').addEventListener('keydown', event => {
  if (event.key === 'Enter' && $('search').value.trim()) openSteamSearch($('search').value.trim());
});
$('sort').addEventListener('change', () => {
  $('order').value = ['size', 'date'].includes($('sort').value) ? 'desc' : 'asc';
  render();
});
$('order').addEventListener('change', render);
$('refresh').addEventListener('click', load);
let source = 'steam';
let catalogVersion = 0;
let catalogTimer;
async function showCatalog(query = '') {
  const version = ++catalogVersion;
  $('catalog').replaceChildren();
  $('catalog-status').textContent = '';
  $('steam-search-page').hidden = !query || source !== 'steam';
  $('store-search').hidden = source !== 'steam';
  $('store-search').style.display = source === 'steam' ? 'flex' : 'none';
  $('open-source').hidden = source === 'steam';
  $('store-heading').textContent = source === 'steam' ? (query ? 'Search results' : 'Featured games') :
    source === 'epic' ? 'Epic Games Store' : 'Ubisoft Store';
  if (source !== 'steam') {
    $('open-source').textContent = 'Browse ' + (source === 'epic' ? 'Epic Games' : 'Ubisoft') + ' in SideOS Browser';
    return;
  }
  $('catalog-status').textContent = 'Loading games…';
  try {
    const games = await request('steamCatalog', query);
    if (version !== catalogVersion) return;
    $('catalog-status').textContent = games.length ? '' : 'No games found.';
    for (const game of games) {
      const card = document.createElement('button');
      card.className = 'catalog-card';
      if (game.image) {
        const image = document.createElement('img');
        image.src = game.image;
        image.alt = '';
        image.loading = 'lazy';
        card.append(image);
      }
      const name = document.createElement('strong');
      name.textContent = game.name;
      card.append(name);
      const link = document.createElement('span');
      link.className = 'catalog-link';
      link.textContent = 'View on Steam ↗';
      card.append(link);
      card.addEventListener('click', () => request('browse', 'steam', game.id).catch(error => {
        $('catalog-status').textContent = error.message;
      }));
      $('catalog').append(card);
    }
  } catch (error) {
    if (version === catalogVersion) $('catalog-status').textContent = error.message;
  }
}
function openSteamSearch(query = '') {
  source = 'steam';
  document.querySelectorAll('[data-source]').forEach(button => button.classList.toggle('selected', button.dataset.source === 'steam'));
  $('catalog-query').value = query;
  $('store').hidden = false;
  showCatalog(query);
  $('catalog-query').focus();
}
$('search-store').addEventListener('click', () => openSteamSearch($('search').value.trim()));
$('open-store').addEventListener('click', () => openSteamSearch());
$('close-store').addEventListener('click', () => { $('store').hidden = true; });
$('sources').addEventListener('click', event => {
  if (!event.target.dataset.source) return;
  source = event.target.dataset.source;
  document.querySelectorAll('[data-source]').forEach(button => button.classList.toggle('selected', button.dataset.source === source));
  showCatalog($('catalog-query').value.trim());
});
$('store-search').addEventListener('submit', event => { event.preventDefault(); showCatalog($('catalog-query').value.trim()); });
$('steam-search-page').addEventListener('click', () => {
  request('browse', 'steamSearch', $('catalog-query').value.trim()).catch(error => {
    $('catalog-status').textContent = error.message;
  });
});
$('catalog-query').addEventListener('input', () => {
  clearTimeout(catalogTimer);
  ++catalogVersion;
  const query = $('catalog-query').value.trim();
  catalogTimer = setTimeout(() => {
    if (source === 'steam') showCatalog(query);
  }, 400);
});
$('open-source').addEventListener('click', () => request('browse', source).catch(error => { $('catalog-status').textContent = error.message; }));
$('add').addEventListener('click', async () => {
  try {
    if (await request('add')) {
      $('search').value = '';
      document.querySelector('[data-category="All"]').click();
      await load();
    }
  } catch (error) { $('status').textContent = error.message; }
});
