const vmPath = document.getElementById('vm-path');
const vmStatus = document.getElementById('vm-status');
let vmFile = null;
function showVM(file) { vmFile = file; vmPath.textContent = file || 'No VM selected.'; }
async function launchVM() {
  vmStatus.textContent = 'Starting VM…';
  try { await window.sideos.vm.launch(); vmStatus.textContent = 'VM started in VirtualBox.'; }
  catch (error) { vmStatus.textContent = error.message; }
}
window.openVirtualOS = async () => {
  try {
    showVM(await window.sideos.vm.selected());
    if (vmFile) await launchVM();
    else { vmStatus.textContent = 'Search for virtual machines.'; startVMSearch(); }
  } catch (error) { vmStatus.textContent = error.message; }
};
function startVMSearch() {
  const results = document.getElementById('vm-results');
  results.replaceChildren();
  vmStatus.textContent = 'Searching accessible drives…';
  document.getElementById('vm-stop').hidden = false;
  window.sideos.vm.search().catch(error => { vmStatus.textContent = error.message; });
}
window.sideos.vm.onSearch(({ type, file }) => {
  const results = document.getElementById('vm-results');
  if (type === 'found') {
    const button = document.createElement('button');
    button.textContent = file;
    button.addEventListener('click', async () => {
      try {
        showVM(await window.sideos.vm.select(file));
        await window.sideos.vm.stopSearch();
        document.getElementById('vm-stop').hidden = true;
        vmStatus.textContent = 'VM selected.';
      } catch (error) { vmStatus.textContent = error.message; }
    });
    results.append(button);
  } else if (type === 'done') {
    document.getElementById('vm-stop').hidden = true;
    vmStatus.textContent = results.children.length ? 'Select a VM.' : 'No .vbox files found on accessible drives.';
  }
});
document.getElementById('vm-search').onclick = startVMSearch;
document.getElementById('vm-stop').onclick = async () => {
  await window.sideos.vm.stopSearch();
  document.getElementById('vm-stop').hidden = true;
  vmStatus.textContent = 'Search stopped.';
};
window.stopVirtualOSSearch = () => {
  if (!document.getElementById('vm-stop').hidden) {
    window.sideos.vm.stopSearch().catch(() => {});
    document.getElementById('vm-stop').hidden = true;
  }
};
document.getElementById('vm-choose').onclick = async () => {
  try { showVM(await window.sideos.vm.choose()); vmStatus.textContent = ''; }
  catch (error) { vmStatus.textContent = error.message; }
};
document.getElementById('vm-launch').onclick = launchVM;
