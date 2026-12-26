const { net } = require('electron');
async function steam(query = '') {
  const term = String(query).trim().slice(0, 100);
  const url = term
    ? 'https://store.steampowered.com/api/storesearch/?l=english&term=' + encodeURIComponent(term)
    : 'https://store.steampowered.com/api/featuredcategories/?l=english';
  const response = await net.fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('Steam catalog is unavailable.');
  const data = await response.json();
  const rows = term ? data.items || [] : data.top_sellers?.items || data.new_releases?.items || [];
  return rows.filter(item => Number.isSafeInteger(Number(item.id)) && Number(item.id) > 0).map(item => ({
    id: Number(item.id), name: item.name, image: item.header_image || item.large_capsule_image || item.tiny_image || ''
  }));
}
module.exports = { steam };
