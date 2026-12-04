// DEMO backend: runs entirely in this browser with localStorage. Same API as api-supabase.js.
// It mirrors the server rules (prices recomputed on order, stale items refused, ops-only actions),
// but it is NOT security: anyone can edit their own browser storage. Use Supabase for real data.
import { SEED_ITEMS, SEED_HAMPERS, SEED_RESTAURANTS } from './seed.js';
import { r2, quote, zoneFor, isStale, hamperPrice, hamperStale, reconcile, CORRIDOR } from './pricing.js';

const KEY = 'shb_demo_v1';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
async function hash(pw) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('shb-demo:' + pw));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function load() {
  const raw = localStorage.getItem(KEY);
  if (raw) return JSON.parse(raw);
  const items = SEED_ITEMS.map(i => ({ id: uid(), active: true, restaurant_id: null, ...i }));
  const seeded = new Date().toISOString();
  const restaurants = SEED_RESTAURANTS.map(({ menu, ...r }) => {
    const id = uid();
    for (const [sku, name, category, price_usd] of menu) items.push({ id: uid(), active: true, restaurant_id: id, sku, name, category, store: 'Restaurant', unit: '', price_usd, price_updated_at: seeded });
    return { id, active: true, ...r };
  });
  const db = { users: [], session: null, items, restaurants, hampers: SEED_HAMPERS.map(h => ({ id: uid(), active: true, ...h })),
    price_history: items.map(i => ({ id: uid(), item_id: i.id, old_price: null, new_price: i.price_usd, kind: 'new', changed_at: i.price_updated_at, by: 'seed' })),
    orders: [] };
  return db;
}
let db = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(db));
const bySku = () => Object.fromEntries(db.items.map(i => [i.sku, i]));
const me = () => db.users.find(u => u.id === db.session) || null;
const requireOps = () => { if (me()?.role !== 'ops') throw new Error('Ops only'); };
const pub = u => u && ({ id: u.id, email: u.email, full_name: u.full_name, country: u.country, role: u.role });

async function ensureDemoOps() {
  if (!db.users.some(u => u.email === 'ops@demo.local')) {
    db.users.push({ id: uid(), email: 'ops@demo.local', pw: await hash('demo-ops-2026'), full_name: 'Bulawayo ops (demo)', country: 'ZW', role: 'ops' });
    save();
  }
}

