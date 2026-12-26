const os = require('node:os');
const fs = require('node:fs/promises');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const exec = promisify(execFile);

let previousCpu;
let cached = { processes: [], gpu: null };
let lastRefresh = 0;
let refreshing;

function cpuTimes() {
  return os.cpus().reduce((sum, cpu) => {
    sum.idle += cpu.times.idle;
    sum.total += Object.values(cpu.times).reduce((a, b) => a + b, 0);
    return sum;
  }, { idle: 0, total: 0 });
}

async function refreshWindows() {
  if (process.platform !== 'win32') return;
  const script = [
    '$ErrorActionPreference = "SilentlyContinue"',
    '$procs = @(Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 5 | ForEach-Object { @{name=$_.ProcessName; bytes=$_.WorkingSet64} })',
    '$gpu = $null',
    'try { $name = (Get-CimInstance Win32_VideoController | Select-Object -First 1).Name; $samples = (Get-Counter "\\GPU Engine(*)\\Utilization Percentage" -ErrorAction Stop).CounterSamples; $engines = @($samples | Where-Object { $_.InstanceName -match "engtype_3D" }); $percent = if ($engines.Count) { [Math]::Min(100, ($engines | Measure-Object CookedValue -Sum).Sum) } else { $null }; $mem = (Get-Counter "\\GPU Adapter Memory(*)\\Dedicated Usage").CounterSamples | Measure-Object CookedValue -Sum; $gpu = @{name=$name; percent=$percent; memory=$mem.Sum} } catch {}',
    '@{processes=$procs; gpu=$gpu} | ConvertTo-Json -Depth 4 -Compress'
  ].join('; ');
  try {
    const { stdout } = await exec('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      timeout: 12000, windowsHide: true, maxBuffer: 1024 * 1024
    });
    cached = JSON.parse(stdout.trim());
  } catch {
    cached = { processes: [], gpu: null };
  }
}

async function sample() {
  const now = cpuTimes();
  const total = previousCpu ? now.total - previousCpu.total : 0;
  const idle = previousCpu ? now.idle - previousCpu.idle : 0;
  const cpu = total > 0 ? Math.max(0, Math.min(100, 100 * (1 - idle / total))) : 0;
  previousCpu = now;
  const root = process.platform === 'win32' ? (process.env.SystemDrive || 'C:') + '\\' : '/';
  let disk = null;
  try {
    const stat = await fs.statfs(root);
    const bytes = stat.blocks * stat.bsize;
    disk = { name: root, total: bytes, used: bytes - stat.bfree * stat.bsize };
  } catch {}
  if (!refreshing && Date.now() - lastRefresh > 8000) {
    lastRefresh = Date.now();
    refreshing = refreshWindows().finally(() => { refreshing = null; });
  }
  return {
    cpu, cpuName: os.cpus()[0]?.model || 'Unknown', cores: os.cpus().length,
    ram: { total: os.totalmem(), used: os.totalmem() - os.freemem() },
    disk, gpu: cached.gpu, processes: cached.processes || [], uptime: os.uptime()
  };
}

module.exports = { sample };
