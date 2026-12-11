/* AGIIT. review board — the Worker side.

   Two ways in, one approval step, one board:
     • Site reviews: after paying online, the buyer gets a signed link to review THAT order. The Worker
       looks the order up in Square, so the ticket shows exactly what they ordered.
     • Google reviews: a scheduled job (every 30 min) pulls new reviews from AGIIT's Google Business
       Profile once the owner connects it.
   Every review waits in a queue until the owner taps Approve or Hold back (link by email or webhook).

   Hold-back reasons are a fixed list about content (spam, abuse, personal info, off-topic, not a real
   visit). There is deliberately no "bad rating" reason: the FTC's 2024 review rule (16 CFR 465.7) bars
   hiding reviews for being negative, and Google bans asking only happy customers to post.

     GET  /reviews              Approved reviews for the board (public).
     POST /reviews              A buyer's review of their order {orderId, token, stars, text, name}.
     GET  /reviews/check        Owner page for one review (?id=&sig= from the notification).
     POST /reviews/check        Owner decision (form: id, sig, action=approve|hold, reason).
     GET  /reviews/queue        Owner page listing everything waiting (?sig= — see README).

   Settings: REVIEWS (KV namespace binding), REVIEW_SECRET (secret). Optional notifications:
   OWNER_EMAIL + RESEND_API_KEY (+ NOTIFY_FROM), or NOTIFY_WEBHOOK (Slack/Discord-style JSON post).
   Optional Google import: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN (secrets) and
   GOOGLE_LOCATION ("accounts/…/locations/…"). GOOGLE_PLACE_ID sets the "Post on Google" link. */

export const HOLD_REASONS = {
  spam: 'Spam or advertising',
  abuse: 'Hateful, threatening or explicit language',
  personal: 'Shares someone’s personal information',
  offtopic: 'Not about AGIIT, its food or its service',
  fake: 'Not a real visit (duplicate or posted on someone else’s behalf)',
};
const BOARD_MAX = 500;
const PLACE_ID = 'ChIJiRs1KAC5woARAr3-5xZjdag';
const STARS = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

/* ------------------------------------------------------------ signing */
const enc = new TextEncoder();
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
  return btoa(String.fromCharCode(...sig)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '').slice(0, 32);
}
const same = (a, b) => typeof a === 'string' && a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;
export const reviewToken = (env, orderId) => hmac(env.REVIEW_SECRET, 'review:' + orderId);
export const ownerSig = (env, id) => hmac(env.REVIEW_SECRET, 'owner:' + id);
export const queueSig = env => hmac(env.REVIEW_SECRET, 'queue');
export const reviewsOn = env => !!(env.REVIEWS && env.REVIEW_SECRET);
export const googleReviewUrl = env => `https://search.google.com/local/writereview?placeid=${encodeURIComponent(env.GOOGLE_PLACE_ID || PLACE_ID)}`;

