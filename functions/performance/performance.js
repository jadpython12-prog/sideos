const history = [];
const $ = id => document.getElementById(id);
let active = false;
let busy = false;

function color(percent) {
  return percent >= 90 ? '#ef5656' : percent >= 75 ? '#f49a45' : percent >= 50 ? '#e5c34b' : '#49c98b';
}

function gb(bytes) {
  return (bytes / 1024 ** 3).toFixed(1);
}

function bar(id, percent) {
  $(id).style.width = Math.max(0, Math.min(100, percent || 0)) + '%';
  $(id).style.background = color(percent || 0);
}

function draw(canvas, series, limit = 60) {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (!width || !height) return;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  ctx.strokeStyle = '#34353c';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const y = height * i / 4;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
  }
  series.forEach(({ key, stroke }) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    history.forEach((point, index) => {
      const x = width * index / (limit - 1);
      const y = height - height * point[key] / 100;
      if (index === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  });
}

function update(data) {
  const ramPercent = 100 * data.ram.used / data.ram.total;
  $('cpu').textContent = Math.round(data.cpu) + '%';
  $('cpu').style.color = color(data.cpu);
  $('cpu-name').textContent = data.cpuName + ' · ' + data.cores + ' logical cores';
  $('ram').textContent = gb(data.ram.used) + ' / ' + gb(data.ram.total) + ' GB';
  bar('ram-bar', ramPercent);

  const gpu = data.gpu;
  $('gpu').textContent = gpu?.percent != null ? Math.round(gpu.percent) + '%' : '—';
  $('gpu-name').textContent = gpu?.name || 'GPU data unavailable';
  $('vram').textContent = gpu?.memory != null ? gb(gpu.memory) + ' GB dedicated usage' : '';
  bar('gpu-bar', gpu?.percent);

  if (data.disk) {
    $('disk').textContent = gb(data.disk.used) + ' / ' + gb(data.disk.total) + ' GB';
    $('disk-name').textContent = data.disk.name;
    bar('disk-bar', 100 * data.disk.used / data.disk.total);
  } else {
    $('disk').textContent = '—';
    $('disk-name').textContent = 'Disk data unavailable';
  }

  history.push({ cpu: data.cpu, ram: ramPercent });
  if (history.length > 60) history.shift();
  draw($('spark'), [{ key: 'cpu', stroke: color(data.cpu) }]);
  draw($('live'), [{ key: 'cpu', stroke: '#5da9ff' }, { key: 'ram', stroke: '#b295ff' }]);

  const list = $('process-list');
  list.replaceChildren();
  if (!data.processes.length) list.textContent = 'Process data unavailable';
  data.processes.forEach(process => {
    const row = document.createElement('div');
    row.className = 'process-row';
    const name = document.createElement('span');
    const size = document.createElement('span');
    name.textContent = process.name;
    size.textContent = Math.round(process.bytes / 1024 ** 2) + ' MB';
    row.append(name, size);
    list.append(row);
  });

  const minutes = Math.floor(data.uptime / 60);
  $('uptime').textContent = Math.floor(minutes / 1440) + 'd ' + Math.floor(minutes % 1440 / 60) + 'h ' + minutes % 60 + 'm';
}

function poll() {
  if (active && !busy) {
    busy = true;
    window.parent.postMessage({ type: 'performance-request' }, '*');
  }
}

window.addEventListener('message', event => {
  if (event.source !== window.parent) return;
  if (event.data?.type === 'performance-active') { active = true; poll(); }
  if (event.data?.type === 'performance-idle') active = false;
  if (event.data?.type === 'performance-data') { busy = false; update(event.data.data); }
  if (event.data?.type === 'performance-error') { busy = false; $('process-list').textContent = event.data.message; }
});
setInterval(poll, 2000);
