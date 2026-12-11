// Square version demo: runs the real checkout Worker (worker.js) inside the browser against a fake
// Square built from a snapshot of AGIIT's menu. Used by checkout.js when the site is opened with
// ?pay=square and no Worker address is set. Nothing leaves the browser and nothing is charged.
import worker from './worker.js';
import { installFakeSquare } from './fake-square.mjs';
import { fakeKV } from './fake-kv.mjs';
import { ownerSig } from './reviews.mjs';

const env = {
  SQUARE_ENV: 'fake', SQUARE_ACCESS_TOKEN: 'DEMO', SQUARE_APP_ID: 'demo', SQUARE_LOCATION_ID: 'LOC1',
  ALLOWED_ORIGINS: location.origin,
  REVIEWS: fakeKV(), REVIEW_SECRET: 'demo-only-secret',
};

// The owner's approval link for the newest review waiting (the real one arrives by email/webhook).
export async function latestOwnerPath() {
  const { keys } = await env.REVIEWS.list({ prefix: 'pending:' });
  const latest = (await Promise.all(keys.map(async k => ({ id: k.name.slice(8), at: (await env.REVIEWS.get(k.name, 'json')).at })))).sort((a, b) => b.at.localeCompare(a.at))[0];
  return latest ? `/reviews/check?id=${latest.id}&sig=${await ownerSig(env, latest.id)}` : null;
}

const setup = fetch(new URL('./menu-snapshot.json', import.meta.url))
  .then(r => r.json())
  .then(snap => installFakeSquare({ snap, loc: 'LOC1' }));

// The Worker only reads url, method, headers and text(), so a plain object is enough. (A real
// Request can't carry an Origin header made in page code, and the Worker checks it.)
export async function call(path, init = {}) {
  await setup;
  const headers = new Headers(init.headers || {});
  headers.set('origin', location.origin);
  const body = init.body || '';
  const req = { url: 'https://agiit-checkout.demo' + path, method: init.method || 'GET', headers, text: async () => body };
  const res = await worker.fetch(req, env, { waitUntil() {} });
  if (path !== '/pay' || !res.ok) return res;
  // The fake receipt link would go to a missing page on squareup.com, so the demo drops it.
  const data = await res.json();
  delete data.receiptUrl;
  return new Response(JSON.stringify(data), { status: res.status, headers: res.headers });
}
