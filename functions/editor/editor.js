const editor = document.getElementById('editor');
const search = document.getElementById('find');
const openFile = document.getElementById('open-file');
const saveDialog = document.getElementById('save-dialog');
const replaceDialog = document.getElementById('replace-dialog');
const filename = document.getElementById('filename');
const findText = document.getElementById('find-text');
const replaceText = document.getElementById('replace-text');
let currentName = 'untitled.txt';

let fileHandle = null;
let savedInHost = false;

function requestHostSave(saveAs) {
  window.parent.postMessage({
    type: 'editor-save',
    saveAs,
    name: currentName,
    text: editor.value
  }, '*');
}

window.addEventListener('message', event => {
  if (event.source !== window.parent || event.data?.type !== 'editor-save-result') return;
  if (event.data.status === 'saved') {
    currentName = event.data.name;
    savedInHost = true;
  } else if (event.data.status === 'unavailable') {
    filename.value = currentName;
    saveDialog.showModal();
    filename.select();
  } else if (event.data.status === 'error') {
    alert('Could not save the file: ' + event.data.message);
  }
});

function download() {
  const blob = new Blob([editor.value], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = currentName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function writeFile(handle) {
  const writable = await handle.createWritable();
  await writable.write(editor.value);
  await writable.close();
}

async function saveAs() {
  if (window.parent !== window) { requestHostSave(true); return; }
  if (typeof window.showSaveFilePicker === 'function') {
    try {
      const handle = await window.showSaveFilePicker({ suggestedName: currentName });
      await writeFile(handle);
      fileHandle = handle;
      currentName = handle.name;
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
      if (error.name !== 'SecurityError' && error.name !== 'NotAllowedError') {
        alert('Could not save the file: ' + error.message);
        return;
      }
    }
  }
  // Browsers without native picker access use the download fallback.
  filename.value = currentName;
  saveDialog.showModal();
  filename.select();
}

document.getElementById('save-as').addEventListener('click', saveAs);
document.getElementById('save').addEventListener('click', async () => {
  if (window.parent !== window) { requestHostSave(!savedInHost); return; }
  if (!fileHandle) {
    await saveAs();
    return;
  }
  try {
    await writeFile(fileHandle);
  } catch (error) {
    if (error.name !== 'AbortError') alert('Could not save the file: ' + error.message);
  }
});
document.getElementById('save-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!filename.value.trim()) return;
  currentName = filename.value.trim();
  saveDialog.close();
  download();
});

document.getElementById('open').addEventListener('click', () => openFile.click());
openFile.addEventListener('change', async () => {
  const file = openFile.files[0];
  if (!file) return;
  if (editor.value && !window.confirm('Replace the current editor contents?')) {
    openFile.value = '';
    return;
  }
  editor.value = await file.text();
  currentName = file.name;
  fileHandle = null;
  savedInHost = false;
  openFile.value = '';
});

function findNext() {
  const query = search.value;
  if (!query) return;
  let index = editor.value.indexOf(query, editor.selectionEnd);
  if (index < 0) index = editor.value.indexOf(query);
  if (index < 0) {
    search.setCustomValidity('No match found');
    search.reportValidity();
    return;
  }
  search.setCustomValidity('');
  editor.focus();
  editor.setSelectionRange(index, index + query.length);
}

search.addEventListener('input', () => search.setCustomValidity(''));
search.addEventListener('keydown', event => {
  if (event.key === 'Enter') findNext();
});
document.getElementById('find-next').addEventListener('click', findNext);

document.getElementById('replace').addEventListener('click', () => {
  findText.value = search.value;
  replaceText.value = '';
  replaceDialog.showModal();
  findText.focus();
});
document.getElementById('replace-form').addEventListener('submit', event => {
  event.preventDefault();
  if (!findText.value) return;
  editor.value = editor.value.split(findText.value).join(replaceText.value);
  replaceDialog.close();
});
document.querySelectorAll('.cancel').forEach(button => {
  button.addEventListener('click', () => button.closest('dialog').close());
});


