const $ = id => document.getElementById(id);
let items = [];
let filter = 'All';
let loaded = false;
let loading = false;
let contextItem;
const pending = new Map();
let sequence = 0;
const thumbnails = new Map();
async function refreshMedia() {
  if (loading) return;
  loading = true;
  if (!loaded) $('status').textContent = 'Loading media…';
  try {
    const next = await request('list');
    if (!loaded || JSON.stringify(next) !== JSON.stringify(items)) {
      items = next;
      const current = new Set(items.map(item => item.id));
      for (const id of thumbnails.keys()) if (!current.has(id)) thumbnails.delete(id);
      loaded = true;
      render();
    }
  } catch (error) { $('status').textContent = error.message; }
  finally { loading = false; }
}

function request(action, ...args) {
  return new Promise((resolve, reject) => {
    const requestId = ++sequence;
    pending.set(requestId, { resolve, reject });
    parent.postMessage({ type: 'media-request', requestId, action, args }, '*');
  });
}

window.addEventListener('message', async event => {
  if (event.source !== parent) return;
  const message = event.data;
  if (message?.type === 'media-response') {
    const task = pending.get(message.requestId);
    if (!task) return;
    pending.delete(message.requestId);
    if (message.error) task.reject(new Error(message.error)); else task.resolve(message.result);
  } else if (message?.type === 'media-active') {
    refreshMedia();
  } else if (message?.type === 'media-idle') {
    $('preview-content').querySelector('video')?.pause();
    closePreview();
  }
});

function duration(seconds) {
  if (!Number.isFinite(seconds)) return '';
  const n = Math.floor(seconds);
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
}

async function loadThumb(tile, item) {
  if (thumbnails.has(item.id)) {
    const cached = thumbnails.get(item.id);
    addThumb(tile, item, cached.url, cached.duration);
    return;
  }
  let url = null;
  let length = '';
  try { url = await request('thumbnail', item.id); } catch {}
  if (item.kind === 'image' && !url) url = item.url;
  if (item.kind === 'video') {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    await new Promise(resolve => {
      const finish = () => resolve();
      video.addEventListener('loadedmetadata', () => {
        length = duration(video.duration);
        if (!url && Number.isFinite(video.duration) && video.duration > 0) {
          video.currentTime = Math.min(1, video.duration / 2);
        } else finish();
      }, { once: true });
      video.addEventListener('seeked', () => {
        if (!url && video.videoWidth) {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = 360;
            canvas.height = Math.round(360 * video.videoHeight / video.videoWidth);
            canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
            url = canvas.toDataURL('image/jpeg');
          } catch {}
        }
        finish();
      }, { once: true });
      video.addEventListener('error', finish, { once: true });
      video.src = item.url;
      setTimeout(finish, 8000);
    });
    video.removeAttribute('src');
    video.load();
  }
  thumbnails.set(item.id, { url, duration: length });
  addThumb(tile, item, url, length);
}

function addThumb(tile, item, url, length) {
  const box = tile.querySelector('.thumb');
  if (url) {
    const img = document.createElement('img');
    img.src = url;
    img.alt = '';
    box.prepend(img);
  }
  if (item.kind === 'video') {
    const play = document.createElement('span');
    play.className = 'play';
    play.textContent = '▶';
    box.append(play);
    if (length) {
      const time = document.createElement('span');
      time.className = 'duration';
      time.textContent = length;
      box.append(time);
    }
  }
}

const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    observer.unobserve(entry.target);
    loadThumb(entry.target, entry.target.mediaItem);
  });
}, { rootMargin: '150px' });

function render() {
  observer.disconnect();
  $('gallery').replaceChildren();
  const key = $('sort').value;
  const query = $('media-search').value.trim().toLowerCase();
  const visible = items.filter(item =>
    item.name.toLowerCase().includes(query) &&
    (filter === 'All' || (filter === 'Images' ? item.kind === 'image' : item.kind === 'video')));
  visible.sort((a, b) => key === 'name' ? a.name.localeCompare(b.name) : b[key] - a[key]);
  $('status').textContent = visible.length ? '' : 'No media found.';
  visible.forEach(item => {
    const tile = document.createElement('button');
    tile.className = 'tile';
    tile.mediaItem = item;
    const thumb = document.createElement('div');
    thumb.className = 'thumb';
    const caption = document.createElement('span');
    caption.className = 'caption';
    caption.textContent = item.name;
    tile.append(thumb, caption);
    tile.addEventListener('click', () => preview(item));
    tile.addEventListener('contextmenu', event => {
      event.preventDefault();
      contextItem = item;
      $('menu').hidden = false;
      $('menu').style.left = Math.max(0, Math.min(event.clientX, innerWidth - 180)) + 'px';
      $('menu').style.top = Math.max(0, Math.min(event.clientY, innerHeight - 130)) + 'px';
    });
    $('gallery').append(tile);
    observer.observe(tile);
  });
}

function preview(item) {
  const media = document.createElement(item.kind === 'image' ? 'img' : 'video');
  media.src = item.url;
  if (item.kind === 'video') { media.controls = true; media.autoplay = true; }
  else media.alt = item.name;
  $('preview-content').replaceChildren(media);
  $('preview').hidden = false;
}

function closePreview() {
  $('preview-content').replaceChildren();
  $('preview').hidden = true;
}
$('close-preview').addEventListener('click', closePreview);
document.querySelector('nav').addEventListener('click', event => {
  if (!event.target.dataset.filter) return;
  filter = event.target.dataset.filter;
  document.querySelectorAll('[data-filter]').forEach(button => button.classList.toggle('selected', button.dataset.filter === filter));
  render();
});
$('sort').addEventListener('change', render);
$('menu').addEventListener('click', async event => {
  const kind = event.target.dataset.action;
  if (!kind || !contextItem) return;
  const item = contextItem;
  $('menu').hidden = true;
  try {
    const removed = await request('action', kind, item.id);
    if (kind === 'copy') $('status').textContent = 'Copied to clipboard.';
    if (removed) {
      items = items.filter(entry => entry.id !== item.id);
      thumbnails.delete(item.id);
      render();
    }
  } catch (error) { $('status').textContent = error.message; }
});
document.addEventListener('click', () => { $('menu').hidden = true; });
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') { $('menu').hidden = true; closePreview(); }
});


$('media-search').addEventListener('input', render);
