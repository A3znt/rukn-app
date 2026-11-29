import test from 'node:test';
import assert from 'node:assert/strict';
import { customerHistoryRows, customerPhoneSummary, recentDuplicate } from '../cloudflare/customer-history.mjs';
import { exportCustomerHistoryCsv } from '../web/src/customer-history-export.mjs';

const now = Date.parse('2026-11-29T18:00:00Z');
const order = { id: 'a', orderNumber: 'SA001', phone: '218912345678', additionalPhones: ['0923456789'],
  customer: 'زبون', city: 'طرابلس', area: 'عين زارة', address: 'شارع 1', product: 'طاولة',
  warehouseProductId: 'p1', warehouseVariantId: 'v1', quantity: 1, status: 'confirmed',
  createdAt: '2026-11-29T17:30:00Z' };

test('one phone history includes primary and extra numbers, historic cancelled orders and reasons', () => {
  const cancelled = { ...order, id: 'b', orderNumber: 'SA000', status: 'cancelled',
    carrierReason: 'لم يرد الزبون', deletedAt: '2026-11-28T18:00:00Z', createdAt: '2026-11-28T10:00:00Z' };
  const delivered = { ...order, id: 'c', orderNumber: 'SA002', status: 'delivered', createdAt: '2026-11-27T10:00:00Z' };
  const rows = customerHistoryRows([order, cancelled, delivered]);
  assert.equal(rows.length, 6);
  assert.equal(rows[0].phone, '0912345678');
  assert.equal(rows[1].phone, '0923456789');
  assert.equal(rows[1].phoneKind, 'إضافي');
  assert.equal(rows[2].outcome, 'لم يستلم');
  assert.equal(rows[2].cancellationReason, 'لم يرد الزبون');
  assert.equal(rows[2].archived, true);
  assert.equal(rows[4].outcome, 'استلم');
  assert.equal(customerHistoryRows([{ ...cancelled, carrierReason: '' }])[0].cancellationReason, 'غير مسجل');
  assert.equal(customerHistoryRows([{ ...cancelled, manualCancellationReason: 'ألغى الزبون بعد التأكيد' }])[0].cancellationReason, 'ألغى الزبون بعد التأكيد');
  assert.deepEqual(customerPhoneSummary([order, cancelled, delivered], '+218923456789'), {
    count: 3, delivered: 1, notReceived: 1, latestStatus: 'confirmed', latestReason: '',
  });
  const csv = exportCustomerHistoryCsv(rows);
  assert.match(csv, /0912345678/);
  assert.match(csv, /لم يرد الزبون/);
  assert.equal(csv.split('\r\n').length, 8);
});

test('recent identical active shipment is blocked, but a different or older order remains allowed', () => {
  assert.equal(recentDuplicate([order], { ...order, id: 'new', phone: '0912345678' }, now)?.id, 'a');
  assert.equal(recentDuplicate([order], { ...order, id: 'new', product: 'كرسي', warehouseProductId: 'p2' }, now), null);
  assert.equal(recentDuplicate([order], { ...order, id: 'new', address: 'شارع 2' }, now), null);
  assert.equal(recentDuplicate([{ ...order, status: 'cancelled' }], { ...order, id: 'new' }, now), null);
  assert.equal(recentDuplicate([{ ...order, createdAt: '2026-11-28T16:00:00Z' }], { ...order, id: 'new' }, now)?.id, 'a');
  assert.equal(recentDuplicate([{ ...order, status: 'delivered', createdAt: '2026-11-28T16:00:00Z' }], { ...order, id: 'new' }, now), null);
});
