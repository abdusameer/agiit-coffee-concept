// Review board checks: real orders only, owner approval, content-only hold reasons, Google import.
//   node checkout/test-reviews.mjs
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from './worker.js';
import { installFakeSquare } from './fake-square.mjs';
import { fakeKV } from './fake-kv.mjs';
import { HOLD_REASONS } from './reviews.mjs';

const snap = JSON.parse(await readFile(new URL('./menu-snapshot.json', import.meta.url)));
installFakeSquare({ snap, loc: 'LOC1' });
const ORIGIN = 'https://abdusameer.github.io';
const kv = fakeKV();
const env = { SQUARE_ACCESS_TOKEN: 'TEST', SQUARE_LOCATION_ID: 'LOC1', SQUARE_ENV: 'sandbox', ALLOWED_ORIGINS: ORIGIN, REVIEWS: kv, REVIEW_SECRET: 'test-secret-123', NOTIFY_WEBHOOK: 'https://hook.test/agiit', PUBLIC_URL: 'https://w.test', GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', GOOGLE_REFRESH_TOKEN: 'refresh', GOOGLE_LOCATION: 'accounts/1/locations/2' };

// capture owner notifications and fake Google, pass the rest to the fake Square
const hooks = [];
let googleReviews = [];
const squareFetch = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  if (u.host === 'hook.test') { hooks.push(JSON.parse(init.body)); return new Response('ok'); }
  if (u.host === 'oauth2.googleapis.com') return new Response(JSON.stringify({ access_token: 'g-token' }));
  if (u.host === 'mybusiness.googleapis.com') { assert.equal(init.headers.authorization, 'Bearer g-token'); return new Response(JSON.stringify({ reviews: googleReviews })); }
  return squareFetch(url, init);
};

