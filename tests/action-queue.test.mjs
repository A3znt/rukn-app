import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActionQueue } from '../web/src/action-queue.mjs';

const now = Date.parse('2026-12-04T12:00:00Z');
const fresh = '2026-12-04T10:00:00Z';
const old = '2026-12-01T12:00:00Z';
const order = (id, status, extra = {}) => ({ id, status, updatedAt: fresh, shipmentReference: '', ...extra });
const summarize = (orders) => buildActionQueue(orders, now).map(({ order, kind }) => [order.id, kind]);

test('action queue separates failed shipping, saved corrections, delays and stale open shipments', () => {
  const entries = Object.freeze([
    order('slow', 'processing', { updatedAt: old, shipmentReference: 'fixture-1' }),
    order('postponed', 'postponed', { updatedAt: old }),
    order('ready', 'attention', { readyToRetry: true }),
    order('review-newer', 'attention'),
    order('failed', 'delivery_failed'),
    order('review-older', 'attention', { updatedAt: old }),
  ].map(Object.freeze));
  assert.deepEqual(summarize(entries), [
    ['review-older', 'review'], ['review-newer', 'review'], ['failed', 'failed'],
    ['ready', 'ready'], ['postponed', 'postponed'], ['slow', 'stale'],
  ]);
});

test('only open, tracked shipments with a valid timestamp are stale, inclusively at 48 hours', () => {
  const cutoff = '2026-12-02T12:00:00Z';
  const tracked = { updatedAt: cutoff, shipmentReference: 'fixture' };
  assert.deepEqual(summarize([
    order('exact', 'on_way', tracked),
    order('recent', 'confirmed', { ...tracked, updatedAt: '2026-12-02T12:00:01Z' }),
    order('invalid', 'on_way', { ...tracked, updatedAt: 'invalid' }),
    order('untracked', 'confirmed', { updatedAt: cutoff }),
    order('creating', 'creating', tracked),
    ...['delivered', 'returned', 'cancelled'].map(status => order(status, status, tracked)),
    order('deleted', 'attention', { deletedAt: fresh }),
    order('carrier-deleted', 'postponed', { ...tracked, carrierDeletedAt: fresh }),
  ]), [['cancelled', 'replacementReview'], ['returned', 'replacementReview'], ['exact', 'stale']]);
});

test('a saved correction with a shipment reference still requires review, not a resend', () => {
  assert.deepEqual(summarize([order('tracked', 'attention', { readyToRetry: true, shipmentReference: 'fixture' })]), [['tracked', 'review']]);
});

test('follow-up includes cancelled, returned and return-in-transit orders but drops completed reviews', () => {
  assert.deepEqual(summarize([
    order('a', 'cancelled'),
    order('b', 'returned'),
    order('c', 'processing', { darbStatus: 'returning' }),
    order('d', 'returned'),
    order('e', 'confirmed', { replacementOfId: 'd' }),
  ]), [['a', 'replacementReview'], ['b', 'replacementReview'], ['c', 'returning']]);
});

test('released is distinct from a confirmed return and calls due today come first',()=>{
  assert.deepEqual(summarize([order('v','returned',{darbStatus:'released'}),order('p','postponed',{followUp:{at:'2026-12-04T13:00'}}),order('a','attention')]),
    [['p','postponed'],['a','review'],['v','released']]);
});
