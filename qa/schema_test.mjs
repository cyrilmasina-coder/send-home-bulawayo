import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
const q = (s, p) => db.query(s, p);
const ex = (s) => db.exec(s);
// --- mock Supabase environment
await ex(`
create role anon nologin; create role authenticated nologin;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name,'/') $$;
grant usage on schema storage to anon, authenticated; grant all on storage.objects to authenticated; grant execute on function storage.foldername(text) to authenticated;
grant usage on schema public to anon, authenticated;
`);
await ex(fs.readFileSync(new URL('../supabase/', import.meta.url).pathname + 'schema.sql','utf8'));
console.log('schema applied');
if (fs.existsSync(new URL('../supabase/', import.meta.url).pathname + 'seed.sql')) { await ex(fs.readFileSync(new URL('../supabase/', import.meta.url).pathname + 'seed.sql','utf8')); console.log('seed applied'); }

const PAYER='11111111-1111-1111-1111-111111111111', OPS='22222222-2222-2222-2222-222222222222', OTHER='33333333-3333-3333-3333-333333333333';
await q(`insert into auth.users(id,email,raw_user_meta_data) values ($1,'p@x','{"full_name":"Pay","country":"UK","role":"ops"}'),($2,'o@x','{}'),($3,'z@x','{}')`, [PAYER, OPS, OTHER]);
await q(`update public.profiles set role='ops' where id=$1`, [OPS]);
console.log('profiles', (await q(`select id,role,country from public.profiles order by id`)).rows);

async function as(uid, fn) {
  await ex(`begin; set local role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub','${uid||''}', true);`);
  try { return await fn(); } finally { await ex('commit'); }
}
async function expectFail(label, fn) {
  try { await fn(); console.log('FAIL (should have errored):', label); }
  catch (e) { await ex('rollback').catch(()=>{}); console.log('ok blocked:', label, '->', e.message.slice(0,90)); }
}
const tryAs = async (uid, sql, p) => { await ex(`begin; set local role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub','${uid||''}', true);`); try { const r = await q(sql,p); await ex('commit'); return r; } catch(e){ await ex('rollback'); throw e; } };

// add an item as ops (if no seed)
let items = (await q(`select id, sku, price_usd from public.items order by sku limit 3`)).rows;
if (!items.length) {
  await tryAs(OPS, `select public.bulk_upsert_items($1::jsonb)`, [JSON.stringify([{sku:'oil-2l',name:'Oil 2L',category:'Food cupboard',store:'Spar',unit:'2L',price_usd:3.49},{sku:'sugar-2kg',name:'Sugar',category:'Food cupboard',store:'Spar',unit:'2kg',price_usd:2.90}])]);
  items = (await q(`select id, sku, price_usd from public.items order by sku limit 3`)).rows;
}
console.log('items sample', items);
console.log('anon can read items:', (await tryAs(null, `select count(*) from public.items`)).rows[0]);
await expectFail('payer self-promote to ops', () => tryAs(PAYER, `update public.profiles set role='ops' where id=$1`, [PAYER]));
const pr = await tryAs(PAYER, `select role from public.profiles where id=$1`, [PAYER]); console.log('payer role after meta role attempt:', pr.rows[0]);
await expectFail('payer edits price', async () => { const r = await tryAs(PAYER, `update public.items set price_usd=0.01 where id=$1 returning id`, [items[0].id]); if (!r.rows.length) throw new Error('0 rows updated (RLS)'); });
await expectFail('payer bulk upsert', () => tryAs(PAYER, `select public.bulk_upsert_items('[]'::jsonb)`));
await expectFail('anon place order', () => tryAs(null, `select public.place_order('{}'::jsonb)`));
await expectFail('payer reads price history', async () => { const r = await tryAs(PAYER, `select * from public.price_history`); if (!r.rows.length) throw new Error('0 rows (RLS)'); });

