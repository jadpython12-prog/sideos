const { net } = require('electron');
const cache = new Map();
async function rate(base, quote) {
  if (!/^[A-Z]{3}$/.test(base) || !/^[A-Z]{3}$/.test(quote)) throw new Error('Invalid currency.');
  if (base === quote) return { rate: 1, date: '' };
  const key = base + quote;
  const saved = cache.get(key);
  if (saved && Date.now() - saved.time < 3600000) return saved.value;
  const response = await net.fetch('https://api.frankfurter.dev/v2/rate/' + base + '/' + quote,
    { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('Exchange rate unavailable.');
  const value = await response.json();
  if (!Number.isFinite(value.rate)) throw new Error('Exchange rate unavailable.');
  cache.set(key, { time: Date.now(), value });
  return value;
}
module.exports = { rate };
