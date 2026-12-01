/*
 * Shree Ram orders (Nitish, 30-11-2026): a PO whose supplier, or an SO whose customer, is Shree Ram Solvex (setting
 * openOrderParties) needs no rate and no quantity on the order, has no quantity limit (never complete, no ±1% check, no
 * split popup), and the purchase and sale rate are typed on each truck (buyRate, GST extra; saleRate, as the SO says).
 * The order shows the average purchase / sale rate and the total quantities. A truck without a rate shows "Rate pending".
 */
'use strict';
process.env.TZ = 'Asia/Kolkata';
const { makeServer } = require('./fake-gas');
const { runScenario } = require('./scenario');
const B = require('./browser');
const { idle, fill, submit } = B;

let fails = 0;
const ok = (cond, label) => { console.log((cond ? '  ok    ' : '  FAIL  ') + label); if (!cond) fails++; };
const err = fn => { try { fn(); return ''; } catch (e) { return e.message; } };
const openApp = (s, token) => B.openApp(s, token, null, msg => { console.log('  page error: ' + msg); fails++; });
const lastId = (s, truck) => s.store.sheet('APP_TRUCKS').dump().slice(1).filter(r => r[4] === truck).map(r => r[0]).pop();
const row = (s, id) => { const d = s.store.sheet('APP_TRUCKS').dump(); const r = d.slice(1).find(x => x[0] === id); const o = {}; d[0].forEach((h, i) => { o[h] = r[i]; }); return o; };

