/*
 * Slip (Nitish, 01-12-2026): on each unloaded truck a "Download slip" that gives one line,
 * e.g. "JUPITER BY KHANA FEED FROM BCL 440.05 @85" = customer FROM supplier, unloaded weight @ freight rate per qtl.
 * Dispatch Register: "Slip" column (laptop) and the ⋯ menu / truck page (phone). Money roles only.
 */
'use strict';
process.env.TZ = 'Asia/Kolkata';
const { makeServer } = require('./fake-gas');
const { runScenario } = require('./scenario');
const B = require('./browser');
const { idle } = B;

let fails = 0;
const ok = (cond, label) => { console.log((cond ? '  ok    ' : '  FAIL  ') + label); if (!cond) fails++; };
const openApp = (s, token) => B.openApp(s, token, null, msg => { console.log('  page error: ' + msg); fails++; });
const lastId = (s, truck) => s.store.sheet('APP_TRUCKS').dump().slice(1).filter(r => r[4] === truck).map(r => r[0]).pop();

(async () => {
  const s = makeServer();
  const { tokens } = runScenario(s);
  const { acc, dis } = tokens;
  const own = s.run('api_login', 'nidhish23', 'secret1').token;
  const A = () => s.run('deriveAll_');
  const today = s.run('today_');
  s.run('api_saveSO', own, { buyer: 'Jupiter by Khana Feed', date: '2026-11-28', qty: 2000, rate: 3180, gst: 0.05, gstMode: 'incl', freightMode: 'ours', creditDays: 7, commodity: 'DDGS' });
  const SO = Object.values(A().so).find(o => o.buyer === 'JUPITER BY KHANA FEED').id;
  s.run('api_saveTruck', own, { truck: 'PB10AB4405', po: 'PO-01-BCL', so: SO, placedOn: '2026-11-29', date: '2026-11-29', loadWt: '441', transporter: 'Kang Transport', frate: '85', _force: true });
  const t1 = lastId(s, 'PB10AB4405');
  const notYet = t1;
  s.run('api_saveTruck', own, { truck: 'PB10AB0002', po: 'PO-01-BCL', so: SO, placedOn: '2026-11-29', date: '2026-11-29', loadWt: '300', transporter: 'Kang Transport', frate: '87.5', _force: true });
  const t2 = lastId(s, 'PB10AB0002');
  s.run('api_saveTruck', own, { id: t2, unloadDate: today, unloadWt: '299.4', _force: true });

  console.log('Screen (Accounts)');
  const K = openApp(s, acc);
  ok(await idle(K), 'screen loads');
  K.win.go('dispatch');
  const rowOf = id => K.$$('#view .tbl .tr').find(r => r.textContent.indexOf(id) >= 0);
  ok(/Slip/.test(K.$('#view .tbl .tr.th').textContent) && !rowOf(notYet).querySelector('[data-act="slip"]'), 'Dispatch Register: "Slip" column; no slip before unloading (' + notYet + ')');
  s.run('api_saveTruck', own, { id: t1, unloadDate: today, unloadWt: '440.05', _force: true });
  K.win.close();
  const W = openApp(s, acc);
  ok(await idle(W), 'screen loads again');
  W.win.go('dispatch');
  const r1 = W.$$('#view .tbl .tr').find(r => r.textContent.indexOf(t1) >= 0);
  ok(!!r1 && !!r1.querySelector('[data-act="slip"]'), t1 + ' unloaded: "⤓ Slip" button at the end of its row');
  ok(W.win.slipText(W.win.getT(t1)) === 'JUPITER BY KHANA FEED FROM BCL 440.05 @85', 'slip text: "JUPITER BY KHANA FEED FROM BCL 440.05 @85"');
  ok(W.win.slipText(W.win.getT(t2)) === 'JUPITER BY KHANA FEED FROM BCL 299.40 @87.50', 'paise in the freight rate kept: "… 299.40 @87.50"');
  r1.querySelector('[data-act="slip"]').click();
  const mf = W.$('#mform').textContent;
  ok(!W.$('#modal').hidden && /Slip · PB10AB4405/.test(mf) && /JUPITER BY KHANA FEED FROM BCL 440\.05 @85/.test(mf) && /Copy the text/.test(mf), 'popup "Slip · PB10AB4405" with the line and "Copy the text" (the picture needs a real browser)');
  W.win.closeForm();
  W.win.runAct('menu', t1);
  ok(!!W.$('#mform [data-act="slip"]'), 'the ⋯ menu has "Download slip" (phone)');
  W.win.closeForm();
  W.win.go('truck', t1);
  ok(!!W.$('#view .alist [data-act="slip"]'), 'truck page: "Download slip" under Actions');
  W.win.close();

  console.log('Screen (Dispatch): no freight rate, no slip');
  const V = openApp(s, dis);
  ok(await idle(V), 'screen loads');
  V.win.go('dispatch');
  ok(!V.$('#view [data-act="slip"]') && !/>Slip</.test(V.$('#view').innerHTML), 'Dispatch: no Slip column or button');
  V.win.runAct('menu', t1);
  ok(!V.$('#mform [data-act="slip"]'), 'Dispatch: no "Download slip" in the menu');
  V.win.close();

  console.log(fails ? '\n' + fails + ' FAILED' : '\nAll slip tests passed.');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.log('CRASH ' + (e && e.stack || e)); process.exit(1); });
