/*
 * The truck calculation exists twice: derive_ / carry_ in Code.js (server) and derive / CARRY in Index.html (screen).
 * CLAUDE.md rule: they must give identical numbers. This runs both on the same trucks and compares every amount.
 */
'use strict';
process.env.TZ = 'Asia/Kolkata';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');

const S = { shortageAllowancePct: 0.002, freeDays: 3, detentionPerDay: 500, defaultCreditDays: 7, firms: 'RAGHAV TRADING AND COMPANY, SHREE RAM SOLVEX', plantFirm: 'SHREE RAM SOLVEX', slipCheckFrom: '2026-11-12' };
const today = '2026-11-19';
const PO = {
  'PO-01-BCL': { id: 'PO-01-BCL', plant: 'BCL', rate: 1900, gst: 0.05, poType: 'trade' },
  'PO-02-OASIS': { id: 'PO-02-OASIS', plant: 'OASIS ETHANOL', rate: 1850, gst: 0.05, poType: 'plant', firm: 'SHREE RAM SOLVEX' },
  'PO-03-MG': { id: 'PO-03-MG', plant: 'MG PETROCHEM', rate: 1950, gst: 0.05, poType: 'trade', firm: 'RAGHAV TRADING AND COMPANY' },
  'PO-04-BCL': { id: 'PO-04-BCL', plant: 'BCL', rate: 2575, gst: 0.05, poType: 'trade' },
  // Shree Ram orders (30-11-2026): no rate on the order, the rate is typed on each truck
  'PO-05-SRS': { id: 'PO-05-SRS', plant: 'SHREE RAM SOLVEX', rate: '', qty: '', gst: 0.05, poType: 'trade' }
};
const SO = {
  'SO-0001': { id: 'SO-0001', buyer: 'GODREJ AGROVET KHANA', rate: 2100, gst: 0.05, gstMode: 'incl', freightMode: 'ours', creditDays: 7 },
  'SO-0002': { id: 'SO-0002', buyer: 'KING FOOD MALERKOTLA', rate: 2000, gst: 0.05, gstMode: 'excl', freightMode: 'buyer', creditDays: '' },
  'SO-0003': { id: 'SO-0003', buyer: 'SHREE RAM SOLVEX', rate: 2050, gst: 0.05, gstMode: 'incl', freightMode: 'ours' },
  'SO-0004': { id: 'SO-0004', buyer: 'GODREJ AGROVET KHANA', rate: 2946, gst: 0.05, gstMode: 'incl', freightMode: 'ours', creditDays: 7 },
  'SO-0005': { id: 'SO-0005', buyer: 'GODREJ AGROVET KHANA', rate: 2700, gst: 0.05, gstMode: 'excl', freightMode: 'ours', creditDays: 7 },
  'SO-0006': { id: 'SO-0006', buyer: 'SHREE RAM SOLVEX', rate: '', qty: '', gst: 0.05, gstMode: 'incl', freightMode: 'ours' },
  // Shree Ram sale orders without a rate (01-12-2026): GST extra; customer pays the freight
  'SO-0007': { id: 'SO-0007', buyer: 'SHREE RAM SOLVEX', rate: '', qty: '', gst: 0.05, gstMode: 'excl', freightMode: 'ours' },
  'SO-0008': { id: 'SO-0008', buyer: 'SHREE RAM SOLVEX', rate: '', qty: '', gst: 0.05, gstMode: 'incl', freightMode: 'buyer' }
};
const trucks = [
  { id: 'DISP-0001', date: '2026-11-10', po: 'PO-01-BCL', so: 'SO-0001', truck: 'PB29X0297', loadWt: 384.5, unloadWt: 382, unloadDate: '2026-11-16', frate: 85, advance: 10000, received: 0, deduction: '', detention: '', saleRate: '' },
  { id: 'DISP-0002', date: '2026-11-12', po: 'PO-01-BCL', so: 'SO-0002', truck: 'HR55A1234', loadWt: 350, unloadWt: 349.5, unloadDate: '2026-11-13', frate: 90, advance: 5000, received: 735000, deduction: 0, detention: '' },
  { id: 'DISP-0003', date: '2026-11-14', po: 'PO-02-OASIS', so: '', truck: 'PB 29 X 0297', loadWt: 300, unloadWt: 297, unloadDate: '2026-11-15', frate: 80, advance: 30000, freightPaid: true, detention: 1000 },
  { id: 'DISP-0004', date: '2026-11-15', po: 'PO-03-MG', so: 'SO-0003', truck: 'RJ14C5555', loadWt: 410.2, unloadWt: '', frate: 88, advance: 0, saleRate: 2080, plantPaid: true, billQty: 410.2 },
  { id: 'DISP-0005', date: '2026-11-18', po: 'PO-01-BCL', so: 'SO-0001', truck: 'PB29X0297', loadWt: 390, unloadWt: 388, unloadDate: '2026-11-19', frate: 85, advance: 0, received: 400000, deduction: 1000, slipPhoto: 'x' },
  { id: 'DISP-0006', date: '2026-11-18', po: 'PO-01-BCL', so: 'SO-0001', truck: 'UP15Z9', loadWt: '', status: 'Cancelled' },
  { id: 'DISP-0007', date: '2026-11-01', po: 'PO-01-BCL', so: 'SO-0001', truck: 'MH04XY1111', loadWt: 395, unloadWt: 395, unloadDate: '2026-11-03', frate: 85, advance: 0, received: 829500, deduction: 0, freightPaid: true },
  { id: 'DISP-0008', date: '2026-11-02', po: 'PO-01-BCL', so: 'SO-0001', truck: 'GJ01ZZ0001', loadWt: 380, unloadWt: 372, unloadDate: '2026-11-06', frate: 85, advance: 50000, detention: 1500 },
  { id: 'DISP-0009', date: '2026-11-05', po: 'PO-01-BCL', so: 'SO-0001', truck: 'GJ 01 ZZ 0001', loadWt: 381, unloadWt: 380, unloadDate: '2026-11-09', frate: 85, advance: 0 },
  { id: 'DISP-0010', date: '2026-11-19', po: 'PO-01-BCL', so: '', truck: 'KA01AA0001', loadWt: '', placedOn: '2026-11-19', status: 'Returned' },
  // one truck on two orders (24-11-2026): 141.60 on PO-01 + the rest on PO-04; 104.40 on SO-0001 + the rest on SO-0004 (shortage there)
  { id: 'DISP-0011', date: '2026-11-17', po: 'PO-01-BCL', po2: 'PO-04-BCL', poQty: 141.6, so: 'SO-0001', so2: 'SO-0004', soQty: '104.4', truck: 'PB11CJ9850', loadWt: 367.4, unloadWt: 366.4, unloadDate: '2026-11-19', frate: 85, advance: 0 },
  // only the sale split, second SO with GST extra, not unloaded yet
  { id: 'DISP-0012', date: '2026-11-18', po: 'PO-04-BCL', so: 'SO-0004', so2: 'SO-0005', soQty: 50, truck: 'PB11AA0012', loadWt: 300, frate: 85 },
  // a rate typed on the truck prices the whole truck, even when split
  { id: 'DISP-0013', date: '2026-11-18', po: 'PO-01-BCL', po2: 'PO-04-BCL', poQty: 100, so: 'SO-0001', so2: 'SO-0004', soQty: 100, saleRate: 2500, truck: 'PB11AA0013', loadWt: 350, unloadWt: 349, unloadDate: '2026-11-19', frate: 85 },
  // Shree Ram orders: purchase rate and sale rate typed on the truck; one truck with no rate yet (rate pending); a split truck with a typed purchase rate
  { id: 'DISP-0014', date: '2026-11-18', po: 'PO-05-SRS', so: 'SO-0006', buyRate: 2610, saleRate: 2745, truck: 'PB11SR0014', loadWt: 360, unloadWt: 358.9, unloadDate: '2026-11-19', frate: 60 },
  { id: 'DISP-0015', date: '2026-11-19', po: 'PO-05-SRS', so: 'SO-0006', buyRate: '', saleRate: '', truck: 'PB11SR0015', loadWt: 355.5, frate: 60 },
  { id: 'DISP-0016', date: '2026-11-18', po: 'PO-01-BCL', po2: 'PO-04-BCL', poQty: 100, buyRate: 2400, so: 'SO-0001', truck: 'PB11AA0016', loadWt: 350, frate: 85 },
  // Shree Ram sale order without a rate: sale rate = purchase + GST + freight (01-12-2026)
  { id: 'DISP-0017', date: '2026-11-18', po: 'PO-01-BCL', so: 'SO-0006', truck: 'PB11SR0017', loadWt: 360, unloadWt: 358.9, unloadDate: '2026-11-19', frate: 85 },        // GST incl.: 1,900 × 1.05 + 85 = 2,080
  { id: 'DISP-0018', date: '2026-11-18', po: 'PO-05-SRS', buyRate: 2610, so: 'SO-0007', truck: 'PB11SR0018', loadWt: 355, unloadWt: 355, unloadDate: '2026-11-19', frate: 60 }, // GST extra: (2,610 × 1.05 + 60) ÷ 1.05
  { id: 'DISP-0019', date: '2026-11-18', po: 'PO-01-BCL', so: 'SO-0008', truck: 'PB11SR0019', loadWt: 350, frate: 85 },                                                         // customer pays freight: 1,995
  { id: 'DISP-0020', date: '2026-11-18', po: 'PO-01-BCL', po2: 'PO-04-BCL', poQty: 100, so: 'SO-0006', truck: 'PB11SR0020', loadWt: 350, frate: 85 },                     // two POs: average cost
  { id: 'DISP-0021', date: '2026-11-18', po: 'PO-01-BCL', so: 'SO-0003', so2: 'SO-0006', soQty: 100, truck: 'PB11SR0021', loadWt: 300, frate: 85 },                       // second SO without a rate
  { id: 'DISP-0022', date: '2026-11-18', po: 'PO-01-BCL', so: 'SO-0006', saleRate: 2100, truck: 'PB11SR0022', loadWt: 300, frate: 85 }                                     // a rate typed on the truck wins
];

