-- Send Home Bulawayo: database schema for a NEW, dedicated Supabase project.
-- Do NOT apply this to any other app's project: it adds an auth.users trigger.
-- RLS is enabled on every table. Privileged logic lives in schema "app_private",
-- which is not exposed through the Data API; thin SECURITY INVOKER wrappers in
-- "public" are the only RPC entry points.


create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to anon, authenticated;

-- ---------------------------------------------------------------- tables
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  country text not null default 'UK' check (country in ('UK','ZA','ZW','Other')),
  role text not null default 'payer' check (role in ('payer','ops')),
  created_at timestamptz not null default now()
);

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) between 2 and 80),
  suburb text not null default '',
  commission_pct numeric(4,2) not null default 8.00 check (commission_pct between 0 and 30),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique check (sku ~ '^[a-z0-9-]{2,40}$'),
  name text not null check (length(name) between 2 and 120),
  category text not null check (length(category) between 2 and 40),
  store text not null check (store in ('OK','TM Pick n Pay','Spar','Food Lovers','Restaurant','Other')),
  restaurant_id uuid references public.restaurants(id) on delete restrict,
  unit text not null default '' check (length(unit) <= 30),
  price_usd numeric(10,2) not null check (price_usd > 0 and price_usd < 1000),
  price_updated_at timestamptz not null default now(),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check ((store = 'Restaurant') = (restaurant_id is not null))
);
create index items_restaurant_idx on public.items(restaurant_id);

create table public.price_history (
  id bigint generated always as identity primary key,
  item_id uuid not null references public.items(id) on delete cascade,
  old_price numeric(10,2),
  new_price numeric(10,2) not null,
  kind text not null default 'change' check (kind in ('change','confirm','new')),
  changed_at timestamptz not null default now(),
  changed_by uuid references auth.users(id) on delete set null
);
create index price_history_item_idx on public.price_history(item_id, changed_at desc);

create table public.hampers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  active boolean not null default true
);

create table public.hamper_items (
  hamper_id uuid not null references public.hampers(id) on delete cascade,
  item_id uuid not null references public.items(id) on delete restrict,
  qty int not null check (qty between 1 and 50),
  primary key (hamper_id, item_id)
);
create index hamper_items_item_idx on public.hamper_items(item_id);

create table public.settings (
  id boolean primary key default true check (id),
  test_payments_enabled boolean not null default true,
  stale_hours int not null default 48,
  buffer_pct numeric(4,2) not null default 5.00
);
insert into public.settings default values;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  payer_id uuid not null references auth.users(id) on delete restrict,
  kind text not null check (kind in ('one_off','monthly')),
  order_type text not null default 'grocery' check (order_type in ('grocery','food')),
  restaurant_id uuid references public.restaurants(id) on delete restrict,
  commission_pct numeric(4,2),
  commission_amount numeric(10,2),
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','paid','shopping','out_for_delivery','delivered','cancelled')),
  recipient_name text not null check (length(recipient_name) between 2 and 80),
  recipient_phone text not null check (recipient_phone ~ '^\+?[0-9 ]{9,16}$'),
  suburb text not null,
  zone text not null check (zone in ('corridor','city')),
  delivery_notes text not null default '' check (length(delivery_notes) <= 500),
  substitution text not null check (substitution in ('like_for_like','ask_me','skip')),
  own_list text not null default '' check (length(own_list) <= 2000),
  goods_estimate numeric(10,2) not null,
  buffer numeric(10,2) not null,
  service_fee numeric(10,2) not null,
  delivery_fee numeric(10,2) not null,
  total_charged numeric(10,2) not null,
  till_total numeric(10,2),
  final_total numeric(10,2),
  refund_due numeric(10,2),
  receipt_path text,
  payment_mode text not null default 'test' check (payment_mode in ('test','stripe')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_payer_idx on public.orders(payer_id, created_at desc);
create index orders_status_idx on public.orders(status, created_at desc);

create table public.order_lines (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  item_id uuid references public.items(id) on delete set null,
  hamper_id uuid references public.hampers(id) on delete set null,
  name text not null,
  qty int not null check (qty between 1 and 50),
  unit_price numeric(10,2) not null
);
create index order_lines_order_idx on public.order_lines(order_id);

create table public.order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  status text not null,
  note text not null default '',
  at timestamptz not null default now(),
  by uuid references auth.users(id) on delete set null
);
create index order_events_order_idx on public.order_events(order_id, at);