(async () => {
  const s = makeServer();
  const { tokens } = runScenario(s);
  const { acc, dis } = tokens;
  const own = s.run('api_login', 'nidhish23', 'secret1').token;
  const A = () => s.run('deriveAll_');
  const T = id => A().trucks.find(t => t.id === id);
  const today = s.run('today_');

  console.log('Orders without rate and quantity');
  s.run('api_savePO', own, { plant: 'Shree Ram Solvex', date: '2026-11-28', qty: '', rate: '', gst: 0.05, poType: 'trade', commodity: 'DDGS' });
  s.run('api_saveSO', own, { buyer: 'SHREE RAM SOLVEX', date: '2026-11-28', qty: '', rate: '', gst: 0.05, gstMode: 'incl', freightMode: 'ours', creditDays: 7, commodity: 'DDGS' });
  const SRP = Object.values(A().po).find(o => o.plant === 'SHREE RAM SOLVEX').id, SRS = Object.values(A().so).find(o => o.buyer === 'SHREE RAM SOLVEX' && o.rate === '').id;
  ok(!!SRP && !!SRS, 'PO ' + SRP + ' (supplier Shree Ram Solvex) and SO ' + SRS + ' (customer Shree Ram Solvex) saved with no rate and no quantity');

  console.log('Rate typed on each truck');
  s.run('api_saveTruck', acc, { truck: 'PB11SR0001', po: SRP, so: SRS, placedOn: '2026-11-28', date: '2026-11-28', loadWt: '360', frate: '60', buyRate: '2610', saleRate: '2745' });
  const t1 = lastId(s, 'PB11SR0001');
  ok(T(t1).purTot === 986580 && T(t1).saleTot === 988200 && row(s, t1)['Purchase Rate (this vehicle)'] === 2610, t1 + ': 360.00 qtl × ₹2,610 + 5% = ₹9,86,580 purchase; 360 × ₹2,745 (GST incl.) = ₹9,88,200 sale');
  s.run('api_saveTruck', acc, { truck: 'PB11SR0002', po: SRP, so: SRS, placedOn: '2026-11-28', date: '2026-11-28', loadWt: '340', frate: '60', buyRate: '2650', saleRate: '2790' });
  const t2 = lastId(s, 'PB11SR0002');
  s.run('api_saveTruck', dis, { truck: 'PB11SR0003', po: SRP, so: SRS, placedOn: '2026-11-29', date: '2026-11-29', loadWt: '350', frate: '60', buyRate: '9999', saleRate: '9999' });
  const t3 = lastId(s, 'PB11SR0003');
  ok(row(s, t3)['Purchase Rate (this vehicle)'] === '' && row(s, t3)['Invoice Rate (this vehicle)'] === '' && T(t3).purTot === 0, t3 + ' entered by Dispatch: the rates are not taken from Dispatch (no money); rate pending');

  console.log('No quantity limit');
  s.run('api_savePO', own, { id: SRP, qty: 100 });
  ok(err(() => s.run('api_saveTruck', acc, { truck: 'PB11SR0004', po: SRP, so: SRS, placedOn: '2026-11-30', date: '2026-11-30', loadWt: '355', frate: '60' })) === '', 'even with 100 qtl typed on ' + SRP + ', Accounts adds a 4th truck (1,405 qtl in all): no limit');
  s.run('api_savePO', own, { id: SRP, qty: '' });
  s.run('api_savePO', own, { plant: 'BCL', date: '2026-11-28', qty: 100, rate: 2400, gst: 0.05, poType: 'trade', commodity: 'DDGS' });
  const BCL = Object.values(A().po).find(o => o.plant === 'BCL' && Number(o.rate) === 2400).id;
  ok(/Ask the Owner/.test(err(() => s.run('api_saveTruck', acc, { truck: 'PB11BC0001', po: BCL, placedOn: '2026-11-30', date: '2026-11-30', loadWt: '355', frate: '60' }))), 'a normal PO of 100 qtl still refuses 355 qtl ("Ask the Owner")');

  console.log('Purchase rate on the truck only for Shree Ram POs');
  const t0 = lastId(s, 'PB29X0297');
  ok(/only for SHREE RAM SOLVEX POs/.test(err(() => s.run('api_saveTruck', own, { id: t0, buyRate: '2000', _force: true }))), 'typing a purchase rate on a BCL truck is refused');
  const t4 = lastId(s, 'PB11SR0004');
  s.run('api_saveTruck', own, { id: t4, buyRate: '2600', _force: true });
  s.run('api_saveTruck', own, { id: t4, po: BCL, _force: true });
  ok(row(s, t4)['Purchase Rate (this vehicle)'] === '' && T(t4).purRate === 2400, 'a truck moved from ' + SRP + ' to ' + BCL + ' drops its own purchase rate and takes the PO rate (₹2,400)');
  s.run('api_saveTruck', own, { id: t4, po: SRP, _force: true });

  console.log('Rate pending can be filled after the truck is closed');
  s.run('api_saveTruck', acc, { id: t3, unloadDate: today, unloadWt: '349.5' });
  s.run('api_saveTruck', acc, { id: t3, freightPaid: true, freightPaidDate: today });
  ok(T(t3).st === 6, t3 + ' is closed (unloaded + freight paid) with no rates yet');
  ok(err(() => s.run('api_saveTruck', acc, { id: t3, buyRate: '2620', saleRate: '2760' })) === '' && T(t3).purTot === 962850 && T(t3).saleTot === 964620, 'Accounts types the missing rates on the closed truck: ₹9,62,850 purchase (350 × 2,620 + 5%), ₹9,64,620 sale (349.50 × 2,760)');
  ok(/is closed/.test(err(() => s.run('api_saveTruck', acc, { id: t3, buyRate: '2700' }))), 'once typed, changing it on a closed truck needs the Owner (as before)');

  console.log('Reports: average rate, no balance');
  const L = s.run('api_reports', own, 'po', ''), r = L.rows.find(x => x.id === SRP);
  // trucks with a rate: t1 360 @ 2610, t2 340 @ 2650, t3 350 @ 2620 (t4 355 none) → (360×2610 + 340×2650 + 350×2620) / 1050
  ok(r.open === true && r.rate === 2626.29 && r.qty === '' && r.bal === '' && r.L === 1405, SRP + ': open, average purchase rate ₹2,626.29 (trucks with a rate, weighted by qty), loaded 1,405.00, no quantity / balance');
  const RS = s.run('api_orderReport', own, 'so', SRS);
  ok(RS.order.open && RS.order.rate === 2764.57 && RS.groups[0].rate === 2626.29, SRS + ' report: average sale rate ₹2,764.57; trucks came from ' + SRP + ' at an average ₹2,626.29');
  ok(['pdf', 'xlsx'].every(f => !!s.run('api_reportFile', own, 'po', SRP, '', f).b64) && /no limit/.test(Buffer.from(s.run('api_reportFile', own, 'po', '', '', 'pdf').b64, 'base64').toString('utf8')), 'PDF and Excel made; the list PDF says "no limit"');

  console.log('Shree Ram sale order without a rate: sale rate = purchase rate + GST + freight (01-12-2026)');
  s.run('api_saveTruck', own, { truck: 'PB11SR0005', po: BCL, so: SRS, placedOn: '2026-11-30', date: '2026-11-30', loadWt: '350', frate: '85', _force: true });
  const t5 = lastId(s, 'PB11SR0005');
  ok(T(t5).rateCost === true && T(t5).rateUsed === 2605 && T(t5).saleTot === 911750 && T(t5).purTot === 882000, t5 + ' (' + BCL + ' ₹2,400 → ' + SRS + ', GST incl.): sale rate 2,400 + 5% + freight 85 = ₹2,605; sale 350 × 2,605 = ₹9,11,750 (purchase ₹8,82,000 + freight ₹29,750)');
  s.run('api_saveTruck', own, { id: t5, unloadDate: today, unloadWt: '349.2', _force: true });
  ok(T(t5).saleTot === 909666 && T(t5).shortDed === 260.5, 'unloaded 349.20: sale 349.20 × 2,605 = ₹9,09,666; shortage (0.80 − 0.70) × 2,605 = ₹260.50');
  s.run('api_saveTruck', own, { id: t5, frate: '90', _force: true });
  ok(T(t5).rateUsed === 2610, 'freight rate changed to 90: the sale rate follows (₹2,610)');
  s.run('api_saveTruck', own, { id: t5, saleRate: '2700', _force: true });
  ok(T(t5).rateCost === false && T(t5).rateUsed === 2700 && T(t5).saleTot === 942840, 'a sale rate typed on the truck wins: 349.20 × 2,700 = ₹9,42,840');
  s.run('api_saveTruck', own, { id: t5, saleRate: '', _force: true });
  ok(T(t5).rateCost === true && T(t5).rateUsed === 2610, 'cleared again: back to purchase + GST + freight (₹2,610)');
  ok(T(t0).rateCost === false && T(t4).rateCost === false && !(T(t4).rateUsed > 0), 'a normal sale order keeps its own rate; a Shree Ram truck whose purchase rate is still pending stays "Rate pending"');
  s.run('api_saveSO', own, { buyer: 'SHREE RAM SOLVEX', date: '2026-11-30', qty: '', rate: '', gst: 0.05, gstMode: 'excl', freightMode: 'buyer', creditDays: 7, commodity: 'DDGS' });
  const SRX = Object.values(A().so).filter(o => o.buyer === 'SHREE RAM SOLVEX' && o.gstMode === 'excl' && o.freightMode === 'buyer').pop().id;
  s.run('api_saveTruck', own, { truck: 'PB11SR0006', po: BCL, so: SRX, placedOn: '2026-11-30', date: '2026-11-30', loadWt: '300', frate: '85', _force: true });
  const t6 = lastId(s, 'PB11SR0006');
  ok(T(t6).rateUsed === 2400 && T(t6).saleTot === 756000 && T(t6).saleTot === T(t6).purTot, SRX + ' (GST extra, customer pays freight): sale rate ₹2,400 + GST, no freight added; sale ₹7,56,000 = purchase');

  console.log('Screen (Accounts)');
  const W = openApp(s, acc);
  ok(await idle(W), 'screen loads');
  W.win.go('pos');
  const prow = W.$$('#view .tr').find(x => x.textContent.indexOf(SRP) >= 0);
  const ptxt = prow ? prow.textContent.replace(/\s+/g, ' ') : '';
  ok(/No limit/.test(ptxt) && /₹2,626/.test(ptxt) && /Rate pending: 1 truck/.test(ptxt), 'Purchase Orders: ' + SRP + ' shows No limit, average ₹2,626 per truck and "Rate pending: 1 truck"');
  W.win.go('po', SRP);
  const v = W.$('#view').textContent.replace(/\s+/g, ' ');
  ok(/Avg purchase rate ?₹2,626\.29/.test(v) && /Avg sale rate ?₹2,764\.57/.test(v) && /Purchased \(loaded\) ?1,405\.00 qtl/.test(v) && /No limit/.test(v), SRP + ' page: avg purchase rate ₹2,626.29, avg sale rate ₹2,764.57, purchased 1,405.00 qtl, no limit');
  ok(!/Short-close/.test(v) && !/Complete/.test(v), 'never "Complete", no Short-close button');
  W.win.go('truck', t4);
  ok(/Rate pending: type the purchase rate/.test(W.$('#view').textContent) && /Rate pending: type the sale rate/.test(W.$('#view').textContent), t4 + ' (no rates): "Rate pending" for purchase and sale');
  W.win.runAct('editTruck', t4);
  ok(!!W.$('#f_buyRate') && /Sale rate for this vehicle/.test(W.$('#mform').textContent), 'Edit truck: "Purchase rate for this vehicle" and "Sale rate for this vehicle"');
  fill(W, { buyRate: '2640', saleRate: '2770' }); submit(W);
  ok(await idle(W), 'saved');
  ok(T(t4).purTot === 984060 && T(t4).saleTot === 983350, t4 + ': 355 × 2,640 + 5% = ₹9,84,060; 355 × 2,770 = ₹9,83,350');
  W.win.runAct('newTruck');
  ok(!!W.$('#f_buyRate') && !!W.$('#f_saleRate'), 'New truck form has the two rate fields');
  fill(W, { truck: 'PB11BC0009', po: BCL, buyRate: '2000' });
  ok(/only for SHREE RAM SOLVEX POs/.test(W.win.FORM.check(W.win.formVals()) || ''), 'New truck on a BCL PO with a purchase rate: "only for SHREE RAM SOLVEX POs"');
  W.win.closeForm();
  W.win.go('truck', t5);
  const tv = W.$('#view').textContent.replace(/\s+/g, ' ');
  ok(/₹2,610(\.00)?\/qtl/.test(tv) && /= cost: purchase ₹2,400(\.00)? \+ GST 5% = ₹2,520(\.00)? \+ freight ₹90(\.00)? = ₹2,610/.test(tv), t5 + ' page: invoice rate ₹2,610/qtl "= cost: purchase ₹2,400 + GST 5% = ₹2,520 + freight ₹90 = ₹2,610"');
  W.win.runAct('editTruck', t5);
  ok(/Blank = purchase rate \+ GST \+ freight \(₹2,610/.test(W.$('#mform').textContent), 'Edit truck: "Blank = purchase rate + GST + freight (₹2,610 now)"');
  W.win.closeForm();
  W.win.go('sos'); W.win.runAct('newSO');
  fill(W, { buyer: 'Godrej Agrovet Khana', qty: '', rate: '' });
  ok(/Fill in Quantity and Sale rate/.test(W.win.FORM.check(W.win.formVals()) || ''), 'New SO for Godrej without rate / quantity: "Fill in Quantity and Sale rate"');
  fill(W, { buyer: 'Shree Ram Solvex' });
  ok(!W.win.FORM.check(W.win.formVals()), 'New SO for Shree Ram Solvex without rate / quantity: allowed');
  W.win.closeForm();
  ok(W.win.splitFor('so', SRS, 300, '') === null, 'no "older order first" split offer for Shree Ram orders');
  W.win.close();

  console.log('Screen (Dispatch): no rates, no amounts');
  const V = openApp(s, dis);
  ok(await idle(V), 'screen loads');
  V.win.runAct('newTruck');
  ok(!V.$('#f_buyRate') && !V.$('#f_saleRate'), 'New truck form for Dispatch has no rate fields');
  V.win.closeForm();
  ok(V.win.D.trucks.every(t => t.buyRate === undefined), 'Dispatch never receives the truck purchase rate');
  V.win.close();

  console.log(fails ? '\n' + fails + ' FAILED' : '\nAll Shree Ram order tests passed.');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH ' + (e && e.stack || e)); process.exit(1); });