// Transporter advances (24-11-2026): DISP-0007 (freight paid) took 2,000 when it was paid; the rest is shared by the
// unpaid unloaded trucks of the same transporter, oldest unload first. One advance is reversed.
['DISP-0001', 'DISP-0005', 'DISP-0007', 'DISP-0008', 'DISP-0009'].forEach(id => { trucks.find(t => t.id === id).transporter = 'SHARMA ROADLINES'; });
trucks.find(t => t.id === 'DISP-0007').tAdv = 2000;
const ADVS = [{ id: 'ADV-0001', date: '2026-11-01', transporter: 'Sharma Roadlines', amount: 40000 }, { id: 'ADV-0002', date: '2026-11-05', transporter: 'SHARMA ROADLINES', amount: 5000 },
  { id: 'ADV-0003', date: '2026-11-06', transporter: 'SHARMA ROADLINES', amount: -5000, note: 'Reversal of ADV-0002: entered twice' }];

// server
const code = fs.readFileSync(path.join(ROOT, 'Code.js'), 'utf8');
const sv = { Utilities: {}, console };
vm.createContext(sv);
vm.runInContext(code + '\nthis.derive_ = derive_; this.carry_ = carry_; this.custAcc_ = custAcc_; this.transAdv_ = transAdv_; this.partOn_ = partOn_;', sv);
const sOut = sv.carry_(trucks.map(t => sv.derive_(Object.assign({}, t), PO[t.po], SO[t.so], S, today, PO[t.po2], SO[t.so2])));
const sAdv = sv.transAdv_(sOut, ADVS);
// Customer payments (money is kept per customer): part payment + TDS, a reversal, the group company, and an advance.
const PAYS = [
  { id: 'PAY-00001', date: '2026-11-10', buyer: 'GODREJ AGROVET KHANA', amount: 500000, deduction: '', note: '' },
  { id: 'PAY-00002', date: '2026-11-12', buyer: 'GODREJ AGROVET KHANA', amount: '', deduction: 802, note: 'TDS' },
  { id: 'PAY-00003', date: '2026-11-13', buyer: 'GODREJ AGROVET KHANA', amount: 100000, deduction: '', note: '' },
  { id: 'PAY-00004', date: '2026-11-14', buyer: 'GODREJ AGROVET KHANA', amount: -100000, deduction: '', note: 'Reversal of PAY-00003: entered twice' },
  { id: 'PAY-00005', date: '2026-11-15', buyer: 'SHREE RAM SOLVEX', amount: 300000, deduction: '', note: '' },
  { id: 'PAY-00006', date: '2026-11-16', buyer: 'KING FOOD MALERKOTLA', amount: 900000, deduction: '', note: 'Ref UTR1' }
];
const sAcc = sv.custAcc_(sOut, PAYS, S);