alter table public.profiles enable row level security;
alter table public.restaurants enable row level security;
alter table public.items enable row level security;
alter table public.price_history enable row level security;
alter table public.hampers enable row level security;
alter table public.hamper_items enable row level security;
alter table public.settings enable row level security;
alter table public.orders enable row level security;
alter table public.order_lines enable row level security;
alter table public.order_events enable row level security;

-- ---------------------------------------------------------------- helpers
create or replace function app_private.is_ops() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.role = 'ops');
$$;
revoke all on function app_private.is_ops() from public;
grant execute on function app_private.is_ops() to anon, authenticated;

create or replace function app_private.service_fee(goods numeric, kind text) returns numeric
language sql immutable set search_path = '' as $$
  select round(case when kind = 'monthly' then greatest(2.50, goods * 0.06)
                    else greatest(3.00, goods * 0.08) end, 2);
$$;
grant execute on function app_private.service_fee(numeric, text) to authenticated;

create or replace function app_private.zone_for(suburb text) returns text
language sql immutable set search_path = '' as $$
  select case when suburb in ('Hillside','Suburbs','Famona','CBD','Kumalo','Bradfield','Burnside')
              then 'corridor' else 'city' end;
$$;

-- new auth user -> payer profile (role is never taken from user metadata)
create or replace function app_private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, country)
  values (new.id,
          left(coalesce(new.raw_user_meta_data->>'full_name',''), 80),
          case when new.raw_user_meta_data->>'country' in ('UK','ZA','ZW','Other')
               then new.raw_user_meta_data->>'country' else 'Other' end);
  return new;
end $$;
revoke all on function app_private.handle_new_user() from public;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- price change / confirmation -> history, and stamp price_updated_at
create or replace function app_private.items_price_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.price_history(item_id, old_price, new_price, kind, changed_by)
    values (new.id, null, new.price_usd, 'new', (select auth.uid()));
  elsif new.price_usd is distinct from old.price_usd then
    new.price_updated_at := now();
    insert into public.price_history(item_id, old_price, new_price, kind, changed_by)
    values (new.id, old.price_usd, new.price_usd, 'change', (select auth.uid()));
  elsif new.price_updated_at is distinct from old.price_updated_at then
    new.price_updated_at := now();  -- a "checked, unchanged" confirmation
    insert into public.price_history(item_id, old_price, new_price, kind, changed_by)
    values (new.id, old.price_usd, new.price_usd, 'confirm', (select auth.uid()));
  end if;
  return new;
end $$;
revoke all on function app_private.items_price_audit() from public;
create trigger items_price_audit_ins after insert on public.items
  for each row execute function app_private.items_price_audit();
create trigger items_price_audit_upd before update on public.items
  for each row execute function app_private.items_price_audit();

-- ---------------------------------------------------------------- policies
create policy profiles_self_read on public.profiles for select to authenticated
  using ((select auth.uid()) = id or (select app_private.is_ops()));
create policy profiles_self_update on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
revoke update on public.profiles from authenticated;
grant update (full_name, country) on public.profiles to authenticated;

create policy items_read on public.items for select to anon, authenticated
  using (active or (select app_private.is_ops()));
create policy items_ops_insert on public.items for insert to authenticated
  with check ((select app_private.is_ops()));
create policy items_ops_update on public.items for update to authenticated
  using ((select app_private.is_ops())) with check ((select app_private.is_ops()));

create policy restaurants_read on public.restaurants for select to anon, authenticated
  using (active or (select app_private.is_ops()));
create policy restaurants_ops_insert on public.restaurants for insert to authenticated
  with check ((select app_private.is_ops()));
create policy restaurants_ops_update on public.restaurants for update to authenticated
  using ((select app_private.is_ops())) with check ((select app_private.is_ops()));

create policy price_history_ops_read on public.price_history for select to authenticated
  using ((select app_private.is_ops()));

create policy hampers_read on public.hampers for select to anon, authenticated using (active);
create policy hamper_items_read on public.hamper_items for select to anon, authenticated using (true);

