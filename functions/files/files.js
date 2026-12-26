const $ = id => document.getElementById(id);
const pending = new Map();
let sequence = 0;
let roots = {};
let view = 'Tree';
let selected = null;
let menuItem = null;
let actionKind = null;
let searchResults = []; let searchTimer; let searchVersion = 0;
const expanded = new Set();
const children = new Map();
let liveRefreshing = false;

async function refreshVisibleFiles() {
  if (liveRefreshing || !$('menu').hidden || $('name-dialog').open || $('search').value.trim()) return;
  liveRefreshing = true;
  try {
    const nextRoots = await request('roots');
    const updates = new Map();
    const walk = async (item, key = item.id || item.name) => {
      if (!expanded.has(key)) return;
      const list = item.children || (item.id ? await request('children', item.id) : []);
      updates.set(key, list);
      for (const child of list) if (child.folder && expanded.has(child.id)) await walk(child);
    };
    for (const root of nextRoots.roots || []) await walk(root);
    if (view === 'Downloads' && nextRoots.downloads) {
      updates.set(nextRoots.downloads.id, await request('children', nextRoots.downloads.id));
    }
    let changed = JSON.stringify(roots) !== JSON.stringify(nextRoots);
    for (const [key, list] of updates) {
      if (JSON.stringify(children.get(key)) !== JSON.stringify(list)) changed = true;
      children.set(key, list);
    }
    roots = nextRoots;
    if (changed) render();
  } catch (error) { $('status').textContent = error.message; }
  finally { liveRefreshing = false; }
}

function request(action, ...args) {
  return new Promise((resolve, reject) => {
    const requestId = ++sequence;
    pending.set(requestId, { resolve, reject });
    parent.postMessage({ type: 'files-request', requestId, action, args }, '*');
  });
}

window.addEventListener('message', event => {
  if (event.source === parent && event.data?.type === 'files-active') {
    refreshVisibleFiles();
    return;
  }
  if (event.source !== parent || event.data?.type !== 'files-response') return;
  const task = pending.get(event.data.requestId);
  if (!task) return;
  pending.delete(event.data.requestId);
  if (event.data.error) task.reject(new Error(event.data.error));
  else task.resolve(event.data.result);
});

function size(bytes) {
  if (bytes == null) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB';
  if (bytes < 1024 ** 3) return (bytes / 1024 ** 2).toFixed(1) + ' MB';
  return (bytes / 1024 ** 3).toFixed(1) + ' GB';
}

function sortItems(items) {
  const key = $('sort').value.toLowerCase();
  const direction = $('order').value === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    if (a.locked || b.locked) return 0;
    const av = a[key] ?? -1, bv = b[key] ?? -1;
    return direction * (typeof av === 'string' ? av.localeCompare(bv) : av - bv);
  });
}

async function toggle(item) {
  if (expanded.has(item.id)) expanded.delete(item.id);
  else {
    if (!children.has(item.id)) {
      try { children.set(item.id, item.children || await request('children', item.id)); }
      catch (error) { $('status').textContent = error.message; return; }
    }
    expanded.add(item.id);
  }
  render();
}

function row(item, depth) {
  const el = document.createElement('div');
  el.className = 'row' + (item.locked || item.link ? ' locked' : '') + (selected?.id && selected.id === item.id ? ' selected' : '');
  el.setAttribute('role', 'treeitem');
  const label = document.createElement('div');
  label.className = 'filename';
  label.style.paddingLeft = depth * 18 + 'px';
  const arrow = document.createElement('button');
  arrow.className = 'arrow';
  const key = item.id || item.name;
  const canExpand = !!item.children || (item.folder && !item.locked && !item.link);
  arrow.textContent = canExpand ? (expanded.has(key) ? '⌄' : '›') : '';
  arrow.disabled = !canExpand;
  arrow.addEventListener('click', event => {
    event.stopPropagation();
    if (item.children) {
      children.set(key, item.children);
      if (expanded.has(key)) expanded.delete(key); else expanded.add(key);
      render();
    } else toggle(item);
  });
  const name = document.createElement('span');
  name.className = 'label';
  name.textContent = (item.locked || item.link ? '🔒 ' : item.folder ? '▱ ' : '▤ ') + item.name;
  label.append(arrow, name);
  const bytes = document.createElement('span');
  bytes.className = 'meta';
  bytes.textContent = size(item.size);
  const date = document.createElement('span');
  date.className = 'meta';
  date.textContent = item.date ? new Date(item.date).toLocaleDateString() : '—';
  el.append(label, bytes, date);
  if (!item.locked && !item.link) {
    el.tabIndex = 0;
    const select = () => { selected = item; render(); };
    el.addEventListener('click', select);
    el.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); perform('open', item); }
    });
    el.addEventListener('contextmenu', event => {
      event.preventDefault();
      selected = menuItem = item;
      $('menu').hidden = false;
      $('menu').querySelector('[data-action="paste"]').hidden = !item.folder;
      $('menu').style.left = Math.max(0, Math.min(event.clientX, innerWidth - 150)) + 'px';
      $('menu').style.top = Math.max(0, Math.min(event.clientY, innerHeight - 260)) + 'px';
    });
  }
  $('tree').append(el);
  if (canExpand && expanded.has(key)) {
    sortItems(children.get(key) || []).forEach(child => row(child, depth + 1));
  }
}

