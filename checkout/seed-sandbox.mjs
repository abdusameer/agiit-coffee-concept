// Fills a Square SANDBOX (test) account with AGIIT's menu, so test mode looks like the real café.
// Only talks to the sandbox API, never production. Items that already exist (by name) are skipped.
//
//   SQUARE_ACCESS_TOKEN=<sandbox access token> node checkout/seed-sandbox.mjs
//
// It prints the sandbox location ID to use as SQUARE_LOCATION_ID in the Worker.
// Sold-out status can't be set through the API. To test it, open the sandbox seller dashboard
// (developer.squareup.com → Sandbox test accounts → Square Dashboard) and mark an item sold out there,
// the same way the owner does on the real account.
import { readFile } from 'node:fs/promises';

const token = process.env.SQUARE_ACCESS_TOKEN;
if (!token) { console.error('Set SQUARE_ACCESS_TOKEN to a SANDBOX access token.'); process.exit(1); }
const BASE = 'https://connect.squareupsandbox.com';
const sq = async (path, body) => {
  const r = await fetch(BASE + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}`, 'square-version': '2025-01-23', 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const d = await r.json();
  if (!r.ok) { console.error(path, JSON.stringify(d.errors, null, 1)); if (r.status === 401) console.error('That token was rejected by the SANDBOX API. Use the Sandbox access token, not the Production one.'); process.exit(1); }
  return d;
};

const snap = JSON.parse(await readFile(new URL('./menu-snapshot.json', import.meta.url)));
const { locations } = await sq('/v2/locations');
const loc = locations.find(l => l.status === 'ACTIVE') || locations[0];
console.log(`Sandbox location: ${loc.name} → SQUARE_LOCATION_ID=${loc.id}`);

const existing = new Set();
let cursor;
do {
  const page = await sq('/v2/catalog/list?types=ITEM' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''));
  (page.objects || []).forEach(o => existing.add(o.item_data?.name));
  cursor = page.cursor;
} while (cursor);

const money = amount => ({ amount, currency: 'USD' });
const objects = [];
const cats = [...new Set(snap.items.map(i => i.cat))];
cats.forEach((c, n) => objects.push({ type: 'CATEGORY', id: `#cat${n}`, category_data: { name: c } }));
const listRef = {};
Object.entries(snap.lists).forEach(([id, L], n) => {
  listRef[id] = `#list${n}`;
  objects.push({
    type: 'MODIFIER_LIST', id: `#list${n}`, present_at_all_locations: true,
    modifier_list_data: { name: L.name, selection_type: 'MULTIPLE', modifiers: L.mods.map((m, k) => ({ type: 'MODIFIER', id: `#list${n}m${k}`, present_at_all_locations: true, modifier_data: { name: m.name, price_money: money(m.price), ordinal: k } })) },
  });
});
let added = 0;
snap.items.forEach((it, n) => {
  if (existing.has(it.name)) return;
  added++;
  objects.push({
    type: 'ITEM', id: `#item${n}`, present_at_all_locations: true,
    item_data: {
      name: it.name, description: it.desc, categories: [{ id: `#cat${cats.indexOf(it.cat)}` }], product_type: 'FOOD_AND_BEV',
      variations: it.vars.map((v, k) => ({ type: 'ITEM_VARIATION', id: `#item${n}v${k}`, present_at_all_locations: true, item_variation_data: { item_id: `#item${n}`, name: v.name, pricing_type: 'FIXED_PRICING', price_money: money(v.price), ordinal: k } })),
      modifier_list_info: it.mods.filter(m => listRef[m.list]).map(m => ({ modifier_list_id: listRef[m.list], min_selected_modifiers: m.min, max_selected_modifiers: m.max, enabled: true })),
    },
  });
});
if (!added) { console.log('All items already exist in the sandbox. Nothing to add.'); process.exit(0); }
const res = await sq('/v2/catalog/batch-upsert', { idempotency_key: crypto.randomUUID(), batches: [{ objects }] });
console.log(`Added ${added} items, ${Object.keys(snap.lists).length} option lists, ${cats.length} categories (${res.objects?.length || 0} catalog objects).`);
const sold = snap.items.filter(i => i.sold).map(i => i.name);
if (sold.length) console.log(`On the real menu these were sold out when the snapshot was taken (mark them in the sandbox dashboard to test): ${sold.join(', ')}`);
