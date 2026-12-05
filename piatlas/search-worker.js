const LIMIT = 10_000_000;
let dataset;
let controller;

async function loadDigits() {
  const response = await fetch('./assets/pi-10m.txt.gz');
  if (!response.ok || !response.body) throw new Error('Dataset unavailable');
  const decoded = new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
  const digits = await decoded.text();
  if (digits.length !== LIMIT) throw new Error('Invalid dataset length');
  return digits;
}

async function localMatch(query, surprise) {
  try {
    dataset ??= loadDigits();
    const digits = await dataset;
    if (surprise) {
      const sample = Math.floor(Math.random() * (LIMIT - 8 + 1));
      query = digits.slice(sample, sample + 8);
    }
    const first = digits.indexOf(query);
    if (first === -1) return null;
    let count = 0;
    for (let index = first; index !== -1; index = digits.indexOf(query, index + 1)) count += 1;
    const end = first + query.length;
    return {
      query, count, position: first + 1, limit: LIMIT,
      nearBefore: digits.slice(Math.max(0, first - 30), first),
      nearAfter: digits.slice(end, end + 30)
    };
  } catch (error) {
    dataset = undefined;
    throw error;
  }
}

self.onmessage = async ({ data: { id, query, surprise, deep, countAll } }) => {
  controller?.abort();
  controller = new AbortController();
  const { signal } = controller;
  try {
    let match;
    if (deep) {
      if (surprise) query = String(Math.floor(Math.random() * 1_000_000)).padStart(6, '0');
      if (!self.searchBillion) importScripts('./full-search.js');
      match = await self.searchBillion(query, signal, (scanned) => {
        self.postMessage({ id, scanned, countAll });
      }, countAll);
    } else {
      match = await localMatch(query, surprise);
    }
    if (!signal.aborted) self.postMessage({ id, surprise, query, match, deep, countAll });
  } catch {
    if (!signal.aborted) self.postMessage({ id, error: true, deep, countAll });
  }
};
