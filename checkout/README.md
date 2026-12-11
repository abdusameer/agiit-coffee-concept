# Online checkout (Square)

Customers pick sizes and options, pay on the website by card or Cash App Pay, and the order shows up in AGIIT's Square Order Manager as a pickup order, the same place Cash App orders land.

The menu, prices and sold-out items are read live from AGIIT's Square account, so there's no admin page. When the café runs out of something, staff mark it **Sold out** in Square (POS app: tap the item → Mark sold out, or Dashboard → Items). The website shows it as sold out within about 30 seconds and refuses to charge for it. Price changes made in Square show up the same way.

Fees: Square's online rate, 2.9% + 30¢ per order (Square's published rate; check it on the owner's account).

## How it fits together

| Part | Where | Holds secrets? |
|---|---|---|
| Website (`index.html`, `checkout.js`, `app.js`) | GitHub Pages | No |
| Checkout Worker (`worker.js`) | Cloudflare Workers (free plan is enough) | Yes, the Square access token |
| Payments, orders, receipts | AGIIT's Square account | — |

When the `<meta name="agiit-checkout">` tag in `index.html` is empty, or the Worker can't be reached, the site falls back to sending orders to AGIIT's Cash App page.

## Setup

**1. The owner creates the Square developer app** (must be done with the owner's Square login):
- Go to developer.squareup.com, sign in with the café's Square account, and create an application.
- Under **Sandbox**, copy the *Sandbox Application ID* and *Sandbox Access Token*.
- Under **Locations** (sandbox), copy the location ID. Or run step 2, which prints it.

**2. Fill the sandbox with AGIIT's menu** (test mode only):
```bash
SQUARE_ACCESS_TOKEN=<sandbox access token> node checkout/seed-sandbox.mjs
```

**3. Deploy the Worker** (from the `checkout/` folder):
```bash
npx wrangler login
npx wrangler secret put SQUARE_ACCESS_TOKEN
npx wrangler deploy
```
Put the Application ID and location ID in `wrangler.toml` first. Keep `SQUARE_ENV = "sandbox"`.

**4. Point the site at it:** set `<meta name="agiit-checkout" content="https://agiit-checkout.<account>.workers.dev">` in `index.html`.

**5. Test** with Square's sandbox test cards (card `4111 1111 1111 1111`, any future date, any CVV, any ZIP). Cash App Pay in sandbox shows a test QR code. The drawer shows a "Test mode" badge until production keys are used.

**6. Go live** (owner's decision): swap in the *Production* Application ID, location ID and access token, set `SQUARE_ENV = "production"`, and deploy again.

## Testing without any keys

```bash
node checkout/test-worker.mjs    # 19 checks against a fake Square API
node checkout/dev-server.mjs     # fake checkout on http://127.0.0.1:8787
```
With the dev server running, set the meta tag to `http://127.0.0.1:8787` locally (don't commit that) to click through the whole flow. `curl -X POST 'http://127.0.0.1:8787/__sold?name=Latte'` pretends to be the owner marking Latte sold out.

## What the Worker checks before charging

- Every item, size and option is matched against the live Square menu. The prices the browser sends are ignored; Square prices the order.
- Nothing sold out is charged, and required choices (milk, hot or iced, bagel) must be picked.
- Orders are paused outside the business hours set on the Square location.
- Retrying with the same checkout key reuses the same order and payment, so a double tap can't charge twice.
- If the price changed between showing the total and paying, it stops and shows the new total.
- Only the sites listed in `ALLOWED_ORIGINS` can place orders.

`menu-snapshot.json` is AGIIT's public Cash App menu as of Dec 10 2026. It's only used to fill the sandbox and for the tests.
