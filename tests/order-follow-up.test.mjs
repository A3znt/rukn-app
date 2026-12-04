import test from 'node:test';
import assert from 'node:assert/strict';
import { orderAssignee, orderFollowUp } from '../web/src/order-follow-up.mjs';

const order = (status, extra) => ({ status, shipmentReference: 'TEST-LABEL', ...extra });

test('assignee never defaults to the employee who entered the order', () => {
  assert.equal(orderAssignee({ createdByName: 'المُدخِلة' }), 'غير مسندة');
  assert.equal(orderAssignee({ agentId: 'a1', agentName: 'اسم قديم', createdByName: 'المُدخِلة' }, [{ id: 'a1', name: 'المسؤولة' }]), 'المسؤولة');
  assert.equal(orderAssignee({ agentId: 'a1', agentName: 'المسؤولة' }), 'المسؤولة');
  assert.equal(orderAssignee({ agentId: 'missing', createdByName: 'المُدخِلة' }), 'الاسم غير متوفر');
});

test('postponed and failed shipments show different steps; delivery does not imply receipt of funds', () => {
  assert.match(orderFollowUp(order('postponed')).next, /التأجيل/);
  assert.match(orderFollowUp(order('delivery_failed')).next, /تعذّر/);
  assert.equal(orderFollowUp(order('delivered')).section, 'collection');
  assert.match(orderFollowUp(order('delivered')).next, /مش إثبات/);
  assert.match(orderFollowUp(order('returned')).next, /تأكد إن القطعة رجعت/);
  assert.equal(orderFollowUp(order('creating')).section, null);
});

test('opens retry review only when existing rules permit correction and the reference is not missing or deleted', () => {
  const corrected = order('attention', { shipmentReference: '', readyToRetry: true });
  assert.equal(orderFollowUp(corrected).section, 'retry');
  assert.match(orderFollowUp(corrected).next, /نفس الطلبية/);
  assert.equal(orderFollowUp({ ...corrected, shipmentReference: 'TEST' }).section, 'shipping');
  assert.equal(orderFollowUp({ ...corrected, darbStatus: 'not_found' }).section, 'shipping');
  assert.equal(orderFollowUp({ ...corrected, carrierDeletedAt: '2026-12-04' }).section, 'shipping');
  assert.equal(orderFollowUp({ ...corrected, shippingError: 'قد تكون الشحنة أُنشئت.' }).section, 'shipping');
  assert.match(orderFollowUp(order('on_way', { shipmentReference: '' })).next, /مش مسجّل/);
});
