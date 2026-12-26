const { spawn } = require('node:child_process');
const { createHash } = require('node:crypto');
const { createReadStream } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');

class SecurityScanError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'SecurityScanError';
    this.code = code;
  }
}

function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('error', error => {
      if (error.code === 'ENOENT') {
        reject(new SecurityScanError('FILE_NOT_FOUND', 'The selected file or folder was not found.'));
      } else {
        reject(new SecurityScanError('HASH_FAILED', `Could not hash the selected file: ${error.message}`));
      }
    });
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function hashFolder(folderPath) {
  const files = [];

  async function visit(directoryPath) {
    let entries;
    try {
      entries = await fs.readdir(directoryPath, { withFileTypes: true });
    } catch (error) {
      if (error.code === 'ENOENT') {
        throw new SecurityScanError('FILE_NOT_FOUND', 'The selected file or folder was not found.');
      }
      throw new SecurityScanError('HASH_FAILED', `Could not read the selected folder: ${error.message}`);
    }

    for (const entry of entries) {
      const filePath = path.join(directoryPath, entry.name);
      if (entry.isDirectory()) {
        await visit(filePath);
      } else if (entry.isFile()) {
        files.push({
          name: path.relative(folderPath, filePath),
          sha256: await hashFile(filePath)
        });
      }
    }
  }

  await visit(folderPath);
  return files;
}

function runDefenderScan(scanType, scanPath) {
  if (scanType !== 'FullScan' && scanType !== 'CustomScan') {
    throw new TypeError('Unsupported Windows Defender scan type.');
  }
  if (scanType === 'CustomScan' && typeof scanPath !== 'string') {
    throw new TypeError('A file or folder path is required for a custom scan.');
  }

  const pathSetup = scanType === 'CustomScan'
    ? `$scanPath = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String('${Buffer.from(scanPath, 'utf8').toString('base64')}'))`
    : '';
  const scanCommand = scanType === 'FullScan'
    ? 'Start-MpScan -ScanType FullScan -ErrorAction Stop'
    : 'if (-not (Test-Path -LiteralPath $scanPath)) { [Console]::Out.WriteLine("SIDOS_FILE_NOT_FOUND"); exit 22 }; Start-MpScan -ScanType CustomScan -ScanPath $scanPath -ErrorAction Stop';
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Import-Module Defender -ErrorAction SilentlyContinue',
    'if (-not (Get-Command -Name Start-MpScan -ErrorAction SilentlyContinue)) { [Console]::Out.WriteLine("SIDOS_DEFENDER_UNAVAILABLE"); exit 21 }',
    pathSetup,
    'try {',
    `  ${scanCommand}`,
    '} catch {',
    '  $errorBytes = [System.Text.Encoding]::UTF8.GetBytes($_.Exception.Message)',
    '  [Console]::Out.WriteLine("SIDOS_SCAN_FAILED:" + [System.Convert]::ToBase64String($errorBytes))',
    '  exit 1',
    '}'
  ].filter(Boolean).join('\n');
  const encodedScript = Buffer.from(script, 'utf16le').toString('base64');

  return new Promise((resolve, reject) => {
    const process = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-EncodedCommand',
      encodedScript
    ], { windowsHide: true });
    let output = '';

    process.stdout.setEncoding('utf8');
    process.stderr.resume();
    process.stdout.on('data', chunk => {
      if (output.length < 16384) output += chunk;
    });
    process.once('error', error => {
      if (error.code === 'ENOENT') {
        reject(new SecurityScanError('DEFENDER_UNAVAILABLE', 'Windows Defender PowerShell tools are unavailable.'));
      } else {
        reject(error);
      }
    });
    process.once('close', (code, signal) => {
      if (output.includes('SIDOS_DEFENDER_UNAVAILABLE')) {
        reject(new SecurityScanError('DEFENDER_UNAVAILABLE', 'Windows Defender PowerShell tools are unavailable.'));
      } else if (output.includes('SIDOS_FILE_NOT_FOUND')) {
        reject(new SecurityScanError('FILE_NOT_FOUND', 'The selected file or folder was not found.'));
      } else if (signal) {
        reject(new SecurityScanError('SCAN_CANCELLED', 'The Defender scan was cancelled.'));
      } else if (code === 0) {
        resolve();
      } else {
        const failure = output.match(/SIDOS_SCAN_FAILED:([A-Za-z0-9+/=]+)/);
        const detail = failure ? Buffer.from(failure[1], 'base64').toString('utf8') : '';
        const message = /access is denied|administrator|elevation/i.test(detail)
          ? 'Windows Defender denied the scan. Quit SideOS and relaunch it as administrator.'
          : detail
            ? `Windows Defender could not complete the scan: ${detail}`
            : 'Windows Defender could not complete the scan. See the app log for PowerShell details.';
        reject(new SecurityScanError('SCAN_FAILED', message));
      }
    });
  });
}

module.exports = { SecurityScanError, hashFile, hashFolder, runDefenderScan };
