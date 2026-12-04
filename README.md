# Send Home Bulawayo (MVP)

Pay from the UK or South Africa; a Bulawayo team buys groceries (or a restaurant meal) at the till, sends the itemised till receipt, and delivers to family.

Mobile-first installable PWA. Plain HTML/CSS/JS modules with no build step.

## Status

- **Backend:** runs in **demo mode** (data lives in the browser's localStorage). The Supabase schema in `supabase/` is written and tested locally, but not yet deployed: it needs its own Supabase project (see below).
- **Payments:** **TEST placeholder only.** Checkout asks "TEST MODE: record as paid?" and no card is charged. There is no Stripe integration yet.

## Run it locally

```sh
cd send-home-bulawayo
python3 -m http.server 8080
# open http://localhost:8080 at phone width (browser dev tools, device toolbar)
```

- **Demo ops login:** `ops@demo.local` / `demo-ops-2026` (demo mode only).
- **Reset demo data:** Account → "Reset demo data".

## What's in it

**Customer side**
- Catalogue with USD indicative till prices from OK, TM Pick n Pay and Spar, each showing "price checked <date>". Items older than 48h are greyed out and can't be ordered.
- Hampers priced at shelf cost + 12%. Feature and hamper cards only show 🔐 "Tap to see price"; the price appears after a tap.
- Own list / personal shop request, with a substitution preference (like-for-like, ask me on WhatsApp, or skip).
- Restaurants and menus.

**Fees**

| | Shopper fee | Delivery: corridor (Hillside, Suburbs, Famona, CBD, Kumalo, Bradfield, Burnside) | Delivery: rest of city |
|---|---|---|---|
| Groceries, one-off | 8% (min $3) | $4.50 | $6.00 |
| Groceries, monthly "Groceries for Family" | 6% (min $2.50) | $4.50 | $6.00 |
| Restaurant food | none | $2.00 | $3.00 |

- The restaurant pays a commission (default 8%, editable per restaurant).
- **5% till-price buffer** is charged up front. The basket is an estimate, and goods are charged at the till price. After shopping, ops records the receipt photo and till total, and the app works out the final cost and the refund due. If the till goes over the buffer, it shows "payer approval needed".

**Tracking and accounts**
- Order tracking: paid → shopping → out for delivery → delivered. A receipt photo is required before dispatch.
- Payer sign-up and sign-in.
- About / terms / privacy page.

**Ops (`#/ops`)**
- Orders by status, receipt photo upload (phone camera) and till total.
- Prices tab: inline edit (type and press Enter), ✓ to confirm an unchanged price, and "mark all shown as checked".
- CSV upload: export, edit, then paste or upload. You get a preview diff before applying.
- Restaurants: commission %, hide/show, add new.
- Price history with % change.

## Daily price routine (ops, about 15 min)

1. Ops → CSV upload → **Download current prices**.
2. Update `price_usd` from the shelf, website or WhatsApp price lists. Leave rows unchanged if the price is the same: they count as "checked today".
3. Paste or upload → **Preview** → **Apply**.
4. Ops → Prices → "Needs checking" should be empty.

CSV columns: `sku,name,category,store,unit,price_usd,restaurant`. Leave `restaurant` empty for groceries. For a menu item, put the restaurant's short code.

## Moving to Supabase (when a dedicated project exists)

Use a **new, dedicated** Supabase project. Do not share an existing app's project: the auth users and auth triggers would collide.

1. SQL editor: run `supabase/schema.sql`, then `supabase/seed.sql`.
2. Sign up in the app, then make yourself ops: `update public.profiles set role='ops' where id = (select id from auth.users where email='you@…');`
3. In `js/config.js`, set `backend: 'supabase'`, `supabaseUrl` and `supabaseAnonKey`. The anon key is public by design; **never** put the service-role key in the client.
4. Auth → URL configuration: set the site URL to wherever the app is hosted.

Security model:
- RLS is on every table.
- Payers see only their own orders.
- Prices and fees are recomputed on the server in `place_order`, so the client can't change them.
- Receipts sit in a private storage bucket, readable only by ops and the order's payer.

## Going live with card payments

1. Create a Stripe account (business owner's details).
2. Add a Supabase Edge Function that creates a Stripe Checkout Session for an order's `total_charged`, using the **secret key held server-side**.
3. Add a webhook (`checkout.session.completed`) that marks the order paid.
4. Run `update settings set test_payments_enabled=false;` and set `payments: 'stripe'` in config.
5. Refunds of the unused buffer are done from Stripe against the order (manual at first).

## Tests

`qa/` holds the scripts used for QA. You can run them from a folder that has `@electric-sql/pglite` and `puppeteer-core` installed.
- `schema_test.mjs`: RLS and RPC tests against the real schema in PGlite.
- `e2e.mjs`: full mobile-width order (390×844), 31 checks, with screenshots.