/* ------------------------------------------------------------ routes */
export async function handleReviews(req, env, ctx, { cors, square, httpError, json, readJson }) {
  const url = new URL(req.url);
  const path = url.pathname;
  if (req.method === 'GET' && path === '/reviews') {
    const board = reviewsOn(env) ? await getBoard(env) : [];
    return json({ on: reviewsOn(env), reviews: board, google: googleReviewUrl(env) }, 200, { ...cors, 'cache-control': 'public, max-age=30' });
  }
  if (!reviewsOn(env)) throw httpError(503, 'Reviews are not set up yet.');

  if (req.method === 'POST' && path === '/reviews') {
    if (cors['access-control-allow-origin'] == null) throw httpError(403, 'This site is not allowed to post reviews.');
    const body = await readJson(req);
    const review = await siteReview(env, body, square, httpError);
    await queue(env, review, url.origin);
    return json({ status: 'pending' }, 200, cors);
  }

  if (path === '/reviews/check') {
    const form = req.method === 'POST' ? new URLSearchParams(await req.text()) : url.searchParams;
    const id = form.get('id') || '';
    if (!same(form.get('sig'), await ownerSig(env, id))) return page('Link not valid', '<p>This approval link isn’t valid. Open the newest one from your notification, or the queue page.</p>', 403);
    if (req.method === 'POST') return page(...await decide(env, id, form.get('action'), form.get('reason')));
    const r = await env.REVIEWS.get('pending:' + id, 'json');
    if (!r) return page('Already handled', '<p>This review was already approved or held back.</p>');
    return page('New review for AGIIT.', ownerCard(r, id, form.get('sig')));
  }

  if (req.method === 'GET' && path === '/reviews/queue') {
    if (!same(url.searchParams.get('sig'), await queueSig(env))) return page('Link not valid', '<p>This queue link isn’t valid.</p>', 403);
    const list = await env.REVIEWS.list({ prefix: 'pending:' });
    const rows = [];
    for (const k of list.keys) {
      const r = await env.REVIEWS.get(k.name, 'json');
      if (!r) continue;
      const id = k.name.slice(8);
      rows.push(`<li><a href="/reviews/check?id=${esc(id)}&sig=${await ownerSig(env, id)}">${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)} ${esc(r.name)} · ${r.source === 'google' ? 'Google' : 'Order #' + esc(r.ticket)}</a><br><span>${esc(r.text.slice(0, 90))}${r.text.length > 90 ? '…' : ''}</span></li>`);
    }
    return page('Reviews waiting', rows.length ? `<ul class="q">${rows.join('')}</ul>` : '<p>Nothing waiting. New reviews show up here and in your notifications.</p>');
  }
  throw httpError(404, 'Not found');
}

/* ------------------------------------------------------------ site reviews */
async function siteReview(env, body, square, httpError) {
  const orderId = String(body.orderId || '');
  if (!/^[\w-]{6,64}$/.test(orderId) || !same(String(body.token || ''), await reviewToken(env, orderId))) throw httpError(403, 'This review link isn’t valid for that order.');
  const stars = Number(body.stars);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) throw httpError(400, 'Pick 1 to 5 stars.');
  const text = clean(body.text, 600);
  if (text.length < 2) throw httpError(400, 'Write a few words about it.');
  const name = shortName(body.name);
  if (!name) throw httpError(400, 'Add the name to show on your ticket.');
  if (await env.REVIEWS.get('order:' + orderId)) throw httpError(409, 'This order already has a review. Thanks!', 'DONE');

  const { order } = await square(`/v2/orders/${encodeURIComponent(orderId)}`);
  if (!order || order.location_id !== env.SQUARE_LOCATION_ID || order.state === 'CANCELED') throw httpError(404, 'We couldn’t find that order.');
  return {
    id: newId(), source: 'site', name, stars, text,
    items: orderItems(order), ticket: order.id.slice(-4).toUpperCase(), orderId,
    at: new Date().toISOString(), visit: order.created_at || null,
  };
}

// "2× Do U Latte · 20 Oz, Oat Milk, Half Sweet" — what goes on the ticket.
export function orderItems(order) {
  return (order.line_items || []).map(l => {
    const opts = [l.variation_name, ...(l.modifiers || []).map(m => m.name)].filter(x => x && !/^regular$/i.test(x));
    const q = Number(l.quantity) > 1 ? `${Number(l.quantity)}× ` : '';
    return `${q}${l.name || 'Item'}${opts.length ? ` · ${opts.join(', ')}` : ''}`;
  }).slice(0, 12);
}

