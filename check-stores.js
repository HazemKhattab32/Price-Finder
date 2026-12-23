// Tests every store in stores.json and tells you which ones work.
//   node check-stores.js          -> prints a report
//   node check-stores.js --apply  -> keeps only working stores in stores.json (failed ones go to stores.disabled.json)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { probe, loadStores, rawSample } from './stores.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const stores = loadStores();
const apply = process.argv.includes('--apply');
// node check-stores.js --raw "Makers Electronics" arduino   -> shows the raw price fields one store returns
const ri = process.argv.indexOf('--raw');
if (ri > 0) {
  const store = stores.find((x) => x.name.toLowerCase() === (process.argv[ri + 1] || '').toLowerCase());
  if (!store) { console.log('Store not found. Names:', stores.map((x) => x.name).join(', ')); process.exit(1); }
  console.log(JSON.stringify(await rawSample(store, process.argv[ri + 2] || 'arduino'), null, 1));
  process.exit(0);
}
console.log(`Testing ${stores.length} stores (30 s timeout each)...\n`);

const rows = await Promise.all(stores.map(async (s) => {
  const q = (s.categories || ['electronics'])[0] === 'pc' ? 'rtx' : 'arduino';
  try {
    const { type, items } = await probe(s, q);
    const first = items[0];
    return { s, ok: true, type, n: items.length, sample: first ? `${first.title} - ${first.priceText}` : '(no results for this word)' };
  } catch (e) { return { s, ok: false, why: e.message.replace('no supported search API ', '').slice(0, 110) }; }
}));

for (const r of rows) console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${r.s.name.padEnd(26)} ${r.ok ? `[${r.type}] ${r.n} results, e.g. ${r.sample}` : r.why}`);
const good = rows.filter((r) => r.ok), bad = rows.filter((r) => !r.ok);
console.log(`\n${good.length} working, ${bad.length} not usable.`);
if (apply) {
  fs.writeFileSync(path.join(dir, 'stores.json'), JSON.stringify(good.map((r) => ({ ...r.s, type: r.type })), null, 1));
  fs.writeFileSync(path.join(dir, 'stores.disabled.json'), JSON.stringify(bad.map((r) => r.s), null, 1));
  console.log('stores.json now has only the working stores. The rest are saved in stores.disabled.json.');
} else console.log('Run "node check-stores.js --apply" to keep only the working ones.');
