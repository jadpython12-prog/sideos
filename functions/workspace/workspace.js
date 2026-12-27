const removeButton = document.getElementById('delete-item');
const renameButton = document.getElementById('rename-item');
const search = document.querySelector('.workspace-search');
const content = document.querySelector('.workspace-content');
const renameDialog = document.getElementById('rename-dialog');
const newName = document.getElementById('new-name');
let items = [];
let groups = [];
let currentGroup = null;
let dialogMode = "rename";
let selectedId = null;
let requestNumber = 0;
const pending = new Map();

function request(action, ...args) {
  return new Promise((resolve, reject) => {
    const requestId = ++requestNumber;
    pending.set(requestId, { resolve, reject });
    window.parent.postMessage({ type: 'workspace-request', requestId, action, args }, '*');
  });
}

window.addEventListener('message', event => {
  if (event.source === window.parent && event.data?.type === 'workspace-ready') {
    update('list');
    return;
  }
  if (event.source !== window.parent || event.data?.type !== 'workspace-response') return;
  const task = pending.get(event.data.requestId);
  if (!task) return;
  pending.delete(event.data.requestId);
  if (event.data.error) task.reject(new Error(event.data.error));
  else task.resolve(event.data.result);
});

async function update(action, ...args) {
  try {
    items = await request(action, ...args);
    renderItems();
  } catch (error) {
    showError(error.message);
  }
}

function showError(message) {
  const notice = document.getElementById('workspace-error');
  notice.textContent = message;
  notice.hidden = false;
}

const iconPaths = {
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  video: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4z"/>',
  app: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 8h18M7 5.5h.01M10 5.5h.01"/>'
};


function fileDetails(item) {
  const extension = item.kind === 'file' && item.name.includes('.') ? item.name.split('.').pop().toLowerCase() : '';
  const groups = {
    code: ['js', 'ts', 'jsx', 'tsx', 'html', 'css', 'py', 'json', 'java', 'cpp', 'c', 'cs', 'rs', 'md'],
    image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'],
    video: ['mp4', 'mkv', 'mov', 'webm', 'avi', 'wmv'],
    app: ['exe', 'msi', 'app', 'dmg', 'apk']
  };
  const kind = item.kind === 'group' ? 'folder' : item.kind === 'folder' ? 'folder' :
    Object.keys(groups).find(group => groups[group].includes(extension)) || 'file';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const unit = item.size ? Math.min(Math.floor(Math.log(item.size) / Math.log(1024)), units.length - 1) : 0;
  const size = item.size == null ? '' : (item.size / 1024 ** unit).toFixed(unit ? 1 : 0) + ' ' + units[unit];
  return { kind, meta: item.kind === 'group' ? 'Group · ' + item.items.length + ' items' : [size, item.kind === 'folder' ? 'Folder' : extension.toUpperCase() || 'File'].filter(Boolean).join(' · ') };
}

function selectPin(id) {
  selectedId = id;
  content.querySelectorAll('.workspace-item').forEach(card => {
    const selected = card.dataset.id === id;
    card.classList.toggle('selected', selected);
    card.setAttribute('aria-pressed', String(selected));
  });
  removeButton.disabled = renameButton.disabled = !id;
}

function renderItems() {
  content.replaceChildren();
  const query = search.value.trim().toLowerCase();
  const group = groups.find(entry => entry.id === currentGroup);
  if (!group) currentGroup = null;
  document.querySelector('.group-header').hidden = !group;
  document.getElementById('group-title').textContent = group?.name || '';
  document.getElementById('create-group').hidden = !!group;
  const visibleItems = group ? group.items : [...groups.map(entry => ({ ...entry, kind: 'group' })), ...items];
  if (!visibleItems.length) {
    const empty = document.createElement('p');
    empty.className = 'workspace-empty';
    empty.textContent = 'Workspace empty :(';
    content.append(empty);
  }
  visibleItems.filter(item => item.name.toLowerCase().includes(query)).forEach(item => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'workspace-item';
    card.dataset.id = item.id;
    card.title = (item.path || item.name) + ' (double-click to open)';
    const details = fileDetails(item);
    const icon = document.createElement('span');
    icon.className = 'card-icon';
    icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + iconPaths[details.kind] + '</svg>';
    const name = document.createElement('span');
    name.className = 'card-name';
    name.textContent = item.name;
    const meta = document.createElement('span');
    meta.className = 'card-meta';
    meta.textContent = details.meta;
    card.append(icon, name, meta);
    card.addEventListener('click', () => selectPin(item.id));
    const open = () => {
      if (item.kind === 'group') {
        currentGroup = item.id; selectedId = null; search.value = ''; renderItems();
      } else if (group) groupAction('open', group.id, item.id);
      else request('open', item.id).catch(error => showError(error.message));
    };
    card.addEventListener('dblclick', open);
    card.addEventListener('keydown', event => {
      if (event.key === 'Enter') { event.preventDefault(); open(); }
    });
    content.append(card);
  });
  selectPin(selectedId);
}


async function groupAction(action, id, value) {
  try {
    groups = await request('groups', action, id, value);
    renderItems();
  } catch (error) { showError(error.message); }
}
async function loadGroups() {
  try { groups = await request('groups', 'list'); renderItems(); }
  catch (error) { showError(error.message); }
}
document.getElementById('create-group').addEventListener('click', () => {
  dialogMode = 'create'; newName.value = ''; renameDialog.showModal(); newName.focus();
});
document.getElementById('group-back').addEventListener('click', () => {
  currentGroup = null; selectedId = null; search.value = ''; renderItems();
});
document.getElementById('upload-file').addEventListener('click', () =>
  currentGroup ? groupAction('choose', currentGroup, 'file') : update('choose', 'file'));
document.getElementById('upload-folder').addEventListener('click', () =>
  currentGroup ? groupAction('choose', currentGroup, 'folder') : update('choose', 'folder'));
removeButton.addEventListener('click', async () => {
  const id = selectedId;
  if (!id) return;
  if (!currentGroup && groups.some(group => group.id === id)) {
    if (!confirm('Remove this group and its pins? Original files will stay on your PC.')) return;
    selectedId = null; await groupAction('remove-group', id);
  } else {
    selectedId = null;
    if (currentGroup) await groupAction('remove', currentGroup, id);
    else await update('remove', id);
  }
});
renameButton.addEventListener('click', () => {
  const group = groups.find(entry => entry.id === selectedId);
  const item = group || groups.find(entry => entry.id === currentGroup)?.items.find(entry => entry.id === selectedId)
    || items.find(entry => entry.id === selectedId);
  if (!item) return;
  dialogMode = 'rename'; newName.value = item.name; renameDialog.showModal(); newName.select();
});
document.getElementById('cancel-rename').addEventListener('click', () => renameDialog.close());
document.getElementById('rename-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = newName.value.trim();
  if (!name) return;
  renameDialog.close();
  if (dialogMode === 'create') groupAction('create', null, name);
  else if (currentGroup) groupAction('rename-item', currentGroup, { id: selectedId, name });
  else if (groups.some(group => group.id === selectedId)) groupAction('rename-group', selectedId, name);
  else update('rename', selectedId, name);
});
search.addEventListener('input', () => { selectedId = null; renderItems(); });
window.addEventListener('message', event => {
  if (event.source === window.parent && event.data?.type === 'workspace-ready') loadGroups();
});
