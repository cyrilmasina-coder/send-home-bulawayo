-- Seed data: indicative till prices (see js/seed.js for sources). Apply after schema.sql.
insert into public.items (sku,name,category,store,unit,price_usd) values
('spar-redseal-roller-meal-10kg','Red Seal roller meal','Food cupboard','Spar','10kg',5.65),
('spar-redseal-pearlenta-10kg','Red Seal Pearlenta (refined)','Food cupboard','Spar','10kg',6.99),
('spar-raha-oil-2l','Raha cooking oil','Food cupboard','Spar','2L',3.49),
('spar-goldstar-sugar-2kg','Gold Star white sugar','Food cupboard','Spar','2kg',2.95),
('spar-huletts-brown-sugar-2kg','Huletts brown sugar','Food cupboard','Spar','2kg',2.9),
('spar-mahatma-rice-2kg','Mahatma rice','Food cupboard','Spar','2kg',2.8),
('spar-gloria-sr-flour-2kg','Gloria self-raising flour','Food cupboard','Spar','2kg',2.2),
('spar-redseal-salt-1kg','Red Seal iodised salt','Food cupboard','Spar','1kg',0.65),
('spar-redseal-sugar-beans-500g','Red Seal sugar beans','Food cupboard','Spar','500g',1.45),
('spar-cashel-baked-beans-410g','Cashel Valley baked beans','Food cupboard','Spar','410g',1.15),
('spar-ekono-spaghetti-400g','Ekono spaghetti','Food cupboard','Spar','400g',0.5),
('spar-royco-usavi-75g','Royco usavi mix (beef)','Food cupboard','Spar','75g',0.6),
('spar-sunpure-jam-500g','Sun Pure mixed fruit jam','Food cupboard','Spar','500g',1.9),
('spar-rabroy-tomato-sauce','Rabroy tomato sauce','Food cupboard','Spar','375ml',1.15),
('spar-cb-mayonnaise-750g','Crosse & Blackwell mayonnaise','Food cupboard','Spar','750g',3.5),
('spar-lobels-marie-150g','Lobels Marie biscuits','Food cupboard','Spar','150g',0.6),
('spar-everyday-milk-400g','Everyday powdered milk','Bakery & dairy','Spar','400g',3.9),
('spar-cremora-1kg','Nestle Cremora creamer','Bakery & dairy','Spar','1kg',7.5),
('spar-tanganda-tea-100','Tanganda tagless teabags','Drinks','Spar','100s',4),
('spar-mazoe-orange-2l','Mazoe Orange Crush','Drinks','Spar','2L',4),
('spar-mazoe-blackberry-2l','Mazoe Blackberry','Drinks','Spar','2L',3.3),
('spar-colcom-boerewors-1kg','Colcom Countrystyle boerewors','Meat & fish','Spar','1kg',8.59),
('spar-colcom-polony-1kg','Colcom Tastee polony','Meat & fish','Spar','1kg',3.6),
('spar-irvines-chicken-wors-500g','Irvines farmstyle chicken wors','Meat & fish','Spar','500g',1.27),
('ok-bakers-inn-bread','Bakers Inn bread','Bakery & dairy','OK','loaf',1),
('ok-lobels-bread','Lobels bread','Bakery & dairy','OK','loaf',1),
('ok-milk-1l','Fresh milk','Bakery & dairy','OK','1L',1.5),
('ok-margarine-500g','Margarine','Bakery & dairy','OK','500g',1.5),
('ok-rice-2kg','Long grain white rice','Food cupboard','OK','2kg',3.15),
('ok-dried-beans-500g','Dried beans','Food cupboard','OK','500g',2),
('ok-peanut-butter-375ml','Peanut butter','Food cupboard','OK','375ml',2.7),
('ok-tea-100','Tea, 100 bags','Drinks','OK','100s',2.1),
('ok-kapenta-500g','Kapenta','Meat & fish','OK','500g',7.5),
('ok-geisha-soap-225g','Geisha bath soap','Personal care','OK','225g',1.25),
('ok-petroleum-jelly-300ml','Petroleum jelly','Personal care','OK','300ml',2.9),
('ok-sanitary-pads','Sanitary pads','Personal care','OK','pack of 8-10',1.45),
('ok-jik-750ml','Jik bleach','Household','OK','750ml',1.25),
('ok-all-purpose-cleaner','All purpose cleaner','Household','OK','750ml',2.35),
('ok-candles-6','Candles','Household','OK','6 pack',2.25),
('ok-matches-10','Matches','Household','OK','pack of 10',0.4),
('ok-diapers-50','Disposable nappies','Baby','OK','50 units',8.5),
('tm-roil-oil-2l','Roil cooking oil','Food cupboard','TM Pick n Pay','2L',3.6),
('tm-sugar-2kg','White sugar','Food cupboard','TM Pick n Pay','2kg',2.95),
('tm-mealie-meal-10kg','Mealie meal','Food cupboard','TM Pick n Pay','10kg',5.65)
on conflict (sku) do nothing;
-- keep the real check dates (trigger stamps now() on insert)
alter table public.items disable trigger items_price_audit_upd;
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-redseal-roller-meal-10kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-redseal-pearlenta-10kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-raha-oil-2l';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-goldstar-sugar-2kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-huletts-brown-sugar-2kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-mahatma-rice-2kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-gloria-sr-flour-2kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-redseal-salt-1kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-redseal-sugar-beans-500g';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-cashel-baked-beans-410g';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-ekono-spaghetti-400g';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-royco-usavi-75g';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-sunpure-jam-500g';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-rabroy-tomato-sauce';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-cb-mayonnaise-750g';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-lobels-marie-150g';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-everyday-milk-400g';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-cremora-1kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-tanganda-tea-100';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-mazoe-orange-2l';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-mazoe-blackberry-2l';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-colcom-boerewors-1kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-colcom-polony-1kg';
update public.items set price_updated_at = '2026-12-04T05:30:00Z' where sku = 'spar-irvines-chicken-wors-500g';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-bakers-inn-bread';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-lobels-bread';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-milk-1l';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-margarine-500g';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-rice-2kg';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-dried-beans-500g';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-peanut-butter-375ml';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-tea-100';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-kapenta-500g';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-geisha-soap-225g';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-petroleum-jelly-300ml';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-sanitary-pads';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-jik-750ml';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-all-purpose-cleaner';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-candles-6';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-matches-10';
update public.items set price_updated_at = '2026-12-03T16:41:00Z' where sku = 'ok-diapers-50';
update public.items set price_updated_at = '2026-11-11T09:00:00Z' where sku = 'tm-roil-oil-2l';
update public.items set price_updated_at = '2026-08-04T09:00:00Z' where sku = 'tm-sugar-2kg';
update public.items set price_updated_at = '2026-08-04T09:00:00Z' where sku = 'tm-mealie-meal-10kg';
alter table public.items enable trigger items_price_audit_upd;
insert into public.hampers (slug,name,description) values ('staples','Staples hamper','Mealie meal, oil, sugar, rice, flour, tea, beans, soap, Jik and candles. Fills the cupboard for a month for a small household.') on conflict (slug) do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-redseal-roller-meal-10kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-raha-oil-2l' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-goldstar-sugar-2kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-mahatma-rice-2kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-gloria-sr-flour-2kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-tanganda-tea-100' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 2 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-redseal-sugar-beans-500g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-redseal-salt-1kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 2 from public.hampers h, public.items i where h.slug='staples' and i.sku='ok-geisha-soap-225g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='ok-jik-750ml' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='ok-candles-6' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='staples' and i.sku='spar-mazoe-orange-2l' on conflict do nothing;
insert into public.hampers (slug,name,description) values ('family','Family hamper','Double staples plus tins, pasta, soup, jam, peanut butter, milk powder and household basics for a family of 4-6.') on conflict (slug) do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 2 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-redseal-roller-meal-10kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 2 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-raha-oil-2l' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 2 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-goldstar-sugar-2kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 2 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-mahatma-rice-2kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-gloria-sr-flour-2kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-tanganda-tea-100' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 4 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-cashel-baked-beans-410g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 4 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-ekono-spaghetti-400g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 4 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-royco-usavi-75g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-sunpure-jam-500g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='family' and i.sku='ok-peanut-butter-375ml' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='family' and i.sku='spar-everyday-milk-400g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 4 from public.hampers h, public.items i where h.slug='family' and i.sku='ok-geisha-soap-225g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='family' and i.sku='ok-jik-750ml' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='family' and i.sku='ok-candles-6' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='family' and i.sku='ok-matches-10' on conflict do nothing;
insert into public.hampers (slug,name,description) values ('meat','Meat pack','Boerewors, polony, chicken wors and kapenta, kept cold and delivered the same day.') on conflict (slug) do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 2 from public.hampers h, public.items i where h.slug='meat' and i.sku='spar-colcom-boerewors-1kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 2 from public.hampers h, public.items i where h.slug='meat' and i.sku='spar-colcom-polony-1kg' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 4 from public.hampers h, public.items i where h.slug='meat' and i.sku='spar-irvines-chicken-wors-500g' on conflict do nothing;
insert into public.hamper_items (hamper_id,item_id,qty) select h.id, i.id, 1 from public.hampers h, public.items i where h.slug='meat' and i.sku='ok-kapenta-500g' on conflict do nothing;
