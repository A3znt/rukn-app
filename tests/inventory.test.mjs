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
  assert.deepEqual(updated.history,[{ready:3,making:10,threshold:2,updatedAt:original.updatedAt}]);
  failWrite=true;
  await assert.rejects(saveStock({...input,version:updated.version},store), /شاشة ثانية/);
});

test('packing demand excludes closed shipments, splits variants and subtracts manufacturing only in the forecast',async()=>{
 const {demandPlan}=await import('../shared/inventory.mjs');
 const orders=['processing','confirmed','on_way','cancelled','delivered','returned','postponed'].map((status,id)=>({id,status,items:[line(6),line(1),line(1,'untracked')]}));
 const [a,b]=demandPlan([...orders,{...orders[0],darbStatus:"released"},{...orders[0],darbStatus:"returning"},{...orders[0],deletedAt:'today'}],[input]);
 assert.deepEqual(a.orders,[0,1]);assert.equal(a.requested,14);assert.equal(a.shortage,11);assert.equal(a.make,1);assert.equal(b.shortage,null);
});
test('reminder timestamps use Tripoli time and protect against stale writes',async()=>{
 const {followUpPatch}=await import('../cloudflare/followup.mjs');
 const o={status:'postponed'},draft={note:'اتصال',previousId:'',at:'2026-12-13T10:00'},now=Date.parse('2026-12-13T07:59:00Z');
 const patch=followUpPatch(o,draft,'agent',now);
 assert.throws(()=>followUpPatch({...o,...patch},draft,'agent',now));
 assert.throws(()=>followUpPatch(o,draft,'agent',now+61000));
 assert.throws(()=>followUpPatch({status:'delivered'},draft,'agent',now));
 const next=followUpPatch({...o,...patch},{...draft,previousId:patch.followUp.id,at:''},'agent',now);
 assert.equal(next.followUpHistory.length,1);assert.equal(next.followUp.at,'');
});