// screen: everything up to flagIssues (helpers, data, fast saving, derive, CARRY)
const html = fs.readFileSync(path.join(ROOT, 'Index.html'), 'utf8');
const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const calc = js.slice(0, js.indexOf('function flagIssues')) + js.slice(js.indexOf('function partOn('), js.indexOf('function amtOn('));
const cv = { document: { querySelector() { return null; } }, window: {}, console };
vm.createContext(cv);
vm.runInContext(calc + '\nD = ' + JSON.stringify({ settings: S, today }) + '; P = { money: true }; PO = ' + JSON.stringify(PO) + '; SO = ' + JSON.stringify(SO) +
  '; this.out = CARRY(' + JSON.stringify(trucks) + '.map(derive)); this.tadv = transAdv(this.out, ' + JSON.stringify(ADVS) + '); this.acc = custAcc(this.out, ' + JSON.stringify(PAYS) + ');', cv);

const keys = ['shortOver', 'shortRate', 'advUsed', 'advAvail', 'L', 'U', 'R', 'A', 'FR', 'DED', 'purEx', 'purTot', 'saleWt', 'saleEx', 'saleTot', 'soBase', 'short', 'allow', 'shortDed', 'frAmt', 'trip', 'detDays', 'detSuggest', 'det',
  'netFr', 'netPay', 'carryIn', 'carryOut', 'carryLeft', 'profit', 'st', 'credit', 'due', 'ownBuyer', 'fBuyer', 'plantPO', 'firm', 'rateUsed', 'noSlip', 'cx', 'placed', 'stage',
  'poQ1', 'poQ2', 'soQ1', 'soQ2', 'pur1Tot', 'pur2Tot', 'rate2', 'sale1Qty', 'sale2Qty', 'sale1Tot', 'sale2Tot', 'soRate2', 'purRate', 'rateCost'];
