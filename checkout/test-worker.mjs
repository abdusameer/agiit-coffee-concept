// Runs the Worker against a fake Square API built from menu-snapshot.json. No keys, no network.
//   node checkout/test-worker.mjs
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from './worker.js';
import { installFakeSquare } from './fake-square.mjs';

const snap = JSON.parse(await readFile(new URL('./menu-snapshot.json', import.meta.url)));
const LOC = 'LOC1';
const TAX = 0.095;
const { calls, store, setHours } = installFakeSquare({ snap, loc: LOC, tax: TAX });
const env = { SQUARE_ACCESS_TOKEN: 'TEST', SQUARE_LOCATION_ID: LOC, SQUARE_APP_ID: 'sandbox-sq0idb-x', SQUARE_ENV: 'sandbox', ALLOWED_ORIGINS: 'https://abdusameer.github.io' };
const ORIGIN = 'https://abdusameer.github.io';
const call = async (method, path, body, origin = ORIGIN) => {
  const waits = [];
  const res = await worker.fetch(new Request('https://w.test' + path, { method, headers: { origin, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }), env, { waitUntil: p => waits.push(p) });
  await Promise.all(waits);
  return { status: res.status, cors: res.headers.get('access-control-allow-origin'), data: await res.json() };
};
const find = (menu, name) => menu.items.find(i => i.name === name);
const mod = (menu, list, name) => Object.entries(menu.lists).find(([, L]) => L.name === list)[1].mods.find(m => m.name === name).id;
const listId = (menu, name) => Object.keys(menu.lists).find(k => menu.lists[k].name === name);

let pass = 0;
const t = async (name, fn) => { await fn(); pass++; console.log('ok', name); };

// ---------------------------------------------------------------- tests
const { data: menu, status, cors } = await call('GET', '/menu');
await t('menu loads with CORS for the site', () => { assert.equal(status, 200); assert.equal(cors, ORIGIN); assert.equal(menu.app.env, 'sandbox'); assert.equal(menu.app.appId, 'sandbox-sq0idb-x'); });
await t('menu has every item, follows the cursor, hides archived and other-location items', () => {
  assert.equal(menu.items.length, snap.items.length);
  assert.ok(!menu.items.some(i => ['Old item', 'Elsewhere'].includes(i.name)));
});
await t('sold-out items and sizes come through', () => {
  assert.equal(find(menu, 'Cold Brew').sold, true);
  assert.equal(find(menu, 'Latte').sold, false);
  assert.deepEqual(find(menu, 'Latte').vars.map(v => [v.name, v.price]), [['12 Oz', 500], ['16 Oz', 500], ['20 Oz', 600]]);
});
await t('required option lists keep min/max', () => {
  const m = find(menu, 'Latte').mods.find(x => x.list === listId(menu, 'milk required'));
  assert.deepEqual([m.min, m.max], [1, 1]);
});
await t('menu is cached (second call makes no Square requests)', async () => {
  const n = calls.length; await call('GET', '/menu'); assert.equal(calls.length, n);
});

const latte = find(menu, 'Latte');
const oat = mod(menu, 'milk required', 'Oat Milk');
const vanilla = mod(menu, 'Flavor (Latte)', 'Vanilla');
const btb = find(menu, 'B.T.B. (Basil Tomato Bagel)');
const everything = mod(menu, 'Bagel', 'Everything Bagel');
const goodLines = [{ variationId: latte.vars[2].id, qty: 2, modifierIds: [oat, vanilla] }, { variationId: btb.vars[0].id, qty: 1, modifierIds: [everything] }];

await t('quote prices sizes, options and tax like Square', async () => {
  const { status, data } = await call('POST', '/quote', { lines: goodLines });
  assert.equal(status, 200);
  const sub = (600 + 75 + 50) * 2 + (675 + 25);
  assert.equal(data.subtotal, sub);
  assert.equal(data.total, sub + Math.round(sub * TAX));
});
await t('missing a required choice (milk) is refused', async () => {
  const { status, data } = await call('POST', '/quote', { lines: [{ variationId: latte.vars[0].id, qty: 1, modifierIds: [] }] });
  assert.equal(status, 400); assert.match(data.error, /Choose milk for Latte/);
});
await t('two choices in a pick-one list is refused', async () => {
  const { status } = await call('POST', '/quote', { lines: [{ variationId: latte.vars[0].id, qty: 1, modifierIds: [oat, mod(menu, 'milk required', 'Whole Milk')] }] });
  assert.equal(status, 400);
});
await t('an option from another item is refused', async () => {
  const { status } = await call('POST', '/quote', { lines: [{ variationId: btb.vars[0].id, qty: 1, modifierIds: [everything, oat] }] });
  assert.equal(status, 400);
});
await t('sold-out item is refused', async () => {
  const cb = find(menu, 'Cold Brew');
  const { status, data } = await call('POST', '/quote', { lines: [{ variationId: cb.vars[0].id, qty: 1, modifierIds: [] }] });
  assert.equal(status, 409); assert.equal(data.code, 'SOLD_OUT');
});
await t('unknown item, bad quantity, empty cart refused', async () => {
  assert.equal((await call('POST', '/quote', { lines: [{ variationId: 'NOPE', qty: 1 }] })).status, 409);
  assert.equal((await call('POST', '/quote', { lines: [{ variationId: btb.vars[0].id, qty: 0, modifierIds: [everything] }] })).status, 400);
  assert.equal((await call('POST', '/quote', { lines: [{ variationId: btb.vars[0].id, qty: 1.5, modifierIds: [everything] }] })).status, 400);
  assert.equal((await call('POST', '/quote', { lines: [] })).status, 400);
});
await t('other websites cannot quote or pay', async () => {
  const r = await call('POST', '/quote', { lines: goodLines }, 'https://evil.example');
  assert.equal(r.status, 403); assert.equal(r.cors, null);
});

const payBody = { lines: goodLines, name: 'Sam', phone: '(213) 555-0134', email: '', sourceId: 'cnon:card-nonce-ok', idempotencyKey: 'test-key-0001-abcdef' };
await t('pay creates a pickup order for the café and charges its exact total', async () => {
  const before = calls.length;
  const { status, data } = await call('POST', '/pay', payBody);
  assert.equal(status, 200, JSON.stringify(data));
  const o = calls.slice(before).find(c => c.path === '/v2/orders').body;
  const p = calls.slice(before).find(c => c.path === '/v2/payments').body;
  assert.equal(o.order.fulfillments[0].type, 'PICKUP');
  assert.equal(o.order.fulfillments[0].pickup_details.recipient.display_name, 'Sam');
  assert.equal(o.order.fulfillments[0].pickup_details.recipient.phone_number, '+12135550134');
  assert.equal(p.order_id, data.orderId);
  assert.equal(p.amount_money.amount, data.total);
  assert.equal(p.autocomplete, true);
  assert.ok(data.receiptUrl);
});
await t('the same checkout sent twice reuses the same order (no double charge)', async () => {
  const a = await call('POST', '/pay', payBody);
  const b = await call('POST', '/pay', payBody);
  assert.equal(a.data.orderId, b.data.orderId);
  const keys = calls.filter(c => c.path === '/v2/payments').map(c => c.body.idempotency_key);
  assert.ok(keys.every(k => k === 'test-key-0001-abcdef-p'));
});
await t('a declined card returns a clear message', async () => {
  const { status, data } = await call('POST', '/pay', { ...payBody, sourceId: 'cnon:card-nonce-declined', idempotencyKey: 'test-key-0002-abcdef' });
  assert.equal(status, 402); assert.match(data.error, /declined/);
});
await t('a price change between quote and pay is caught before charging', async () => {
  const before = calls.length;
  const { status, data } = await call('POST', '/pay', { ...payBody, expectTotal: 1, idempotencyKey: 'test-key-0003-abcdef' });
  assert.equal(status, 409); assert.equal(data.code, 'PRICE_CHANGED');
  assert.ok(!calls.slice(before).some(c => c.path === '/v2/payments'));
});
await t('name and phone are required', async () => {
  assert.equal((await call('POST', '/pay', { ...payBody, name: ' ' })).status, 400);
  assert.equal((await call('POST', '/pay', { ...payBody, phone: '555' })).status, 400);
});
await t('closed hours pause ordering', async () => {
  store.clear();
  setHours([{ day_of_week: 'MON', start_local_time: '00:00:00', end_local_time: '00:01:00' }]);
  const m = await call('GET', '/menu');
  assert.equal(m.data.open, false);
  const r = await call('POST', '/quote', { lines: goodLines });
  assert.equal(r.status, 409); assert.match(r.data.error, /closed/);
  setHours([]);
  store.clear();
});
await t('no token set → 503 "not set up yet", never a crash', async () => {
  const res = await worker.fetch(new Request('https://w.test/menu'), { ...env, SQUARE_ACCESS_TOKEN: '' }, {});
  assert.equal(res.status, 503);
});
console.log(`\n${pass} checks passed`);
