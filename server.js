// Price Finder - search a product, see every seller that sells it with real prices.
// Zero dependencies. Needs Node 18+. Live EGP prices from Makers Electronics and Most Electronics.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { interpret, relevant } from './hardware.js';
import { searchStores, loadStores } from './stores.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// minimal .env loader
try {
  for (const line of fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {}

const PORT = process.env.PORT || 3000;

const cache = new Map(); // simple 10 min cache; results with store errors are not cached
async function cached(key, fn) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < 600000) return hit.v;
  const v = await fn();
  if (!(v && v.warnings && v.warnings.length)) cache.set(key, { t: Date.now(), v });
  return v;
}

// drop obvious non-hardware items (books, shirts ...) but never return an empty page because of the filter
function filterRelevant(items, tokens, cat = 'electronics') {
  const kept = items.filter((p) => relevant(p.title || '', tokens, cat));
  return kept.length ? kept : items;
}

// cheapest first; items with no price go last
function sortByPrice(list) {
  return [...list].sort((a, b) => (a.inStock === false) - (b.inStock === false) || (a.price ?? Infinity) - (b.price ?? Infinity));
}

// Hide accessories unless the user asked for them (e.g. "arduino uno" should not list cables).
const ACCESSORY = ['cable', 'case', 'enclosure', 'box', 'holder', 'cover', 'sticker', 'book', 'screws?', 'acrylic', 'كابل', 'وصلة', 'علبة', 'جراب'];
// Extra words that mean "not the board itself" when searching for a development board.
const NOT_A_BOARD = ['shield', 'kit', 'lcd', 'display', 'sensor', 'module', 'motor', 'expansion', 'breadboard', 'battery',
  'adapter', 'power supply', 'robot', 'car', 'radar', 'learning', 'bootloader', 'ic', 'for arduino', 'كيت', 'شيلد', 'حساس'];
const BOARD = /^(arduino( (uno|nano|mega|leonardo|micro|due))?( r[34])?|esp32|esp8266|raspberry pi( (pico|[345]))?)$/i;

const hasWord = (text, w) => new RegExp(`(^|[^\\p{L}\\p{N}])(${w})s?($|[^\\p{L}\\p{N}])`, 'iu').test(text);

function dropAccessories(items, query) {
  const q = query.trim();
  const words = (BOARD.test(q) ? [...ACCESSORY, ...NOT_A_BOARD] : ACCESSORY).filter((w) => !hasWord(q, w));
  return items.filter((p) => {
    // "Arduino Uno with USB cable" is still a board
    const title = p.title.replace(/(\bwith\b|\bw\/|\+|مع).*$/i, '');
    return !words.some((w) => hasWord(title, w));
  });
}

const SUGGEST = {
  electronics: ['Arduino Uno', 'ESP32', 'Resistors kit', 'Jumper wires', 'NE555 IC', 'Servo motor'],
};
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/api/stores') return json(res, 200, { stores: loadStores().map((x) => ({ name: x.name, base: x.base, categories: x.categories || [] })) });
    if (u.pathname === '/api/status') return json(res, 200, { stores: loadStores().map((x) => x.name) });
    if (u.pathname === '/api/search') {
      const raw = (u.searchParams.get('q') || '').trim();
      if (!raw) return json(res, 400, { error: 'Type a part name first.' });
      const cat = 'electronics';
      const it = interpret(raw, cat, { exact: u.searchParams.get('exact') === '1' });
      if (!it.ok) return json(res, 400, {
        rejected: true,
        error: 'This search is for electronics parts only.',
        suggestions: SUGGEST[cat],
      });
      const meta = { searched: it.query, original: it.original, corrected: it.corrected };
      const stores = loadStores();
      const { items, warnings } = await cached(it.query, () => searchStores(it.query, stores));
      // every meaningful word the user typed must appear in the title (falls back to all if that removes everything)
      const need = it.tokens.filter((t) => t.length >= 2);
      const strict = items.filter((p) => need.every((t) => p.title.toLowerCase().includes(t)));
      let results = sortByPrice(dropAccessories(strict.length ? strict : filterRelevant(items, it.tokens, cat), it.query));

      // Nothing for "arduino uno cable"? Try shorter searches, keeping only titles that have the accessory word.
      const wanted = ACCESSORY.filter((w) => hasWord(it.query, w));
      if (!results.length && wanted.length) {
        const shorter = it.query.replace(/\s+(uno|nano|mega|leonardo|micro|due)\b/i, '');
        const extra = hasWord(it.query, 'cable') ? ['usb cable'] : [];
        for (const q of [shorter, ...extra].filter((x) => x !== it.query)) {
          const next = await cached(q, () => searchStores(q, stores));
          results = sortByPrice(next.items.filter((p) => wanted.every((w) => hasWord(p.title, w))));
          if (results.length) {
            Object.assign(meta, { searched: q, original: it.query, corrected: true });
            break;
          }
        }
      }
      if (!results.length && warnings.length === stores.length) return json(res, 502, { error: `No store answered. ${warnings.join(' | ')}` });
      return json(res, 200, { results, warnings, ...meta });
    }
    const file = path.join(__dirname, 'public', u.pathname === '/' ? 'index.html' : path.normalize(u.pathname).replace(/^(\.\.[\/\\])+/, ''));
    if (!file.startsWith(path.join(__dirname, 'public'))) { res.writeHead(403); return res.end(); }
    const data = fs.readFileSync(file);
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch (e) {
    if (e.code === 'ENOENT') { res.writeHead(404); return res.end('Not found'); }
    json(res, 500, { error: e.message });
  }
}).listen(PORT, () => console.log(`Price Finder on http://localhost:${PORT}\n  Egyptian stores: ${loadStores().map((x) => x.name).join(', ') || 'none'}`));