export const api = {
  mode: 'demo',
  async init() { await ensureDemoOps(); },
  async user() { return pub(me()); },
  async signUp({ email, password, full_name, country }) {
    email = email.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email');
    if (password.length < 8) throw new Error('Password must be at least 8 characters');
    if (db.users.some(u => u.email === email)) throw new Error('That email already has an account. Sign in instead.');
    const u = { id: uid(), email, pw: await hash(password), full_name: full_name.trim().slice(0, 80), country, role: 'payer' };
    db.users.push(u); db.session = u.id; save(); return pub(u);
  },
  async signIn({ email, password }) {
    const u = db.users.find(x => x.email === email.trim().toLowerCase());
    if (!u || u.pw !== await hash(password)) throw new Error('Wrong email or password');
    db.session = u.id; save(); return pub(u);
  },
  async signOut() { db.session = null; save(); },

  async catalogue() {
    return { items: db.items.filter(i => i.active).map(i => ({ ...i })),
             hampers: db.hampers.filter(h => h.active).map(h => ({ ...h })),
             restaurants: db.restaurants.filter(r => r.active).map(r => ({ ...r })) };
  },

  async placeOrder(p) {
    const u = me(); if (!u) throw new Error('Sign in first');
    if (!['one_off', 'monthly'].includes(p.kind)) throw new Error('Bad order type');
    if (!/^\+?[0-9 ]{9,16}$/.test(p.recipient_phone || '')) throw new Error('Enter the recipient phone, e.g. +263 77 123 4567');
    if (!p.recipient_name || p.recipient_name.trim().length < 2) throw new Error('Enter the recipient name');
    if (!p.suburb) throw new Error('Choose the suburb');
    const type = p.order_type === 'food' ? 'food' : 'grocery'; let rest = null;
    if (type === 'food') {
      if (p.kind !== 'one_off') throw new Error('Restaurant orders are one-off');
      rest = db.restaurants.find(r => r.id === p.restaurant_id && r.active); if (!rest) throw new Error('Restaurant not available');
    }
    const map = bySku(); const byId = Object.fromEntries(db.items.map(i => [i.id, i]));
    const lines = []; let goods = 0;
    for (const l of p.lines) {
      const qty = Number(l.qty); if (!(qty >= 1 && qty <= 50)) throw new Error('Bad quantity');
      if (l.item_id) {
        const it = byId[l.item_id]; if (!it || !it.active) throw new Error('An item is no longer available');
        if (type === 'food' ? it.restaurant_id !== rest.id : it.restaurant_id) throw new Error('Grocery and restaurant items must be ordered separately');
        if (isStale(it.price_updated_at)) throw new Error(`Price for ${it.name} is being re-checked; remove it and try again`);
        lines.push({ item_id: it.id, name: `${it.name} ${it.unit}`.trim(), qty, unit_price: it.price_usd }); goods += it.price_usd * qty;
      } else if (l.hamper_id && type === 'grocery') {
        const h = db.hampers.find(x => x.id === l.hamper_id && x.active); if (!h) throw new Error('Hamper not available');
        if (hamperStale(h, map)) throw new Error(`Prices in the ${h.name} are being re-checked; remove it and try again`);
        const price = hamperPrice(h, map);
        lines.push({ hamper_id: h.id, name: h.name, qty, unit_price: price }); goods += price * qty;
      }
    }
    const own = type === 'food' ? 0 : Number(p.own_list_budget || 0);
    if (own < 0 || own > 500) throw new Error('Own-list budget must be between $0 and $500');
    if (own > 0) { if (!p.own_list?.trim()) throw new Error('Write the shopping list'); lines.push({ name: 'Own list (estimate)', qty: 1, unit_price: r2(own) }); goods += own; }
    if (goods <= 0) throw new Error('Your basket is empty');
    const q = quote({ goods, kind: p.kind, suburb: p.suburb, type });
    const now = new Date().toISOString();
    const o = { id: uid(), ref: uid().replace(/-/g, '').slice(0, 8).toUpperCase(), payer_id: u.id, payer_email: u.email, kind: p.kind, order_type: type,
      restaurant_id: rest?.id || null, restaurant_name: rest?.name || null, commission_pct: rest?.commission_pct ?? null,
      commission_amount: rest ? r2(q.goods * rest.commission_pct / 100) : null,
      status: 'awaiting_payment', recipient_name: p.recipient_name.trim(), recipient_phone: p.recipient_phone.trim(), suburb: p.suburb,
      zone: zoneFor(p.suburb), delivery_notes: (p.delivery_notes || '').slice(0, 500), substitution: p.substitution,
      own_list: (p.own_list || '').slice(0, 2000), goods_estimate: q.goods, buffer: q.buffer, service_fee: q.fee,
      delivery_fee: q.delivery, total_charged: q.total, till_total: null, final_total: null, refund_due: null, receipt: null,
      payment_mode: 'test', created_at: now, updated_at: now, lines, events: [{ status: 'awaiting_payment', note: '', at: now }] };
    db.orders.unshift(o); save(); return o.id;
  },
  async markPaidTest(id) {
    const o = db.orders.find(x => x.id === id && x.payer_id === me()?.id && x.status === 'awaiting_payment');
    if (!o) throw new Error('Order not found or not awaiting payment');
    o.status = 'paid'; o.updated_at = new Date().toISOString();
    o.events.push({ status: 'paid', note: 'TEST MODE - no money taken', at: o.updated_at }); save();
  },
  async myOrders() { const u = me(); return u ? db.orders.filter(o => o.payer_id === u.id) : []; },
  async order(id) { const u = me(); const o = db.orders.find(x => x.id === id); if (!o || !(o.payer_id === u?.id || u?.role === 'ops')) throw new Error('Order not found'); return o; },

  // ---- ops
  async allOrders() { requireOps(); return db.orders; },
  async setStatus(id, status, note = '') {
    requireOps(); const o = db.orders.find(x => x.id === id); if (!o) throw new Error('Order not found');
    const ok = (o.status === 'paid' && ['shopping', 'cancelled'].includes(status)) || (o.status === 'shopping' && ['out_for_delivery', 'cancelled'].includes(status)) || (o.status === 'out_for_delivery' && status === 'delivered');
    if (!ok) throw new Error(`Cannot move ${o.status} to ${status}`);
    if (status === 'out_for_delivery' && (!o.receipt || o.till_total == null)) throw new Error('Upload the till receipt and enter the till total first');
    o.status = status; o.updated_at = new Date().toISOString(); o.events.push({ status, note, at: o.updated_at }); save();
  },
  async recordTill(id, till, file) {
    requireOps(); const o = db.orders.find(x => x.id === id); if (!o) throw new Error('Order not found');
    if (o.status !== 'shopping') throw new Error('Record the till while the order is shopping');
    till = r2(Number(till)); if (!(till > 0 && till <= 5000)) throw new Error('Enter the till total in USD');
    if (!file && !o.receipt) throw new Error('Add a photo of the till receipt');
    if (file) o.receipt = await toJpegDataUrl(file);
    const rc = reconcile(o, till); Object.assign(o, { till_total: till, final_total: rc.final, refund_due: rc.refund, updated_at: new Date().toISOString() });
    if (o.order_type === 'food') o.commission_amount = r2(till * o.commission_pct / 100);
    o.events.push({ status: 'shopping', note: `Till receipt recorded: $${till.toFixed(2)}`, at: o.updated_at }); save();
  },
  async receiptUrl(o) { return o.receipt; },
  async setPrice(itemId, price) {
    requireOps(); const it = db.items.find(i => i.id === itemId); if (!it) throw new Error('Item not found');
    price = r2(Number(price)); if (!(price > 0 && price < 1000)) throw new Error('Price must be between $0.01 and $999.99');
    const now = new Date().toISOString();
    db.price_history.unshift({ id: uid(), item_id: it.id, old_price: it.price_usd, new_price: price, kind: price === it.price_usd ? 'confirm' : 'change', changed_at: now, by: me().email });
    it.price_usd = price; it.price_updated_at = now; save();
  },
  async confirmPrices(ids) { for (const id of ids) { const it = db.items.find(i => i.id === id); if (it) await api.setPrice(id, it.price_usd); } },
  async bulkUpsert(rows) {
    requireOps(); const map = bySku(); const now = new Date().toISOString(); let n = 0;
    const slugs = Object.fromEntries(db.restaurants.map(x => [x.slug, x.id]));
    for (const r of rows) if (r.restaurant && !slugs[r.restaurant]) throw new Error(`Unknown restaurant "${r.restaurant}": add it first`);
    for (const r0 of rows) {
      const { restaurant, ...r } = r0;
      r.restaurant_id = restaurant ? slugs[restaurant] : null; if (restaurant) r.store = 'Restaurant';
      const ex = map[r.sku];
      if (ex) {
        db.price_history.unshift({ id: uid(), item_id: ex.id, old_price: ex.price_usd, new_price: r.price_usd, kind: ex.price_usd === r.price_usd ? 'confirm' : 'change', changed_at: now, by: me().email });
        Object.assign(ex, { name: r.name, category: r.category, store: r.store, unit: r.unit, price_usd: r.price_usd, price_updated_at: now, active: true });
      } else {
        const it = { id: uid(), active: true, ...r, price_updated_at: now }; db.items.push(it);
        db.price_history.unshift({ id: uid(), item_id: it.id, old_price: null, new_price: r.price_usd, kind: 'new', changed_at: now, by: me().email });
      }
      n++;
    }
    save(); return n;
  },
  async opsItems() { requireOps(); return db.items.map(i => ({ ...i })); },
  async opsRestaurants() { requireOps(); return db.restaurants.map(r => ({ ...r })); },
  async saveRestaurant({ id, slug, name, suburb, commission_pct, active = true }) {
    requireOps(); commission_pct = Number(commission_pct);
    if (!(commission_pct >= 0 && commission_pct <= 30)) throw new Error('Commission must be 0-30%');
    if (id) { const r = db.restaurants.find(x => x.id === id); Object.assign(r, { name, suburb, commission_pct, active }); }
    else {
      if (!/^[a-z0-9-]{2,40}$/.test(slug || '')) throw new Error('Short code: lowercase letters, numbers and dashes');
      if (db.restaurants.some(x => x.slug === slug)) throw new Error('That short code is taken');
      if (!name || name.trim().length < 2) throw new Error('Enter the restaurant name');
      db.restaurants.push({ id: uid(), slug, name: name.trim(), suburb, commission_pct, active });
    }
    save();
  },
  async priceHistory(limit = 200) {
    requireOps(); const byId = Object.fromEntries(db.items.map(i => [i.id, i]));
    return db.price_history.slice(0, limit).map(h => ({ ...h, item_name: byId[h.item_id]?.name || '?', sku: byId[h.item_id]?.sku }));
  },
  async resetDemo() { localStorage.removeItem(KEY); db = load(); await ensureDemoOps(); },
};

export async function toJpegDataUrl(file, max = 1280, q = 0.72) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not read that image')); i.src = url; });
    const s = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', q);
  } finally { URL.revokeObjectURL(url); }
}
export { CORRIDOR };
