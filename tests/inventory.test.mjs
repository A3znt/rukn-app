import test from 'node:test';
import assert from 'node:assert/strict';
import { stockWarnings, stockStatus } from '../shared/inventory.mjs';
import { saveStock } from '../cloudflare/inventory.mjs';

const input = { productId:'product-1', variantId:'variant-1', ready:3, making:10, threshold:2, version:'' };
const line = (quantity, warehouseVariantId='variant-1') => ({ product:'لورا', warehouseProductId:input.productId, warehouseVariantId, quantity });

test('repeated lines are combined, making stock is not ready, and untracked differs from zero', () => {
  const result = stockWarnings([line(2),line(2),line(1,'unknown')], [input]);
  assert.equal(result[0].requested,4);
  assert.equal(result[0].shortage,1);
  assert.equal(result[1].shortage,null);
  assert.equal(stockStatus(), 'untracked');
  assert.equal(stockStatus({...input,ready:0}), 'empty');
  assert.equal(stockStatus({...input,ready:2}), 'low');
  assert.equal(stockStatus(input), 'ready');
});

test('stock saves use a separate key and reject invalid inputs and concurrent changes', async () => {
  let entry; let failWrite = false;
  const store = {
    async getWithMetadata(key) { assert.equal(key,'inventory:v1:product-1:variant-1');return entry; },
    async setJSON(key,data,options) {
      assert.equal(key,'inventory:v1:product-1:variant-1');
      assert.deepEqual(options,entry ? {onlyIfMatch:entry.etag} : {onlyIfNew:true});
      if(failWrite) return { modified:false };
      entry={data,etag:'current'};
      return {modified:true};
    },
  };
  await assert.rejects(saveStock({...input,ready:-1},store), /كميات/);
  await assert.rejects(saveStock({...input,making:'5'},store), /كميات/);
  await assert.rejects(saveStock({...input,variantId:'bad:id'},store), /صحيحين/);
  const original=await saveStock(input,store);
  await assert.rejects(saveStock(input,store), /شاشة ثانية/);
  const updated=await saveStock({...input, ready:5, making:8, version:original.version},store);
  assert.equal(updated.ready,5);
  assert.equal(updated.making,8);
  assert.notEqual(updated.version,original.version);
  failWrite=true;
  await assert.rejects(saveStock({...input,version:updated.version},store), /شاشة ثانية/);
});