create policy settings_read on public.settings for select to anon, authenticated using (true);

create policy orders_read on public.orders for select to authenticated
  using (payer_id = (select auth.uid()) or (select app_private.is_ops()));
create policy order_lines_read on public.order_lines for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.payer_id = (select auth.uid()) or (select app_private.is_ops()))));
create policy order_events_read on public.order_events for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.payer_id = (select auth.uid()) or (select app_private.is_ops()))));
-- No direct insert/update/delete on orders, lines or events: RPCs only.

grant select on public.restaurants, public.items, public.hampers, public.hamper_items, public.settings to anon, authenticated;
grant select on public.profiles, public.price_history, public.orders, public.order_lines, public.order_events to authenticated;
grant insert, update on public.items, public.restaurants to authenticated;

-- ---------------------------------------------------------------- RPCs (logic)
-- place_order: server recomputes every price; client amounts are ignored.
create or replace function app_private.place_order(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  s public.settings;
  v_kind text := p->>'kind';
  v_suburb text := p->>'suburb';
  v_goods numeric := 0;
  v_line jsonb;
  v_qty int;
  v_price numeric;
  v_name text;
  v_stale boolean;
  v_order uuid;
  v_own numeric := coalesce((p->>'own_list_budget')::numeric, 0);
  v_lines jsonb := '[]'::jsonb;
  v_buffer numeric; v_fee numeric; v_del numeric;
  v_type text := coalesce(p->>'order_type','grocery');
  v_rest public.restaurants;
begin
  if uid is null then raise exception 'sign in required'; end if;
  select * into s from public.settings;
  if v_kind not in ('one_off','monthly') then raise exception 'bad kind'; end if;
  if v_type not in ('grocery','food') then raise exception 'bad order type'; end if;
  if v_type = 'food' then
    if v_kind <> 'one_off' then raise exception 'restaurant orders are one-off'; end if;
    if v_own > 0 then raise exception 'own list is for grocery orders'; end if;
    select * into v_rest from public.restaurants where id = (p->>'restaurant_id')::uuid and active;
    if not found then raise exception 'restaurant not available'; end if;
  end if;
  if v_own < 0 or v_own > 500 then raise exception 'own-list budget must be 0-500'; end if;
  if jsonb_array_length(coalesce(p->'lines','[]'::jsonb)) > 60 then raise exception 'too many lines'; end if;

  for v_line in select * from jsonb_array_elements(coalesce(p->'lines','[]'::jsonb)) loop
    v_qty := (v_line->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 50 then raise exception 'bad qty'; end if;
    if v_line ? 'item_id' then
      select i.name, i.price_usd, i.price_updated_at < now() - make_interval(hours => s.stale_hours)
        into v_name, v_price, v_stale
        from public.items i where i.id = (v_line->>'item_id')::uuid and i.active
         and (case when v_type = 'food' then i.restaurant_id = v_rest.id else i.restaurant_id is null end);
      if not found then raise exception 'item not available for this order'; end if;
    elsif v_line ? 'hamper_id' and v_type = 'grocery' then
      select h.name,
             round(sum(i.price_usd * hi.qty) * 1.12, 2),
             bool_or(i.price_updated_at < now() - make_interval(hours => s.stale_hours) or not i.active)
        into v_name, v_price, v_stale
        from public.hampers h join public.hamper_items hi on hi.hamper_id = h.id
        join public.items i on i.id = hi.item_id
       where h.id = (v_line->>'hamper_id')::uuid and h.active
       group by h.name;
      if not found then raise exception 'hamper not available'; end if;
    else
      raise exception 'bad line';
    end if;
    if v_stale then raise exception 'price for % is being re-checked; remove it and try again', v_name; end if;
    v_goods := v_goods + v_price * v_qty;
    v_lines := v_lines || jsonb_build_object('item_id', v_line->'item_id', 'hamper_id', v_line->'hamper_id',
                                             'name', v_name, 'qty', v_qty, 'unit_price', v_price);
  end loop;

  if v_own > 0 then
    v_goods := v_goods + v_own;
    v_lines := v_lines || jsonb_build_object('name', 'Own list (estimate)', 'qty', 1, 'unit_price', v_own);
  end if;
  if v_goods <= 0 then raise exception 'basket is empty'; end if;

  v_buffer := round(v_goods * s.buffer_pct / 100, 2);
  if v_type = 'food' then
    v_fee := 0;
    v_del := case app_private.zone_for(v_suburb) when 'corridor' then 2.00 else 3.00 end;
  else
    v_fee := app_private.service_fee(v_goods, v_kind);
    v_del := case app_private.zone_for(v_suburb) when 'corridor' then 4.50 else 6.00 end;
  end if;

  insert into public.orders (payer_id, kind, order_type, restaurant_id, commission_pct, commission_amount, recipient_name, recipient_phone, suburb, zone,
         delivery_notes, substitution, own_list, goods_estimate, buffer, service_fee,
         delivery_fee, total_charged)
  values (uid, v_kind, v_type, v_rest.id, v_rest.commission_pct,
          case when v_type = 'food' then round(v_goods * v_rest.commission_pct / 100, 2) end,
          p->>'recipient_name', p->>'recipient_phone', v_suburb,
          app_private.zone_for(v_suburb), coalesce(p->>'delivery_notes',''), p->>'substitution',
          coalesce(p->>'own_list',''), round(v_goods,2), v_buffer, v_fee, v_del,
          round(v_goods,2) + v_buffer + v_fee + v_del)
  returning id into v_order;

  insert into public.order_lines (order_id, item_id, hamper_id, name, qty, unit_price)
  select v_order, nullif(l->>'item_id','')::uuid, nullif(l->>'hamper_id','')::uuid,
         l->>'name', (l->>'qty')::int, (l->>'unit_price')::numeric
    from jsonb_array_elements(v_lines) l;
  insert into public.order_events (order_id, status, by) values (v_order, 'awaiting_payment', uid);
  return v_order;
end $$;

-- TEST MODE ONLY: marks an order paid without taking money. Disabled when
-- settings.test_payments_enabled is false (set that before going live; a Stripe
-- webhook running with the service role should mark orders paid instead).
create or replace function app_private.mark_paid_test(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select test_payments_enabled from public.settings) then
    raise exception 'test payments are disabled';
  end if;
  update public.orders set status = 'paid', payment_mode = 'test', updated_at = now()
   where id = p_order and payer_id = (select auth.uid()) and status = 'awaiting_payment';
  if not found then raise exception 'order not found or not awaiting payment'; end if;
  insert into public.order_events (order_id, status, note, by)
  values (p_order, 'paid', 'TEST MODE - no money taken', (select auth.uid()));
end $$;

create or replace function app_private.set_order_status(p_order uuid, p_status text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if not app_private.is_ops() then raise exception 'ops only'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  if not ((o.status = 'paid' and p_status in ('shopping','cancelled'))
       or (o.status = 'shopping' and p_status in ('out_for_delivery','cancelled'))
       or (o.status = 'out_for_delivery' and p_status = 'delivered')) then
    raise exception 'cannot move % to %', o.status, p_status;
  end if;
  if p_status = 'out_for_delivery' and (o.receipt_path is null or o.till_total is null) then
    raise exception 'upload the till receipt and enter the till total first';
  end if;
  update public.orders set status = p_status, updated_at = now() where id = p_order;
  insert into public.order_events (order_id, status, note, by)
  values (p_order, p_status, left(coalesce(p_note,''), 300), (select auth.uid()));
end $$;

-- record till total + receipt; compute refund against what was charged
create or replace function app_private.record_till(p_order uuid, p_till numeric, p_receipt_path text)
returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; v_final numeric;
begin
  if not app_private.is_ops() then raise exception 'ops only'; end if;
  if p_till is null or p_till <= 0 or p_till > 5000 then raise exception 'bad till total'; end if;
  if p_receipt_path !~ ('^' || p_order::text || '/') then raise exception 'bad receipt path'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.status <> 'shopping' then raise exception 'record the till while the order is shopping'; end if;
  v_final := p_till + case when o.order_type = 'food' then 0 else app_private.service_fee(p_till, o.kind) end + o.delivery_fee;
  update public.orders set till_total = p_till, receipt_path = p_receipt_path,
         commission_amount = case when o.order_type = 'food' then round(p_till * o.commission_pct / 100, 2) end,
         final_total = round(v_final,2), refund_due = round(o.total_charged - v_final, 2),
         updated_at = now()
   where id = p_order;
  insert into public.order_events (order_id, status, note, by)
  values (p_order, 'shopping', 'Till receipt recorded: $' || p_till::text, (select auth.uid()));
end $$;

create or replace function app_private.raise_unknown_restaurant(slug text) returns uuid
language plpgsql set search_path = '' as $$
begin raise exception 'unknown restaurant "%": add it first', slug; end $$;
grant execute on function app_private.raise_unknown_restaurant(text) to authenticated;

-- bulk catalogue upsert from CSV rows: [{sku,name,category,store,unit,price_usd}]
create or replace function app_private.bulk_upsert_items(p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n int := 0;
begin
  if not app_private.is_ops() then raise exception 'ops only'; end if;
  if jsonb_array_length(p_rows) > 1000 then raise exception 'max 1000 rows'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into public.items (sku, name, category, store, unit, price_usd, restaurant_id)
    values (r->>'sku', r->>'name', r->>'category',
            case when coalesce(r->>'restaurant','') <> '' then 'Restaurant' else r->>'store' end,
            coalesce(r->>'unit',''), (r->>'price_usd')::numeric,
            case when coalesce(r->>'restaurant','') <> '' then
              coalesce((select id from public.restaurants where slug = r->>'restaurant'),
                       app_private.raise_unknown_restaurant(r->>'restaurant')) end)
    on conflict (sku) do update set
      name = excluded.name, category = excluded.category, store = excluded.store,
      restaurant_id = excluded.restaurant_id,
      unit = excluded.unit, price_usd = excluded.price_usd, active = true,
      price_updated_at = now();
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function app_private.place_order(jsonb), app_private.mark_paid_test(uuid),
  app_private.set_order_status(uuid,text,text), app_private.record_till(uuid,numeric,text),
  app_private.bulk_upsert_items(jsonb) from public;
grant execute on function app_private.place_order(jsonb), app_private.mark_paid_test(uuid),
  app_private.set_order_status(uuid,text,text), app_private.record_till(uuid,numeric,text),
  app_private.bulk_upsert_items(jsonb) to authenticated;

-- public wrappers (SECURITY INVOKER) = the only callable RPCs
create function public.place_order(p jsonb) returns uuid language sql security invoker
  set search_path = '' as $$ select app_private.place_order(p) $$;
create function public.mark_paid_test(p_order uuid) returns void language sql security invoker
  set search_path = '' as $$ select app_private.mark_paid_test(p_order) $$;
create function public.set_order_status(p_order uuid, p_status text, p_note text default '')
  returns void language sql security invoker
  set search_path = '' as $$ select app_private.set_order_status(p_order, p_status, p_note) $$;
create function public.record_till(p_order uuid, p_till numeric, p_receipt_path text)
  returns void language sql security invoker
  set search_path = '' as $$ select app_private.record_till(p_order, p_till, p_receipt_path) $$;
create function public.bulk_upsert_items(p_rows jsonb) returns int language sql security invoker
  set search_path = '' as $$ select app_private.bulk_upsert_items(p_rows) $$;
revoke all on function public.place_order(jsonb), public.mark_paid_test(uuid),
  public.set_order_status(uuid,text,text), public.record_till(uuid,numeric,text),
  public.bulk_upsert_items(jsonb) from public, anon;
grant execute on function public.place_order(jsonb), public.mark_paid_test(uuid),
  public.set_order_status(uuid,text,text), public.record_till(uuid,numeric,text),
  public.bulk_upsert_items(jsonb) to authenticated;

-- ---------------------------------------------------------------- storage
-- Private bucket; files at receipts/<order_id>/<file>.jpg. Max 5 MB, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy receipts_ops_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (select app_private.is_ops()));
create policy receipts_ops_update on storage.objects for update to authenticated
  using (bucket_id = 'receipts' and (select app_private.is_ops()))
  with check (bucket_id = 'receipts' and (select app_private.is_ops()));
create policy receipts_read on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (
    (select app_private.is_ops()) or exists (
      select 1 from public.orders o
       where o.id::text = (storage.foldername(name))[1] and o.payer_id = (select auth.uid()))));
