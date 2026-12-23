# Price Finder

Search an electronics part and compare its live price (EGP) at two Egyptian stores:
Makers Electronics and Most Electronics.

## Run
1. Install Node.js 18+
2. `node server.js`
3. Open http://localhost:3000

No API key is needed.

## Check the stores
`node check-stores.js` prints OK or FAIL for each store.

## Files
- `server.js`: web server and search API
- `stores.js`: reads each store's product search (WooCommerce / Shopify)
- `hardware.js`: fixes typos and rejects searches that are not electronics
- `stores.json`: the two stores
- `public/index.html`: user interface
