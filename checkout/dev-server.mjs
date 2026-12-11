// Runs the checkout Worker on your computer against a fake Square, so the whole order flow can be
// clicked through with no Square account and no real money:
//   node checkout/dev-server.mjs            → http://127.0.0.1:8787
// Then set <meta name="agiit-checkout" content="http://127.0.0.1:8787"> in index.html (don't commit that).
// Pretend to be the owner marking something sold out:  curl -X POST 'http://127.0.0.1:8787/__sold?name=Latte'
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import worker from './worker.js';
import { installFakeSquare } from './fake-square.mjs';

const snap = JSON.parse(await readFile(new URL('./menu-snapshot.json', import.meta.url)));
const fake = installFakeSquare({ snap, loc: 'LOC1' });
const env = { SQUARE_ENV: 'fake', SQUARE_ACCESS_TOKEN: 'TEST', SQUARE_APP_ID: 'fake-app', SQUARE_LOCATION_ID: 'LOC1', ALLOWED_ORIGINS: 'http://127.0.0.1:4192,http://localhost:4192' };
const PORT = Number(process.env.PORT) || 8787;

createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === 'POST' && url.pathname === '/__sold') {
    const now = fake.toggleSold(url.searchParams.get('name'));
    res.writeHead(now == null ? 404 : 200, { 'content-type': 'text/plain' });
    return res.end(now == null ? 'No item with that name\n' : `${url.searchParams.get('name')} is now ${now ? 'SOLD OUT' : 'back on'}\n`);
  }
  if (req.method === 'GET' && url.pathname === '/__orders') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(fake.calls.filter(c => c.path === '/v2/orders' || c.path === '/v2/payments'), null, 1));
  }
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), env, { waitUntil() {} });
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT, '127.0.0.1', () => console.log(`Fake checkout on http://127.0.0.1:${PORT}`));
