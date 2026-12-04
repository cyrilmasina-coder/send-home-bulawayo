import { CONFIG } from './config.js';
import { money, r2, quote, zoneFor, isStale, hamperPrice, hamperCost, hamperStale, reconcile, fmtDate, fmtDateTime,
  CORRIDOR, OTHER_SUBURBS, STALE_HOURS, BUFFER_PCT, serviceFee } from './pricing.js';

const { api } = CONFIG.backend === 'supabase' ? await import('./api-supabase.js') : await import('./api-demo.js');

// ---------------------------------------------------------------- state
const S = { user: null, cat: { items: [], hampers: [], restaurants: [] }, bySku: {}, byId: {}, revealed: new Set(), q: '', catFilter: 'All', opsFilter: 'paid', opsPriceFilter: 'stale', csvPreview: null };
const BKEY = 'shb_basket_v1';
const emptyBasket = () => ({ type: 'grocery', restaurant_id: null, lines: [], own: { list: '', budget: 0 }, kind: 'one_off' });
let basket = JSON.parse(localStorage.getItem(BKEY) || 'null') || emptyBasket();
const saveBasket = () => { localStorage.setItem(BKEY, JSON.stringify(basket)); updateBadge(); };

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const view = () => $('#view');
function toast(msg, bad = false) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(t._h); t._h = setTimeout(() => (t.className = 'toast'), 3200); }
const STATUS = { awaiting_payment: 'Awaiting payment', paid: 'Paid', shopping: 'Shopping', out_for_delivery: 'Out for delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
const SUBS = { like_for_like: 'Like-for-like swap (same size, within 10%)', ask_me: 'Ask me on WhatsApp first', skip: 'Skip it, refund me' };
const checked = it => isStale(it.price_updated_at)
  ? `<span class="chk stale">Price being re-checked</span>`
  : `<span class="chk">Price checked ${esc(fmtDate(it.price_updated_at))}</span>`;

async function loadCatalogue() {
  S.cat = await api.catalogue();
  S.bySku = Object.fromEntries(S.cat.items.map(i => [i.sku, i]));
  S.byId = Object.fromEntries(S.cat.items.map(i => [i.id, i]));
}

// ---------------------------------------------------------------- basket logic
function basketLines() {
  return basket.lines.map(l => {
    if (l.kind === 'hamper') {
      const h = S.cat.hampers.find(x => x.id === l.id);
      if (!h) return { ...l, missing: true, name: 'Hamper no longer available', price: 0 };
      return { ...l, name: h.name, unit: '', price: hamperPrice(h, S.bySku), stale: hamperStale(h, S.bySku) };
    }
    const it = S.byId[l.id];
    if (!it) return { ...l, missing: true, name: 'Item no longer available', price: 0 };
    return { ...l, name: it.name, unit: it.unit, price: it.price_usd, stale: isStale(it.price_updated_at) };
  });
}
const basketGoods = () => r2(basketLines().reduce((a, l) => a + (l.missing ? 0 : l.price * l.qty), 0) + (basket.type === 'grocery' ? Number(basket.own.budget || 0) : 0));
const basketCount = () => basket.lines.reduce((a, l) => a + l.qty, 0) + (basket.type === 'grocery' && basket.own.budget > 0 ? 1 : 0);
function updateBadge() { const b = $('#badge'); if (b) { const n = basketCount(); b.textContent = n; b.hidden = !n; } }

function ensureType(type, restaurant_id = null) {
  const sameType = basket.type === type && (type === 'grocery' || basket.restaurant_id === restaurant_id);
  if (sameType || basketCount() === 0) { if (!sameType) { basket = emptyBasket(); basket.type = type; basket.restaurant_id = restaurant_id; if (type === 'food') basket.kind = 'one_off'; } return true; }
  const what = basket.type === 'food' ? 'a restaurant order' : 'a grocery order';
  if (!confirm(`Your basket has ${what}. Restaurant and grocery orders are delivered separately. Empty the basket and start a new one?`)) return false;
  basket = emptyBasket(); basket.type = type; basket.restaurant_id = restaurant_id; if (type === 'food') basket.kind = 'one_off'; return true;
}
function addLine(kind, id, type = 'grocery', restaurant_id = null) {
  if (!ensureType(type, restaurant_id)) return;
  const l = basket.lines.find(x => x.kind === kind && x.id === id);
  if (l) l.qty = Math.min(50, l.qty + 1); else basket.lines.push({ kind, id, qty: 1 });
  saveBasket(); render();
}
function setQty(kind, id, d) {
  const l = basket.lines.find(x => x.kind === kind && x.id === id); if (!l) return;
  l.qty += d; if (l.qty <= 0) basket.lines = basket.lines.filter(x => x !== l); if (l.qty > 50) l.qty = 50;
  if (!basket.lines.length && !(basket.own.budget > 0)) { const k = basket.kind; basket = emptyBasket(); basket.kind = k; }
  saveBasket(); render();
}
const qtyIn = (kind, id) => basket.lines.find(x => x.kind === kind && x.id === id)?.qty || 0;
const stepper = (kind, id, type = 'grocery', rid = '') => {
  const q = qtyIn(kind, id);
  return q ? `<div class="step"><button data-a="dec" data-k="${kind}" data-id="${id}" aria-label="Remove one">−</button><b>${q}</b><button data-a="inc" data-k="${kind}" data-id="${id}" aria-label="Add one">+</button></div>`
           : `<button class="btn sm" data-a="add" data-k="${kind}" data-id="${id}" data-type="${type}" data-rid="${rid}">Add</button>`;
};
// Pricing rule: feature/plan cards show only a lock; the price appears after a tap.
const lockBtn = key => S.revealed.has(key) ? '' : `<button class="lock" data-a="reveal" data-key="${esc(key)}" aria-label="Tap to see price">🔐 <span>Tap to see price</span></button>`;

// ---------------------------------------------------------------- views
const V = {};

V.shop = () => {
  const cats = ['All', ...new Set(S.cat.items.filter(i => !i.restaurant_id).map(i => i.category))];
  const q = S.q.toLowerCase();
  const items = S.cat.items.filter(i => !i.restaurant_id && (S.catFilter === 'All' || i.category === S.catFilter) && (!q || (i.name + ' ' + i.store + ' ' + i.category).toLowerCase().includes(q)))
    .sort((a, b) => (isStale(a.price_updated_at) - isStale(b.price_updated_at)) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const staleN = items.filter(i => isStale(i.price_updated_at)).length;
  return `
  <section class="hero"><h1>Groceries for family in Bulawayo</h1>
    <p>You pay by card from the UK or South Africa. Our Bulawayo team shops at OK, TM Pick n Pay, Spar and Food Lovers, sends you the till receipt, and delivers to the door.</p></section>
  <section class="cards3">
    <a class="feat" href="#/hampers"><span class="em">🧺</span><b>Ready-made hampers</b><small>Staples, family and meat packs</small>${lockBtn('feat-hampers')}${S.revealed.has('feat-hampers') ? `<small class="rev">Priced at shelf cost + 12%. No shopper fee on top.</small>` : ''}</a>
    <a class="feat" href="#/own"><span class="em">📝</span><b>Send your own list</b><small>Their usual brands, a cake, a butcher cut</small>${lockBtn('feat-own')}${S.revealed.has('feat-own') ? `<small class="rev">Till price + 8% shopper fee (min $3) + delivery.</small>` : ''}</a>
    <div class="feat"><span class="em">🔁</span><b>Groceries for Family, monthly</b><small>Same basket every month, pause any time</small>${lockBtn('feat-monthly')}${S.revealed.has('feat-monthly') ? `<small class="rev">6% shopper fee (min $2.50) instead of 8%. Choose "Monthly" at checkout.</small>` : ''}</div>
  </section>
  <div class="note">Prices are <b>indicative till prices</b> from OK, TM Pick n Pay and Spar, checked daily. You pay the real till price: we hold a ${BUFFER_PCT}% buffer and refund the difference against the receipt.</div>
  <div class="toolbar"><input id="q" type="search" placeholder="Search mealie meal, oil, soap…" value="${esc(S.q)}" aria-label="Search the catalogue"></div>
  <div class="chips">${cats.map(c => `<button class="chip ${c === S.catFilter ? 'on' : ''}" data-a="cat" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div>
  ${staleN ? `<p class="muted small">${staleN} item${staleN > 1 ? 's' : ''} below ${staleN > 1 ? 'are' : 'is'} being re-checked (price older than ${STALE_HOURS}h) and can't be added yet.</p>` : ''}
  <ul class="list">${items.map(i => { const st = isStale(i.price_updated_at); return `
    <li class="row ${st ? 'is-stale' : ''}"><div class="grow"><b>${esc(i.name)}</b> <span class="muted">${esc(i.unit)}</span>
      <div class="meta">${esc(i.store)} · ${checked(i)}</div></div>
      <div class="price">${money(i.price_usd)}</div>${st ? '<span class="na">—</span>' : stepper('item', i.id)}</li>`; }).join('') || '<li class="muted">Nothing matches.</li>'}</ul>`;
};

V.hampers = () => `
  <h1>Ready-made hampers</h1>
  <p class="muted">Built from real shelf prices and priced at cost + 12%. The price moves when the shelf prices do.</p>
  ${S.cat.hampers.map(h => { const key = 'h-' + h.id; const st = hamperStale(h, S.bySku); return `
  <article class="card">
    <h2>${esc(h.name)}</h2><p>${esc(h.description)}</p>
    ${S.revealed.has(key) ? `
      <div class="pricebox"><span class="big">${money(hamperPrice(h, S.bySku))}</span><span class="muted small">shelf cost ${money(hamperCost(h, S.bySku))} + 12%</span></div>
      <details><summary>What's inside (${h.items.length} lines)</summary><ul class="inside">${h.items.map(([sku, q]) => { const it = S.bySku[sku]; return `<li>${q} × ${esc(it?.name || sku)} ${esc(it?.unit || '')}${it && isStale(it.price_updated_at) ? ' <span class="chk stale">re-checking</span>' : ''}</li>`; }).join('')}</ul></details>
      ${st ? `<p class="warn">Some prices in this hamper are being re-checked. It can be ordered again once they're updated.</p>` : stepper('hamper', h.id)}`
    : lockBtn(key)}
  </article>`; }).join('')}`;

V.own = () => `
  <h1>Send your own list</h1>
  <article class="card"><p>Write the list the way your family would say it. Our shopper buys it at the till price, follows your swap choice, and sends you the receipt.</p>
  ${S.revealed.has('own-price') ? `<p class="rev">Till price + 8% shopper fee (min $3), or 6% (min $2.50) on a monthly plan, + delivery. You set a budget; we hold it plus a ${BUFFER_PCT}% buffer and refund what isn't spent.</p>` : lockBtn('own-price')}
  <label>Shopping list<textarea id="ownList" rows="6" maxlength="2000" placeholder="e.g. 10kg Red Seal roller meal, 2L Raha oil, Lifebuoy soap x3, small birthday cake from Food Lovers">${esc(basket.type === 'grocery' ? basket.own.list : '')}</textarea></label>
  <label>Budget for the goods (USD)<input id="ownBudget" type="number" inputmode="decimal" min="0" max="500" step="1" value="${basket.type === 'grocery' && basket.own.budget ? basket.own.budget : ''}" placeholder="e.g. 40"></label>
  <button class="btn" data-a="ownSave">Add list to basket</button></article>`;

V.food = () => `
  <h1>Restaurant meals</h1>
  <p class="muted">Hot meals and cakes from Bulawayo kitchens, delivered to your family. Menu prices are checked daily.</p>
  ${S.cat.restaurants.map(r => `<a class="card link" href="#/food/${r.id}"><h2>${esc(r.name)}</h2><p class="muted">${esc(r.suburb)} · ${S.cat.items.filter(i => i.restaurant_id === r.id).length} dishes</p>
    ${lockBtn('r-' + r.id)}${S.revealed.has('r-' + r.id) ? `<p class="rev">Menu price + delivery ($2.00 in Hillside, Suburbs, Famona, CBD; $3.00 elsewhere). No service fee.</p>` : ''}</a>`).join('') || '<p class="muted">No restaurants yet.</p>'}`;

V.menu = id => {
  const r = S.cat.restaurants.find(x => x.id === id); if (!r) return `<p>Restaurant not found. <a href="#/food">Back</a></p>`;
  const items = S.cat.items.filter(i => i.restaurant_id === id).sort((a, b) => (isStale(a.price_updated_at) - isStale(b.price_updated_at)) || a.category.localeCompare(b.category));
  return `<a href="#/food" class="back">← Restaurants</a><h1>${esc(r.name)}</h1><p class="muted">${esc(r.suburb)}</p>
  <ul class="list">${items.map(i => { const st = isStale(i.price_updated_at); return `<li class="row ${st ? 'is-stale' : ''}"><div class="grow"><b>${esc(i.name)}</b><div class="meta">${esc(i.category)} · ${checked(i)}</div></div>
    <div class="price">${money(i.price_usd)}</div>${st ? '<span class="na">—</span>' : stepper('item', i.id, 'food', r.id)}</li>`; }).join('')}</ul>`;
};

function suburbOptions(sel) {
  return `<option value="">Choose suburb…</option><optgroup label="Corridor (cheaper delivery)">${CORRIDOR.map(s => `<option ${s === sel ? 'selected' : ''}>${s}</option>`).join('')}</optgroup>
    <optgroup label="Rest of Bulawayo">${OTHER_SUBURBS.map(s => `<option ${s === sel ? 'selected' : ''}>${s}</option>`).join('')}</optgroup>`;
}
const R = JSON.parse(localStorage.getItem('shb_recipient') || '{}');

V.basket = () => {
  const lines = basketLines(); const food = basket.type === 'food';
  const rest = food ? S.cat.restaurants.find(r => r.id === basket.restaurant_id) : null;
  if (!basketCount()) return `<h1>Basket</h1><p class="muted">Your basket is empty.</p><p><a class="btn" href="#/">Shop groceries</a> <a class="btn ghost" href="#/food">Restaurants</a></p>`;
  const stale = lines.filter(l => l.stale || l.missing);
  const q = quote({ goods: basketGoods(), kind: basket.kind, suburb: R.suburb, type: basket.type });
  return `<h1>Basket${rest ? ` · ${esc(rest.name)}` : ''}</h1>
  <ul class="list">${lines.map(l => `<li class="row ${l.stale || l.missing ? 'is-stale' : ''}"><div class="grow"><b>${esc(l.name)}</b> <span class="muted">${esc(l.unit || '')}</span>
     ${l.stale ? '<div class="warn small">Price being re-checked: remove to continue</div>' : ''}</div><div class="price">${money(l.price * l.qty)}</div>${stepper(l.kind, l.id)}</li>`).join('')}
   ${!food && basket.own.budget > 0 ? `<li class="row"><div class="grow"><b>Own list</b><div class="meta">${esc(basket.own.list.slice(0, 90))}${basket.own.list.length > 90 ? '…' : ''}</div></div><div class="price">${money(basket.own.budget)}</div><button class="btn sm ghost" data-a="ownClear">Remove</button></li>` : ''}</ul>
  ${!food ? `<fieldset class="seg"><legend>Order type</legend>
     <label><input type="radio" name="kind" value="one_off" ${basket.kind === 'one_off' ? 'checked' : ''}> One-off <small>8% shopper fee, min $3</small></label>
     <label><input type="radio" name="kind" value="monthly" ${basket.kind === 'monthly' ? 'checked' : ''}> Monthly "Groceries for Family" <small>6% fee, min $2.50 · same basket each month</small></label></fieldset>` : ''}
  <h2>Who receives it in Bulawayo</h2>
  <form id="recip" class="card form" autocomplete="on">
    <label>Recipient name<input name="recipient_name" required maxlength="80" value="${esc(R.recipient_name || '')}" placeholder="e.g. Mama Ndlovu"></label>
    <label>Recipient phone (WhatsApp)<input name="recipient_phone" required inputmode="tel" value="${esc(R.recipient_phone || '')}" placeholder="+263 77 123 4567"></label>
    <label>Suburb<select name="suburb" required>${suburbOptions(R.suburb)}</select></label>
    <label>Delivery notes<textarea name="delivery_notes" rows="2" maxlength="500" placeholder="House number, nearest landmark, gate colour">${esc(R.delivery_notes || '')}</textarea></label>
    ${!food ? `<label>If something is out of stock<select name="substitution">${Object.entries(SUBS).map(([k, v]) => `<option value="${k}" ${R.substitution === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : '<input type="hidden" name="substitution" value="ask_me">'}
  </form>
  <h2>Estimate</h2>
  <div class="card breakdown">
    <div><span>${food ? 'Menu prices' : 'Goods at indicative till prices'}</span><b>${money(q.goods)}</b></div>
    <div><span>Till-price buffer (${BUFFER_PCT}%, refunded if unused)</span><b>${money(q.buffer)}</b></div>
    ${food ? '' : `<div><span>Shopper fee (${basket.kind === 'monthly' ? '6%, min $2.50' : '8%, min $3'})</span><b>${money(q.fee)}</b></div>`}
    <div><span>Delivery ${R.suburb ? `(${zoneFor(R.suburb) === 'corridor' ? 'corridor' : 'rest of city'})` : '(choose suburb)'}</span><b>${R.suburb ? money(q.delivery) : '—'}</b></div>
    <div class="tot"><span>Charged now</span><b>${R.suburb ? money(q.total) : '—'}</b></div>
  </div>
  <p class="note">This basket is an <b>estimate</b>. Goods are charged at the <b>till price</b> on the day. Prices in Zimbabwe change daily, so we hold a ${BUFFER_PCT}% buffer and refund any difference against the itemised till receipt we send you. If the till comes to more than the buffer covers, we ask you before buying.</p>
  ${stale.length ? `<p class="warn">Remove the items being re-checked to continue.</p>` : ''}
  ${S.user ? `<button class="btn wide" data-a="checkout" ${stale.length ? 'disabled' : ''}>${CONFIG.payments === 'test' ? '🧪 Pay in TEST MODE (no money taken)' : 'Pay by card'}</button>
     ${CONFIG.payments === 'test' ? `<p class="muted small center">Card payments are not live yet. This test button records the order as paid without charging anyone.</p>` : ''}`
   : `<a class="btn wide" href="#/account?next=basket">Sign in or create an account to pay</a>`}`;
};

function timeline(o) {
  const steps = ['paid', 'shopping', 'out_for_delivery', 'delivered'];
  const at = Object.fromEntries((o.events || []).map(e => [e.status, e.at]));
  const cur = steps.indexOf(o.status);
  return `<ol class="tl">${steps.map((s, i) => `<li class="${i <= cur ? 'done' : ''}"><b>${STATUS[s]}</b>${at[s] ? `<small>${esc(fmtDateTime(at[s]))}</small>` : ''}</li>`).join('')}</ol>`;
}
function moneyBlock(o) {
  const shortfall = o.refund_due != null && o.refund_due < 0;
  return `<div class="card breakdown">
    <div><span>${o.order_type === 'food' ? 'Menu estimate' : 'Goods estimate'}</span><b>${money(o.goods_estimate)}</b></div>
    <div><span>Till-price buffer</span><b>${money(o.buffer)}</b></div>
    ${o.order_type === 'food' ? '' : `<div><span>Shopper fee</span><b>${money(o.service_fee)}</b></div>`}
    <div><span>Delivery (${esc(o.suburb)})</span><b>${money(o.delivery_fee)}</b></div>
    <div class="tot"><span>Charged${o.payment_mode === 'test' ? ' (TEST, no money taken)' : ''}</span><b>${money(o.total_charged)}</b></div>
    ${o.till_total != null ? `<div><span>Till receipt total</span><b>${money(o.till_total)}</b></div>
      <div><span>Final cost</span><b>${money(o.final_total)}</b></div>
      <div class="tot ${shortfall ? 'bad' : 'good'}"><span>${shortfall ? 'Over the buffer: payer approval needed' : 'Refund due to you'}</span><b>${money(Math.abs(o.refund_due))}</b></div>` : ''}
  </div>`;
}

V.orders = async () => {
  if (!S.user) return `<h1>Orders</h1><p><a class="btn" href="#/account?next=orders">Sign in to see your orders</a></p>`;
  const os = await api.myOrders();
  return `<h1>Your orders</h1>${os.map(o => `<a class="card link" href="#/orders/${o.id}"><div class="row0"><b>#${esc(o.ref)}</b><span class="pill s-${o.status}">${STATUS[o.status]}</span></div>
    <p class="muted">${o.order_type === 'food' ? `🍽️ ${esc(o.restaurant_name || 'Restaurant')}` : o.kind === 'monthly' ? '🔁 Monthly groceries' : '🛒 Groceries'} for ${esc(o.recipient_name)}, ${esc(o.suburb)} · ${esc(fmtDate(o.created_at))}</p></a>`).join('') || '<p class="muted">No orders yet.</p>'}`;
};

V.order = async id => {
  const o = await api.order(id); const url = await api.receiptUrl(o);
  return `<a href="#/orders" class="back">← Orders</a><h1>Order #${esc(o.ref)}</h1>
  <p><span class="pill s-${o.status}">${STATUS[o.status]}</span> ${o.order_type === 'food' ? esc(o.restaurant_name || '') : o.kind === 'monthly' ? 'Monthly Groceries for Family' : 'One-off groceries'}</p>
  ${o.status === 'awaiting_payment' ? `<button class="btn wide" data-a="payTest" data-id="${o.id}">🧪 Pay in TEST MODE (no money taken)</button>` : timeline(o)}
  <h2>For</h2><p>${esc(o.recipient_name)} · ${esc(o.recipient_phone)}<br>${esc(o.suburb)}${o.delivery_notes ? ' · ' + esc(o.delivery_notes) : ''}</p>
  ${o.order_type === 'food' ? '' : `<p class="muted small">Out of stock: ${esc(SUBS[o.substitution])}</p>`}
  <h2>Items</h2><ul class="list">${o.lines.map(l => `<li class="row"><div class="grow">${l.qty} × ${esc(l.name)}</div><div class="price">${money(l.unit_price * l.qty)}</div></li>`).join('')}</ul>
  ${o.own_list ? `<p class="card pre">${esc(o.own_list)}</p>` : ''}
  <h2>Money</h2>${moneyBlock(o)}
  ${url ? `<h2>Till receipt</h2><img class="receipt" src="${esc(url)}" alt="Photo of the till receipt for order ${esc(o.ref)}">` : ''}`;
};

V.account = () => {
  if (S.user) return `<h1>Account</h1><div class="card"><p><b>${esc(S.user.full_name || S.user.email)}</b><br><span class="muted">${esc(S.user.email)} · ${esc(S.user.country)}${S.user.role === 'ops' ? ' · Bulawayo ops' : ''}</span></p>
    <button class="btn ghost" data-a="signout">Sign out</button></div>
    ${api.mode === 'demo' ? `<p class="muted small">Demo mode: accounts and orders are stored only in this browser. <button class="linkbtn" data-a="resetDemo">Reset demo data</button></p>` : ''}`;
  return `<h1>Sign in</h1>
  <form id="signin" class="card form"><label>Email<input name="email" type="email" required autocomplete="email"></label>
    <label>Password<input name="password" type="password" required autocomplete="current-password" minlength="8"></label><button class="btn">Sign in</button></form>
  <h2>New here? Create an account</h2>
  <form id="signup" class="card form"><label>Your name<input name="full_name" required maxlength="80" autocomplete="name"></label>
    <label>Email<input name="email" type="email" required autocomplete="email"></label>
    <label>Password (8+ characters)<input name="password" type="password" required minlength="8" autocomplete="new-password"></label>
    <label>Where you live<select name="country"><option value="UK">United Kingdom</option><option value="ZA">South Africa</option><option value="Other">Elsewhere</option></select></label>
    <label class="cb"><input type="checkbox" required> I agree to the <a href="#/about">terms and privacy notice</a></label>
    <button class="btn">Create account</button></form>
  ${api.mode === 'demo' ? `<p class="muted small">Demo mode: try the partner's view with <b>ops@demo.local</b> / <b>demo-ops-2026</b>.</p>` : ''}`;
};

V.about = () => `<h1>About, terms and privacy</h1>
<article class="card prose">
<h2>What this is</h2><p>Send Home Bulawayo lets people abroad buy groceries, hampers and restaurant meals for family in Bulawayo. A local team shops at supermarkets (OK, TM Pick n Pay, Spar, Food Lovers) and delivers. This is an early version being tested. ${api.mode === 'demo' ? '<b>Right now it runs in demo mode: nothing you enter leaves this browser and no orders are fulfilled.</b>' : ''}</p>
<h2>Prices</h2><p>Prices in Zimbabwe change often. Catalogue prices are indicative till prices that our team checks daily; each item shows when it was last checked, and items not checked in the last ${STALE_HOURS} hours can't be ordered. You pay the real till price. We charge a ${BUFFER_PCT}% buffer on top of the estimate and refund whatever isn't used, against the itemised till receipt we send you. If the till would exceed the buffer, we ask you first.</p>
<h2>Fees</h2><p>One-off grocery orders: 8% shopper fee (minimum $3). Monthly Groceries for Family: 6% (minimum $2.50). Hampers are priced at shelf cost plus 12% with no shopper fee. Grocery delivery: $4.50 in Hillside, Suburbs, Famona, CBD, Kumalo, Bradfield and Burnside; $6.00 elsewhere in Bulawayo. Restaurant delivery: $2.00 / $3.00, no service fee. All prices are in US dollars.</p>
<h2>Payments</h2><p>${CONFIG.payments === 'test' ? 'Card payments are <b>not live</b>. The "Pay in test mode" button marks an order paid without taking any money.' : 'Cards are processed by Stripe. We never see or store your card number.'}</p>
<h2>Swaps, refunds and problems</h2><p>You choose what happens if an item is out of stock: a like-for-like swap within 10% of the price, a WhatsApp message first, or skip and refund. Unused buffer, skipped items and items we couldn't deliver are refunded to your card. If something is wrong, contact us within 48 hours of delivery with a photo.</p>
<h2>Privacy</h2><p>We collect your name, email and country, and the recipient's name, phone, suburb and delivery notes, only to take, shop and deliver orders and to send receipts. Receipt photos are stored privately and shown only to you and our ops team. We don't sell data or use it for advertising. You can ask us to delete your account and data at any time. Data is stored with our database provider (Supabase) in the EU (London region).</p>
<h2>Who we are</h2><p>Send Home Bulawayo is in development and not yet trading. Company details and a contact address will be published here before the service takes real payments.</p>
</article>`;

// ---------------------------------------------------------------- ops views
const opsTabs = cur => `<nav class="tabs">${[['ops', 'Orders'], ['ops/prices', 'Prices'], ['ops/upload', 'CSV upload'], ['ops/restaurants', 'Restaurants'], ['ops/history', 'History']]
  .map(([h, t]) => `<a href="#/${h}" class="${cur === h ? 'on' : ''}">${t}</a>`).join('')}</nav>`;
const notOps = () => `<h1>Ops</h1><p>This area is for the Bulawayo team. <a href="#/account">Sign in</a> with an ops account.</p>`;

V.ops = async () => {
  if (S.user?.role !== 'ops') return notOps();
  const all = await api.allOrders(); const f = S.opsFilter;
  const os = all.filter(o => f === 'all' || o.status === f);
  const count = s => all.filter(o => o.status === s).length;
  const stale = (await api.opsItems()).filter(i => i.active && isStale(i.price_updated_at)).length;
  return `<h1>Bulawayo ops</h1>${opsTabs('ops')}
  ${stale ? `<a class="warn block" href="#/ops/prices">⚠️ ${stale} price${stale > 1 ? 's' : ''} older than ${STALE_HOURS}h. Customers can't order these until you check them.</a>` : '<p class="ok">✓ All prices checked in the last 48h.</p>'}
  <div class="chips">${['paid', 'shopping', 'out_for_delivery', 'delivered', 'all'].map(s => `<button class="chip ${f === s ? 'on' : ''}" data-a="opsF" data-s="${s}">${s === 'all' ? 'All' : STATUS[s]} (${s === 'all' ? all.length : count(s)})</button>`).join('')}</div>
  ${os.map(o => opsCard(o)).join('') || '<p class="muted">No orders here.</p>'}`;
};
function opsCard(o) {
  const next = { paid: ['shopping', 'Start shopping'], shopping: ['out_for_delivery', 'Out for delivery'], out_for_delivery: ['delivered', 'Mark delivered'] }[o.status];
  return `<article class="card ops" id="o-${o.id}">
    <div class="row0"><b>#${esc(o.ref)}</b><span class="pill s-${o.status}">${STATUS[o.status]}</span></div>
    <p><b>${o.order_type === 'food' ? '🍽️ ' + esc(o.restaurant_name || '') : o.kind === 'monthly' ? '🔁 Monthly' : '🛒 One-off'}</b> · ${esc(fmtDateTime(o.created_at))}${o.payment_mode === 'test' ? ' · <span class="pill">TEST payment</span>' : ''}</p>
    <p>${esc(o.recipient_name)} · <a href="tel:${esc(o.recipient_phone.replace(/ /g, ''))}">${esc(o.recipient_phone)}</a><br>${esc(o.suburb)} (${o.zone})${o.delivery_notes ? ' · ' + esc(o.delivery_notes) : ''}</p>
    <ul class="list tight">${o.lines.map(l => `<li class="row"><div class="grow">${l.qty} × ${esc(l.name)}</div><div class="price">${money(l.unit_price * l.qty)}</div></li>`).join('')}</ul>
    ${o.own_list ? `<p class="pre card">${esc(o.own_list)}</p>` : ''}
    ${o.order_type === 'food' ? `<p class="small muted">Restaurant commission ${o.commission_pct}%: ${money(o.commission_amount)}</p>` : `<p class="small">Swaps: <b>${esc(SUBS[o.substitution])}</b></p>`}
    <p class="small">Budget for goods incl. buffer: <b>${money(o.goods_estimate + o.buffer)}</b>. Over that? Ask the payer first.</p>
    ${o.status === 'shopping' ? `<div class="tillbox"><label>Till receipt photo<input type="file" accept="image/*" capture="environment" data-till-file="${o.id}"></label>
       <label>Till total (USD)<input type="number" inputmode="decimal" step="0.01" min="0" data-till-amt="${o.id}" value="${o.till_total ?? ''}"></label>
       <button class="btn sm" data-a="till" data-id="${o.id}">Save receipt</button>
       ${o.till_total != null ? `<p class="small ${o.refund_due < 0 ? 'bad' : 'good'}">Saved. Final ${money(o.final_total)} → ${o.refund_due < 0 ? `over buffer by ${money(-o.refund_due)}: get payer approval` : `refund ${money(o.refund_due)} to payer`}</p>` : ''}</div>` : ''}
    ${o.receipt || o.receipt_path ? `<p class="small">🧾 Receipt on file</p>` : ''}
    <div class="acts">${next ? `<button class="btn sm" data-a="status" data-id="${o.id}" data-s="${next[0]}">${next[1]}</button>` : ''}
      ${['paid', 'shopping'].includes(o.status) ? `<button class="btn sm ghost" data-a="status" data-id="${o.id}" data-s="cancelled">Cancel</button>` : ''}</div>
  </article>`;
}

V.opsPrices = async () => {
  if (S.user?.role !== 'ops') return notOps();
  const items = await api.opsItems(); const rs = await api.opsRestaurants(); const rn = Object.fromEntries(rs.map(r => [r.id, r.name]));
  const f = S.opsPriceFilter; const q = S.q.toLowerCase();
  const shown = items.filter(i => (f === 'all' || (f === 'stale' && isStale(i.price_updated_at)) || (f === 'grocery' && !i.restaurant_id) || (f === 'food' && i.restaurant_id))
    && (!q || (i.name + i.sku + i.store).toLowerCase().includes(q)))
    .sort((a, b) => new Date(a.price_updated_at) - new Date(b.price_updated_at));
  return `<h1>Prices</h1>${opsTabs('ops/prices')}
  <p class="muted small">Type the till price and press Enter (or Save). If the price is the same, tap ✓ to confirm you checked it today. Items older than ${STALE_HOURS}h are hidden from ordering.</p>
  <div class="chips">${[['stale', 'Needs checking'], ['all', 'All'], ['grocery', 'Groceries'], ['food', 'Restaurant menus']].map(([k, t]) => `<button class="chip ${f === k ? 'on' : ''}" data-a="priceF" data-f="${k}">${t}${k === 'stale' ? ` (${items.filter(i => isStale(i.price_updated_at)).length})` : ''}</button>`).join('')}</div>
  <div class="toolbar"><input id="q" type="search" placeholder="Search" value="${esc(S.q)}"></div>
  ${shown.length ? `<button class="btn sm ghost" data-a="confirmAll" data-ids="${shown.map(i => i.id).join(',')}">✓ Mark all ${shown.length} shown as checked today</button>` : ''}
  <ul class="list prices">${shown.map(i => `<li class="row ${isStale(i.price_updated_at) ? 'is-stale' : ''}">
    <div class="grow"><b>${esc(i.name)}</b> <span class="muted">${esc(i.unit)}</span><div class="meta">${esc(i.restaurant_id ? rn[i.restaurant_id] : i.store)} · ${checked(i)} ${esc(fmtDateTime(i.price_updated_at))}</div></div>
    <input class="pin" type="number" step="0.01" min="0.01" inputmode="decimal" value="${i.price_usd.toFixed(2)}" data-price="${i.id}" aria-label="Price for ${esc(i.name)}">
    <button class="btn sm" data-a="savePrice" data-id="${i.id}">Save</button><button class="btn sm ghost" data-a="confirmPrice" data-id="${i.id}" title="Same price, checked today">✓</button></li>`).join('') || '<li class="muted">Nothing here. All good.</li>'}</ul>`;
};

const CSV_COLS = ['sku', 'name', 'category', 'store', 'unit', 'price_usd', 'restaurant'];
function parseCSV(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true; else if (c === ',' || c === '\t' || c === ';') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim()));
}
const csvCell = v => /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);

V.opsUpload = async () => {
  if (S.user?.role !== 'ops') return notOps();
  const p = S.csvPreview;
  return `<h1>CSV upload</h1>${opsTabs('ops/upload')}
  <div class="card"><p class="small">Daily routine: <b>download today's list</b>, update the prices in Sheets or Excel, then paste or upload it here. Rows with the same <code>sku</code> are updated (and count as checked today); new skus are added.</p>
  <p class="small">Columns: <code>${CSV_COLS.join(',')}</code>. Leave <code>restaurant</code> empty for groceries; for a menu item put the restaurant's short code (store becomes "Restaurant"). Stores: OK, TM Pick n Pay, Spar, Food Lovers, Other.</p>
  <button class="btn sm ghost" data-a="exportCsv">⬇ Download today's list (CSV)</button></div>
  <label>Upload a CSV file<input type="file" accept=".csv,text/csv" id="csvFile"></label>
  <label>…or paste rows<textarea id="csvText" rows="7" placeholder="sku,name,category,store,unit,price_usd,restaurant&#10;spar-raha-oil-2l,Raha cooking oil,Food cupboard,Spar,2L,3.59,"></textarea></label>
  <button class="btn" data-a="csvPreview">Preview changes</button>
  ${p ? `<h2>Preview</h2><p>${p.rows.length} valid row${p.rows.length === 1 ? '' : 's'}: <b>${p.changed}</b> price change${p.changed === 1 ? '' : 's'}, <b>${p.added}</b> new, <b>${p.same}</b> unchanged (marked checked). ${p.errors.length ? `<span class="bad">${p.errors.length} row${p.errors.length === 1 ? '' : 's'} with errors will be skipped.</span>` : ''}</p>
    ${p.errors.length ? `<ul class="small bad">${p.errors.slice(0, 20).map(e => `<li>${esc(e)}</li>`).join('')}</ul>` : ''}
    <ul class="list tight">${p.rows.filter(r => r._st !== 'same').slice(0, 60).map(r => `<li class="row"><div class="grow"><b>${esc(r.name)}</b> <span class="muted">${esc(r.sku)}</span></div><div>${r._st === 'new' ? '<span class="pill">new</span>' : `<s class="muted">${money(r._old)}</s>`} <b>${money(r.price_usd)}</b></div></li>`).join('')}</ul>
    ${p.rows.length ? `<button class="btn wide" data-a="csvApply">Apply ${p.rows.length} rows</button>` : ''}` : ''}`;
};
async function buildPreview(text) {
  const rows = parseCSV(text); if (!rows.length) throw new Error('No rows found');
  let header = rows[0].map(h => h.trim().toLowerCase());
  let body = rows.slice(1);
  if (!header.includes('sku')) { header = CSV_COLS; body = rows; }
  const idx = Object.fromEntries(header.map((h, i) => [h, i]));
  for (const c of ['sku', 'name', 'category', 'price_usd']) if (!(c in idx)) throw new Error(`Missing column: ${c}`);
  const items = await api.opsItems(); const bySku = Object.fromEntries(items.map(i => [i.sku, i]));
  const rs = await api.opsRestaurants(); const slugs = new Set(rs.map(r => r.slug));
  const out = []; const errors = []; const seen = new Set();
  body.forEach((r, n) => {
    const g = k => (idx[k] != null ? (r[idx[k]] || '').trim() : '');
    const row = { sku: g('sku').toLowerCase(), name: g('name'), category: g('category'), store: g('store') || 'Other', unit: g('unit'), price_usd: r2(parseFloat(g('price_usd').replace(/[$\s]/g, ''))), restaurant: g('restaurant').toLowerCase() };
    const line = `Row ${n + 2} (${row.sku || 'no sku'})`;
    if (!/^[a-z0-9-]{2,40}$/.test(row.sku)) return errors.push(`${line}: sku must be 2-40 lowercase letters, numbers or dashes`);
    if (seen.has(row.sku)) return errors.push(`${line}: duplicate sku`); seen.add(row.sku);
    if (row.name.length < 2) return errors.push(`${line}: name missing`);
    if (row.category.length < 2) return errors.push(`${line}: category missing`);
    if (!(row.price_usd > 0 && row.price_usd < 1000)) return errors.push(`${line}: price must be between 0.01 and 999.99`);
    if (row.restaurant && !slugs.has(row.restaurant)) return errors.push(`${line}: unknown restaurant "${row.restaurant}"`);
    if (!row.restaurant && !['OK', 'TM Pick n Pay', 'Spar', 'Food Lovers', 'Other'].includes(row.store)) return errors.push(`${line}: unknown store "${row.store}"`);
    const ex = bySku[row.sku];
    row._st = !ex ? 'new' : ex.price_usd !== row.price_usd ? 'changed' : 'same'; row._old = ex?.price_usd;
    out.push(row);
  });
  return { rows: out, errors, changed: out.filter(r => r._st === 'changed').length, added: out.filter(r => r._st === 'new').length, same: out.filter(r => r._st === 'same').length };
}

V.opsRestaurants = async () => {
  if (S.user?.role !== 'ops') return notOps();
  const rs = await api.opsRestaurants(); const items = await api.opsItems();
  return `<h1>Restaurants</h1>${opsTabs('ops/restaurants')}
  <p class="muted small">Customers pay menu price + $2.00 delivery (corridor) or $3.00 (rest of city). The restaurant pays the commission below on each delivered order. Edit menu prices on the Prices tab or by CSV.</p>
  ${rs.map(r => `<article class="card"><div class="row0"><b>${esc(r.name)}</b><span class="muted small">code: ${esc(r.slug)}</span></div>
    <p class="small">${esc(r.suburb)} · ${items.filter(i => i.restaurant_id === r.id).length} menu items · ${r.active ? 'live' : '<span class="bad">hidden</span>'}</p>
    <div class="inline"><label>Commission %<input type="number" min="0" max="30" step="0.5" value="${r.commission_pct}" data-comm="${r.id}"></label>
    <button class="btn sm" data-a="saveComm" data-id="${r.id}">Save</button>
    <button class="btn sm ghost" data-a="toggleRest" data-id="${r.id}">${r.active ? 'Hide' : 'Show'}</button></div></article>`).join('')}
  <h2>Add a restaurant</h2>
  <form id="addRest" class="card form"><label>Name<input name="name" required maxlength="80"></label>
    <label>Short code (for CSV)<input name="slug" required pattern="[a-z0-9-]{2,40}" placeholder="e.g. hillside-grill"></label>
    <label>Suburb<select name="suburb">${suburbOptions('')}</select></label>
    <label>Commission %<input name="commission_pct" type="number" min="0" max="30" step="0.5" value="8"></label>
    <button class="btn">Add restaurant</button></form>`;
};

V.opsHistory = async () => {
  if (S.user?.role !== 'ops') return notOps();
  const h = await api.priceHistory();
  return `<h1>Price history</h1>${opsTabs('ops/history')}
  <ul class="list tight">${h.map(x => `<li class="row"><div class="grow"><b>${esc(x.item_name)}</b><div class="meta">${esc(fmtDateTime(x.changed_at))} · ${x.kind === 'new' ? 'added' : x.kind === 'confirm' ? 'checked, unchanged' : 'price changed'}</div></div>
    <div class="price">${x.old_price != null && x.kind === 'change' ? `<s class="muted">${money(x.old_price)}</s> ` : ''}${money(x.new_price)}${x.kind === 'change' && x.old_price ? ` <small class="${x.new_price > x.old_price ? 'bad' : 'good'}">${x.new_price > x.old_price ? '▲' : '▼'}${Math.abs((x.new_price - x.old_price) / x.old_price * 100).toFixed(1)}%</small>` : ''}</div></li>`).join('')}</ul>`;
};

// ---------------------------------------------------------------- router
async function render() {
  const [path, qs] = (location.hash.slice(1) || '/').split('?');
  const parts = path.split('/').filter(Boolean);
  document.querySelectorAll('.bnav a').forEach(a => a.classList.toggle('on', a.dataset.r === (parts[0] || 'shop')));
  $('#opsLink').hidden = S.user?.role !== 'ops';
  let html;
  try {
    if (!parts.length) html = V.shop();
    else if (parts[0] === 'hampers') html = V.hampers();
    else if (parts[0] === 'own') html = V.own();
    else if (parts[0] === 'food') html = parts[1] ? V.menu(parts[1]) : V.food();
    else if (parts[0] === 'basket') html = V.basket();
    else if (parts[0] === 'orders') html = parts[1] ? await V.order(parts[1]) : await V.orders();
    else if (parts[0] === 'account') html = V.account();
    else if (parts[0] === 'about') html = V.about();
    else if (parts[0] === 'ops') html = await ({ prices: V.opsPrices, upload: V.opsUpload, restaurants: V.opsRestaurants, history: V.opsHistory }[parts[1]] || V.ops)();
    else html = '<p>Page not found. <a href="#/">Go to the shop</a></p>';
  } catch (e) { html = `<p class="warn">${esc(e.message)}</p>`; }
  const focus = document.activeElement?.id; const pos = document.activeElement?.selectionStart;
  view().innerHTML = html; updateBadge();
  if (focus === 'q') { const el = $('#q'); el?.focus(); if (el && pos != null) el.setSelectionRange(pos, pos); }
  S._qs = new URLSearchParams(qs || '');
}
let lastHash = location.hash;
addEventListener('hashchange', () => { if (location.hash.split('?')[0] !== lastHash.split('?')[0]) { S.q = ''; scrollTo(0, 0); } lastHash = location.hash; render(); });

// ---------------------------------------------------------------- events
const busy = async (btn, fn) => { if (btn) btn.disabled = true; try { await fn(); } catch (e) { toast(e.message, true); } finally { if (btn && btn.isConnected) btn.disabled = false; } };
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a; const id = b.dataset.id;
  if (b.closest('a') && ['reveal'].includes(a)) e.preventDefault();
  const H = {
    reveal: () => { S.revealed.add(b.dataset.key); render(); },
    add: () => { addLine(b.dataset.k, id, b.dataset.type || 'grocery', b.dataset.rid || null); toast('Added to basket'); },
    inc: () => setQty(b.dataset.k, id, 1), dec: () => setQty(b.dataset.k, id, -1),
    cat: () => { S.catFilter = b.dataset.c; render(); },
    ownSave: () => {
      const list = $('#ownList').value.trim(); const budget = r2(Number($('#ownBudget').value || 0));
      if (!list) return toast('Write the shopping list first', true);
      if (!(budget >= 5 && budget <= 500)) return toast('Set a budget between $5 and $500', true);
      if (!ensureType('grocery')) return;
      basket.own = { list, budget }; saveBasket(); toast('List added'); location.hash = '#/basket';
    },
    ownClear: () => { basket.own = { list: '', budget: 0 }; saveBasket(); render(); },
    checkout: () => busy(b, async () => {
      const f = Object.fromEntries(new FormData($('#recip')));
      Object.assign(R, f); localStorage.setItem('shb_recipient', JSON.stringify(R));
      if (!$('#recip').reportValidity()) return;
      const lines = basket.lines.map(l => l.kind === 'hamper' ? { hamper_id: l.id, qty: l.qty } : { item_id: l.id, qty: l.qty });
      const oid = await api.placeOrder({ ...f, kind: basket.kind, order_type: basket.type, restaurant_id: basket.restaurant_id, lines,
        own_list: basket.type === 'grocery' ? basket.own.list : '', own_list_budget: basket.type === 'grocery' ? basket.own.budget : 0 });
      const total = (await api.order(oid)).total_charged;
      if (!confirm(`TEST MODE\n\nNo card is charged and no money moves.\nRecord this order as paid (${money(total)})?`)) { toast('Order saved as awaiting payment'); location.hash = '#/orders/' + oid; return; }
      await api.markPaidTest(oid);
      const k = basket.kind; basket = emptyBasket(); basket.kind = k; saveBasket();
      toast('Order placed (test payment)'); location.hash = '#/orders/' + oid;
    }),
    payTest: () => busy(b, async () => { if (!confirm('TEST MODE: record as paid? No money moves.')) return; await api.markPaidTest(id); render(); }),
    signout: () => busy(b, async () => { await api.signOut(); S.user = null; location.hash = '#/'; render(); }),
    resetDemo: () => busy(b, async () => { if (!confirm('Delete all demo accounts, orders and price edits in this browser?')) return; await api.resetDemo(); localStorage.removeItem(BKEY); basket = emptyBasket(); S.user = null; await loadCatalogue(); location.hash = '#/'; render(); }),
    opsF: () => { S.opsFilter = b.dataset.s; render(); },
    priceF: () => { S.opsPriceFilter = b.dataset.f; render(); },
    status: () => busy(b, async () => {
      if (b.dataset.s === 'cancelled' && !confirm('Cancel this order? Refund the payer in full.')) return;
      await api.setStatus(id, b.dataset.s); toast('Status: ' + STATUS[b.dataset.s]); render();
    }),
    till: () => busy(b, async () => {
      const file = document.querySelector(`[data-till-file="${id}"]`).files[0];
      const amt = document.querySelector(`[data-till-amt="${id}"]`).value;
      await api.recordTill(id, amt, file); toast('Receipt saved'); render();
    }),
    savePrice: () => busy(b, async () => { const v = document.querySelector(`[data-price="${id}"]`).value; await api.setPrice(id, v); toast('Price saved'); await loadCatalogue(); render(); }),
    confirmPrice: () => busy(b, async () => { await api.confirmPrices([id]); toast('Marked as checked today'); await loadCatalogue(); render(); }),
    confirmAll: () => busy(b, async () => {
      const ids = b.dataset.ids.split(',');
      if (!confirm(`Only do this if you checked all ${ids.length} prices today and they haven't changed. Continue?`)) return;
      await api.confirmPrices(ids); toast(`${ids.length} prices marked as checked`); await loadCatalogue(); render();
    }),
    exportCsv: () => busy(b, async () => {
      const items = await api.opsItems(); const rs = Object.fromEntries((await api.opsRestaurants()).map(r => [r.id, r.slug]));
      const csv = [CSV_COLS.join(','), ...items.map(i => [i.sku, i.name, i.category, i.store, i.unit, i.price_usd.toFixed(2), i.restaurant_id ? rs[i.restaurant_id] : ''].map(csvCell).join(','))].join('\n');
      const a2 = document.createElement('a'); a2.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a2.download = `send-home-prices-${new Date().toISOString().slice(0, 10)}.csv`; a2.click();
    }),
    csvPreview: () => busy(b, async () => {
      const f = $('#csvFile').files[0]; const text = f ? await f.text() : $('#csvText').value;
      S.csvPreview = await buildPreview(text); S._csvText = text; render();
    }),
    csvApply: () => busy(b, async () => {
      const rows = S.csvPreview.rows.map(({ _st, _old, ...r }) => r);
      const n = await api.bulkUpsert(rows); S.csvPreview = null; toast(`${n} rows applied`); await loadCatalogue(); location.hash = '#/ops/history';
    }),
    saveComm: () => busy(b, async () => {
      const r = (await api.opsRestaurants()).find(x => x.id === id);
      await api.saveRestaurant({ ...r, commission_pct: document.querySelector(`[data-comm="${id}"]`).value }); toast('Commission saved'); render();
    }),
    toggleRest: () => busy(b, async () => { const r = (await api.opsRestaurants()).find(x => x.id === id); await api.saveRestaurant({ ...r, active: !r.active }); await loadCatalogue(); render(); }),
  };
  H[a]?.();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-price]')) { e.preventDefault(); document.querySelector(`[data-a="savePrice"][data-id="${e.target.dataset.price}"]`).click(); } });
document.addEventListener('input', e => { if (e.target.id === 'q') { S.q = e.target.value; render(); } });
document.addEventListener('change', e => {
  if (e.target.name === 'kind') { basket.kind = e.target.value; saveBasket(); render(); }
  if (e.target.closest('#recip')) { Object.assign(R, Object.fromEntries(new FormData($('#recip')))); localStorage.setItem('shb_recipient', JSON.stringify(R)); if (e.target.name === 'suburb') render(); }
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); const btn = e.target.querySelector('button');
  if (e.target.id === 'signin' || e.target.id === 'signup') busy(btn, async () => {
    S.user = e.target.id === 'signin' ? await api.signIn(f) : await api.signUp(f);
    toast(`Signed in as ${S.user.email}`); const next = S._qs?.get('next');
    location.hash = next ? '#/' + next : S.user.role === 'ops' ? '#/ops' : '#/'; render();
  });
  if (e.target.id === 'addRest') busy(btn, async () => { await api.saveRestaurant(f); toast('Restaurant added'); await loadCatalogue(); render(); });
});

// ---------------------------------------------------------------- boot
await api.init();
S.user = await api.user();
await loadCatalogue();
if (api.mode === 'demo') $('#demoBar').hidden = false;
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
