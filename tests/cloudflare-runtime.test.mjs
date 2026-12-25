import test from 'node:test';
import assert from 'node:assert/strict';
import { isOnWayStatus as cloudflareIsOnWayStatus } from '../cloudflare/core.mjs';

test('Darb processing remains separate from out for delivery', () => {
  assert.equal(cloudflareIsOnWayStatus('processing'), false);
  assert.equal(cloudflareIsOnWayStatus('out_for_delivery'), true);
});
import { generateKeyPairSync, scryptSync } from 'node:crypto';
import { binding, ordersStore, withContext } from '../cloudflare/runtime.mjs';
import { adminPasswordValid, createOrder, darb, editPendingShipment, ensureValidCollection, isAuthenticated, listWarehouseProducts, productSubtotal, quoteOrder, removeOrder, resalaDeliveryStatus, retryShipment, sameOrigin, sendStageSms, sessionCookie, shippingComponents, shippingFeeFromEstimate, syncOrder, syncSmsDelivery, updateOrder, validateOrder, warehouseSelection } from '../cloudflare/core.mjs';
import { localPhone } from '../shared/phone.mjs';

test('Libyan phone numbers display locally without changing the API format', () => {
  assert.equal(localPhone('218941234567'), '0941234567');
  assert.equal(localPhone('+218941234567'), '0941234567');
  assert.equal(localPhone('0941234567'), '0941234567');
  assert.equal(localPhone('invalid'), 'invalid');
});

test('Darb empty DELETE success and already missing shipment archive safely', async () => {
  const previousFetch = globalThis.fetch;
  const id = '88888888-8888-4888-8888-888888888888';
  const shipmentId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  let missing = false;
  let rejectDelete = false;
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname;
    if (init.method === 'DELETE') return rejectDelete
      ? Response.json({ status: false, messages: [{ message: 'Deletion rejected' }] }, { status: 400 })
      : new Response(null, { status: 204 });
    if (path === '/api/local/shipments/') return Response.json({ status: true, data: { results: missing ? [] : [{ _id: shipmentId, reference: '1234567', status: 'pending' }] } });
    if (path === `/api/local/shipments/${shipmentId}`) return Response.json({ status: false, messages: [{ message: 'Not found' }] }, { status: 404 });
    throw new Error('Unexpected carrier request');
  };
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      assert.equal(await darb('DELETE', `/api/local/shipments/${shipmentId}`), null);
      const base = { id, shipmentId, shipmentReference: '1234567', status: 'confirmed', createdAt: '2026-11-29T00:00:00Z' };
      await ordersStore().setJSON(`orders/${id}`, base);
      const archivedByDelete = await removeOrder(id);
      assert.ok(archivedByDelete.deletedAt && archivedByDelete.carrierDeletedAt);
      assert.equal(archivedByDelete.darbStatus, 'deleted');
      await ordersStore().setJSON(`orders/${id}`, base);
      rejectDelete = true;
      await assert.rejects(removeOrder(id), /لم نحذف سجل ركن/);
      assert.equal((await ordersStore().get(`orders/${id}`)).deletedAt, undefined);
      rejectDelete = false;
      missing = true;
      const archived = await removeOrder(id);
      assert.ok(archived.deletedAt && archived.carrierDeletedAt);
      assert.equal(archived.darbStatus, 'already_deleted');
    });
  } finally { globalThis.fetch = previousFetch; }
});
import { cancelPayout, completePayout, eligibleCommissions, getPayoutProfile, listPayoutRequests, requestPayout, savePayoutProfile, validatePayoutProfile } from '../cloudflare/payouts.mjs';
import { commissionSummary, financeSummary } from '../cloudflare/finance.mjs';

test('finance separates delivered and open balances and excludes reversed orders', () => {
  const rows = [
    { status: 'delivered', unitPrice: 350, quantity: 1, deliveryFee: 20, paid: 100, commissionAmount: 15, commissionEarnedAt: '2026-11-28', commissionPaidAt: '' },
    { status: 'processing', unitPrice: 350, quantity: 1, deliveryFee: 25, paid: 0, commissionAmount: 15, commissionEarnedAt: '2026-11-27', commissionPaidAt: '' },
    { status: 'returned', unitPrice: 350, quantity: 1, deliveryFee: 20, paid: 30, commissionAmount: 15, commissionEarnedAt: '2026-11-26', commissionPaidAt: '2026-11-27' },
  ];
  const finance = financeSummary(rows);
  assert.deepEqual([finance.deliveredOrders, finance.pendingOrders, finance.deliveredOutstanding, finance.pendingOutstanding, finance.returnedCollected], [1, 1, 270, 375, 30]);
  const commission = commissionSummary(rows);
  assert.deepEqual([commission.earned, commission.paid, commission.due, commission.paidThenReturned], [15, 15, 15, 15]);
});

test('merchandise reporting excludes fees and isolates postponed and processing orders', () => {
  const common = { unitPrice: 350, quantity: 1, deliveryFee: 25, paid: 100 };
  const result = financeSummary([
    { ...common, status: 'processing', quantity: 2 },
    { ...common, status: 'postponed', items: [{ unitPrice: 550, quantity: 2 }, { unitPrice: 350, quantity: 1 }] },
    { ...common, status: 'confirmed' },
    { ...common, status: 'delivered' },
    { ...common, status: 'returned' },
    { ...common, status: 'cancelled' },
    { ...common, status: 'postponed', deletedAt: '2026-12-15' },
  ]);
  assert.deepEqual(result.merchandise, {
    delivered: 350,
    undelivered: 2500,
    processing: { orders: 1, value: 700 },
    postponed: { orders: 1, value: 1450 },
  });
  assert.equal(result.pendingGross, 2575);
});

test('a corrected shipment is resent under the same order and counted once', async () => {
  const previousFetch = globalThis.fetch;
  const id = 'abababab-abab-4bab-8bab-abababababab';
  const productId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const variantId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  let shipmentPosts = 0;
  let submitted;
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path === '/api/local/branches/public') return Response.json({ status: true, data: { results: [{ countryCode: 'lby', city: 'طرابلس', area: 'عين زارة' }] } });
    if (path === `/api/warehouse/products/${productId}`) return Response.json({ status: true, data: { results: [{ _id: productId, productName: 'طاولة كومبو', salePrice: 425, isPublished: true, variants: [{ _id: variantId, sku: 'COMBO-1', width: 10, height: 10, length: 10 }] }] } });
    if (path === '/api/local/shipments/calculate/shipping/') return Response.json({ status: true, data: { invoices: [{ items: [{ type: 'shipping', currency: 'lyd', amount: 20 }] }] } });
    if (path === '/api/local/shipments/' && options.method === 'POST') {
      shipmentPosts += 1;
      submitted = JSON.parse(options.body);
      return Response.json({ status: true, data: { _id: 'cccccccccccccccccccccccc', reference: '7654321', status: 'pending' } });
    }
    throw new Error(`Unexpected Darb request ${options.method} ${path}`);
  };
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      await ordersStore().setJSON('settings/default', { serviceId: 'service-1', autoMessages: false });
      await ordersStore().setJSON(`orders/${id}`, { id, orderNumber: 'MO001', customer: 'زبون', phone: '218912345678',
        additionalPhones: [], city: 'طرابلس', area: 'عين زارة', address: 'عنوان قديم', product: 'اسم قديم',
        warehouseProductId: productId, warehouseVariantId: variantId, quantity: 1, unitPrice: 425,
        items: [{ product: 'اسم قديم', warehouseProductId: productId, warehouseVariantId: variantId, quantity: 1, unitPrice: 425 }],
        contactId: 'contact-1', contactIds: ['contact-1'], serviceId: 'service-1', notes: '', source: 'facebook',
        paid: 0, deliveryFee: 0, status: 'attention', shippingError: 'تعذر تسجيل المستلم: خطأ مؤقت',
        shipmentReference: '', agentId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', commissionAmount: 0,
        commissionEarnedAt: '', commissionPaidAt: '', createdAt: '2026-11-29T00:00:00Z' });
      const resent = await retryShipment(id, { address: 'عنوان جديد' });
      assert.equal(shipmentPosts, 1);
      assert.equal(submitted.to.address, 'عنوان جديد');
      assert.equal(submitted.products[0].title, 'طاولة كومبو - COMBO-1');
      assert.equal(resent.items[0].product, submitted.products[0].title);
      assert.equal(resent.address, submitted.to.address);
      assert.equal(resent.shipmentResendCount, 1);
      assert.equal(resent.shipmentReference, '7654321');
      assert.equal((await ordersStore().list({ prefix: 'orders/' })).blobs.length, 1);
      assert.deepEqual([financeSummary([resent]).activeOrders, financeSummary([resent]).resentShipments], [1, 1]);
      assert.equal(commissionSummary([resent]).due, 0);
      await assert.rejects(retryShipment(id), /غير متاح/);
      assert.equal(shipmentPosts, 1);
      const delivered = await updateOrder(id, { status: 'delivered' });
      assert.equal(commissionSummary([delivered]).due, 15);
      assert.equal(financeSummary([delivered]).deliveredOrders, 1);
      assert.equal(financeSummary([delivered]).resentShipments, 1);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('a commission cannot be paid after delivery status changes', async () => {
  await withContext({ DB: fakeD1() }, async () => {
    const id = '99999999-9999-4999-8999-999999999999';
    await ordersStore().setJSON(`orders/${id}`, { id, status: 'postponed', commissionAmount: 15, commissionEarnedAt: '2026-11-27', commissionPaidAt: '' });
    await assert.rejects(updateOrder(id, { commissionPaidAt: '2026-11-28' }), /قبل تسليم/);
    assert.equal((await ordersStore().get(`orders/${id}`)).commissionPaidAt, '');
  });
});

test('agent payout uses only delivered unpaid commissions and records a manual transfer once', async () => {
  const agentId = '55555555-5555-4555-8555-555555555555';
  const deliveredId = '66666666-6666-4666-8666-666666666666';
  const cancelledId = '77777777-7777-4777-8777-777777777777';
  const agent = { id: agentId, name: 'منى' };
  assert.throws(() => validatePayoutProfile({ method: 'bank', accountHolder: 'منى', bankName: '', accountNumber: '' }), /المصرف/);
  await withContext({ DB: fakeD1() }, async () => {
    await savePayoutProfile(agentId, { method: 'bank', accountHolder: 'منى أحمد', bankName: 'مصرف الجمهورية', accountNumber: '123456789', phone: '', notes: '' });
    assert.equal((await getPayoutProfile(agentId)).accountNumber, '123456789');
    const delivered = { id: deliveredId, agentId, status: 'delivered', commissionEarnedAt: '2026-11-27', commissionPaidAt: '', commissionAmount: 15 };
    const cancelled = { id: cancelledId, agentId, status: 'cancelled', commissionEarnedAt: '', commissionPaidAt: '', commissionAmount: 0 };
    await ordersStore().setJSON(`orders/${deliveredId}`, delivered);
    await ordersStore().setJSON(`orders/${cancelledId}`, cancelled);
    assert.equal(eligibleCommissions([delivered, cancelled], agentId).length, 1);
    const payout = await requestPayout(agent, [delivered, cancelled]);
    assert.equal(payout.amount, 15);
    await assert.rejects(requestPayout(agent, [delivered, cancelled]), /قيد المراجعة/);
    const paid = await completePayout(payout.id, 'TR-001', async (id) => ordersStore().getWithMetadata(`orders/${id}`),
      async (id, patch) => { const entry = await ordersStore().getWithMetadata(`orders/${id}`); const next = { ...entry.data, ...patch }; await ordersStore().setJSON(`orders/${id}`, next, { onlyIfMatch: entry.etag }); return next; });
    assert.equal(paid.paidAmount, 15);
    assert.equal((await listPayoutRequests(agentId))[0].status, 'completed');
    await assert.rejects(completePayout(payout.id, 'TR-001', () => {}, () => {}), /بالفعل/);
    assert.equal((await ordersStore().get(`orders/${cancelledId}`)).commissionPaidAt, '');
  });
});

test('returned order blocks payout and the agent can cancel the stale request', async () => {
  const agentId = '55555555-5555-4555-8555-555555555555';
  const orderId = '66666666-6666-4666-8666-666666666666';
  await withContext({ DB: fakeD1() }, async () => {
    await savePayoutProfile(agentId, { method: 'cash', accountHolder: 'منى أحمد' });
    const order = { id: orderId, agentId, status: 'delivered', commissionEarnedAt: '2026-11-27', commissionPaidAt: '', commissionAmount: 15 };
    await ordersStore().setJSON(`orders/${orderId}`, order);
    const payout = await requestPayout({ id: agentId, name: 'منى' }, [order]);
    await ordersStore().setJSON(`orders/${orderId}`, { ...order, status: 'returned', commissionEarnedAt: '', commissionAmount: 0 });
    await assert.rejects(completePayout(payout.id, 'TR-002', async (id) => ordersStore().getWithMetadata(`orders/${id}`), () => {}), /تغيّر استحقاق/);
    const cancelled = await cancelPayout(payout.id, { id: agentId, role: 'agent' });
    assert.equal(cancelled.status, 'cancelled');
    await assert.rejects(completePayout(payout.id, 'TR-002', async () => {}, () => {}), /ملغي/);
  });
});

test('additional contact numbers and estimated weight are validated before any carrier request', () => {
  const input = { customer: 'زبون', phone: '0912345678', additionalPhones: ['+218923456789'], city: 'طرابلس', area: 'عين زارة',
    address: 'شارع 1', product: 'طاولة', quantity: 1, unitPrice: 350, weightKg: 2.5 };
  assert.deepEqual(validateOrder(input).additionalPhones, ['218923456789']);
  assert.equal(validateOrder(input).weightKg, 2.5);
  assert.throws(() => validateOrder({ ...input, additionalPhones: ['0912345678'] }), /مختلفة/);
  assert.throws(() => validateOrder({ ...input, additionalPhones: ['0910000000', '0920000000', '0930000000', '0940000000', '0911111111'] }), /أربعة/);
  assert.throws(() => validateOrder({ ...input, weightKg: 2.555 }), /الوزن/);
});