/* ------------------------------------------------------------ Google */
// Runs from the Worker's cron trigger. Each new Google review goes into the same approval queue.
export async function importGoogle(env, origin) {
  if (!reviewsOn(env) || !env.GOOGLE_REFRESH_TOKEN || !env.GOOGLE_LOCATION) return { skipped: true };
  const tok = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, refresh_token: env.GOOGLE_REFRESH_TOKEN, grant_type: 'refresh_token' }),
  }).then(r => r.json());
  if (!tok.access_token) throw new Error('Google sign-in failed: ' + (tok.error || 'no token'));
  const res = await fetch(`https://mybusiness.googleapis.com/v4/${env.GOOGLE_LOCATION}/reviews?pageSize=50&orderBy=updateTime%20desc`, { headers: { authorization: 'Bearer ' + tok.access_token } });
  if (!res.ok) throw new Error('Google reviews ' + res.status);
  const { reviews = [] } = await res.json();
  let added = 0;
  for (const g of reviews) {
    if (!g.reviewId || !g.comment || await env.REVIEWS.get('google:' + g.reviewId)) continue;
    await env.REVIEWS.put('google:' + g.reviewId, '1');
    await queue(env, {
      id: newId(), source: 'google', name: shortName(g.reviewer?.displayName) || 'Google user',
      stars: STARS[g.starRating] || 5, text: clean(g.comment, 1500), items: [],
      at: g.createTime || new Date().toISOString(), url: `https://www.google.com/maps/place/?q=place_id:${env.GOOGLE_PLACE_ID || PLACE_ID}`,
    }, origin || env.PUBLIC_URL || '');
    added++;
  }
  return { added };
}

/* ------------------------------------------------------------ queue + decisions */
async function queue(env, review, origin) {
  await env.REVIEWS.put('pending:' + review.id, JSON.stringify(review));
  if (review.orderId) await env.REVIEWS.put('order:' + review.orderId, review.id);
  const link = `${env.PUBLIC_URL || origin}/reviews/check?id=${review.id}&sig=${await ownerSig(env, review.id)}`;
  await notifyOwner(env, review, link).catch(e => console.error('notify failed', e));
}

async function decide(env, id, action, reason) {
  const r = await env.REVIEWS.get('pending:' + id, 'json');
  if (!r) return ['Already handled', '<p>This review was already approved or held back.</p>'];
  if (action === 'approve') {
    const board = await getBoard(env);
    board.unshift(publicReview(r));
    board.sort((a, b) => String(b.at).localeCompare(String(a.at)));
    await env.REVIEWS.put('board', JSON.stringify(board.slice(0, BOARD_MAX)));
    await env.REVIEWS.delete('pending:' + id);
    return ['On the board', `<p>${esc(r.name)}’s review is on the board now.</p>`];
  }
  if (action === 'hold') {
    if (!HOLD_REASONS[reason]) return ['Pick a reason', `<p>Choose why it’s being held back. A low rating on its own isn’t a reason.</p><p><a href="javascript:history.back()">Go back</a></p>`, 400];
    // Kept, with the reason, so there's a record of why anything was not posted.
    await env.REVIEWS.put('held:' + id, JSON.stringify({ ...r, held: { reason, at: new Date().toISOString() } }));
    await env.REVIEWS.delete('pending:' + id);
    return ['Held back', `<p>Held back: ${esc(HOLD_REASONS[reason])}.</p>`];
  }
  return ['Choose an action', '<p>Tap Approve or Hold back.</p>', 400];
}

async function getBoard(env) { return (await env.REVIEWS.get('board', 'json')) || []; }
const publicReview = r => ({ id: r.id, source: r.source, name: r.name, stars: r.stars, text: r.text, items: r.items || [], ticket: r.ticket || null, at: r.at, url: r.url || null });

async function notifyOwner(env, r, link) {
  const what = r.source === 'google' ? 'Google review' : `review of order #${r.ticket}`;
  const line = `${'★'.repeat(r.stars)}${'☆'.repeat(5 - r.stars)} New ${what} from ${r.name}: “${r.text.slice(0, 140)}${r.text.length > 140 ? '…' : ''}”`;
  const jobs = [];
  if (env.RESEND_API_KEY && env.OWNER_EMAIL) {
    jobs.push(fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.NOTIFY_FROM || 'AGIIT reviews <onboarding@resend.dev>', to: env.OWNER_EMAIL,
        subject: `New ${what} · ${r.stars}★`,
        html: `<p>${esc(line)}</p>${r.items?.length ? `<p>Ordered: ${esc(r.items.join(', '))}</p>` : ''}<p><a href="${esc(link)}">Approve or hold back</a></p>`,
      }),
    }));
  }
  if (env.NOTIFY_WEBHOOK) jobs.push(fetch(env.NOTIFY_WEBHOOK, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: `${line}\n${link}`, content: `${line}\n${link}` }) }));
  await Promise.all(jobs);
}

