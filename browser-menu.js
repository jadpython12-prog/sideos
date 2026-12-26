document.getElementById('normal').addEventListener('click', () => window.tabMenu.choose('normal'));
document.getElementById('private').addEventListener('click', () => window.tabMenu.choose('private'));
document.getElementById('tor').addEventListener('click', () => window.tabMenu.choose('tor'));
document.addEventListener('keydown', event => { if (event.key === 'Escape') window.tabMenu.choose('close'); });
