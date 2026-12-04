import puppeteer from 'puppeteer-core';
const BASE = process.env.BASE || 'http://127.0.0.1:8080/';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
page.on('dialog', d => { log('dialog:', d.message().replace(/\n/g, ' ')); d.accept(); });
const log = (...a) => console.log(...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (n, full = false) => { await sleep(250); await page.screenshot({ path: `shots/${n}.png`, fullPage: full }); log('shot', n); };
const go = async h => { await page.evaluate(h => (location.hash = h), h); await sleep(300); };
const click = async sel => { await page.waitForSelector(sel, { timeout: 4000 }); await page.$eval(sel, el => el.scrollIntoView({ block: 'center' })); await page.click(sel); await sleep(250); };
const text = async sel => page.$eval(sel, el => el.innerText);
const toastText = async () => text('#toast');
const assert = (c, m) => { if (!c) { log('ASSERT FAIL:', m); process.exitCode = 1; } else log('ok:', m); };

await page.goto(BASE, { waitUntil: 'networkidle0' });
await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle0' }); await sleep(400);
await shot('01-shop');
// pricing rule: feature cards show lock, no price before tap
const featText = await text('.cards3');
assert(!/\$\d/.test(featText) && /Tap to see price/.test(featText), 'feature cards show no price, only lock');
await click('[data-key="feat-monthly"]');
assert(/6% shopper fee/.test(await text('.cards3')), 'monthly price appears after tap');
// stale TM items not addable
const staleRow = await page.$$eval('.row.is-stale', rs => rs.map(r => r.innerText.split('\n')[0]));
assert(staleRow.length >= 2 && staleRow.some(t => /Mealie meal|White sugar/.test(t)), 'stale TM items flagged: ' + staleRow.join(' | '));
assert((await page.$$('.row.is-stale [data-a="add"]')).length === 0, 'stale items have no Add button');
// add two catalogue items
const addFor = async name => { const id = await page.$$eval('.row', (rs, n) => { const r = rs.find(x => x.innerText.includes(n)); return r?.querySelector('[data-a="add"]')?.dataset.id; }, name); await click(`[data-a="add"][data-id="${id}"]`); return id; };
const oilId = await addFor('Raha cooking oil');
await click(`[data-a="inc"][data-id="${oilId}"]`);
await addFor('Red Seal roller meal');
// search
await page.type('#q', 'soap'); await sleep(300);
assert((await page.$$('.list .row')).length >= 1 && /Geisha/.test(await text('.list')), 'search filters list');
await page.$eval('#q', el => { el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(200);
// hampers
await go('#/hampers'); await shot('02-hampers-locked');
assert(!/\$\d/.test(await text('#view')), 'hamper cards show no price before tap');
const hid = await page.$eval('.lock', b => b.dataset.key);
await click(`[data-key="${hid}"]`);
const hp = await text('.card .pricebox');
assert(/\$38\.80/.test(hp) && /34\.64/.test(hp), 'staples hamper = cost 34.64 + 12% = 38.80 (' + hp.replace(/\n/g, ' ') + ')');
await click('.card [data-a="add"][data-k="hamper"]');
await shot('03-hamper-revealed');
// own list
await go('#/own');
await page.type('#ownList', '2x Lifebuoy soap, Vaseline 250ml, small birthday cake'); await page.type('#ownBudget', '15');
await click('[data-a="ownSave"]'); await sleep(300);
// basket
log('after own list ->', await page.evaluate(() => location.hash));
await page.waitForSelector('#recip');
await page.type('[name=recipient_name]', 'Mama Ndlovu');
await page.type('[name=recipient_phone]', '+263 77 123 4567');
await page.select('[name=suburb]', 'Hillside'); await sleep(300);
await page.type('[name=delivery_notes]', '14 Cecil Ave, green gate, near Hillside shops');
await page.select('[name=substitution]', 'ask_me');
const bd = await text('.breakdown');
log('breakdown:', bd.replace(/\n/g, ' | '));
// expected: goods = 3.49*2 + 5.65 + 38.80 + 15 = 66.43; buffer 3.32; fee 8% 5.31; delivery 4.50; total 79.56
assert(/66\.43/.test(bd) && /3\.32/.test(bd) && /5\.31/.test(bd) && /4\.50/.test(bd) && /79\.56/.test(bd), 'one-off breakdown 66.43 + 3.32 + 5.31 + 4.50 = 79.56');
assert(/till price/i.test(await text('.note')), 'checkout states goods charged at till price (estimate)');
await click('input[name=kind][value=monthly]'); await sleep(200);
const bdm = await text('.breakdown'); log('monthly:', bdm.replace(/\n/g,' | ')); assert(/3\.99/.test(bdm) && /78\.24/.test(bdm), 'monthly fee 6% = 3.99, total 78.24');
await click('input[name=kind][value=one_off]');
await page.select('[name=suburb]', 'Nkulumane'); await sleep(250);
assert(/6\.00/.test(await text('.breakdown')), 'rest-of-city delivery $6.00');
await page.select('[name=suburb]', 'Hillside'); await sleep(250);
await shot('04-basket', true); await page.$eval('.breakdown', e => e.scrollIntoView({block:'center'})); await shot('04b-basket-estimate');
// sign-up required
await click('a.btn.wide');
await page.type('#signup [name=full_name]', 'Test Payer');
await page.type('#signup [name=email]', 'payer@test.local');
await page.type('#signup [name=password]', 'testpass123');
await page.select('#signup [name=country]', 'UK');
await click('#signup input[type=checkbox]');
await click('#signup button'); await sleep(500);
assert((await page.evaluate(() => location.hash)).startsWith('#/basket'), 'after sign-up returns to basket');
await shot('05-checkout-signed-in', true);
await click('[data-a="checkout"]'); await sleep(800);
const ohash = await page.evaluate(() => location.hash);
assert(ohash.startsWith('#/orders/'), 'order created -> ' + ohash);
const orderId = ohash.split('/')[2];
const ot = await text('#view');
assert(/Paid/.test(ot) && /79\.56/.test(ot) && /TEST/.test(ot), 'order page: Paid, $79.56 charged (TEST)');
await shot('06-order-paid', true);
// sign out, sign in as ops
await go('#/account'); await click('[data-a="signout"]'); await go('#/account');
await page.type('#signin [name=email]', 'ops@demo.local'); await page.type('#signin [name=password]', 'demo-ops-2026');
await click('#signin button'); await sleep(600);
assert(await page.$eval('#opsLink', a => !a.hidden), 'ops tab visible for ops user');
await shot('07-ops-orders', true);
await click(`[data-a="status"][data-id="${orderId}"][data-s="shopping"]`); await sleep(400);
await page.evaluate(() => {}); 
// try out-for-delivery without receipt -> blocked
await page.$eval('.chip[data-s="shopping"]', b => b.click()); await sleep(300);
await click(`[data-a="status"][data-id="${orderId}"][data-s="out_for_delivery"]`); await sleep(300);
assert(/receipt/i.test(await toastText()), 'cannot dispatch without receipt: ' + await toastText());
const fi = await page.$(`[data-till-file="${orderId}"]`); await fi.uploadFile(new URL('./test_receipt.png', import.meta.url).pathname);
await page.type(`[data-till-amt="${orderId}"]`, '63.10');
await click(`[data-a="till"][data-id="${orderId}"]`); await sleep(700);
const tb = await text(`#o-${orderId} .tillbox`); log('till:', tb.replace(/\n/g, ' | '));
// final = 63.10 + 8% (5.05) + 4.50 = 72.65 ; refund = 79.56 - 72.65 = 6.91
assert(/72\.65/.test(tb) && /6\.91/.test(tb), 'reconcile: final 72.65, refund 6.91');
await shot('08-ops-till-recorded', true);
await click(`[data-a="status"][data-id="${orderId}"][data-s="out_for_delivery"]`); await sleep(300);
await page.$eval('.chip[data-s="out_for_delivery"]', b => b.click()); await sleep(300);
await click(`[data-a="status"][data-id="${orderId}"][data-s="delivered"]`); await sleep(300);
// prices: inline edit + confirm stale + history
await go('#/ops/prices'); await shot('09-ops-prices-stale', true);
const staleCount = (await page.$$('.prices .row')).length; log('stale rows', staleCount);
const firstId = await page.$eval('.prices [data-price]', i => i.dataset.price);
await page.$eval(`[data-price="${firstId}"]`, i => (i.value = '')); await page.type(`[data-price="${firstId}"]`, '3.75'); await page.keyboard.press('Enter'); await sleep(500);
assert(/Price saved/.test(await toastText()), 'inline price edit with Enter');
await click('.chip[data-f="all"]');
const rows2 = await page.$$eval('.prices .row', rs => rs.map(r => r.innerText));
assert(rows2.some(r => /Price checked/.test(r)), 'edited item now shows checked today');
// CSV upload: change Raha oil price, add a new item, one bad row
await go('#/ops/upload');
await page.type('#csvText', 'sku,name,category,store,unit,price_usd,restaurant\nspar-raha-oil-2l,Raha cooking oil,Food cupboard,Spar,2L,3.59,\nspar-goldstar-sugar-2kg,Gold Star white sugar,Food cupboard,Spar,2kg,2.95,\nok-lifebuoy-175g,Lifebuoy soap,Personal care,OK,175g,1.10,\nbad sku!,X,Y,Spar,,abc,\nsg-burger,Beef burger & chips,Mains,Restaurant,,6.80,sample-grill');
await click('[data-a="csvPreview"]'); await sleep(400);
const pv = await text('#view'); log('preview:', pv.split('Preview')[1]?.slice(0, 260).replace(/\n/g, ' | '));
assert(/2<\/b>|2 price changes/.test(pv) || /\b2\b price changes/.test(pv), 'preview: 2 price changes (oil, burger)');
assert(/1 new|1<\/b> new/.test(pv) || /\b1\b new/.test(pv), 'preview: 1 new item');
assert(/1 row with errors/.test(pv), 'preview: 1 bad row skipped');
await shot('10-ops-csv-preview', true);
await click('[data-a="csvApply"]'); await sleep(600);
await shot('11-ops-history', true);
const hist = await text('#view');
assert(/Raha cooking oil/.test(hist) && /3\.59/.test(hist) && /Lifebuoy/.test(hist) && /Beef burger/.test(hist), 'history shows CSV changes');
// restaurants: commission edit
await go('#/ops/restaurants');
const rid = await page.$eval('[data-comm]', i => i.dataset.comm);
await page.$eval(`[data-comm="${rid}"]`, i => (i.value = '7.5')); await click(`[data-a="saveComm"][data-id="${rid}"]`); await sleep(300);
assert(/Commission saved/.test(await toastText()), 'commission edit saved');
await shot('12-ops-restaurants', true);
// back as payer: delivered with receipt + refund; then a restaurant order
await go('#/account'); await click('[data-a="signout"]'); await go('#/account');
await page.type('#signin [name=email]', 'payer@test.local'); await page.type('#signin [name=password]', 'testpass123'); await click('#signin button'); await sleep(500);
await go('#/orders/' + orderId); await sleep(400);
const od = await text('#view');
assert(/Delivered/.test(od) && /Refund due to you/.test(od) && /6\.91/.test(od), 'payer sees delivered + refund $6.91');
assert(await page.$('img.receipt') !== null, 'payer sees receipt photo');
await shot('13-payer-delivered-receipt', true); await page.$eval('img.receipt', e => e.scrollIntoView({block:'end'})); await shot('13b-payer-refund-receipt');
// food
await go('#/food'); await shot('14-food-locked');
assert(!/\$\d/.test(await text('#view')), 'restaurant cards show no price before tap');
await click('a.card.link'); await sleep(300);
const bid = await page.$$eval('.row', rs => rs.find(r => r.innerText.includes('Beef burger'))?.querySelector('[data-a="add"]')?.dataset.id);
await click(`[data-a="add"][data-id="${bid}"]`); // basket was empty after order
await click(`[data-a="inc"][data-id="${bid}"]`);
await go('#/basket'); await page.select('[name=suburb]', 'Famona'); await sleep(300);
const fb = await text('.breakdown'); log('food breakdown:', fb.replace(/\n/g, ' | '));
// 2 x 6.80 = 13.60, buffer 0.68, delivery 2.00, total 16.28
assert(/13\.60/.test(fb) && /0\.68/.test(fb) && /2\.00/.test(fb) && /16\.28/.test(fb) && !/Shopper fee/.test(fb), 'food: 13.60 + 0.68 + 2.00 = 16.28, no shopper fee');
await shot('15-food-basket', true);
await click('[data-a="checkout"]'); await sleep(700);
assert(/Paid/.test(await text('#view')), 'food order paid (test)');
// mixing guard: add grocery to a food basket
await go('#/food'); await click('a.card.link'); await sleep(200);
const fid2 = await page.$eval('[data-a="add"]', b => b.dataset.id); await click(`[data-a="add"][data-id="${fid2}"]`);
await go('#/'); await sleep(200);
const gid = await page.$eval('.row:not(.is-stale) [data-a="add"]', b => b.dataset.id); await click(`[data-a="add"][data-id="${gid}"]`);
log('mix guard dialog accepted -> basket type', await page.evaluate(() => JSON.parse(localStorage.getItem('shb_basket_v1')).type));
// ops: commission recorded on food order
await go('#/account'); await click('[data-a="signout"]'); await go('#/account');
await page.type('#signin [name=email]', 'ops@demo.local'); await page.type('#signin [name=password]', 'demo-ops-2026'); await click('#signin button'); await sleep(500);
await go('#/ops'); await page.$eval('.chip[data-s="paid"]', b => b.click()); await sleep(300); const oc = await text('#view'); await shot('17-ops-food-order', true);
log('ops food:', (oc.match(/.*ommission.*/g)||[]).join(' / ')); log('edited restaurant', rid); assert(/ommission 7\.5%: \$1\.02/.test(oc) || /ommission 8%: \$1\.09/.test(oc), 'food order commission recorded (7.5% edited -> 1.02, or 8% -> 1.09)');
// payer cannot open ops
await go('#/account'); await click('[data-a="signout"]'); await go('#/ops');
assert(/for the Bulawayo team/.test(await text('#view')), 'signed-out user cannot see ops');
await go('#/about'); await shot('16-about', true);
log('ERRORS:', errors.length ? errors : 'none');
await browser.close();
