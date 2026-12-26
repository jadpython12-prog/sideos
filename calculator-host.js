window.addEventListener('message', async event => {
  const frame = document.getElementById('calculator-panel');
  if (event.source !== frame?.contentWindow || event.data?.type !== 'currency-request') return;
  const { requestId, base, quote } = event.data;
  try {
    const result = await window.sideos.currencyRate(base, quote);
    event.source.postMessage({ type: 'currency-response', requestId, result }, '*');
  } catch (error) {
    event.source.postMessage({ type: 'currency-response', requestId, error: error.message }, '*');
  }
});
