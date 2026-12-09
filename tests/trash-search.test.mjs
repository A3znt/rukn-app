import test from 'node:test';
import assert from 'node:assert/strict';
import { archivedShipmentText, matchesArchivedOrder } from '../web/src/trash-search.mjs';

const order = { customer: 'عميل اختبار', city:'الزاوية', address:'السيدة زَيْنَب', items:[{product:'طاولة فليكس', sku:'T2'}], previousShipmentReference:'SH1002', phone:'091-2345678' };
test('archive search matches product, neighborhood, order code, and localized digits', () => {
  assert.equal(matchesArchivedOrder(order, 'فليكس السيدة زينب MO024', 'MO024'), true);
  assert.equal(matchesArchivedOrder(order, 'فليكس تاجوراء', 'MO024'), false);
  assert.equal(matchesArchivedOrder(order, 'SH١٠٠٢', 'MO024'), true);
  assert.equal(matchesArchivedOrder(order, '۰۹۱۲۳۴۵۶۷۸', 'MO024'), true);
  assert.equal(matchesArchivedOrder({}, '  ', 'ZN001'), true);
});
test('archived records distinguish confirmed carrier removal from missing and local-only', () => {
  assert.equal(archivedShipmentText({carrierDeletedAt:'2026-12-09',darbStatus:'not_found'}),'حُذفت الشحنة من درب السبيل');
  assert.equal(archivedShipmentText({darbStatus:'not_found'}),'لم يعثر درب السبيل على المرجع');
  assert.equal(archivedShipmentText({shipmentReference:'SH1002'}),'حُذف السجل من ركن فقط');
});
