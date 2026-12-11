/* AGIIT. online checkout — Cloudflare Worker.

   The website never sees the Square access token. This Worker holds it and does three jobs:
     GET  /menu   AGIIT's live Square menu: prices, sizes, options, and what is sold out right now.
     POST /quote  Prices a cart exactly as Square will charge it (tax included).
     POST /pay    Re-checks the cart, creates a pickup order in AGIIT's Square account, and charges it.
                  The order lands in Square's Order Manager on the counter, like a Cash App order.

   Settings (Cloudflare dashboard → Worker → Settings → Variables, or wrangler.toml):
     SQUARE_ENV          "sandbox" (test mode) or "production" ("fake" is only for checkout/dev-server.mjs)
     SQUARE_APP_ID       Application ID from developer.squareup.com (public, safe in the browser)
     SQUARE_LOCATION_ID  The café's location ID (Locations page in the developer dashboard)
     ALLOWED_ORIGINS     Comma-separated sites allowed to call this Worker
   Secret (set with `wrangler secret put SQUARE_ACCESS_TOKEN`, never in a file):
     SQUARE_ACCESS_TOKEN

   Reviews (the board on the site, with owner approval) live in reviews.mjs and use the same Worker.

   Nothing here stores card numbers: the browser turns the card or Cash App Pay approval into a
   one-time token with Square's own SDK, and only that token passes through. */

import { handleReviews, importGoogle, reviewToken, reviewsOn } from './reviews.mjs';

const SQUARE_VERSION = '2025-01-23';
const MENU_TTL = 30; // seconds; a "Sold out" tap in Square shows on the site within about this long
const MAX_LINES = 30;
const MAX_QTY = 20;

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const cors = corsFor(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (url.pathname === '/reviews' || url.pathname.startsWith('/reviews/')) {
        return await handleReviews(req, env, ctx, { cors, square: (p, b) => square(env, p, b), httpError, json, readJson });
      }
      if (!env.SQUARE_ACCESS_TOKEN || !env.SQUARE_LOCATION_ID) throw httpError(503, 'Online ordering is not set up yet.');
      if (req.method === 'GET' && url.pathname === '/menu') {
        const menu = await getMenu(env, ctx);
        return json({ ...menu, app: { appId: env.SQUARE_APP_ID, locationId: env.SQUARE_LOCATION_ID, env: env.SQUARE_ENV === 'fake' ? 'fake' : sandbox(env) ? 'sandbox' : 'production' } }, 200, { ...cors, 'cache-control': `public, max-age=${MENU_TTL}` });
      }
      if (req.method === 'POST' && (url.pathname === '/quote' || url.pathname === '/pay')) {
        if (cors['access-control-allow-origin'] == null) throw httpError(403, 'This site is not allowed to place orders.');
        const body = await readJson(req);
        const menu = await getMenu(env, ctx);
        if (!menu.open) throw httpError(409, 'AGIIT is closed right now, so online orders are paused. ' + (menu.hoursNote || ''));
        const lines = checkLines(body.lines, menu);
        if (url.pathname === '/quote') return json(await quote(env, lines), 200, cors);
        return json(await pay(env, lines, body), 200, cors);
      }
      throw httpError(404, 'Not found');
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(e);
      return json({ error: status === 500 ? 'Something went wrong on our side. Nothing was charged.' : e.message, code: e.code }, status, cors);
    }
  },
  // Cron trigger (wrangler.toml [triggers]): pulls new Google reviews into the approval queue.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(importGoogle(env).catch(e => console.error('Google import failed', e)));
  },
};

/* ------------------------------------------------------------ Square API */
const base = env => (sandbox(env) ? 'https://connect.squareupsandbox.com' : 'https://connect.squareup.com');
const sandbox = env => (env.SQUARE_ENV || 'sandbox') !== 'production';

