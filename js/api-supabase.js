// Supabase backend for the DEDICATED Send Home Bulawayo project (see supabase/schema.sql).
// All prices, fees and status changes are enforced server-side by RLS + RPCs.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';
import { CONFIG } from './config.js';
import { toJpegDataUrl } from './api-demo.js';

const sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey);
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const num = o => { for (const k of ['price_usd','goods_estimate','buffer','service_fee','delivery_fee','total_charged','till_total','final_total','refund_due','unit_price','old_price','new_price']) if (o && o[k] != null) o[k] = Number(o[k]); return o; };
const shapeOrder = o => { num(o); o.restaurant_name = o.restaurants?.name || null; if (o.commission_amount != null) o.commission_amount = Number(o.commission_amount); o.lines = (o.order_lines || []).map(num); o.events = (o.order_events || []).sort((a, b) => a.at.localeCompare(b.at)); return o; };
const ORDER_SEL = '*, order_lines(*), order_events(status,note,at), restaurants(name)';

async function profile() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const p = must(await sb.from('profiles').select('full_name,country,role').eq('id', user.id).maybeSingle()) || {};
  return { id: user.id, email: user.email, ...p };
}

export const api = {
  mode: 'supabase',
  async init() {},
  user: profile,
  async signUp({ email, password, full_name, country }) {
    const d = must(await sb.auth.signUp({ email, password, options: { data: { full_name, country }, emailRedirectTo: location.origin + location.pathname } }));
    if (!d.session) throw new Error('Check your email to confirm your account, then sign in.');
    return profile();
  },
  async signIn({ email, password }) { must(await sb.auth.signInWithPassword({ email, password })); return profile(); },
  async signOut() { await sb.auth.signOut(); },

  async catalogue() {
    const items = must(await sb.from('items').select('*').eq('active', true).order('category').order('name')).map(num);
    const hampers = must(await sb.from('hampers').select('id,slug,name,description,active,hamper_items(qty,items(sku))').eq('active', true))
      .map(h => ({ ...h, items: h.hamper_items.map(x => [x.items.sku, x.qty]) }));
    const restaurants = must(await sb.from('restaurants').select('*').eq('active', true).order('name')).map(r => ({ ...r, commission_pct: Number(r.commission_pct) }));
    return { items, hampers, restaurants };
  },
  async placeOrder(p) { return must(await sb.rpc('place_order', { p })); },
  async markPaidTest(id) { must(await sb.rpc('mark_paid_test', { p_order: id })); },
  async myOrders() {
    const u = await profile(); if (!u) return [];
    return must(await sb.from('orders').select(ORDER_SEL).eq('payer_id', u.id).order('created_at', { ascending: false })).map(shapeOrder);
  },
  async order(id) { return shapeOrder(must(await sb.from('orders').select(ORDER_SEL).eq('id', id).single())); },

  async allOrders() { return must(await sb.from('orders').select(ORDER_SEL).order('created_at', { ascending: false }).limit(200)).map(shapeOrder); },
  async setStatus(id, status, note = '') { must(await sb.rpc('set_order_status', { p_order: id, p_status: status, p_note: note })); },
  async recordTill(id, till, file) {
    let path;
    if (file) {
      const blob = await (await fetch(await toJpegDataUrl(file))).blob();
      path = `${id}/${Date.now()}.jpg`;
      must(await sb.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg', upsert: false }));
    } else {
      path = must(await sb.from('orders').select('receipt_path').eq('id', id).single()).receipt_path;
      if (!path) throw new Error('Add a photo of the till receipt');
    }
    must(await sb.rpc('record_till', { p_order: id, p_till: Number(till), p_receipt_path: path }));
  },
  async receiptUrl(o) {
    if (!o.receipt_path) return null;
    return must(await sb.storage.from('receipts').createSignedUrl(o.receipt_path, 3600)).signedUrl;
  },
  async setPrice(itemId, price) { must(await sb.from('items').update({ price_usd: Number(price), price_updated_at: new Date().toISOString() }).eq('id', itemId)); },
  async confirmPrices(ids) { must(await sb.from('items').update({ price_updated_at: new Date().toISOString() }).in('id', ids)); },
  async bulkUpsert(rows) { return must(await sb.rpc('bulk_upsert_items', { p_rows: rows })); },
  async opsRestaurants() { return must(await sb.from('restaurants').select('*').order('name')).map(r => ({ ...r, commission_pct: Number(r.commission_pct) })); },
  async saveRestaurant({ id, slug, name, suburb, commission_pct, active = true }) {
    if (id) must(await sb.from('restaurants').update({ name, suburb, commission_pct: Number(commission_pct), active }).eq('id', id));
    else must(await sb.from('restaurants').insert({ slug, name, suburb, commission_pct: Number(commission_pct), active }));
  },
  async opsItems() { return must(await sb.from('items').select('*').order('category').order('name')).map(num); },
  async priceHistory(limit = 200) {
    return must(await sb.from('price_history').select('*, items(name,sku)').order('changed_at', { ascending: false }).limit(limit))
      .map(h => ({ ...num(h), item_name: h.items?.name, sku: h.items?.sku }));
  },
};