test('multiple warehouse items reach one Darb shipping quote with the full product subtotal', async () => {
  const previousFetch = globalThis.fetch;
  const ids = ['aaaaaaaaaaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbbbbbbbbbb'];
  const variants = ['cccccccccccccccccccccccc', 'dddddddddddddddddddddddd'];
  let quoted;
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path === '/api/local/branches/public') return Response.json({ status: true, data: { results: [{ countryCode: 'lby', city: 'طرابلس', area: 'عين زارة' }] } });
    const index = ids.findIndex((id) => path === `/api/warehouse/products/${id}`);
    if (index >= 0) return Response.json({ status: true, data: { results: [{ _id: ids[index], productName: `منتج ${index + 1}`,
      isPublished: true, isBlocked: false, variants: [{ _id: variants[index], sku: `SKU-${index + 1}`, width: 10, height: 20, length: 30 }] }] } });
    if (path === '/api/local/shipments/calculate/shipping/') { quoted = JSON.parse(options.body);
      return Response.json({ status: true, data: { invoices: [{ items: [{ type: 'shipping', currency: 'lyd', amount: 25 }] }] } }); }
    throw new Error(`Unexpected carrier request ${path}`);
  };
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const input = { customer: 'زبون', phone: '0912345678', city: 'طرابلس', area: 'عين زارة', address: 'شارع 1',
        serviceId: 'service-1', items: [
          { product: 'أول', warehouseProductId: ids[0], warehouseVariantId: variants[0], quantity: 2, unitPrice: 100 },
          { product: 'ثاني', warehouseProductId: ids[1], warehouseVariantId: variants[1], quantity: 1, unitPrice: 75 },
        ] };
      const quote = await quoteOrder(input);
      assert.equal(quoted.products.length, 2);
      assert.deepEqual(quoted.products.map((item) => [item.title, item.quantity, item.amount]), [['منتج 1 - SKU-1', 2, 100], ['منتج 2 - SKU-2', 1, 75]]);
      assert.equal(productSubtotal(quote.clean), 275);
      assert.equal(quote.deliveryFee, 25);
      assert.doesNotThrow(() => ensureValidCollection(300, quote.clean.unitPrice, quote.clean.quantity, 25, quote.clean.items));
      assert.throws(() => ensureValidCollection(301, quote.clean.unitPrice, quote.clean.quantity, 25, quote.clean.items), /أكبر من إجمالي/);
    });
  } finally { globalThis.fetch = previousFetch; }
});
import { allocateOrderCode, migrateOrderCodes, planOrderCodeMigration } from '../cloudflare/order-codes.mjs';

test('Darb delivery discounts reduce the quoted shipping fee without hiding the breakdown', () => {
  const estimate = { invoices: [{ currency: 'lyd', items: [
    { type: 'product', currency: 'lyd', amount: 350, quantity: 1 },
    { type: 'shipping', currency: 'lyd', amount: 30, breakdown: { branchToBranch: 25, dropToDoor: 5 } },
    { type: 'shipping', currency: 'lyd', amount: -10, description: 'خصم التوصيل' },
  ], _sums: { shipping: { sum: 20 } } }] };
  assert.deepEqual(shippingComponents(estimate), [
    { label: 'رسوم التوصيل', amount: 30 }, { label: 'خصم التوصيل', amount: -10 },
  ]);
  assert.deepEqual(shippingComponents({ invoices: [{ items: [
    { type: 'shipping', currency: 'lyd', amount: 30 },
    { type: 'shipping', currency: 'lyd', amount: -10, description: 'رسوم ثابتة للشحنة' },
  ] }] })[1], { label: 'خصم · رسوم ثابتة للشحنة', amount: -10 });
  assert.equal(shippingFeeFromEstimate(estimate), 20);
  assert.throws(() => shippingFeeFromEstimate({ invoices: [{ items: [
    { type: 'shipping', currency: 'lyd', amount: -1 },
  ] }] }), /سعر توصيل واضح/);
});

