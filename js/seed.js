// Seed catalogue. Prices are INDICATIVE till prices from public sources:
//  Spar: spar.co.zw online shop, Bulawayo region, checked 4 Dec 2026
//  OK:   okonline.co.zw + Zimpricecheck survey of 3 Dec 2026
//  TM Pick n Pay: tmpnponline.co.zw (11 Nov 2026) and a community price list (Aug 2026)
// Older prices are deliberately left with their real check date so the 48h rule flags them.
export const SEED_ITEMS = [
  // sku, name, category, store, unit, price, checked (ISO)
  ['spar-redseal-roller-meal-10kg','Red Seal roller meal','Food cupboard','Spar','10kg',5.65,'2026-12-04T05:30:00Z'],
  ['spar-redseal-pearlenta-10kg','Red Seal Pearlenta (refined)','Food cupboard','Spar','10kg',6.99,'2026-12-04T05:30:00Z'],
  ['spar-raha-oil-2l','Raha cooking oil','Food cupboard','Spar','2L',3.49,'2026-12-04T05:30:00Z'],
  ['spar-goldstar-sugar-2kg','Gold Star white sugar','Food cupboard','Spar','2kg',2.95,'2026-12-04T05:30:00Z'],
  ['spar-huletts-brown-sugar-2kg','Huletts brown sugar','Food cupboard','Spar','2kg',2.90,'2026-12-04T05:30:00Z'],
  ['spar-mahatma-rice-2kg','Mahatma rice','Food cupboard','Spar','2kg',2.80,'2026-12-04T05:30:00Z'],
  ['spar-gloria-sr-flour-2kg','Gloria self-raising flour','Food cupboard','Spar','2kg',2.20,'2026-12-04T05:30:00Z'],
  ['spar-redseal-salt-1kg','Red Seal iodised salt','Food cupboard','Spar','1kg',0.65,'2026-12-04T05:30:00Z'],
  ['spar-redseal-sugar-beans-500g','Red Seal sugar beans','Food cupboard','Spar','500g',1.45,'2026-12-04T05:30:00Z'],
  ['spar-cashel-baked-beans-410g','Cashel Valley baked beans','Food cupboard','Spar','410g',1.15,'2026-12-04T05:30:00Z'],
  ['spar-ekono-spaghetti-400g','Ekono spaghetti','Food cupboard','Spar','400g',0.50,'2026-12-04T05:30:00Z'],
  ['spar-royco-usavi-75g','Royco usavi mix (beef)','Food cupboard','Spar','75g',0.60,'2026-12-04T05:30:00Z'],
  ['spar-sunpure-jam-500g','Sun Pure mixed fruit jam','Food cupboard','Spar','500g',1.90,'2026-12-04T05:30:00Z'],
  ['spar-rabroy-tomato-sauce','Rabroy tomato sauce','Food cupboard','Spar','375ml',1.15,'2026-12-04T05:30:00Z'],
  ['spar-cb-mayonnaise-750g','Crosse & Blackwell mayonnaise','Food cupboard','Spar','750g',3.50,'2026-12-04T05:30:00Z'],
  ['spar-lobels-marie-150g','Lobels Marie biscuits','Food cupboard','Spar','150g',0.60,'2026-12-04T05:30:00Z'],
  ['spar-everyday-milk-400g','Everyday powdered milk','Bakery & dairy','Spar','400g',3.90,'2026-12-04T05:30:00Z'],
  ['spar-cremora-1kg','Nestle Cremora creamer','Bakery & dairy','Spar','1kg',7.50,'2026-12-04T05:30:00Z'],
  ['spar-tanganda-tea-100','Tanganda tagless teabags','Drinks','Spar','100s',4.00,'2026-12-04T05:30:00Z'],
  ['spar-mazoe-orange-2l','Mazoe Orange Crush','Drinks','Spar','2L',4.00,'2026-12-04T05:30:00Z'],
  ['spar-mazoe-blackberry-2l','Mazoe Blackberry','Drinks','Spar','2L',3.30,'2026-12-04T05:30:00Z'],
  ['spar-colcom-boerewors-1kg','Colcom Countrystyle boerewors','Meat & fish','Spar','1kg',8.59,'2026-12-04T05:30:00Z'],
  ['spar-colcom-polony-1kg','Colcom Tastee polony','Meat & fish','Spar','1kg',3.60,'2026-12-04T05:30:00Z'],
  ['spar-irvines-chicken-wors-500g','Irvines farmstyle chicken wors','Meat & fish','Spar','500g',1.27,'2026-12-04T05:30:00Z'],
  ['ok-bakers-inn-bread','Bakers Inn bread','Bakery & dairy','OK','loaf',1.00,'2026-12-03T16:41:00Z'],
  ['ok-lobels-bread','Lobels bread','Bakery & dairy','OK','loaf',1.00,'2026-12-03T16:41:00Z'],
  ['ok-milk-1l','Fresh milk','Bakery & dairy','OK','1L',1.50,'2026-12-03T16:41:00Z'],
  ['ok-margarine-500g','Margarine','Bakery & dairy','OK','500g',1.50,'2026-12-03T16:41:00Z'],
  ['ok-rice-2kg','Long grain white rice','Food cupboard','OK','2kg',3.15,'2026-12-03T16:41:00Z'],
  ['ok-dried-beans-500g','Dried beans','Food cupboard','OK','500g',2.00,'2026-12-03T16:41:00Z'],
  ['ok-peanut-butter-375ml','Peanut butter','Food cupboard','OK','375ml',2.70,'2026-12-03T16:41:00Z'],
  ['ok-tea-100','Tea, 100 bags','Drinks','OK','100s',2.10,'2026-12-03T16:41:00Z'],
  ['ok-kapenta-500g','Kapenta','Meat & fish','OK','500g',7.50,'2026-12-03T16:41:00Z'],
  ['ok-geisha-soap-225g','Geisha bath soap','Personal care','OK','225g',1.25,'2026-12-03T16:41:00Z'],
  ['ok-petroleum-jelly-300ml','Petroleum jelly','Personal care','OK','300ml',2.90,'2026-12-03T16:41:00Z'],
  ['ok-sanitary-pads','Sanitary pads','Personal care','OK','pack of 8-10',1.45,'2026-12-03T16:41:00Z'],
  ['ok-jik-750ml','Jik bleach','Household','OK','750ml',1.25,'2026-12-03T16:41:00Z'],
  ['ok-all-purpose-cleaner','All purpose cleaner','Household','OK','750ml',2.35,'2026-12-03T16:41:00Z'],
  ['ok-candles-6','Candles','Household','OK','6 pack',2.25,'2026-12-03T16:41:00Z'],
  ['ok-matches-10','Matches','Household','OK','pack of 10',0.40,'2026-12-03T16:41:00Z'],
  ['ok-diapers-50','Disposable nappies','Baby','OK','50 units',8.50,'2026-12-03T16:41:00Z'],
  ['tm-roil-oil-2l','Roil cooking oil','Food cupboard','TM Pick n Pay','2L',3.60,'2026-11-11T09:00:00Z'],
  ['tm-sugar-2kg','White sugar','Food cupboard','TM Pick n Pay','2kg',2.95,'2026-08-04T09:00:00Z'],
  ['tm-mealie-meal-10kg','Mealie meal','Food cupboard','TM Pick n Pay','10kg',5.65,'2026-08-04T09:00:00Z'],
].map(([sku,name,category,store,unit,price_usd,price_updated_at]) => ({sku,name,category,store,unit,price_usd,price_updated_at}));