async function square(env, path, body) {
  const res = await fetch(base(env) + path, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${env.SQUARE_ACCESS_TOKEN}`, 'square-version': SQUARE_VERSION, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = (data.errors || [])[0] || {};
    // Card problems are the buyer's to fix; show Square's reason. Anything else stays generic.
    if (res.status < 500 && err.category === 'PAYMENT_METHOD_ERROR') throw httpError(402, cardMessage(err), err.code);
    const e = new Error(`Square ${path} ${res.status}: ${err.code || ''} ${err.detail || ''}`);
    e.status = 500;
    throw e;
  }
  return data;
}

function cardMessage(err) {
  const m = {
    CARD_DECLINED: 'Your card was declined. Try another card or Cash App Pay.',
    INSUFFICIENT_FUNDS: 'The card was declined for insufficient funds.',
    CVV_FAILURE: 'The security code (CVV) didn’t match. Check it and try again.',
    ADDRESS_VERIFICATION_FAILURE: 'The ZIP code didn’t match the card. Check it and try again.',
    INVALID_EXPIRATION: 'The card’s expiration date isn’t valid.',
    GENERIC_DECLINE: 'Your card was declined. Try another card or Cash App Pay.',
    CARD_EXPIRED: 'That card has expired.',
    TRANSACTION_LIMIT: 'The card’s limit was reached. Try another card.',
  };
  return m[err.code] || 'The payment didn’t go through. Nothing was charged. Try again or use another card.';
}

/* ------------------------------------------------------------ menu */
// Square's catalog → a small menu the site can render. Cached at the edge for MENU_TTL seconds.
async function getMenu(env, ctx) {
  const cache = caches.default;
  const key = new Request(`https://agiit-menu.internal/${sandbox(env) ? 's' : 'p'}/${env.SQUARE_LOCATION_ID}`);
  const hit = await cache.match(key);
  if (hit) return hit.json();
  const loc = env.SQUARE_LOCATION_ID;
  const objects = [];
  let cursor;
  do {
    const q = new URLSearchParams({ types: 'ITEM,MODIFIER_LIST,CATEGORY' });
    if (cursor) q.set('cursor', cursor);
    const page = await square(env, '/v2/catalog/list?' + q);
    objects.push(...(page.objects || []));
    cursor = page.cursor;
  } while (cursor);
  const location = (await square(env, `/v2/locations/${loc}`)).location || {};
  const menu = buildMenu(objects, loc, location, new Date());
  ctx?.waitUntil?.(cache.put(key, new Response(JSON.stringify(menu), { headers: { 'cache-control': `max-age=${MENU_TTL}` } })));
  return menu;
}

export function buildMenu(objects, loc, location, now) {
  const here = o => !o.is_deleted && (o.present_at_all_locations ? !(o.absent_at_location_ids || []).includes(loc) : (o.present_at_location_ids || []).includes(loc));
  const soldOut = overrides => (overrides || []).some(o => o.location_id === loc && o.sold_out && (!o.sold_out_valid_until || new Date(o.sold_out_valid_until) > now));
  const cats = {}, lists = {}, items = [];
  for (const o of objects) if (o.type === 'CATEGORY') cats[o.id] = o.category_data?.name || '';
  for (const o of objects) {
    if (o.type !== 'MODIFIER_LIST' || !here(o)) continue;
    const d = o.modifier_list_data || {};
    const mods = (d.modifiers || []).filter(here).map(m => ({
      id: m.id, name: m.modifier_data?.name || '', price: m.modifier_data?.price_money?.amount || 0,
      sold: soldOut(m.modifier_data?.location_overrides),
    }));
    lists[o.id] = { name: d.name || '', mods, min: d.min_selected_modifiers, max: d.max_selected_modifiers, single: d.selection_type === 'SINGLE' };
  }
  for (const o of objects) {
    if (o.type !== 'ITEM' || !here(o)) continue;
    const d = o.item_data || {};
    if (d.is_archived) continue;
    const vars = (d.variations || []).filter(here)
      .filter(v => v.item_variation_data?.pricing_type !== 'VARIABLE_PRICING' && v.item_variation_data?.price_money)
      .map(v => ({ id: v.id, name: v.item_variation_data.name || 'Regular', price: v.item_variation_data.price_money.amount, sold: soldOut(v.item_variation_data.location_overrides) }));
    if (!vars.length) continue;
    const mods = (d.modifier_list_info || []).filter(i => i.enabled !== false && lists[i.modifier_list_id]).map(i => {
      const L = lists[i.modifier_list_id];
      const min = i.min_selected_modifiers >= 0 ? i.min_selected_modifiers : L.min >= 0 ? L.min : 0;
      const max = i.max_selected_modifiers > 0 ? i.max_selected_modifiers : L.max > 0 ? L.max : L.single ? 1 : L.mods.length;
      return { list: i.modifier_list_id, min, max };
    });
    const catId = d.categories?.[0]?.id || d.category_id;
    items.push({ id: o.id, name: d.name || '', desc: d.description_plaintext || d.description || '', cat: cats[catId] || '', sold: vars.every(v => v.sold), vars, mods });
  }
  for (const L of Object.values(lists)) { delete L.min; delete L.max; delete L.single; }
  const { open, hoursNote } = openNow(location, now);
  return { items, lists, open, hoursNote, at: now.toISOString() };
}

// Uses the business hours set on the Square location. No hours set → always open.
export function openNow(location, now) {
  const periods = location.business_hours?.periods || [];
  if (!periods.length) return { open: true, hoursNote: '' };
  const tz = location.timezone || 'America/Los_Angeles';
  const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const day = p.find(x => x.type === 'weekday').value.toUpperCase().slice(0, 3);
  const hm = `${p.find(x => x.type === 'hour').value}:${p.find(x => x.type === 'minute').value}`;
  const today = periods.filter(x => x.day_of_week === day);
  const open = today.some(x => hm >= x.start_local_time.slice(0, 5) && hm < x.end_local_time.slice(0, 5));
  const fmt = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };
  const later = today.find(x => x.start_local_time.slice(0, 5) > hm);
  return { open, hoursNote: open ? '' : later ? `Opens today at ${fmt(later.start_local_time)}.` : 'Check the hours on the site.' };
}