test('existing and new order codes follow the creator while keeping delivery and commission values', async () => {
  await withContext({ DB: fakeD1() }, async () => {
    const store = ordersStore();
    const agents = [{ id: 'mona-id', username: 'mona' }, { id: 'saja-id', username: 'saja' }];
    const rows = [
      { id: 'a', createdAt: '2026-11-21T10:00:00Z', createdById: 'mona-id', orderNumber: '111111111111', deliveryFee: 20, commissionAmount: 15, commissionEarnedAt: '2026-11-22', commissionPaidAt: '2026-11-23' },
      { id: 'b', createdAt: '2026-11-20T10:00:00Z', createdById: 'saja-id', orderNumber: '222222222222', deliveryFee: 30, commissionAmount: 0 },
      { id: 'c', createdAt: '2026-11-19T10:00:00Z', createdById: 'admin', orderNumber: '333333333333', deletedAt: '2026-11-22' },
      { id: 'd', createdAt: '2026-11-21T11:00:00Z', createdById: 'mona-id', orderNumber: '444444444444' },
      { id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', createdAt: '2026-11-18T10:00:00Z', createdById: 'admin', deletedAt: '2026-11-22' },
    ];
    for (const row of rows) await store.setJSON(`orders/${row.id}`, row);
    assert.deepEqual(planOrderCodeMigration(rows, agents).assignments.map(({ code }) => code), ['ZN001', 'ZN002', 'SA001', 'MO001', 'MO002']);
    const migrated = await migrateOrderCodes(rows, agents);
    assert.deepEqual(migrated.counts, { ZN: 2, SA: 1, MO: 2 });
    const first = await store.get('orders/a');
    assert.deepEqual([first.orderNumber, first.legacyOrderNumber, first.deliveryFee, first.commissionAmount, first.commissionEarnedAt, first.commissionPaidAt],
      ['MO001', '111111111111', 20, 15, '2026-11-22', '2026-11-23']);
    assert.equal((await store.get('orders/c')).orderNumber, 'ZN002');
    assert.match((await store.get('orders/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee')).legacyOrderNumber, /^\d{12}$/);
    assert.equal((await migrateOrderCodes(rows, agents)).alreadyCompleted, true);
    const oldArchived = await store.get('orders/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
    await store.setJSON('orders/eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', { ...oldArchived, legacyOrderNumber: '' });
    assert.equal((await migrateOrderCodes((await store.listValues({ prefix: 'orders/' })).map(({ value }) => value), agents)).repaired, 1);
    await assert.rejects(createAgent({ name: 'مندوبة جديدة', username: 'monica', password: 'password8' }), /مستخدم في طلبات سابقة/);
    assert.equal(await allocateOrderCode({ role: 'agent', id: 'mona-id', username: 'mona' }), 'MO003');
    assert.equal(await allocateOrderCode({ role: 'admin' }), 'ZN003');
    assert.equal(await allocateOrderCode({ role: 'agent', id: 'saja-id', username: 'saja' }), 'SA002');
    await assert.rejects(allocateOrderCode({ role: 'agent', id: 'other-id', username: 'mona' }), /مرتبط بحساب آخر/);
    const concurrent = await Promise.all(Array.from({ length: 8 }, () => allocateOrderCode({ role: 'agent', id: 'mona-id', username: 'mona' })));
    assert.equal(new Set(concurrent).size, 8);
  });
});
import { carrierEvent, createAdminNotification, createCarrierNotification, listNotifications, markAllNotificationsRead, markNotificationRead, removePushSubscription, savePushSubscription } from '../cloudflare/notifications.mjs';
import { dailyReviewedIds, maybeSendMorningDigest, reviewShipment, tripoliClock } from '../cloudflare/daily-review.mjs';
import sync from '../cloudflare/sync.mjs';
import ordersApi from '../cloudflare/api.mjs';
import { agentSessionCookie, createAgent, getActor, loginAgent } from '../cloudflare/team.mjs';

test('admin can open an enabled agent account without losing admin access', async () => {
  await withContext({ DB: fakeD1(), APP_TOKEN: 'admin-preview-token' }, async () => {
    const agent = await createAgent({ name: 'منى', username: 'mona', password: 'password8' });
    const other = await createAgent({ name: 'سجى', username: 'saja', password: 'password8' });
    const base = 'https://rukn.example/api/orders';
    const adminHeaders = { Authorization: 'Bearer admin-preview-token', 'Content-Type': 'application/json' };
    const admin = await getActor(new Request(base, { headers: adminHeaders }));
    assert.equal(admin.role, 'admin');
    const previewHeaders = { ...adminHeaders, 'X-Rukn-Act-As-Agent': agent.id };
    const preview = await getActor(new Request(base, { headers: previewHeaders }));
    assert.deepEqual({ role: preview.role, id: preview.id, impersonatedByAdmin: preview.impersonatedByAdmin },
      { role: 'agent', id: agent.id, impersonatedByAdmin: true });
    await ordersStore().setJSON('orders/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', { id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', agentId: agent.id, createdAt: '2026-11-28T00:00:00Z' });
    await ordersStore().setJSON('orders/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', { id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', agentId: other.id, createdAt: '2026-11-28T00:00:00Z' });
    const response = await ordersApi(new Request(base, { method: 'POST', headers: previewHeaders, body: JSON.stringify({ action: 'bootstrap' }) }));
    const payload = await response.json();
    assert.equal(payload.data.actor.id, agent.id);
    assert.equal(payload.data.orders.length, 1);
    const blocked = await ordersApi(new Request(base, { method: 'POST', headers: previewHeaders, body: JSON.stringify({ action: 'createAgent' }) }));
    assert.equal(blocked.status, 400);
    assert.match((await blocked.json()).error, /للمدير فقط/);
    const normalAgent = await getActor(new Request(base, { headers: { Cookie: agentSessionCookie(await loginAgent('mona', 'password8')).split(';')[0], 'X-Rukn-Act-As-Agent': other.id } }));
    assert.equal(normalAgent.id, agent.id);
    assert.equal(normalAgent.impersonatedByAdmin, undefined);
  });
});

test('admin manages agent credentials and pays only delivered unpaid commissions', async () => {
  await withContext({ DB: fakeD1(), APP_TOKEN: 'test-admin-token' }, async () => {
    const call = async (action, input = {}) => {
      const response = await ordersApi(new Request('https://rukn.example/api/orders', {
        method: 'POST', headers: { Authorization: 'Bearer test-admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...input }),
      }));
      return { status: response.status, ...(await response.json()) };
    };
    const created = await call('createAgent', { agent: { name: 'منى', username: 'muna', password: 'muna@123' } });
    assert.equal(created.ok, true);
    assert.equal(created.data.password, undefined);
    assert.equal((await call('createAgent', { agent: { name: 'سجى', username: 'saja' } })).ok, false);
    const id = created.data.id;
    assert.ok(await loginAgent('muna', 'muna@123'));
    const renamed = await call('updateAgentProfile', { id, agent: { name: 'منى الجديدة', username: 'muna2' } });
    assert.equal(renamed.data.username, 'muna2');
    const changed = await call('resetAgentPassword', { id, password: 'muna#456' });
    assert.equal(changed.data.password, undefined);
    assert.equal(await loginAgent('muna2', 'muna@123'), null);
    const agent = await loginAgent('muna2', 'muna#456');
    assert.ok(agent);
    assert.equal((await call('resetAgentPassword', { id, password: '123' })).ok, false);
    assert.equal((await call('resetAgentPassword', { id })).ok, false);
    const oldCookie = agentSessionCookie(agent).split(';')[0];
    const agentCall = async (cookie, currentPassword, newPassword) => {
      const response = await ordersApi(new Request('https://rukn.example/api/orders', {
        method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'changeMyPassword', currentPassword, newPassword }),
      }));
      return { response, body: await response.json() };
    };
    assert.equal((await agentCall(oldCookie, 'wrong-old', 'new!pass9')).body.ok, false);
    assert.equal((await agentCall(oldCookie, 'muna#456', 'muna#456')).body.ok, false);
    const selfChanged = await agentCall(oldCookie, 'muna#456', 'new!pass9');
    assert.equal(selfChanged.body.ok, true);
    assert.equal(await loginAgent('muna2', 'muna#456'), null);
    assert.ok(await loginAgent('muna2', 'new!pass9'));
    const newCookie = selfChanged.response.headers.getSetCookie().find(value => value.startsWith('daftar_agent_session='))?.split(';')[0];
    assert.ok(newCookie && newCookie !== oldCookie);
    assert.equal((await agentCall(oldCookie, 'new!pass9', 'another99')).response.status, 401);
    assert.equal((await agentCall(newCookie, 'new!pass9', 'another99')).body.ok, true);
    const delivered = '11111111-1111-4111-8111-111111111111';
    const pending = '22222222-2222-4222-8222-222222222222';
    await ordersStore().setJSON(`orders/${delivered}`, { id: delivered, createdAt: '2026-11-22', agentId: id, status: 'delivered', commissionAmount: 15, commissionEarnedAt: '2026-11-22', commissionPaidAt: '' });
    await ordersStore().setJSON(`orders/${pending}`, { id: pending, createdAt: '2026-11-22', agentId: id, status: 'confirmed', commissionAmount: 0, commissionEarnedAt: '', commissionPaidAt: '' });
    const payout = await call('payAgentCommissions', { agentId: id });
    assert.equal(payout.ok, true, payout.error);
    assert.deepEqual(payout.data, { count: 1, amount: 15 });
    assert.ok((await ordersStore().get(`orders/${delivered}`)).commissionPaidAt);
    assert.equal((await ordersStore().get(`orders/${pending}`)).commissionPaidAt, '');
    assert.equal((await call('payAgentCommissions', { agentId: id })).ok, false);
  });
});

test('earned commissions cannot be moved and collection cannot exceed order total', async () => {
  assert.throws(() => ensureValidCollection(401, 350, 1, 50), /أكبر من إجمالي/);
  assert.doesNotThrow(() => ensureValidCollection(400, 350, 1, 50));
  await withContext({ DB: fakeD1(), APP_TOKEN: 'test-admin-token' }, async () => {
    const first = await createAgent({ name: 'منى', username: 'muna', password: 'muna@123' });
    const second = await createAgent({ name: 'سجى', username: 'saja', password: 'saja@123' });
    const id = '11111111-1111-4111-8111-111111111111';
    await ordersStore().setJSON(`orders/${id}`, { id, createdAt: '2026-11-23', updatedAt: '2026-11-23',
      customer: 'زبون', agentId: first.id, agentName: first.name, status: 'delivered',
      commissionEarnedAt: '2026-11-23', commissionAmount: 15, commissionPaidAt: '',
      unitPrice: 350, quantity: 1, deliveryFee: 50, paid: 0 });
    const call = async (action, input) => (await ordersApi(new Request('https://rukn.example/api/orders', {
      method: 'POST', headers: { Authorization: 'Bearer test-admin-token', 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...input }),
    }))).json();
    assert.equal((await call('assignAgent', { id, agentId: second.id })).ok, false);
    assert.equal((await call('updateOrder', { id, paid: 401 })).ok, false);
    assert.equal((await call('updateOrder', { id, paid: 400 })).ok, true);
    assert.equal((await ordersStore().get(`orders/${id}`)).agentId, first.id);
  });
});

test('background sync skips archived orders and flags stalled shipment creation without retrying', async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error('Unexpected carrier request'); };
  try {
    await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture', DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const archived = '11111111-1111-4111-8111-111111111111';
      const stalled = '22222222-2222-4222-8222-222222222222';
      await ordersStore().setJSON(`orders/${archived}`, { id: archived, createdAt: '2026-11-22T00:00:00Z',
        status: 'confirmed', shipmentReference: '1234567', deletedAt: '2026-11-22T12:00:00Z' });
      await ordersStore().setJSON(`orders/${stalled}`, { id: stalled, orderNumber: '223344556677',
        createdAt: '2026-11-22T00:00:00Z', status: 'creating', shipmentReference: '' });
      await sync();
      assert.equal(calls, 0);
      assert.equal((await ordersStore().get(`orders/${stalled}`)).status, 'attention');
      assert.equal((await ordersStore().get(`orders/${archived}`)).status, 'confirmed');
      assert.equal((await listNotifications('admin')).filter((item) => item.kind === 'order_attention').length, 1);
      await sync();
      assert.equal((await listNotifications('admin')).filter((item) => item.kind === 'order_attention').length, 1);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('agent wallet includes only their ledger and preserves paid archived orders', async () => {
  await withContext({ DB: fakeD1(), APP_TOKEN: 'test-admin-token' }, async () => {
    const adminCall = async (agent) => {
      const response = await ordersApi(new Request('https://rukn.example/api/orders', {
        method: 'POST', headers: { Authorization: 'Bearer test-admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'createAgent', agent }),
      }));
      return (await response.json()).data;
    };
    const muna = await adminCall({ name: 'منى', username: 'muna', password: 'muna@123' });
    const saja = await adminCall({ name: 'سجى', username: 'saja', password: 'saja@123' });
    const rows = [
      { id: '11111111-1111-4111-8111-111111111111', agentId: muna.id, status: 'delivered', commissionAmount: 15, commissionEarnedAt: '2026-11-22', commissionPaidAt: '2026-11-23', deletedAt: '2026-11-24' },
      { id: '22222222-2222-4222-8222-222222222222', agentId: muna.id, status: 'confirmed', commissionAmount: 0, commissionEarnedAt: '', commissionPaidAt: '' },
      { id: '33333333-3333-4333-8333-333333333333', agentId: saja.id, createdById: muna.id, status: 'delivered', commissionAmount: 15, commissionEarnedAt: '2026-11-22', commissionPaidAt: '' },
    ];
    for (const row of rows) await ordersStore().setJSON(`orders/${row.id}`, { ...row, createdAt: '2026-11-20', customer: 'زبون', product: 'منتج' });
    await ordersStore().setJSON('orders/44444444-4444-4444-8444-444444444444', { id: '44444444-4444-4444-8444-444444444444', agentId: muna.id, status: 'cancelled', createdAt: '2026-11-21' });
    const cookie = agentSessionCookie(await loginAgent('muna', 'muna@123')).split(';')[0];
    const response = await ordersApi(new Request('https://rukn.example/api/orders', {
      method: 'POST', headers: { Cookie: cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'bootstrap' }),
    }));
    const result = await response.json();
    assert.equal(result.ok, true);
    assert.equal(result.data.orders.length, 3);
    assert.equal(result.data.commission.assigned, 1);
    assert.deepEqual(result.data.walletEntries.filter(entry => entry.status !== 'cancelled').map((entry) => entry.orderId).sort(), rows.slice(0, 2).map((row) => row.id).sort());
    assert.deepEqual({ earned: result.data.commission.earned, paid: result.data.commission.paid, due: result.data.commission.due }, { earned: 15, paid: 15, due: 0 });
    assert.ok(result.data.walletEntries.every((entry) => !('phone' in entry) && !('address' in entry)));
  });
});

test('admin sends private notifications to herself or agents, while agents cannot send', async () => {
  await withContext({ DB: fakeD1(), APP_TOKEN: 'test-admin-token' }, async () => {
    const muna = await createAgent({ name: 'منى', username: 'muna', password: 'muna@123' });
    const saja = await createAgent({ name: 'سجى', username: 'saja', password: 'saja@123' });
    const call = async (action, input = {}, cookie = '') => {
      const response = await ordersApi(new Request('https://rukn.example/api/orders', { method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : { Authorization: 'Bearer test-admin-token' }) },
        body: JSON.stringify({ action, ...input }) }));
      return response.json();
    };
    const agentCookie = agentSessionCookie(await loginAgent('muna', 'muna@123')).split(';')[0];
    assert.equal((await call('sendNotification', { recipient: 'admin', title: 'تنبيه', body: 'تجربة' }, agentCookie)).ok, false);
    assert.equal((await call('sendNotification', { recipient: 'missing', title: 'تنبيه', body: 'تجربة' })).ok, false);
    assert.equal((await call('sendNotification', { recipient: 'admin', title: ' ', body: 'تجربة' })).ok, false);
    assert.deepEqual((await call('sendNotification', { recipient: 'admin', title: 'تنبيه', body: 'تجربة' })).data, { count: 1 });
    assert.equal((await listNotifications('admin')).length, 1);
    assert.equal((await call('sendNotification', { recipient: 'all', title: 'متابعة', body: 'راجعوا الطلبات' })).data.count, 2);
    assert.equal((await listNotifications(muna.id)).length, 1);
    assert.equal((await listNotifications(saja.id)).length, 1);
    assert.deepEqual((await call('bootstrap')).data.notifications.map((item) => item.title), ['تنبيه']);
    assert.deepEqual((await call('notifications')).data.map((item) => item.title), ['تنبيه']);
    assert.deepEqual((await call('notifications', {}, agentCookie)).data.map((item) => item.title), ['متابعة']);
    const own = (await listNotifications('admin'))[0];
    assert.equal((await call('markNotificationRead', { id: own.id }, agentCookie)).ok, false);
    assert.ok((await call('markNotificationRead', { id: own.id })).data.readAt);
    assert.equal((await call('sendNotification', { recipient: muna.id, title: 'خاص', body: 'مراجعة الطلب' })).data.count, 1);
    assert.equal((await listNotifications(muna.id)).length, 2);
    assert.equal((await listNotifications(saja.id)).length, 1);
    assert.equal((await call('sendNotification', { recipient: 'team', title: 'للجميع', body: 'اجتماع اليوم' })).data.count, 3);
    assert.equal((await listNotifications('admin')).length, 2);
    assert.equal((await listNotifications(muna.id)).length, 3);
    assert.equal((await listNotifications(saja.id)).length, 2);
  });
});

test('an agent edit alerts the admin and the notification feed is private', async () => {
  await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture' }, async () => {
    const agent = await createAgent({ name: 'منى', username: 'mona', password: 'Mona2026' });
    const id = '11111111-1111-4111-8111-111111111111';
    const updatedAt = '2026-11-23T08:00:00Z';
    await ordersStore().setJSON(`orders/${id}`, { id, agentId: agent.id, orderNumber: '123456789012',
      customer: 'زبون', status: 'delivered', notes: '', source: 'facebook', updatedAt, createdAt: updatedAt });
    const cookie = agentSessionCookie(await loginAgent('mona', 'Mona2026')).split(';')[0];
    const call = async (action, data = {}, asAgent = false) => {
      const response = await ordersApi(new Request('https://rukn.example/api/orders', { method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(asAgent ? { Cookie: cookie } : { Authorization: 'Bearer fixture' }) },
        body: JSON.stringify({ action, ...data }) }));
      return response.json();
    };
    assert.equal((await call('editOrder', { id, version: updatedAt, order: { notes: 'اتصل قبل التسليم', source: 'instagram' } }, true)).ok, true);
    const notices = (await call('notifications')).data;
    assert.equal(notices.length, 1);
    assert.equal(notices[0].orderId, id);
    assert.match(notices[0].body, /منى/);
    assert.deepEqual((await call('notifications', {}, true)).data, []);
  });
});

test('a confirmed agent order alerts the admin once with its carrier code', async () => {
  const previousFetch = globalThis.fetch;
  const productId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const variantId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  const contacts = [];
  let shipmentBody;
  globalThis.fetch = async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path === '/api/local/branches/public') return Response.json({ status: true, data: { results: [
      { countryCode: 'lby', city: 'طرابلس', area: 'عين زارة' }] } });
    if (path === `/api/warehouse/products/${productId}`) return Response.json({ status: true, data: { results: [
      { _id: productId, productName: 'طاولة كومبو', salePrice: 350, isPublished: true, isBlocked: false,
        variants: [{ _id: variantId, sku: 'COMBO' }] }] } });
    if (path === '/api/local/shipments/calculate/shipping/') return Response.json({ status: true, data: {
      invoices: [{ items: [{ type: 'shipping', currency: 'lyd', amount: 15, quantity: 1 }] }] } });
    if (path === '/api/contacts/') { contacts.push(JSON.parse(options.body)); return Response.json({ status: true, data: { _id: String(contacts.length).padStart(24, 'c') } }); }
    if (path === '/api/local/shipments/') { shipmentBody = JSON.parse(options.body); return Response.json({ status: true, data: {
      _id: 'dddddddddddddddddddddddd', reference: '2384360', status: 'pending' } });
    }
    throw new Error(`Unexpected Darb request ${path}`);
  };
  try {
    await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture', DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      await ordersStore().setJSON('settings/default', { serviceId: 'service-1', autoMessages: false });
      await ordersStore().setJSON('meta/order-codes-v1', { counts: {}, completedAt: '2026-11-23T00:00:00Z' });
      const agent = await createAgent({ name: 'منى', username: 'mona', password: 'Mona2026' });
      const cookie = agentSessionCookie(await loginAgent('mona', 'Mona2026')).split(';')[0];
      const order = { id: '11111111-1111-4111-8111-111111111111', customer: 'زبون', phone: '0912345678', additionalPhones: ['0923456789'], weightKg: 2.5,
        city: 'طرابلس', area: 'عين زارة', address: 'شارع 1', product: 'طاولة كومبو',
        quantity: 1, unitPrice: 350, deliveryFee: 15, paid: 0, notes: '', source: 'facebook',
        warehouseProductId: productId, warehouseVariantId: variantId };
      const create = async (draft = order) => {
        const response = await ordersApi(new Request('https://rukn.example/api/orders', { method: 'POST',
          headers: { Cookie: cookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'createOrder', order: draft }) }));
        return response.json();
      };
      const first = await create();
      assert.equal(first.data.status, 'confirmed');
      assert.equal(first.data.orderNumber, 'MO001');
      assert.deepEqual(contacts.map((item) => item.phone), ['+218912345678', '+218923456789']);
      assert.equal(shipmentBody.contacts.length, 2);
      assert.match(shipmentBody.notes, /الوزن التقريبي: 2\.5 كجم/);
      const duplicate = await create({ ...order, id: '22222222-2222-4222-8222-222222222222' });
      assert.equal(duplicate.ok, false);
      assert.match(duplicate.error, /مطابقة لطلب مفتوح/);
      assert.equal(contacts.length, 2);
      assert.equal((await create()).ok, true);
      const alerts = await listNotifications('admin');
      assert.equal(alerts.length, 1);
      assert.match(alerts[0].title, /منى.*طلبًا/);
      assert.match(alerts[0].body, /2384360/);
      assert.equal(alerts[0].orderId, order.id);
      assert.deepEqual(await listNotifications(agent.id), []);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('an agent can retry only their failed SMS, and a successful send cannot be duplicated', async () => {
  const originalFetch = globalThis.fetch;
  let balanceAvailable = false;
  let sends = 0;
  globalThis.fetch = async (url) => {
    assert.match(String(url), /resala\.ly\/api\/v1\/messages\/send-template/);
    sends += 1;
    return Response.json(balanceAvailable
      ? { succeeded: 1, failed: 0, failed_numbers: [], invalid_numbers: [], sms_template_version: { id: 'approved-version' } }
      : { status: 400, type: 'InsufficientCredit' }, { status: balanceAvailable ? 201 : 400 });
  };
  try {
    await withContext({ DB: fakeD1(), APP_TOKEN: 'test-admin-token', RESALA_API_KEY: 'test-resala-key', RESALA_CONFIRM_TEMPLATE_ID: 'approved-template' }, async () => {
      const muna = await createAgent({ name: 'منى', username: 'muna', password: 'muna@123' });
      const saja = await createAgent({ name: 'سجى', username: 'saja', password: 'saja@123' });
      const id = '77777777-7777-4777-8777-777777777777';
      await ordersStore().setJSON(`orders/${id}`, { id, agentId: muna.id, status: 'confirmed', shipmentReference: '2384360',
        phone: '218910001234', orderNumber: '123456789012', confirmationSms: 'failed', confirmationSmsError: 'InsufficientCredit' });
      const call = async (agent) => {
        const cookie = agentSessionCookie(await loginAgent(agent.username, agent.password)).split(';')[0];
        const response = await ordersApi(new Request('https://rukn.example/api/orders', { method: 'POST',
          headers: { Cookie: cookie, 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'retryMessage', id, stage: 'confirmation' }) }));
        return response.json();
      };
      assert.equal((await call({ username: saja.username, password: 'saja@123' })).ok, false);
      assert.equal(sends, 0);
      const blocked = await call({ username: muna.username, password: 'muna@123' });
      assert.equal(blocked.data.confirmationSms, 'failed');
      assert.equal(blocked.data.confirmationSmsError, 'InsufficientCredit');
      assert.equal((await listNotifications('admin')).filter((item) => item.kind === 'sms_alert').length, 1);
      balanceAvailable = true;
      const sent = await call({ username: muna.username, password: 'muna@123' });
      assert.equal(sent.data.confirmationSms, 'sent');
      assert.equal(sent.data.confirmationSmsError, '');
      assert.equal((await call({ username: muna.username, password: 'muna@123' })).ok, false);
      assert.equal(sends, 2);
      assert.equal((await listNotifications('admin')).filter((item) => item.kind === 'sms_alert').length, 1);
    });
  } finally { globalThis.fetch = originalFetch; }
});

