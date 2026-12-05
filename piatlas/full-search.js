const billion = 1_000_000_000;
const blockSize = 5_000_000;
const blockCount = billion / blockSize;
const indexes = new Map();
const blocks = new Map();

async function openAsset(name, signal) {
  const response = await fetch(`./assets/full/${name}.bin`, { signal });
  if (!response.ok || !response.body) throw new Error('π archive unavailable');
  return new Response(response.body.pipeThrough(new DecompressionStream('gzip')));
}

async function indexTable(name, signal) {
  if (!indexes.has(name)) {
    const result = await openAsset(name, signal);
    indexes.set(name, new DataView(await result.arrayBuffer()));
  }
  return indexes.get(name);
}

async function digitBlock(index, signal) {
  if (!blocks.has(index)) {
    const result = await openAsset(`block-${String(index).padStart(3, '0')}`, signal);
    const digits = await result.text();
    if (digits.length !== blockSize) throw new Error('Invalid π archive block');
    if (blocks.size === 3) blocks.delete(blocks.keys().next().value);
    blocks.set(index, digits);
  }
  return blocks.get(index);
}

async function lookUp(query, signal) {
  if (query.length <= 6) {
    const table = await indexTable(`short-${query.length}`, signal);
    const offset = Number(query) * 8;
    return { position: table.getUint32(offset, true), count: table.getUint32(offset + 4, true) };
  }

  if (query.length !== 8) return undefined;
  const table = await indexTable('dates', signal);
  const target = Number(query);
  let low = 0;
  let high = table.byteLength / 12;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    const offset = mid * 12;
    const key = table.getUint32(offset, true);
    if (key === target) return { position: table.getUint32(offset + 4, true), count: table.getUint32(offset + 8, true) };
    if (key < target) low = mid + 1;
    else high = mid;
  }
  return undefined;
}

async function buildMatch(query, position, count, signal) {
  if (!position) return null;
  const index = position - 1;
  const begin = Math.max(0, index - 30);
  const end = Math.min(billion, index + query.length + 30);
  const blockIndex = Math.floor(begin / blockSize);
  const offset = blockIndex * blockSize;
  let digits = await digitBlock(blockIndex, signal);
  if (end > offset + blockSize) digits += await digitBlock(blockIndex + 1, signal);
  if (digits.slice(index - offset, index + query.length - offset) !== query) throw new Error('Inconsistent π index');
  return {
    query, position, count, limit: billion,
    nearBefore: digits.slice(begin - offset, index - offset),
    nearAfter: digits.slice(index + query.length - offset, end - offset)
  };
}

async function scanBlocks(query, signal, progress, countAll) {
  let tail = '';
  let position = 0;
  let count = 0;
  for (let block = 0; block < blockCount; block += 1) {
    signal.throwIfAborted();
    const digits = tail + await digitBlock(block, signal);
    for (let index = digits.indexOf(query); index !== -1; index = digits.indexOf(query, index + 1)) {
      if (!position) position = block * blockSize - tail.length + index + 1;
      if (!countAll) return { position, count: null };
      count += 1;
    }
    tail = digits.slice(1 - query.length);
    progress((block + 1) * blockSize);
  }
  return { position, count };
}

self.searchBillion = async function (query, signal, progress, countAll) {
  const entry = await lookUp(query, signal) ?? await scanBlocks(query, signal, progress, countAll);
  return buildMatch(query, entry.position, entry.count, signal);
};