/* ------------------------------------------------------------ cart checks */
// The browser's cart is never trusted: every line is matched against the live menu,
// sold-out things are refused, and required choices (milk, size, hot/iced) must be made.
export function checkLines(lines, menu) {
  if (!Array.isArray(lines) || !lines.length) throw httpError(400, 'Your order is empty.');
  if (lines.length > MAX_LINES) throw httpError(400, 'That’s a big order. Please call the café for catering.');
  const byVar = new Map();
  for (const it of menu.items) for (const v of it.vars) byVar.set(v.id, { it, v });
  return lines.map(l => {
    const hit = byVar.get(l?.variationId);
    if (!hit) throw httpError(409, 'Something in your order is no longer on the menu. Remove it and try again.', 'GONE');
    const { it, v } = hit;
    const qty = Number(l.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) throw httpError(400, `Quantity for ${it.name} must be 1 to ${MAX_QTY}.`);
    if (it.sold || v.sold) throw httpError(409, `${it.name}${it.vars.length > 1 ? ` (${v.name})` : ''} just sold out. Remove it to continue.`, 'SOLD_OUT');
    const picked = [...new Set(Array.isArray(l.modifierIds) ? l.modifierIds : [])];
    const used = new Set();
    for (const m of it.mods) {
      const L = menu.lists[m.list];
      const chosen = L.mods.filter(x => picked.includes(x.id));
      chosen.forEach(x => used.add(x.id));
      if (chosen.length < m.min) throw httpError(400, `Choose ${L.name.replace(/ required$/i, '')} for ${it.name}.`);
      if (chosen.length > m.max) throw httpError(400, `Too many choices for ${L.name} on ${it.name}.`);
      const out = chosen.find(x => x.sold);
      if (out) throw httpError(409, `${out.name} is sold out right now. Pick something else for ${it.name}.`, 'SOLD_OUT');
    }
    if (picked.some(id => !used.has(id))) throw httpError(400, `One of the options on ${it.name} isn’t available.`);
    const note = typeof l.note === 'string' ? l.note.trim().slice(0, 120) : '';
    return { catalog_object_id: v.id, quantity: String(qty), modifiers: picked.map(id => ({ catalog_object_id: id })), ...(note ? { note } : {}) };
  });
}