// place order
const payload = { kind:'one_off', suburb:'Hillside', recipient_name:'Gogo Test', recipient_phone:'+263 77 123 4567', substitution:'like_for_like', delivery_notes:'green gate', lines:[{item_id: items[0].id, qty:2}], own_list:'', own_list_budget: 0 };
const oid = (await tryAs(PAYER, `select public.place_order($1::jsonb) as id`, [JSON.stringify(payload)])).rows[0].id;
let o = (await q(`select goods_estimate,buffer,service_fee,delivery_fee,total_charged,zone,status from public.orders where id=$1`, [oid])).rows[0];
console.log('order', o);
await expectFail('other user reads order', async () => { const r = await tryAs(OTHER, `select * from public.orders where id=$1`, [oid]); if (!r.rows.length) throw new Error('0 rows (RLS)'); });
await expectFail('payer direct update order', async () => { const r = await tryAs(PAYER, `update public.orders set status='delivered' where id=$1 returning id`, [oid]); if (!r.rows.length) throw new Error('0 rows'); });
await expectFail('payer sets status', () => tryAs(PAYER, `select public.set_order_status($1,'shopping','')`, [oid]));
await expectFail('other marks paid', () => tryAs(OTHER, `select public.mark_paid_test($1)`, [oid]));
await tryAs(PAYER, `select public.mark_paid_test($1)`, [oid]);
await tryAs(OPS, `select public.set_order_status($1,'shopping','')`, [oid]);
await expectFail('out for delivery w/o receipt', () => tryAs(OPS, `select public.set_order_status($1,'out_for_delivery','')`, [oid]));
await tryAs(OPS, `select public.record_till($1, $2, $3)`, [oid, 7.10, `${oid}/receipt.jpg`]);
await tryAs(OPS, `select public.set_order_status($1,'out_for_delivery','')`, [oid]);
await tryAs(OPS, `select public.set_order_status($1,'delivered','')`, [oid]);
o = (await q(`select status,till_total,final_total,refund_due,total_charged from public.orders where id=$1`, [oid])).rows[0];
console.log('reconciled', o);
console.log('events', (await q(`select status,note from public.order_events where order_id=$1 order by id`, [oid])).rows.map(r=>r.status+(r.note?' ('+r.note+')':'')).join(' -> '));
// storage
await tryAs(OPS, `insert into storage.objects(bucket_id,name) values('receipts',$1)`, [`${oid}/receipt.jpg`]);
console.log('payer sees receipt:', (await tryAs(PAYER, `select count(*) from storage.objects`)).rows[0], ' other sees:', (await tryAs(OTHER, `select count(*) from storage.objects`)).rows[0]);
await expectFail('payer uploads receipt', () => tryAs(PAYER, `insert into storage.objects(bucket_id,name) values('receipts',$1)`, [`${oid}/fake.jpg`]));
// price edit + history + stale rule
await tryAs(OPS, `update public.items set price_usd=price_usd+0.10 where id=$1`, [items[0].id]);
await tryAs(OPS, `update public.items set price_updated_at=now() where id=$1`, [items[0].id]);
console.log('history', (await tryAs(OPS, `select kind,old_price,new_price from public.price_history where item_id=$1 order by id`, [items[0].id])).rows);
await ex('alter table public.items disable trigger items_price_audit_upd'); await q(`update public.items set price_updated_at = now() - interval '3 days' where id=$1`, [items[0].id]); await ex('alter table public.items enable trigger items_price_audit_upd');
await expectFail('order with stale item', () => tryAs(PAYER, `select public.place_order($1::jsonb)`, [JSON.stringify(payload)]));
// monthly + corridor/city + own list
const p2 = {...payload, kind:'monthly', suburb:'Nkulumane', lines:[], own_list:'mealie meal, oil', own_list_budget: 20};
const o2 = (await tryAs(PAYER, `select public.place_order($1::jsonb) as id`, [JSON.stringify(p2)])).rows[0].id;
console.log('monthly own-list order', (await q(`select kind,zone,goods_estimate,buffer,service_fee,delivery_fee,total_charged from public.orders where id=$1`, [o2])).rows[0]);
// hamper
const h = (await q(`select id,name from public.hampers limit 1`)).rows[0];
if (h) {
  await ex('alter table public.items disable trigger items_price_audit_upd'); await q(`update public.items set price_updated_at = now()`); await ex('alter table public.items enable trigger items_price_audit_upd');
  const p3 = {...payload, lines:[{hamper_id:h.id, qty:1}]};
  const o3 = (await tryAs(PAYER, `select public.place_order($1::jsonb) as id`, [JSON.stringify(p3)])).rows[0].id;
  const cost = (await q(`select sum(i.price_usd*hi.qty) c from public.hamper_items hi join public.items i on i.id=hi.item_id where hi.hamper_id=$1`, [h.id])).rows[0].c;
  console.log('hamper', h.name, 'cost', cost, 'line', (await q(`select unit_price from public.order_lines where order_id=$1`, [o3])).rows[0]);
}
console.log('DONE');
// ---- restaurants
await tryAs(OPS, `insert into public.restaurants(slug,name,suburb) values('sample-grill','Sample Grill','Suburbs')`);
await expectFail('payer adds restaurant', () => tryAs(PAYER, `insert into public.restaurants(slug,name) values('x-r','X')`));
console.log('menu upsert', (await tryAs(OPS, `select public.bulk_upsert_items($1::jsonb) n`, [JSON.stringify([{sku:'sg-burger',name:'Beef burger & chips',category:'Mains',restaurant:'sample-grill',unit:'',price_usd:6.5},{sku:'sg-coke',name:'Coke 500ml',category:'Drinks',restaurant:'sample-grill',unit:'',price_usd:1}])])).rows[0]);
await expectFail('menu row for unknown restaurant', () => tryAs(OPS, `select public.bulk_upsert_items($1::jsonb)`, [JSON.stringify([{sku:'zz-x',name:'X dish',category:'Mains',restaurant:'nope',price_usd:2}])]));
const r = (await q(`select id from public.restaurants where slug='sample-grill'`)).rows[0].id;
const burger = (await q(`select id from public.items where sku='sg-burger'`)).rows[0].id;
const groceryItem = (await q(`select id from public.items where restaurant_id is null limit 1`)).rows[0].id;
const fp = { ...payload, order_type:'food', restaurant_id:r, suburb:'Famona', lines:[{item_id:burger, qty:2}] };
const fo = (await tryAs(PAYER, `select public.place_order($1::jsonb) id`, [JSON.stringify(fp)])).rows[0].id;
console.log('food order', (await q(`select order_type,goods_estimate,buffer,service_fee,delivery_fee,total_charged,commission_pct,commission_amount from public.orders where id=$1`, [fo])).rows[0]);
await expectFail('grocery item in food order', () => tryAs(PAYER, `select public.place_order($1::jsonb)`, [JSON.stringify({...fp, lines:[{item_id:groceryItem, qty:1}]})]));
await expectFail('menu item in grocery order', () => tryAs(PAYER, `select public.place_order($1::jsonb)`, [JSON.stringify({...payload, lines:[{item_id:burger, qty:1}]})]));
await expectFail('monthly food order', () => tryAs(PAYER, `select public.place_order($1::jsonb)`, [JSON.stringify({...fp, kind:'monthly'})]));
await tryAs(PAYER, `select public.mark_paid_test($1)`, [fo]); await tryAs(OPS, `select public.set_order_status($1,'shopping','')`, [fo]);
await tryAs(OPS, `select public.record_till($1,$2,$3)`, [fo, 12.0, `${fo}/r.jpg`]);
console.log('food reconciled', (await q(`select till_total,final_total,refund_due,commission_amount from public.orders where id=$1`, [fo])).rows[0]);
await tryAs(OPS, `update public.items set price_usd=7 where id=$1`, [burger]);
console.log('menu history', (await tryAs(OPS, `select kind,old_price,new_price from public.price_history where item_id=$1 order by id`, [burger])).rows.map(x=>x.kind+':'+x.new_price).join(', '));
console.log('DONE2');
