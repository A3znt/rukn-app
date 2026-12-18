import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReplacementSuggestions } from '../web/src/replacement-orders.mjs';
import { buildActionQueue } from '../web/src/action-queue.mjs';

const order = (id, patch = {}) => ({
  id, status: 'confirmed', darbStatus: 'pending', shipmentReference: id,
  warehouseProductId: 'p1', warehouseVariantId: 'v1', quantity: 1,
  city: 'جنزور', createdAt: '2026-11-26T10:00:00Z', updatedAt: '2026-12-07T10:00:00Z', ...patch,
});
const cancelled = order('cancelled', { status: 'cancelled', darbStatus:'cancelled' });
const ready = (id, patch) => order(id, {
  status: 'attention', readyToRetry: true, darbStatus: '', shipmentReference: '', ...patch,
});
const ids = (suggestions) => suggestions.get(cancelled.id).map(({ order }) => order.id);

test('matches exact warehouse variants and quantities; waits before existing shipments', () => {
  const result = buildReplacementSuggestions([
    cancelled, order('pending'),
    ready('other-city', { city: 'الزاوية', createdAt: '2026-11-20T10:00:00Z' }),
    ready('same-city-later'), ready('same-city-oldest', { createdAt: '2026-11-25T10:00:00Z' }),
    ready('bad-variant', { warehouseVariantId: 'v2' }), ready('wrong-product', { warehouseProductId: 'p2' }),
    ready('bad-count', { quantity: 2 }), ready('unknown-product', { warehouseVariantId: '' }),
  ]);
  assert.deepEqual(ids(result), ['same-city-oldest', 'same-city-later', 'other-city', 'pending']);
  assert.deepEqual(result.get(cancelled.id).map(({ existingShipment, sameCity }) => [existingShipment, sameCity]),
    [[false, true], [false, true], [false, false], [true, true]]);
});

test('never suggests shipped, missing, disputed, deleted or unconfirmed orders', () => {
  const bad = [
    order('on-way', { status: 'on_way' }), order('processed', { status: 'processing' }),
    order('postponed', { status: 'postponed' }), order('other-darb-state', { darbStatus: 'released' }),
    order('same-reference', { shipmentReference: cancelled.shipmentReference }),
    order('no-reference', { shipmentReference: '' }), order('deleted', { deletedAt: 'yes' }),
    order('carrier-deleted', { carrierDeletedAt: 'yes' }), ready('unknown', { readyToRetry: false }),
    ready('uncertain', { shippingError: 'A shipment may exist' }), ready('has-shipment-id', { shipmentId: 'id' }),
  ];
  assert.deepEqual(ids(buildReplacementSuggestions([cancelled, ...bad])), []);
  assert.equal(buildReplacementSuggestions([{...cancelled, deletedAt: 'yes'}, order('pending')]).size, 0);
});

test('compares entire basket, aggregating repeated variants regardless of line order', () => {
  const a = { warehouseProductId: 'p1', warehouseVariantId: 'v1', quantity: 1 };
  const b = { warehouseProductId: 'p2', warehouseVariantId: 'v2', quantity: 1 };
  assert.deepEqual(ids(buildReplacementSuggestions([
    { ...cancelled, items: [a, b, a] },
    ready('exact', { items: [b, { ...a, quantity: 2 }] }),
    ready('partial', { items: [b, a] }), ready('extra', { items: [b, b, a, a] }),
  ])), ['exact']);
});

test('shows cancellation with matches only to callers that supply suggestions and does not mutate orders', () => {
  const orders = [cancelled, ready('match')];
  const snapshot = structuredClone(orders);
  const suggestions = buildReplacementSuggestions(orders);
  assert.equal(buildActionQueue(orders).some(x => x.kind === 'replacement'), false);
  assert.equal(buildActionQueue(orders, Date.now(), suggestions).find(x => x.kind === 'replacement').order.id, cancelled.id);
  assert.deepEqual(orders, snapshot);
});

test('a conflicting carrier record never suggests reusing a shipment',()=>{
  for (const darbStatus of ['released','booked','pending','returning']) {
    const rows=[{...cancelled,darbStatus},ready('candidate')];
    assert.equal(buildReplacementSuggestions(rows).size,0);
    assert.equal(buildActionQueue(rows).some(x=>x.kind.startsWith('replacement')),false);
  }
});

test('All matching parcels are searchable except disputed or already replaced orders',()=>{
 const items=Array.from({length:8},(_,i)=>ready('item'+i));
 assert.equal(ids(buildReplacementSuggestions([cancelled,...items,ready('review',{paymentReview:true})])).length,8);
 assert.equal(buildReplacementSuggestions([cancelled,...items,order('new',{replacementOfId:cancelled.id})]).size,0);
});

import {verifyRedirectPair,redirectText} from '../shared/parcel-redirect.mjs';
test('redirect request uses both carrier references and excludes same customer and wrong city',async()=>{
 const old={...cancelled,shipmentId:'old',phone:'0910000000',shipmentReference:'100001'};
 const next=order('new',{shipmentId:'new',city:'بنغازي',phone:'0920000000',shipmentReference:'200002'});
 const lookup=o=>({_id:o.shipmentId,reference:o.shipmentReference,status:o.darbStatus,to:{city:o.city}});
 const {message}=await verifyRedirectPair(old,next,[old,next],lookup);
 for(const value of ['100001','200002','جنزور','بنغازي'])assert.ok(message.includes(value));
 assert.ok(!message.includes(next.phone));
 assert.equal(redirectText(old,{...next,shipmentReference:''}),'');
 assert.equal(ids(buildReplacementSuggestions([old,{...next,additionalPhones:['+218910000000']}])).length,0);
 assert.match(redirectText(old,{...next,city:old.city}),/داخل جنزور/);
 for(const patch of [{status:'completed'},{reference:'wrong'},{to:{city:'طرابلس'}},{_id:'wrong'}]){
  await assert.rejects(verifyRedirectPair(old,next,[old,next],o=>o.id===next.id?{...lookup(o),...patch}:lookup(o)));
 }
});

import {singleCodeInquiry} from '../shared/parcel-redirect.mjs';
test('same city inquiry keeps one existing reference and omits all new recipient details',()=>{
 const source={...cancelled,shipmentReference:'144800'};
 const target=ready('next',{phone:'0911234567',customer:'تجربة'});
 const inquiry=singleCodeInquiry(source,target);
 assert.match(inquiry,/144800/);
 assert.doesNotMatch(inquiry,/0911234567|تجربة/);
 for(const patch of [{city:'بنغازي'},{previousShipmentReference:'1234'},{shipmentId:'pending'},{paymentReview:true},{quantity:2}]){
   assert.equal(singleCodeInquiry(source,{...target,...patch}),'');
 }
 assert.equal(singleCodeInquiry({...source,paid:100},target),'');
});