/* ------------------------------------------------------------ quote + pay */
async function quote(env, lineItems) {
  const { order } = await square(env, '/v2/orders/calculate', { order: { location_id: env.SQUARE_LOCATION_ID, line_items: lineItems, pricing_options: { auto_apply_taxes: true } } });
  return { total: order.total_money.amount, tax: order.total_tax_money?.amount || 0, subtotal: order.total_money.amount - (order.total_tax_money?.amount || 0) };
}

async function pay(env, lineItems, body) {
  const name = String(body.name || '').trim().slice(0, 60);
  const phone = String(body.phone || '').replace(/[^\d+]/g, '');
  const email = String(body.email || '').trim().slice(0, 120);
  const key = String(body.idempotencyKey || '');
  if (!name) throw httpError(400, 'Add a name for the pickup shelf.');
  if (!/^\+?\d{10,15}$/.test(phone)) throw httpError(400, 'Add a phone number so the café can reach you about the order.');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw httpError(400, 'That email address doesn’t look right.');
  if (!/^[\w-]{16,40}$/.test(key)) throw httpError(400, 'Refresh the page and try again.');
  if (typeof body.sourceId !== 'string' || !body.sourceId) throw httpError(400, 'Payment details are missing.');
  // Same idempotency key → Square returns the same order and payment instead of charging twice.
  const { order } = await square(env, '/v2/orders', {
    idempotency_key: key + '-o',
    order: {
      location_id: env.SQUARE_LOCATION_ID,
      reference_id: 'web',
      source: { name: 'Website' },
      line_items: lineItems,
      pricing_options: { auto_apply_taxes: true },
      fulfillments: [{
        type: 'PICKUP', state: 'PROPOSED',
        pickup_details: {
          recipient: { display_name: name, phone_number: phone.startsWith('+') ? phone : '+1' + phone.replace(/^1(?=\d{10}$)/, ''), ...(email ? { email_address: email } : {}) },
          schedule_type: 'ASAP', prep_time_duration: 'PT10M',
          note: 'Ordered on the website',
        },
      }],
    },
  });
  if (body.expectTotal != null && Number(body.expectTotal) !== order.total_money.amount) {
    throw httpError(409, 'Prices changed since you opened checkout. Check the new total and pay again.', 'PRICE_CHANGED');
  }
  const { payment } = await square(env, '/v2/payments', {
    idempotency_key: key + '-p',
    source_id: body.sourceId,
    ...(typeof body.verificationToken === 'string' ? { verification_token: body.verificationToken } : {}),
    amount_money: order.total_money,
    order_id: order.id,
    location_id: env.SQUARE_LOCATION_ID,
    autocomplete: true,
    ...(email ? { buyer_email_address: email } : {}),
    note: `Website pickup · ${name}`,
  });
  return {
    orderId: order.id,
    ticket: order.id.slice(-4).toUpperCase(),
    total: order.total_money.amount,
    receiptUrl: payment.receipt_url || null,
    status: payment.status,
    // Lets this buyer review this order later (checked again by the Worker when they post).
    reviewToken: reviewsOn(env) ? await reviewToken(env, order.id) : null,
  };
}

/* ------------------------------------------------------------ helpers */
function corsFor(req, env) {
  const origin = req.headers.get('origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  const h = { 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' };
  if (origin && allowed.includes(origin)) h['access-control-allow-origin'] = origin;
  return h;
}
async function readJson(req) {
  if (!(req.headers.get('content-type') || '').includes('application/json')) throw httpError(415, 'Expected JSON.');
  const text = await req.text();
  if (text.length > 20000) throw httpError(413, 'Order too large.');
  try { return JSON.parse(text); } catch { throw httpError(400, 'Bad request.'); }
}
function httpError(status, message, code) { const e = new Error(message); e.status = status; e.code = code; return e; }
const json = (data, status, headers) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
