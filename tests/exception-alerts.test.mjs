import test from 'node:test';
import assert from 'node:assert/strict';
import { withContext } from '../cloudflare/runtime.mjs';
import { carrierEvent, createCarrierNotification } from '../cloudflare/notifications.mjs';

test('shipment followers receive exceptions once, including unexplained delays', async () => {
  const id = 'a'.repeat(36);
  const accounts = [
    { id, enabled: true, followsExceptions: true },
    { id: 'b'.repeat(36), enabled: false, followsExceptions: true },
    { id: 'c'.repeat(36), enabled: true },
  ];
  const saved = new Map();
  const DB = {prepare: () => ({bind: (key, data) => ({
    all: async () => ({results: accounts.map(a => ({data: JSON.stringify(a)}))}),
    run: async () => {
      const changes = Number(!saved.has(key));
      saved.set(key, JSON.parse(data));
      return {meta: {changes}};
    },
  })})};
  await withContext({DB}, async () => {
    for (const status of ['postponed','cancelled','returned','delivery_failed','تعذر التوصيل']) {
      saved.clear();
      const event = carrierEvent({status});
      for (let i=0;i<2;i++) await createCarrierNotification({id:'order'},event);
      assert.deepEqual([...saved.values()].map(n => n.agentId).sort(),status==='postponed'?[id]:[id,'admin'].sort());
    }
  });
});