/* ------------------------------------------------------------ owner pages */
function ownerCard(r, id, sig) {
  const reasons = Object.entries(HOLD_REASONS).map(([k, v]) => `<label><input type="radio" name="reason" value="${k}"> ${esc(v)}</label>`).join('');
  return `
  <article class="card">
    <p class="meta">${r.source === 'google' ? 'Google review' : `Website order #${esc(r.ticket)}`} · ${esc(new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }))}</p>
    <p class="stars" aria-label="${r.stars} out of 5 stars">${'★'.repeat(r.stars)}<span>${'★'.repeat(5 - r.stars)}</span></p>
    <blockquote>${esc(r.text)}</blockquote>
    <p class="who">${esc(r.name)}</p>
    ${r.items?.length ? `<ul class="items">${r.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : ''}
  </article>
  <form method="post" action="/reviews/check">
    <input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="sig" value="${esc(sig)}">
    <button class="go" name="action" value="approve">Approve · put it on the board</button>
    <details><summary>Hold back instead</summary>
      <fieldset><legend>Why? (pick one)</legend>${reasons}</fieldset>
      <p class="rule">A low rating or criticism isn’t a reason to hold a review back. Hiding negative reviews is against the FTC’s review rule.</p>
      <button class="hold" name="action" value="hold">Hold back</button>
    </details>
  </form>`;
}

export function ownerPageHtml(title, inner) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title>
<style>
body{margin:0;background:#f6f5f1;color:#111110;font:16px/1.5 system-ui,sans-serif;padding:24px 18px 48px}
main{max-width:440px;margin:0 auto}
h1{font-size:26px;line-height:1.1;margin:0 0 18px;letter-spacing:-.02em}
.card{background:#fff;border:1px solid #dedbd3;border-radius:14px;padding:18px}
.meta{margin:0;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#8a877f}
.stars{margin:6px 0 0;color:#d7402a;font-size:20px;letter-spacing:2px}.stars span{color:#dedbd3}
blockquote{margin:10px 0 0;font-size:19px;line-height:1.35}
.who{margin:10px 0 0;font-weight:600}
.items{margin:12px 0 0;padding:12px 0 0;border-top:1px dashed #dedbd3;list-style:none;font-size:14px;color:#4a4944}
form{margin-top:18px;display:grid;gap:12px}
button{font:inherit;font-weight:600;border:0;border-radius:99px;padding:14px 18px;cursor:pointer;width:100%}
.go{background:#111110;color:#f6f5f1}.hold{background:#fff;border:1px solid #111110;margin-top:10px}
details{border:1px solid #dedbd3;border-radius:14px;padding:12px 14px;background:#fff}summary{cursor:pointer;font-weight:600}
fieldset{border:0;padding:0;margin:12px 0 0;display:grid;gap:8px}legend{font-size:13px;color:#4a4944;margin-bottom:6px}
label{display:flex;gap:8px;align-items:flex-start;font-size:15px}
.rule{font-size:13px;color:#4a4944;margin:12px 0 0}
.q{list-style:none;padding:0;margin:0;display:grid;gap:10px}.q li{background:#fff;border:1px solid #dedbd3;border-radius:12px;padding:12px 14px}.q a{font-weight:600}.q span{font-size:14px;color:#4a4944}
</style></head><body><main><h1>${esc(title)}</h1>${inner}</main></body></html>`;
}
const page = (title, inner, status = 200) => new Response(ownerPageHtml(title, inner), { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });

/* ------------------------------------------------------------ helpers */
function shortName(n) {
  const parts = String(n || '').replace(/[<>]/g, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const first = parts[0].slice(0, 20);
  return parts.length > 1 ? `${first} ${parts[parts.length - 1][0].toUpperCase()}.` : first;
}
const clean = (t, max) => String(t || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const newId = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