let bad = 0;
sOut.forEach((s, i) => {
  const c = cv.out[i];
  keys.forEach(k => {
    if (JSON.stringify(s[k]) !== JSON.stringify(c[k])) { bad++; console.log('  DIFF ' + s.id + ' ' + k + ': server ' + JSON.stringify(s[k]) + ' screen ' + JSON.stringify(c[k])); }
  });
});
sOut.forEach(s => console.log('  ' + s.id + '  purchase ' + s.purTot + '  sale ' + s.saleTot + '  shortDed ' + s.shortDed + '  netFreight ' + s.netFr + '  pay ' + s.netPay + '  profit ' + s.profit + '  ' + s.stage));
// Customer accounts (money per customer) must also be identical
const ak = ['name', 'own', 'trucks', 'qty', 'sales', 'received', 'deducted', 'outstanding', 'overdue', 'oldest', 'lastPaid'];
const names = Array.from(new Set(Object.keys(sAcc).concat(Object.keys(cv.acc)))).sort();
names.forEach(nm => ak.forEach(k => {
  const a = (sAcc[nm] || {})[k], b = (cv.acc[nm] || {})[k];
  if (JSON.stringify(a) !== JSON.stringify(b)) { bad++; console.log('  DIFF account ' + nm + ' ' + k + ': server ' + JSON.stringify(a) + ' screen ' + JSON.stringify(b)); }
}));
names.forEach(nm => { const a = sAcc[nm]; console.log('  ' + nm.padEnd(22) + ' sales ' + a.sales + '  received ' + a.received + '  deducted ' + a.deducted + '  outstanding ' + a.outstanding + '  overdue ' + a.overdue + (a.oldest ? ' (' + a.oldest + ' days)' : '')); });
console.log(bad ? '\n' + bad + ' DIFFERENCES between server and screen' : '\nServer and screen give identical numbers on all ' + sOut.length + ' trucks (' + keys.length + ' values each) and all ' + names.length + ' customer accounts.');
// Order totals: each order counts only its part of a split truck (partOn_ on the server, partOn on the screen)
const orderSum = (fn, k, id, w) => Math.round(sOut.filter(t => !t.cx).reduce((a, t) => a + fn(t, k, id, t[w]), 0) * 100) / 100;
[['po', Object.keys(PO)], ['so', Object.keys(SO)]].forEach(([k, ids]) => ids.forEach(id => ['L', 'U'].forEach(w => {
  const a = orderSum(sv.partOn_, k, id, w), b = orderSum(cv.partOn, k, id, w);
  if (a !== b) { bad++; console.log('  DIFF order ' + id + ' ' + w + ': server ' + a + ' screen ' + b); }
})));
console.log('  order totals (loaded): ' + ['PO-01-BCL', 'PO-04-BCL', 'SO-0001', 'SO-0004', 'SO-0005'].map(id => id + ' ' + orderSum(sv.partOn_, id.slice(0, 2).toLowerCase(), id, 'L')).join(' · '));
if (JSON.stringify(sAdv) !== JSON.stringify(JSON.parse(JSON.stringify(cv.tadv)))) { bad++; console.log('  DIFF transporter advances: server ' + JSON.stringify(sAdv) + ' screen ' + JSON.stringify(cv.tadv)); }
else console.log('  transporter advances ' + JSON.stringify(sAdv));
process.exitCode = bad ? 1 : 0;
