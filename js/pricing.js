// Pricing rules from PLAN.md. Mirrored server-side in supabase/schema.sql (place_order, record_till).
export const STALE_HOURS = 48;
export const BUFFER_PCT = 5;
export const HAMPER_MARKUP = 0.12;
export const CORRIDOR = ['Hillside', 'Suburbs', 'Famona', 'CBD', 'Kumalo', 'Bradfield', 'Burnside'];
export const OTHER_SUBURBS = ['Belmont', 'Bellevue', 'Bulawayo North', 'Cowdray Park', 'Emakhandeni', 'Entumbane',
  'Glengarry', 'Greenhill', 'Hillcrest', 'Ilanda', 'Khumalo North', 'Lobengula', 'Luveve', 'Magwegwe', 'Makokoba',
  'Malindela', 'Montrose', 'Morningside', 'Mpopoma', 'Newton West', 'Nketa', 'Nkulumane', 'North End', 'Paddonhurst',
  'Parklands', 'Pelandaba', 'Pumula', 'Queens Park', 'Raylton', 'Riverside', 'Romney Park', 'Sauerstown', 'Selbourne Park',
  'Sizinda', 'Southwold', 'Tshabalala', 'Waterford', 'Woodlands', 'Other (rest of Bulawayo)'];

export const r2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const money = n => '$' + r2(n).toFixed(2);
export const zoneFor = suburb => (CORRIDOR.includes(suburb) ? 'corridor' : 'city');
export const deliveryFee = (suburb, type = 'grocery') => type === 'food' ? (zoneFor(suburb) === 'corridor' ? 2.0 : 3.0) : (zoneFor(suburb) === 'corridor' ? 4.5 : 6.0);
export const serviceFee = (goods, kind) => r2(kind === 'monthly' ? Math.max(2.5, goods * 0.06) : Math.max(3, goods * 0.08));
export const isStale = (iso, now = Date.now()) => now - new Date(iso).getTime() > STALE_HOURS * 3600 * 1000;
export const hamperCost = (h, itemsBySku) => r2(h.items.reduce((a, [sku, q]) => a + (itemsBySku[sku]?.price_usd ?? NaN) * q, 0));
export const hamperPrice = (h, itemsBySku) => r2(hamperCost(h, itemsBySku) * (1 + HAMPER_MARKUP));
export const hamperStale = (h, itemsBySku) => h.items.some(([sku]) => !itemsBySku[sku] || !itemsBySku[sku].active || isStale(itemsBySku[sku].price_updated_at));

export function quote({ goods, kind, suburb, type = 'grocery' }) {
  const g = r2(goods);
  const buffer = r2(g * BUFFER_PCT / 100);
  const fee = type === 'food' ? 0 : serviceFee(g, kind);
  const delivery = suburb ? deliveryFee(suburb, type) : 0;
  return { goods: g, buffer, fee, delivery, total: r2(g + buffer + fee + delivery), zone: suburb ? zoneFor(suburb) : null };
}
// After shopping: what the order really costs, and what goes back to the payer.
export function reconcile(order, till) {
  const final = r2(till + (order.order_type === 'food' ? 0 : serviceFee(till, order.kind)) + order.delivery_fee);
  return { final, refund: r2(order.total_charged - final) };
}
export const fmtDate = iso => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const fmtDateTime = iso => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
