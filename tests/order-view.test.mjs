import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../web/src/order-view.ts', import.meta.url))],
  bundle: true, write: false, platform: 'node', format: 'esm', target: 'es2022',
});
const { codeList, taskMatches, displayStage, narrowOrders, blankScope, sortOrders, filterOrders, weeklyOrderActivity, dashboardMetrics } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64')
);

const makeOrder = (id, createdAt, unitPrice, status = 'confirmed') => ({
  id, orderNumber: '0000000000' + id, customer: 'زبون ' + id,
  createdAt, unitPrice, deliveryFee: 10, quantity: 1, paid: 0,
  status, phone: '218912345678', product: 'منتج', city: 'طرابلس',
  area: 'حي الأندلس', address: 'الشارع', shipmentReference: 'SHIP-' + id,
});

test('sort by newest, oldest and amount without mutating original orders', () => {
  const source = [
    makeOrder('01', '2026-11-18T10:00:00Z', 200),
    makeOrder('02', '2026-11-20T10:00:00Z', 30),
    makeOrder('03', '2026-11-19T10:00:00Z', 80),
  ];
  assert.deepEqual(sortOrders(source, 'newest').map((o) => o.id), ['02', '03', '01']);
  assert.deepEqual(sortOrders(source, 'oldest').map((o) => o.id), ['01', '03', '02']);
  assert.deepEqual(sortOrders(source, 'highest_total').map((o) => o.id), ['01', '03', '02']);
  assert.deepEqual(sortOrders(source, 'lowest_total').map((o) => o.id), ['02', '03', '01']);
  assert.deepEqual(source.map((o) => o.id), ['01', '02', '03']);
});

test('search matches phone, city, shipment and explicit status', () => {
  const orders = [makeOrder('01', '2026-11-20T10:00:00Z', 20, 'on_way'),
    { ...makeOrder('02', '2026-11-21T10:00:00Z', 20, 'delivered'), additionalPhones: ['218922345678'] }];
  assert.equal(filterOrders(orders, 'all', '218912345678').length, 2);
  assert.equal(filterOrders(orders, 'on_way', 'SHIP-01').length, 1);
  assert.equal(filterOrders(orders, 'delivered', 'SHIP-01').length, 0);
  assert.equal(filterOrders(orders, 'all', 'طرابلس').length, 2);
  assert.equal(filterOrders(orders, 'all', '218922345678').length, 1);
  assert.equal(filterOrders(orders, 'all', '0912345678').length, 2);
  assert.equal(filterOrders(orders, 'all', '0922345678').length, 1);
});

test('seven-day activity excludes invalid dates and outside-window orders', () => {
  const now = new Date(2026, 10, 21, 14, 30);
  const yesterday = new Date(2026, 10, 20, 9, 0).toISOString();
  const oneWeekAgo = new Date(2026, 10, 14, 9, 0).toISOString();
  const today = new Date(2026, 10, 21, 9, 0).toISOString();
  const days = weeklyOrderActivity([
    { createdAt: yesterday }, { createdAt: today },
    { createdAt: oneWeekAgo }, { createdAt: 'bad date' },
  ], now);
  assert.equal(days.length, 7);
  assert.equal(days.reduce((total, day) => total + day.count, 0), 2);
  assert.equal(days[6].count, 1);
  assert.equal(days[5].count, 1);
});

test('dashboard metrics use only included order values', () => {
  const list = [{ ...makeOrder('01', '2026-11-20T10:00:00Z', 100), items: [
    { product: 'أول', quantity: 1, unitPrice: 100 }, { product: 'ثاني', quantity: 2, unitPrice: 25 },
  ] },
    makeOrder('02', '2026-11-20T10:00:00Z', 50, 'cancelled')];
  const metrics = dashboardMetrics(list);
  assert.equal(metrics.total, 2);
  assert.equal(metrics.revenue, 160);
  assert.equal(metrics.due, 160);
});