test('ambiguous Resala response remains unknown so a retry cannot duplicate the SMS', async () => {
  const previousFetch = globalThis.fetch;
  let sends = 0;
  globalThis.fetch = async () => { sends += 1; return new Response('temporary server error', { status: 502 }); };
  try {
    await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture', RESALA_API_KEY: 'fixture',
      RESALA_CONFIRM_TEMPLATE_ID: 'approved-template' }, async () => {
      const id = '77777777-7777-4777-8777-777777777777';
      await ordersStore().setJSON(`orders/${id}`, { id, status: 'confirmed', shipmentReference: '2384360',
        phone: '218910001234', orderNumber: '123456789012', confirmationSms: 'pending' });
      assert.equal((await sendStageSms(id, 'confirmation')).confirmationSms, 'unknown');
      assert.equal((await listNotifications('admin')).filter((item) => item.kind === 'sms_alert').length, 1);
      const response = await ordersApi(new Request('https://rukn.example/api/orders', { method: 'POST',
        headers: { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retryMessage', id, stage: 'confirmation' }) }));
      assert.equal((await response.json()).ok, false);
      assert.equal(sends, 1);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('old accepted SMS stops receipt polling after three days and stays safe from automatic resend', async () => {
  const previousFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; throw new Error('Unexpected Resala request'); };
  try {
    await withContext({ DB: fakeD1(), RESALA_API_KEY: 'fixture' }, async () => {
      const id = '77777777-7777-4777-8777-777777777777';
      await ordersStore().setJSON(`orders/${id}`, { id, phone: '218910001234',
        confirmationSms: 'sent', confirmationSmsStartedAt: '2026-11-01T00:00:00Z', onWaySms: 'pending' });
      assert.equal((await syncSmsDelivery(id)).confirmationSms, 'unknown');
      assert.equal(calls, 0);
      assert.equal((await syncSmsDelivery(id)).confirmationSms, 'unknown');
    });
  } finally { globalThis.fetch = previousFetch; }
});

import { checkDate, saveReservation, releaseReservation, cancelReservation, reservations } from '../cloudflare/reservations.mjs';

test('reservation date follows midnight in Tripoli and rejects invalid calendar days',()=>{
  const today=tripoliClock(new Date('2026-12-31T22:05Z')).date;
  assert.equal(today,'2027-01-01');
  assert.throws(()=>checkDate('2026-12-31',today));
  assert.throws(()=>checkDate('2027-02-29',today));
  checkDate('2028-02-29',today);
});

test('booking is private, editable and separate from orders until manual release',async()=>{
  await withContext({DB:fakeD1()},async()=>{
    const actor={role:'agent',id:'test',name:'Test',username:'te'};
    const admin={role:'admin',id:'admin'};
    const order={id:crypto.randomUUID(),phone:'0941234567',customer:'Test',product:'Desk',quantity:1,
      unitPrice:100,warehouseProductId:'desk',warehouseVariantId:'one',serviceId:'abc',city:'طرابلس',area:'عين زارة',address:'الشارع'};
    const date='2099-01-01';
    await assert.rejects(saveReservation({order:{...order,paid:1},date},actor,actor.id));
    await saveReservation({order,date},actor,actor.id);
    assert.equal((await reservations({...actor,id:'other'})).length,0);
    const [row]=await reservations(admin);
    assert.equal((await ordersStore().listValues({prefix:'orders/'})).length,0);
    await assert.rejects(releaseReservation(row,actor,()=>assert.fail()),/موعد/);
    await saveReservation({...row,date:tripoliClock().date},actor,actor.id);
    await assert.rejects(cancelReservation({id:order.id,version:row.version},actor));
    const [updated]=await reservations(actor);
    await assert.rejects(releaseReservation(updated,actor,()=>{throw Error('price')}),/price/);
    assert.equal((await reservations(actor)).length,1);
    let count=0;
    const send=()=>releaseReservation(updated,admin,async creator=>{
      assert.equal(creator.username,actor.username);
      count++;
      await ordersStore().setJSON('orders/'+order.id,order);
    });
    const results=await Promise.allSettled([send(),send()]);
    assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
    assert.equal(count,1);
    assert.equal((await reservations(admin)).length,0);
    order.id=crypto.randomUUID();
    await saveReservation({order,date},actor,actor.id);
    const [next]=await reservations(actor);
    await cancelReservation({id:order.id,version:next.version},actor);
    assert.equal((await reservations(admin)).length,0);
  });
});

function fakeD1() {
  const records = new Map();
  return {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            async first() {
              const record = records.get(values[0]);
              if (!record) return null;
              if (sql.startsWith('SELECT data, etag')) return { ...record };
              if (sql.startsWith('SELECT data')) return { data: record.data };
              throw new Error(`Unexpected query: ${sql}`);
            },
            async all() {
              const prefix = String(values[0]);
              return {
                results: [...records.keys()].filter((key) => key.startsWith(prefix))
                  .sort().map((key) => sql.includes('data FROM records') ? { key, data: records.get(key).data } : { key }),
              };
            },
            async run() {
              if (sql.startsWith('UPDATE records SET')) {
                const [data, etag, key, previousEtag] = values;
                if (records.get(key)?.etag !== previousEtag) return { meta: { changes: 0 } };
                records.set(key, { data, etag });
                return { meta: { changes: 1 } };
              }
              if (sql.startsWith('INSERT INTO records')) {
                const [key, data, etag] = values;
                if (sql.includes('DO NOTHING') && records.has(key)) return { meta: { changes: 0 } };
                records.set(key, { data, etag });
                return { meta: { changes: 1 } };
              }
              throw new Error(`Unexpected mutation: ${sql}`);
            },
          };
        },
      };
    },
  };
}

test('Cloudflare D1 stores JSON and rejects duplicate creates and stale writes', async () => {
  await withContext({ DB: fakeD1() }, async () => {
    const store = ordersStore();
    assert.deepEqual(await store.get('orders/one'), null);
    assert.deepEqual(await store.setJSON('orders/one', { status: 'confirmed' }, { onlyIfNew: true }), { modified: true });
    assert.deepEqual(await store.setJSON('orders/one', { status: 'duplicate' }, { onlyIfNew: true }), { modified: false });

    const original = await store.getWithMetadata('orders/one');
    assert.deepEqual(original.data, { status: 'confirmed' });
    assert.deepEqual(await store.setJSON('orders/one', { status: 'on_way' }, { onlyIfMatch: original.etag }), { modified: true });
    assert.deepEqual(await store.setJSON('orders/one', { status: 'stale' }, { onlyIfMatch: original.etag }), { modified: false });
    assert.deepEqual(await store.get('orders/one'), { status: 'on_way' });

    assert.deepEqual(await store.setJSON('orders/two', { status: 'delivered' }), { modified: true });
    await store.setJSON('agents/one', { enabled: true });
    assert.deepEqual((await store.list({ prefix: 'orders/' })).blobs, [{ key: 'orders/one' }, { key: 'orders/two' }]);
    assert.deepEqual((await store.listValues({ prefix: 'orders/' })).map(({ value }) => value),
      [{ status: 'on_way' }, { status: 'delivered' }]);
  });
});

test('a Darb product awaiting review is visible in the catalog but cannot be used for a shipment', async () => {
  const previousFetch = globalThis.fetch;
  const productId = '6b0371d3eb14e65ff5b4e9cc';
  const variantId = '6b0371d3eb14e65ff5b4e9c9';
  const product = { _id: productId, productName: 'طاولة كومبو', salePrice: 350, currency: 'lyd',
    isPublished: false, isReviewed: false, isBlocked: false,
    variants: [{ _id: variantId, sku: 'COMBO-1', width: 10, height: 10, length: 10 }] };
  globalThis.fetch = async () => Response.json({ status: true, data: { results: [product] } });
  try {
    await withContext({ DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const catalog = await listWarehouseProducts();
      assert.equal(catalog[0].name, 'طاولة كومبو');
      assert.equal(catalog[0].isPublished, false);
      assert.deepEqual([catalog[0].variants[0].widthCM, catalog[0].variants[0].heightCM, catalog[0].variants[0].lengthCM], [10, 10, 10]);
      await assert.rejects(warehouseSelection(productId, variantId), /لم يعد متاحًا/);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('Darb product pagination requests a fixed limit and removes repeated product IDs', async () => {
  const previousFetch = globalThis.fetch;
  const requested = [];
  const product = (number) => ({ _id: String(number).padStart(24, '0'), productName: `منتج ${number}`,
    salePrice: 350, isPublished: true, isBlocked: false, variants: [] });
  globalThis.fetch = async (url) => {
    const parsed = new URL(url);
    requested.push(parsed.search);
    assert.equal(parsed.searchParams.get('limit'), '10');
    const offset = Number(parsed.searchParams.get('offset'));
    return Response.json({ status: true, data: { results: offset === 0
      ? Array.from({ length: 10 }, (_, index) => product(index))
      : [product(9), product(10)] } });
  };
  try {
    await withContext({ DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const products = await listWarehouseProducts();
      assert.equal(products.length, 11);
      assert.equal(new Set(products.map((row) => row.id)).size, 11);
      assert.deepEqual(requested, ['?offset=0&limit=10', '?offset=10&limit=10']);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('warehouse pagination continues past one repeated full page', async () => {
  const previousFetch = globalThis.fetch;
  const offsets = [];
  const product = (number) => ({ _id: String(number).padStart(24, '0'), productName: `منتج ${number}`,
    salePrice: 350, isPublished: true, variants: [] });
  globalThis.fetch = async (url) => {
    const offset = Number(new URL(url).searchParams.get('offset'));
    offsets.push(offset);
    const rows = offset === 0 || offset === 10 ? Array.from({ length: 10 }, (_, index) => product(index)) : [product(10)];
    return Response.json({ status: true, data: { results: rows } });
  };
  try {
    await withContext({ DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      assert.equal((await listWarehouseProducts()).length, 11);
      assert.deepEqual(offsets, [0, 10, 20]);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('Cloudflare bindings remain isolated between overlapping requests', async () => {
  assert.equal(binding('APP_TOKEN'), undefined);
  assert.throws(() => ordersStore(), /قاعدة بيانات/);
  const [first, second] = await Promise.all([
    withContext({ DB: fakeD1(), APP_TOKEN: 'first' }, async () => {
      await Promise.resolve();
      await ordersStore().setJSON('orders/id', { owner: 'first' });
      return { token: binding('APP_TOKEN'), row: await ordersStore().get('orders/id') };
    }),
    withContext({ DB: fakeD1(), APP_TOKEN: 'second' }, async () => {
      await Promise.resolve();
      await ordersStore().setJSON('orders/id', { owner: 'second' });
      return { token: binding('APP_TOKEN'), row: await ordersStore().get('orders/id') };
    }),
  ]);
  assert.deepEqual(first, { token: 'first', row: { owner: 'first' } });
  assert.deepEqual(second, { token: 'second', row: { owner: 'second' } });
});

test('Cloudflare admin sessions use signed cookies and enforce same-origin mutations', async () => {
  const password = 'example-test-password';
  const salt = 'test-salt';
  await withContext({
    APP_TOKEN: 'server-only-key',
    ADMIN_PASSWORD_SALT: salt,
    ADMIN_PASSWORD_HASH: scryptSync(password, salt, 64).toString('hex'),
  }, async () => {
    assert.equal(adminPasswordValid(password), true);
    assert.equal(adminPasswordValid('wrong'), false);
    assert.equal(sessionCookie('wrong'), null);
    const cookie = sessionCookie(password).split(';')[0];
    const request = (headers) => new Request('https://rukn.example/api/orders', { headers });
    assert.equal(isAuthenticated(request({ Cookie: cookie })), true);
    assert.equal(isAuthenticated(request({ Cookie: cookie + 'x' })), false);
    assert.equal(sameOrigin(request({ Origin: 'https://rukn.example' })), true);
    assert.equal(sameOrigin(request({ Origin: 'https://other.example' })), false);
  });
});

test('pending edits reach Darb before local save; absent shipments are archived only after a direct check', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const productId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const variantId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  const shipmentId = 'cccccccccccccccccccccccc';
  const original = { id, orderNumber: '111111111111', customer: 'زبون', phone: '218912345678',
    city: 'طرابلس', area: 'عين زارة', address: 'شارع 1', product: 'منتج - SKU', quantity: 1,
    unitPrice: 25, deliveryFee: 10, paid: 0, notes: '', source: 'facebook', serviceId: 'service-1',
    warehouseProductId: productId, warehouseVariantId: variantId, contactId: 'old-contact',
    shipmentId, shipmentReference: '1234567', status: 'confirmed', darbStatus: 'pending',
    updatedAt: '2026-11-20T00:00:00Z', createdAt: '2026-11-20T00:00:00Z', createdByName: 'المدير' };
  const previousFetch = globalThis.fetch;
  let rejectPatch = false;
  let missing = false;
  let directMissing = false;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname;
    calls.push({ path, method: init.method, body: init.body && JSON.parse(init.body) });
    if (path === '/api/local/shipments/') return Response.json({ status: true, data: { results: missing ? [] : [{ _id: shipmentId, reference: original.shipmentReference, status: 'pending' }] } });
    if (path === `/api/local/shipments/${shipmentId}` && init.method === 'GET') return Response.json({ status: true,
      data: { results: directMissing ? [] : [{ _id: 'dddddddddddddddddddddddd', reference: 'DIFFERENT', status: 'pending' }] } });
    if (path === '/api/local/branches/public') return Response.json({ status: true, data: { results: [{ countryCode: 'lby', city: 'طرابلس', area: 'عين زارة' }] } });
    if (path === `/api/warehouse/products/${productId}`) return Response.json({ status: true, data: { results: [{ _id: productId, productName: 'منتج', salePrice: 25, isPublished: true, isBlocked: false, variants: [{ _id: variantId, sku: 'SKU' }] }] } });
    if (path === '/api/local/shipments/calculate/shipping/') return Response.json({ status: true, data: { invoices: [{ items: [{ type: 'shipping', currency: 'lyd', amount: 12, quantity: 1 }] }] } });
    if (path === '/api/contacts/') return Response.json({ status: true, data: { _id: 'new-extra-contact' } });
    if (path === `/api/local/shipments/${shipmentId}` && init.method === 'PATCH') return Response.json(rejectPatch ? { status: false, messages: [{ message: 'Rejected' }] } : { status: true, data: { reference: original.shipmentReference } });
    throw new Error(`Unexpected Darb request ${init.method} ${path}`);
  };
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const store = ordersStore();
      await store.setJSON(`orders/${id}`, original);
      const input = { ...original, address: 'شارع 2', notes: 'اتصل قبل الوصول', additionalPhones: ['0923456789'], weightKg: 1.25,
        items: [{ product: 'منتج - SKU', warehouseProductId: productId, warehouseVariantId: variantId, quantity: 1, unitPrice: 25 },
          { product: 'منتج - SKU', warehouseProductId: productId, warehouseVariantId: variantId, quantity: 2, unitPrice: 25 }] };
      rejectPatch = true;
      await assert.rejects(editPendingShipment(id, input, original.updatedAt, true), /Rejected/);
      assert.equal((await store.get(`orders/${id}`)).address, 'شارع 1');
      rejectPatch = false;
      const saved = await editPendingShipment(id, input, original.updatedAt, true);
      assert.equal(saved.address, 'شارع 2');
      assert.equal(saved.deliveryFee, 12);
      assert.deepEqual(saved.additionalPhones, ['218923456789']);
      assert.equal(saved.weightKg, 1.25);
      assert.equal(saved.items.length, 2);
      const patch = calls.findLast(call => call.method === 'PATCH');
      assert.equal(patch.body.products.length, 2);
      assert.equal(patch.body.products[1].quantity, 2);
      assert.equal(patch.body.to.address, 'شارع 2');
      assert.match(patch.body.notes, /اتصل قبل الوصول/);
      assert.match(patch.body.notes, /الوزن التقريبي: 1\.25 كجم/);
      assert.deepEqual(patch.body.contacts, ['old-contact', 'new-extra-contact']);
      const deposit=await editPendingShipment(id,{paid:30},saved.updatedAt,true,'المدير',true);
      assert.equal(deposit.paid,30);
      assert.equal(deposit.paymentHistory[0].amount,30);
      const part=calls.findLast(c=>c.method==='PATCH').body;
      assert.equal(part.products.reduce((s,p)=>s+p.quantity*p.amount,0),45);
      assert.equal(part.paymentBy,'receiver');
      const full=await editPendingShipment(id,{paid:87},deposit.updatedAt,true,'المدير',true);
      assert.equal(full.paymentHistory[1].amount,57);
      const last=calls.findLast(c=>c.method==='PATCH').body;
      assert.equal(last.paymentBy,'sender');
      assert.ok(last.products.every(p=>!p.isChargeable&&p.amount===0));
      missing = true;
      await assert.rejects(removeOrder(id), /بيانات مختلفة/);
      assert.equal((await store.get(`orders/${id}`)).deletedAt, undefined);
      directMissing = true;
      const archived = await removeOrder(id);
      assert.ok(archived.deletedAt && archived.carrierDeletedAt);
      assert.equal(archived.darbStatus, 'already_deleted');
      assert.equal(calls.some((call) => call.method === 'DELETE'), false);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('confirmed Darb deletion moves the order to Rukn trash without sending a missing-shipment notification', async () => {
  const previousFetch = globalThis.fetch;
  const paths = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(init.method, 'GET');
    paths.push(new URL(url).pathname);
    return Response.json({ status: true, data: { results: [] } });
  };
  try {
    await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture', DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const id = '11111111-1111-4111-8111-111111111111';
      const agent = { id: 'aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa', name: 'fixture' };
      const order = { id, agentId: agent.id, createdAt: '2026-11-23T00:00:00Z', orderNumber: '123456789012',
        status: 'delivered', darbStatus: 'delivered', paid: 350, commissionAmount: 15,
        commissionEarnedAt: '2026-11-24T00:00:00Z', shipmentReference: 'SH123456', shipmentId: 'aaaaaaaaaaaaaaaaaaaaaaaa' };
      await ordersStore().setJSON(`orders/${id}`, order);
      await savePayoutProfile(agent.id,{method:'cash',accountHolder:'Fixture Agent'});
      const request=await requestPayout(agent,[order]);
      const archived = await syncOrder(id, { requireFound: true });
      assert.ok(archived.deletedAt && archived.carrierDeletedAt);
      assert.equal(archived.darbStatus, 'already_deleted');
      assert.ok(archived.carrierAutoArchivedAt);
      assert.equal(financeSummary([archived]).collected,350);
      assert.equal(financeSummary([archived]).activeOrders,0);
      assert.equal(commissionSummary([archived]).due,15);
      assert.equal(financeSummary([{...archived,status:'confirmed',paid:50}]).collected,50);
      assert.deepEqual(eligibleCommissions([{...archived,carrierAutoArchivedAt:''}],agent.id),[]);
      const payout=await completePayout(request.id,'FIXTURE-1', async key=>ordersStore().getWithMetadata('orders/'+key), updateOrder);
      assert.equal(payout.status,'completed');
      assert.equal(payout.paidAmount,15);
      for (const field of ['status', 'paid', 'commissionAmount', 'commissionEarnedAt', 'shipmentReference']) {
        assert.equal(archived[field], order[field]);
      }
      const call = (action) => ordersApi(new Request('https://rukn.example/api/orders', {
        method: 'POST', headers: { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })).then(res => res.json());
      const bootstrap = (await call('bootstrap')).data;
      assert.deepEqual(bootstrap.orders, []);
      assert.ok(bootstrap.shippingRevision);
      assert.equal((await call('trash')).data[0].id, id);
      assert.equal((await listNotifications('admin')).filter((item) => item.kind === 'order_attention').length, 0);
      assert.equal((await syncOrder(id)).deletedAt, archived.deletedAt);
      assert.deepEqual(paths, ['/api/local/shipments/', '/api/local/shipments/aaaaaaaaaaaaaaaaaaaaaaaa']);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('only matching deletion evidence may archive an order (never generic errors or cancellation)', async (t) => {
  const id = '11111111-1111-4111-8111-111111111111';
  const shipmentId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const base = { id, createdAt: '2026-11-23T00:00:00Z', orderNumber:'123456789012',
    status:'confirmed', darbStatus:'pending', shipmentReference:'SH123456', shipmentId };
  const empty = { status:true,data:{results:[]} };
  let listed, detail;
  t.mock.method(globalThis,'fetch', async (url, init) => {
    assert.equal(init.method,'GET');
    const pathname=new URL(url).pathname;
    if (pathname === '/api/local/shipments/') return Response.json(listed);
    if (pathname === `/api/local/shipments/${shipmentId}`) return Response.json(...detail);
    if (pathname.includes('/timeline/')) return Response.json(empty);
    throw new Error('Unexpected request');
  });
  await withContext({ DB:fakeD1(),DARB_API_KEY:'fixture',DARB_ACCOUNT_ID:'fixture' },async()=>{
    for (const [name, listReply, detailReply, row] of [
      ['missing stored id', empty, [empty], {...base,shipmentId:''}],
      ['truncated listing', {status:true,data:{results:[],next:'more'}}, [empty], base],
      ['contradictory count', {status:true,data:{results:[],total:2}}, [empty], base],
      ['unexpected detail', empty, [{status:true,data:{}}], base],
      ['undefined details', empty, [{status:true}], base],
      ['generic 404', empty, [{}, {status:404}], base],
      ['unauthorized', empty, [{status:false,messages:[{message:'Not found'}]}, {status:401}], base],
      ['transient 429', empty, [{status:false}, {status:429}], base],
      ['transient 503', empty, [{status:false}, {status:503}], base],
    ]) {
      listed=listReply; detail=detailReply;
      await ordersStore().setJSON(`orders/${id}`,row);
      await assert.rejects(syncOrder(id),null,name);
      assert.deepEqual(await ordersStore().get(`orders/${id}`),row,name);
    }
    listed={status:true,data:{results:[{_id:shipmentId,reference:base.shipmentReference,status:'cancelled'}]}};
    const cancelled=await syncOrder(id);
    assert.equal(cancelled.status,'cancelled');
    assert.equal(cancelled.deletedAt,undefined);
    listed=empty;
    detail=[{status:false,messages:[{message:'Shipment not found'}]}, {status:404}];
    await ordersStore().setJSON(`orders/${id}`,{...base,status:'attention',darbStatus:'not_found'});
    const archived=await syncOrder(id);
    assert.ok(archived.deletedAt&&archived.carrierDeletedAt);
    assert.equal(archived.shippingError,'');
    // A positive deleted state on the exact record also works.
    await ordersStore().setJSON(`orders/${id}`,base);
    listed={status:true,data:{results:[{_id:shipmentId,reference:base.shipmentReference,status:'deleted'}]}};
    assert.ok((await syncOrder(id)).deletedAt);
  });
});

test('scheduled Darb sync archives a deleted shipment and never retries its SMS', async (t) => {
  const { default: sync } = await import('../cloudflare/sync.mjs');
  const id = '22222222-2222-4222-8222-222222222222';
  const paths = [];
  t.mock.method(globalThis,'fetch', async (url,init) => {
    assert.equal(new URL(url).hostname,'v2.sabil.ly','SMS must not be called after archiving');
    assert.equal(init.method,'GET');
    paths.push(new URL(url).pathname);
    return Response.json({status:true,data:{results:[]}});
  });
  await withContext({DB:fakeD1(), APP_TOKEN:'fixture', DARB_API_KEY:'fixture', DARB_ACCOUNT_ID:'fixture',
    RESALA_API_KEY:'fixture', RESALA_CONFIRM_TEMPLATE_ID:'confirm', RESALA_ON_WAY_TEMPLATE_ID:'on-way'},async()=>{
    await ordersStore().setJSON(`orders/${id}`, {id, createdAt:'2026-11-23T00:00:00Z', status:'confirmed', darbStatus:'pending',
      shipmentId:'aaaaaaaaaaaaaaaaaaaaaaaa', shipmentReference:'SH123456', confirmationSms:'needs_key'});
    await sync();
    assert.ok((await ordersStore().get(`orders/${id}`)).deletedAt);
    assert.equal(paths.length,2);
    assert.equal((await ordersStore().get('carrier-sync/v1/report')).succeeded,1);
  });
});

test('missing Darb shipment cannot trigger a stale confirmation SMS retry', async () => {
  const previousFetch = globalThis.fetch;
  let sends = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes('v2.sabil.ly')) return Response.json({ status: true, data: { results: [] } });
    sends += 1;
    throw new Error('Unexpected SMS send');
  };
  try {
    await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture', RESALA_API_KEY: 'fixture',
      RESALA_CONFIRM_TEMPLATE_ID: 'template', DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const id = '11111111-1111-4111-8111-111111111111';
      await ordersStore().setJSON(`orders/${id}`, { id, status: 'confirmed', darbStatus: 'pending',
        shipmentReference: 'SH123456', phone: '218910001234', confirmationSms: 'failed' });
      const response = await ordersApi(new Request('https://rukn.example/api/orders', { method: 'POST',
        headers: { Authorization: 'Bearer fixture', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retryMessage', id, stage: 'confirmation' }) }));
      assert.equal((await response.json()).ok, false);
      assert.equal(sends, 0);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('Darb postponement notifies only admin and creator; other carrier events notify responsible agent', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const muna = '22222222-2222-4222-8222-222222222222';
  const saja = '33333333-3333-4333-8333-333333333333';
  const previousFetch = globalThis.fetch;
  let status = 'delayed';
  let reason = 'طلب الزبون التأجيل';
  globalThis.fetch = async () => Response.json({ status: true, data: { results: [{ _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', reference: '1234567', status,
    timeline: [{ type: status, remarks: reason, _id: `event-${status}` }] }] } });
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      await ordersStore().setJSON(`orders/${id}`, { id, orderNumber: 'SA001', customer: 'زبون', city: 'طرابلس', area: 'عين زارة',
        createdById: saja, agentId: muna,
        shipmentReference: '1234567', shipmentId: 'aaaaaaaaaaaaaaaaaaaaaaaa', status: 'confirmed', darbStatus: 'pending',
        updatedAt: '2026-11-20T00:00:00Z' });
      await syncOrder(id);
      let notices = await listNotifications(muna);
      assert.equal(notices.length, 0);
      assert.equal((await listNotifications('admin')).length, 1);
      assert.equal((await listNotifications(saja)).length, 1);
      assert.match((await listNotifications(saja))[0].body, /طلب الزبون التأجيل/);
      assert.match((await listNotifications(saja))[0].body, /طرابلس، عين زارة/);
      assert.equal((await ordersStore().get(`orders/${id}`)).status, 'postponed');
      await syncOrder(id);
      assert.equal((await listNotifications(muna)).length, 0);
      assert.equal((await listNotifications('admin')).length, 1);
      assert.equal((await listNotifications(saja))[0].orderId, id);
      assert.ok((await markNotificationRead(saja, (await listNotifications(saja))[0].id)).readAt);
      status = 'pending'; reason = '';
      await syncOrder(id);
      assert.equal((await ordersStore().get(`orders/${id}`)).status, 'confirmed');
      assert.equal((await listNotifications('admin')).filter((item) => item.kind === 'carrier_status').length, 1);
      status = 'undelivered'; reason = 'تعذر التواصل مع الزبون';
      await syncOrder(id);
      notices = await listNotifications(muna);
      assert.equal(notices.length, 2);
      assert.ok(notices.some((item) => item.kind === 'delivery_failed' && item.reason === reason));
      status = 'cancelled'; reason = 'إلغاء من شركة التوصيل';
      await syncOrder(id);
      notices = await listNotifications(muna);
      assert.equal(notices.length, 3);
      assert.equal((await listNotifications('admin')).length, 4);
      assert.equal((await listNotifications(saja)).length, 4);
      assert.equal((await markAllNotificationsRead(saja)).filter((item) => !item.readAt).length, 0);
      assert.equal((await listNotifications(muna)).filter((item) => !item.readAt).length, 3);
      assert.equal((await ordersStore().get(`orders/${id}`)).status, 'cancelled');
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('postponement reason is sent once and a changed reason creates one new customer message', async () => {
  const id = '91919191-9191-4919-8919-919191919191';
  const muna = '22222222-2222-4222-8222-222222222222';
  const saja = '33333333-3333-4333-8333-333333333333';
  const previousFetch = globalThis.fetch;
  let reason = '';
  const messages = [];
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).includes('/messages/send-template')) {
      messages.push(JSON.parse(options.body));
      return Response.json({ succeeded: 1, failed: 0, total_cost: 0.05, sms_template_version: { id: 'approved-version' } }, { status: 201 });
    }
    if (String(url).includes('/timeline/')) return Response.json({ status: true, data: { results: [{ type: 'delayed', remarks: reason, _id: 'delay-1' }] } });
    return Response.json({ status: true, data: { results: [{ _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', reference: '1234567', status: 'delayed',
      timeline: [{ type: 'delayed', remarks: reason, _id: 'delay-1' }] }] } });
  };
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture', RESALA_API_KEY: 'fixture',
      RESALA_POSTPONED_TEMPLATE_ID: 'approved-template' }, async () => {
      await ordersStore().setJSON(`orders/${id}`, { id, orderNumber: 'MO001', customer: 'زبون', phone: '0912345678',
        city: 'طرابلس', area: 'عين زارة', createdById: muna, agentId: saja, shipmentReference: '1234567',
        shipmentId: 'aaaaaaaaaaaaaaaaaaaaaaaa', status: 'confirmed', darbStatus: 'pending', updatedAt: '2026-11-20T00:00:00Z' });
      await syncOrder(id);
      assert.equal(messages.length, 0);
      reason = 'طلب الزبون التأجيل';
      await syncOrder(id);
      await syncOrder(id);
      assert.equal(messages.length, 1);
      assert.deepEqual(messages[0].records[0], { phone: '218912345678', $1: 'MO001', $2: 'طلب الزبون التأجيل، رقم المستلم: 0912345678', $3: '1234567' });
      assert.equal((await ordersStore().get(`orders/${id}`)).postponementSms, 'sent');
      assert.equal((await listNotifications(muna)).filter((item) => item.kind === 'postponed').length, 1);
      assert.equal((await listNotifications(saja)).length, 0);
      reason = 'الزبون خارج المدينة';
      await syncOrder(id);
      await syncOrder(id);
      assert.equal(messages.length, 2);
      assert.equal(messages[1].records[0].$2, 'الزبون خارج المدينة، رقم المستلم: 0912345678');
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('Darb delivery alerts the agent and admin with copyable phone and carrier reference', async () => {
  const id = '12121212-1212-4212-8212-121212121212';
  const agentId = '34343434-3434-4434-8434-343434343434';
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ status: true, data: { results: [{ _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', reference: '7654321', status: 'delivered' }] } });
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      await ordersStore().setJSON(`orders/${id}`, { id, orderNumber: 'MO007', customer: 'أحمد', phone: '218912345678',
        city: 'طرابلس', area: 'عين زارة', agentId, createdById: agentId, shipmentReference: '7654321',
        shipmentId: 'bbbbbbbbbbbbbbbbbbbbbbbb', status: 'on_way', darbStatus: 'out_for_delivery', updatedAt: '2026-11-20T00:00:00Z' });
      await syncOrder(id);
      const agentNotices = await listNotifications(agentId);
      assert.equal(agentNotices.length, 1);
      assert.match(agentNotices[0].body, /أُضيفت عمولتك 15/);
      assert.equal(agentNotices[0].phone, '218912345678');
      assert.equal(agentNotices[0].shipmentReference, '7654321');
      assert.equal((await listNotifications('admin')).length, 1);
      assert.equal((await ordersStore().get(`orders/${id}`)).commissionAmount, 15);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('phone push registrations are scoped to an agent and carrier reasons are extracted safely', async () => {
  const muna = '22222222-2222-4222-8222-222222222222';
  const saja = '33333333-3333-4333-8333-333333333333';
  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/example', expirationTime: null,
    keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) } };
  await withContext({ DB: fakeD1() }, async () => {
    await savePushSubscription(muna, subscription);
    await removePushSubscription(saja, subscription.endpoint);
    const pushRows = await ordersStore().list({ prefix: 'push/' });
    assert.equal((await ordersStore().get(pushRows.blobs[0].key)).agentId, muna);
    await removePushSubscription(muna, subscription.endpoint);
    assert.equal((await ordersStore().get(pushRows.blobs[0].key)).agentId, '');
    assert.deepEqual(await savePushSubscription('admin', { ...subscription, endpoint: 'https://fcm.googleapis.com/fcm/send/admin' }), { enabled: true });
    await assert.rejects(savePushSubscription(muna, { ...subscription, endpoint: 'https://example.com/push' }), /غير صالحة/);
  });
  assert.equal(carrierEvent({ status: 'delayed', timeline: [{ type: 'delayed', description: 'تم التأجيل', remarks: 'الزبون غير متاح', _id: 'event-1' }] }).reason, 'الزبون غير متاح');
  assert.equal(carrierEvent({ status: 'delayed', timeline: [{ type: 'delayed', remarks: 'الزبون غير متاح', _id: 'event-1' }] }).eventId, 'event-1');
  assert.equal(carrierEvent({ status: 'pending', timeline: [{ status: 'مؤجل', description: 'حالة سابقة' }] }), null);
});

test('a new carrier notification sends an encrypted web push to the subscribed agent', async () => {
  const agentId = '22222222-2222-4222-8222-222222222222';
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const jwk = privateKey.export({ format: 'jwk' });
  const vapidPublicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url');
  const receiver = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const p256dh = Buffer.from(await crypto.subtle.exportKey('raw', receiver.publicKey)).toString('base64url');
  const auth = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
  const subscription = { endpoint: 'https://fcm.googleapis.com/fcm/send/example', keys: { p256dh, auth } };
  const previousFetch = globalThis.fetch;
  let sent;
  globalThis.fetch = async (url, options) => { sent = { url, options }; return new Response(null, { status: 201 }); };
  try {
    await withContext({ DB: fakeD1(), VAPID_PUBLIC_KEY: vapidPublicKey, VAPID_PRIVATE_KEY: jwk.d,
      VAPID_SUBJECT: 'https://example.com' }, async () => {
      await ordersStore().setJSON('agents/'+agentId,{id:agentId,enabled:true,sessionVersion:1});
      await savePushSubscription(agentId, subscription);
      await createCarrierNotification({ id: '11111111-1111-4111-8111-111111111111', orderNumber: '123456789012',
        customer: 'زبون', agentId, createdById: agentId }, { kind: 'postponed', reason: 'طلب تأجيل', eventId: '' });
      assert.equal(sent.url, subscription.endpoint);
      assert.equal(sent.options.method.toUpperCase(), 'POST');
      assert.match(String(sent.options.headers.authorization), /^vapid /);
      assert.equal(sent.options.headers.urgency, 'high');
      assert.ok(sent.options.body.byteLength > 0);
      const {setAgentEnabled}=await import('../cloudflare/team.mjs');
      await setAgentEnabled(agentId,false);
      assert.equal((await ordersStore().listValues({prefix:'push/'}))[0].value.subscription,null);
      sent=null;
      await savePushSubscription(agentId,subscription);
      await createCarrierNotification({id:crypto.randomUUID(),customer:'زبون',agentId},{kind:'cancelled',reason:'اختبار'});
      assert.equal(sent,null);
      assert.equal((await listNotifications(agentId)).length, 2);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('admin order alert and morning digest are idempotent and use Tripoli time', async () => {
  const now = new Date('2026-11-23T07:05:00Z');
  assert.deepEqual(tripoliClock(now), { date: '2026-11-23', hour: 9 });
  await withContext({ DB: fakeD1() }, async () => {
    const id = '11111111-1111-4111-8111-111111111111';
    await ordersStore().setJSON(`orders/${id}`, { id, orderNumber: '1234567', createdAt: '2026-11-23T06:00:00Z',
      status: 'confirmed', shipmentReference: '1234567', confirmationSms: 'failed', confirmationSmsError: 'InsufficientCredit', onWaySms: 'unknown' });
    await createAdminNotification(`new-order:${id}`, { kind: 'new_order', orderId: id,
      title: 'طلب جديد رقم 123', body: 'أُدخل بواسطة منى' });
    await createAdminNotification(`new-order:${id}`, { kind: 'new_order', orderId: id,
      title: 'طلب جديد رقم 123', body: 'أُدخل بواسطة منى' });
    assert.equal((await listNotifications('admin')).length, 1);
    assert.equal(await maybeSendMorningDigest(new Date('2026-11-23T06:55:00Z')), null);
    await maybeSendMorningDigest(now);
    await maybeSendMorningDigest(now);
    const notices = await listNotifications('admin');
    assert.equal(notices.length, 2);
    assert.match(notices.find((item) => item.kind === 'daily_digest').body, /1 طلب جديد.*1 شحنة/);
    assert.match(notices.find((item) => item.kind === 'daily_digest').body, /1234567/);
    assert.match(notices.find((item) => item.kind === 'daily_digest').body, /1 رسالة فشلت سابقًا بسبب الرصيد/);
    assert.match(notices.find((item) => item.kind === 'daily_digest').body, /1 رسالة تحتاج التحقق/);
  });
});

test('web push is handed to the Worker execution context after storing the alert', async () => {
  const pending = [];
  await withContext({ DB: fakeD1(), __EXECUTION_CONTEXT: { waitUntil: (promise) => pending.push(promise) } }, async () => {
    await createAdminNotification('new-order:test', { kind: 'new_order', orderId: 'test', title: 'طلب جديد', body: 'مراجعة' });
    assert.equal(pending.length, 1);
    assert.equal((await listNotifications('admin')).length, 1);
    await Promise.all(pending);
  });
});

test('daily check fetches the Darb shipment before marking it reviewed', async () => {
  const previousFetch = globalThis.fetch;
  let mode = 'uncertain';
  globalThis.fetch = async (url) => {
    if (mode === 'uncertain' && new URL(url).pathname.endsWith('aaaaaaaaaaaaaaaaaaaaaaaa')) {
      return Response.json({status:false,messages:[{message:'Temporarily unavailable'}]}, {status:503});
    }
    return Response.json({status:true,data:{results:mode === 'found' ? [{_id:'aaaaaaaaaaaaaaaaaaaaaaaa',reference:'1234567',status:'pending'}] : []}});
  };
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const id = '11111111-1111-4111-8111-111111111111';
      await ordersStore().setJSON(`orders/${id}`, { id, createdAt: '2026-11-23T06:00:00Z', updatedAt: '2026-11-23T06:00:00Z',
        status: 'confirmed', darbStatus: 'pending', shipmentReference: '1234567', shipmentId: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
      await assert.rejects(reviewShipment(id), /Temporarily unavailable/);
      assert.deepEqual(await dailyReviewedIds(), []);
      const deletedId = '22222222-2222-4222-8222-222222222222';
      await ordersStore().setJSON(`orders/${deletedId}`, { ...(await ordersStore().get(`orders/${id}`)), id: deletedId });
      mode = 'deleted';
      assert.ok((await reviewShipment(deletedId)).order.deletedAt);
      assert.deepEqual(await dailyReviewedIds(), []);
      mode = 'found';
      assert.equal((await reviewShipment(id)).order.shipmentReference, '1234567');
      assert.deepEqual(await dailyReviewedIds(), [id]);
    });
  } finally { globalThis.fetch = previousFetch; }
});

test('only admin can update inventory and stock reads do not expose unrelated D1 records', async () => {
  await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture-inventory-admin' }, async () => {
    const staff = await createAgent({ name:'موظفة تجريبية', username:'stockfixture', password:'test-fixture-stock-only' });
    const cookie = agentSessionCookie(await loginAgent(staff.username, 'test-fixture-stock-only')).split(';')[0];
    await ordersStore().setJSON('orders/example', { phone:'fixture-not-returned' });
    const call = (action, headers, stock) => ordersApi(new Request('https://rukn.example/api/orders',{
      method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({action,stock}),
    }));
    const payload={productId:'p',variantId:'v',ready:2,making:6,threshold:1,version:''};
    assert.equal((await call('listStock',{})).status,401);
    assert.equal((await (await call('saveStock',{Cookie:cookie},payload)).json()).ok,false);
    assert.deepEqual((await (await call('listStock',{Cookie:cookie})).json()).data,[]);
    const saved=await (await call('saveStock',{Authorization:'Bearer fixture-inventory-admin'},payload)).json();
    assert.equal(saved.ok,true);
    const listed=await (await call('listStock',{Cookie:cookie})).json();
    assert.deepEqual(listed.data,[saved.data]);
    assert.equal(JSON.stringify(listed).includes('fixture-not-returned'),false);
  });
});

test('carrier recovery updates the original order and publishes scoped revisions only', async () => {
  const before = globalThis.fetch;
  const id = 'abab1122-abab-4bab-8bab-abababababab';
  const assigned = 'aaaaaaba-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const entered = 'aaaaaabb-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const unrelated = 'aaaaaabc-aaaa-4aaa-aaaa-aaaaaaaaaaaa';
  const {carrierRevision} = await import('../cloudflare/carrier-sync-state.mjs');
  globalThis.fetch = async () => Response.json({status:true,data:{results:[{_id:'aaaaaaaaaaaaaaaaaaaaaaaa',reference:'111111',status:'pending'}]}});
  try {
    await withContext({DB:fakeD1(),APP_TOKEN:'fixture',DARB_API_KEY:'fake',DARB_ACCOUNT_ID:'fake'},async()=>{
      await ordersStore().setJSON('orders/'+id,{id,status:'attention',darbStatus:'not_found',shippingError:'not found',shipmentReference:'111111',shipmentId:'aaaaaaaaaaaaaaaaaaaaaaaa',createdAt:'2026-12-01T12:00:00Z',agentId:assigned,createdById:entered});
      const recovered=await syncOrder(id);
      assert.equal(recovered.status,'confirmed');
      assert.equal(recovered.shippingError,'');
      assert.equal(recovered.id,id);
      const rev=await carrierRevision('admin');
      assert.match(rev,/^[a-f0-9-]{36}$/);
      assert.equal(await carrierRevision(entered),rev);
      assert.equal(await carrierRevision(assigned),rev);
      assert.equal(await carrierRevision(unrelated),'');
      await syncOrder(id);
      assert.equal(await carrierRevision('admin'),rev);
    });
  } finally { globalThis.fetch=before; }
});

test('carrier timeline filters its payload, deduplicates and verifies ownership before fetching', async () => {
  const before=globalThis.fetch;
  let calls=0;
  globalThis.fetch = async (url) => {
    calls++;
    assert.equal(new URL(url).pathname,'/api/local/shipments/timeline/TEST123');
    return Response.json({status:true,data:{results:[
      {_id:'e1',type:'returned',timestamp:'2026-12-02T13:00:00Z',phone:'private'},
      {_id:'e2',type:'delivered',createdAt:'2026-12-03T13:00:00Z',remarks:'private'},
      {_id:'e2',type:'delivered',createdAt:'2026-12-03T13:00:00Z'},
      {_id:'e3',type:'return_in_transit',timestamp:'not-a-time'},
    ]}});
  };
  try{
    await withContext({DB:fakeD1(),APP_TOKEN:'fixture',DARB_API_KEY:'fake',DARB_ACCOUNT_ID:'fake'},async()=>{
      const staff=await createAgent({name:'اختبار',username:'historyonly',password:'fixture-history-only'});
      const cookie=agentSessionCookie(await loginAgent(staff.username,'fixture-history-only')).split(';')[0];
      const owned='bbbbbbba-bbbb-4bbb-bbbb-bbbbbbbbbbbb', other='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb';
      await ordersStore().setJSON('orders/'+owned,{id:owned,shipmentReference:'TEST123',agentId:staff.id});
      await ordersStore().setJSON('orders/'+other,{id:other,shipmentReference:'TEST123',agentId:'other'});
      const req=(id)=>ordersApi(new Request('https://rukn.example/api/orders',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({action:'carrierHistory',id})}));
      assert.equal((await (await req(other)).json()).ok,false);
      const denied=await ordersApi(new Request('https://rukn.example/api/orders',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify({action:'trackParcel',id:other})}));
      assert.equal((await denied.json()).ok,false);
      assert.equal(calls,0);
      const content=await (await req(owned)).json();
      assert.deepEqual(content.data,{source:'timeline',rows:[{label:'تم التسليم',at:'2026-12-03T13:00:00.000Z'},{label:'راجعة',at:'2026-12-02T13:00:00.000Z'},{label:'راجعة في الطريق',at:''}]});
      assert.equal(calls,1);
    });
  }finally{globalThis.fetch=before;}
});

test('background carrier sync reports a rate limit and respects Retry-After', async () => {
  const before=globalThis.fetch;
  const {default: scheduled}=await import('../cloudflare/sync.mjs');
  const {syncReport}=await import('../cloudflare/carrier-sync-state.mjs');
  let calls=0;
  globalThis.fetch=async () => {calls++;return Response.json({status:false},{status:429,headers:{'Retry-After':'900'}});};
  try{
    await withContext({DB:fakeD1(),APP_TOKEN:'fixture',DARB_API_KEY:'fake',DARB_ACCOUNT_ID:'fake'},async()=>{
      for(let i=0;i<8;i++){
        const id='bbbbbbba-bbbb-4bbb-bbbb-bbbbbbbbbbb'+i;
        await ordersStore().setJSON('orders/'+id,{id,createdAt:'2026-12-03T12:00:00Z',status:'confirmed',darbStatus:'pending',shipmentReference:'TEST'+i});
      }
      await scheduled();
      assert.equal(calls,6);
      const report=await syncReport();
      assert.equal(report.failed,6);assert.equal(report.skipped,2);assert.equal(report.rateLimited,true);
      assert.ok(Date.parse(report.retryAfter)>Date.now()+14*60_000);
      await scheduled();
      assert.equal(calls,6);
      assert.equal((await syncReport()).skipped,8);
    });
  }finally{globalThis.fetch=before;}
});

test('unavailable history shows an exact carrier match or a clearly labelled saved state', async () => {
  const {carrierHistory} = await import('../cloudflare/carrier-history.mjs');
  const before=globalThis.fetch; let match=true;
  globalThis.fetch=async url => {
    const path=new URL(url).pathname;
    if(path.includes('/timeline/'))return Response.json({status:false},{status:403});
    return Response.json({status:true,data:{results:[{_id:match?'valid':'mismatch',reference:'TEST123',status:'delivered',statusUpdatedAt:'2026-12-05T09:00:00Z'}]}});
  };
  try {
    await withContext({DARB_API_KEY:'fake',DARB_ACCOUNT_ID:'fake'},async()=>{
      const order={shipmentReference:'TEST123',shipmentId:'valid',darbStatus:'pending'};
      assert.deepEqual(await carrierHistory(order),{source:'carrier',rows:[{label:'تم التسليم',at:'2026-12-05T09:00:00.000Z'}]});
      match=false;
      assert.deepEqual(await carrierHistory(order),{source:'stored',rows:[{label:'معلّقة',at:''}]});
    });
  }finally{globalThis.fetch=before;}
});

test('an agent can archive only her own confirmed-unshipped order and only admin can restore it', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Attempted external call'); });
  await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture-admin-archive', DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
    const owner = await createAgent({ name: 'مندوبة اختبار', username: 'trashowner', password: 'fixture-trash-owner' });
    const other = await createAgent({ name: 'مندوبة أخرى', username: 'othertrash', password: 'fixture-trash-other' });
    const cookie = agentSessionCookie(await loginAgent(owner.username, 'fixture-trash-owner')).split(';')[0];
    const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const version = '2026-12-07T10:00:00.000Z';
    const base = { id, status: 'attention', shipmentReference: '', darbStatus: '',
      customer: 'اختبار', agentId: owner.id, createdById: owner.id, paid: 0,
      shippingError: 'تعذر تسجيل المستلم: fixture', updatedAt: version, createdAt: version };
    const call = async (action, args = {}, admin = false) => (await ordersApi(new Request('https://rukn.example/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(admin ? { Authorization: 'Bearer fixture-admin-archive' } : { Cookie: cookie }) },
      body: JSON.stringify({ action, id, version, ...args }),
    }))).json();
    const store = ordersStore();
    for (const patch of [
      { agentId: other.id }, { createdById: other.id }, { status: 'creating' }, { status: 'delivered' },
      { shipmentReference: 'TEST123', darbStatus: 'pending' }, { shipmentId: 'aaaaaaaaaaaaaaaaaaaaaaaa' },
      { previousShipmentReference: 'TEST-old' }, { darbStatus: 'not_found' },
      { shippingError: 'قد تكون الشحنة أُنشئت. لم يصل التأكيد.' },
      { paid: 1 }, { commissionEarnedAt: version }, { commissionPaidAt: version }, { commissionAmount: 15 },
    ]) {
      await store.setJSON('orders/' + id, { ...base, ...patch });
      assert.equal((await call('deleteOrder')).ok, false, JSON.stringify(patch));
      assert.equal((await store.get('orders/' + id)).deletedAt, undefined);
    }
    await store.setJSON('orders/' + id, base);
    assert.equal((await call('deleteOrder', { version: 'stale' })).ok, false);
    const result = await call('deleteOrder');
    assert.equal(result.ok, true);
    assert.ok(result.data.deletedAt);
    assert.equal(result.data.carrierDeletedAt, undefined);
    assert.equal((await call('deleteOrder')).ok, false);
    await assert.rejects(retryShipment(id), /غير متاح/);
    assert.equal((await call('bootstrap')).data.orders.length, 0);
    assert.equal((await call('trash')).ok, false);
    assert.equal((await call('restoreOrder')).ok, false);
    assert.equal((await call('trash', {}, true)).data.length, 1);
    assert.equal((await call('restoreOrder', {}, true)).data.deletedAt, '');
    assert.equal((await call('bootstrap')).data.orders[0].id, id);
    assert.equal(fetchMock.mock.callCount(), 0);
  });
});

test('agent deletes only her exact live pending shipment after confirming carrier deletion', async (t) => {
  const id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  const shipmentId = 'cccccccccccccccccccccccc';
  const version = '2026-12-07T18:00:00.000Z';
  const carrier = { _id: shipmentId, reference: 'SH2739656', status: 'pending' };
  let responseRows = [carrier];
  let canDelete = false;
  let deletions = [];
  let changeOrderWhileChecking;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const path = new URL(url);
    if (init.method === 'GET' && path.pathname === '/api/local/shipments/') {
      assert.equal(path.searchParams.get('reference'), carrier.reference);
      if (changeOrderWhileChecking) await changeOrderWhileChecking();
      return Response.json({ status: true, data: { results: responseRows } });
    }
    if (init.method === 'GET' && path.pathname === '/api/local/shipments/' + shipmentId) {
      return Response.json({ status: false, messages: [{ message: 'Shipment not found' }] }, { status: 404 });
    }
    assert.equal(init.method, 'DELETE');
    deletions.push(path.pathname);
    return canDelete ? new Response(null, { status: 204 }) : Response.json({ status: false }, { status: 409 });
  });
  await withContext({ DB: fakeD1(), APP_TOKEN: 'fixture-admin-pending-delete', DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
    const agent = await createAgent({ name: 'اختبار مندوبة', username: 'pendingagent', password: 'fixture-agent-pending' });
    const cookie = agentSessionCookie(await loginAgent(agent.username, 'fixture-agent-pending')).split(';')[0];
    const store = ordersStore();
    const key = 'orders/' + id;
    const base = { id, agentId: agent.id, createdById: agent.id, updatedAt: version, createdAt: version,
      status: 'confirmed', darbStatus: 'pending', paid: 0, shipmentId, shipmentReference: carrier.reference };
    const call = async (patch = {}, admin = false) => (await ordersApi(new Request('https://rukn.example/api/orders', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...(admin ? { Authorization: 'Bearer fixture-admin-pending-delete' } : { Cookie: cookie }) },
      body: JSON.stringify({ action: 'deleteOrder', id, version, confirmCarrierDelete: true, ...patch }),
    }))).json();

    for (const patch of [{ paid: 20 }, { agentId: 'other' }, { createdById: 'other' }, { shipmentId: '' },
      { status: 'processing', darbStatus: 'processing' }, { commissionEarnedAt: version }]) {
      await store.setJSON(key, { ...base, ...patch });
      assert.equal((await call()).ok, false);
    }
    await store.setJSON(key, base);
    assert.equal((await call({ confirmCarrierDelete: false })).ok, false);
    assert.equal((await call({ version: 'stale' })).ok, false);
    for (const rows of [
      [{ ...carrier, status: 'processing' }], [{ ...carrier, status: 'out_for_delivery' }],
      [{ ...carrier, status: '' }], [{ ...carrier, reference: 'SH9999999' }],
      [{ ...carrier, _id: 'aaaaaaaaaaaaaaaaaaaaaaaa' }], [carrier, carrier], [],
    ]) {
      responseRows = rows;
      assert.equal((await call()).ok, false);
      assert.equal((await store.get(key)).deletedAt, undefined);
    }
    responseRows = [carrier];
    changeOrderWhileChecking = () => updateOrder(id, { notes: 'changed during carrier lookup' });
    assert.equal((await call()).ok, false);
    changeOrderWhileChecking = undefined;
    assert.equal(deletions.length, 0);

    await store.setJSON(key, base);
    assert.equal((await call()).ok, false);
    assert.deepEqual(deletions, ['/api/local/shipments/' + shipmentId]);
    assert.equal((await store.get(key)).deletedAt, undefined);

    canDelete = true;
    const result = await call();
    assert.equal(result.ok, true);
    assert.equal(result.data.status, 'cancelled');
    assert.ok(result.data.deletedAt && result.data.carrierDeletedAt);
    assert.equal(result.data.darbStatus, 'deleted');
    assert.equal((await call()).ok, false);
    assert.equal((await call({ action: 'restoreOrder' })).ok, false);
    assert.equal((await call({ action: 'restoreOrder' }, true)).data.deletedAt, '');
    assert.deepEqual(deletions, Array(2).fill('/api/local/shipments/' + shipmentId));
  });
});

test('a confirmed technical replacement creates one linked request after checking the carrier', async () => {
  const prev = globalThis.fetch;
  const sourceId = 'abababab-abab-4bab-8bab-abababababaf';
  const productId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const variantId = 'bbbbbbbbbbbbbbbbbbbbbbbb';
  const shipmentId = 'cccccccccccccccccccccccc';
  let originalState = 'returning', posts = 0;
  globalThis.fetch = async (url, init) => {
    const path = new URL(url).pathname;
    const reply = (data) => Response.json({ status: true, data });
    if (path === '/api/local/branches/public') return reply({ results: [{ countryCode: 'lby', city: 'طرابلس', area: 'عين زارة' }] });
    if (path === '/api/warehouse/products/' + productId) return reply({ results: [{ _id: productId, productName: 'طاولة', isPublished: true, variants: [{ _id: variantId, sku: 'COMBO' }] }] });
    if (path === '/api/local/shipments/calculate/shipping/') return reply({ invoices: [{ items: [{ type: 'shipping', currency: 'lyd', amount: 15 }] }] });
    if (path === '/api/local/shipments/' + shipmentId || path === '/api/local/shipments/' && init.method === 'GET') {
      return reply({ results: [{ _id: shipmentId, reference: '1234567', status: originalState }] });
    }
    if (path === '/api/contacts/') return reply({ _id: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
    if (path === '/api/local/shipments/' && init.method === 'POST') {
      posts++;
      return reply({ _id: 'dddddddddddddddddddddddd', reference: '7654321', status: 'pending' });
    }
    throw new Error('Unexpected carrier request: ' + path);
  };
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      const input = { replacementOfId: sourceId, technicalReplacementConfirmed: true, customer: 'زبون تجريبي', phone: '0912345678',
        city: 'طرابلس', area: 'عين زارة', address: 'عنوان تجريبي', product: 'طاولة', quantity: 1, unitPrice: 350,
        paid: 0, source: 'facebook', warehouseProductId: productId, warehouseVariantId: variantId, serviceId: 'service-1' };
      const admin = { id: 'admin', role: 'admin', name: 'المدير' };
      const key = 'orders/' + sourceId;
      const original = { ...input, replacementOfId: undefined, id: sourceId, orderNumber: 'ZN013',
        phone: '218912345678', status: 'returned', darbStatus: 'returned', shipmentReference: '1234567', shipmentId };
      await ordersStore().setJSON('settings/default', { serviceId: 'service-1', autoMessages: false });
      await ordersStore().setJSON('meta/order-codes-v1', { counts: { ZN: 13 }, completedAt: '2026-11-23T00:00:00Z' });
      await ordersStore().setJSON(key, original);
      await assert.rejects(createOrder(input, null, { role: 'agent' }), /تأكيد المدير/);
      await assert.rejects(createOrder({ ...input, technicalReplacementConfirmed: false }, null, admin), /تأكيد المدير/);
      await assert.rejects(createOrder(input, null, admin), /لم يؤكد/);
      await assert.rejects(createOrder({ ...input, phone: '0921234567' }, null, admin), /رقم مسجل/);
      assert.equal(posts, 0);
      originalState = 'returned';
      const first = await createOrder(input, null, admin);
      const again = await createOrder({ ...input, address: 'عنوان آخر' }, null, admin);
      assert.equal(posts, 1);
      assert.notEqual(first.id, sourceId);
      assert.equal(first.id, again.id);
      assert.equal(first.status, 'confirmed');
      assert.equal(first.replacementOfNumber, 'ZN013');
      assert.equal(first.replacementOfId, sourceId);
      assert.equal(first.paid, 0);
      assert.equal((await ordersStore().get(key)).status, 'returned');
      assert.equal(financeSummary([original, first]).activeOrders, 1);
    });
  } finally { globalThis.fetch = prev; }
});

test('inbound return statuses trigger a separate notification from completed returns', () => {
  assert.equal(carrierEvent({ status: 'return_in_transit' }).kind, 'returning');
  assert.equal(carrierEvent({ status: 'راجعة في الطريق' }).kind, 'returning');
  assert.equal(carrierEvent({ status: 'returned' }).kind, 'returned');
});

test('73 shipments sync twice by exact ID in two pages per run without duplicating earnings', async () => {
  const before=globalThis.fetch;
  const {default: scheduled,invoiceTotal}=await import('../cloudflare/sync.mjs');
  const {syncReport}=await import('../cloudflare/carrier-sync-state.mjs');
  const rows=Array.from({length:73},(_,i)=>({_id:'carrier'+i,reference:'TEST'+i,status:i===72?'completed':'pending',
    invoices:[{items:[{type:'product',amount:350,quantity:2},{type:'shipping',amount:20},{type:'package-charge',amount:5},{type:'payment',amount:-80}]}]})).reverse();
  assert.equal(invoiceTotal({invoices:[{items:[{type:'shipping',amount:8,currency:'usd'}]}]}),null);
  const calls=[];
  globalThis.fetch=async url=>{
    const offset=Number(new URL(url).searchParams.get('offset'));
    calls.push(offset);
    return Response.json({status:true,data:{results:rows.slice(offset,offset+50)}});
  };
  try {
    await withContext({DB:fakeD1(),APP_TOKEN:'fixture',DARB_API_KEY:'fake',DARB_ACCOUNT_ID:'fake'},async()=>{
      let id;
      for(let i=0;i<73;i++){
        id=crypto.randomUUID();
        await ordersStore().setJSON('orders/'+id,{id,agentId:'bbbbbbba-bbbb-4bbb-bbbb-bbbbbbbbbbbb',createdAt:'2026-12-03T12:00:00Z',status:'confirmed',darbStatus:'pending',shipmentId:'carrier'+i,shipmentReference:'TEST'+i});
      }
      await scheduled();
      const report=await syncReport();
      assert.equal(report.succeeded,73);
      assert.equal(report.invoices[id],725);
      const saved=await ordersStore().get('orders/'+id);
      assert.equal(saved.status,'delivered');
      assert.equal(saved.commissionAmount,15);
      await scheduled();
      assert.equal((await ordersStore().get('orders/'+id)).commissionEarnedAt,saved.commissionEarnedAt);
      assert.deepEqual(calls,[0,50,0,50]);
    });
  } finally {globalThis.fetch=before;}
});

test('follow-up reminder reaches only creator and admin once across polling cycles',async()=>{
  const {remind}=await import('../cloudflare/followup.mjs');
  await withContext({DB:fakeD1()},async()=>{
    const createdById=crypto.randomUUID(),agentId=crypto.randomUUID();
    const o={id:crypto.randomUUID(),createdById,agentId,status:'postponed',followUp:{at:'2026-12-13T09:00',id:crypto.randomUUID()}};
    const now=Date.parse('2026-12-13T07:00:00Z');
    await remind(o,now-100);await remind({...o,status:'delivered'},now);
    assert.equal((await listNotifications('admin')).length,0);
    await remind(o,now);await remind(o,now+300000);
    assert.equal((await listNotifications('admin')).length,1);
    assert.equal((await listNotifications(createdById)).length,1);
    assert.equal((await listNotifications(agentId)).length,0);
  });
});
test('daily stock alert counts known shortages and does not repeat on the next sync',async()=>{
  const {default:scheduled}=await import('../cloudflare/sync.mjs');
  await withContext({DB:fakeD1(),APP_TOKEN:'fixture'},async()=>{
    const id=crypto.randomUUID();
    await ordersStore().setJSON('orders/'+id,{id,status:'confirmed',product:'test',quantity:3,warehouseProductId:'p',warehouseVariantId:'v',createdAt:new Date().toISOString()});
    const alerts=async()=>(await listNotifications('admin')).filter(n=>n.kind==='stock_alert');
    await scheduled();assert.equal((await alerts()).length,0);
    await ordersStore().setJSON('inventory:v1:p:v',{productId:'p',variantId:'v',ready:1,making:2});
    await scheduled();await scheduled();
    assert.equal((await alerts()).length,1);
    assert.match((await alerts())[0].body,/ينقص 2/);
  });
});

test('owner delegates operations without sales commission or authority to create managers',async()=>{
  const {getActor,agentSessionCookie,loginAgent}=await import('../cloudflare/team.mjs');
  const {creatorCodePrefix}=await import('../cloudflare/order-codes.mjs');
  const {default:handler}=await import('../cloudflare/api.mjs');
  await withContext({DB:fakeD1(),APP_TOKEN:'fixture-only-delegate'},async()=>{
    const call=async(action,headers,fields={})=>(await handler(new Request('https://rukn.example/api/orders',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({action,...fields})}))).json();
    const owner={Authorization:'Bearer fixture-only-delegate'};
    const agent={username:'delegate',name:'مسؤول',password:crypto.randomUUID()};
    const created=await call('createManager',owner,{agent});
    assert.equal(created.ok,true);
    const headers={Cookie:agentSessionCookie(await loginAgent(agent.username,agent.password)).split(';')[0]};
    const session=await getActor(new Request('https://rukn.example',{headers}));
    assert.equal(session.manager,true);assert.equal(creatorCodePrefix(session),'DE');
    const data=(await call('bootstrap',headers)).data;
    assert.equal(data.actor.role,'admin');assert.equal(data.agents.length,0);
    assert.equal((await call('createManager',headers,{agent:{...agent,username:'other'}})).ok,false);
    assert.equal((await call('setAgentEnabled',headers,{id:session.id,enabled:false})).ok,false);
    assert.equal((await call('setAgentEnabled',owner,{id:session.id,enabled:false})).ok,true);
    assert.equal(await getActor(new Request('https://rukn.example',{headers})),null);
  });
});

test('carrier timeline envelope uses types and timestamps, newest first', async()=>{
 const {normalizeCarrierHistory}=await import('../cloudflare/carrier-history.mjs');
 assert.deepEqual(normalizeCarrierHistory({_id:'a',timeline:[{type:'booked',timestamp:'2026-12-01T08:00:00Z'},{type:'released',timestamp:'2026-12-02T08:00:00Z'}]}).map(r=>r.label),['تم الإفراج عنها','تم قبول الطلب']);
});

test('order desk isolates accounts, checks revisions, ownership and current packing state',async()=>{
 const {orderDesk}=await import('../cloudflare/order-desk.mjs');
 await withContext({DB:fakeD1()},async()=>{
 const actor={id:'team1'},other={id:'team2'};
 const view={name:'مؤجل',sort:'newest',filter:'postponed',scope:{days:0,city:'طرابلس'},query:'ignore'};
 const save={operation:'save',revision:'',view};
 const saved=await orderDesk(actor,save);
 assert.equal(saved.views[0].query,undefined);
 assert.equal((await orderDesk(other,{})).views.length,0);
 await assert.rejects(orderDesk(actor,save));
 await assert.rejects(orderDesk(actor,{...save,revision:saved.revision}));
 const mark={operation:'mark',id:'o',version:'today',checked:true,revision:saved.revision};
 const own=async()=>({data:{id:'o',updatedAt:'today',status:'confirmed'}});
 await assert.rejects(orderDesk(actor,mark,async()=>{throw Error('denied')}));
 await assert.rejects(orderDesk(actor,{...mark,version:'old'},own));
 await assert.rejects(orderDesk(actor,mark,async()=>({data:{id:'o',updatedAt:'today',status:'cancelled'}})));
 const done=await orderDesk(actor,mark,own);
 assert.equal(done.marks.o,'today');
 assert.deepEqual((await orderDesk(other,{})).marks,{});
 const removed=await orderDesk(actor,{operation:'remove',name:view.name,revision:done.revision});
 assert.deepEqual(removed.views,[]);
 assert.equal(removed.marks.o,'today');
 });
});
