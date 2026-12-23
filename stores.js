// Egyptian stores (prices in EGP). Each store is read through its public product-search API.
//  - type "woo"     : WooCommerce Store API   -> {base}/wp-json/wc/store/v1/products?search=
//  - type "shopify" : Shopify predictive search -> {base}/search/suggest.json?q=
// Add more stores by editing stores.json (no code changes needed).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function loadStores() {
  try { return JSON.parse(fs.readFileSync(process.env.STORES_FILE || path.join(__dirname, 'stores.json'), 'utf8')); }
  catch { return []; }
}

const decode = (s = '') => String(s)
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, n) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }[n]));

// first usable price among several fields: ignores "", null and 0 (stores often put 0 in the main field and the real price elsewhere)
const num = (v) => (v == null || v === '' ? NaN : Number(String(v).replace(/[^0-9.\-]/g, '')));
const pick = (...vals) => vals.find((v) => num(v) > 0);
const money = (n, cur = 'EGP') => `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${cur}`;
const HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; PriceFinder/1.0)', accept: 'application/json' };

async function getJson(url) {
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const text = await r.text();
  try { return JSON.parse(text); } catch { throw new Error('store did not return JSON (blocked or API disabled)'); }
}

async function wooSearch(store, q) {
  const list = await getJson(`${store.base}/wp-json/wc/store/v1/products?search=${encodeURIComponent(q)}&per_page=30`);
  return list.map((p) => {
    const pr = p.prices || {};
    const minor = Number(pr.currency_minor_unit ?? 2);
    const raw = pick(pr.price, pr.sale_price, pr.regular_price, pr.price_range?.min_amount, pr.price_range?.max_amount);
    const price = raw == null ? null : num(raw) / 10 ** minor;
    return {
      id: `${store.name}:${p.id}`,
      title: decode(p.name),
      image: p.images?.[0]?.src || '',
      price,
      priceText: price == null ? 'Price not listed' : money(price, pr.currency_code || 'EGP'),
      seller: store.name,
      link: p.permalink,
      inStock: p.is_in_stock !== false,
      rating: Number(p.average_rating) > 0 ? Number(p.average_rating) : null,
      reviews: p.review_count || null,
      sellersToken: null,
    };
  });
}

async function shopifySearch(store, q) {
  const j = await getJson(`${store.base}/search/suggest.json?q=${encodeURIComponent(q)}&resources[type]=product&resources[limit]=30`);
  return (j.resources?.results?.products || []).map((p) => {
    const raw = pick(p.price, p.price_min, p.variants?.[0]?.price, p.price_max);
    const price = raw == null ? null : num(raw);
    return {
      id: `${store.name}:${p.id}`, title: decode(p.title), image: p.image || p.featured_image?.url || '',
      price, priceText: price == null ? 'Price not listed' : money(price, store.currency || 'EGP'),
      seller: store.name, link: new URL(p.url, store.base).href, inStock: p.available !== false,
      rating: null, reviews: null, sellersToken: null,
    };
  });
}

const drivers = { woo: wooSearch, shopify: shopifySearch };

// "auto": find out whether the store is WooCommerce or Shopify (remembered while the server runs)
const detected = new Map();
export async function probe(store, q) {
  const errs = [];
  for (const type of ['woo', 'shopify']) {
    try { const items = await drivers[type](store, q); detected.set(store.base, type); return { type, items }; }
    catch (e) { errs.push(`${type}: ${e.message}`); }
  }
  throw new Error('no supported search API (' + errs.join('; ') + ')');
}
async function autoSearch(store, q) {
  const known = detected.get(store.base);
  return known ? drivers[known](store, q) : (await probe(store, q)).items;
}
drivers.auto = autoSearch;

// returns { items, warnings }  (one failing store never breaks the others)
export async function searchStores(q, stores = loadStores()) {
  const settled = await Promise.allSettled(stores.map((s) => {
    const fn = drivers[s.type || 'auto'];
    if (!fn) return Promise.reject(new Error(`unknown store type "${s.type}"`));
    return fn(s, q);
  }));
  const items = [], warnings = [];
  settled.forEach((r, i) => r.status === 'fulfilled' ? items.push(...r.value) : warnings.push(`${stores[i].name}: ${r.reason.message}`));
  return { items, warnings };
}

// debugging: the first raw products a store returns (to see where its price really is)
export async function rawSample(store, q) {
  const tries = [
    ['woo', `${store.base}/wp-json/wc/store/v1/products?search=${encodeURIComponent(q)}&per_page=3`, (j) => j.slice(0, 3).map((p) => ({ name: p.name, prices: p.prices, is_in_stock: p.is_in_stock }))],
    ['shopify', `${store.base}/search/suggest.json?q=${encodeURIComponent(q)}&resources[type]=product&resources[limit]=3`, (j) => (j.resources?.results?.products || []).slice(0, 3).map(({ body, ...rest }) => rest)],
  ];
  for (const [type, url, shape] of tries) { try { return { type, sample: shape(await getJson(url)) }; } catch {} }
  return { type: null, sample: [] };
}
