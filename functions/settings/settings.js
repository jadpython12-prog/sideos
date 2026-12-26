const categories = [
  ['System', 'Opens System > About', 'about', '<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>'],
  ['Display', 'Resolution and brightness', 'display', '<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>'],
  ['Sound', 'Input and output devices', 'sound', '<path d="M3 9h4l5-4v14l-5-4H3zM16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"/>'],
  ['Bluetooth & devices', 'Devices, mouse and printers', 'bluetooth', '<path d="m7 7 10 10-5 4V3l5 4L7 17"/>'],
  ['Personalization', 'Background and colors', 'personalization', '<path d="M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-4c-2-1 0-4 3-4h3A9 9 0 0 0 12 3z"/>'],
  ['Themes', 'Windows themes', 'themes', '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15l6-6 5 5 3-3 4 4"/>'],
  ['Apps', 'Installed and default apps', 'appsfeatures', '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'],
  ['Accounts', 'Your account information', 'yourinfo', '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'],
  ['Time & language', 'Date, region and language', 'dateandtime', '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/>'],
  ['Gaming', 'Game Bar and Game Mode', 'gaming-gamebar', '<path d="M7 8h10c3 0 5 10 3 11-2 2-5-3-7-3h-2c-2 0-5 5-7 3C2 18 4 8 7 8zM7 11v4m-2-2h4m7-1h.1m3 2h.1"/>'],
  ['Accessibility', 'Vision, hearing and interaction', 'easeofaccess', '<circle cx="12" cy="4" r="2"/><path d="M3 9h18m-9 0v5m0 0-5 7m5-7 5 7"/>']
];

const extraIcons = {
  disk: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 14h18m-5 3h2"/>',
  power: '<path d="M12 2v10M6 5a9 9 0 1 0 12 0"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12h4"/>',
  display: '<rect x="3" y="3" width="18" height="14" rx="2"/><path d="M8 21h8m-4-4v4"/>',
  apps: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  mouse: '<rect x="7" y="2" width="10" height="20" rx="5"/><path d="M12 5v4"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h1m4 0h1m4 0h1M7 15h10"/>',
  device: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="12" cy="12" r="3"/>',
  sound: '<path d="M3 9h4l5-4v14l-5-4H3zM16 9a5 5 0 0 1 0 6"/>'
};
const extraCategories = [["Storage","Drive space and storage usage","storagesense","disk"],["Disks & volumes","Manage storage volumes","disksandvolumes","disk"],["Power & sleep","Screen and sleep options","powersleep","power"],["Notifications","App and system alerts","notifications","bell"],["Graphics","Graphics preferences","display-advancedgraphics","display"],["Multitasking","Snap and window options","multitasking","display"],["Taskbar","Taskbar appearance","taskbar","display"],["Default apps","File and link defaults","defaultapps","apps"],["Startup apps","Apps that start with Windows","startupapps","apps"],["Mouse & touchpad","Pointer settings","mousetouchpad","mouse"],["Keyboard & typing","Typing preferences","typing","keyboard"],["Printers & scanners","Printer settings","printers","device"],["Camera","Camera settings","camera","device"],["Fonts","Installed typefaces","fonts","keyboard"],["Game Mode","Gaming performance options","gaming-gamemode","apps"],["Volume mixer","Per-app audio levels","apps-volume","sound"]];
categories.push(...extraCategories.map(([name, description, page, icon]) => [name, description, page, extraIcons[icon]]));
for (const [title, description, page, icon] of categories) {
  const button = document.createElement('button');
  button.type = 'button';
  const svg = document.createElement('span');
  svg.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + icon + '</svg>';
  const text = document.createElement('span');
  const name = document.createElement('strong');
  name.textContent = title;
  const detail = document.createElement('small');
  detail.textContent = description;
  text.append(name, detail);
  button.append(svg, text);
  button.addEventListener('click', () => parent.postMessage({ type: 'settings-open', page }, '*'));
  document.getElementById('categories').append(button);
}
window.addEventListener('message', event => {
  if (event.source === parent && event.data?.type === 'settings-error') {
    document.getElementById('status').textContent = event.data.message;
  }
});