function render() {
  $('tree').replaceChildren();
  const query = $('search').value.trim().toLowerCase();
  let items = view === 'Tree' ? roots.roots || [] :
    view === 'Downloads' ? (children.get(roots.downloads?.id) || []) :
    view === 'Recent' ? roots.recent || [] :
    view === 'Pinned' ? roots.pinned || [] : roots.biggest || [];
  if (query) items = searchResults;
  sortItems(items).forEach(item => row(item, 0));
}

async function refresh() {
  try {
    roots = await request('roots');
    roots.roots ||= [];
    for (const root of roots.roots) {
      if (root.children) {
        const key = root.id || root.name;
        children.set(key, root.children);
        expanded.add(key);
      }
    }
    if (view === 'Downloads' && roots.downloads) {
      children.set(roots.downloads.id, await request('children', roots.downloads.id));
    }
    render();
  } catch (error) { $('status').textContent = error.message; }
}

async function perform(kind, item) {
  if (!item) return;
  $('menu').hidden = true;
  if (['rename', 'folder', 'txt', 'md'].includes(kind)) {
    menuItem = item;
    actionKind = kind;
    $('name-label').textContent = kind === 'rename' ? 'New name' : 'Name';
    $('name').value = kind === 'rename' ? item.name : '';
    $('name-dialog').showModal();
    $('name').select();
    return;
  }
  try {
    const result = await request('action', kind, item.id);
    if (kind === 'copy') {
      $('status').textContent = 'Copied to clipboard.';
      return;
    }
    if (kind === 'paste') {
      children.set(item.id, await request('children', item.id));
      await refresh();
      $('status').textContent = `Pasted ${result} item(s).`;
      return;
    }
    $('status').textContent = '';
    children.clear(); expanded.clear(); selected = null;
    await refresh();
  } catch (error) { $('status').textContent = error.message; }
}

$('name-form').addEventListener('submit', async event => {
  event.preventDefault();
  const name = $('name').value.trim();
  if (!name) return;
  $('name-dialog').close();
  try {
    await request('action', actionKind, menuItem.id, name);
    children.clear(); expanded.clear(); selected = null;
    $('status').textContent = '';
    await refresh();
  } catch (error) { $('status').textContent = error.message; }
});
$('cancel').addEventListener('click', () => $('name-dialog').close());
$('menu').addEventListener('click', event => {
  const kind = event.target.dataset.action;
  if (kind) perform(kind, menuItem);
});
document.addEventListener('click', () => { $('menu').hidden = true; });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') $('menu').hidden = true;
  if (!(event.ctrlKey || event.metaKey) || event.target.closest('input, textarea, select, dialog')) return;
  if (event.key.toLowerCase() === 'v' && selected?.folder) {
    event.preventDefault();
    perform('paste', selected);
  } else if (event.key.toLowerCase() === 'c' && selected?.id) {
    event.preventDefault();
    perform('copy', selected);
  }
});
$('shortcuts').addEventListener('click', async event => {
  const next = event.target.dataset.view;
  if (!next) return;
  view = next;
  document.querySelectorAll('[data-view]').forEach(button => button.classList.toggle('selected', button.dataset.view === view));
  await refresh();
});
$('search').addEventListener('input', () => {
  const query = $('search').value.trim();
  const version = ++searchVersion;
  clearTimeout(searchTimer);
  searchResults = [];
  $('status').textContent = query ? 'Searching allowed locations…' : '';
  render();
  if (!query) { request('search', '').catch(() => {}); return; }
  searchTimer = setTimeout(async () => {
    try {
      const results = await request('search', query);
      if (version !== searchVersion) return;
      searchResults = results;
      $('status').textContent = results.length >= 500 ? 'Showing the first 500 matches. Refine your search.' : results.length + ' matches';
      render();
    } catch (error) {
      if (version === searchVersion) $('status').textContent = error.message;
    }
  }, 350);
});
$('sort').addEventListener('change', render);
$('order').addEventListener('change', render);
refresh();

