const $ = id => document.getElementById(id);
let expression = '';
let memory = 0;
let completed = false;
function evaluate(text) {
  const tokens = text.match(/(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?|[+*/%()-]/gi) || [];
  if (tokens.join('') !== text) throw new Error('Invalid expression');
  let i = 0;
  function primary() {
    if (tokens[i] === '-') { i++; return -primary(); }
    if (tokens[i] === '(') {
      i++; const value = sum();
      if (tokens[i++] !== ')') throw new Error('Invalid expression');
      return value;
    }
    const token = tokens[i++];
    if (!token || !/^(?:\d|\.)/.test(token)) throw new Error('Invalid number');
    let value = Number(token);
    while (tokens[i] === '%') { i++; value /= 100; }
    return value;
  }
  function product() {
    let value = primary();
    while (['*', '/'].includes(tokens[i])) {
      const op = tokens[i++], right = primary();
      value = op === '*' ? value * right : value / right;
    }
    return value;
  }
  function sum() {
    let value = product();
    while (['+', '-'].includes(tokens[i])) {
      const op = tokens[i++], right = product();
      value = op === '+' ? value + right : value - right;
    }
    return value;
  }
  const result = sum();
  if (i !== tokens.length || !Number.isFinite(result)) throw new Error('Invalid result');
  return Number(result.toPrecision(14));
}
function key(value) {
  if (completed && /^[0-9.(]$/.test(value)) expression = '';
  completed = false;
  $('history').textContent = memory ? 'M' : '';
  if (value === 'clear') expression = '';
  else if (value === 'back') expression = expression.slice(0, -1);
  else if (value === '=') {
    try {
      const previous = expression;
      expression = String(evaluate(expression));
      $('history').textContent = previous.replaceAll('*', '×').replaceAll('/', '÷') + ' =';
      completed = true;
    }
    catch { $('display').textContent = 'Error'; expression = ''; return; }
  } else if (['mc', 'mr', 'm+', 'm-', 'sqrt', 'square', 'sign', 'inverse', 'pi'].includes(value)) {
    try {
      if (value === 'mc') memory = 0;
      else if (value === 'mr') expression = String(memory);
      else if (value === 'pi') expression = String(Math.PI);
      else {
        const n = evaluate(expression || '0');
        if (value === 'm+') memory += n;
        if (value === 'm-') memory -= n;
        if (value === 'sqrt') expression = String(Math.sqrt(n));
        if (value === 'square') expression = String(n * n);
        if (value === 'sign') expression = String(-n);
        if (value === 'inverse') expression = String(1 / n);
      }
      if (/NaN|Infinity/.test(expression)) throw new Error('Invalid result');
      $('history').textContent = memory ? 'M' : '';
    } catch { $('display').textContent = 'Error'; expression = ''; return; }
  } else if (expression.length < 100) expression += value;
  $('display').textContent = expression.replaceAll('*', '×').replaceAll('/', '÷') || '0';
}
$('keys').addEventListener('click', event => { if (event.target.dataset.key) key(event.target.dataset.key); });
document.addEventListener('keydown', event => {
  if ($('basic').hidden || /INPUT|SELECT|BUTTON/.test(event.target.tagName) && event.target.tagName !== 'BUTTON') return;
  const value = event.key === 'Enter' ? '=' : event.key === 'Backspace' ? 'back' : event.key === 'Escape' ? 'clear' : event.key;
  if (/^[0-9+*/%().-]$/.test(value) || ['=', 'back', 'clear'].includes(value)) { event.preventDefault(); key(value); }
});
function mode(convert) {
  $('basic').hidden = convert;
  $('converter').hidden = !convert;
  $('basic-tab').classList.toggle('selected', !convert);
  $('convert-tab').classList.toggle('selected', convert);
}
$('basic-tab').onclick = () => mode(false);
$('convert-tab').onclick = () => mode(true);
const units = {
  Length: { Meter: 1, Kilometer: 1000, Centimeter: .01, Millimeter: .001, Mile: 1609.344, Yard: .9144, Foot: .3048, Inch: .0254 },
  Weight: { Kilogram: 1, Gram: .001, Milligram: .000001, Pound: .45359237, Ounce: .028349523125, Stone: 6.35029318, Tonne: 1000 },
  Temperature: { Celsius: 1, Fahrenheit: 1, Kelvin: 1 },
  Volume: { Liter: 1, Milliliter: .001, 'US gallon': 3.785411784, 'UK gallon': 4.54609, 'US cup': .2365882365 },
  Area: { 'Square meter': 1, 'Square kilometer': 1e6, 'Square foot': .09290304, Acre: 4046.8564224, Hectare: 10000 },
  Speed: { 'Meters per second': 1, 'Kilometers per hour': 1 / 3.6, 'Miles per hour': .44704, Knot: .514444 },
  Time: { Second: 1, Minute: 60, Hour: 3600, Day: 86400, Week: 604800 },
  Storage: { Byte: 1, KB: 1000, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1048576, GiB: 1073741824 },
  Currency: Object.fromEntries('USD EUR GBP JPY CAD AUD CHF INR PLN SEK NOK DKK AED SAR TRY BRL MXN ZAR KRW CNY HKD SGD NZD THB IDR PHP ILS'.split(' ').map(code => [code, 1]))
};
const currencyRegions = {
  USD: 'US', EUR: 'EU', GBP: 'GB', JPY: 'JP', CAD: 'CA', AUD: 'AU',
  CHF: 'CH', INR: 'IN', PLN: 'PL', SEK: 'SE', NOK: 'NO', DKK: 'DK',
  AED: 'AE', SAR: 'SA', TRY: 'TR', BRL: 'BR', MXN: 'MX', ZAR: 'ZA',
  KRW: 'KR', CNY: 'CN', HKD: 'HK', SGD: 'SG', NZD: 'NZ', THB: 'TH',
  IDR: 'ID', PHP: 'PH', ILS: 'IL'
};
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
function unitLabel(name) {
  const region = currencyRegions[name];
  if (!region) return name;
  const country = name === 'EUR' ? 'Euro area' : regionNames.of(region);
  return name + ' — ' + country;
}
for (const name of Object.keys(units)) $('category').add(new Option(name, name));
function fill() {
  const names = Object.keys(units[$('category').value]);
  for (const id of ['from', 'to']) {
    $(id).replaceChildren(...names.map(name => new Option(
      $('category').value === 'Currency' ? unitLabel(name) : name, name)));
  }
  if (names.length > 1) $('to').selectedIndex = 1;
  convert();
}
let sequence = 0;
const pending = new Map();
window.addEventListener('message', event => {
  if (event.source !== parent || event.data?.type !== 'currency-response') return;
  const task = pending.get(event.data.requestId);
  if (!task) return;
  pending.delete(event.data.requestId);
  if (event.data.error) task.reject(new Error(event.data.error)); else task.resolve(event.data.result);
});
function rate(base, quote) {
  return new Promise((resolve, reject) => {
    const requestId = ++sequence;
    pending.set(requestId, { resolve, reject });
    parent.postMessage({ type: 'currency-request', requestId, base, quote }, '*');
  });
}
let version = 0, timer;
function convert() {
  const current = ++version;
  clearTimeout(timer);
  const category = $('category').value, from = $('from').value, to = $('to').value;
  const amount = Number($('amount').value);
  $('rate-note').textContent = '';
  if (!$('amount').value || !Number.isFinite(amount)) { $('result').textContent = ''; return; }
  const display = value => { $('result').textContent = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 12 }).format(value) + ' ' + to; };
  if (category === 'Currency') {
    $('result').textContent = 'Loading rate…';
    timer = setTimeout(async () => {
      try {
        const data = await rate(from, to);
        if (current !== version) return;
        display(amount * data.rate);
        $('rate-note').textContent = data.date ? 'Reference rate · ' + data.date + ' · Frankfurter' : 'Same currency';
      } catch {
        if (current === version) { $('result').textContent = 'Rate unavailable'; $('rate-note').textContent = 'Check your internet connection.'; }
      }
    }, 350);
  } else if (category === 'Temperature') {
    const c = from === 'Fahrenheit' ? (amount - 32) * 5 / 9 : from === 'Kelvin' ? amount - 273.15 : amount;
    display(to === 'Fahrenheit' ? c * 9 / 5 + 32 : to === 'Kelvin' ? c + 273.15 : c);
  } else display(amount * units[category][from] / units[category][to]);
}
$('category').onchange = fill;
for (const id of ['from', 'to', 'amount']) $(id).addEventListener(id === 'amount' ? 'input' : 'change', convert);
$('swap').onclick = () => { const from = $('from').value; $('from').value = $('to').value; $('to').value = from; convert(); };
fill();
