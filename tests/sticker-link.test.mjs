import test from 'node:test';
import assert from 'node:assert/strict';
import { withContext, ordersStore } from '../cloudflare/runtime.mjs';
import { linkShipmentReference } from '../cloudflare/core.mjs';

function fakeD1() {
  const records = new Map();
  return { prepare(sql) { return { bind(...values) { return {
    async first() {
      const record = records.get(values[0]);
      return record ? { ...record } : null;
    },
    async all() {
      return { results: [...records.keys()].filter((key) => key.startsWith(String(values[0])))
        .map((key) => ({ key, data: records.get(key).data })) };
    },
    async run() {
      if (sql.startsWith('UPDATE records SET')) {
        const [data, etag, key, previousEtag] = values;
        if (records.get(key)?.etag !== previousEtag) return { meta: { changes: 0 } };
        records.set(key, { data, etag });
        return { meta: { changes: 1 } };
      }
      const [key, data, etag] = values;
      records.set(key, { data, etag });
      return { meta: { changes: 1 } };
    },
  }; } }; } };
}

test('links a Darb sticker to the exact pending shipment and rejects duplicates or carrier refusal', async () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const otherId = '22222222-2222-4222-8222-222222222222';
  const shipmentId = 'aaaaaaaaaaaaaaaaaaaaaaaa';
  const original = { id, shipmentId, shipmentReference: '2384360', status: 'confirmed', darbStatus: 'pending',
    createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z' };
  const calls = [];
  let reject = false;
  const priorFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const parsed = new URL(url);
    calls.push({ method: init.method, path: parsed.pathname, query: parsed.searchParams.get('reference'), body: init.body && JSON.parse(init.body) });
    if (parsed.pathname === '/api/local/shipments/' && parsed.searchParams.get('reference') === '2384360') {
      return Response.json({ status: true, data: { results: [{ _id: shipmentId, reference: '2384360', status: 'pending' }] } });
    }
    if (parsed.pathname === `/api/local/shipments/reference/${shipmentId}` && init.method === 'PATCH') {
      return Response.json(reject ? { status: false, messages: [{ message: 'Permission denied' }] }
        : { status: true, data: { _id: shipmentId, reference: '5144207' } }, { status: reject ? 402 : 200 });
    }
    throw new Error('Unexpected Darb request');
  };
  try {
    await withContext({ DB: fakeD1(), DARB_API_KEY: 'fixture', DARB_ACCOUNT_ID: 'fixture' }, async () => {
      await ordersStore().setJSON(`orders/${id}`, original);
      await ordersStore().setJSON(`orders/${otherId}`, { ...original, id: otherId, shipmentReference: '5144298' });
      await assert.rejects(linkShipmentReference(id, '5144298', original.updatedAt), /بطلبية أخرى/);
      assert.equal(calls.length, 0);
      await assert.rejects(linkShipmentReference(id, 'not-a-code', original.updatedAt), /أرقامًا/);
      reject = true;
      await assert.rejects(linkShipmentReference(id, '5144207', original.updatedAt), /Permission denied/);
      assert.equal((await ordersStore().get(`orders/${id}`)).shipmentReference, '2384360');
      reject = false;
      const saved = await linkShipmentReference(id, '5144207', original.updatedAt);
      assert.equal(saved.shipmentReference, '5144207');
      assert.equal(saved.previousShipmentReference, '2384360');
      const patch = calls.findLast((call) => call.method === 'PATCH');
      assert.equal(patch.path, `/api/local/shipments/reference/${shipmentId}`);
      assert.deepEqual(patch.body, { reference: '5144207' });
    });
  } finally { globalThis.fetch = priorFetch; }
});
