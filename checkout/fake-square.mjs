// A fake Square API (sandbox host only) built from menu-snapshot.json, for tests and the local dev server.
// Items marked sold in the snapshot are sold out; toggleSold(name) flips one, like the owner tapping "Sold out".
export function installFakeSquare({ snap, loc: LOC, tax: TAX = 0.095 }) {
  const realFetch = globalThis.fetch.bind(globalThis); // unbound window.fetch throws "Illegal invocation"

  // --- fake Square catalog in the real API's shape
  const objects = [];
  const cats = [...new Set(snap.items.map(i => i.cat))];
  cats.forEach((c, n) => objects.push({ type: 'CATEGORY', id: 'C' + n, category_data: { name: c } }));
  for (const [id, L] of Object.entries(snap.lists)) objects.push({
    type: 'MODIFIER_LIST', id, present_at_all_locations: true,
    modifier_list_data: { name: L.name, selection_type: 'MULTIPLE', modifiers: L.mods.map(m => ({ id: m.id, present_at_all_locations: true, modifier_data: { name: m.name, price_money: { amount: m.price, currency: 'USD' }, location_overrides: m.sold ? [{ location_id: LOC, sold_out: true }] : [] } })) },
  });
  for (const it of snap.items) objects.push({
    type: 'ITEM', id: it.id, present_at_all_locations: true,
    item_data: { name: it.name, description: it.desc, categories: [{ id: 'C' + cats.indexOf(it.cat) }],
      variations: it.vars.map(v => ({ id: v.id, present_at_all_locations: true, item_variation_data: { name: v.name, pricing_type: 'FIXED_PRICING', price_money: { amount: v.price, currency: 'USD' }, location_overrides: (v.sold || it.sold) ? [{ location_id: LOC, sold_out: true }] : [] } })),
      modifier_list_info: it.mods.map(m => ({ modifier_list_id: m.list, min_selected_modifiers: m.min, max_selected_modifiers: m.max, enabled: true })) },
  });
  // one archived item and one item at another location must never show
  objects.push({ type: 'ITEM', id: 'ARCH', present_at_all_locations: true, item_data: { name: 'Old item', is_archived: true, variations: [{ id: 'ARCHV', present_at_all_locations: true, item_variation_data: { name: 'Regular', price_money: { amount: 100 } } }] } });
  objects.push({ type: 'ITEM', id: 'ELSE', present_at_all_locations: false, present_at_location_ids: ['OTHER'], item_data: { name: 'Elsewhere', variations: [{ id: 'ELSEV', present_at_all_locations: true, item_variation_data: { name: 'Regular', price_money: { amount: 100 } } }] } });

  const price = new Map();
  for (const it of snap.items) for (const v of it.vars) price.set(v.id, v.price);
  for (const L of Object.values(snap.lists)) for (const m of L.mods) price.set(m.id, m.price);
  // names, as Square fills them in on real orders
  const names = new Map();
  for (const it of snap.items) for (const v of it.vars) names.set(v.id, { name: it.name, variation_name: v.name });
  for (const L of Object.values(snap.lists)) for (const m of L.mods) names.set(m.id, { name: m.name });
  const named = order => ({ ...order, line_items: order.line_items.map(l => ({ ...l, ...(names.get(l.catalog_object_id) || {}), modifiers: (l.modifiers || []).map(m => ({ ...m, ...(names.get(m.catalog_object_id) || {}) })) })) });
  const priceOrder = order => {
    const sub = order.line_items.reduce((s, l) => s + (price.get(l.catalog_object_id) + (l.modifiers || []).reduce((a, m) => a + price.get(m.catalog_object_id), 0)) * Number(l.quantity), 0);
    const tax = Math.round(sub * TAX);
    return { ...named(order), created_at: new Date().toISOString(), id: 'ORDER' + Math.random().toString(36).slice(2, 10).toUpperCase(), total_money: { amount: sub + tax, currency: 'USD' }, total_tax_money: { amount: tax, currency: 'USD' } };
  };

  let hours = [];
  const calls = [];
  const orders = new Map();
  globalThis.fetch = async (url, init = {}) => {
    // In the browser demo this replaces the page's fetch, so relative URLs and Request objects must pass through untouched.
    const u = new URL(url instanceof Request ? url.url : String(url), globalThis.location?.href);
    if (u.origin !== 'https://connect.squareupsandbox.com') return realFetch(url, init);
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ path: u.pathname, body });
    const ok = d => new Response(JSON.stringify(d), { status: 200 });
    if (u.pathname === '/v2/catalog/list') {
      const half = Math.ceil(objects.length / 2); // two pages, to exercise the cursor loop
      return ok(u.searchParams.get('cursor') ? { objects: objects.slice(half) } : { objects: objects.slice(0, half), cursor: 'p2' });
    }
    if (u.pathname === `/v2/locations/${LOC}`) return ok({ location: { id: LOC, timezone: 'America/Los_Angeles', business_hours: { periods: hours } } });
    if (u.pathname === '/v2/orders/calculate') return ok({ order: priceOrder(body.order) });
    if (u.pathname.startsWith('/v2/orders/') && !body) {
      const o = [...orders.values()].find(x => x.id === decodeURIComponent(u.pathname.slice(11)));
      return o ? ok({ order: o }) : new Response(JSON.stringify({ errors: [{ code: 'NOT_FOUND' }] }), { status: 404 });
    }
    if (u.pathname === '/v2/orders') {
      if (!orders.has(body.idempotency_key)) orders.set(body.idempotency_key, priceOrder(body.order));
      return ok({ order: orders.get(body.idempotency_key) });
    }
    if (u.pathname === '/v2/payments') {
      if (body.source_id === 'cnon:card-nonce-declined') return new Response(JSON.stringify({ errors: [{ category: 'PAYMENT_METHOD_ERROR', code: 'CARD_DECLINED' }] }), { status: 402 });
      return ok({ payment: { id: 'PAY1', status: 'COMPLETED', receipt_url: 'https://squareup.com/receipt/preview/PAY1', amount_money: body.amount_money } });
    }
    throw new Error('unexpected ' + u.pathname);
  };
  const store = new Map();
  // defineProperty, not assignment: a browser's built-in `caches` can't be assigned to.
  Object.defineProperty(globalThis, 'caches', { configurable: true, writable: true, value: { default: { match: async k => store.get(k.url)?.clone(), put: async (k, r) => { store.set(k.url, r); } } } });


  const setHours = h => { hours = h; };
  const toggleSold = name => {
    const o = objects.find(x => x.type === 'ITEM' && x.item_data.name.toLowerCase() === String(name).toLowerCase());
    if (!o) return null;
    const now = !o.item_data.variations[0].item_variation_data.location_overrides.length;
    o.item_data.variations.forEach(v => { v.item_variation_data.location_overrides = now ? [{ location_id: LOC, sold_out: true }] : []; });
    store.clear();
    return now;
  };
  return { calls, orders, store, setHours, toggleSold };
}