test('pasted numbers, Arabic digits, previous references and independent terms',()=>{
  const rows=[{...makeOrder('01','2026-12-01',100),previousShipmentReference:'7654321'}];
  for(const q of ['+٢١٨ ٩١-٢٣٤ ٥٦٧٨','٠٩١ ٢٣٤٥٦٧٨','7654321','الاندلس طرابلس']) assert.equal(filterOrders(rows,'all',q).length,1,q);
});
test('open orders, city, agent, channel and Tripoli day intersect',()=>{
  const now=Date.parse('2026-12-12T22:10:00Z');
  const row={...makeOrder('01','2026-12-12T22:00:00Z',100),source:'instagram',agentId:'a'};
  const rows=[row,{...row,createdAt:'2026-12-12T21:59:59Z'},{...row,agentId:''},{...row,city:'بنغازي'},{...row,source:'facebook'},...['returned','cancelled','delivered'].map(status=>({...row,status}))];
  assert.deepEqual(narrowOrders(rows,{city:'طرابلس',active:true,days:1,agent:'a',source:'instagram'},now),[row]);
  assert.equal(narrowOrders(rows,{...blankScope,active:true}).length,dashboardMetrics(rows).active);
  assert.equal(narrowOrders(rows,{...blankScope,agent:'none'}).length,1);
  assert.equal(sortOrders(rows,'city')[0].city,'بنغازي');
});

test('Tripoli day boundary and distinct carrier stages',()=>{
 const days=weeklyOrderActivity([{createdAt:'2026-12-02T21:59:59Z'},{createdAt:'2026-12-02T22:00:00Z'},{createdAt:'2026-12-02T22:01:00Z'}],new Date('2026-12-02T22:05:00Z'));
 assert.deepEqual(days.map(d=>d.count),[0,0,0,0,0,1,2]);
 const orders=['released','returning','booked','pending'].map(darbStatus=>({...makeOrder(darbStatus,'2026-12-01',20),darbStatus}));
 assert.deepEqual(orders.map(displayStage),['released','returning','booked','confirmed']);
 assert.equal(dashboardMetrics(orders).active,narrowOrders(orders,{...blankScope,active:true}).length);
 assert.equal(filterOrders(orders,'confirmed','').length,1);
});

test('multi-code paste matches current numbers exactly and keeps each order once',()=>{
 const a={...makeOrder('01','2026-12-01',20),orderNumber:'SA001',shipmentReference:'81234567'};
 const b={...a,orderNumber:'ZN009',id:'02',shipmentReference:'81234568'};
 const codes='sa٠٠١، 81234567\n #ZN009 SA001';
 assert.deepEqual(codeList(codes),['SA001','81234567','ZN009']);
 assert.deepEqual(filterOrders([a,b],'all',codes),[a,b]);
 assert.deepEqual(filterOrders([a,b],'all','8123456 999999'),[]);
 assert.deepEqual(codeList('طرابلس شارع 5000'),[]);
});
test('inclusive Tripoli dates and actionable tasks exclude unrelated orders',()=>{
 const a={...makeOrder('01','2026-12-13T22:00:00Z',20),paymentMethod:'كاش'};
 const scope={...blankScope,from:'2026-12-14',to:'2026-12-14',payment:'كاش'};
 assert.deepEqual(narrowOrders([a,{...a,paymentMethod:'حوالة'},{...a,createdAt:'2026-12-14T22:00:00Z'},{...a,createdAt:'2026-12-13T21:59:59Z'}],scope),[a]);
 assert.equal(taskMatches({...a,status:'delivered'},'balance'),true);
 assert.equal(taskMatches({...a,status:'cancelled'},'balance'),false);
 assert.equal(taskMatches({...a,status:'delivered',paid:100},'balance'),false);
 assert.equal(taskMatches({...a,confirmationSms:'unknown'},'sms'),true);
 assert.equal(taskMatches({...a,darbStatus:'released'},'packing'),false);
 const due={...a,status:'postponed',followUp:{at:'2026-12-14T12:00'}};
 assert.equal(taskMatches(due,'due',Date.parse('2026-12-14T09:59:59Z')),false);
 assert.equal(taskMatches(due,'due',Date.parse('2026-12-14T10:00:00Z')),true);
});

test('date drill-down matches chart in Tripoli and value excludes carrier-closed or unresolved orders',()=>{
 const today=new Date('2026-12-18T12:00:00Z');
 const rows=['pending','completed','released','returning','cancelled','unknown'].map((darbStatus,i)=>({
   ...makeOrder('0'+i,'2026-12-17T23:00:00Z',100),status:'confirmed',darbStatus,
 }));
 const day=weeklyOrderActivity(rows,today)[6];
 assert.equal(day.date,'2026-12-18');
 assert.equal(narrowOrders(rows,{...blankScope,from:day.date,to:day.date}).length,day.count);
 assert.equal(dashboardMetrics(rows).revenue,220);
});