const req = (method, path, body, { origin = ORIGIN, form } = {}) => new Request('https://w.test' + path, {
  method, headers: { origin, 'content-type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
  body: form ? new URLSearchParams(form).toString() : body && JSON.stringify(body),
});
const call = async (...a) => { const r = await worker.fetch(req(...a), env, { waitUntil() {} }); return { status: r.status, type: r.headers.get('content-type'), body: r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text() }; };

let pass = 0;
const t = async (name, fn) => { await fn(); pass++; console.log('ok', name); };

// a real paid order to review
const menu = (await call('GET', '/menu')).body;
const item = menu.items.find(i => !i.sold && i.vars.some(v => !v.sold) && i.mods.every(m => m.min === 0));
const v = item.vars.find(x => !x.sold);
const paid = (await call('POST', '/pay', { lines: [{ variationId: v.id, qty: 2, modifierIds: [] }], name: 'Sam Abdu', phone: '2135550134', sourceId: 'cnon:card-nonce-ok', idempotencyKey: 'review-test-0001-abc' })).body;

await t('paying returns a review token for that order', () => { assert.ok(paid.orderId); assert.match(paid.reviewToken, /^[\w-]{32}$/); });

await t('board starts empty and is public', async () => {
  const r = await call('GET', '/reviews');
  assert.equal(r.status, 200); assert.equal(r.body.on, true); assert.deepEqual(r.body.reviews, []);
  assert.match(r.body.google, /writereview\?placeid=ChIJ/);
});

const good = { orderId: paid.orderId, token: paid.reviewToken, stars: 2, text: 'Bagel was great, but the wait was long.', name: 'Sam Abdu' };
await t('a forged or wrong token is refused', async () => {
  assert.equal((await call('POST', '/reviews', { ...good, token: 'x'.repeat(32) })).status, 403);
  assert.equal((await call('POST', '/reviews', { ...good, orderId: 'ORDERNOTREAL' })).status, 403);
});
await t('other websites cannot post reviews', async () => { assert.equal((await call('POST', '/reviews', good, { origin: 'https://evil.example' })).status, 403); });
await t('stars and text are required', async () => {
  assert.equal((await call('POST', '/reviews', { ...good, stars: 0 })).status, 400);
  assert.equal((await call('POST', '/reviews', { ...good, stars: 4.5 })).status, 400);
  assert.equal((await call('POST', '/reviews', { ...good, text: ' ' })).status, 400);
});

let pendingId;
await t('a real review goes to the queue (not the board) with what was ordered, and the owner is notified', async () => {
  const r = await call('POST', '/reviews', good);
  assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.status, 'pending');
  const key = [...kv.data.keys()].find(k => k.startsWith('pending:'));
  pendingId = key.slice(8);
  const saved = JSON.parse(kv.data.get(key));
  assert.equal(saved.name, 'Sam A.');
  assert.deepEqual(saved.items, [`2× ${item.name}${v.name && !/^regular$/i.test(v.name) ? ` · ${v.name}` : ''}`]);
  assert.equal(saved.ticket, paid.ticket);
  assert.deepEqual((await call('GET', '/reviews')).body.reviews, []);
  assert.equal(hooks.length, 1);
  assert.match(hooks[0].text, /★★☆☆☆ New review of order #\w{4} from Sam A\./);
  assert.match(hooks[0].text, /https:\/\/w\.test\/reviews\/check\?id=\w+&sig=[\w-]{32}/);
});
await t('one review per order', async () => { const r = await call('POST', '/reviews', good); assert.equal(r.status, 409); assert.equal(r.body.code, 'DONE'); });

const link = () => new URL(hooks.at(-1).text.match(/https:\S+/)[0]);
await t('owner page needs the signed link', async () => {
  const bad = await call('GET', `/reviews/check?id=${pendingId}&sig=${'a'.repeat(32)}`);
  assert.equal(bad.status, 403);
  const okp = await call('GET', link().pathname + link().search);
  assert.equal(okp.status, 200); assert.match(okp.type, /text\/html/);
  assert.match(okp.body, /Bagel was great, but the wait was long\./);
  assert.match(okp.body, /Approve/);
});
await t('hold-back reasons are about content only — a low rating is not one', async () => {
  assert.ok(!Object.keys(HOLD_REASONS).some(k => /star|rating|negative|bad/i.test(k + HOLD_REASONS[k])));
  const sig = link().searchParams.get('sig');
  const r = await call('POST', '/reviews/check', null, { form: { id: pendingId, sig, action: 'hold', reason: 'low-rating' } });
  assert.equal(r.status, 400);
  assert.ok(kv.data.has('pending:' + pendingId));
});
await t('approving puts the 2-star review on the board with its order', async () => {
  const sig = link().searchParams.get('sig');
  const r = await call('POST', '/reviews/check', null, { form: { id: pendingId, sig, action: 'approve' } });
  assert.equal(r.status, 200); assert.match(r.body, /On the board/);
  const board = (await call('GET', '/reviews')).body.reviews;
  assert.equal(board.length, 1);
  assert.equal(board[0].stars, 2); assert.equal(board[0].name, 'Sam A.'); assert.equal(board[0].items.length, 1);
  assert.ok(!('orderId' in board[0]), 'order ID stays private');
  const again = await call('POST', '/reviews/check', null, { form: { id: pendingId, sig, action: 'approve' } });
  assert.match(again.body, /Already handled/);
  assert.equal((await call('GET', '/reviews')).body.reviews.length, 1);
});

await t('Google reviews are imported into the same queue, once each', async () => {
  googleReviews = [
    { reviewId: 'g1', reviewer: { displayName: 'Lucy Choi' }, starRating: 'FIVE', comment: 'Loved the pecan and grape bagel.', createTime: '2026-12-13T18:00:00Z' },
    { reviewId: 'g2', reviewer: { displayName: 'Rating Only' }, starRating: 'FOUR' }, // no text → nothing to show
  ];
  const before = hooks.length;
  const waits = [];
  await worker.scheduled({}, env, { waitUntil: p => waits.push(p) });
  await Promise.all(waits);
  const run = await (await import('./reviews.mjs')).importGoogle(env); // second run: nothing new
  assert.equal(run.added, 0);
  assert.equal(hooks.length, before + 1);
  assert.match(hooks.at(-1).text, /New Google review from Lucy C\./);
  const id = link().searchParams.get('id'); const sig = link().searchParams.get('sig');
  await call('POST', '/reviews/check', null, { form: { id, sig, action: 'hold', reason: 'spam' } });
  assert.ok(kv.data.has('held:' + id), 'held reviews are kept with the reason');
  assert.equal(JSON.parse(kv.data.get('held:' + id)).held.reason, 'spam');
  assert.equal((await call('GET', '/reviews')).body.reviews.length, 1);
});
await t('the queue page lists what is waiting', async () => {
  const { queueSig } = await import('./reviews.mjs');
  const r = await call('GET', '/reviews/queue?sig=' + await queueSig(env));
  assert.equal(r.status, 200); assert.match(r.body, /Nothing waiting/);
  assert.equal((await call('GET', '/reviews/queue?sig=nope')).status, 403);
});
await t('with no storage set up, the board answers "off" instead of failing', async () => {
  const r = await worker.fetch(req('GET', '/reviews'), { ...env, REVIEWS: undefined }, {});
  const b = await r.json();
  assert.equal(r.status, 200); assert.equal(b.on, false); assert.deepEqual(b.reviews, []);
});

console.log(`\n${pass} review checks passed`);
