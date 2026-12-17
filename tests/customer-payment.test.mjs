import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionPlan,paymentInput,transferAccount,paymentLog} from '../cloudflare/customer-payment.mjs';
import {shipmentNotes,shipmentInput} from '../cloudflare/core.mjs';

test('partial, full and prepaid shipping keep original value and exact quantities',()=>{
 const order={items:[{unitPrice:350,quantity:1,product:'طاولة'}],deliveryFee:45};
 for(const [paid,price,payer] of [[0,350,'receiver'],[100,250,'receiver'],[350,0,'receiver'],[370,25,'sender'],[395,0,'sender']]){
  const body=shipmentInput({...order,paid},'svc');
  assert.equal(body.allowCardPayment,true);
  assert.equal(body.products[0].amount,price);
  assert.equal(body.products[0].isChargeable,price>0);
  assert.equal(body.paymentBy,payer);
  assert.equal(price+(payer==='receiver'?45:0),395-paid);
 }
 assert.equal(order.items[0].unitPrice,350);
 assert.throws(()=>shipmentInput({...order,paid:400},'svc'));
});
test('multi-product collections reconcile to the cent even for uneven line splits',()=>{
 for(const paid of [0,20,21.35,54.99,55,72.70,75]){
  const plan=collectionPlan([{amount:10,quantity:3},{amount:12.5,quantity:2}],20,paid);
  const total=plan.products.reduce((n,p)=>n+p.amount*p.quantity,0)+(plan.paymentBy==='receiver'?20:0);
  assert.equal(Math.round(total*100),7500-Math.round(paid*100));
  assert.equal(plan.products.reduce((n,p)=>n+p.quantity,0),5);
 }
});
test('bank notes include merchant and transfer instructions and never promise a second collection',()=>{
 const account=transferAccount({bank:'مصرف تجريبي',holder:'مستفيد تجريبي',branch:'الفرع',number:'00000000'});
 const order={orderNumber:'SA001',paid:395,deliveryFee:45,quantity:1,unitPrice:350,notes:'تنبيه'.repeat(110)};
 const notes=shipmentNotes(order,account);
 assert.ok(notes.includes('00000000')&&notes.includes('لا تحصّل')&&notes.length<=500);
 assert.ok(shipmentNotes({...order,paid:100},account).includes('المتبقي 295'));
 assert.throws(()=>transferAccount({number:'00000000'}));
});
test('posted amounts are additive and a stale or invalid reversal cannot replace a payment',()=>{
 const o={paid:100,updatedAt:'v'};
 assert.equal(paymentInput(o,{amount:20,version:'v'}),120);
 assert.equal(paymentInput(o,{amount:20,reverse:true,version:'v'}),80);
 assert.equal(paymentLog(o,120,'موظف').paymentHistory[0].amount,20);
 assert.throws(()=>paymentInput(o,{amount:101,reverse:true,version:'v'}));
 assert.throws(()=>paymentInput(o,{amount:10,version:'old'}));
});

test('Closed and returning orders cannot be charged even when local status lags',()=>{
 for(const darbStatus of ['returning','released','returned','cancelled']){
  const o={updatedAt:'v',paid:100,status:'confirmed',darbStatus};
  assert.throws(()=>paymentInput(o,{amount:10,version:'v'}));
  assert.equal(paymentInput(o,{amount:10,version:'v',reverse:true}),90);
 }
});