export const SEED_HAMPERS = [
  { slug: 'staples', name: 'Staples hamper', description: 'Mealie meal, oil, sugar, rice, flour, tea, beans, soap, Jik and candles. Fills the cupboard for a month for a small household.',
    items: [['spar-redseal-roller-meal-10kg',1],['spar-raha-oil-2l',1],['spar-goldstar-sugar-2kg',1],['spar-mahatma-rice-2kg',1],['spar-gloria-sr-flour-2kg',1],['spar-tanganda-tea-100',1],['spar-redseal-sugar-beans-500g',2],['spar-redseal-salt-1kg',1],['ok-geisha-soap-225g',2],['ok-jik-750ml',1],['ok-candles-6',1],['spar-mazoe-orange-2l',1]] },
  { slug: 'family', name: 'Family hamper', description: 'Double staples plus tins, pasta, soup, jam, peanut butter, milk powder and household basics for a family of 4-6.',
    items: [['spar-redseal-roller-meal-10kg',2],['spar-raha-oil-2l',2],['spar-goldstar-sugar-2kg',2],['spar-mahatma-rice-2kg',2],['spar-gloria-sr-flour-2kg',1],['spar-tanganda-tea-100',1],['spar-cashel-baked-beans-410g',4],['spar-ekono-spaghetti-400g',4],['spar-royco-usavi-75g',4],['spar-sunpure-jam-500g',1],['ok-peanut-butter-375ml',1],['spar-everyday-milk-400g',1],['ok-geisha-soap-225g',4],['ok-jik-750ml',1],['ok-candles-6',1],['ok-matches-10',1]] },
  { slug: 'meat', name: 'Meat pack', description: 'Boerewors, polony, chicken wors and kapenta, kept cold and delivered the same day.',
    items: [['spar-colcom-boerewors-1kg',2],['spar-colcom-polony-1kg',2],['spar-irvines-chicken-wors-500g',4],['ok-kapenta-500g',1]] },
];

// DEMO ONLY: sample restaurants with made-up menu prices so the restaurant flow can be tested.
// They are not real partners. Real restaurants are added by ops (name + menu CSV) once signed up.
export const SEED_RESTAURANTS = [
  { slug: 'sample-grill', name: 'Sample Grill (demo)', suburb: 'Suburbs', commission_pct: 8,
    menu: [['sg-quarter-chicken','Quarter chicken & chips','Mains',4.50],['sg-burger','Beef burger & chips','Mains',6.50],['sg-sadza-stew','Sadza & beef stew','Mains',5.00],['sg-coke','Coke 500ml','Drinks',1.00]] },
  { slug: 'sample-bakery', name: 'Sample Bakery (demo)', suburb: 'Hillside', commission_pct: 8,
    menu: [['sb-birthday-cake','Birthday cake (1kg, message iced on)','Cakes',22.00],['sb-scones-6','Scones, 6','Baked',3.00],['sb-pies-4','Beef pies, 4','Baked',6.00]] },
];
